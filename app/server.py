"""RPG 캐릭터 보관함 - 로컬 서버.

저장 구조 (앱이 없어도 탐색기로 그대로 볼 수 있게 평범한 폴더/파일로 저장):
    보관함/<계열>/<캐릭터 이름>/01.png, 02.png ... + info.json
    휴지통/  <- 삭제한 캐릭터·이미지는 여기로 옮겨짐 (완전 삭제 안 함)
이미지는 붙여넣은 원본 바이트 그대로 저장 (재압축 없음).
"""
import json
import hashlib
import studio
import lore
import feedback
from PIL import Image, ImageOps
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import uuid
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

APP = Path(sys.executable).resolve().parent / "app" if getattr(sys,"frozen",False) else Path(__file__).resolve().parent
ROOT = APP.parent
STORE = ROOT / "보관함"
TRASH = ROOT / "휴지통"
BACKUPS = ROOT / "자동백업"
ORDER_FILE = STORE / "_계열순서.json"
INFO = "info.json"
BASE_PORT = 8875
IDLE_EXIT_SEC = 15 * 60  # 창을 닫고 15분 지나면 서버 자동 종료

DEFAULT_CLASSES = ["전사", "기사", "궁수", "마법사", "도적", "암살자", "성직자", "소환사", "몬스터", "보스", "NPC"]
TYPE_EXT = {
    "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif",
    "image/bmp": ".bmp", "image/avif": ".avif",
}
IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".avif"}
RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}

LOCK = threading.RLock()
last_seen = time.time()

# pythonw 로 실행하면 stdout/stderr 가 None 이라 로그 파일로 돌림
if sys.stdout is None or sys.stderr is None:
    _log = open(APP / "server.log", "a", encoding="utf-8", buffering=1)
    sys.stdout = sys.stdout or _log
    sys.stderr = sys.stderr or _log


class ApiError(Exception):
    def __init__(self, msg, code=400):
        super().__init__(msg)
        self.code = code


# ---------- 파일 저장소 ----------

def safe_name(s):
    s = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "", str(s or "")).strip().rstrip(". ").strip()
    if not s:
        raise ApiError("이름을 입력해 주세요")
    if s.startswith("_"):
        s = s.lstrip("_") or "이름"
    if s.split(".")[0].upper() in RESERVED:
        s = s + "_"
    s = s[:60].rstrip(". ")
    if not s or s in (".",".."):
        raise ApiError("잘못된 이름입니다")
    return s


def unique_dir(parent, name, ignore=None):
    cand = parent / name
    n = 2
    while cand.exists() and not (ignore and same_path(cand, ignore)):
        cand = parent / f"{name} ({n})"
        n += 1
    return cand


def same_path(a, b):
    try:
        return a.exists() and b.exists() and os.path.samefile(a, b)
    except OSError:
        return False


def move_dir(src, dst):
    if same_path(src, dst):
        if str(src) != str(dst):  # 대소문자만 다른 이름 변경 (윈도우)
            tmp = src.with_name(src.name + ".__tmp__")
            os.replace(src, tmp)
            os.replace(tmp, dst)
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(src), str(dst))


def to_trash(path, label):
    TRASH.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    dst = TRASH / f"{stamp}_{label}"
    n = 2
    while dst.exists():
        dst = TRASH / f"{stamp}_{label} ({n})"
        n += 1
    if path.is_file():
        dst = TRASH / (uuid.uuid4().hex[:10]+"_"+label[:100]+path.suffix)
    meta = {"name":label,"path":path.relative_to(STORE).as_posix(),"file":dst.name,
            "cid":load_char(path.parent)[0]["id"] if path.is_file() else ""}
    shutil.move(str(path), str(dst))
    write_json(TRASH/(uuid.uuid4().hex+".restore.json"),meta)


def restore(key):
    if not re.fullmatch("[a-f0-9]{32}",key):
        raise ApiError("잘못된 항목입니다")
    entry=TRASH/(key+".restore.json")
    m=read_json(entry,None)
    if not m:
        raise ApiError("복구 정보를 찾을 수 없어요")
    src=TRASH/m["file"]
    dest=STORE/m["path"]
    if m["cid"]:
        dest=find_char(m["cid"])/dest.name
        if dest.exists():
            dest=dest.with_name(key[:8]+"_"+dest.name)
    elif dest.exists():
        dest=unique_dir(dest.parent,dest.name)
    if STORE.resolve() not in dest.resolve().parents or src.resolve().parent!=TRASH.resolve():
        raise ApiError("복구 경로를 확인해 주세요")
    dest.parent.mkdir(exist_ok=True)
    src.rename(dest)
    entry.unlink()
    return changed({"ok":True})


def read_json(p, default):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(p, data):
    tmp = p.with_name(uuid.uuid4().hex + ".tmp")
    with tmp.open("x",encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, p)


def backup_store():
    """Keep a recoverable copy after every successful change."""
    try:
        BACKUPS.mkdir(exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        copies = sorted(p for p in BACKUPS.iterdir() if p.is_dir() and re.fullmatch(r"\d{8}-\d{6}-\d{6}",p.name))
        def snapshot(src,dst):
            if copies and not src.endswith(".json"):
                prev=copies[-1]/Path(src).relative_to(STORE)
                try:
                    a,b=os.stat(src),prev.stat()
                    if (a.st_size,a.st_mtime_ns)==(b.st_size,b.st_mtime_ns):
                        os.link(prev,dst)
                        return
                except OSError:
                    pass
            shutil.copy2(src,dst)
        temp=BACKUPS/("."+stamp)
        shutil.copytree(STORE,temp,copy_function=snapshot)
        temp.rename(BACKUPS/stamp)
        for old in copies[:-19]:
            if old.resolve().parent==BACKUPS.resolve() and not old.is_junction() and not old.is_symlink():
                shutil.rmtree(old)
    except OSError as exc:
        print(f"자동 백업 실패: {exc}", flush=True)
        return str(exc)


def changed(result):
    error=backup_store()
    if error:
        result["backupError"]=error
    return result


def init_store():
    STORE.mkdir(exist_ok=True)
    if not ORDER_FILE.exists():
        for c in DEFAULT_CLASSES:
            (STORE / c).mkdir(exist_ok=True)
        write_json(ORDER_FILE, DEFAULT_CLASSES)


def class_dirs():
    order = read_json(ORDER_FILE, [])
    existing = {d.name: d for d in STORE.iterdir() if d.is_dir() and not d.name.startswith("_")}
    names = [c for c in order if c in existing] + sorted(n for n in existing if n not in order)
    return [existing[n] for n in names]


def save_order(names):
    write_json(ORDER_FILE, names)


def image_files(cdir):
    return [f for f in cdir.iterdir() if f.is_file() and f.suffix.lower() in IMG_EXTS]


def load_char(cdir):
    info_p = cdir / INFO
    info = read_json(info_p, None)
    changed = False
    if not isinstance(info, dict):
        info = {}
    if not info.get("id"):
        info["id"] = uuid.uuid4().hex[:12]
        changed = True
    if not info.get("name"):
        info["name"] = cdir.name
        changed = True
    info.setdefault("memo", "")
    if not info.get("created"):
        info["created"] = datetime.fromtimestamp(cdir.stat().st_mtime).isoformat(timespec="seconds")
        changed = True
    files = {f.name: f for f in image_files(cdir)}
    order = [n for n in info.get("images", []) if n in files]
    order += sorted(n for n in files if n not in order)
    if order != info.get("images"):
        info["images"] = order
        changed = True
    if changed:
        write_json(info_p, info)
    return info, [files[n] for n in order]


def scan():
    classes, chars, index = [], [], {}
    for kdir in class_dirs():
        count = 0
        for cdir in sorted(d for d in kdir.iterdir() if d.is_dir()):
            info, imgs = load_char(cdir)
            if info["id"] in index:  # 폴더를 복사해서 id가 겹친 경우
                info["id"] = uuid.uuid4().hex[:12]
                write_json(cdir / INFO, info)
            index[info["id"]] = cdir
            rel = f"{kdir.name}/{cdir.name}"
            chars.append({
                "id": info["id"], "name": info["name"], "cls": kdir.name, "memo": info.get("memo", ""),
                "created": info["created"], **studio.status(studio.read(cdir)),
                "images": [{
                    "file": f.name,
                    "url": "/files/" + urllib.parse.quote(f"{rel}/{f.name}") + f"?v={f.stat().st_mtime_ns}",
                } for f in imgs],
            })
            count += 1
        classes.append({"name": kdir.name, "count": count})
    return classes, chars, index


def find_char(cid):
    _, _, index = scan()
    cdir = index.get(cid)
    if not cdir:
        raise ApiError("캐릭터를 찾을 수 없어요", 404)
    return cdir


def class_dir(name):
    d = STORE / name
    if not name or name.startswith("_") or name!=d.name or d.resolve().parent!=STORE.resolve() or not d.is_dir():
        raise ApiError("없는 계열이에요")
    return d


def sniff_ext(data, ctype):
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return ".gif"
    if data[:2] == b"BM":
        return ".bmp"
    if data[4:12] in (b"ftypavif", b"ftypavis"):
        return ".avif"
    return TYPE_EXT.get((ctype or "").split(";")[0].strip().lower())


# ---------- API ----------

def api_state():
    classes, chars, _ = scan()
    return {"classes": classes, "chars": chars, "store": str(STORE)}


def api_add_class(body):
    name = safe_name(body.get("name"))
    if (STORE / name).exists():
        raise ApiError("이미 있는 계열이에요")
    (STORE / name).mkdir()
    save_order([d.name for d in class_dirs()])
    return changed({"ok": True})


def api_rename_class(body):
    old = class_dir(body.get("old", ""))
    new = safe_name(body.get("new"))
    target = STORE / new
    if target.exists() and not same_path(target, old):
        raise ApiError("이미 있는 계열 이름이에요")
    order = [d.name for d in class_dirs()]
    move_dir(old, target)
    save_order([new if n == old.name else n for n in order])
    return changed({"ok": True})


def api_delete_class(name):
    d = class_dir(name)
    if any(x.is_dir() for x in d.iterdir()):
        raise ApiError("캐릭터가 남아 있는 계열은 지울 수 없어요. 먼저 캐릭터를 옮기거나 지워 주세요.")
    if any(d.iterdir()):
        raise ApiError("폴더에 파일이 남아 있어요")
    d.rmdir()
    save_order([x.name for x in class_dirs()])
    return changed({"ok": True})


def api_reorder_classes(body):
    names = [n for n in body.get("order", []) if isinstance(n, str)]
    existing = [d.name for d in class_dirs()]
    save_order([n for n in names if n in existing] + [n for n in existing if n not in names])
    return changed({"ok": True})


def api_create_char(body):
    kdir = class_dir(body.get("cls", ""))
    profile=studio.profile_fields(sys.modules[__name__],body)
    raw_name = str(body.get("name") or "").strip()
    cdir = unique_dir(kdir, safe_name(raw_name))
    cdir.mkdir()
    info = {"id": uuid.uuid4().hex[:12], "name": raw_name, "memo": str(body.get("memo") or ""),
            "created": datetime.now().isoformat(timespec="seconds"), "images": []}
    write_json(cdir / INFO, info)
    if profile:
        studio.commit(sys.modules[__name__],cdir,{**studio.read(cdir),**profile})
    return changed({"id": info["id"]})


def api_update_char(cid, body):
    cdir = find_char(cid)
    info, _ = load_char(cdir)
    swap=None
    if "useNameIdea" in body:
        swap=studio.read(cdir)
        if not swap["nameIdea"] or swap["nameIdea"]!=body["useNameIdea"]:
            raise ApiError("이름 후보가 달라졌어요. 다시 열어 확인해 주세요.")
        body={"name":swap["nameIdea"]}
        swap["nameIdea"]=info["name"]
    kdir = class_dir(body["cls"]) if body.get("cls") else cdir.parent
    if "memo" in body:
        info["memo"] = str(body["memo"] or "")
    if "name" in body:
        raw = str(body["name"] or "").strip()
        safe_name(raw)
        info["name"] = raw
    wanted = safe_name(info["name"])
    if kdir != cdir.parent or ("name" in body and cdir.name != wanted):
        target=unique_dir(kdir,wanted,ignore=cdir)
        move_dir(cdir,target)
        cdir=target
    write_json(cdir / INFO, info)
    if swap is not None:
        studio.commit(sys.modules[__name__],cdir,swap)
    return changed({"ok": True})


def api_delete_char(cid):
    cdir = find_char(cid)
    to_trash(cdir, f"{cdir.parent.name}_{cdir.name}")
    return changed({"ok": True})


def api_add_image(cid, data, ctype):
    if not data:
        raise ApiError("이미지가 비어 있어요")
    ext = sniff_ext(data, ctype)
    if not ext:
        raise ApiError("이미지 파일이 아니에요")
    cdir = find_char(cid)
    info, imgs = load_char(cdir)
    nums = [int(m.group(1)) for f in imgs if (m := re.match(r"^(\d+)", f.stem))]
    n = max(nums, default=0) + 1
    while True:
        dst = cdir / f"{n:02d}{ext}"
        if not dst.exists():
            break
        n += 1
    tmp=dst.with_suffix(".part")
    tmp.write_bytes(data)
    tmp.replace(dst)
    info["images"].append(dst.name)
    write_json(cdir / INFO, info)
    return changed({"ok": True, "file": dst.name})


def api_delete_image(cid, fname):
    cdir = find_char(cid)
    f = cdir / Path(fname).name
    if f not in image_files(cdir):
        raise ApiError("이미지를 찾을 수 없어요", 404)
    to_trash(f, f"{cdir.parent.name}_{cdir.name}_{f.name}")
    load_char(cdir)
    return changed({"ok": True})


def api_cover(cid, fname):
    cdir = find_char(cid)
    info, _ = load_char(cdir)
    if fname not in info["images"]:
        raise ApiError("이미지를 찾을 수 없어요", 404)
    info["images"].remove(fname)
    info["images"].insert(0, fname)
    write_json(cdir / INFO, info)
    return changed({"ok": True})


def api_open_folder(cid):
    target = STORE/"_공통" if cid=="common" else find_char(cid) if cid else STORE
    target.mkdir(exist_ok=True)
    os.startfile(str(target))
    return {"ok": True}


# ---------- HTTP ----------

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"),
                   "application/json; charset=utf-8", {"Cache-Control": "no-store"})

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(n) if n else b""

    def _jbody(self):
        raw = self._body()
        return json.loads(raw.decode("utf-8")) if raw else {}

    def _handle(self, method):
        global last_seen
        last_seen = time.time()
        parts = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parts.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(parts.query).items()}
        try:
            host=self.headers.get("Host","")
            if host not in (f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}") or self.headers.get("Origin","http://"+host)!="http://"+host:
                return self._json({"error":"로컬 앱에서만 접근 가능합니다"},403)
            if method=="GET" and path.startswith("/webtoon/"):
                import re
                key=path[len("/webtoon/"):] or "index.html"
                if not (key in {"index.html","catalog.json","app.js","review.js","reader.js","theme.css","review.css","reader.css"}
                        or re.fullmatch(r"(?:art|series)(?:/[A-Za-z0-9_-]+)+[.](?:png|webp|jpg|jpeg)",key)):
                    return self._json({"error":"등록되지 않은 서재 파일입니다."},404)
                www=(ROOT/"Webtoon"/"www").resolve()
                asset=(www/key).resolve()
                if not asset.is_file() or www not in asset.parents:
                    return self._json({"error":"서재 파일을 찾을 수 없습니다."},404)
                mime={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json; charset=utf-8",".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png"}[asset.suffix]
                data=asset.read_bytes()
                if key=="index.html":
                    data=data.replace(b"</body>",b'<script src="/feedback.js" data-book-preview></script></body>')
                return self._send(200,data,mime,{"Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"})
            if method=="GET" and path in ("/studio.js","/studio.css","/atlas.js","/atlas.css","/lore.js","/lore.css","/feedback.css","/feedback.js","/model-viewer.min.js"):
                return self._send(200,(APP/path[1:]).read_bytes(),"text/css" if path.endswith(".css") else "text/javascript",{"Cache-Control":"no-cache"})
            if method=="GET" and path in ("/api/lore/export","/api/lore/backup"):
                return lore.download(sys.modules[__name__],self,path,q)
            if method=="GET" and path=="/api/export":
                with LOCK:
                    folder=find_char(q["id"])
                    archive=studio.export(sys.modules[__name__],folder)
                with archive:
                    self.send_response(200)
                    self.send_header("Content-Type","application/zip")
                    self.send_header("Content-Disposition","attachment; filename*=UTF-8''"+urllib.parse.quote(folder.name+".zip"))
                    self.send_header("Content-Length",str(os.fstat(archive.fileno()).st_size))
                    self.end_headers()
                    shutil.copyfileobj(archive,self.wfile)
                return
            if method == "GET" and path in ("/", "/index.html"):
                return self._send(200, (APP / "index.html").read_bytes(), "text/html; charset=utf-8",
                                  {"Cache-Control": "no-store"})
            if method == "GET" and path.startswith("/files/"):
                return self._file(path[len("/files/"):],"thumb" in q,"preview" in q)
            if method == "GET" and path == "/api/ping":
                return self._json({"app": "rpg-studio","store":str(STORE)})
            with LOCK:
                result=self._route(method, path, q)
            self._json(result)
        except (ConnectionResetError,ConnectionAbortedError,BrokenPipeError):
            return
        except ApiError as e:
            self._json({"error": str(e)}, e.code)
        except Exception as e:  # noqa
            import traceback
            traceback.print_exc()
            self._json({"error": f"서버 오류: {e}"}, 500)

    def _route(self, method, path, q):
        if path=="/api/feedback" or path.startswith("/api/feedback/"):
            return feedback.route(sys.modules[__name__],self,method,path,q)
        if path=="/api/lore" or path.startswith("/api/lore/"):
            return lore.route(sys.modules[__name__],self,method,path,q)
        if path=="/api/summary" and method=="GET":
            result=[]
            for cid,folder in scan()[2].items():
                p=studio.read(folder)
                missing=studio.queue(folder,p,load_char(folder)[0])
                result.append(dict(id=cid,remaining=len(missing),name=folder.name,cls=folder.parent.name,
                             first=missing[0]["slot"] if missing else "",**studio.status(p)))
            return result
        if path in ("/api/studio","/api/asset","/api/queue"):
            return studio.route(sys.modules[__name__],self,method,path,q)
        if path=="/api/trash" and method=="GET":
            return [{"id":f.name.split(".")[0],**read_json(f,{})} for f in TRASH.glob("*.restore.json")]
        if path=="/api/restore" and method=="POST":
            return restore(q["key"])
        if path=="/api/order" and method=="POST":
            folder=find_char(q["id"])
            info,_=load_char(folder)
            names=self._jbody()["images"]
            if sorted(names)!=sorted(info["images"]):
                raise ApiError("이미지 목록이 변경됐어요")
            write_json(folder/INFO,dict(info,images=names))
            return changed({"ok":True})
        if path == "/api/state" and method == "GET":
            return api_state()
        if path == "/api/class":
            if method == "POST":
                return api_add_class(self._jbody())
            if method == "PATCH":
                return api_rename_class(self._jbody())
            if method == "DELETE":
                return api_delete_class(q.get("name", ""))
        if path == "/api/class/order" and method == "POST":
            return api_reorder_classes(self._jbody())
        if path == "/api/char" and method == "POST":
            return api_create_char(self._jbody())
        if path == "/api/open" and method == "POST":
            return api_open_folder(q.get("id"))
        m = re.fullmatch(r"/api/char/([0-9a-f]+)(/image|/cover)?", path)
        if m:
            cid, sub = m.group(1), m.group(2)
            if not sub and method == "PATCH":
                return api_update_char(cid, self._jbody())
            if not sub and method == "DELETE":
                return api_delete_char(cid)
            if sub == "/image" and method == "POST":
                return api_add_image(cid, self._body(), self.headers.get("Content-Type"))
            if sub == "/image" and method == "DELETE":
                return api_delete_image(cid, q.get("file", ""))
            if sub == "/cover" and method == "POST":
                return api_cover(cid, q.get("file", ""))
        raise ApiError("잘못된 요청", 404)

    def _file(self, rel, thumb=False, preview=False):
        target = (STORE / rel).resolve()
        if STORE.resolve() not in target.parents or not target.is_file():
            return self._send(404, b"not found", "text/plain")
        if preview and target.suffix.lower()==".gltf":
            doc=read_json(target,None)
            if not isinstance(doc,dict):
                raise ApiError("GLTF 파일을 읽지 못했습니다.")
            folder=target.parents[2]
            items=studio.read(folder)["assets"]
            model=next((a for a in items if folder/a["file"]==target),None)
            if not model:
                raise ApiError("모델을 찾지 못했습니다.")
            siblings={a["name"]:a for a in items if a["group"]==model["group"] and a["slot"]==model["slot"] and not a.get("deleted")}
            for part in doc.get("buffers",[])+doc.get("images",[]):
                uri=part.get("uri","")
                if not uri or uri.startswith("data:"):
                    continue
                other=siblings.get(Path(urllib.parse.unquote(uri)).name)
                if not other:
                    raise ApiError("같은 항목에 GLTF의 BIN 및 텍스처도 함께 등록하세요.")
                part["uri"]=urllib.parse.quote(Path(other["file"]).name)
            return self._send(200,json.dumps(doc).encode(),"model/gltf+json",{"Cache-Control":"no-store"})
        if thumb and target.suffix.lower() in IMG_EXTS and target.suffix.lower()!=".gif":
            name=hashlib.sha256((rel+str(target.stat().st_mtime_ns)).encode()).hexdigest()
            cache=ROOT/".thumbs"/(name+".webp")
            if not cache.is_file():
                cache.parent.mkdir(exist_ok=True)
                try:
                    with Image.open(target) as im:
                        im.thumbnail((420,540))
                        temp=cache.with_name(uuid.uuid4().hex+".webp")
                        ImageOps.exif_transpose(im).save(temp,quality=87)
                        temp.replace(cache)
                except (OSError,ValueError):
                    pass
            if cache.is_file():
                target=cache
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript","image/svg+xml"):
            ctype="application/octet-stream"
        size=target.stat().st_size
        start,end=0,size-1
        m=re.fullmatch(r"bytes=(\d+)-(\d*)",self.headers.get("Range",""))
        if m:
            start=int(m[1])
            end=min(end,int(m[2] or end))
            if start>end:
                return self._send(416,b"","text/plain")
        with target.open("rb") as src:
            self.send_response(206 if m else 200)
            self.send_header("Content-Type",ctype)
            self.send_header("Accept-Ranges","bytes")
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Cache-Control","private, max-age=86400")
            if m:
                self.send_header("Content-Range",f"bytes {start}-{end}/{size}")
            left=end-start+1
            self.send_header("Content-Length",str(left))
            self.end_headers()
            src.seek(start)
            while left:
                buf=src.read(min(256*1024,left))
                if not buf:
                    break
                self.wfile.write(buf)
                left-=len(buf)

    def do_GET(self):
        self._handle("GET")

    def do_POST(self):
        self._handle("POST")

    def do_PATCH(self):
        self._handle("PATCH")

    def do_DELETE(self):
        self._handle("DELETE")


def open_window(url):
    for exe in (
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ):
        if os.path.isfile(exe):
            subprocess.Popen([exe, f"--app={url}", "--window-size=1400,900"])
            return
    webbrowser.open(url)


def already_running(port):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/ping", timeout=1) as r:
            data=json.loads(r.read())
            return data.get("app")=="rpg-studio" and data.get("store")==str(STORE)
    except Exception:
        return False


def idle_watch():
    while True:
        time.sleep(30)
        if time.time() - last_seen > IDLE_EXIT_SEC:
            with LOCK:
                if time.time()-last_seen> IDLE_EXIT_SEC:
                    os._exit(0)


def main():
    no_browser = "--no-browser" in sys.argv
    init_store()
    for port in range(BASE_PORT, BASE_PORT + 10):
        if already_running(port):
            if not no_browser:
                open_window(f"http://127.0.0.1:{port}/")
            return
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    else:
        raise SystemExit("빈 포트를 찾지 못했어요")
    url = f"http://127.0.0.1:{port}/"
    print(f"RPG 캐릭터 보관함 실행 중: {url}", flush=True)
    threading.Thread(target=idle_watch, daemon=True).start()
    if not no_browser:
        open_window(url)
    server.serve_forever()


if __name__ == "__main__":
    main()

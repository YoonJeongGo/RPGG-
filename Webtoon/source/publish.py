"""Offline, non-destructive publisher for the personal Webtoon reader. See PUBLISH.md."""
import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import shutil
import stat
import sys
import tempfile
import unicodedata
import zipfile
from collections import defaultdict
from contextlib import contextmanager
from datetime import date, datetime, timezone

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
STAGES = (
    "스토리 작성", "등장인물 선정", "기존 세계관 설정 검토", "콘티 작성", "컷별 대사 작성",
    "캐릭터 참조 이미지 연결", "배경 디자인", "실제 컷 이미지 제작", "기술 연출 제작",
    "말풍선 및 효과음 적용", "작화 일관성 검수", "스토리 개연성 검수", "썸네일 제작",
    "모바일 감상 테스트", "앱 등록", "사용자 평가", "수정 및 최종 확정",
)
FORMATS = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP"}
ERRORS = (ValueError, OSError, SyntaxError, Image.DecompressionBombError,
          zipfile.BadZipFile, zipfile.LargeZipFile, OverflowError, RecursionError)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def units(value):
    return len(value.encode("utf-16-le")) // 2


def text(value, field, limit=None, empty=False):
    require(isinstance(value, str) and (empty or any(
        not ch.isspace() and unicodedata.category(ch) != "Cf" for ch in value)),
        f"{field} 문자열 누락")
    require((limit is None or units(value) <= limit) and not re.search(
        r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]", value),
        f"{field} 길이 또는 제어 문자 오류")
    return value


def positive(value):
    return type(value) is int and value > 0


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def encode(data, pretty=False):
    return (json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2 if pretty else None,
                       separators=None if pretty else (",", ":")) + "\n").encode("utf-8")


def unique_keys(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "JSON 키 중복")
    return obj


def decode(raw, label):
    try:
        obj = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique_keys)
        require(isinstance(obj, dict), "최상위 JSON 객체 필요")
        encode(obj)  # Reject non-finite numbers and invalid Unicode before publication.
        return obj
    except ValueError as exc:
        raise ValueError(f"{label} • {exc}") from exc


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def file_hash(path):
    with path.open("rb") as stream:
        return stream_hash(stream)


def stream_hash(stream):
    h = hashlib.sha256()
    while block := stream.read(1024 * 1024):
        h.update(block)
    return h.hexdigest()


def relative(name):
    """Keep the ZIP, Windows and WebView interpretations of each name identical."""
    text(name, "경로")
    for part in name.split("/"):
        require(part and part == part.strip() and not part.endswith(".")
                and not re.search(r'[\\:*?"<>|#%\x00-\x1f\x7f]', part)
                and not re.fullmatch(r"(?i:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)",
                                     part.split(".")[0].rstrip()), f"잘못된 상대 경로 {name!r}")
    return name


def key(value):
    require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", text(value, "ID"))
            and value not in ("constructor", "prototype", "toString", "valueOf", "hasOwnProperty",
                              "propertyIsEnumerable", "isPrototypeOf", "toLocaleString"),
            f"잘못된 ID {value!r}")
    return value


def asset_name(name):
    parts = relative(name).split("/")
    require(units(name) <= 240 and len(parts) <= 12 and Path(name).suffix.lower() in FORMATS,
            f"Android 이미지 경로 오류 {name!r}")
    for part in parts:
        require(len(part) <= 96 and all(
            unicodedata.category(ch)[0] in "LM" or ch in "0123456789_-" or (i and ch in " .()")
            for i, ch in enumerate(part)), f"Android 파일명 오류 {part!r}")


def inside(base, name):
    """Reject links, junctions, device names, aliases and case-only mismatches."""
    p = base
    for part in relative(name).split("/"):
        p = p / part
        try:
            s = p.lstat()
        except FileNotFoundError:
            continue
        require(not stat.S_ISLNK(s.st_mode) and not (getattr(s, "st_file_attributes", 0)
                & stat.FILE_ATTRIBUTE_REPARSE_POINT), f"링크 경로 금지 {p}")
        require(part in os.listdir(p.parent), f"파일명 대소문자 또는 별칭 확인 {p}")
    return p


@contextmanager
def temporary(target):
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, prefix=".publish-", delete=False) as temp:
        path = Path(temp.name)
    try:
        yield path
    finally:
        path.unlink(missing_ok=True)  # Only our own uncommitted temporary output.


def write(target, data, expected=None):
    with temporary(target) as path:
        path.write_bytes(data)
        if expected is not None:
            require(target.read_bytes() == expected, f"다른 작업에서 변경됨 • 재실행 필요 {target}")
        os.replace(path, target)


def rectangle(panel, width, height):
    for key, actual in (("w", width), ("h", height)):
        value = panel.setdefault(key, actual)
        require(positive(value) and value == actual,
                f"{panel['id']} • {key}={value!r}, 원본 {width}×{height}")
    box = panel.get("crop", [0, 0, width, height])
    require(isinstance(box, list) and len(box) == 4 and all(type(n) is int for n in box),
            f"{panel['id']} • crop 정수 4개 필요")
    x, y, w, h = box
    require(x >= 0 and y >= 0 and w > 0 and h > 0 and x + w <= width and y + h <= height,
            f"{panel['id']} • crop {box} 원본 {width}×{height} 범위 초과")
    return box


def coverage(boxes, total):
    """Exact rectangle union. Gutters are allowed and intersections count once."""
    edges = sorted({v for x, _, w, _ in boxes for v in (x, x + w)})
    area = 0
    for left, right in zip(edges, edges[1:]):
        bottom = 0
        for y, end in sorted((y, y + h) for x, y, w, h in boxes if x <= left < x + w):
            area += (right - left) * max(0, end - max(y, bottom))
            bottom = max(bottom, end)
    return {"pixels": total, "covered": area, "unused": total - area,
            "overlap": sum(w * h for _, _, w, h in boxes) - area}


def pixel_hashes(image, boxes):
    # Hash decoded scanlines directly, without creating or saving cropped images.
    mode = image.mode
    if mode == "RGB" and "transparency" not in image.info:
        pixels = image.tobytes("raw", "RGBX")  # identical to opaque RGBA
        mode = "RGBA"
    elif mode in ("1", "L", "P"):
        # Expand the palette for hashing only. Palette order and compression may differ.
        if mode == "1":
            indices = bytes(image.get_flattened_data() if hasattr(image, "get_flattened_data")
                            else image.getdata())
        else:
            indices = image.tobytes()
        palette = image.getpalette("RGB") if mode == "P" else None
        alpha = image.info.get("transparency")
        pixels = bytearray(4 * len(indices))
        for channel in range(3):
            table = bytes(palette[channel::3]).ljust(256, b"\0") if palette else bytes(range(256))
            pixels[channel::4] = indices.translate(table)
        table = (alpha.ljust(256, b"\xff") if isinstance(alpha, bytes)
                 else bytes(0 if i == alpha else 255 for i in range(256)))
        pixels[3::4] = indices.translate(table)
        mode = "RGBA"
    else:
        pixels = image.tobytes()
    stride = len(pixels) // image.height
    step = stride // image.width
    view = memoryview(pixels)
    seed = hashlib.sha256(mode.encode())
    if mode != "RGBA" and "transparency" in image.info:
        seed.update(repr(image.info["transparency"]).encode())
    result = []
    for x, y, w, h in boxes:
        d = seed.copy()
        d.update(f"/{w}/{h}/".encode())
        for row in range(y, y + h):
            start = row * stride + x * step
            d.update(view[start:start + w * step])
        result.append(d.hexdigest())
    return result


def inspect_image(raw, src, panels, warnings):
    with Image.open(io.BytesIO(raw)) as image:
        require(image.format == FORMATS[Path(src).suffix.lower()], "이미지 확장자와 형식 불일치")
        require(max(image.size) <= 65535 and image.width * image.height <= 48_000_000,
                f"Android 해상도 제한 초과 {image.size}")
        require(not getattr(image, "is_animated", False), "Android 가져오기는 정지 그림만 지원")
        image.verify()
    with Image.open(io.BytesIO(raw)) as image:
        image.load()
        if image.getexif().get(274, 1) != 1:
            warnings.append(f"{src} • EXIF 방향 정보가 있어 기기에서 크기와 좌표 확인 필요")
        width, height = image.size
        boxes = [rectangle(p, width, height) for p in panels]
        info = {"w": width, "h": height, "sha256": digest(raw), "bytes": len(raw)}
        if boxes:
            info.update(coverage(boxes, width * height))
            if info["unused"] or info["overlap"]:
                warnings.append(f"{src} • 미사용 {info['unused']:,} px, 중복 면적 {info['overlap']:,} px")
        hashes = pixel_hashes(image, boxes + [[0, 0, width, height]])
        return info, hashes[:-1], hashes[-1]


def validate_fields(ep, eid, people):
    """Match Android Episode.java. No story fields or IDs are synthesized."""
    require(key(ep.get("id")) == eid, f"회차 ID와 폴더명 불일치 {eid}")
    require(positive(ep.get("no")) and ep["no"] <= 9999999, "회차 번호 오류")
    text(ep.get("title"), "제목", 240)
    text(ep.get("summary"), "소개", 8192)
    text(ep.get("region"), "지역", 256)
    stamp = text(ep.get("date"), "날짜", 10)
    require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", stamp)
            and date.fromisoformat(stamp), "날짜 형식 YYYY-MM-DD 필요")
    text(ep.get("thumb"), "썸네일", 240)
    panels = ep.get("panels")
    require(isinstance(panels, list) and 0 < len(panels) <= 1000, "컷 배열 필요 (1~1000)")

    def person(value):
        require(re.fullmatch(r"[a-fA-F0-9]{12}", text(value, "캐릭터 ID"))
                and (people is None or value in people), f"캐릭터 ID 확인 {value}")

    def cast(record):
        members = record.get("cast")
        require(isinstance(members, list) and len(members) <= 512, "cast 배열 필요 (최대 512)")
        for member in members:
            person(member)
        require(len(members) == len(set(members)), "cast 중복")

    person(ep.get("hero"))
    cast(ep)
    ids = set()
    for i, panel in enumerate(panels, 1):
        require(isinstance(panel, dict), f"{i}번째 컷 객체 필요")
        pid = key(panel.get("id"))
        require(pid not in ids, f"컷 ID 중복 {pid}")
        ids.add(pid)
        text(panel.get("src"), f"{pid} 원본", 240)
        text(panel.get("location"), f"{pid} 장소", 512)
        text(panel.get("technique"), f"{pid} 기술", 512, empty=True)
        cast(panel)
        gap = panel.get("gap")
        require(number(gap) and 0 <= gap <= 10000, f"{pid} • gap 오류")
        lines = panel.get("lines")
        require(isinstance(lines, list) and len(lines) <= 256, f"{pid} • lines 배열 필요 (최대 256)")
        for j, line in enumerate(lines, 1):
            label = f"{pid} • {j}번째 대사"
            require(isinstance(line, dict), label)
            text(line.get("text"), label, 4096)
            require(line.get("type") in ("speech", "caption", "thought", "sfx"), f"{label} 종류")
            if line.get("speaker") != "":
                person(line.get("speaker"))
            x, y = line.get("x"), line.get("y")
            require(number(x) and 0 <= x <= 100 and number(y) and abs(y) <= 10000, f"{label} 위치")
            size = line.get("size", 1)
            require(number(size) and 0.01 <= size <= 16, f"{label} 크기")
            require(line.get("align") in ("left", "center", "right"), f"{label} 정렬")

MB = 1024 * 1024


def node_count(obj, depth=0):
    require(depth <= 24, "Android JSON 깊이 제한 초과")
    if isinstance(obj, dict):
        children = obj.values()
    elif isinstance(obj, list):
        children = obj
    else:
        if type(obj) in (float, int):
            require(len(str(obj)) <= 48, "Android 숫자 길이 초과")
        return 1
    return 1 + sum(node_count(child, depth + 1) for child in children)


def production_record(manual, fingerprint, count):
    """No inferred editorial or device approvals. Bind manual notes to their build."""
    target = manual.get("targetPanels")
    require(target is None or positive(target), "targetPanels 양의 정수 필요")
    stages = manual.get("stages", {})
    require(isinstance(stages, dict), "stages 객체 필요")
    for field, status in stages.items():
        text(status, field)
    current = manual.get("contentSha256") == fingerprint
    return {"targetPanels": target, "remaining": max(0, target - count) if target else None,
            "status": text(manual.get("status", "미확인"), "제작 상태"),
            "recordMatches": current,
            "stages": {s: stages.get(s, "미확인") if current else "미확인" for s in STAGES}}


def inspect_episode(folder, people, manual):
    path = inside(folder, "episode.json")
    original = path.read_bytes()
    ep = decode(original, path)
    validate_fields(ep, folder.name, people)
    warnings = []
    count = len(ep["panels"])
    if not 50 <= count <= 70:
        warnings.append(f"{count}컷 • 권장 50~70컷 범위 밖")
    if people is None:
        warnings.append("catalog.json 없음 • 인물 등록 여부 미확인")
    groups = defaultdict(list)
    groups[ep["thumb"]] = []
    for panel in ep["panels"]:
        groups[panel["src"]].append(panel)
    require(len({s.lower() for s in groups}) == len(groups), "대소문자만 다른 이미지 경로")
    require(len(groups) + 1 <= 1024, "Android ZIP 항목 수 제한 초과")
    images, hashes, seen = {}, {}, {}
    for src, panels in sorted(groups.items()):
        asset_name(src)
        file = inside(folder, src)
        require(file.is_file(), f"이미지 파일 누락 {src}")
        require(0 < file.stat().st_size <= 64 * MB, f"파일 크기 오류 {src} (최대 64 MiB)")
        try:
            info, values, full_hash = inspect_image(file.read_bytes(), src, panels, warnings)
        except ERRORS as exc:
            raise ValueError(f"{src} • {exc}") from exc
        images[src] = info
        if src == ep["thumb"]:
            thumb_hash = full_hash
        for panel, value in zip(panels, values):
            pid = panel["id"]
            require(value not in seen, f"그림 중복 {seen.get(value)} / {pid}")
            seen[value] = pid
            hashes[pid] = value

    meta = (json.dumps(ep, ensure_ascii=False, separators=(",", ":"), sort_keys=True,
                       allow_nan=False) + "\n").encode("utf-8")
    require(len(meta) <= 2 * MB and node_count(ep) <= 100000, "Android 회차 JSON 제한 초과")
    require(len(meta) + sum(i["bytes"] for i in images.values()) <= 768 * MB,
            "압축 해제 후 768 MiB 초과")
    files = {"episode.json": digest(meta), **{n: v["sha256"] for n, v in images.items()}}
    fingerprint = digest(encode(files))
    record = production_record(manual, fingerprint, count)
    if manual.get("stages") and not record["recordMatches"]:
        warnings.append("제작 단계 기록의 contentSha256 불일치 또는 누락 • 현 버전 미확인")
    info = {"id": ep["id"], "no": ep["no"], "title": ep["title"], "hero": ep["hero"],
            "contentSha256": fingerprint, "panelCount": count, "thumbHash": thumb_hash,
            "panels": {p["id"]: hashes[p["id"]] for p in ep["panels"]},
            "images": images, "production": record, "warnings": warnings}
    return ep, original, meta, files, info


def catalog_entry(ep):
    prefix = "series/" + ep["id"] + "/"
    return {**ep, "thumb": prefix + ep["thumb"],
            "panels": [{**p, "src": prefix + p["src"]} for p in ep["panels"]]}


def verify_zip(path, files):
    require(path.stat().st_size <= 512 * MB, "Android ZIP 제한 512 MiB 초과")
    with zipfile.ZipFile(path) as archive:
        require(archive.namelist() == list(files), "ZIP 항목 불일치")
        for name, expected in files.items():
            entry = archive.getinfo(name)
            require(entry.file_size <= max(MB, 250 * entry.compress_size), f"압축률 초과 {name}")
            with archive.open(entry) as stream:
                require(stream_hash(stream) == expected, f"ZIP SHA-256 불일치 {name}")


def build_zip(path, folder, meta, files):
    # Stable timestamps and paths. Usually STORE is best for already compressed artwork.
    for method in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
        with zipfile.ZipFile(path, "w", allowZip64=False) as archive:
            for name, expected in files.items():
                raw = meta if name == "episode.json" else inside(folder, name).read_bytes()
                require(digest(raw) == expected, f"검사 후 원본 변경 {name}")
                archive.writestr(zipfile.ZipInfo(name), raw, compress_type=method)
        if path.stat().st_size <= 512 * MB:
            break
    verify_zip(path, files)


def archive_previous(root, target, old_hash):
    name = f"history/{target.stem}/{old_hash}.zip"
    archived = inside(root, "release/" + name)
    if not archived.exists():
        with temporary(archived) as temp:
            shutil.copyfile(target, temp)
            require(file_hash(temp) == old_hash, f"이전 ZIP 보관 실패 {target}")
            os.replace(temp, archived)
    require(file_hash(archived) == old_hash, f"보관된 ZIP 손상 {archived}")
    return name


def release_episode(root, folder, previous, original, meta, files, info, now):
    eid = info["id"]
    target = inside(root, f"release/{eid}.zip")
    state = inside(root, f"source/publish/{eid}.json")
    installed = file_hash(target) if target.is_file() else None
    history = [dict(row) for row in previous.get("history", [])]
    untracked = dict(previous.get("untracked", {}))
    same = previous.get("contentSha256") == info["contentSha256"]
    version = previous.get("version", 0) + (0 if same else 1)
    if same and installed and installed == previous["zipSha256"]:
        # This exact archive passed the per-entry checks at publication.
        action = "유지"
    else:
        with temporary(target) as temp:
            build_zip(temp, folder, meta, files)
            new_hash = file_hash(temp)
            if installed and installed != new_hash:
                backup = archive_previous(root, target, installed)
                if not any(row["zipSha256"] == installed for row in history):
                    untracked[installed] = {"zip": backup, "verification": "미확인"}
            require(inside(folder, "episode.json").read_bytes() == original, "검사 후 회차 정보 변경")
            require((file_hash(target) if target.is_file() else None) == installed, "배포 중 ZIP 변경")
            os.replace(temp, target)
            installed = new_hash
        action = "복구" if same else "발행"
    if previous and not same:
        # Also works after an interruption between os.replace and the progress write.
        old_hash = previous["zipSha256"]
        name = f"history/{eid}/{old_hash}.zip"
        archived = inside(root, "release/" + name)
        if archived.is_file() and file_hash(archived) == old_hash:
            history[-1]["zip"] = name
        else:
            history[-1]["zip"] = None
            info["warnings"].append("이전 ZIP을 확인할 수 없어 이전 판 해시만 보존")
    if not same:
        history.append({"version": version, "at": now, "contentSha256": info["contentSha256"],
                        "zipSha256": installed, "zip": target.name, "panelCount": info["panelCount"],
                        "changedPanels": [pid for pid, h in info["panels"].items()
                                          if previous.get("panels", {}).get(pid) != h],
                        "removedPanels": [pid for pid in previous.get("panels", {})
                                          if pid not in info["panels"]]})
    elif history[-1]["zipSha256"] != installed:
        history[-1].update(zipSha256=installed, zip=target.name)
    info.update(version=version, zip=target.name, zipSha256=installed,
                zipBytes=target.stat().st_size, checkedAt=now, history=history, untracked=untracked)
    write(state, encode(info, True))
    return action


def read_progress(root):
    records = {}
    directory = inside(root, "source/publish")
    if directory.exists():
        for path in sorted(directory.glob("*.json")):
            eid = relative(key(path.stem))
            item = decode(inside(directory, path.name).read_bytes(), path)
            require(item.get("id") == eid and positive(item.get("version"))
                    and isinstance(item.get("history"), list) and item["history"]
                    and isinstance(item.get("panels"), dict) and item.get("zip") == eid + ".zip"
                    and all(isinstance(entry, dict) and entry.get("zipSha256") for entry in item["history"])
                    and item["history"][-1].get("version") == item["version"]
                    and item["history"][-1]["zipSha256"] == item.get("zipSha256")
                    and re.fullmatch("[a-f0-9]{64}", str(item.get("zipSha256")))
                    and item.get("contentSha256") and positive(item.get("no"))
                    and isinstance(item.get("images"), dict) and item.get("thumbHash"),
                    f"발행 기록 손상 • 덮어쓰기 중지 {path}")
            records[eid] = item
    return records


def compare(info, records, catalog):
    eid, no = info["id"], info["no"]
    for other in list(catalog.values()) + list(records.values()):
        if other["id"] != eid:
            require(other["id"].lower() != eid.lower(), f"ID 대소문자 충돌 {other['id']}")
            require(other["no"] != no, f"{no}화 번호 중복 {other['id']}")
    for other_id, other in records.items():
        if other_id == eid:
            old_ids = list(other["panels"])
            if list(info["panels"])[:len(old_ids)] != old_ids:
                info["warnings"].append("기존 컷 ID 또는 순서 변경 • 감상 위치와 북마크 확인 필요")
            continue
        if info["thumbHash"] == other["thumbHash"]:
            info["warnings"].append(f"{other_id}와 썸네일 동일")
        old = {h: p for p, h in other["panels"].items()}
        for pid, h in info["panels"].items():
            require(h not in old, f"다른 회차와 그림 중복 {pid} / {other_id} {old.get(h)}")


def load_catalog(root, needed):
    file = inside(root, "www/catalog.json")
    if not file.exists() and not needed:
        return file, None, {}, {}, None
    raw = file.read_bytes()
    book = decode(raw, file)
    require(isinstance(book.get("characters"), list) and isinstance(book.get("episodes"), list),
            "catalog.json • characters, episodes 배열 필요")
    people = set()
    for char in book["characters"]:
        require(isinstance(char, dict), "catalog.json • 인물 객체 필요")
        people.add(text(char.get("id"), "인물 ID"))
    entries = {}
    for ep in book["episodes"]:
        require(isinstance(ep, dict) and positive(ep.get("no")), "카탈로그 회차 번호 확인")
        eid = key(ep.get("id"))
        require(eid not in entries, f"카탈로그 회차 ID 중복 {eid}")
        entries[eid] = ep
    return file, raw, book, entries, people


def report(root, records, run):
    from html import escape

    def md(value):
        return escape(" ".join(str(value).split())).replace("|", r"\|").replace("[", r"\[")

    items = [{k: v for k, v in r.items() if k not in ("history", "panels")}
             for r in sorted(records.values(), key=lambda r: (r["no"], r["id"]))]
    totals = {"episodes": len(items), "panels": sum(i["panelCount"] for i in items),
              "images": sum(len(i["images"]) for i in items),
              "zipBytes": sum(i["zipBytes"] for i in items),
              "failed": len(run["errors"]), "skipped": len(run["skipped"])}
    manifest = {"format": "rpg-publish-v1", "run": run, "totals": totals, "episodes": items}
    lines = ["# 개인 웹툰 배포 검사", "", f"{run['at']} · 카탈로그 {run['catalog']}", "",
             f"현재 ZIP {totals['episodes']}개 · {totals['panels']:,}컷 · "
             f"그림 파일 {totals['images']:,}개 · 합계 {totals['zipBytes']:,}바이트",
             f"이번 실행 오류 {totals['failed']}건 · 건너뜀 {totals['skipped']}건", "",
             "현재 ZIP은 마지막 정상 발행본 기준입니다. 새 원고가 실패하면 이전 판을 유지합니다.",
             "그림 수는 회차별 참조 파일 수의 합이며 썸네일을 포함합니다. ZIP 검사는 기기 검수와 별개입니다.", "",
             "| 회차 | ID | 제목 | 판 | 컷 | 목표까지 | ZIP 검사 | 이번 실행 |",
             "|---:|---|---|---:|---:|---:|---|---|"]
    for item in items:
        eid = item["id"]
        left = item["production"]["remaining"]
        lines.append(f"| {item['no']} | {eid} | {md(item['title'])} | {item['version']} "
                     f"| {item['panelCount']} | {left if left is not None else '미정'} "
                     f"| SHA-256 일치 | {run['actions'].get(eid, '기존 판')} |")
    for title, field in (("오류", "errors"), ("건너뜀", "skipped")):
        if run[field]:
            lines.extend(["", f"## {title}", ""])
            lines.extend("- " + md(x) for x in run[field])
    for item in items:
        prod = item["production"]
        lines.extend(["", f"## {item['id']} · {md(item['title'])}", "",
                      f"- 내용 SHA-256 `{item['contentSha256']}`",
                      f"- ZIP SHA-256 `{item['zipSha256']}`",
                      f"- 제작 상태 원문 {md(prod['status'])} · 현 판 기록 "
                      + ("일치" if prod["recordMatches"] else "미확인")])
        for warning in item["warnings"]:
            lines.append("- 주의 " + md(warning))
        lines.extend(["", "| 제작 단계 | 작성자 기록 |", "|---|---|"])
        lines.extend(f"| {stage} | {md(value)} |" for stage, value in prod["stages"].items())
    write(inside(root, "release/manifest.json"), encode(manifest, True))
    write(inside(root, "release/verification.md"), ("\n".join(lines) + "\n").encode("utf-8"))


def publish(root, ids, *, update_catalog=False, check=False):
    series = inside(root, "www/series")
    require(series.is_dir(), f"회차 폴더 누락 {series}")
    file, raw, book, catalog, people = load_catalog(root, update_catalog)
    records = read_progress(root)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    run = {"at": now, "actions": {}, "errors": [], "skipped": [], "catalog": "변경 요청 없음"}
    selected = ids or sorted(p.name for p in series.iterdir() if p.is_dir() or p.is_symlink())

    def error(message):
        run["errors"].append(message)
        print("[오류]", message, file=sys.stderr)

    for eid in dict.fromkeys(selected):
        try:
            if ids:
                relative(key(eid))
            folder = inside(series, eid)
            if not inside(folder, "episode.json").exists():
                require(not ids, "episode.json 누락")
                run["skipped"].append(f"{eid} • episode.json 없음")
                continue
            relative(key(eid))
            sidecar = inside(root, f"source/production/{eid}.json")
            manual = decode(sidecar.read_bytes(), sidecar) if sidecar.exists() else {}
            require(type(manual.get("ready", True)) is bool, "ready는 true 또는 false")
            if not manual.get("ready", True):
                run["skipped"].append(f"{eid} • 제작 중 (ready=false)")
                continue
            ep, original, meta, files, info = inspect_episode(folder, people, manual)
            compare(info, records, catalog)
            action = "원본 검사" if check else release_episode(
                root, folder, records.get(eid, {}), original, meta, files, info, now)
            records[eid] = info
            catalog[eid] = catalog_entry(ep)
            run["actions"][eid] = action
            print(f"[{action}] {eid} • {info['panelCount']}컷 • {info['contentSha256']}")
            for warning in info["warnings"]:
                print("[주의]", eid, warning)
        except ERRORS as exc:
            error(f"{eid} • {exc}")

    for message in run["skipped"]:
        print("[건너뜀]", message)
    if not check:
        for eid, item in list(records.items()):
            if eid in run["actions"]:
                continue
            try:
                require(file_hash(inside(root, "release/" + item["zip"])) == item["zipSha256"],
                        "기존 ZIP 해시 불일치")
            except ERRORS as exc:
                del records[eid]
                error(f"{eid} • {exc}")
    if update_catalog:
        run["catalog"] = "유지"
        if run["actions"] and not run["errors"] and not check:
            ordered = sorted(catalog.values(), key=lambda e: (e["no"], e["id"]))
            if book["episodes"] != ordered:
                book["episodes"] = ordered
                try:
                    write(file, encode(book, True), expected=raw)
                    run["catalog"] = "갱신"
                except ERRORS as exc:
                    error(f"catalog.json • {exc}")
        print("[카탈로그]", run["catalog"])
    if not check and (records or run["errors"] or run["skipped"]):
        report(root, records, run)
    print(f"처리 {len(run['actions'])}회차 · 건너뜀 {len(run['skipped'])}건 · 오류 {len(run['errors'])}건")
    return 1 if run["errors"] else 0


def main():
    parser = argparse.ArgumentParser(description="개인 웹툰 ZIP 발행 및 검사")
    parser.add_argument("ids", nargs="*", metavar="ID", help="선택할 회차 폴더 ID")
    parser.add_argument("--all", action="store_true", help="series 아래 전체 회차 처리")
    parser.add_argument("--catalog", action="store_true", help="검사 통과 시 catalog.json 회차 목록 갱신")
    parser.add_argument("--check", action="store_true", help="원본만 검사하고 파일을 쓰지 않음")
    args = parser.parse_args()
    if args.all == bool(args.ids):
        parser.error("회차 ID 또는 --all 중 하나를 지정하세요.")
    try:
        return publish(ROOT, args.ids, update_catalog=args.catalog, check=args.check)
    except ERRORS as exc:
        print("[오류]", exc, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

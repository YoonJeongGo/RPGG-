"""막차서재 오프라인 APK 빌드. Python 3.10+, Windows SDK 36/35, Android Studio JBR."""
import argparse
import base64
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

BASE = Path(__file__).resolve().parent
ANDROID = BASE / "android"
WWW = BASE / "www"
OUTPUT = ANDROID / "out"
PRIVATE = BASE.parent / ".lasttrain-signing"
SDK = Path(os.environ.get("ANDROID_SDK_ROOT") or os.environ.get("ANDROID_HOME")
           or Path(os.environ["LOCALAPPDATA"]) / "Android/Sdk")
JDK = Path(os.environ.get("LASTTRAIN_JDK", r"C:\Program Files\Android\Android Studio\jbr"))
APP = "kr.harbor.lasttrain"
MIN = 28
HERE = ANDROID / "src/kr/harbor/lasttrain"
BINARY = {".jpg", ".jpeg", ".png", ".webp", ".woff2", ".json"}
FRONT = ("index.html", "app.js", "review.js", "reader.js", "catalog.json")
CSP = ("default-src 'none'; script-src 'self'{hashes}; style-src 'self' 'unsafe-inline'; "
       "img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; "
       "frame-src 'none'; frame-ancestors 'none'; worker-src 'none'; form-action 'none'")
SHELL_HTML = """<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>막차서재</title><style>body{background:#111216;color:#f6f2ea;padding:12vh 8vw}
h1{color:#efbb68}p{line-height:1.6}</style></head><body>
<h1>막차서재</h1><p id="status">Android 연결 확인 중</p>
<script>(function(){'use strict';var p=document.getElementById('status');
try{if(location.origin!=='https://book.invalid'||!Array.isArray(JSON.parse(Android.packages())))throw Error();
fetch('catalog.json').then(function(r){return r.json()}).then(function(){
p.textContent='테스트 셸 · 서재와 연결되었습니다.'}).catch(function(){p.textContent='서재 연결 실패'})}
catch(e){p.textContent='Android 연결 실패'}})();</script></body></html>"""


def check(test, message):
    if not test:
        raise RuntimeError(message)


class EntryHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.hashes = []
        self.scripts = []
        self.styles = []
        self.inline = False

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        check(not any(k.startswith("on") for k in values), "인라인 이벤트 속성은 지원하지 않습니다.")
        if tag == "script":
            self.inline = "src" not in values
            if not self.inline:
                self.scripts.append(values["src"])
        elif tag == "link" and values.get("rel") == "stylesheet":
            self.styles.append(values["href"])

    def handle_endtag(self, tag):
        if tag == "script":
            self.inline = False

    def handle_data(self, data):
        if self.inline:
            digest = hashlib.sha256(data.encode("utf-8")).digest()
            self.hashes.append(" 'sha256-" + base64.b64encode(digest).decode("ascii") + "'")


def asset_path(name):
    parts = name.split("/")
    if len(name.encode("utf-16-le")) > 480 or len(parts) > 12:
        return False
    for part in parts:
        if (not part or len(part.encode("utf-16-le")) > 192 or part.endswith((" ", "."))):
            return False
        for i, char in enumerate(part):
            if unicodedata.category(char)[0] in "LM" or char in "0123456789_-":
                continue
            if not i or char not in " .()":
                return False
    return True


def assets(shell):
    if shell:
        files = {"index.html": SHELL_HTML.encode(), "catalog.json": b'{"characters":[],"episodes":[]}'}
    else:
        files = {}
        for p in sorted(WWW.rglob("*")):
            if not p.is_file():
                continue
            name = p.relative_to(WWW).as_posix()
            ext = p.suffix.lower()
            if name not in FRONT and ext not in (BINARY - {".json"}) | {".css"}:
                continue
            check(p.resolve().is_relative_to(WWW.resolve()) and not p.is_symlink(), "웹 폴더 바깥의 파일")
            check(not name.startswith("pkg/") and asset_path(name),
                  "지원하지 않는 웹 경로 " + name)
            if ext in {".js", ".css"} and "/" in name:
                raise RuntimeError("실행 파일은 www 바로 아래에 두세요. " + name)
            files[name] = p
        for name in FRONT:
            check(name in files, "웹 파일 누락 " + name)
        # Hash exactly the bytes going into this APK, even during web development.
        files["index.html"] = files["index.html"].read_bytes()
        catalog = json.loads(files["catalog.json"].read_bytes())
        check(isinstance(catalog["characters"], list) and isinstance(catalog["episodes"], list), "카탈로그 형식 오류")
        refs = [c["avatar"] for c in catalog["characters"]]
        if catalog.get("cover"):
            refs.append(catalog["cover"])
        for e in catalog["episodes"]:
            refs.append(e["thumb"])
            refs.extend(panel["src"] for panel in e["panels"])
        for name in refs:
            check(name in files and Path(name).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"},
                  "카탈로그 그림 누락 " + str(name))
        print("인물", len(catalog["characters"]), "회차", len(catalog["episodes"]))
    html = EntryHTML()
    html.feed(files["index.html"].decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n"))
    html.close()
    if not shell:
        check(html.scripts == ["app.js", "review.js", "reader.js"], "index.html 스크립트 순서를 확인하세요.")
        for name in html.styles + html.scripts:
            check(name in files, "웹 파일 누락 " + str(name))
    result = {"assets/www/" + name: data for name, data in files.items()}
    result["assets/csp.txt"] = CSP.format(hashes="".join(html.hashes)).encode("ascii")
    return result


class Build:
    def __init__(self, work):
        self.work = work
        self.env = os.environ.copy()
        self.env.update(TMP=str(work), TEMP=str(work), TMPDIR=str(work), JAVA_HOME=str(JDK),
                        ANDROID_USER_HOME=str(work), USERPROFILE=str(work), HOME=str(work))
        for key in ("JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS", "CLASSPATH"):
            self.env.pop(key, None)
        self.java_opts = ["-XX:-UsePerfData", "-Dfile.encoding=UTF-8", "-Duser.language=en",
                          "-Djava.io.tmpdir=" + str(work), "-Duser.home=" + str(work)]
        self.java = [JDK / "bin/java.exe", *self.java_opts]
        self.javac = [JDK / "bin/javac.exe", *["-J"+arg for arg in self.java_opts],
                      "-encoding", "UTF-8", "-source", "8", "-target", "8", "-Xlint:-options", "-proc:none"]
        check(self.java[0].is_file(), "JDK 경로를 확인하세요. " + str(JDK))

    def run(self, *cmd, extra_env=None, capture=False):
        proc = subprocess.run(list(map(str, cmd)), cwd=self.work, env={**self.env, **(extra_env or {})},
                              creationflags=subprocess.CREATE_NO_WINDOW, stdin=subprocess.DEVNULL,
                              stdout=subprocess.PIPE if capture else None, check=True)
        if capture:
            return proc.stdout.decode("utf-8", errors="replace")

    def tests(self):
        classes = self.work / "tests"
        classes.mkdir()
        sources = [HERE / (name+".java") for name in ("Json", "Episode", "Archive", "Library")]
        self.run(*self.javac, "-d", classes, *sources, ANDROID / "test/Checks.java")
        self.run(*self.java, "-cp", classes, APP+".Checks", self.work)

    def key(self):
        # A missing half of an existing pair is an error, never generate a replacement silently.
        key = PRIVATE / "lasttrain.p12"
        password = PRIVATE / "password.txt"
        if not PRIVATE.exists():
            PRIVATE.mkdir()
            # Protect both files from inherited access by other Windows accounts.
            user = self.run("whoami.exe", "/user", "/fo", "csv", "/nh", capture=True)
            sid = re.search(r"S-1-[0-9-]+", user).group()
            self.run("icacls.exe", PRIVATE, "/inheritance:r", "/grant:r", "*"+sid+":(OI)(CI)F",
                     "*S-1-5-18:(OI)(CI)F", capture=True)
            secret = secrets.token_urlsafe(36)
            with password.open("x", encoding="ascii") as f:
                f.write(secret)
            self.run(JDK / "bin/keytool.exe", *["-J"+arg for arg in self.java_opts],
                     "-genkeypair", "-alias", "lasttrain", "-keystore", key, "-storetype", "PKCS12",
                     "-keyalg", "RSA", "-keysize", "3072", "-validity", "15000",
                     "-dname", "CN=Last Train Library,O=Harbor,C=KR", "-storepass:env", "BOOK_KEY_PASS",
                     "-keypass:env", "BOOK_KEY_PASS", "-noprompt", extra_env={"BOOK_KEY_PASS": secret})
        check(key.is_file() and password.is_file(), "기존 개인키와 암호 파일을 복원하세요. " + str(PRIVATE))
        return key, password

    def apk(self, files, args):
        api = next((i for i in (36, 35) if (SDK / f"platforms/android-{i}/android.jar").is_file()), None)
        tools = next((SDK / "build-tools" / v for v in ("36.0.0", "35.0.0")
                      if (SDK / "build-tools" / v / "lib/d8.jar").is_file()), None)
        check(api and tools, "Android SDK 35/36 설치 경로를 확인하세요. " + str(SDK))
        jar = SDK / f"platforms/android-{api}/android.jar"
        aapt = tools / "aapt2.exe"
        align = tools / "zipalign.exe"
        signer = [*self.java, "-jar", tools / "lib/apksigner.jar"]
        w = self.work
        version = 1 if args.shell else args.version_code
        version_name = "0.1-shell" if args.shell else args.version_name
        # Some Windows builds of aapt2 cannot open absolute paths containing Hangul.
        shutil.copyfile(jar, w/"android.jar")
        self.run(aapt, "compile", "--dir", "../../res", "-o", "compiled.zip")
        self.run(aapt, "link", "-o", "base.apk", "-I", "android.jar", "--manifest", "../../AndroidManifest.xml",
                 "--version-code", version, "--version-name", version_name, "compiled.zip")
        classes = w / "classes"
        classes.mkdir()
        boot = os.pathsep.join(map(str, [tools/"core-lambda-stubs.jar", jar]))
        self.run(*self.javac, "-bootclasspath", boot, "-d", classes, *sorted((ANDROID/"src").rglob("*.java")))
        with ZipFile(w/"classes.jar", "w") as z:
            for path in sorted(classes.rglob("*.class")):
                z.write(path, path.relative_to(classes).as_posix())
        self.run(*self.java, "-cp", tools/"lib/d8.jar", "com.android.tools.r8.D8", "--release",
                 "--lib", jar, "--min-api", MIN, "--output", w, w/"classes.jar")
        # Stream images and large JSON assets without ZIP deflation or aapt's filename filters.
        with ZipFile(w/"base.apk", "a", allowZip64=False) as z:
            z.write(w/"classes.dex", "classes.dex", ZIP_STORED)
            for name, data in files.items():
                mode = ZIP_STORED if Path(name).suffix.lower() in BINARY else ZIP_DEFLATED
                if isinstance(data, Path):
                    z.write(data, name, mode)
                else:
                    z.writestr(name, data, mode)
        self.run(align, "-f", "4", "base.apk", "aligned.apk")
        key, password = self.key()
        self.run(*signer, "sign", "--ks", key, "--ks-key-alias", "lasttrain",
                 "--ks-pass", "file:"+str(password),
                 "--v4-signing-enabled", "false", "--out", "signed.apk", "aligned.apk")
        self.run(align, "-c", "4", "signed.apk")
        sig = self.run(*signer, "verify", "--verbose", "--print-certs", "signed.apk", capture=True)
        print("\n".join(line for line in sig.splitlines() if line and ("scheme" in line or "certificate SHA-256" in line)))
        check("Verified using v3 scheme (APK Signature Scheme v3): true" in sig and
              "Number of signers: 1" in sig, "Android 9 이상용 v3 서명 검증 실패")
        badging = self.run(aapt, "dump", "badging", "signed.apk", capture=True)
        check("package: name='"+APP+"'" in badging and "versionCode='"+str(version)+"'" in badging
              and "launchable-activity: name='"+APP+".MainActivity'" in badging
              and "application-label:'막차서재'" in badging and "uses-permission" not in badging
              and re.search(r"(?m)^(?:minSdkVersion|sdkVersion):'28'", badging)
              and "targetSdkVersion:'36'" in badging,
              "패키지, 권한 또는 앱 이름 검증 실패\n"+badging[:1400])
        apk = w / "signed.apk"
        with ZipFile(apk) as z:
            names = set(z.namelist())
            check(len(names)==len(z.infolist()) and z.testzip() is None, "APK CRC 또는 중복 경로 오류")
            check({"classes.dex", "resources.arsc", "AndroidManifest.xml", *files} <= names, "APK 구성 파일 누락")
            check(not any(s.endswith((".p12", ".jks", "password.txt")) for s in names), "서명 파일 포함 오류")
            check(z.read("assets/csp.txt") == files["assets/csp.txt"], "CSP 검증 실패")
            check(z.read("assets/www/index.html") == files["assets/www/index.html"], "진입 HTML 검증 실패")
            check("res/drawable/night_ticket.xml" in names and "res/mipmap-anydpi-v26/ticket.xml" in names,
                  "아이콘 검증 실패")
            for method in ("pickZip", "exportJson", "setBrightness", "immersive", "packages", "JavascriptInterface"):
                check(method.encode() in z.read("classes.dex"), "브리지 누락 " + method)
        digest = hashlib.sha256()
        with apk.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024*1024), b""):
                digest.update(chunk)
        out = OUTPUT / ("막차서재-shell.apk" if args.shell else "막차서재.apk")
        os.replace(apk, out)
        print(f"{APP} / versionCode {version} / SDK {api} / 권한 없음 / 에셋 {len(files)}개")
        print(out, out.stat().st_size, "bytes\nSHA256", digest.hexdigest())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--shell", action="store_true", help="웹 원본과 독립된 연결 시험용 APK")
    mode.add_argument("--test", action="store_true", help="오프라인 JVM 검증만 실행")
    mode.add_argument("--check-web", action="store_true", help="웹 자산 참조만 검사")
    p.add_argument("--version-code", type=int, default=2)
    p.add_argument("--version-name", default="1.0")
    args = p.parse_args()
    check(2 <= args.version_code <= 2100000000, "정식 versionCode는 2 이상이어야 합니다.")
    if args.check_web:
        print("웹 패키징 검사 통과", len(assets(False)), "개")
        return
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT, prefix="work-") as temp:
        build = Build(Path(temp))
        build.tests()
        if not args.test:
            build.apk(assets(args.shell), args)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))

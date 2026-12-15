"""Private structural tests. No generation, edits to artwork or real publication."""
from contextlib import redirect_stdout, redirect_stderr
import io
import json
import os
import subprocess
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from PIL import Image

sys.dont_write_bytecode = True
import publish as pub

HERE = Path(__file__).resolve().parent


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(pub.encode(data, True))


def get(path):
    return json.loads(path.read_bytes())


def snapshot(root):
    return {f.relative_to(root): pub.file_hash(f) for f in root.rglob("*") if f.is_file()}


class PublisherTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Byte-identical temporary copies of existing WebView resources only.
        cls.art = sorted((HERE.parent / "www/art").glob("*.webp"))[:2]
        if len(cls.art) != 2:
            raise RuntimeError("Webtoon/www/art의 기존 WebP 파일 2개가 필요합니다.")

    def setUp(self):
        scratch = tempfile.TemporaryDirectory(dir=HERE, prefix=".publish-check-")
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.series = self.root / "www/series"
        self.catalog = self.root / "www/catalog.json"
        self.release = self.root / "release"
        self.progress = self.root / "source/publish/t1.json"
        self.meta = self.series / "t1/episode.json"
        self.zip = self.release / "t1.zip"
        self.person = "012345abcdef"
        self.book = {"title": "검사", "characters": [{"id": self.person, "featured": True}],
                     "episodes": [], "custom": {"keep": [1, None, "가"]}}
        put(self.catalog, self.book)

    def fixture(self, n=1):
        eid = f"t{n}"
        folder = self.series / eid
        folder.mkdir(parents=True)
        (folder / "원본").mkdir()
        src = "원본/컷 (1).webp"
        shutil.copyfile(self.art[n-1], folder / src)
        shutil.copyfile(self.art[0], folder / "thumb.webp")
        with Image.open(folder / src) as image:
            w, h = image.size
        panel = dict(src=src, cast=[], location="-", technique="", gap=100, lines=[])
        # Shapes, positions and text lengths exercise the transport contract only.
        lines = [dict(type="caption", speaker="", x=45, y=y, align="left", text="-")
                 for y in (-10, 110)]
        data = dict(id=eid, no=3-n, title="검사 | < >", hero=self.person, cast=[self.person],
                    thumb="thumb.webp", date="2026-12-15", region="-", summary="-",
                    panels=[dict(panel, id=eid+"-1", w=w, h=h, crop=[0, 0, w//3, h]),
                            dict(panel, id=eid+"-2", lines=lines, crop=[w//3, 0, w-w//3, h//3])])
        put(folder / "episode.json", data)
        return data

    def invoke(self, *ids, catalog=False, check=False, expect=0):
        output = io.StringIO()
        with redirect_stdout(output), redirect_stderr(output):
            result = pub.publish(self.root, list(ids), update_catalog=catalog, check=check)
        self.assertEqual(result, expect, output.getvalue())
        return output.getvalue()

    def test_archive_catalog_and_totals(self):
        data = self.fixture()
        self.fixture(2)
        (self.series / "t1/unreferenced.txt").write_bytes(b"private")
        (self.series / "draft").mkdir()
        shutil.copyfile(self.art[0], self.series / "draft/sheet.webp")
        before = snapshot(self.series)
        self.invoke()
        self.assertEqual(get(self.catalog), self.book)
        with zipfile.ZipFile(self.zip) as z:
            self.assertEqual(z.namelist(), ["episode.json", "thumb.webp", "원본/컷 (1).webp"])
            self.assertIsNone(z.testzip())
            self.assertEqual(z.read("원본/컷 (1).webp"), self.art[0].read_bytes())
            packaged = json.loads(z.read("episode.json"))
            self.assertEqual(packaged["thumb"], "thumb.webp")
            self.assertEqual(packaged["panels"][1]["w"], data["panels"][0]["w"])
            self.assertEqual(packaged["panels"][1]["lines"], data["panels"][1]["lines"])
        self.invoke(catalog=True)
        self.assertEqual(before, snapshot(self.series))
        book = get(self.catalog)
        self.assertEqual([e["id"] for e in book["episodes"]], ["t2", "t1"])
        self.assertEqual(book["episodes"][1], pub.catalog_entry(packaged))
        self.assertEqual({**book, "episodes": []}, self.book)
        manifest = get(self.release / "manifest.json")
        self.assertEqual(manifest["totals"]["panels"], 4)
        self.assertEqual(manifest["totals"]["images"], 4)
        self.assertEqual(manifest["totals"]["skipped"], 1)
        self.assertEqual(manifest["run"]["actions"], {"t1": "유지", "t2": "유지"})
        self.assertEqual(get(self.progress)["zipSha256"], pub.file_hash(self.zip))
        report = (self.release / "verification.md").read_text("utf-8")
        self.assertIn("모바일 감상 테스트 | 미확인", report)
        self.assertIn("50~70", report)
        self.assertNotIn("< >", report)

    def test_no_writes_and_drafts(self):
        self.fixture()
        before = snapshot(self.root)
        self.invoke(catalog=True, check=True)
        self.assertEqual(before, snapshot(self.root))
        put(self.root / "source/production/t1.json", {"ready": False})
        self.invoke(catalog=True)
        self.assertEqual(get(self.catalog), self.book)
        self.assertFalse(self.zip.exists())

    def test_revision_and_resume(self):
        data = self.fixture()
        self.invoke("t1", catalog=True)
        first = self.zip.read_bytes()
        self.invoke("t1", catalog=True)
        self.assertEqual(self.zip.read_bytes(), first)
        record = get(self.progress)
        self.assertEqual(len(record["history"]), 1)
        manual = {"contentSha256": record["contentSha256"], "targetPanels": 60,
                  "stages": {"스토리 작성": "보류"}}
        put(self.root / "source/production/t1.json", manual)
        self.invoke()
        prod = get(self.progress)["production"]
        self.assertEqual(prod["remaining"], 58)
        self.assertEqual(prod["stages"]["스토리 작성"], "보류")
        self.assertEqual(prod["stages"]["모바일 감상 테스트"], "미확인")
        data["panels"][1]["crop"][3] -= 1
        put(self.meta, data)
        self.invoke(catalog=True)
        second = get(self.progress)
        self.assertEqual(second["version"], 2)
        self.assertEqual(second["history"][1]["changedPanels"], ["t1-2"])
        self.assertEqual(second["production"]["stages"]["스토리 작성"], "미확인")
        self.assertEqual((self.release / second["history"][0]["zip"]).read_bytes(), first)
        self.assertNotEqual(self.zip.read_bytes(), first)
        self.zip.write_bytes(b"interrupted-private-fixture")
        self.assertIn("복구", self.invoke())
        self.assertEqual(get(self.progress)["version"], 2)
        self.assertEqual(pub.file_hash(self.zip), second["zipSha256"])
        self.assertEqual(len(list((self.release / "history/t1").glob("*.zip"))), 2)

        self.assertEqual(len(get(self.progress)["history"]), 2)
        self.assertEqual(len(get(self.progress)["untracked"]), 1)

    def test_interrupted_progress(self):
        data = self.fixture()
        self.invoke()
        first = self.zip.read_bytes()
        put(self.meta, {**data, "title": "수정"})
        write = pub.write

        def interrupted(target, *args, **kwargs):
            if target == self.progress:
                raise OSError("기록 중단")
            write(target, *args, **kwargs)

        with patch.object(pub, "write", interrupted):
            self.invoke(catalog=True, expect=1)
        self.invoke(catalog=True)
        previous, latest = get(self.progress)["history"]
        self.assertEqual((self.release / previous["zip"]).read_bytes(), first)
        self.assertEqual(latest["version"], 2)

    def test_android_import(self):
        # Use the same local JBR as build_apk.py. All JVM scratch data stays here.
        jdk = Path(os.environ.get("LASTTRAIN_JDK", r"C:\Program Files\Android\Android Studio\jbr"))
        if not (jdk / "bin/javac.exe").is_file():
            self.skipTest("로컬 Android Studio JBR 없음")
        self.fixture()
        self.invoke()
        src = HERE.parent / "android/src/kr/harbor/lasttrain"
        probe = self.root / "Probe.java"
        probe.write_text("""
package kr.harbor.lasttrain;
import java.io.*;
import java.util.*;
class Probe {
    public static void main(String[] args) throws Exception {
        File stage = new File("stage");
        if (!stage.mkdir()) throw new IOException();
        Set<String> images;
        try (InputStream zip = new FileInputStream(args[0])) {
            images = Archive.unpack(zip, stage);
        }
        File dir = new File(stage, "data");
        Episode ep = new Episode(Archive.metadata(new File(dir, "episode.json")),
            "r1", Collections.singleton(args[1]), (path,w,h) -> {
                if (!Archive.child(dir,path).isFile()) throw new IOException(path);
            });
        if (!images.equals(ep.paths) || !ep.json.contains("pkg/t1/r1/")) throw new IOException();
    }
}
""", encoding="utf8")
        opts = ["-XX:-UsePerfData", "-Dfile.encoding=UTF-8", "-Duser.home=" + str(self.root),
                "-Djava.io.tmpdir=" + str(self.root)]
        env = dict(os.environ, TMP=str(self.root), TEMP=str(self.root), TMPDIR=str(self.root))
        for name in ("JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS", "CLASSPATH"):
            env.pop(name, None)
        commands = [[jdk / "bin/javac.exe", *["-J" + opt for opt in opts], "-proc:none",
                     "-encoding", "UTF-8", "-d", self.root, probe,
                     *[src / (n + ".java") for n in ("Json", "Archive", "Episode")]],
                    [jdk / "bin/java.exe", *opts, "-cp", self.root, "kr.harbor.lasttrain.Probe",
                     self.zip, self.person]]
        for command in commands:
            result = subprocess.run(command, cwd=self.root, env=env, capture_output=True,
                                    creationflags=subprocess.CREATE_NO_WINDOW)
            self.assertEqual(result.returncode, 0, result.stderr.decode("utf8", "replace"))

    def test_failed_sibling_can_resume(self):
        self.fixture()
        other = self.fixture(2)
        path = self.series / "t2/episode.json"
        put(path, {**other, "thumb": "missing.png"})
        self.invoke(catalog=True, expect=1)
        self.assertTrue(self.zip.is_file())
        self.assertEqual(get(self.catalog), self.book)
        self.assertFalse((self.release / "t2.zip").exists())
        put(path, other)
        self.invoke(catalog=True)
        self.assertEqual(len(get(self.catalog)["episodes"]), 2)
        self.assertEqual(get(self.progress)["version"], 1)
        other["title"] = "수정"
        put(path, other)
        self.invoke("t2", catalog=True)
        self.assertEqual(get(self.catalog)["episodes"][0]["title"], "수정")
        self.assertEqual(get(self.catalog)["episodes"][1]["id"], "t1")

    def test_untrusted_paths(self):
        data = self.fixture()
        for name in ["../x.png", "a/../../x.png", "https://host/a.png", "E:/a.png", "/a.png",
                     r"..\a.png", "nUL.png", "x:stream", "a.png?q", "a//b.png", "a/./b.png",
                     "%2e%2e/a.png", "a#b.webp", "a./b.png", "ᄀ/a.gif", "a /b.png",
                     "a" * 97 + ".png", "bad\u202e.png", "no-image.webp", "THUMB.webp"]:
            with self.subTest(name=name):
                put(self.meta, {**data, "thumb": name})
                self.invoke(expect=1, check=True)
        self.assertFalse(self.zip.exists())

    def test_bad_edits_preserve_distribution(self):
        data = self.fixture()
        self.invoke(catalog=True)
        before = (self.zip.read_bytes(), self.catalog.read_bytes(), self.progress.read_bytes())
        p, q = data["panels"]
        for change in [{"w": p["w"]+1}, {"h": 0}, {"id": q["id"]}, {"crop": q["crop"]},
                       {"crop": [-1, 0, 1, 1]}, {"crop": [0, 0, p["w"]+1, 1]},
                       {"crop": [0, 0, 1, False]}, {"crop": [0, 0, 1, 0]}, {"gap": -1},
                       {"cast": ["000000000000"]}, {"lines": [{}]}, {"location": ""}]:
            with self.subTest(change=change):
                put(self.meta, {**data, "panels": [{**p, **change}, q]})
                self.invoke(catalog=True, expect=1)
                self.assertEqual((self.zip.read_bytes(), self.catalog.read_bytes(),
                                  self.progress.read_bytes()), before)
        for update in [{"id": "other"}, {"date": "2026-02-29"}, {"cast": [self.person]*2},
                       {"no": True}, {"panels": []}, {"hero": "not-a-person"}]:
            put(self.meta, {**data, **update})
            self.invoke(check=True, expect=1)
        with self.assertRaises(ValueError):
            pub.decode(b'{"a":0,"a":1}', "json")
        with self.assertRaises(ValueError):
            pub.decode(b'{"a":NaN}', "json")

    def test_pixel_duplicates_and_coverage(self):
        data = self.fixture()
        p = data["panels"][0]
        q = {**p, "id": "unique-id", "src": "thumb.webp"}
        put(self.meta, {**data, "panels": [p, q]})
        self.assertIn("그림 중복", self.invoke(check=True, expect=1))
        self.assertEqual(pub.coverage([[0, 0, 10, 8], [5, 0, 10, 8]], 160),
                         {"pixels": 160, "unused": 40, "overlap": 40, "covered": 120})
        put(self.meta, data)
        self.invoke()
        other = self.fixture(2)
        other["panels"] = [q]
        put(self.series / "t2/episode.json", other)
        self.assertIn("다른 회차", self.invoke("t2", expect=1))

    def test_unreadable_image(self):
        self.fixture()
        (self.meta.parent / "bad.webp").write_bytes(b"not an image")
        put(self.meta, {**get(self.meta), "thumb": "bad.webp"})
        self.invoke(expect=1)
        self.assertFalse(self.zip.exists())

    def test_failed_zip_does_not_replace_previous(self):
        data = self.fixture()
        self.invoke(catalog=True)
        before = snapshot(self.root)
        put(self.meta, {**data, "title": "수정"})
        with patch.object(pub, "verify_zip", side_effect=ValueError("ZIP 검사 실패")):
            self.invoke(catalog=True, expect=1)
        for file in (self.zip, self.progress, self.catalog):
            self.assertEqual(pub.file_hash(file), before[file.relative_to(self.root)])
        self.assertFalse(list(self.root.rglob(".publish-*")))

    def test_concurrent_catalog_edit(self):
        self.fixture()
        original = pub.release_episode

        def changed(*args):
            action = original(*args)
            put(self.catalog, {**self.book, "custom": "다른 작업"})
            return action

        with patch.object(pub, "release_episode", changed):
            self.invoke(catalog=True, expect=1)
        self.assertEqual(get(self.catalog)["custom"], "다른 작업")
        self.invoke(catalog=True)
        self.assertEqual(get(self.catalog)["custom"], "다른 작업")


if __name__ == "__main__":
    unittest.main(verbosity=2)

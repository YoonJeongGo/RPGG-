"""Run python -X utf8 -B app/verify_feedback.py [--ui] from the project root.

All test stores, backups and headless profiles live in a disposable directory
under this app. No real catalog lookup, episode files, or running desktop app.
"""
import http.client
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
import zipfile

sys.dont_write_bytecode = True
import feedback
import server as studio

APP = Path(__file__).resolve().parent
UI = "--ui" in sys.argv
if UI:
    sys.argv.remove("--ui")

CID = "00000000000a"
OTHER = "00000000000b"
REVIEW = dict(id="review-a", kind="character", characterId=CID, cast=[OTHER, CID],
              episodeId="ref-a", no=3, index=0, panelId="cut-key", src="pkg/ref-a/sheet.png",
              category="복장", status="수정 필요", technique="동작", location="광장",
              at=1750000000000, memo="두 줄\n기록", scores={"외형": 8, "복장": 9, "얼굴": None})
IMPORT = "/api/feedback/import"


def encode(obj):
    return json.dumps(obj, ensure_ascii=False).encode("utf-8")


def export(*reviews):
    return encode(dict(format="rpg-review-v1", exportedAt=1750000001000, reviews=reviews,
                       favorites=["private"], bookmarks=[{"episodeId": "private"}],
                       progress={"private": {"done": True}}))


class Body:
    def __init__(self, body, mime="application/json"):
        self.headers = {"Content-Type": mime, "Content-Length": str(len(body))}
        self._body = lambda: body


class Isolated(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix=".feedback-test-", dir=APP)
        self.addCleanup(folder.cleanup)
        root = self.root = Path(folder.name)
        store = root / "보관함"
        scope = patch.multiple(studio, ROOT=root, STORE=store, TRASH=root / "휴지통",
                               BACKUPS=root / "자동백업", ORDER_FILE=store / "_계열순서.json")
        scope.start()
        self.addCleanup(scope.stop)
        self.path = store / "_세계관" / "feedback.json"
        self.path.parent.mkdir(parents=True)
        self.canon = self.path.with_name("records.json")
        self.canon.write_bytes(encode([dict(status="확정", title="보존")]))
        for cls, cid in (("가", CID), ("나", OTHER)):
            folder = store / cls / "동명"
            folder.mkdir(parents=True)
            (folder / "info.json").write_bytes(encode(dict(id=cid, name="동명", memo="",
                                                        created="2026-01-01", images=[])))
        self.before = self.snapshot()

    def snapshot(self):
        return {p.relative_to(studio.STORE): p.read_bytes()
                for p in studio.STORE.rglob("*") if p.is_file() and p != self.path}

    def tearDown(self):
        self.assertEqual(self.snapshot(), self.before, "non-feedback data changed")

    def send(self, raw=None):
        if raw is None:
            return feedback.route(studio, None, "GET", "/api/feedback", {})
        return feedback.route(studio, Body(raw), "POST", IMPORT, {})


class HistoryTests(Isolated):
    def test_round_trip_and_backups(self):
        self.assertEqual(self.send(), {"items": []})
        self.send(export())
        self.assertFalse(self.path.exists())
        with patch.object(studio, "scan", side_effect=AssertionError("scan may write")):
            data = self.send(b"\xef\xbb\xbf" + export(REVIEW, REVIEW))
        self.assertEqual(data["stats"], dict(added=1, duplicate=1, revision=0))
        self.assertEqual(self.send()["items"], data["items"])
        stored = self.path.read_bytes()
        self.assertNotIn(b"private", stored)
        self.assertFalse(stored.startswith(b"\xef\xbb\xbf"))
        self.assertEqual(data["items"][0]["versions"][0]["review"]["scores"], {"외형":8, "복장":9})
        self.assertEqual([p.read_bytes() for p in studio.BACKUPS.glob("*/_세계관/feedback.json")], [stored])
        repeat = dict(REVIEW, scores={"복장":9.0, "외형":8}, extra="ignored")
        with patch.object(studio, "changed", side_effect=AssertionError("unnecessary backup")):
            self.assertEqual(self.send(export(repeat))["stats"]["duplicate"], 1)
        self.assertEqual(self.path.read_bytes(), stored)

    def test_older_newer_ties_and_missing_id(self):
        self.send(export(REVIEW))
        altered = dict(REVIEW, at=REVIEW["at"] + 20, status="최종 채택")
        earlier = dict(REVIEW, at=1, status="보류")
        conflict = dict(altered, status="폐기")
        self.assertEqual(self.send(export(altered, earlier, conflict))["stats"]["revision"], 3)
        self.assertEqual(self.send(export(REVIEW, earlier, altered))["stats"]["duplicate"], 3)
        history = self.send()["items"][0]["versions"]
        self.assertEqual([v["review"]["status"] for v in history], ["최종 채택","폐기","수정 필요","보류"])
        one = dict(memo="개별 기록", panelId="cut-key")
        two = dict(one, memo="별도 기록")
        self.assertEqual(self.send(export(one, two, one))["stats"], dict(added=2, duplicate=1, revision=0))
        self.assertEqual(len(self.send()["items"]), 3)

    def test_all_kinds_and_non_panel(self):
        rows = [dict(id=kind, kind=kind, index=-1, memo=kind) for kind in feedback.KINDS]
        data = self.send(export(*rows))
        self.assertEqual(len(data["items"]), 5)
        for entry in data["items"]:
            self.assertNotIn("index", entry["versions"][0]["review"])
        self.assertEqual(self.send(export(dict(id="episode", kind="episode", memo="episode")))["stats"]["duplicate"], 1)

    def test_invalid_files_are_atomic(self):
        self.send(export(REVIEW))
        stored = self.path.read_bytes()
        cases = [b"{", b"\xff", b'{"reviews":[],"reviews":[],"format":"rpg-review-v1"}',
                 b'{"format":"invalid","reviews":[]}', b'{"format":"rpg-review-v1","reviews":{}}',
                 export(None), export({}), export(dict(kind="unknown", memo="x"))]
        for bad in ({"index": -2}, {"at": True}, {"no": -1}, {"memo": 5}, {"cast": [""]},
                    {"scores": {"점수": False}}, {"scores": {"점수": 11}}, {"scores": {"점수": 0}},
                    {"scores": {"점수": float("nan")}}, {"memo": "m" * 65537}):
            cases.append(export(dict(REVIEW, id="new"), dict(REVIEW, **bad)))
        for raw in cases:
            with self.subTest(size=len(raw)):
                with self.assertRaises(studio.ApiError) as err:
                    self.send(raw)
                self.assertEqual(err.exception.code, 400)
        self.assertEqual(self.path.read_bytes(), stored)

    def test_reject_paths_and_wrong_routes(self):
        body = Body(b"{}", "text/plain")
        with self.assertRaises(studio.ApiError) as err:
            feedback.route(studio, body, "POST", IMPORT, {})
        self.assertEqual(err.exception.code, 415)
        huge = Body(b"{}")
        huge.headers["Content-Length"] = str(feedback.MAX_BYTES + 1)
        huge._body = lambda: self.fail("oversize body was read")
        with self.assertRaises(studio.ApiError) as err:
            feedback.route(studio, huge, "POST", IMPORT, {})
        self.assertEqual(err.exception.code, 413)
        for method, path in (("DELETE","/api/feedback"), ("POST","/api/feedback"), ("GET", IMPORT)):
            with self.assertRaises(studio.ApiError) as err:
                feedback.route(studio, body, method, path, {"path":str(self.canon)})
            self.assertEqual(err.exception.code, 404)
        self.assertFalse(self.path.exists())
        row = dict(REVIEW, src="../../records.json", id="../../outside", memo="<a>그대로</a>")
        self.send(export(row))
        self.assertEqual(self.send()["items"][0]["versions"][0]["review"]["src"], row["src"])

    def test_damaged_archive_and_failed_write(self):
        self.send(export(REVIEW))
        original = self.path.read_bytes()
        with patch.object(studio, "write_json", side_effect=OSError("full")):
            with self.assertRaises(studio.ApiError) as err:
                self.send(export(dict(REVIEW, memo="다른 내용")))
            self.assertEqual(err.exception.code, 500)
        self.assertEqual(original, self.path.read_bytes())
        for raw in (b"{", b"[]", b'{"format":"rpg-feedback-v1","versions":[{}]}'):
            self.path.write_bytes(raw)
            for data in (None, export(REVIEW)):
                with self.assertRaises(studio.ApiError) as err:
                    self.send(data)
                self.assertEqual(err.exception.code, 409)
                self.assertEqual(self.path.read_bytes(), raw)

    def test_backup_warning_preserves_saved_reviews(self):
        with patch.object(studio, "backup_store", return_value="failed"):
            self.assertIn("backupError", self.send(export(REVIEW)))
        self.assertEqual(len(self.send()["items"]), 1)


class IntegrationTests(Isolated):
    def setUp(self):
        super().setUp()
        server = studio.ThreadingHTTPServer(("127.0.0.1", 0), studio.Handler)
        self.port = server.server_port
        self.base = "http://127.0.0.1:" + str(self.port)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)

    def call(self, path, raw=None, origin=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            conn.request("GET" if raw is None else "POST", path, raw,
                         {"Content-Type":"application/json", "Origin":origin or self.base})
            response = conn.getresponse()
            return response.status, response.read()
        finally:
            conn.close()

    def test_http_and_world_backup(self):
        self.assertEqual(self.call(IMPORT, export(REVIEW), "null")[0], 403)
        self.assertFalse(self.path.exists())
        self.assertEqual(self.call(IMPORT, export(REVIEW))[0], 200)
        code, data = self.call("/api/feedback")
        self.assertEqual(code, 200)
        self.assertEqual(len(json.loads(data)["items"]), 1)
        code, raw = self.call("/api/lore/backup")
        self.assertEqual(code, 200)
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            self.assertEqual(archive.read("보관함/_세계관/feedback.json"), self.path.read_bytes())

    @unittest.skipUnless(UI, "Use --ui for headless desktop checks")
    def test_desktop(self):
        sys.path.insert(0, str(APP.parent / ".build" / "deps"))
        self.addCleanup(sys.path.pop, 0)
        from playwright.sync_api import sync_playwright
        profile, scratch = self.root / "profile", self.root / "tmp"
        scratch.mkdir()
        environ = {k: str(scratch) for k in ("TEMP", "TMP", "TMPDIR")}
        environ.update(USERPROFILE=str(profile), HOME=str(profile),
                       APPDATA=str(profile / "AppData" / "Roaming"),
                       LOCALAPPDATA=str(profile / "AppData" / "Local"))
        for name in ("APPDATA", "LOCALAPPDATA"):
            Path(environ[name]).mkdir(parents=True)
        with patch.dict(os.environ, environ), sync_playwright() as pw:
            browser = pw.chromium.launch(
                channel=os.getenv("FEEDBACK_BROWSER", "chrome"), headless=True, timeout=15000,
                args=["--disable-background-networking", "--disable-component-update",
                      "--disable-sync", "--no-first-run", "--disable-breakpad",
                      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
            try:
                context = browser.new_context(viewport=dict(width=1400, height=900))
                context.route("**/*", lambda route: route.continue_()
                              if route.request.url.startswith(self.base + "/") else route.abort())
                self.check_page(context.new_page())
            finally:
                browser.close()

    def check_page(self, page):
        page.set_default_timeout(7000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(self.base)
        find = page.locator
        page.wait_for_function("() => S.chars.length === 2")
        self.assertEqual(find("aside .brand #feedbackLaunch").count(), 1)
        find("#feedbackLaunch").click()
        page.wait_for_function("() => document.querySelector('#fb-blank').textContent.includes('아직')")
        self.assertFalse(self.path.exists())

        def choose(raw):
            find("#fb-file").set_input_files({"name":"평가.json","mimeType":"application/json","buffer":raw})
            find("#fb-confirm").wait_for()

        def upload(raw):
            choose(raw)
            with page.expect_response(self.base + IMPORT):
                find("#fb-submit").click()
            page.wait_for_function("() => !document.querySelector('#fb-pick').disabled")

        choose(export(REVIEW))
        find("#fb-cancel").click()
        self.assertFalse(self.path.exists())
        upload(b"{}")
        self.assertIn("rpg-review-v1", find("#fb-message").inner_text())
        self.assertFalse(self.path.exists())
        note = '<img src="x" onerror="alert(1)">\n태그 그대로'
        other = dict(id="review-b", kind="background", status="게임 적용 희망", category="배경",
                     scores={"색감":10}, location="시장", at=1, index=-1)
        old = dict(REVIEW, at=5, status="보류", memo="예전")
        current = dict(REVIEW, memo=note, src="javascript:ignored", panelId="cut-key&v=2")
        upload(export(old, current, other, current))
        self.assertIn("신규 2건", find("#fb-message").inner_text())
        self.assertEqual(find(".fb-row").count(), 2)
        self.assertEqual(find(".fb-group").count(), 2)
        self.assertEqual(find(".fb-note").text_content(), note)
        self.assertEqual(find("#feedbackBook img, #feedbackBook a[href^='javascript:']").count(), 0)
        self.assertEqual(find(".fb-score b").inner_text(), "8.5")
        self.assertEqual(find(".fb-cell").count(), 2)
        text = find("#fb-detail").inner_text()
        for expected in ("1컷", "cut-key&v=2", "javascript:ignored", "동명", CID, OTHER, "동작", "광장"):
            self.assertIn(expected, text)
        self.assertEqual(find(".fb-links button").inner_text(), "장면 정보 복사")
        if not find('script[src="/feedback.js"]').get_attribute("data-preview"):
            self.assertEqual(find(".fb-links a").count(), 0)
        find(".fb-history").select_option("1")
        self.assertEqual(find(".fb-note").text_content(), "예전")
        find(".fb-history").select_option("0")
        find("#fb-group").select_option("status")
        self.assertIn("수정 필요", find(".fb-group").first.inner_text())
        find("#fb-sort").select_option("high")
        self.assertIn("10.0점", find(".fb-row").first.inner_text())
        find("#fb-category").select_option("배경")
        self.assertEqual(find(".fb-row").count(), 1)
        self.assertNotIn("0컷", find("#fb-detail").inner_text())
        find("#fb-reset").click()
        find("#fb-quick [data-key=repair]").click()
        self.assertEqual(find(".fb-row").count(), 1)
        find("#fb-search").fill("없음")
        find("#fb-blank").wait_for()
        find("#fb-search").fill("cut-key")
        find("#fb-detail").wait_for()
        for width, height in [(1400,900), (1024,720), (800,600), (390,844)]:
            page.set_viewport_size({"width":width,"height":height})
            checks = page.evaluate("""() => ['#feedbackBook','#fb-list','.fb-search','#fb-detail']
              .map(s=>document.querySelector(s)).filter(e=>e.clientWidth>0)
              .map(e=>[e.id||e.className, e.scrollWidth-e.clientWidth,e.clientHeight])""")
            self.assertTrue(all(over <= 1 and height > 25 for _,over,height in checks), (width, checks))
        find(".fb-row").first.click()
        find("#fb-back").wait_for()
        find("#fb-detail").wait_for()
        find("#fb-back").click()
        page.set_viewport_size(dict(width=1400, height=900))
        find(".fb-person button").last.click()
        find("#feedbackBook").wait_for(state="hidden")
        self.assertTrue(page.evaluate("() => cur === '" + OTHER + "'"))
        def configured_preview(route):
            response = route.fetch()
            page_html = response.text().replace('src="/feedback.js"', 'data-preview="/preview/" src="/feedback.js"')
            route.fulfill(response=response, body=page_html)
        page.route(self.base + "/", configured_preview)
        page.reload()
        page.wait_for_function("() => S.chars.length === 2")
        page.evaluate("() => window.Feedback.open()")
        self.assertEqual(find(".fb-row").count(), 2)
        self.assertIn("episode=ref-a&index=0&panelId=cut-key%26v%3D2", find(".fb-links a").get_attribute("href"))
        upload(export(current))
        self.assertIn("중복 제외 1건", find("#fb-message").inner_text())
        page.keyboard.press("Escape")
        find("#feedbackBook").wait_for(state="hidden")
        # Exercise only the lookup and openEpisode callback. No episode content,
        # preview server, files, or network calls outside this isolated host.
        adapter = """<!doctype html><meta charset="utf-8"><div id="main"></div>
          <script>
            window.calls = [];
            window.Book = {
              episode: () => ({panels:window.keys}),
              openEpisode: (...args) => calls.push(args),
              toast: text => calls.push(text)
            };
          </script>
          <script src="/feedback.js" data-book-preview></script>"""
        page.route(self.base + "/preview/**", lambda r: r.fulfill(content_type="text/html", body=adapter))
        keys = [dict(id="different-key", src="shared"), dict(id="cut-key&v=2", src="shared")]
        for target, expected in [
            ("&index=0&panelId=cut-key%26v%3D2", 1), ("&index=0&panelId=missing", None),
            ("&index=1#feedbackSrc=shared", None), ("&index=1", 1), ("&index=2", None), ("", 0)
        ]:
            page.goto(self.base + "/preview/?episode=ref-a" + target)
            self.assertEqual(find("#feedbackLaunch").count(), 0)
            page.evaluate("""data => {
                window.keys = data;
                document.getElementById('main').append(document.createElement('section'));
            }""", keys)
            got = page.evaluate("() => calls")
            if expected is None:
                self.assertEqual(len(got), 1)
                self.assertIn("컷 ID", got[0])
            else:
                self.assertEqual(got, [["ref-a", expected]])
        self.assertFalse(errors, errors)


if __name__ == "__main__":
    unittest.main(verbosity=2)


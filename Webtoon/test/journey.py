"""두 개인편 발행 후 프로젝트 루트에서 python -X utf8 -B Webtoon/test/journey.py 실행."""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

TEST = Path(__file__).resolve().parent
WWW = TEST.parent / "www"
HEROES = {"ep01": "731c03e16e2c", "ep02": "5ab2c62640d6"}
NOTE = "첫 컷의 색감과 표정을 다시 확인해 주세요.\n작화 검토 · 한글 메모 저장 확인"
SCORES = {"작화 퀄리티": 8}


def published():
    """서버나 브라우저를 시작하기 전에 실제 카탈로그와 원본 경로를 검사한다."""
    catalog = json.loads((WWW / "catalog.json").read_text("utf-8-sig"))
    episodes = {e["id"]: e for e in catalog["episodes"]}
    for no, (key, hero) in enumerate(HEROES.items(), 1):
        ep = episodes.get(key)
        stage = TEST.parent / "source" / "production" / (key + ".json")
        if stage.is_file() and json.loads(stage.read_text("utf-8-sig")).get("ready") is False:
            raise SystemExit(f"SKIP {key} 제작 중입니다. 브라우저를 실행하지 않았습니다.")
        if not ep or not ep.get("panels") or ep.get("ready") is False:
            raise SystemExit(f"SKIP {key} 발행 전입니다. 두 회차 발행 후 실행하세요.")
        assert (ep["no"], ep["hero"]) == (no, hero), f"{key} 회차 번호 또는 주인공 불일치"
        ids = [p["id"] for p in ep["panels"]]
        assert all(ids) and len(set(ids)) == len(ids), f"{key} 컷 ID 누락 또는 중복"
        for src in {ep["thumb"], *(p["src"] for p in ep["panels"])}:
            file = (WWW / src).resolve()
            if not file.is_relative_to(WWW / "series" / key) or not file.is_file() or not file.stat().st_size:
                raise SystemExit(f"SKIP {key} 이미지 미준비 • {src}")
    return episodes


def touch_range(control, fraction):
    """실제 슬라이더 트랙을 터치한다. 오른쪽 끝은 마지막 위치로 이동한다."""
    control.scroll_into_view_if_needed()
    box = control.bounding_box()
    control.tap(position={"x": min(box["width"] - 2, box["width"] * fraction), "y": box["height"] / 2})


def finger(cdp, event, x=0, y=0):
    points = [] if event == "touchEnd" else [{"x": x, "y": y, "id": 1}]
    cdp.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": points})


def hold_first(page, cdp):
    # 이미지가 시트 전체 크기일 수 있으므로 잘린 프레임과 도구 모음 사이의 교집합을 누른다.
    x, y = page.locator('.rr-cut[data-rr-index="0"]').evaluate("""cut => {
        const frame = cut.querySelector('.rr-frame').getBoundingClientRect();
        const top = document.querySelector('.rr-top').getBoundingClientRect().bottom;
        const bottom = document.querySelector('.rr-bottom').getBoundingClientRect().top;
        const a = Math.max(top, frame.top), b = Math.min(bottom, frame.bottom);
        const x = frame.left + frame.width / 2;
        const y = b > a ? (a + b) / 2 : (top + bottom) / 2;
        if (!cut.contains(document.elementFromPoint(x, y))) throw Error('첫 컷 터치 영역 없음');
        return [x, y];
    }""")
    title = page.locator("#dialog .rr-sheet-title")
    finger(cdp, "touchStart", x, y)
    try:
        # 길게 누르기 자체는 반드시 첫 컷 메뉴를 열어야 한다.
        title.wait_for(timeout=4000)
        assert title.inner_text() == "1화 · 1컷"
        # 손을 뗀 뒤 같은 메뉴가 유지되어야 한다. 이벤트는 관찰만 한다.
        release = title.evaluate_handle("""heading => {
            const watch = new AbortController();
            const options = {passive: true, signal: watch.signal};
            const report = {touchend: false, clicks: []};
            document.addEventListener('touchend', e => {
                report.touchend = e.isTrusted;
                report.defaultPrevented = e.defaultPrevented;
            }, options);
            document.addEventListener('click', e => {
                report.clicks.push(e.target.id || e.target.tagName);
            }, {...options, capture: true});
            return () => {
                watch.abort();
                report.sameMenu = heading.isConnected &&
                    heading === document.querySelector('#dialog .rr-sheet-title');
                return report;
            };
        }""")
    finally:
        finger(cdp, "touchEnd")
    page.wait_for_timeout(400)  # 지연 클릭이 생기는 경우까지 검사한다.
    report = release.evaluate("finish => finish()")
    release.dispose()
    assert report["touchend"] and not report["clicks"], ("첫 컷 터치 해제 오류", report)
    assert report["sameMenu"] and title.is_visible(), ("첫 컷 메뉴가 닫히거나 교체됨", report)
    assert title.inner_text() == "1화 · 1컷"
    print(f"  {page.viewport_size['width']}px 첫 컷 길게 누르기 통과 • {report}", flush=True)


def swipe(page, cdp):
    x, h = page.viewport_size["width"] / 2, page.viewport_size["height"]
    start = page.locator(".rr-view").evaluate("v => v.scrollTop")
    finger(cdp, "touchStart", x, h * .77)
    try:
        for step in range(1, 11):
            finger(cdp, "touchMove", x, h * (.77 - step * .05))
            page.wait_for_timeout(22)
        page.wait_for_timeout(160)  # 손을 떼기 전 멈춰 관성 스크롤을 줄인다.
    finally:
        finger(cdp, "touchEnd")
    page.wait_for_function("y => document.querySelector('.rr-view').scrollTop > y", arg=start + h * .25)


def opened(page, ep):
    page.locator("#reader:not([hidden]) .rr-view").wait_for()
    assert page.locator(".rr-top .rr-number").inner_text() == f"{ep['no']}화"
    assert page.locator(".rr-top .rr-title").text_content() == ep["title"]
    assert page.locator(".rr-cut").count() == len(ep["panels"])


def loaded(page, ep, index, offset=None):
    """인덱스와 원본을 모두 검사한다. 같은 시트를 공유하는 컷도 구분해야 한다."""
    panel = ep["panels"][index]
    page.wait_for_function("""i => {
        const img = document.querySelectorAll('.rr-cut')[i]?.querySelector('.rr-img');
        return img?.complete && img.naturalWidth > 0 &&
            document.querySelector('.rr-count').textContent.startsWith((i+1) + ' / ');
    }""", arg=index)
    cut = page.locator(f'.rr-cut[data-rr-index="{index}"]')
    assert cut.locator("img").evaluate(
        "(img, src) => img.currentSrc === new URL(src, document.baseURI).href", panel["src"]
    ), panel["id"]
    if offset is not None:
        delta = cut.evaluate("""(c, fraction) => {
            const end = c.nextElementSibling?.offsetTop ?? c.parentElement.offsetHeight;
            return c.closest('.rr-view').scrollTop - c.offsetTop - (end - c.offsetTop) * fraction;
        }""", offset)
        assert abs(delta) <= 1.5, (ep["id"], panel["id"], index, offset, delta)


def seek(page, ep, fraction):
    touch_range(page.locator(".rr-seek input"), fraction)
    page.wait_for_function("""f => {
        const value = Number(document.querySelector('.rr-seek input').value);
        return f === 1 ? value === 1000 : Math.abs(value / 1000 - f) < .06;
    }""", arg=fraction)
    index = int(page.locator(".rr-count").text_content().split("/")[0]) - 1
    loaded(page, ep, index)
    return index


def check_review(review, ep):
    first = ep["panels"][0]
    assert review["kind"] == "art" and review["episodeId"] == ep["id"] and review["no"] == ep["no"]
    assert (review["index"], review["panelId"], review["src"]) == (0, first["id"], first["src"])
    assert review["scores"] == SCORES, review["scores"]  # 나머지 항목은 0이나 null도 없어야 한다.
    assert review["memo"] == NOTE and review["status"] == "수정 필요" and review["category"] == "작화"
    assert review["id"] and review["at"] > 0


def leave(page):
    page.locator('.rr-tools [aria-label="목록"]').tap()
    page.locator("#reader").wait_for(state="hidden")
    page.locator("#order").wait_for()


def export_file(page, width, ep, mark):
    target = TEST / f"journey-{width}-reviews.json"
    with page.expect_download() as event:
        page.get_by_role("button", name="JSON 내보내기", exact=True).tap()
    event.value.save_as(target)
    data = json.loads(target.read_text("utf-8-sig"))
    fields = {"reviews", "bookmarks", "progress", "favorites"}
    assert set(data) == fields | {"format", "exportedAt"}
    assert data["format"] == "rpg-review-v1" and data["exportedAt"] > 0
    state = page.evaluate("Book.state")
    for key in fields:
        assert data[key] == state[key], key
    review, = data["reviews"]
    check_review(review, ep)
    bookmark, = data["bookmarks"]
    assert (bookmark["episodeId"], bookmark["index"]) == ("ep01", mark)
    assert data["favorites"] == ["ep01"]
    assert set(data["progress"]) == set(HEROES)
    assert data["progress"]["ep01"]["index"] == mark
    assert all(p["done"] for p in data["progress"].values())
    print(f"  내보내기 확인 • {target.name}")


def journey(page, url, episodes, width, shot):
    one, two = episodes["ep01"], episodes["ep02"]
    q = page.locator
    cdp = page.context.new_cdp_session(page)
    page.goto(url, wait_until="domcontentloaded")
    q(".heroCard").first.wait_for()
    assert page.evaluate("Book.episodes.map(e => e.id)") == list(HEROES)
    assert page.evaluate("navigator.maxTouchPoints > 0 && innerWidth") == width

    q('#tabs [data-key="characters"]').tap()
    assert q(".bgrid .heroCard").count() == 50
    done = q(".bgrid .heroCard.done")
    assert done.count() == 2 and q(".bgrid .doneMark").count() == 2
    assert set(done.evaluate_all("cards => cards.map(b => b.dataset.key)")) == set(HEROES.values())
    q('[data-book="group"][data-key="done"]').tap()
    assert q(".bgrid .heroCard").count() == 2
    assert done.locator(".doneMark").all_text_contents() == ["완료", "완료"]
    page.wait_for_function("""() => [...document.querySelectorAll('.bgrid .done img')].every(
        i => i.complete && i.naturalWidth > 0 && Math.abs(i.parentElement.clientWidth-i.parentElement.clientHeight)<2)""")
    shot("gallery")
    q(f'.bgrid .done[data-key="{one["hero"]}"]').tap()
    opened(page, one)
    loaded(page, one, 0, 0)
    assert q('.rr-tools [aria-label="이전 화"]').is_disabled()
    shot("first")

    hold_first(page, cdp)
    q('.rr-modal [aria-label="작화 평가"]').tap()
    q(".rv-rate").filter(has_text="작화 퀄리티").tap()
    q('.rv-key[aria-label="8점"]').tap()
    assert q(".rv-rated").count() == 1 and "평균 8.0점" in q(".rv-mean").text_content()
    q(".rv-foot .rv-secondary").tap()
    q('.rv-notes select[aria-label="처리 상태"]').select_option("수정 필요")
    q('.rv-notes select[aria-label="자료 분류"]').select_option("작화")
    q(".rv-notes textarea").fill(NOTE)
    shot("note")
    q(".rv-foot .rv-primary").tap()
    q("#shade").wait_for(state="hidden")
    review, = page.evaluate("Book.state.reviews")
    check_review(review, one)
    q('.rr-top [aria-label="즐겨찾기 추가"]').tap()
    assert q('.rr-top [aria-label="즐겨찾기 해제"]').get_attribute("aria-pressed") == "true"

    strip = q(".rr-strip")
    base = strip.evaluate("s => s.offsetWidth")
    q('.rr-tools [aria-label="보기 설정"]').tap()
    light = q('.rr-modal [aria-label="화면 밝기"]')
    speed = q('.rr-modal [aria-label="자동 스크롤 속도"]')
    touch_range(light, .64)
    touch_range(speed, .7)
    brightness = int(light.input_value()) / 100
    assert .5 < brightness < .8 and int(speed.input_value()) > 80
    assert abs(float(q(".rr-dim").evaluate("d => d.style.opacity")) - (1 - brightness)) < .001
    q('.rr-modal [aria-label="확대"]').tap()
    assert abs(strip.evaluate("s => s.offsetWidth") - base * 1.25) <= 1
    shot("zoom")
    q('.rr-modal [aria-label="기본 배율로 보기"]').tap()
    assert strip.evaluate("s => s.offsetWidth") == base
    start = q(".rr-view").evaluate("v => v.scrollTop")
    q('.rr-modal [aria-label="자동 스크롤 시작"]').tap()
    page.wait_for_function("""y => document.querySelector('#reader.rr-quiet') &&
        document.querySelector('.rr-view').scrollTop > y""", arg=start + 40)
    page.touchscreen.tap(width / 2, page.viewport_size["height"] / 2)
    q('#reader:not(.rr-quiet) .rr-tools [aria-label="자동 스크롤 시작"]').wait_for()
    stopped = q(".rr-view").evaluate("v => v.scrollTop")
    page.wait_for_timeout(160)
    assert q(".rr-view").evaluate("v => v.scrollTop") == stopped

    # 슬라이더로 건너뛰기 전에 한 손가락으로 여러 화면을 실제로 스크롤한다.
    for _ in range(6):
        swipe(page, cdp)
        if q(".rr-view").evaluate("v => v.scrollTop > 2 * v.clientHeight"):
            break
    assert q(".rr-view").evaluate("v => v.scrollTop > 2 * v.clientHeight")
    mark = seek(page, one, .31)
    assert 0 < mark < len(one["panels"]) - 1
    q(f'.rr-tools [aria-label="{mark+1}컷 메뉴"]').tap()
    q('.rr-modal [aria-label="북마크"]').tap()
    q(f'.rr-cut[data-rr-index="{mark}"] .rr-mark').wait_for()
    bookmark, = page.evaluate("Book.state.bookmarks")
    assert bookmark["episodeId"] == "ep01" and bookmark["index"] == mark and bookmark["at"] > 0

    # 컷 경계에서 떨어진 지점을 고른다. 화면 위치와 저장소가 일치할 때까지 기다린다.
    for fraction in (.62, .67, .73, .78):
        index = seek(page, one, fraction)
        offset = q(".rr-cut").nth(index).evaluate("""c => {
            const next = c.nextElementSibling?.offsetTop ?? c.parentElement.offsetHeight;
            return (c.closest('.rr-view').scrollTop - c.offsetTop) / (next - c.offsetTop);
        }""")
        if index > mark and .02 < offset < .98:
            break
    else:
        raise AssertionError("이어보기용 중간 컷 위치를 선택하지 못했습니다.")
    page.wait_for_function("""([i, f]) => {
        const saved = JSON.parse(localStorage.getItem('lasttrain-v1'))?.progress?.ep01;
        return saved?.index === i && Math.abs(saved.offset - f) < .002 &&
            saved.percent > 0 && saved.percent < 100 && !saved.done;
    }""", arg=[index, offset])
    assert q(".rr-view").evaluate("v => v.scrollTop > 2 * v.clientHeight")
    assert q(".rr-strip img").count() < len(one["panels"])
    shot("scrolled")
    page.reload(wait_until="domcontentloaded")
    resume = q('.hero [data-book="read"][data-key="ep01"]')
    resume.wait_for()
    assert "이어보기" in resume.inner_text()
    state = page.evaluate("Book.state")
    assert state["reviews"] == [review] and state["bookmarks"] == [bookmark]
    assert state["favorites"] == ["ep01"] and state["settings"]["brightness"] == brightness
    resume.tap()
    opened(page, one)
    loaded(page, one, index, offset)
    assert q('.rr-top [aria-label="즐겨찾기 해제"]').get_attribute("aria-pressed") == "true"
    shot("resumed")

    end_index = seek(page, one, 1)
    assert end_index == len(one["panels"]) - 1
    assert q(".rr-percent").inner_text() == "100%"
    q('.rr-end-nav [aria-label="다음 화"]').tap()
    opened(page, two)
    loaded(page, two, 0, 0)
    assert page.evaluate("Book.state.progress.ep01.done")
    assert q('.rr-tools [aria-label="다음 화"]').is_disabled()
    shot("second")
    swipe(page, cdp)
    for fraction in (.24, .51, .85, 1):
        seek(page, two, fraction)
    assert q(".rr-end .rr-last").is_visible()
    assert q('.rr-end-nav [aria-label="다음 화"]').is_disabled()
    q('.rr-tools [aria-label="이전 화"]').tap()
    opened(page, one)
    loaded(page, one, len(one["panels"]) - 1)
    assert page.evaluate("Book.state.progress.ep02.done")
    leave(page)

    q('#tabs [data-key="shelf"]').tap()
    q('[data-book="shelf"][data-key="favorites"]').tap()
    assert q('.browhit[data-key="ep01"]').count() == 1
    assert q('[data-book="fav"][data-key="ep01"]').get_attribute("aria-pressed") == "true"
    q('[data-book="shelf"][data-key="marks"]').tap()
    q(f'.browhit[data-key="ep01"][data-at="{mark}"]').tap()
    opened(page, one)
    loaded(page, one, mark, 0)
    assert q(".rr-tools .rr-saved").get_attribute("aria-label") == f"{mark+1}컷 메뉴"
    leave(page)

    # 마지막 감상 위치는 북마크에 있다. 평가로 열면 첫 컷의 시작점에 도착해야 한다.
    q('#tabs [data-key="settings"]').tap()
    assert q(".rv-memo").text_content() == NOTE and q(".rv-score").text_content() == "8.0점"
    shot("feedback")
    export_file(page, width, one, mark)
    q(".rv-jump").tap()
    opened(page, one)
    loaded(page, one, 0, 0)
    assert page.evaluate("Book.state.progress.ep01.index") == 0
    shot("jump")
    leave(page)
    q('#tabs [data-key="characters"]').tap()
    q(f'.bgrid .done[data-key="{two["hero"]}"]').tap()
    opened(page, two)
    loaded(page, two, len(two["panels"]) - 1)
    leave(page)


def run_width(browser, url, episodes, width, height, snap):
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=True, has_touch=True,
        accept_downloads=True, locale="ko-KR", service_workers="block",
    )
    errors = []

    def local_only(route):
        address = route.request.url
        if address.startswith((url, "blob:" + url, "data:")):
            route.continue_()
        else:
            errors.append(f"외부 요청 차단 • {address}")
            route.abort()

    context.route("**/*", local_only)
    page = context.new_page()
    page.set_default_timeout(15000)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("crash", lambda _: errors.append("브라우저 탭 중단"))

    def console(message):
        if message.type == "error" and not message.location.get("url", "").endswith("/favicon.ico"):
            errors.append(message.text)

    page.on("console", console)

    def shot(step):
        snap(page, f"journey-{width}-{step}")

    try:
        journey(page, url, episodes, width, shot)
        assert not errors, errors
    except Exception:
        if errors:
            print(f"{width}px 브라우저 오류", errors, file=sys.stderr)
        if not page.is_closed():
            try:
                shot("failed")
            except Exception as exc:
                print("실패 화면 저장 오류", exc, file=sys.stderr)
        raise
    finally:
        context.close()
    print(f"PASS {width}×{height} 터치 감상 · 평가 · 내보내기 · 이어보기")


def main():
    if not __debug__:
        raise SystemExit("검증문을 사용하도록 Python 최적화 옵션을 해제하세요.")
    episodes = published()
    sys.dont_write_bytecode = True
    from preview import edge, server, snap, sync_playwright

    # 프로필과 다운로드 임시본도 test 안에만 두고 종료 시 정리한다.
    with TemporaryDirectory(dir=TEST, prefix="journey-browser-") as temp:
        os.environ.update(TMP=temp, TEMP=temp, TMPDIR=temp)
        srv, url = server()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    executable_path=edge, headless=True, downloads_path=temp,
                    args=["--disable-background-networking", "--disable-sync", "--no-proxy-server",
                          "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
                )
                try:
                    for width, height in ((412, 892), (900, 1150)):
                        run_width(browser, url, episodes, width, height, snap)
                finally:
                    browser.close()
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    main()

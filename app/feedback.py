"""Read Android reviews into a separate, append-only history in the studio backup tree.

Call route() from Handler._route under the studio's LOCK. No character scans,
path resolution from the export, or writes to lore/studio records.
"""
import hashlib
import json
import math
import re
import time
from collections import defaultdict

EXPORT = "rpg-review-v1"
ARCHIVE = "rpg-feedback-v1"
MAX_BYTES = 8 * 1024 * 1024
MAX_TIME = 8640000000000000  # ECMAScript Date range, milliseconds
KINDS = ("episode", "character", "technique", "background", "art")
FIELDS = {
    "id": 512, "episodeId": 256, "panelId": 256, "characterId": 128,
    "src": 2048, "technique": 512, "location": 512, "memo": 65536,
    "status": 96, "category": 128, "kind": 32,
}


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("중복된 JSON 키")
        result[key] = value
    return result


def _invalid_number(_):
    raise ValueError("유효하지 않은 숫자")


def _decode(raw):
    return json.loads(raw.decode("utf-8-sig"), object_pairs_hook=_unique,
                      parse_constant=_invalid_number)


def _text(value, limit, field):
    if not isinstance(value, str) or len(value) > limit or "\0" in value:
        raise ValueError(f"{field} 문자열과 길이를 확인해 주세요.")
    if re.search(r"[\ud800-\udfff]", value):
        raise ValueError(f"{field} 문자가 손상됐습니다.")
    return value


def _review(row):
    if not isinstance(row, dict):
        raise ValueError("평가는 객체여야 합니다.")
    result = {}
    for field, limit in FIELDS.items():
        value = row.get(field)
        if value is not None and value != "":
            text = _text(value, limit, field)
            if text.strip():
                result[field] = text
    if "kind" in result and result["kind"] not in KINDS:
        raise ValueError("지원하지 않는 평가 유형입니다.")
    for field in ("no", "index", "at"):
        value = row.get(field)
        if value is not None:
            # Android uses -1 for a whole episode, not a panel.
            if field == "index" and type(value) is int and value == -1:
                continue
            if type(value) is not int or not 0 <= value <= (MAX_TIME if field == "at" else 2**31-1):
                raise ValueError(f"{field} 값이 잘못됐습니다.")
            result[field] = value

    cast = row.get("cast")
    if cast is not None:
        if not isinstance(cast, list) or len(cast) > 512:
            raise ValueError("등장인물 목록을 확인해 주세요.")
        ids = [_text(cid, 128, "cast") for cid in cast]
        if any(not cid.strip() for cid in ids):
            raise ValueError("빈 등장인물 ID가 있습니다.")
        if ids:
            result["cast"] = list(dict.fromkeys(ids))

    scores = row.get("scores")
    if scores is not None:
        if not isinstance(scores, dict) or len(scores) > 128:
            raise ValueError("점수 목록을 확인해 주세요.")
        for label, score in scores.items():
            if not _text(label, 128, "scores").strip():
                raise ValueError("빈 평가 항목이 있습니다.")
            if score is None:
                continue  # Unrated items never contribute a zero.
            if type(score) not in (int, float) or not 1 <= score <= 10 or not math.isfinite(score):
                raise ValueError("점수는 1~10 사이의 숫자여야 합니다.")
            result.setdefault("scores", {})[label] = int(score) if score == int(score) else score
    if not any(k in result for k in ("memo", "scores", "status", "category")):
        raise ValueError("점수, 메모, 상태 또는 분류가 필요합니다.")
    return result


def _incoming(v, h):
    if h.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
        raise v.ApiError("JSON 파일만 가져올 수 있습니다.", 415)
    length = h.headers.get("Content-Length", "")
    if not re.fullmatch(r"[0-9]{1,10}", length) or not int(length):
        raise v.ApiError("파일 크기를 확인해 주세요.", 400)
    if int(length) > MAX_BYTES:
        raise v.ApiError("한 번에 8MB까지 가져올 수 있습니다.", 413)
    raw = h._body()
    if len(raw) != int(length):
        raise v.ApiError("파일을 끝까지 읽지 못했습니다.", 400)
    try:
        payload = _decode(raw)
    except (ValueError, RecursionError):
        raise v.ApiError("UTF-8 JSON 파일의 형식을 확인해 주세요.", 400) from None
    if not isinstance(payload, dict) or payload.get("format") != EXPORT:
        raise v.ApiError("모바일 앱에서 내보낸 rpg-review-v1 파일을 선택해 주세요.", 400)
    rows = payload.get("reviews")
    if not isinstance(rows, list) or len(rows) > 10000:
        raise v.ApiError("평가 목록이 없거나 1만 건을 초과했습니다.", 400)
    reviews = []
    for pos, row in enumerate(rows, 1):
        try:
            reviews.append(_review(row))
        except ValueError as exc:
            raise v.ApiError(f"{pos}번째 평가를 확인해 주세요. {exc}", 400) from None
    return reviews


def _storage(v):
    # This is the only file this module reads or writes. Reject redirected paths.
    path = v.STORE / "_세계관" / "feedback.json"
    if path.resolve() != v.STORE.resolve() / "_세계관" / "feedback.json":
        raise v.ApiError("평가 보관 경로가 변경됐습니다. 저장 위치를 확인해 주세요.", 409)
    return path


def _load(v, path):
    try:
        raw = path.read_bytes()
    except FileNotFoundError:
        return []
    try:
        data = _decode(raw)
        if (not isinstance(data, dict) or set(data) != {"format", "versions"}
                or data["format"] != ARCHIVE or not isinstance(data["versions"], list)):
            raise ValueError
        for item in data["versions"]:
            if (not isinstance(item, dict) or set(item) != {"review", "importedAt"}
                    or type(item["importedAt"]) is not int or not 0 <= item["importedAt"] <= MAX_TIME
                    or _review(item["review"]) != item["review"]):
                raise ValueError
        return data["versions"]
    except (ValueError, RecursionError):
        raise v.ApiError("저장된 평가 이력을 확인할 수 없어 덮어쓰지 않았습니다. 백업을 확인해 주세요.", 409) from None


def _fingerprint(review):
    body = json.dumps(review, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


def _merge(v, path, incoming):
    versions = _load(v, path)
    groups = defaultdict(list)
    seen = set()

    def add(item):
        row = item["review"]
        digest = _fingerprint(row)
        if digest in seen:
            return "duplicate"
        seen.add(digest)
        # Without a stable ID, never guess identity from a shared cut or character.
        key = "id:" + row["id"] if "id" in row else "sha256:" + digest
        existing = bool(groups[key])
        groups[key].append(item)
        return "revision" if existing else "added"

    for item in versions:
        add(item)
    stats = dict(added=0, revision=0, duplicate=0)
    now = time.time_ns() // 1000000
    for row in incoming or ():
        item = dict(review=row, importedAt=now)
        change = add(item)
        stats[change] += 1
        if change != "duplicate":
            versions.append(item)

    # Stable order keeps the first seen version on timestamp ties. Older exports
    # can fill gaps in history, but must never roll back the current review.
    for history in groups.values():
        history.sort(key=lambda item: item["review"].get("at", -1), reverse=True)
    result = {"items": [{"key": k, "versions": history} for k, history in groups.items()]}
    if stats["added"] or stats["revision"]:
        path.parent.mkdir(parents=True, exist_ok=True)
        v.write_json(path, {"format": ARCHIVE, "versions": versions})
        v.changed(result)
    if incoming is not None:
        result["stats"] = stats
    return result


def route(v, h, method, path, q):
    if method == "GET" and path == "/api/feedback":
        incoming = None
    elif method == "POST" and path == "/api/feedback/import":
        incoming = _incoming(v, h)
    else:
        raise v.ApiError("평가 요청 경로를 확인해 주세요.", 404)
    try:
        return _merge(v, _storage(v), incoming)
    except (OSError, RuntimeError):
        raise v.ApiError("평가 파일을 읽거나 저장하지 못했습니다. 권한과 디스크 공간을 확인해 주세요.", 500) from None

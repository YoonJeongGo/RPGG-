"""E의 편찬 전 원고를 감수한다. 원본과 편찬 결과에는 쓰지 않는다."""
from pathlib import Path
from collections import Counter, defaultdict
from datetime import date
import hashlib
import json
import re

ROOT = Path(r'E:\RPG게임 일러스트 모음집')
APP = ROOT / 'app'
ARCHIVE = ROOT / '보관함'
REPORT = ROOT / '.build' / '감수-인물.json'
EDITS = APP / 'canon_edits.json'
H = re.compile('[0-9a-f]{12}')
LINK = re.compile(r'\{\{([0-9a-f]{12})\}\}')
KINDS = ('profile', 'personal', 'promotion', 'quest', 'voice')
INPUTS = ('saga', 'lives1', 'lives2', 'lives3', 'lives4', 'lives5', 'lives6',
          'bonds', 'newbonds', 'peers', 'rest4', 'tides', 'bell')
AUX = ('bonds_extra', 'clue_notes')
REVISED = {
    '42f023348c79': ('re161', ('쌍검', '쌍칼')),
    'c9235e70471f': ('re168', ('청동빛 의전 쌍검', '의전검사', '쌍검')),
    '6745cd53fcf4': ('re184', ('쌍절곤',)),
    '8b21d04fceef': ('re187', ('쌍절곤', '모래마당지기')),
}
TWINS = ('d7224cbb7756', 'ad102e5011d5')
# 문맥을 확인한 원문만 사용한다. 친족 호칭은 서술 주체가 분명한 경우에만 대조한다.
NOTES = {
    '10cc44e3b9df': ('남', '남성'), 'ba54d922d61f': ('여', '여성 마법사'),
    '731c03e16e2c': ('남', '남성'), '8deba2d90d34': ('여', '딸로'),
    'ef9904c548f8': ('여', '수녀'), '7175b70cbf94': ('여', '무녀'),
    'a6effdc9fdd8': ('여', '떠난 언니'), 'c5446c0d5127': ('남', '중년 남성'),
    '0a7a2fc226ff': ('여', '자매의 맏이'), '5b50e2f04fdd': ('남', '곡예단의 아들'),
    '55c8ad73a2c6': ('남', '못 자던 누나'), '97e6c9db057b': ('남', '중년 신사'),
    'f01078c2f39d': ('여', '언니의 답장'), '737c723d4ba4': ('여', '농가의 딸'),
    'c50e55641164': ('여', '그녀의 창가'), 'a412acbd0253': ('여', '당당한 여성'),
    'a412acbd0257': ('남', '중년 남성'),
}


def rel(path):
    return path.relative_to(ROOT).as_posix()


def guard(path):
    if not path.resolve().is_relative_to(ROOT) or path.is_symlink():
        raise ValueError(path)


def strings(obj, key=''):
    if isinstance(obj, dict):
        for label, value in obj.items():
            if label not in {'id', 'type', 'characters', 'org', 'region', 'status', 'relationId'}:
                yield from strings(value, f'{key}.{label}' if key else label)
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            yield from strings(value, f'{key}[{i}]')
    elif isinstance(obj, str):
        yield key, obj


def raw(obj):
    return json.dumps(obj, ensure_ascii=False)


def tag(k):
    return '{{' + k + '}}'


def record(k, kind='profile'):
    return ('p' if kind == 'profile' else kind) + '-' + k


def main():
    if Path.cwd().resolve() != ROOT or Path(__file__).resolve() != APP / 'canon_review.py':
        raise RuntimeError('E의 프로젝트 루트에서 app/canon_review.py를 실행해야 합니다.')
    for path in (APP, ARCHIVE, REPORT, EDITS):
        guard(path)
    if not REPORT.parent.is_dir():
        raise FileNotFoundError(REPORT.parent)

    fingerprints = {}
    def read(path):
        guard(path)
        buf = path.read_bytes()
        fingerprints[path] = hashlib.sha256(buf).hexdigest()
        return json.loads(buf.decode('utf-8-sig'))

    source = {}
    for filename, count in [('cast', 248), ('additional', 12)]:
        path = APP / (filename + '.json')
        rows = read(path)
        if len(rows) < count:
            raise ValueError(rel(path))
        for x in rows:
            k = x['id']
            if not H.fullmatch(k) or k in source:
                raise ValueError(k)
            source[k] = (x, rel(path))
    known = set(source)
    outside = [dict(n=x['n'], id=k) for k, (x, _) in source.items() if x['n'] > 260]
    source = {k: v for k, v in source.items() if v[0]['n'] <= 260}
    assert sorted(x['n'] for x, _ in source.values()) == list(range(1, 261))
    cast = {k: x for k, (x, _) in source.items()}
    original = {}
    for path in sorted(ARCHIVE.rglob('info.json')):
        info = read(path)
        k = info['id']
        if k not in cast:
            # 대상 식별을 위해 읽은 후속 인물은 원본 520개의 검증값에 포함하지 않는다.
            del fingerprints[path]
            continue
        if not H.fullmatch(k) or k in original:
            raise ValueError(rel(path))
        management = path.parent / '제작' / '관리.json'
        original[k] = (info, read(management), path, management)
    if original.keys() != cast.keys():
        raise ValueError(('보관함과 배역표 ID 불일치', sorted(original.keys() ^ cast.keys())))

    filenames = {s: APP / (s + '.json') for s in INPUTS + AUX}
    available = {s for s, p in filenames.items() if p.is_file()}
    payload = {s: read(f) for s, f in filenames.items() if s in available}
    extra = {r['id']: r for r in payload.get('bonds_extra', [])}
    if extra:
        assert len(extra) == len(payload['bonds_extra']) == 148
        assert set(extra) <= {r['id'] for r in payload['bonds'][38:] if r['type'] == 'relation'}
    db, origin = {}, {}
    for stem in INPUTS:
        for r in payload.get(stem, []):
            rid = r['id']
            if rid in db:
                raise ValueError('중복 레코드 ' + rid)
            file = stem
            if stem == 'bonds' and rid in extra:
                r, file = extra[rid], 'bonds_extra'
            if stem == 'saga' and r['type'] == 'clue' and 'clue_notes' in payload:
                r['details'].update(payload['clue_notes'][rid])
            db[rid], origin[rid] = r, rel(filenames[file])

    def render(text):
        return LINK.sub(lambda m: original[m[1]][0]['name'] if m[1] in original else m[0], text)

    findings, edits = [], []
    index, links, linked = defaultdict(set), Counter(), defaultdict(set)
    text = {rid: dict(strings(r)) for rid, r in db.items()}
    people = {}
    def issue(code, ids, reason, locations, level='오류', **evidence):
        ids = list(dict.fromkeys(ids))
        findings.append(dict(number=len(findings) + 1, status=level, code=code,
                             characters=ids, reason=reason, locations=locations, **evidence))

    def here(rid, field, snippet=None):
        place = dict(file=origin.get(rid), id=rid, field=field)
        if snippet is not None:
            place['value'] = snippet
        return place

    def change(rid, before, after, code, ids, why, allowed):
        matches = [here(rid, f, before) for f, s in text[rid].items() if before in s]
        if not matches:
            return
        assert {p['field'] for p in matches} <= set(allowed), (rid, matches)
        assert raw(db[rid]).count(before) == len(matches)
        assert LINK.findall(before) == LINK.findall(after)
        edit = dict(id=rid, before=before, after=after)
        if edit not in edits:
            edits.append(edit)
            issue(code, ids, why, matches, '교체안', edit=len(edits), before=before, after=after)

    owned = Counter((r['type'], r['characters'][0]) for r in db.values()
                    if r.get('characters') and (r['type'] in ('profile', 'personal', 'promotion', 'voice')
                    or r['type'] == 'quest' and r.get('category') in ('개인', '개인 의뢰')))
    missing_predicate = []
    personal_outside = {record(item['id'], kind) for item in outside for kind in KINDS}
    active = []
    age_mentions = 0
    counts = Counter()
    for rid, r in db.items():
        ids = r.get('characters', [])
        kind = r['type']
        if rid in personal_outside or (ids and not set(ids).intersection(cast)):
            continue
        active.append(rid)
        for k in ids:
            if k not in known:
                issue('미등록 인물', ids, '배역표에 없는 인물 ID가 있습니다.', [here(rid, 'characters', k)])
            index[k].add(rid)
        if not r.get('title', '').strip() or not r.get('body', '').strip():
            issue('빈 제목 또는 본문', ids, '제목이나 본문이 비어 있습니다.', [here(rid, 'title, body')])
        for i, scene in enumerate(r.get('scenes', [])):
            if not all(scene.get(f, '').strip() for f in ['title', 'body']):
                issue('장면 누락', ids, '장면 제목이나 내용이 비어 있습니다.', [here(rid, f'scenes[{i}]')])
        if kind == 'relation':
            if len(ids) != 2 or len(set(ids)) != 2:
                issue('관계 인물', ids, '관계에 두 개의 서로 다른 ID가 필요합니다.', [here(rid, 'characters')])
            when = r.get('year')
            first = r.get('details', {}).get('첫 만남', '')
            if not isinstance(when, int) or any(when < 412 - cast[k]['age'] for k in ids if k in cast):
                issue('만남 연도', ids, '첫 만남 연도가 비었거나 출생 전입니다.', [here(rid, 'year', when)])
            elif first:
                m = re.search(r'회력\s*(\d{3})년', first)
                if m and int(m[1]) != when:
                    issue('만남 연도', ids, '본문의 첫 만남과 연도 필드가 다릅니다.', [here(rid, 'details.첫 만남', first)])
                for k, age in re.findall(r'\{\{([0-9a-f]{12})\}\}\s*(\d+)세', first):
                    age_mentions += 1
                    if k not in ids or k not in known or (k in cast and int(age) != when - 412 + cast[k]['age']):
                        issue('만남 나이', ids, '첫 만남 당시 나이가 출생 연도와 다릅니다.', [here(rid, 'details.첫 만남', first)])
            first_line = r['body'].split('.')[0]
            if first_line.startswith('두 사람의 기억이 겹친 곳에는 ') and not first_line.endswith('다'):
                location = here(rid, 'body', first_line + '.')
                location['fields'] = [f for f, val in text[rid].items() if first_line in val]
                missing_predicate.append(location)
        for path, s in text[rid].items():
            counts['textFields'] += 1
            plain = LINK.sub(' ', s)
            for k in LINK.findall(s):
                links[k] += 1
                linked[k].add(rid)
                if k not in known:
                    issue('잘못된 링크', ids, '본문 링크가 가리키는 원본이 없습니다.', [here(rid, path, tag(k))])
            if '{' in plain or '}' in plain:
                issue('미완성 링크', ids, '해석되지 않는 중괄호가 있습니다.', [here(rid, path, s[:140])])
            if any(s.count(a) != s.count(b) for a, b in ('“”', '‘’', '()', '[]')):
                issue('닫히지 않은 문장', ids, '인용부호 또는 괄호의 짝이 맞지 않습니다.', [here(rid, path, s[:140])])
            m = re.search(r'�|[ㄱ-ㅎㅏ-ㅣ一-鿿ぁ-ヿА-я]|[A-Za-z]{3,}|@@|미작성|작성 예정|임시 문구|^\s*(?:미정|미완성|없음\?)\s*$|[·,/(“‘]\s*$', plain.rstrip() if not s.endswith('}}') else plain + '인물')
            if m:
                issue('잔여 문구', ids, '원고의 잘림이나 다른 문자 혼입을 확인해야 합니다.',
                      [here(rid, path, plain[max(0, m.start()-20):m.end()+28])], '확인 필요')
            for m in re.finditer(r'\{\{([0-9a-f]{12})\}\}([은는이가을를과와])(?=\s|$)', s):
                k, particle = m.groups()
                if k not in original:
                    continue
                name = original[k][0]['name']
                if not '가' <= name[-1] <= '힣':
                    continue
                counts['particles'] += 1
                closed = (ord(name[-1]) - ord('가')) % 28 != 0
                ok, bad = ('은이을과', '는가를와') if closed else ('는가를와', '은이을과')
                if particle not in bad:
                    continue
                # 이 문형에서만 '와'가 동사나 인용어일 가능성이 없다.
                if (particle == '와' and closed and kind == 'quest' and
                    ((path == 'body' and re.match(r' \{\{[a-f0-9]{12}\}\}의 대화를', s[m.end():]))
                     or (path == 'details.시작 조건' and s[m.end():].startswith(' 대화')))):
                    change(rid, tag(k) + '와 ', tag(k) + '과 ', '인명 조사', [k],
                           f'원본 이름 {tag(k)}의 끝 음절에 받침이 있어 대화 상대를 잇는 조사는 ‘과’입니다.', [path])
                else:
                    issue('인명 조사', [k], f'이름을 표시한 뒤 조사 ‘{ok[bad.index(particle)]}’가 맞는지 확인해야 합니다.',
                          [here(rid, path, s[max(0, m.start()-14):m.end()+18])], '확인 필요')

    if missing_predicate:
        issue('관계편 첫 문장', sorted({k for p in missing_predicate for k in db[p['id']]['characters']}),
              '장소를 나타내는 ‘곳에는’ 뒤에서 명사구만 남기고 문장이 끝납니다. 각 사건에 맞는 서술어가 달라 일괄 교체하지 않았습니다.',
              missing_predicate, '확인 필요')

    designs = []
    for k, (x, roster) in source.items():
        info, m, ipath, mpath = original[k]
        memo = info.get('memo', '')
        n = x['n']
        p = record(k)
        ids = [record(k, t) for t in KINDS]
        if not all(rid in db for rid in ids):
            raise RuntimeError(('개인편 파일이 완성되지 않았습니다.', k, set(ids) - db.keys()))
        profile, life, promo, quest, voice = [db[rid] for rid in ids]
        d = profile['details']
        birth = 412 - x['age']
        memo_gender = NOTES.get(k)
        if memo_gender and memo_gender[1] not in memo:
            memo_gender = None
        terms = re.findall(r'\b(woman|man|female|male|boy|girl|his|her|he|she)\b', m.get('prompt', '').lower())
        hints = {'여' if t in ('woman', 'female', 'girl', 'her', 'she') else '남' for t in terms}
        base = promo['scenes'][0]['title']
        gear = ' · '.join(m['equipment'])
        home = d['고향']
        people[k] = dict(n=n, id=k, name=info['name'], roster=roster, info=rel(ipath), management=rel(mpath),
                         gender=x['gender'], memoGender=memo_gender[1] if memo_gender else None,
                         managementGender=sorted(hints), age=x['age'], birthYear=birth,
                         birthday=d['생일'], cls=ipath.parents[1].name, job=m['job'], gear=gear,
                         home=home, region=profile['region'], org=profile['org'], fullName=d['본명'],
                         records=ids, base=base, personalScenes=len(life['scenes']),
                         promotionScenes=len(promo['scenes']), voiceLines=len(voice['details']),
                         associatedRecords=len(index[k] | linked[k]), textReferences=links[k])
        def verify(label, expected, actual, file, field, rid=None):
            counts['comparisons'] += 1
            if expected != actual or type(expected) != type(actual):
                issue(label, [k], f'{label} 대조 결과가 다릅니다.',
                      [dict(file=file, id=rid or k, field=field)], expected=expected, actual=actual)

        for rid, kind in zip(ids, KINDS):
            r = db[rid]
            if kind != 'quest' or r.get('category') in ('개인', '개인 의뢰'):
                verify('주인공별 건수', 1, owned[kind, k], origin[rid], 'type', rid)
            verify('레코드 종류', kind, r['type'], origin[rid], 'type', rid)
            verify('주인공 ID', k, next(iter(r.get('characters', [])), None), origin[rid], 'characters[0]', rid)
        verify('원본 이름', info['name'], x['name'], roster, 'name')
        verify('보관함 이름', info['name'], ipath.parent.name, rel(ipath), '상위 폴더')
        verify('계열', ipath.parents[1].name, x['cls'], roster, 'cls')
        for key in ('heightCm', 'weightKg', 'job', 'description', 'stage'):
            verify('제작 정보 ' + key, m[key], x[key], roster, key)
        verify('고유 요소', gear, x['gear'], roster, 'gear')
        if memo_gender:
            counts['memoGender'] += 1
            verify('메모 성별', memo_gender[0], x['gender'], roster, 'gender')
        if len(hints) == 1:
            counts['managementGender'] += 1
            verify('제작 기록 성별', next(iter(hints)), x['gender'], roster, 'gender')
        if not memo.strip():
            issue('빈 원본 메모', [k], '원본 메모가 비어 있어 이름과 계열은 보관함, 직업과 소지품은 제작 기록으로 대조했습니다.',
                  [dict(file=rel(ipath), field='memo')], '자료 제한')
        if n >= 39:
            for label, key in [('직업', 'job'), ('외형', 'look'), ('고유 요소', 'gear')]:
                term = re.search('^' + label + r':\s*(.*)', memo, re.M)
                verify('메모 ' + label, term[1].strip().rstrip('.') if term else None,
                       x[key].rstrip('.'), roster, key)
            intro = re.search(r'^인물 소개:\s*(.*)', memo, re.M)
            if intro:
                verify('메모 인물 소개', True, intro[1].strip() in x['description'], roster, 'description')
            else:
                verify('메모 내력', True, x['description'] in memo, roster, 'description')
        full = d['본명']
        verify('성 포함 본명', info['name'], render(full), origin[p], 'details.본명', p)
        if LINK.search(full):
            verify('본명 링크', tag(k), full, origin[p], 'details.본명', p)
        for key in ('region', 'org', 'age', 'gender'):
            verify('프로필 ' + key, x[key], profile.get(key), origin[p], key, p)
        verify('출생 연도', birth, profile.get('birthYear'), origin[p], 'birthYear', p)
        verify('프로필 계열', x['cls'], d.get('계열'), origin[p], 'details.계열', p)
        verify('프로필 직업', True, any(x['job'] in d[f] for f in ('직업', '직책')), origin[p], 'details.직업, 직책', p)
        verify('프로필 소지품', True, any(gear in v for v in d.values()), origin[p], 'details', p)
        if n >= 75:
            verify('프로필 외형', x['look'].rstrip('.'), d['외형'].rstrip('.'), origin[p], 'details.외형', p)
        elif n >= 39 and n not in (57, 62, 71):
            verify('외형과 복장', x['look'], d['외형'] + ', ' + d['복장'], origin[p], 'details.외형, 복장', p)
        verify('기본 직업', True, x['job'] in base, origin[ids[2]], 'scenes[0].title', ids[2])
        for stage in ('기본', '1차', '2차', '3차'):
            verify('전직 단계 ' + stage, True, any(stage in s['title'] for s in promo['scenes']), origin[ids[2]], 'scenes', ids[2])
        verify('개인편 장면 수', 8, len(life['scenes']), origin[ids[1]], 'scenes', ids[1])
        verify('상황 대사 수', 19, sum(bool(v.strip()) for v in voice['details'].values()), origin[ids[4]], 'details', ids[4])
        verify('고향 기재', True, bool(home.strip()), origin[p], 'details.고향', p)
        start = life['scenes'][0]['body']
        if n <= 148:
            verify('개인편 고향', True, home in start, origin[ids[1]], 'scenes[0].body', ids[1])
        elif n <= 198:
            verify('개인편 출생지', True, home.split(' · ')[-1] in start, origin[ids[1]], 'scenes[0].body', ids[1])
        for rid, field, sentence in [(p, 'details.생일', d['생일']), (ids[1], 'scenes[0].body', start)]:
            year = re.search(r'(\d{3})년', sentence)
            if year:
                counts['birthYearsInText'] += 1
                verify('본문 출생 연도', birth, int(year[1]), origin[rid], field, rid)
            md = re.search(r'(\d+)월\s*(\d+)일', sentence)
            if md:
                counts['birthDatesInText'] += 1
                try:
                    date(birth, int(md[1]), int(md[2]))
                except ValueError:
                    issue('생일', [k], '달력에 없는 월일입니다.', [here(rid, field, md[0])])
                if rid != p:
                    verify('생일 월일', True, md[0] in d['생일'], origin[rid], field, rid)
            elif rid == p:
                issue('생일 누락', [k], '생일에 월일이 없습니다.', [here(rid, field, sentence)])
        if '신체' in d:
            verify('신체 치수', [str(x['heightCm']), str(x['weightKg'])],
                   re.findall(r'([0-9.]+)\s*(?:cm|kg)', d['신체']), origin[p], 'details.신체', p)
        if '전쟁이 나기' in start:
            when = re.search(r'전쟁이 나기 (두|다섯) 해 전', start)
            if when:
                verify('귀로전쟁과 출생', 382 - (2 if when[1] == '두' else 5), birth, origin[ids[1]], 'scenes[0].body', ids[1])
        for field, line in text[p].items():
            for val in re.findall(r'(?<!\d)(\d{2})세(?=$|[^가-힣])', line):
                verify('프로필 본문 나이', x['age'], int(val), origin[p], field, p)
        if k in REVISED:
            revision, superseded = REVISED[k]
            image = info['images'][0]
            verify('디자인 판본', revision, m.get('revision'), rel(mpath), 'revision')
            verify('대표 이미지 지정', '02_새디자인.png', image, rel(ipath), 'images[0]')
            verify('최신 검토 메모', True, gear in m['imageNotes'].get(image, ''), rel(mpath), 'imageNotes')
            refs = sorted(index[k] | linked[k])
            matched = [rid for rid in refs if any(gear in s for s in text[rid].values())]
            stale, others = [], set()
            for rid in refs:
                owner = next(iter(db[rid].get('characters', [])), None)
                for field, s in text[rid].items():
                    if owner in cast and owner != k and rid == record(owner, 'promotion'):
                        for key in ('job', 'gear'):
                            label = cast[owner][key]
                            if label in s and any(old in label for old in superseded):
                                others.add(owner)
                                s = s.replace(label, '')
                    for old in superseded:
                        if old in s:
                            stale.append(here(rid, field, old))
            if stale:
                issue('구 디자인 표현', [k], '같은 장면에서 다른 인물의 물건을 지칭하는지 확인해야 합니다.', stale, '확인 필요')
            for rid in ids[:3]:
                verify('개편 소지품', True, rid in matched, origin[rid], '본문 또는 상세', rid)
            designs.append(dict(id=k, name=info['name'], revision=revision, image=image,
                                note=m['imageNotes'][image], job=m['job'], gear=gear,
                                checked=refs, currentWording=matched,
                                otherOwners=sorted(others), previousWording=stale))

    # 이명 후보를 본명으로 쓰거나 동명이인을 이름만으로 해석하지 않는다.
    old_name_hits = []
    for k, person in people.items():
        candidate = original[k][1].get('nameIdea', '')
        if len(candidate) < 2 or candidate == person['name']:
            continue
        rx = re.compile(r'(?<![가-힣])' + re.escape(candidate) + r'(?=$|[^가-힣]|[이는과을가를와은])')
        old_name_hits.extend(here(rid, path, candidate) for rid in person['records']
                            for path, s in text[rid].items() if rx.search(s))
    if old_name_hits:
        issue('이름 후보 잔존', [], '제작 중 후보였던 표기가 개인편에 남아 있습니다. 동음이의어 여부를 확인해야 합니다.',
              old_name_hits, '확인 필요')
    a, b = TWINS
    assert original[a][0]['name'] == original[b][0]['name'] and a != b
    for k, other in ((a, b), (b, a)):
        for rid in people[k]['records']:
            if any(cast[other]['gear'] in s for s in text[rid].values()):
                issue('동명이인 소지품', [k, other], '상대의 소지품을 언급한 문맥을 확인해야 합니다.',
                      [here(rid, '본문 또는 상세', cast[other]['gear'])], '확인 필요')
    pair = [rid for rid, r in db.items() if all(k in r.get('characters', []) for k in TWINS)]
    for rid in ('rel-18-23', 'rq-18-23'):
        if rid not in pair:
            issue('동명이인 관계', list(TWINS), '두 원본 ID가 함께 필요합니다.', [here(rid, 'characters')])
    surname = 'a412acbd0249'
    short = original[surname][0]['name'][1:]
    short_hits = [here(rid, path, short) for rid in sorted(index[surname] | linked[surname])
                  for path, s in text[rid].items() if re.search('(?<![가-힣])' + re.escape(short), s)]
    if short_hits:
        issue('성 생략 확인', [surname], '원본 성을 뺀 호칭의 맥락을 확인해야 합니다.', short_hits, '확인 필요')

    k = '9b8256663cc6'
    if cast[k]['gender'] == '남' and people[k]['managementGender'] == ['남']:
        change(record(k), '이정표 만드는 어머니와 오빠 같은 사촌', '이정표 만드는 어머니와 형 같은 사촌',
               '가족 호칭', [k], '배역표와 제작 기록에서 남성입니다. rel-203-118에서도 연상의 남성을 ‘형’이라 부릅니다.',
               ['details.가족'])
    a1, b1 = 'f370ff0a6fc7', '7a36b1a061b0'
    rid = 'rel-140-114'
    if (db[rid]['characters'] == [a1, b1] and cast[a1]['gender'] == '여' and
            cast[b1]['gender'] == '남' and cast[a1]['age'] > cast[b1]['age']):
        change(rid, '두 아이는 옥상에서만 언니 동생을 그만두고 경주했다',
               '두 아이는 옥상에서만 누나 동생 구분 없이 경주했다', '관계 호칭', [a1, b1],
               '첫 만남 당시 아홉 살인 여자아이와 여섯 살인 남자아이입니다. 함께 맡겨진 아이들의 서열을 가리키는 말만 바로잡습니다.',
               ['body', 'public', 'details.결정적 기억'])
    k = 'd8f4572bef80'
    for rid, path in [(record(k), 'details.고향'), (record(k, 'personal'), 'scenes[0].body')]:
        change(rid, '연루 연루 뒤뜰극장', '연루 뒤뜰극장', '지명 중복', [k],
               '같은 인물의 거주지와 첫 장면 제목에서 도시명은 한 번만 나옵니다.', [path])
    k = '587a34bb55e5'
    loc = [here(rid, field, s[:100]) for rid in people[k]['records'] for field, s in text[rid].items() if '누이' in s]
    if loc and cast[k]['gender'] == '여':
        issue('가족 호칭의 기준', [k], '여성 주인공의 가족란과 유년기에 ‘누이’가 나옵니다. 외삼촌을 기준으로 한 호칭인지, 주인공의 자매인지와 손위·손아래가 확정되지 않아 교체를 보류했습니다.', loc, '확인 필요')
    k = 'c5446c0d5127'
    info, _, ipath, _ = original[k]
    if '중년 남성' in info['memo'] and cast[k]['age'] < 30:
        loc = [dict(file=rel(ipath), field='memo', value='삭발한 흑인 중년 남성'),
               dict(file=source[k][1], id=k, field='age', value=cast[k]['age']),
               here(record(k), 'details.외형', db[record(k)]['details']['외형']),
               here(record(k, 'promotion'), 'scenes[0].details.외형', db[record(k, 'promotion')]['scenes'][0]['details']['외형']),
               here(record(k, 'personal'), 'scenes[1].body', db[record(k, 'personal')]['scenes'][1]['body'][:98])]
        issue('외형 나이와 연령', [k], '원본은 중년 남성으로 설명합니다. 배역표와 프로필은 26세이고 출생 연도는 386년입니다. 유년기부터 희끗한 수염 탓에 선배 대접을 받았다는 서술도 있어 실제 연령과 외관 중 어느 쪽을 뜻하는지 확인이 필요합니다.', loc, '확인 필요')

    # 편찬기와 같은 JSON 문자열 치환을 메모리에서 재현한다. 연결과 구조는 불변이다.
    simulated = {}
    replaced = 0
    for edit in edits:
        rid, old, new = (edit[f] for f in ('id', 'before', 'after'))
        src = simulated.get(rid, db[rid])
        body = raw(src)
        assert old in body and old not in new
        dst = json.loads(body.replace(old, new))
        assert {path: s.replace(old, new) for path, s in strings(src)} == dict(strings(dst))
        assert dst['id'] == rid and dst.get('characters') == src.get('characters')
        assert LINK.findall(raw(dst)) == LINK.findall(body)
        replaced += body.count(old)
        simulated[rid] = dst
    assert all(e['before'] not in raw(simulated[e['id']]) for e in edits)

    # 148건과 같은 공통 원고 문제는 인물 설정 오류와 별도로 집계한다.
    levels = ('오류', '확인 필요', '교체안', '자료 제한')
    for k, person in people.items():
        related = [f for f in findings if k in f['characters']]
        direct = [f for f in related if f['code'] != '관계편 첫 문장']
        person['findings'] = [f['number'] for f in related]
        person['status'] = next((level for level in levels if any(f['status'] == level for f in direct)), '대조 통과')
    core = {rid for p in people.values() for rid in p['records']}
    assert len(core) == 1300 and core <= set(active)
    counts.update(people=len(people), infoFiles=len(original), managementFiles=len(original),
                  records=len(active), personalRecords=len(core), relatedRecords=len(active)-len(core),
                  relationshipAges=age_mentions, links=sum(links.values()), replacedBonds=len(extra),
                  patches=len(edits), patchRecords=len(simulated), patchOccurrences=replaced)
    assert sum(path.is_relative_to(ARCHIVE) for path in fingerprints) == 2 * len(people)
    report = dict(
        status='감수 완료 · 교체안 미적용', baseline='회력 412년 12월 31일',
        scope='배역표 1~260번과 해당 인물이 등장하는 편찬 전 원고. 후속 인물의 개인편은 제외하며, 공동 기록에서는 링크 유효성만 대조합니다.',
        outside=outside, counts=counts, types=Counter(db[rid]['type'] for rid in active),
        byStatus=Counter(p['status'] for p in people.values()),
        byFinding=Counter(f['code'] for f in findings),
        criteria=[
            '보관함 ID로만 결합합니다. 본명은 info.json의 이름 전체를 그대로 비교합니다. 제작 중 이름 후보를 성씨의 근거로 쓰지 않습니다.',
            '계열은 보관함 경로, 직업과 소지품은 제작 기록과 원본 메모를 봅니다. 각 장비는 명칭만 비교합니다. 그림은 판독하지 않았습니다.',
            '성별은 인물 본인을 가리키는 원문과 제작 기록에 명시된 경우 대조했습니다. 근거가 없는 인물은 배역표와 프로필의 일치까지만 확인했습니다.',
            '고향은 유년기·출생 서술과 대조합니다. 제작 기록의 origin은 제작 구분입니다. 현 소속지와 출생지가 같다고 가정하지 않습니다.',
            '연령은 412에서 출생 연도를 뺍니다. 과거 사건의 후대 조사자를 사건 당시 목격자로 간주하지 않습니다.',
            '개인별 상태는 직접 지적 사항을 기준으로 합니다. 여러 관계편에 공통인 문장 문제는 findings에 따로 묶습니다.',
            '개인편 다섯 종류와 연결 원고의 구조·표기·링크를 전수 검사했습니다. 문맥 판단이 필요한 표현은 교체안에서 제외했습니다.',
        ],
        inputs=[dict(file=rel(path), records=len(payload[stem]), sha256=fingerprints[path])
                for stem, path in filenames.items() if stem in payload] +
               [dict(file=rel(path), sha256=fingerprints[path]) for path in (APP / 'cast.json', APP / 'additional.json')],
        archiveSha256=hashlib.sha256(''.join(rel(f) + ':' + h + '\n' for f, h in sorted(fingerprints.items())
                                             if f.is_relative_to(ARCHIVE)).encode('utf-8')).hexdigest(),
        focus=dict(redesigns=designs, homonyms=dict(characters=list(TWINS), sharedRecords=pair,
                   checks='두 원본 ID와 각자의 계열·직업·소지품을 대조했습니다. 둘을 함께 부르는 편지 제목과 별칭은 유지합니다.'),
                   fullNames=dict(checked=len(people), surnameCase=surname, original=original[surname][0]['name'],
                                  candidateHits=old_name_hits, shortenedHits=short_hits),
                   explicitMemo=dict(id='ba54d922d61f', quote=people['ba54d922d61f']['memoGender'],
                                     gender=people['ba54d922d61f']['gender'])),
        edits=dict(file=rel(EDITS), status='메모리 검증 통과 · 원본 미수정', numbering='findings의 edit는 1부터 시작하는 배열 순번입니다.'),
        findings=findings, people=sorted(people.values(), key=lambda p:p['n']))
    if {s for s, p in filenames.items() if p.is_file()} != available:
        raise RuntimeError('감수 중 편찬 입력 파일이 추가되거나 제거됐습니다. 다시 실행하세요.')
    for f, h in fingerprints.items():
        if hashlib.sha256(f.read_bytes()).hexdigest() != h:
            raise RuntimeError('감수 중 원고가 변경됐습니다. 다시 실행하세요. ' + rel(f))
    for f, obj in [(REPORT, report), (EDITS, edits)]:
        guard(f)
        f.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
        assert json.loads(f.read_text(encoding='utf-8')) == obj
    print(raw([counts, report['byFinding'], report['byStatus']]))


if __name__ == '__main__':
    main()

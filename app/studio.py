"""Character production library. Files belong to a character, not its display name."""
import io
import json
import math
import os
import re
import shutil
import tempfile
import urllib.parse
import uuid
import zipfile
from datetime import datetime
from pathlib import Path

CHECKS = "대표 일러스트|T자세 정면|T자세 후면|T자세 좌측면|T자세 우측면|얼굴 상세 자료|복장 및 장신구 자료|장비 일러스트|기본 동작 참고 자료|평타 참고 자료|스킬 참고 자료|스킬 이펙트 자료|3D 모델링|얼굴 및 외형 보정|모델 최적화|전신 리깅|손가락 리깅|머리카락 및 의상 물리 효과|장비 장착 구현|기본 애니메이션 구현|평타 애니메이션 구현|스킬 애니메이션 구현|Godot 연동|인게임 테스트|최종 검수".split("|")
STATES = ["미작업", "작업 중", "완료", "수정 필요", "해당 없음"]
MODEL = CHECKS[1:5] + ["얼굴 정면", "얼굴 측면", "복장 상세", "장신구 상세"]
MOTION = "기본 대기|전투 대기|걷기 왼발|걷기 오른발|달리기 왼발|달리기 오른발|점프 준비|공중 자세|착지|피격|회피|기절|쓰러지는 과정|쓰러진 상태|승리 동작".split("|")
SHARED = "기본 대기 걷기 달리기 점프 착지 피격 회피 기절 쓰러짐 승리".split()
OUTPUT = "Tripo 생성 원본|3D 모델링 수정본|Blender 프로젝트 원본|전신 리깅 완료본|손가락 리깅 완료본|장비 분리 완료본|애니메이션 적용본|최적화 완료본|Godot 적용본|360도 모델 미리보기|인게임 테스트 영상".split("|")
FORMATS = set("png jpg jpeg webp gif bmp avif mp4 glb gltf fbx obj blend tscn tres zip bin".split())
PHOTO = set("png jpg jpeg webp bmp avif".split())
TABS = ["기본 정보", "3D 모델링 자료", "무기 및 장비", "기본 애니메이션", "평타 애니메이션", "스킬 및 필살기", "3D 제작 결과물"]
SCHEMA = dict(checks=CHECKS, states=STATES, tabs=TABS, shared=SHARED, output=OUTPUT, formats=sorted(FORMATS))
MANIFEST = "제작/관리.json"
MEASUREMENTS = {"heightCm":"cm","weightKg":"kg"}


# 원화 키는 모션 단계 및 사용자가 편집하는 '공격 횟수'와 독립적이다.
ATTACK_ART = ("1타 일러스트", "2타 일러스트", "3타 일러스트")
ART_LABELS = {"blade":"도검 단독 원화", "combat": "전투 준비 전신 · 리깅 기준", "sheath": "검집 단독 원화"}
ART_LABELS.update(zip(ATTACK_ART, ("1타 · 첫 충격", "2타 · 짧은 연결", "3타 · 결정적 순간")))
ART_DIRECTIONS = {
    "근접": (
        "몸의 실루엣과 옷자락이 한 방향으로 뻗는 순간. 앞쪽 윤곽에 굵고 짧은 초승달 모양의 빛을 한 번 남긴다.",
        "첫 빛의 끝이 반대쪽으로 접히듯 이어진다. 옷자락의 방향만 살짝 바뀌고 가느다란 잔광 한 줄이 남는다.",
        "전신의 긴 대각선과 역광이 한순간에 맞물린다. 가장 넓은 빛의 호가 화면을 가르고, 발밑에서 타원형 충격파가 번진다. "
        "가까운 파편은 크게, 먼 빛가루는 작게 멈춰 묵직한 충격을 강조한다.",
    ),
    "원거리": (
        "인물 옆에 선명한 섬광 하나가 맺히고 뚜렷한 빛줄기가 빈 공간을 가로지른다. 원경의 작은 파문으로 거리를 보여 준다.",
        "첫 궤적 아래로 더 가늘고 짧은 잔상이 스친다. 빛의 면적을 줄이고 빠르게 뒤따르는 반짝임만 남긴다.",
        "가까운 인물과 먼 빛의 중심을 한 줄기의 눈부신 궤적으로 잇는다. 끝점에서 거대한 빛의 꽃이 터지고 "
        "겹겹의 파문이 전경까지 밀려온다. 역광을 받은 머리카락과 옷자락이 동시에 떠오르는 순간을 포착한다.",
    ),
    "마법": (
        "응축된 빛이 단번에 피어나며 선명한 고리 하나를 만든다. 얼굴과 소매 안쪽에 비친 빛까지 또렷하게 그린다.",
        "고리가 가는 실처럼 접혀 다음 장면으로 흐른다. 작은 불빛 몇 점만 리듬을 잇고 주변 명암은 잠시 잦아든다.",
        "모인 빛이 흰 핵으로 압축됐다가 거대한 광륜으로 폭발하는 찰나. 서로 다른 깊이의 빛무늬가 꽃잎처럼 펼쳐지고 "
        "전신에 강한 테두리 빛이 돈다. 크게 솟구친 천과 공중에 멈춘 빛의 조각으로 절정을 표현한다.",
    ),
}
COMBAT_BRIEF = (
    "전투 대기 애니메이션의 기준이 될 전신 한 컷. 눈높이에서 정면에 가까운 3/4 방향으로, "
    "양발이 같은 바닥면에 닿고 무게중심이 안정된 준비 자세를 그린다. "
    "팔과 몸통, 양 무릎 사이에 여백을 둬 어깨·팔꿈치·손목·골반·무릎·발목의 위치가 읽히게 한다. "
    "손가락과 신발 끝까지 보이고 머리카락과 옷자락은 자연스럽게 가라앉힌다. "
    "원본의 장식과 소품은 관절을 가리지 않게 구분한다. 과장된 원근, 잔상, 광원 효과, 뼈대선, 소환체는 생략한다."
)
SHEATH_BRIEF = (
    "대표 그림과 어울리는 판타지 검집만 그린다. 원본의 색과 문양, 장식의 좌우 방향을 따르고 "
    "보이지 않는 면은 같은 문양을 절제해 이어 준다. 흰 바탕에 정투영으로 외곽 전체가 보이게 하고 "
    "인물·손·검신·다른 소품·이펙트는 제외한다."
)
# 장비명만 판정한다. '검은', '검정', '원형 칼날', '언월도' 등은 대상이 아니다.
SHEATH_PROP = re.compile(
    r"검집|칼집|(?:검|단도|흑도|태도|환도|장도|쌍도|일본도|카타나|레이피어|대거|소드|세이버|"
    r"단칼|쌍칼|장칼|도검|비수|(?:^|\s)칼)(?=$|[\s·,、/()+&\[\]]|[과와을를의에])"
)


def sheath_props(p):
    return [name for name in p["equipment"] if SHEATH_PROP.search(name)]


def art_slots(p):
    yield "base", "combat"
    for slot in ATTACK_ART:
        yield "attack", slot
    if sheath_props(p):
        yield "gear", "sheath"
        yield "gear", "blade"


def registered_photos(p, folder=None):
    return {(a["group"], a["slot"]) for a in p["assets"]
            if not a.get("deleted") and a["file"].rsplit(".", 1)[-1].lower() in PHOTO
            and (folder is None or (folder / a["file"]).is_file())}


def auto_style(cls, job):
    if cls in ("원거리딜러", "원거리", "궁수", "사수"):
        return "원거리"
    if cls in ("마법사", "성직자", "소환사", "음유시인", "기공사", "자연계"):
        return "마법"
    if cls in ("전사", "격투가", "기사", "암살자", "쌍검사", "봉술가"):
        return "근접"
    if re.search(r"마법|마도사|술사|주술|마녀|법사|소환|정령|사제|무녀|성직|음유|악사|연주|치유", job):
        return "마법"
    if cls == "기술자" or re.search(r"원거리|사수|궁수|총사|포수|투척|저격|드론", job):
        return "원거리"
    return "근접"


def visual_motif(cls, job, props):
    # 시각적 반복 요소만 정한다. 인물의 설정과 능력은 바꾸지 않는다.
    motif = job + " " + props
    for pattern, note in (
        ("중력|궤도 파편", "구체 가장자리의 작은 반사광을 타원 궤도처럼 이어서 깊이를 보여 준다."),
        ("서리|빙각|눈꽃", "얇은 결정의 모서리와 육각형 반사광을 반복한다. 흰 배경 위에서도 윤곽을 구분한다."),
        ("불꽃|화염|홍련|잿불|용암", "옷자락의 굽은 선을 따라 따뜻한 역광과 불티 모양의 빛가루를 흩뿌린다."),
        ("달빛|월광|초승달|월하", "빛무늬의 바깥선을 초승달처럼 가늘게 마무리하고 안쪽에는 부드러운 반사광을 둔다."),
        ("장미|꽃잎|모란", "꽃잎 모양의 빛 조각을 크기와 방향을 달리해 겹친다."),
        ("거울|프리즘|유리|보석", "투명한 면에 비친 색을 잘게 나누고 모서리에만 날카로운 반짝임을 남긴다."),
        ("그림자|먹그림|흑도", "짙은 먹빛 면과 가느다란 밝은 테두리를 대비시켜 흰 배경 위에서 동작이 읽히게 한다."),
        ("바람|풍권|풍력|풍향", "바람을 머금은 옷 주름의 방향을 반투명한 곡선으로 이어 속도감을 표현한다."),
        ("파도|바다|물결|유수", "수면에 반사된 빛처럼 폭이 달라지는 곡선과 작은 물방울 모양의 하이라이트를 반복한다."),
        ("성좌|별|점성|유성", "큰 빛점과 작은 빛점을 엇갈리게 두어 별무늬의 깊이를 살린다."),
    ):
        if re.search(pattern, motif):
            return note
    if cls == "기공사":
        return "손 주변의 기존 기류와 빛무늬를 중심으로 리듬을 그린다. 손가락 실루엣과 빛의 경계를 분리한다."
    if cls == "쌍검사":
        return "짝을 이루는 소품의 문양을 두 가닥의 잔광에 나누어 담는다. 두 선이 겹치는 부분만 한층 밝게 한다."
    if cls == "음유시인":
        return "소리의 여운을 장식과 같은 색의 진동선으로 옮긴다. 음표나 악보 문자는 넣지 않는다."
    if cls == "소환사":
        return "기존 동반자의 윤곽이나 문양을 빛의 가장자리에 반영하고 새로운 존재는 추가하지 않는다."
    if cls == "기술자":
        return "소품의 반사광을 짧은 기하학적 빛무늬로 반복한다. 화면 표시와 숫자는 생략한다."
    if cls == "성직자":
        return "복식의 자수나 상징을 반투명한 빛무늬로 반복한다."
    if props:
        return "고유 소품의 색과 외곽선을 잔광의 색과 형태에 반영한다."
    return "의상에서 가장 눈에 띄는 배색을 잔광에 반복한다."


def appearance(info):
    # 제작 메모의 시각 정보만 인용한다. 전투 방식·스킬 제안은 원본에 그대로 둔다.
    return "\n".join(line.strip() for line in (info.get("memo") or "").splitlines()
                     if re.match(r"^\s*(외형|복장|복장 구성|고정 특징)\s*[:：]", line))


def art_briefs(folder, p, info, used):
    cls = folder.parent.name
    style = p["attack"].get("연출 유형")
    if not isinstance(style, str) or style not in ART_DIRECTIONS:
        style = auto_style(cls, p["job"])
    props = " · ".join(p["equipment"])
    look = appearance(info)
    motif = visual_motif(cls, p["job"], props)
    result = []
    for group, slot in art_slots(p):
        if slot == "combat":
            direction = COMBAT_BRIEF
        elif slot == "blade":
            direction = "도검 단독 소품 원화. 검집, 사람과 배경을 제외하고 장식 색과 전체 실루엣을 유지한다."
        elif slot == "sheath":
            direction = SHEATH_BRIEF
            if cls == "쌍검사" or re.search(r"쌍검|쌍도|한 쌍의 검", props):
                direction += " 한 쌍을 같은 크기로 나란히 배치하고, 두 검집의 장식이 겹치지 않게 한다."
        else:
            beat = ATTACK_ART.index(slot)
            direction = ART_DIRECTIONS[style][beat]
        subject = " · ".join(s for s in (info["name"], cls, p["job"], ART_LABELS[slot]) if s)
        lines = [subject, "고해상도 판타지 RPG 애니메이션 원화. 순백 배경, 글자 없이 한 장면만 그린다."]
        if slot in ("sheath","blade"):
            lines.append("디자인 참고 소품 — " + " · ".join(sheath_props(p)))
        else:
            lines.append("대표 그림과 같은 얼굴·체형·의상·색·재질을 유지한다. 머리부터 양발까지 여백을 남긴 전신 한 명.")
            if look:
                lines.append(look)
            if props and (slot != "combat" or cls not in ("기공사", "소환사")):
                lines.append("고유 시각 요소 — " + props)
            metrics = body_metrics(p)
            if metrics:
                lines.append(f"체격 참고(신발과 장비 제외) {metrics}.")
            if group == "attack":
                lines += [
                    f"기본 공격 3연속 원화 중 {beat+1}타 · {style} 연출. 시각적 충격은 3타 > 1타 > 2타.",
                    "세 장의 시점·인물 크기·화면 진행 방향을 통일한다. 효과는 얼굴과 손, 전신 실루엣을 가리지 않는다.",
                    motif,
                ]
        lines.append(direction)
        result.append(dict(group=group, slot=slot, title=ART_LABELS[slot], brief=direction,
                           prompt="\n".join(lines), ready=(group, slot) in used))
    return result


def body_metrics(p):
    return " · ".join(f"{p[k]} {unit}" for k, unit in MEASUREMENTS.items() if p.get(k))


def profile_fields(v, body):
    fields={}
    for key in MEASUREMENTS:
        if key not in body:
            continue
        value=body[key]
        if value is not None and (type(value) not in (float,int) or not 0 < value < math.inf):
            raise v.ApiError("키와 몸무게는 0보다 큰 숫자를 입력하거나 비워 주세요.")
        fields[key]=value
    if "nameIdea" in body:
        idea=body["nameIdea"]
        if not isinstance(idea,str) or (idea and v.safe_name(idea)!=idea):
            raise v.ApiError("이름 후보를 확인해 주세요.")
        fields["nameIdea"]=idea
    return fields


def uid():
    return uuid.uuid4().hex[:12]


def read(folder):
    path = folder / MANIFEST
    if path.exists():
        p=json.loads(path.read_text(encoding="utf-8"))
    else:
        p=dict(job="", stage="", description="", origin="기존", checks={}, assets=[], links=[],
               equipment=[], attack={}, skills=[], skeleton="인간형", imageNotes={}, deleted=[])
    return {"heightCm":None,"weightKg":None,"nameIdea":"",**p}


def status(p):
    values = [p["checks"].get(k, 0) for k in CHECKS]
    active = len(values) - values.count(4)
    state = (4 if not active else 3 if 3 in values else 2 if values.count(2) == active
             else 1 if 1 in values or 2 in values else 0)
    registered = registered_photos(p)
    return dict(artProgress={slot: (group, slot) in registered for group, slot in art_slots(p)},
                done=values.count(2), total=active, state=state, job=p["job"], stage=p["stage"],
                heightCm=p.get("heightCm"),weightKg=p.get("weightKg"),nameIdea=p.get("nameIdea",""),
                description=p["description"], origin=p["origin"], equipment=p["equipment"],
                skills=[s.get("스킬 이름","") for s in p["skills"]],
                assets=len([a for a in p["assets"] if not a.get("deleted")]))


def attack_slots(p):
    a = p["attack"]
    hits = str(a.get("공격 횟수", ""))
    beats = [*ATTACK_ART, "전투 대기", "공격 준비"]
    hits = hits.lstrip("0")
    if len(hits) <= 3 and hits.isdecimal() and 0 < int(hits) <= 100:
        for n in range(1, int(hits) + 1):
            beats += [f"{n}타 " + s for s in ("시작" if n == 1 else "연결", "핵심", "종료")]
    else:
        beats += ["공격 시작", "핵심 자세", "공격 종료"]
    beats += ["대기 복귀", "이펙트 단독", "참고 GIF", "참고 MP4"]
    return beats


def groups(p):
    beats = attack_slots(p)
    # 횟수 변경 전 동작 자료도 같은 슬롯에서 열고 교체할 수 있게 한다.
    for asset in p.get("assets", []):
        if asset["group"] == "attack" and not asset.get("deleted") and asset["slot"] not in beats:
            beats.append(asset["slot"])
    gear = list(p["equipment"])
    if sheath_props(p) and "sheath" not in gear:
        gear.extend(["sheath","blade"])
    out = {"model":MODEL, "gear":gear, "base":["combat", *MOTION], "attack":beats, "output":OUTPUT,
           "common":SHARED}
    for skill in p["skills"]:
        out["skill-"+skill["id"]] = ["준비", "시전", "발동", "종료", "기본 자세 복귀", "이펙트 단독", "전체 연출", "참고 GIF", "참고 MP4"]
    return out


def storage(folder, group):
    return folder / "제작" / group


def queue(folder, p, info):
    ref = str(folder / info["images"][0]) if info["images"] else ""
    metrics = body_metrics(p)
    tasks = []
    used = registered_photos(p, folder)
    look = appearance(info)
    art = {(a["group"], a["slot"]): a["prompt"] for a in art_briefs(folder, p, info, used)}
    for group, slots in groups(p).items():
        # 스킬 기획·기존 첨부는 유지하되 대기 목록과 ZIP의 생성 지시문에서는 보류한다.
        if group in ("output", "common") or group.startswith("skill-"):
            continue
        extra = ""
        if group == "attack":
            slots = attack_slots(p)  # 이전 동작의 보존용 슬롯은 새 요청에서 제외한다.
            extra = "기본 공격의 시각적 충격은 3타 > 1타 > 2타. 단계 간 구도와 색을 유지한다."
            if p["attack"].get("평타 명칭"):
                extra = f'평타 원화 · {p["attack"]["평타 명칭"]}. ' + extra
        for slot in slots:
            if slot.startswith("참고 ") or (group, slot) in used:
                continue
            # 기존 검집 단독 항목은 계속 열람·등록 가능하되 같은 원화를 두 번 요청하지 않는다.
            if (group == "gear" and slot.rstrip().endswith(("검집", "칼집"))
                    and not SHEATH_PROP.search(slot.rstrip()[:-2]) and ("gear", "sheath") in art):
                continue
            if (group, slot) in art:
                tasks.append(dict(group=group, slot=slot, prompt=art[group, slot], reference=ref,
                                  destination=str(storage(folder, group))))
                continue
            pose = "전신 한 명, 원본 비율, 머리와 양발 끝 여백, 자연스러운 무게중심. 동작을 새로 그리기."
            if group == "gear" or (group == "model" and "상세" in slot):
                pose = "해당 물품만 분리한 게임 소품 원화. 인물과 손, 효과 제거. 외곽선과 중심축 정렬, 전체 보이게."
            elif group == "model" and slot.startswith("T자세"):
                pose = ("정투영, 7~8등신, 수평으로 펼친 양팔과 곧은 팔꿈치, 손목, 빈손의 손가락 다섯 개씩 분리. "
                        "모든 방향에서 양손 엄지가 위, 새끼손가락이 아래. 정면은 손바닥, 후면은 손등과 손톱이 보이게. "
                        "측면은 손끝을 수직으로 배열하고 엄지가 가장 위. 팔을 비틀거나 손을 뒤집지 않기. "
                        "양발 간격 유지. 장비·효과·소환체 제거. 손과 발끝까지 여백. 좌측면은 화면 왼쪽, 우측면은 오른쪽을 향함. "
                        "후면은 보이지 않는 부분을 전면에 근거해 추정.")
            elif slot.startswith("얼굴"):
                pose = "두상 전체와 목까지 확대. 눈매와 머리색, 장식 유지. 중립적인 표정."
            elif slot == "이펙트 단독":
                pose = "인물과 배경 없이 이펙트만 분리. 원본 색과 범위 유지."
            elif "왼발" in slot or "오른발" in slot:
                pose += slot.split()[-1] + "이 앞으로, 반대 팔이 앞으로."
            scale=f"체격 참고(신발과 장비 제외) {metrics}. " if metrics and group!="gear" and slot!="이펙트 단독" else ""
            context = "" if group == "gear" or slot == "이펙트 단독" else look
            prompt = (f'{info["name"]} · {p["job"]} · {slot}. {scale}대표 그림의 디자인·색·재질과 장식을 유지한다. '
                      f'고해상도 애니메이션풍 RPG 원화, 순백 배경, 글자 없이 단일 구도. {pose}\n{context}\n{extra}').strip()
            tasks.append(dict(group=group,slot=slot,prompt=prompt,reference=ref,destination=str(storage(folder,group))))
    return tasks


def active(p, aid, deleted=False):
    return next(a for a in p["assets"] if a["id"] == aid and bool(a.get("deleted")) == deleted)


def upload(v, folder, p, q, stream, length):
    group, slot = q["group"], q["slot"]
    if slot not in groups(p).get(group, []) or (group=="common") != (folder.name=="_공통"):
        raise v.ApiError("등록 항목이 달라졌어요. 다시 선택해 주세요.")
    name = Path(q["name"]).name
    ext = Path(name).suffix.lower()
    if ext[1:] not in FORMATS or length <= 0:
        raise v.ApiError("지원하지 않는 형식이거나 빈 파일이에요.")
    before = active(p,q["replace"]) if q.get("replace") else None
    if before and (before["group"], before["slot"]) != (group,slot):
        raise v.ApiError("교체할 항목이 다릅니다")
    target = storage(folder,group)
    target.mkdir(exist_ok=True, parents=True)
    family = before["family"] if before else uid()
    version = 1 + max((a["version"] for a in p["assets"] if a["family"] == family),default=0)
    key = uid()
    dest = target / f"{key}-v{version}{ext}"
    temp = dest.with_suffix(".part")
    try:
        with temp.open("xb") as output:
            while length:
                block = stream.read(min(length,1024*1024))
                if not block:
                    raise v.ApiError("전송이 중단되었습니다")
                output.write(block)
                length -= len(block)
            output.flush()
            os.fsync(output.fileno())
        if ext[1:] in PHOTO | {"gif"}:
            with temp.open("rb") as data:
                if not v.sniff_ext(data.read(32), ""):
                    raise v.ApiError("이미지 형식을 확인해 주세요.")
        temp.replace(dest)
    finally:
        temp.unlink(missing_ok=True)
    a = dict(id=key, group=group, slot=slot, name=name, file=dest.relative_to(folder).as_posix(),
             version=version, family=family, note=q.get("note",""), job=q.get("job",""),
             source=q.get("source","등록"), created=datetime.now().isoformat(timespec="seconds"))
    if before:
        p["assets"].insert(p["assets"].index(before),a)
    else:
        p["assets"].append(a)
    return a


def commit(v, folder, p):
    path = folder / MANIFEST
    path.parent.mkdir(exist_ok=True,parents=True)
    v.write_json(path,p)


def route(v, handler, method, path, q):
    shared = q.get("id") == "common"
    folder = v.STORE/"_공통" if shared else v.find_char(q["id"])
    p = read(folder)
    if method=="GET" and path=="/api/studio":
        common=read(v.STORE/"_공통")
        art = [] if shared else art_briefs(folder, p, v.load_char(folder)[0], registered_photos(p, folder))
        return dict(data=p, groups=groups(p), schema=SCHEMA, common=common["assets"],commonRig=common["skeleton"],
                    art=art, autoStyle=auto_style(folder.parent.name, p["job"]),
                    prefix="/files/"+urllib.parse.quote(folder.relative_to(v.STORE).as_posix())+"/")
    if method=="GET" and path=="/api/queue" and not shared:
        return queue(folder,p,v.load_char(folder)[0])
    if method=="POST" and path=="/api/asset":
        upload(v,folder,p,q,handler.rfile,int(handler.headers.get("Content-Length","0")))
    elif method=="PATCH" and path=="/api/studio":
        body = handler._jbody()
        updates=profile_fields(v,body)
        p.update(updates)
        for k, value in body.items():
            if k in updates:
                continue
            if k in ("job","stage","description","skeleton") and isinstance(value,str):
                p[k]=value
            elif k=="checks" and all(key in CHECKS and x in range(5) for key,x in value.items()):
                p[k].update(value)
            elif k in ("imageNotes","attack") and isinstance(value,dict):
                p[k].update(value)
            elif k in ("links","equipment") and isinstance(value,list) and all(isinstance(x,str) for x in value):
                p[k]=list(dict.fromkeys(value))
            elif k=="skill":
                if value.get("id"):
                    skill = next(s for s in p["skills"] if s["id"]==value["id"])
                    skill.update(value)
                else:
                    p["skills"].append(dict(value,id=uid()))
            elif k=="asset":
                a = active(p,value["id"],value["action"]=="restore")
                i = p["assets"].index(a)
                action=value["action"]
                if action in ("delete","restore"):
                    a["deleted"] = action=="delete"
                elif action=="note":
                    a["note"]=str(value["note"])
                elif action in ("left","right"):
                    indices=[j for j,x in enumerate(p["assets"]) if x["group"]==a["group"] and x["slot"]==a["slot"] and not x.get("deleted")]
                    j=indices[(indices.index(i)+(1 if action=="right" else -1))%len(indices)]
                    p["assets"][i],p["assets"][j]=p["assets"][j],a
            else:
                raise v.ApiError("잘못된 제작 정보입니다")
    else:
        raise v.ApiError("잘못된 요청",404)
    commit(v,folder,p)
    return v.changed({"ok":True})


def export(v,folder):
    tmp = tempfile.TemporaryFile()
    data = read(folder)
    with zipfile.ZipFile(tmp, "w", allowZip64=True) as z:
        excluded = {a["file"] for a in data["assets"] if a.get("deleted")} - {a["file"] for a in data["assets"] if not a.get("deleted")}
        for f in folder.rglob("*"):
            rel=f.relative_to(folder).as_posix()
            if f.is_file() and rel not in excluded and not rel.endswith((".tmp",".part")) and rel!=MANIFEST:
                z.write(f,rel)
        data["assets"]=[a for a in data["assets"] if not a.get("deleted")]
        common = v.STORE/"_공통"
        linked=[a for a in read(common)["assets"] if a["id"] in data["links"] and not a.get("deleted")]
        for a in linked:
            z.write(common/a["file"],"_공통/"+a["file"])
        data["linkedAssets"]=linked
        z.writestr(MANIFEST,json.dumps(data,ensure_ascii=False,indent=2))
        z.writestr("제작대기.json",json.dumps(queue(folder,data,v.load_char(folder)[0]),ensure_ascii=False,indent=2))
    tmp.seek(0)
    return tmp

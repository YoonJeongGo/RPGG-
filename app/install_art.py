"""Import curated generated originals and reference studies, without replacing user files."""
import hashlib
import json
import shutil
import sys
from pathlib import Path
from datetime import datetime
from PIL import Image
import server as v
import studio

CAT = v.APP/"catalog"


def profile(d,job,desc,gear,skill,effect,origin):
    if (d/studio.MANIFEST).exists():
        return studio.read(d)
    info=v.load_char(d)[0]
    p=studio.read(d)
    p.update(job=job,description=desc,origin=origin,equipment=gear.split(',') if gear else [],
             skills=[{"id":"gravity" if info["id"]=="afb75903fa16" else studio.uid(),
                      "종류":"스킬","상태":"제안","스킬 이름":skill,"스킬 설명":effect,
                      "스킬 콘셉트":f"{job} · {gear.split(',')[0]}"}],
             checks={studio.CHECKS[0]:2})
    memo=info["memo"]
    p["attack"]={"상태":"제안"}
    if "전투 방식:" in memo:
        p["attack"]["평타 설명"]=memo.split("전투 방식:")[1].split("\n")[0].strip()
    if "능력 연출:" in memo:
        p["attack"]["공격 이펙트"]=memo.split("능력 연출:")[1].split("\n")[0].strip()
    if info["id"]=="afb75903fa16":
        p["attack"].update({"평타 명칭":"궤도 파편","평타 설명":"구체를 돌던 파편을 손짓으로 내보낸 뒤 손을 가슴께로 거둔다."})
    studio.commit(v,d,p)
    return p


def install(file):
    records=json.loads((CAT/(file+".json")).read_text(encoding="utf-8"))
    if file=="신체와이름":
        # Only initialize absent fields. A deliberately cleared value must stay empty.
        index=v.scan()[2]
        pending=[]
        for row in records:
            d=index.get(row["id"])
            if not d or not (d/studio.MANIFEST).is_file():
                continue
            raw=json.loads((d/studio.MANIFEST).read_text(encoding="utf-8"))
            additions={k:x for k,x in studio.profile_fields(v,row).items() if k not in raw}
            if additions:
                pending.append((d,{**raw,**additions}))
        if pending:
            error=v.backup_store()
            if error:
                raise RuntimeError(error)
            for d,p in pending:
                studio.commit(v,d,p)
        return len(pending)
    if file=="기존설명":
        for rel,*row in records:
            d=v.STORE/rel
            assert (d/v.INFO).exists()
            profile(d,*row,"기존")
        return len(records)
    count=0
    for row in records:
        if file=="인물연결":
            d=v.STORE/row["character"]
            p=studio.read(d)
            if p.get("artKey")!=row["artKey"] or p["description"]!=row["previous"]:
                continue
            p["description"]=row["description"]
            old,new=row["oldGear"],row["newGear"]
            if old!=new and p["equipment"]==[old] and not any(a["group"]=="gear" for a in p["assets"]):
                data=v.load_char(d)[0]
                expected=f"고유 요소: {old}."
                if expected in data["memo"]:
                    data["memo"]=data["memo"].replace(expected,f"고유 요소: {new}.")
                    v.write_json(d/v.INFO,data)
                    p["equipment"]=[new]
                    for skill in p["skills"]:
                        if skill.get("스킬 콘셉트")==p["job"]+" · "+old:
                            skill["스킬 콘셉트"]=p["job"]+" · "+new
            studio.commit(v,d,p)
            count+=1
            continue
        src=Path(row["path"])
        if src.suffix.lower()==".mp4":
            with src.open("rb") as f:
                assert f.read(8)[4:]==b"ftyp"
        else:
            with Image.open(src) as im:
                assert im.format in ("PNG","GIF")
                im.verify()
        if row.get("revision"):
            d=v.STORE/row["character"]
            p=studio.read(d)
            data=v.load_char(d)[0]
            name="02_새디자인.png"
            if p.get("revision")==row["key"]:
                continue
            assert p.get("artKey")==row["previous"] and (d/"01.png").exists()
            assert name not in data["images"] and not (d/name).exists()
            assert row["oldLook"] in data["memo"]
            shutil.copy2(src,d/name)
            data["images"].insert(0,name)
            data["memo"]=data["memo"].replace(row["oldLook"],row["look"]).replace(row["oldGear"],row["gear"])
            p.update(revision=row["key"],revisedPrompt=row["prompt"],equipment=[row["gear"]])
            p["imageNotes"][name]="대표 디자인 · 의상과 자세 변경"
            p["imageNotes"]["01.png"]="이전 시안 · 원본 보존용"
            p["skills"][0]["스킬 콘셉트"]=p["job"]+" · "+row["gear"]
            v.write_json(d/v.INFO,data)
            studio.commit(v,d,p)
        elif "group" in row:
            d=v.STORE/row["character"]
            p=studio.read(d)
            if any(a.get("artKey")==row["key"] for a in p["assets"]):
                continue
            g=row["group"]
            params=dict(group=g,slot=row["slot"],name=row["slot"]+src.suffix,note=row["note"],source=row.get("label","AI 제작 · 검수용"))
            with src.open("rb") as stream:
                a=studio.upload(v,d,p,params,stream,src.stat().st_size)
            a.update(artKey=row["key"],prompt=row["prompt"],reference=v.load_char(d)[0]["images"][0])
            studio.commit(v,d,p)
        else:
            name,cls,job,look,gear,story,skill,effect=[row[k] for k in "name cls job look gear story skill effect".split()]
            d=v.STORE/cls/name
            if d.exists():
                assert studio.read(d).get("artKey")==row["key"],d
                continue
            stage=v.STORE/"_입고"/studio.uid()
            stage.mkdir(parents=True)
            shutil.copy2(src,stage/"01.png")
            memo=f"직업: {job}\n\n인물 소개: {story}.\n\n외형: {look}.\n\n고유 요소: {gear}.\n\n능력 연출 제안 · {skill}\n{effect}."
            info=dict(id=studio.uid(),name=name,created=datetime.now().isoformat(timespec="seconds"),memo=memo,images=["01.png"])
            if row.get("source"):
                origin=Path(row["source"])
                with Image.open(origin) as image:
                    ext={"PNG":".png","JPEG":".jpg","WEBP":".webp"}[image.format]
                    image.verify()
                info["images"].append("사용자 원본"+ext)
                shutil.copy2(origin,stage/info["images"][-1])
            v.write_json(stage/v.INFO,info)
            p=profile(stage,job,f"{story}. {effect}.",gear,skill,effect,"신규 제작")
            p.update(artKey=row["key"],prompt=row["prompt"],reference=row["ref"])
            if row.get("source"):
                p["reference"]=info["images"][-1]
                p["imageNotes"]={info["images"][-1]:"사용자 제공 원본 · 디자인 기준", "01.png":"사용자 원본을 바탕으로 제작한 전신 일러스트"}
            studio.commit(v,stage,p)
            d.parent.mkdir(exist_ok=True)
            stage.rename(d)
        count+=1
    return count


if __name__=="__main__":
    for file in sys.argv[1:]:
        print(file,install(file))
    chars=v.scan()[1]
    print("characters",len(chars),"assets",sum(c["assets"] for c in chars))

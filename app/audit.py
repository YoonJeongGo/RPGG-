"""Inventory and integrity check. Never uses user names as keys."""
import collections
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile
from PIL import Image
import server as v
import studio


def digest(file):
    with file.open("rb") as data:
        return hashlib.file_digest(data,"sha256").hexdigest()


def check():
    old={}
    with ZipFile(v.ROOT/"원본보존-20261214.zip") as z:
        for name in z.namelist():
            if name.startswith("보관함/") and name.endswith(("info.json",".png")):
                old[name]=hashlib.sha256(z.read(name)).hexdigest()
    assert len(old)==76,len(old)
    for name,sha in old.items():
        assert digest(v.ROOT/name)==sha,name
    print("Unchanged original PNG + JSON",len(old),flush=True)
    ids=set()
    images=set()
    stats=collections.Counter()
    categories=collections.Counter()
    slots=collections.Counter()
    remaining=collections.Counter()
    output=[]
    for cls in v.class_dirs():
        for folder in (d for d in cls.iterdir() if d.is_dir()):
            data=json.loads((folder/v.INFO).read_text(encoding="utf-8"))
            p=studio.read(folder)
            assert data["id"] not in ids
            ids.add(data["id"])
            assert p["description"] and p["job"] and (p["skills"] or p.get("skillPending")) and data["images"]
            for name in data["images"]:
                f=folder/name
                with Image.open(f) as im:
                    im.verify()
                h=digest(f)
                assert h not in images,f
                images.add(h)
                if name.startswith("사용자"):
                    stats["참조 원본"]+=1
            stats[p["origin"]]+=1
            categories[cls.name]+=1
            if p.get("artKey"):
                stats["신규 인물 대표 그림"]+=1
            if p.get("revision"):
                stats["보존한 이전 시안"]+=1
            models=set()
            for a in p["assets"]:
                if a.get("deleted"):
                    continue
                f=folder/a["file"]
                assert f.is_file()
                if a.get("boardKey") and a["group"]=="model":
                    models.add(a["slot"])
                    stats[a["slot"]]+=1
                if a.get("artKey"):
                    h=digest(f)
                    assert h not in images,f
                    images.add(h)
                    if f.suffix.lower()==".mp4":
                        with f.open("rb") as video:
                            assert video.read(8)[4:]==b"ftyp"
                    else:
                        with Image.open(f) as im:
                            im.verify()
                    if f.suffix.lower() in (".mp4",".gif"):
                        stats["키포즈 영상"]+=1
                    else:
                        stats["추가 원화"]+=1
                        if a["group"]=="model":
                            models.add(a["slot"])
                        slots["skill" if a["group"].startswith("skill-") else a["group"]]+=1
                    stats["추가 제작 자료"]+=1
                    if a["slot"].startswith("T자세"):
                        stats[a["slot"]]+=1
            photos=studio.registered_photos(p)
            if ("base","combat") in photos:stats["전투 준비 보유 인물"]+=1
            if all(("attack",s) in photos for s in studio.ATTACK_ART):stats["3연격 보유 인물"]+=1
            if all(("gear",s) in photos for s in ("blade","sheath")):stats["도검·검집 별도 보유 인물"]+=1
            q=studio.queue(folder,p,data)
            if all(s in models for s in studio.MODEL[:2]):
                stats["정면·후면 보유 인물"]+=1
            if all(s in models for s in studio.MODEL[:4]):
                stats["네 방향 보유 인물"]+=1
            if all(s in models for s in studio.MODEL[4:6]):
                stats["얼굴 두 방향 보유 인물"]+=1
            if set(studio.MODEL)<=models:
                stats["모델링 원화 8종 보유 인물"]+=1
            remaining.update("skill" if t["group"].startswith("skill-") else t["group"] for t in q)
            stats["대기 일러스트"]+=len(q)
            if not q:
                stats["현재 일러스트 항목 충족"]+=1
            stats["전체 공정 완료"]+=int(studio.status(p)["state"]==2)
            output.append(dict(id=data["id"],name=data["name"],category=cls.name,job=p["job"],
                               heightCm=p["heightCm"],weightKg=p["weightKg"],nameIdea=p["nameIdea"],
                               reference=str(folder/data["images"][0]),generated=len(p["assets"]),
                               pending=len(q),nextSlot=q[0]["slot"] if q else None,
                               modelViews=[s for s in studio.MODEL if s in models]))
    assert sum(remaining.values())==stats["대기 일러스트"]
    assert sum(slots.values())==stats["추가 원화"]
    stats["등록한 생성 원화 합계"]=stats["신규 인물 대표 그림"]+stats["보존한 이전 시안"]+stats["추가 원화"]
    print("Unique media files",len(images),"Characters",len(ids),dict(stats),dict(categories),dict(slots),dict(remaining))
    if "--save" in sys.argv:
        v.write_json(v.ROOT/"제작현황.json",dict(summary=stats,classes=categories,
                     registeredByGroup=slots,pendingByGroup=remaining,characters=output))
    if "--backup" in sys.argv:
        error=v.backup_store()
        if error:
            raise RuntimeError(error)
        copy=max(d for d in v.BACKUPS.iterdir() if d.is_dir() and d.name[0].isdigit())
        for f in v.STORE.rglob("*"):
            if f.is_file():
                assert digest(copy/f.relative_to(v.STORE))==digest(f)
        print("Backup verified",copy.name)

if __name__=="__main__":
    check()

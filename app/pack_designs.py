"""Package only the two selected redesigns with matching, verified reference studies."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json
import server as v
import studio


def make_package():
    target=v.ROOT/"묵연과 라엘 - 새 디자인.zip"
    if target.exists():
        raise FileExistsError(target)
    files={}
    for cls, name, rev in [("전사","묵연","remake0"),("격투가","라엘","remake1")]:
        folder=v.STORE/cls/name
        info=v.load_char(folder)[0]
        profile=studio.read(folder)
        cover=info["images"][0]
        assert profile.get("revision")==rev and cover=="02_새디자인.png"
        files[f"{name}/00 대표 일러스트.png"]=(folder/cover).read_bytes()
        studies=studio.MODEL+profile["equipment"]
        for i,slot in enumerate(studies,1):
            group="model" if i<=len(studio.MODEL) else "gear"
            candidates=[a for a in profile["assets"] if a["group"]==group and
                        a["slot"]==slot and not a.get("deleted") and a.get("reference")==cover]
            assert len(candidates)==1,slot
            source=folder/candidates[0]["file"]
            files[f"{name}/{i:02} {slot}.png"]=source.read_bytes()
        bio=profile["description"]
        details=info["memo"].split("외형: ")[1].split("\n")[0]
        gear=profile["equipment"][0]
        note=(f"{name}  ·  {cls}  /  {profile['job']}\n\n{bio}\n\n{details}\n"
              f"소지품은 {gear}이다.\n\n"
              "모델링 참고용 시안\n"
              "T자세는 손가락을 펼치고 양쪽 엄지가 위를 향한다. 정면에서는 손바닥, 후면에서는 손등이 보인다. "
              "대표 그림에서 보이지 않는 부분은 추정한 디자인이다.\n")
        files[f"{name}/인물 소개.txt"]=note.replace("\n","\r\n").encode("utf-8-sig")
    assert len(files)==22
    temp=target.with_suffix(".zip.part")
    with ZipFile(temp,"x",ZIP_DEFLATED,compresslevel=1) as z:
        for key,data in files.items():
            z.writestr(key,data)
    with ZipFile(temp) as z:
        assert set(z.namelist())==set(files)
        assert all(z.read(k)==data for k,data in files.items())
        assert len({hashlib.sha256(data).digest() for data in files.values()})==22
    temp.rename(target)
    print(target,target.stat().st_size)


if __name__=="__main__":
    make_package()

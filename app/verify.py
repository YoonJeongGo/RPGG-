"""Integration checks against disposable data and real screenshots against the live collection."""
import json
import os
import sys
import tempfile
import threading
import urllib.parse
import urllib.request
import zipfile
import io
import struct
from pathlib import Path
import server as v
import studio

root=v.ROOT
sys.path.insert(0,str(root/".build/deps"))
from playwright.sync_api import sync_playwright

def send(route, method="GET",data=None):
    body=json.dumps(data).encode() if isinstance(data,dict) else data
    req=urllib.request.Request(base+route,data=body,method=method)
    with urllib.request.urlopen(req,timeout=45) as r:
        return json.load(r) if "json" in r.headers.get_content_type() else r.read()

def start():
    global base
    server=v.ThreadingHTTPServer(("127.0.0.1",0),v.Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base="http://127.0.0.1:"+str(server.server_port)
    return server

def stop(server):
    server.shutdown()
    server.server_close()

def api_test():
    original={k:getattr(v,k) for k in ("ROOT","STORE","TRASH","BACKUPS","ORDER_FILE")}
    png=next(v.STORE.glob("*/*/01.png")).read_bytes()
    with tempfile.TemporaryDirectory(dir=root/".build") as directory:
        v.ROOT=Path(directory)
        v.STORE=v.ROOT/"보관함"
        v.TRASH=v.ROOT/"휴지통"
        v.BACKUPS=v.ROOT/"자동백업"
        v.ORDER_FILE=v.STORE/"_계열순서.json"
        v.init_store()
        server=start()
        cid=send("/api/char","POST",{"name":"저장 시험","cls":"전사","memo":"기록"})["id"]
        char="/api/char/"+cid
        data="/api/studio?id="+cid
        send(char+"/image","POST",png)
        send(data,"PATCH",dict(heightCm=174.5,weightKg=63,nameIdea="해원"))
        try:
            send(data,"PATCH",dict(weightKg=-1))
            raise AssertionError("negative weight accepted")
        except urllib.error.HTTPError as err:
            assert err.code==400
        send(char,"PATCH",{"name":"이동 시험","cls":"기사"})
        send(data,"PATCH",dict(job="시험",checks={"대표 일러스트":2,"T자세 정면":4},attack={"공격 횟수":"2"}))
        assert "2타 연결" in send(data)["groups"]["attack"]
        asset="/api/asset?"+urllib.parse.urlencode(dict(id=cid,group="model",slot="T자세 정면",name="참고.png"))
        send(asset,"POST",png)
        aid=send(data)["data"]["assets"][0]["id"]
        send(asset+"&replace="+aid,"POST",png)
        assert send(data)["data"]["assets"][0]["version"]==2
        send(data,"PATCH",dict(asset=dict(id=aid,action="delete")))
        assert send(data)["data"]["assets"][1]["deleted"]
        send(data,"PATCH",dict(asset=dict(id=aid,action="restore")))
        send("/api/asset?"+urllib.parse.urlencode(dict(id="common",group="common",slot="걷기",name="공통.png",job="시험")),"POST",png)
        send(data,"PATCH",dict(links=[send(data)["common"][0]["id"]]))
        with zipfile.ZipFile(io.BytesIO(send("/api/export?id="+cid))) as z:
            assert z.read("01.png")==png and any(n.startswith("_공통/") for n in z.namelist())
            assert json.loads(z.read(studio.MANIFEST))["heightCm"]==174.5
        for target in [char+"/image?file=01.png",char]:
            send(target,"DELETE")
            key=send("/api/trash")[0]["id"]
            send("/api/restore?key="+key,"POST")
        stop(server)
        v.init_store()
        server=start()
        c=send("/api/state")["chars"][0]
        assert (c["heightCm"],c["weightKg"],c["nameIdea"])==(174.5,63,"해원")
        assert (c["id"],c["name"],c["memo"],c["done"],c["total"],c["assets"])==(cid,"이동 시험","기록",1,24,2)
        assert send(c["images"][0]["url"])==png
        assert len(send(data)["data"]["links"])==1
        assert len(list(v.BACKUPS.iterdir()))>=12
        # Self-contained viewer test with an external mesh buffer in the same slot.
        mesh=struct.pack("<9f",0,0,0,1,0,0,0,1,0)
        gltf=dict(asset={"version":"2.0"},scene=0,scenes=[dict(nodes=[0])],
                  nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(attributes=dict(POSITION=0))])],
                  buffers=[dict(uri="mesh.bin",byteLength=len(mesh))],
                  bufferViews=[dict(buffer=0,byteLength=len(mesh))],
                  accessors=[dict(bufferView=0,componentType=5126,count=3,type="VEC3",min=[0,0,0],max=[1,1,0])])
        for filename,content in (("mesh.bin",mesh),("check.gltf",json.dumps(gltf).encode())):
            send("/api/asset?"+urllib.parse.urlencode(dict(id=cid,group="output",slot=studio.OUTPUT[0],name=filename)),"POST",content)
        data_url=send(data)["prefix"]+urllib.parse.quote(send(data)["data"]["assets"][-1]["file"])
        assert send(data_url+"?preview=1")["buffers"][0]["uri"]!="mesh.bin"
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",headless=True)
            page=browser.new_page()
            page.set_default_timeout(15000)
            page.on("pageerror",lambda e:print("JS",e,flush=True))
            page.goto(base)
            page.locator(".card").first.click()
            page.wait_for_selector("#checks select")
            assert page.locator("#nameIdea").text_content()=="해원"
            page.locator("#heightCm").fill("181.5")
            page.locator("#weightKg").fill("77")
            page.locator("#rerollName").click()
            page.wait_for_function("() => document.querySelector('#nameIdea').textContent !== '해원'")
            candidate=page.locator("#nameIdea").text_content()
            assert send("/api/state")["chars"][0]["name"]=="이동 시험"
            assert send(data)["data"]["nameIdea"]==candidate
            page.once("dialog",lambda d:d.accept())
            page.locator("#useIdea").click()
            page.wait_for_function("s => document.querySelector('#dName').value===s",arg=candidate)
            page.wait_for_function("() => document.querySelector('#nameIdea').textContent==='이동 시험'")
            page.locator("#exitDetail").click()
            page.reload()
            page.locator(".card").first.click()
            page.wait_for_selector("#checks select")
            assert page.locator("#heightCm").input_value()=="181.5"
            assert page.locator("#weightKg").input_value()=="77"
            assert page.locator("#dName").input_value()==candidate
            page.locator("#weightKg").fill("")
            page.locator("#description").fill("자동저장 검증")
            page.locator("#rank").fill("검증 단계")
            page.locator('#tabs button[data-i="6"]').click()
            page.wait_for_function("() => document.querySelector('model-viewer')?.loaded")
            assert send(data)["data"]["description"]=="자동저장 검증"
            assert send(data)["data"]["stage"]=="검증 단계"
            assert send(data)["data"]["weightKg"] is None
            page.locator('#tabs button[data-i="1"]').click()
            page.locator('.asset [data-action="delete"]').first.wait_for()
            page.on("dialog",lambda d:d.accept())
            page.locator('.asset [data-action="delete"]').first.click()
            page.wait_for_function("() => document.querySelectorAll('.asset').length===1")
            page.locator('[data-action="deleted"]').click()
            page.locator('[data-action="restore"]').first.click()
            page.wait_for_function("() => document.querySelectorAll('.asset').length===2")
            page.locator("#exitDetail").click()
            page.locator("#newBtn").click()
            page.locator("#drawName").click()
            page.locator("#drawSize").click()
            new_name=page.locator("#newName").input_value()
            h=float(page.locator("#newHeight").input_value())
            w=float(page.locator("#newWeight").input_value())
            assert new_name and new_name!=candidate and h>0 and w>0
            page.screenshot(path=str(root/".build/new-profile.png"))
            page.locator("#saveNew").click()
            page.wait_for_function("() => document.querySelectorAll('.card').length===2")
            new_char=next(x for x in send("/api/state")["chars"] if x["name"]==new_name)
            assert (new_char["heightCm"],new_char["weightKg"])==(h,w)
            print("PASS measurements, name suggestion, rename, reload and random new character",flush=True)
            browser.close()
        print("PASS GLTF viewer, form autosave, click delete/restore",flush=True)
        stop(server)
        for k,x in original.items():
            setattr(v,k,x)
    print("PASS CRUD, restore, backups, common motion, version, ZIP and restart",flush=True)

def ui_test(address):
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",headless=True)
        page=browser.new_page(viewport={"width":1440,"height":930})
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.set_default_timeout(20000)
        page.goto(address)
        page.wait_for_selector(".card")
        page.wait_for_function("() => [...document.querySelectorAll('.card img')].slice(0,5).every(i=>i.naturalWidth)")
        page.screenshot(path=str(root/".build/main.png"))
        print("cards",page.locator(".card").count(),flush=True)
        assert page.locator(".card .body-size").count()==len(v.scan()[2])
        page.locator("#search").fill("연화린")
        page.locator('.card[data-id="d8f4572bef80"]').wait_for()
        for name,cid,word in [("묵연","d8f4572bef80","매화"),("라엘","f370ff0a6fc7","리사")]:
            page.locator("#search").fill(name)
            card=page.locator(f'.card[data-id="{cid}"]')
            assert "02_새디자인.png" in urllib.parse.unquote(card.locator("img").first.get_attribute("src"))
            card.click()
            page.wait_for_selector("#checks select")
            page.wait_for_function("() => document.querySelector('#dStage img')?.naturalWidth > 0")
            assert "02_새디자인.png" in urllib.parse.unquote(page.locator("#dStage img").first.get_attribute("src"))
            assert word in page.locator("#description").input_value()
            page.screenshot(path=str(root/f".build/{name}.png"))
            for n,count in [(1,8),(2,1)]:
                page.locator(f'#tabs button[data-i="{n}"]').click()
                page.wait_for_selector(f'#tabs .chosen[data-i="{n}"]')
                page.wait_for_function("count => document.querySelectorAll('.asset').length >= count",arg=count)
            page.locator("#exitDetail").click()
        print("PASS revised covers, biographies and modeling references",flush=True)
        page.locator("#search").fill("에다")
        page.locator('[data-id="afb75903fa16"]').click()
        page.wait_for_selector("#checks select")
        assert page.locator("#checks select").count()==25
        page.screenshot(path=str(root/".build/profile.png"))
        for i in [2,3,4,5,6,1]:
            page.locator(f'#tabs button[data-i="{i}"]').click()
            page.wait_for_selector(f'#tabs .chosen[data-i="{i}"]')
        page.wait_for_function("() => [...document.querySelectorAll('.asset img')].slice(0,4).every(i=>i.naturalWidth)")
        page.screenshot(path=str(root/".build/model.png"))
        page.locator(".asset .media").first.click()
        page.locator('[data-action="cover"]').click()
        assert page.locator("#screens img").count()==2
        page.locator('#preview [data-action="close"]').click()
        page.locator("#exitDetail").click()
        page.locator("#commonBtn").click()
        page.wait_for_selector("#commonJob")
        page.locator("#exitDetail").click()
        page.locator("#tasksBtn").click()
        page.wait_for_selector("#recovery[open] b")
        print(page.locator("#recovery b").first.text_content(),flush=True)
        page.keyboard.press("Escape")
        page.locator("#clear").click()
        page.set_viewport_size({"width":960,"height":690})
        page.wait_for_function("() => document.querySelectorAll('.card').length>30")
        page.screenshot(path=str(root/".build/narrow.png"))
        browser.close()
    assert not errors,errors
    print("PASS UI",flush=True)

if __name__=="__main__":
    if len(sys.argv)>1:
        ui_test(sys.argv[1])
    else:
        api_test()
        server=start()
        try:
            ui_test(base)
        finally:
            stop(server)

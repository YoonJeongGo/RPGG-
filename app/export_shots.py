"""도감에서 이미 등록한 선택 컷 저장을 일괄 실행한다. 원화와 제작 상태는 바꾸지 않는다."""
from pathlib import Path
from urllib.parse import quote
import json,sys,os,hashlib,shutil
root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'.build/deps'))
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
out=root/'개별 원화'
out.mkdir(exist_ok=True)
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def export(page,d,rows):
 cls,name=d.relative_to(root/'보관함').parts
 dest=out/cls/name
 dest.mkdir(exist_ok=True,parents=True)
 assert out in dest.resolve().parents
 info=json.loads((d/'info.json').read_text('utf8'))
 items=json.loads((d/'제작'/'관리.json').read_text('utf8'))['assets']
 roles=['T자세 정면','T자세 후면','combat','1타 일러스트','2타 일러스트','3타 일러스트','T자세 좌측면','T자세 우측면','얼굴 정면','얼굴 측면','복장 상세','장신구 상세']
 for no,role in enumerate(roles,1):
  a=next((a for a in items if a.get('slot')==role and not a.get('deleted')),None)
  if not a:continue
  src=(d/a['file']).resolve()
  assert d in src.parents and src.suffix.lower()=='.png'
  title='전투 준비' if role=='combat' else role
  target=dest/f'{no:02d} {title}.png'
  assert out in target.resolve().parents
  if not target.exists():
   if type(a.get('panel'))==int:
    with page.expect_download(timeout=15000) as download:
     page.evaluate('''async data => {
       cur=data.cid;
       if(!curChar() || curChar().name!==data.name)throw Error(data.name);
       project={prefix:data.prefix,cid:data.cid};
       await saveShot(data.a)
     }''',dict(cid=info['id'],name=name,prefix='/files/'+quote(cls+'/'+name)+'/',a=a))
    download.value.save_as(target)
    download.value.delete()
   else:shutil.copy2(src,target)
  assert target.stat().st_size>4000
  rows.append(dict(id=info['id'],asset=a['id'],source=src.relative_to(root).as_posix(),panel=a.get('panel'),file=target.relative_to(out).as_posix(),sha256=sha(target)))
with TemporaryDirectory(dir=root/'.build') as temp:
 os.environ.update(TMP=temp,TEMP=temp,TMPDIR=temp)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',downloads_path=temp)
  rows=[]
  batch=sorted(f.parent.parent for f in (root/'보관함').glob('*/*/제작/관리.json'))
  for n,d in enumerate(batch):
   if n%20==0:
    if n: page.close()
    page=browser.new_page(accept_downloads=True)
    page.goto('http://127.0.0.1:8875/',wait_until='domcontentloaded')
    page.wait_for_function('typeof saveShot==="function" && S.chars.length >=261')
    print(n,len(rows),flush=True)
   export(page,d,rows)
  browser.close()
  assert len(set(r["id"] for r in rows))>=261
  (out/'목록.json').write_text(json.dumps(rows,ensure_ascii=False,indent=1),'utf8')
  print('개별 저장',len(batch),len(rows))

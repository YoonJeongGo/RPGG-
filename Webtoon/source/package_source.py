"""Package the Android app sources, manuscript, art, desktop integration and test suite."""
from pathlib import Path
import sys,zipfile,json,hashlib,os,tempfile
w=Path(__file__).resolve().parents[1]
project=w.parent
out=w/'release'
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def records():
 for p in sorted(w.rglob('*')):
  if not p.is_file():continue
  rel=p.relative_to(w)
  if set(rel.parts)&{'__pycache__','release','out','.git','.gradle','.idea'}:continue
  if 'test' in rel.parts and (p.name.endswith('-failed.png') or p.name=='gridcheck.png' or any(t.startswith('journey-browser-') for t in rel.parts)):continue
  if p.suffix.lower() in {'.py','.js','.css','.java','.xml','.html','.md','.txt','.json','.jsonl','.png','.jpeg','.jpg','.webp'}:yield p
 for p in sorted((project/'app').glob('*')):
  if p.is_file() and (p.suffix in {'.py','.js','.css','.html','.json','.txt','.ps1','.LICENSE'}):yield p
 extras=['.build/RPGStudio.spec','작업 진행 기록.md','보관함 사용법.txt','세계관 설정집/최종 대조표.json','세계관 설정집/전체 원고.md']
 for f in extras:
  if (project/f).is_file():yield project/f
 for name in ['manifest.json','verification.md']:
  if (out/name).exists():yield out/name
def main():
 out.mkdir(exist_ok=True)
 apk=out/'막차서재.apk'
 data=json.loads((w/'www/catalog.json').read_bytes())
 assert len(data['episodes'])==2 and len(data['characters'])==261
 with zipfile.ZipFile(apk) as check:
  assert check.testzip() is None
  for p in (w/'www').rglob('*'):
   if p.is_file() and p.name!='episode.json':
    assert p.read_bytes()==check.read('assets/'+p.relative_to(w).as_posix()),p
 target=out/'막차서재-전체소스.zip'
 with tempfile.TemporaryDirectory(dir=out) as td:
  temp=Path(td)/'source.zip'
  with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
   for p in records():
    rel=p.relative_to(project).as_posix()
    assert not p.is_symlink() and project in p.resolve().parents
    assert not any(k in rel.lower() for k in ['.lasttrain-signing','keystore','password','.jks','.p12'])
    z.write(p,rel,zipfile.ZIP_STORED if p.suffix in {'.png','.jpg','.webp'} else zipfile.ZIP_DEFLATED)
  with zipfile.ZipFile(temp) as z:
   names=set(z.namelist())
   assert len(names)==len(z.infolist()) and z.testzip() is None
   assert {'Webtoon/읽어보기.md','Webtoon/source/assemble.py','Webtoon/build_apk.py','Webtoon/source/연재기획.md','Webtoon/www/catalog.json','Webtoon/android/AndroidManifest.xml','app/feedback.py','app/server.py','app/index.html','Webtoon/test/journey.py','Webtoon/www/reader.js','Webtoon/검수결과.md'}<=names
   for e in data['episodes']:
    for key in [e['thumb']]+[p['src'] for p in e['panels']]:
     assert 'Webtoon/www/'+key in names
   print(len(names),'files')
  os.replace(temp,target)
 sha='\n'.join(digest(p)+'  '+p.name for p in [apk,target,out/'ep01.zip',out/'ep02.zip'])
 (out/'SHA256.txt').write_text(sha+'\n','utf8')
 print(sha)
if __name__=='__main__':main()

"""시온, 키르 편집기. 그림을 변경하지 않고 원화의 각 프레임에 별도 텍스트를 얹는다."""
from pathlib import Path
from PIL import Image
import sys, json, hashlib, re, itertools, argparse
root=Path(__file__).resolve().parents[1]
folder=root/'source'/'production'
people={'S':'731c03e16e2c','K':'5ab2c62640d6','W':'eb2c8575cf97'}
roles={'S':'시온','K':'키르','W':'오스윈','O':'주민','N':'지문','T':'속말','F':'효과음'}
credits={
1:("세 번째 매듭","S","SK","이음시 · 북문 계단","누구보다 빨리 도착하는 시온은 왜 늘 맨 뒤에 있을까? 고기만두가 식기 전에 옥상으로 돌아가려는 밤, 계단 하나가 통째로 사라진다."),
2:("맨 뒤의 첫 박자","K","KW","무대도시 연루 · 긴다리촌","장마가 시작된 긴다리 장터. 키르는 포상을 받기 직전, 한 켤레의 발소리가 비었다는 걸 깨닫는다. 강 건너에서 익숙한 장단이 들려온다.")}
onstage={
1:['- S S','- - S','- - S','- S K','SK SK SK','SK - K','S S S','- - SK','S S S','S','- K S','S S S','SK K S','SK S S','S S S','SK','K SK SK','- SK K'],
2:['- K K','- K -','W K KW','W K -','K K K','K K K','- K -','K - K','- K K','KW W K','K K K','K','- - K','- - K','- K K','KW K KW','K','K K W']}
def read(p,default=None):return json.loads(p.read_text('utf8')) if p.exists() else default
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(path,s):
 if path.exists() and path.read_text('utf8')==s:return
 tmp=path.with_suffix(path.suffix+'.writing')
 tmp.write_text(s,encoding='utf8',newline='\n')
 tmp.replace(path)
def save(path,d):write(path,json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def boxes(path,number,manual):
 with Image.open(path) as im:
  w,h=im.size
  if manual:return w,h,manual
  if number==1:return w,h,[[0,0,w,h]]
  # Identify horizontal paper gutters from luminance only. Never resave any pixels.
  data=im.load()
  xs=range(w//25,w-w//25,max(1,w//70))
  score=[sum(min(data[x,y][:3])>=237 for x in xs)/len(xs) for y in range(h)]
  bands=[]
  for light,keys in itertools.groupby(range(h),lambda y:score[y]>=.925):
   if light:
    points=list(keys)
    if len(points)>=2 and h*.115<points[0]<h*.885:bands.append((min(points),max(points)+1))
  if len(bands)!=number-1:
   print('구분선 확인 필요',path.parent.name,path.name,w,h,bands)
   return w,h,[]
  top=[0]+[b for a,b in bands]
  end=[a for a,b in bands]+[h]
  return w,h,[[0,a,w,b-a] for a,b in zip(top,end)]
def textlines(raw,no):
 lines=[]
 for i,v in enumerate(filter(None,raw.split('|'))):
  k,t=v[0],v[1:]
  typ={'F':'sfx','N':'caption','T':'thought'}.get(k,'speech')
  x={'S':26,'K':70 if no==1 else 29,'W':70,'O':73,'T':36,'N':50,'F':68}[k]
  if no==1 and k=='O' and i:x=73
  y=-1 if k=='N' or ('|' in raw and i==0) else 101
  size=(1.55 if len(t)<7 else 1.2) if k=='F' else .92 if k=='N' else 1
  lines.append(dict(type=typ,speaker=people.get('S' if k=='T' else k,''),text=t,x=x,y=y,align='center',size=size))
 return lines
def build(no,write_output):
 eid='ep%02d'%no
 path=root/'www'/'series'/eid
 plan=[json.loads(r) for r in (folder/(eid+'.jsonl')).read_text('utf8').splitlines() if r.strip()]
 title,hero,cast,region,intro=credits[no]
 ep=dict(id=eid,no=no,title=title,hero=people[hero],cast=[people[x] for x in cast],summary=intro,date='2026-12-15',thumb='thumb.png',region=region,panels=[])
 changes=read(folder/(eid+'-교정.json'),{})
 log=[];counter=0;pending=[];pictures={};sheets={}
 for s,row in enumerate(plan):
  src=path/Path(row['path']).name
  n=len(row['shots'])
  assert len(row['lines'])==len(row['gaps'])==len(onstage[no][s].split())==n
  if src.is_file():
   w,h,coords=boxes(src,n,changes.get(src.name))
   print(eid,src.name,w,h,' '.join(str(c[1])+'+'+str(c[3]) for c in coords))
   pictures[src.name]=digest(src)
   sheets[src.name]=coords
  else:coords=[]
  if not coords:pending.append(src.name)
  for frame,shot in enumerate(row['shots']):
   counter+=1
   pid=f'{eid}-{counter:03d}'
   orig=onstage[no][s].split()[frame]
   lines=textlines(row['lines'][frame],no)
   meta=dict(id=pid,src=src.name,cast=[people[x] for x in orig if x!='-'],location=row['location'],technique=row['tech'],lines=lines,gap=row['gaps'][frame])
   if coords:
    meta.update(w=w,h=h)
    if n>1:meta.update(crop=coords[frame])
    positions=changes.get('anchors',{}).get(str(counter),[])
    if positions:
     assert len(positions)==len(lines),pid
     for line,(xx,yy) in zip(lines,positions):line.update(x=xx,y=yy)
    for line in lines:
     if line['type']=='sfx' and len(line['text'])<=4:line['size']=1.72
    if meta['technique'].endswith('3타 연출안'):lines[-1]['size']=2.1
    if pid=='ep01-044':lines[0]['size']=1.22
    if pid=='ep01-050':lines[0]['size']=1.13
    overrides=changes.get(pid,{})
    if 'src' in overrides:
     new=overrides['src']
     assert re.fullmatch('[A-Za-z0-9_-]+[.]png',new)
     with Image.open(path/new) as im:meta.update(w=im.width,h=im.height)
     meta.pop('crop',None)
     pictures[new]=digest(path/new)
    meta.update(overrides)
    ep['panels'].append(meta)
   log.append(dict(**meta,shot=shot,page=row['id'],prompt=row['prompt'],refs=row['refs'],sourceFrame=frame,ready=bool(coords)))
 assert counter==50
 if not (path/ep['thumb']).is_file():pending.append('thumb.png')
 else:pictures[ep['thumb']]=digest(path/ep['thumb'])
 save(folder/(eid+'-작화대장.json'),dict(title=title,series=eid,planned=counter,ready=len(ep['panels']),remaining=counter-len(ep['panels']),pending=pending,sha256=pictures,cuts=log))
 print(eid,len(ep['panels']),'/',counter,','.join(pending))
 if write_output:
  if pending:raise SystemExit('미완성 회차는 등록할 수 없습니다.')
  out=path/'episode.json'
  if out.exists() and read(out)!=ep:
   history=folder/'이전원고';history.mkdir(exist_ok=True)
   save(history/(eid+'-'+digest(out)[:14]+'.json'),read(out))
  save(out,ep)
if __name__=='__main__':
 a=argparse.ArgumentParser()
 a.add_argument('--write',action='store_true')
 a.add_argument('numbers',type=int,nargs='*')
 args=a.parse_args()
 for n in args.numbers or [1,2]:build(n,args.write)


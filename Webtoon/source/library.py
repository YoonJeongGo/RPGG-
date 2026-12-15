"""Snapshot the live E gallery by immutable IDs. Reuse existing thumbnail files unmodified."""
import json,shutil,hashlib,sys,re
from pathlib import Path
root=Path(__file__).resolve().parents[2]
www=root/'Webtoon'/'www'
sys.path.insert(0,str(root/'app'))
import server as v,studio,lore,arrival
first=[36,133,45,43,78,226,76,71,29,16,39,41,40,63,50,101,140,82,139,100,115,46,109,261,259,260,253,254,255,256,257,258,249,250,251,252,151,161,168,182,183,184,187,188,141,142,143,146,31,38]
assert len(set(first))==50
lookup={c['id']:c for c in arrival.cast}
rows={r['id']:r for r in lore.db(v)}
folders=v.scan()[2]
people={i:v.load_char(d)[0]['name'] for i,d in folders.items()}
def plain(s):return re.sub(r'{{([0-9a-f]{12})}}',lambda m:people.get(m[1],'동료'),s)
assets=www/'art'
assets.mkdir(exist_ok=True)
catalog=www/'catalog.json'
book=lore.read(catalog,{})
book.update(title='막차에 없는 이름',description='막차가 떠난 뒤, 누군가는 계단을 거슬러 올라간다. 일곱 지방을 오가는 사람들의 짧고 긴 귀갓길.',cover='art/cover.png',characters=[])
book.setdefault('episodes',[])
face=lore.read(Path(__file__).with_name('face.json'),{})
plans={e['hero']:e for e in lore.read(Path(__file__).with_name('연재기획.json'),{}).get('episodes',[])}
for i in sorted(folders,key=lambda i:first.index(lookup[i]['n']) if i in lookup and lookup[i]['n'] in first else 9999):
    d=folders[i];info,imgs=v.load_char(d)
    if not imgs:continue
    n=lookup.get(i,{}).get('n',0)
    art=imgs[0]
    rel=art.relative_to(v.STORE).as_posix()
    k=hashlib.sha256((rel+str(art.stat().st_mtime_ns)).encode()).hexdigest()
    thumb=root/'.thumbs'/(k+'.webp')
    src=thumb if thumb.is_file() else art
    dest=assets/(i+src.suffix)
    shutil.copyfile(src,dest)
    p=studio.read(d)
    profile=rows.get('p-'+i,{})
    label=rows.get(profile.get('region'),{}).get('title','')
    book['characters'].append(dict(id=i,name=people[i],job=p.get('job',''),cls=d.parent.name,avatar='art/'+dest.name,
      region=label,description=plain(profile.get('public') or p.get('description') or ''),face=face.get(str(n),[.50,.123,.385]),featured=n in first))
    hero=book['characters'][-1]
    if i in plans:
        plan=plans[i]
        hero['plan']={k:plan[k] for k in ('no','title','location')}
    source=rows.get('personal-'+i,{})
    if source.get('status')!='폐기된 설정':
        hero['original']=[dict(title=plain(a.get('title','')),body=plain(a['body'])) for a in source.get('scenes',[]) if a.get('body')]
assert len(book['characters'])>=261
v.write_json(catalog,book)
print(len(book['characters']),sum(c['featured'] for c in book['characters']),len(book['episodes']))


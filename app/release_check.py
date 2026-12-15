"""Release inventory for the E-drive collection. Requires the actual registered shots."""
import sys,json,re,collections,datetime,hashlib
from pathlib import Path
import server as v,studio,lore,arrival,continuity
data=arrival.cast
root=v.ROOT
rows=lore.db(v)
people=v.scan()[2]
expected={x['id'] for x in data}
stats=collections.Counter()
todo=[]
files={}
for x in data:
    i=x['id']
    d=people[i];p=studio.read(d);c,_=v.load_char(d)
    shots=studio.registered_photos(p,d)
    slots=[('model',s) for s in studio.MODEL[:2]]+[('base','combat')]+[('attack',s) for s in studio.ATTACK_ART]
    if studio.sheath_props(p):
        slots+=[('gear','blade'),('gear','sheath')]
    for key in slots:
        if key not in shots:todo.append([i,c['name'],*key])
        else:stats[key[1]]+=1
    assert p['heightCm'] and p['weightKg'] and p['job'] and p['description']
    assert p['attack']['공격 횟수']=='3'
    files[i]={a['slot']:dict(path=(d/a['file']).relative_to(v.ROOT).as_posix(),cell=a.get('panel')) for a in p['assets'] if (a['group'],a['slot']) in slots and not a.get('deleted')}
    files[i]['대표']=(d/c['images'][0]).relative_to(v.ROOT).as_posix()
print('Reference poses',stats,'Missing',len(todo),todo[:3])
if todo:sys.exit(1)
check=continuity.verify(rows)
assert not check['문제']
doc=root/'세계관 설정집'
out={**check,'원화 항목':stats,'검사 시각':lore.stamp(),'누락 원화':todo}
v.write_json(doc/'최종 대조표.json',out)
v.write_json(root/'.build'/'원화 위치.json',files)
for src,dest in [('world-focus','관계도와 인연'),('world-map','세계지도'),('world-life','개인 스토리'),('world-turn','정면과 후면')]:
    p=root/'.build'/(''+src+'.png')
    if p.exists():(doc/(dest+'.png')).write_bytes(p.read_bytes())
print('PASS',len(files),'registered; story entries',len(rows),'files',len(files),'chapters',check['장면 수'].get('personal'))


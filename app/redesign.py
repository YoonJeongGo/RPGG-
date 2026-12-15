"""Apply user-directed outfit and silhouette revisions while keeping original IDs and portraits."""
from pathlib import Path
import json,os,shutil,hashlib
from PIL import Image
import server as v,studio,arrival
revisions={161:("달과 별 문양 쌍검","야간순찰원"),168:("청동빛 의전 쌍검","의전검사"),184:("청자 장식 쌍절곤","의장기예관"),187:("상앗빛 쌍절곤","모래마당지기")}
def revise():
    rows=arrival.cast
    folders=v.scan()[2]
    for n,(oldGear,oldJob) in revisions.items():
        x=rows[n-1]
        ver='re'+str(n)
        src=arrival.inbox/(ver+'.png')
        if not src.exists():continue
        with Image.open(src) as im:im.verify()
        d=folders[x['id']]
        p=studio.read(d)
        info=v.load_char(d)[0]
        if p.get('revision')==ver and d.parent.name==x['cls']:continue
        assert p.get('artKey')=='w'+str(n) and info['name']==x['name']
        assert p['equipment'] in [[oldGear],[x['gear']]] and p['job'] in [oldJob,x['job']]
        target=v.STORE/x['cls']/x['name']
        assert target.resolve().parent.parent==v.STORE.resolve() and d.resolve().parent.parent==v.STORE.resolve()
        if target!=d:
            if target.exists():raise ValueError(target)
            d.rename(target)
            d=target
        name='02_새디자인.png'
        if not (d/name).exists():shutil.copyfile(src,d/name)
        assert arrival.digest(src)==arrival.digest(d/name)
        info['memo']=info['memo'].replace(oldGear,x['gear']).replace(oldJob,x['job'])
        info['images']=[name]+[z for z in info['images'] if z!=name]
        p['job']=x['job'];p['equipment']=[x['gear']]
        p['revision']=ver
        p['imageNotes'][name]='사용자 요청 반영 · '+x['gear']
        p['imageNotes']['01.png']='이전 검토본 · 현재 제작 기준에서 제외'
        if n==187:p['attack']['평타 설명']='빈손인 하진이 발차기로 리듬을 만든다. 1타는 선명하게, 2타는 짧게, 3타는 전신이 크게 열리며 발끝 악센트가 가장 강하다.'
        v.write_json(d/v.INFO,info)
        studio.commit(v,d,p)
        print(n,info['name'],x['job'],x['gear'])
    print('Active paired props',[(d.name,s) for d in v.scan()[2].values() for s in studio.read(d)['equipment'] if '절곤' in s])
if __name__=='__main__':revise()

"""웹툰 단편에서 보완한 인물 원화를 기존 도감에 안전하게 연결한다."""
import json,sys,hashlib
from pathlib import Path
import server as v,studio
def go():
    root=v.ROOT/'Webtoon'/'source'/'references'
    models=json.loads((root/'모델링시안.json').read_text('utf8'))
    refs={row['no']:row for row in json.loads((root/'참조표.json').read_text('utf8'))}
    plans={}
    for item in models:
        row=refs[item['refs'][0]]
        d=v.ROOT/Path(row['gameFile']).parent
        m=d/studio.MANIFEST
        if m not in plans:
            orig=m.read_bytes()
            info=v.load_char(d)[0]
            assert info['id']==row['id'] and hashlib.sha256((v.ROOT/row['gameFile']).read_bytes()).hexdigest()==row['sha256']
            plans[m]=(orig,json.loads(orig),[])
        orig,p,items=plans[m]
        role=item['role']
        if any(a.get('group')=='model' and a['slot']==role and not a.get('deleted') for a in p['assets']):continue
        src=(v.ROOT/item['path']).resolve()
        assert role in studio.MODEL and src.parent==root and src.stat().st_size>10000
        items.append((src,item,row,d))
    if not any(items for _,_,items in plans.values()):print('등록되어 있음');return
    err=v.backup_store()
    if err:raise RuntimeError(err)
    for m,(orig,p,items) in plans.items():
        if not items:continue
        for src,item,row,d in items:
            role=item['role']
            q=dict(name=role+'.png',slot=role,group='model',source='AI 제작 · 단편 인물 자료',note='대표 원화 기반 모델링 시안. 안 보이는 부분의 형태와 장식은 추정이며 검토가 필요합니다.')
            with src.open('rb') as stream:
                a=studio.upload(v,d,p,q,stream,src.stat().st_size)
            assert src.read_bytes()==(d/a['file']).read_bytes()
            a.update(artKey='personal-webtoon-'+item['id'],prompt=item['prompt'],reference=Path(row['gameFile']).name)
        roles=set(a['slot'] for a in p['assets'] if a['group']=='model' and not a.get('deleted'))
        assert set(studio.MODEL)<=roles
        checks=p['checks']
        for field in studio.CHECKS[1:7]:
            if not checks.get(field):checks[field]=2
        assert m.read_bytes()==orig,'인물 동시 편집 중단'
        studio.commit(v,d,p)
        print(d.name,len(items),'등록',len(roles),'종')
if __name__=='__main__':go()

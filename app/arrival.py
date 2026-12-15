"""Register only verified, unique, complete portraits. Do not rewrite existing characters."""
import json, hashlib, shutil, os, uuid
from datetime import datetime
from pathlib import Path
import server as v
import studio
from PIL import Image
from collections import Counter
inbox=v.ROOT/'.build'/'입고'
cast=json.loads((v.APP/'cast.json').read_text(encoding='utf-8'))
cast+=json.loads((v.APP/'additional.json').read_text(encoding='utf-8'))
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def install():
    found=v.scan()[2]
    hashes={digest(f) for d in found.values() for f in v.image_files(d)}
    count=0
    names={studio.read(d).get('nameIdea') for d in found.values()}|{x['name'] for x in cast}
    for x in cast[148:]:
        n=x['n']
        if x['id'] in found:continue
        key='w'+str(n)
        src=inbox/(key+'.png')
        if not src.is_file():continue
        try:
            with Image.open(src) as im:
                assert im.format=="PNG" and im.height>900 and im.width>=700
                im.verify()
        except (ValueError,OSError):continue
        sha=digest(src)
        assert sha not in hashes,x
        cls=v.STORE/x['cls']
        final=cls/x['name']
        assert not final.exists()
        tmp=inbox/(key+'-'+uuid.uuid4().hex[:8])
        tmp.mkdir()
        shutil.copyfile(src,tmp/'01.png')
        assert sha==digest(tmp/'01.png')
        memo=f"직업: {x['job']}\n\n외형: {x['look']}.\n\n고유 요소: {x['gear']}.\n\n{x['description']}"
        info=dict(id=x['id'],name=x['name'],memo=memo,created=datetime.now().isoformat(timespec='seconds'),images=['01.png'])
        v.write_json(tmp/v.INFO,info)
        p=studio.read(tmp)
        ideas=['서','은','별','로','진','루','솔','채','린','민','아','카','엘','오','휘','온','테','연','다','이']
        idea=next(a+x['name'][-1] for a in ideas+list('한해비화안유호인성하담란위소겨울하람선물') if a+x['name'][-1] not in names)
        names.add(idea)
        p.update(job=x['job'],description=x['description'],heightCm=x['heightCm'],weightKg=x['weightKg'],nameIdea=idea,
                 equipment=[x['gear']],artKey=key,origin='신규 · 귀환선',skillPending=True,checks={studio.CHECKS[0]:2},
                 attack={'상태':'제안','공격 횟수':'3','평타 설명':'첫 박은 선명하게, 둘째는 가볍고 짧게, 마지막은 가장 넓은 동작과 긴 여운으로 마친다.'})
        if n==261:
            p['attack'].update({'평타 명칭':'빈 종의 답장','평타 설명':'도겸은 가슴 앞의 종에 세 번 신호를 보낸다. 타격 주체는 전부 등 뒤의 울림쇠다. 1타에 백자 주먹이 먼저 크게 호를 그리고, 2타는 반대편 손으로 짧게 잇는다. 3타는 수호령의 어깨와 몸통 전체가 앞으로 솟구치며 가장 큰 파문을 남긴다. 도겸의 두 발은 세 박 내내 바닥에 닿는다.','공격 이펙트':'1타는 금빛 고리 하나, 2타는 작은 옥빛 잔상, 3타는 겹쳐 퍼지는 거대한 청금색 종파.','연출 유형':'마법'})
        studio.commit(v,tmp,p)
        cls.mkdir(exist_ok=True)
        tmp.rename(final)
        hashes.add(sha)
        count+=1
    if count:v.save_order([d.name for d in v.class_dirs()])
    found=v.scan()[2]
    print("Added",count,"Total",len(found),"Pending",[x['n'] for x in cast if x['id'] not in found])
if __name__=='__main__':install()

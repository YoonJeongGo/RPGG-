"""Place original 4-pose boards once. Each logical shot references the same file and its 2x2 cell."""
import sys
from pathlib import Path
from PIL import Image
import hashlib,json
import server as v,studio
import arrival
def add(x,d,key,kind,slot,src,note,p):
    if any(a.get("artKey")==key for a in p['assets']):return False
    if (kind,slot) in studio.registered_photos(p):return False
    turn=key.startswith('turn')
    if turn and ('model','T자세 후면') in studio.registered_photos(p):return False
    with Image.open(src) as im:
        assert im.format=='PNG'
        if kind=='base' and slot=='combat':
            if not 0.87<im.width/im.height<1.14:
                print('Review unusual aspect ratio',key,im.size)
        if turn and not 0.42<im.width/im.height<0.61:
            print('Review turn',key,im.size)
            return False
        im.verify()
    with src.open('rb') as f:
        a=studio.upload(v,d,p,dict(group=kind,slot=slot,name=note+'.png',note=note,source='AI 제작 · 검수용'),f,src.stat().st_size)
    a.update(artKey=key,reference=v.load_char(d)[0]["images"][0])
    if turn:
        a.update(panel=0,turn=True,note='위 · 정면. 정면과 후면을 같은 크기로 비교하는 리깅 참고용 시트입니다.')
        c={**a,'id':studio.uid(),'family':studio.uid(),'slot':'T자세 후면','panel':1,'note':'아래 · 후면. 양손 엄지와 발 방향을 정면 기준으로 맞춥니다.','boardKey':key}
        c.pop('artKey')
        p['assets'].append(c)
    if slot=='combat':
        a['panel']=0
        a['note']='왼쪽 위 · 무게중심, 관절과 발 위치를 확인하는 전신 기준. 원본 시트에 1~3타가 함께 있습니다.'
        a['name']='리깅 기준과 3연격 원화.png'
        for j,s in enumerate(studio.ATTACK_ART,1):
            if ('attack',s) in studio.registered_photos(p):continue
            c={**a,'id':studio.uid(),'family':studio.uid(),'slot':s,'group':'attack','panel':j,'note':['오른쪽 위 · 선명한 첫 동작','왼쪽 아래 · 짧고 가벼운 연결','오른쪽 아래 · 가장 큰 동작과 강한 여운'][j-1]}
            c.pop('artKey')
            c['boardKey']=key
            p['assets'].append(c)
    return True
def install():
    ix=v.scan()[2]
    counts={}
    for x in arrival.cast:
        d=ix.get(x['id'])
        if not d:continue
        p=studio.read(d)
        dirty=False
        for prefix,kind,slot,note in [('b','base','combat','전투 준비 및 3연격'),('prop','gear','blade','도검 단독 원화'),('sheath','gear','sheath','검집 단독 원화'),('front','model','T자세 정면','정면 · 양손 엄지 위'),('rear','model','T자세 후면','후면 · 양손 엄지 위'),('turn','model','T자세 정면','T자세 정면과 후면')]:
            key=prefix+str(x['n'])
            if x['n'] in (161,168,184,187) and prefix in ('b','prop','sheath'):key='v2'+key
            file=arrival.inbox/(key+'.png')
            if not file.exists():continue
            try:
                if add(x,d,key,kind,slot,file,note,p):
                    dirty=True
                    counts[prefix]=counts.get(prefix,0)+1
            except OSError as e:print('Check',key,e)
        if x['n']==261:
            for prefix,kind,slot,note in [('solo','model','복장 상세','도겸 단독 · 본체 복장과 비례'),('spirit','gear',x['gear'],'울림쇠 단독 · 독립된 상반신과 손의 비례'),('heavy','attack','3타 핵심','울림쇠의 세 번째 응답 · 본체와 수호령의 실루엣 분리')]:
                key=prefix+'261'
                file=arrival.inbox/(key+'.png')
                if file.is_file() and add(x,d,key,kind,slot,file,note,p):
                    dirty=True
                    counts[prefix]=counts.get(prefix,0)+1
        if dirty:studio.commit(v,d,p)
    print('New art',counts)
if __name__=='__main__':install()

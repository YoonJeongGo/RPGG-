"""Compile the authoring notebooks. Existing library entries take priority over any generated source."""
import collections, re, json, sys, hashlib, io
from pathlib import Path
import server as v, studio, lore
from datetime import datetime
from collections import Counter,defaultdict
A=v.APP
cast=json.loads((A/'cast.json').read_text(encoding='utf8'))
cast+=json.loads((A/'additional.json').read_text(encoding='utf8'))
ix={x['id']:x for x in cast}
names={i:x['name'] for i,x in ix.items()}
fullnames=Counter(names.values())
ref=lambda i:'{{'+i+'}}'
namepat=re.compile(r'{{([0-9a-f]{12})}}')
def pretty(s):return namepat.sub(lambda m:names.get(m[1],m[0]),s)
def check():
    folders=v.scan()[2]
    missing=set(ix)-folders.keys()
    print('Missing portraits:',[ix[i]['n'] for i in missing])
    rows=[]
    for stem in ['saga','lives1','lives2','lives3','lives4','lives5','lives6','bonds','newbonds','peers','rest4','tides','bell']:
        f=A/(stem+'.json')
        if not f.exists():
            print('Still writing:',stem)
            if '--install' in sys.argv:raise RuntimeError(f)
            continue
        seed=json.loads(f.read_text(encoding='utf-8-sig'))
        if stem=='bonds' and (A/'bonds_extra.json').is_file():
            extra={r['id']:r for r in json.loads((A/'bonds_extra.json').read_text(encoding='utf-8-sig'))}
            assert len(extra)==148 and set(extra)<={r['id'] for r in seed if r['type']=='relation'}-core_ids
            seed=[extra.get(r['id'],r) for r in seed]
        print(stem,len(seed),dict(Counter(d['type'] for d in seed)))
        for d in seed:
            # The original portrait explicitly describes a middle-aged man. Keep his dates in sync
            # across imported notebooks without changing users' existing records or the source memo.
            hero=(d.get('characters') or [None])[0]
            if hero=='c5446c0d5127' and d['type']=='profile':
                d.update(age=46,birthYear=366)
            if hero=='c5446c0d5127' and d['type']=='personal':
                d['scenes'][0]['year']=366
            raw=json.dumps(d,ensure_ascii=False)
            if 'c5446c0d5127' in raw:
                raw=raw.replace('회력 386년 6월 29일','회력 366년 6월 29일')
                raw=raw.replace('{{c5446c0d5127}} 24세','{{c5446c0d5127}} 44세').replace('{{c5446c0d5127}} 26세','{{c5446c0d5127}} 46세')
            if hero=='587a34bb55e5':
                raw=raw.replace('외삼촌과 누이','외삼촌과 언니').replace('누이가 낡은 찻숟갈','언니가 낡은 찻숟갈')
            d=json.loads(raw)
            if d.get('category')=='개인 의뢰':d['category']='개인'
            if stem=='saga' and d['type']=='clue' and (A/'clue_notes.json').is_file():
                d['details'].update(lore.read(A/'clue_notes.json',{})[d['id']])
            d.setdefault('status','신규 생성')
            d.setdefault('characters',[])
            d.setdefault('body','')
            if d['type']=='profile':
                c=ix[d['characters'][0]]
                assert (d['age'],d['birthYear'])==(c['age'],412-c['age']),(d['title'],d['age'],d['birthYear'])
                d.setdefault('public',c['description'])
                if d.get('title')==c['name']:d['title']=ref(c['id'])
            if d['type']=='relation':
                assert d['year']>=max(412-ix[i]['age'] for i in d['characters']),d['id']
            if d['type'] in ('world','event','org','region','main','sub','villain') and not d.get('spoiler'):
                d.setdefault('public',d['body'].split('\n')[0])
            if d['type']=='quest' and not d.get('spoiler'):
                d.setdefault('public',d.get('details',{}).get('목표',d['title']))
            if d['type'] in ('personal','promotion','voice'):
                d.setdefault('public',ix[d['characters'][0]]['description'])
            rows.append(d)
    if not any(r['type']=='world' for r in rows):return
    # Link names already present in narrative text to the people who appear in that scene.
    # Do not replace short common nouns or homonyms with a guess.
    seen=Counter()
    def link(s,ids):
        if isinstance(s,list):return [link(x,ids) for x in s]
        if isinstance(s,dict):return {k:link(x,ids) for k,x in s.items()}
        if not isinstance(s,str):return s
        for i in ids:
            name=names[i]
            if len(name)<2 or fullnames[name]!=1 or name not in s:continue
            s=re.sub('(?<![가-힣])'+re.escape(name)+r'(?=$|[^가-힣]|은|는|가|이|의|을|를|와|과|도|만|에게|한테|씨|부터|까지|라며|처럼|보다|아[,.!?… ])',ref(i),s)
        return s
    indexes={r['id']:r for r in rows}
    assert len(indexes)==len(rows),[x for x,n in Counter(r['id'] for r in rows).items() if n>1]
    original=len(rows)
    for patch in lore.read(A/'canon_edits.json',[]):
        row=indexes[patch['id']]
        raw=json.dumps(row,ensure_ascii=False)
        if patch['before'] in raw:
            row.update(json.loads(raw.replace(patch['before'],patch['after'])))
    for r in rows[:]:
        ch=r['characters']
        for k in ('title','body','details','secret','aView','bView','scenes','public'):
            if k in r:r[k]=link(r[k],ch)
        if r['type']=='event' and type(r.get('year'))==int:
            ages={i:r['year']-412+ix[i]['age'] for i in ch}
            if r['year']<400:
                # An archive can cite modern investigators. Never count them as eyewitnesses.
                later=[i for i in ch if ages[i]<16]
                if later:
                    r.setdefault('details',{})['후대의 조사자']=' · '.join(ref(i) for i in later)+' (현재 시점의 관련자)'
                    r['researchers']=later
                    r['characters']=[i for i in ch if i not in later]
                    ages={i:a for i,a in ages.items() if i not in later}
            assert all(a>=0 for a in ages.values()),(r['id'],ages)
            if ages:r.setdefault('details',{})['당시 나이']=' · '.join(f'{ref(i)} {a}세' for i,a in ages.items())
    births=defaultdict(list)
    for c in cast:births[412-c['age']].append(c['id'])
    for yr,group in sorted(births.items()):
        rows.append(dict(id='birth-'+str(yr),year=yr,type='event',title=f'회력 {yr}년의 출생 기록',body=' · '.join(map(ref,group)),characters=group,status='신규 생성',details={'기준 연령':'출생 시 0세. 회력 412년 말 연령으로 환산한다.'}))
    errors=[]
    for r in rows:
        try:lore.validate(v,r,indexes,set(ix))
        except Exception as e:errors.append((r.get('id'),r.get('title'),str(e)))
    if errors:print('errors',len(errors),errors[:12])
    cnt=Counter(r['type'] for r in rows)
    for t in ['personal','profile','promotion','voice']:
        cover=Counter(r['characters'][0] for r in rows if r['type']==t)
        print(t,'covered',len(cover),'dupes',sum(n>1 for n in cover.values()))
        if '--install' in sys.argv:assert len(cover)==len(ix)==cnt[t]
    edges=defaultdict(set)
    kinds=Counter()
    for r in rows:
        if r['type']=='relation':
            a,b=r['characters']
            if b in edges[a]:errors.append((r['id'],'duplicate pair'))
            edges[a].add(b);edges[b].add(a);kinds[r['kind']]+=1
    pending=set(ix);groups=[]
    while pending:
        nxt={pending.pop()}
        group=set()
        while nxt:
            group.update(nxt)
            nxt=set.union(*(edges[n] for n in nxt))-group
        pending-=group
        groups.append(sorted(ix[n]['n'] for n in group))
    print('Graph components',len(groups),[g for g in groups if len(g)<60][:40],dict(kinds))
    print('Records',len(rows),dict(cnt))
    print('Quests',Counter(r.get('category') for r in rows if r['type']=='quest'))
    for t in ('main','personal','voice','promotion','clue','profile'):
        print(t,Counter((len(r.get('scenes',[])),len(r.get('details',{}))) for r in rows if r['type']==t).most_common(7))
    v.write_json(v.ROOT/'.build'/'편찬중.json',rows)
    if '--install' not in sys.argv:return
    assert not errors and not missing and set(ix)==set(edges) and len(groups)==1
    import continuity
    assert not continuity.verify(rows)['문제']
    existing={r['id']:r for r in lore.db(v)}
    now=lore.stamp()
    print('Already preserved',len(existing))
    for r in rows:
        existing.setdefault(r['id'],dict(r,rev=1,updated=now))
    lore.save(v,lore.home(v)/'records.json',list(existing.values()))
    assert lore.db(v)==list(existing.values())
    doc=v.ROOT/'세계관 설정집'
    doc.mkdir(exist_ok=True)
    def write(name,types):
        data={'people':names,'records':sorted([r for r in existing.values() if r['type'] in types],key=lambda r:(r.get('year',9999),r.get('chapter',0)))}
        (doc/(name+'.md')).write_text(lore.markdown(data),encoding='utf-8-sig')
    write('세계관과 용어 사전',['world','region','org','villain'])
    write('연대표',['event','relation'])
    write('메인 스토리',['main'])
    write('인물 관계',['relation'])
    write('전체 원고',lore.TYPES)
    lines=['# 인물 목록','회력 412년 말 기준. 캐릭터 번호와 이름은 현재 편찬 시점의 값이며 프로그램 내부 연결은 ID를 사용한다.','|번호|이름|계열|직업|나이|키|체중|인연|ID|','|---|---|---|---|---|---|---|---|---|']
    for x in cast:lines.append('|'+ '|'.join(str(x[k]) for k in ['n','name','cls','job','age','heightCm','weightKg'])+f"|{len(edges[x['id']])}|{x['id']}|")
    (doc/'인물 목록.md').write_text('\n'.join(lines),encoding='utf-8-sig')
    v.write_json(doc/'편찬검사.json',dict(time=now,counts=cnt,connected=len(groups),ids=len(ix),errors=errors,relationships=kinds))
core_ids={r['id'] for r in lore.read(A/'bonds.json',[])[:38] if r['type']=='relation'}
if __name__=='__main__':check()

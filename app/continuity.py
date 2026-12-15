"""Check all linked story records against the actual library. No edits to source manuscripts."""
from pathlib import Path
import collections,sys,re,json
import server as v, studio,lore
from compile_world import cast,ix,names,pretty,A
from collections import Counter,defaultdict
def verify(rows):
    failures=[]; warnings=[];counts=Counter()
    def test(k,ok,ref):
        counts[k]+=1
        if not ok:failures.append((k,ref))
    by={r['id']:r for r in rows}
    test('중복 없는 ID',len(rows)==len(by),'설정')
    sectors=defaultdict(list)
    folders=v.scan()[2]
    test('인물과 도감 대응',set(ix)<=set(folders),'보관함')
    for r in rows:
        sectors[r['type']].append(r)
        rid=r['id']
        try:lore.validate(v,r,by,set(folders))
        except Exception as e: failures.append((str(e),rid))
        codes=re.findall(r'{{([^{}]+)}}',json.dumps(r,ensure_ascii=False))
        test('본문 인물 참조',set(codes)<=set(folders),rid)
        counts['인물 링크']+=len(codes)
    for k in ['profile','personal','promotion','voice']:
        test('대표 인물당 원고 1개',Counter(r['characters'][0] for r in sectors[k])==Counter(ix.keys()),k)
    jobs=Counter()
    for r in sectors['quest']:
        if r.get('category','').startswith('개인'):jobs[r['characters'][0]]+=1
    test('개인 퀘스트 배정',jobs==Counter(ix.keys()),[k for k in ix if jobs[k]!=1])
    for r in sectors['profile']:
        who=r['characters'][0];c=ix[who]
        test('프로필과 인물 ID',r['id']=='p-'+who,who)
        test('출생과 연령',r['birthYear']==412-c['age'] and r['age']==c['age'],who)
        test('출신과 소속',r.get('region')==c['region'] and r.get('org')==c['org'],who)
        test('기존 성별',str(r['gender'])[:1]==str(c['gender'])[:1],(who,c['gender'],r['gender']))
        d=folders[who]
        data=studio.read(d)
        test('기본 공격 3타',data['attack'].get('공격 횟수')=='3',who)
        test('키와 체중',data.get('heightCm') and data.get('weightKg'),who)
        b=re.search(r'(\d{3})년\s*(\d{1,2})월\s*(\d{1,2})일',r.get('details',{}).get('생일',''))
        if b:
            from datetime import date
            try: date(*map(int,b.groups()))
            except ValueError: failures.append(('존재하지 않는 생일',who))
            test('생일과 출생년',int(b[1])==r['birthYear'],who)
    for r in sectors['event']:
        for i in r['characters']:
            test('사건 당시 생존 연령',r['year']>=412-ix[i]['age'],r['id'])
    for r in sectors['personal']:
        who=r['characters'][0]
        test('개인편 여덟 장',len(r['scenes'])>=8 and all(s.get('title') and s.get('body') for s in r['scenes']),r['id'])
        for s in r['scenes']:
            if type(s.get('year')) is int:test('회상 시점과 출생',s['year']>=412-ix[who]['age'],r['id'])
    for r in sectors['promotion']:
        test('기본 및 세 단계 전직',len(r['scenes'])>=4 and all(s.get('body') for s in r['scenes']),r['id'])
    for r in sectors['voice']:
        test('19개 상황 대사',len(r['details'])>=19 and all(r['details'].values()),r['id'])
    for r in sectors['clue']:
        test('복선 등장과 회수',0<=r['chapter']<=r['endChapter']<=10 and r.get('secret'),r['id'])
    ch=sorted(sectors['main'],key=lambda r:r['chapter'])
    test('서장부터 종장까지',[r['chapter'] for r in ch]==list(range(11)),'본편')
    for j,r in enumerate(ch):
        test('여행 순서',r.get('year')==(412 if j==0 else 414 if j==10 else 413) and r.get('region')==['r1','r1','r2','r3','r4','r5','r1','r6','r2','r7','r1'][j],r['id'])
    near=defaultdict(set);family=[]
    for r in sectors['relation']:
        a,b=r['characters']
        test('인물 쌍 중복',b not in near[a],r['id'])
        near[a].add(b);near[b].add(a)
        ages=[ix[x]['age']+r['year']-412 for x in (a,b)]
        test('첫 만남 생년',min(ages)>=0,r['id'])
        test('양측 시점과 변화 장',r['aView']!=r['bView'] and 0<=r['chapter']<=r['endChapter']<=10,r['id'])
        if '가족' in (r['kind'],r['past'],r['future']):
            family.append([r['id'],names[a],names[b],*ages,pretty(r['details'].get('서로 부르는 말',r['details'].get('호칭','')))])
        if r['kind']=='사제' and max(ages)<16:warnings.append(['미성년 사제',r['id'],ages])
    group=set();waiting={next(iter(ix))}
    while waiting:
        a=waiting.pop();group.add(a)
        waiting.update(near[a]-group)
    test('관계망 전체 연결',group==set(ix),sorted(set(ix)-group))
    out={'검사 횟수':counts,'원고':Counter(r['type'] for r in rows),'문제':failures,'점검':warnings,'첫 만남 당시 가족 구성원 나이와 호칭':family,'인물별 인연 수 분포':Counter(len(near[x]) for x in ix),'장면 수':{t:sum(len(r.get('scenes',[])) for r in l) for t,l in sectors.items()},'퀘스트':Counter(r.get('category') for r in sectors['quest']),'방향':Counter('상호' if r['mutual'] else '일방' for r in sectors['relation'])}
    v.write_json(v.ROOT/'.build'/'교차검증.json',out)
    print('Findings',len(failures),failures[:10],warnings[:8])
    print('Kinship',family[:10]);print('Links',out['인물별 인연 수 분포'],out['방향'])
    return out
if __name__=='__main__':
    data=lore.db(v) if '--live' in sys.argv else lore.read(v.ROOT/'.build'/'편찬중.json',[])
    result=verify(data)
    if result['문제']:sys.exit(1)


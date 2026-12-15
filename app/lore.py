"""Story records live next to the collection. Imports are insert-only; edits use optimistic revisions."""
import io, json, re, tempfile, shutil, os, zipfile, urllib.parse
from datetime import datetime
from pathlib import Path

STATES=['신규 생성','검토 중','확정','수정 필요','폐기']
TYPES='world region org event main profile personal promotion sub quest clue villain relation voice'.split()
KINDS='가족 사제 동료 라이벌 적대 애정 동경 배신 계약 기타'.split()
LABELS=dict(zip(TYPES,'세계관 국가·지역 조직·세력 연대표 메인스토리 상세프로필 개인스토리 전직스토리 서브스토리 퀘스트 복선·비밀 주요악역 인물관계 상황별대사'.split()))
def home(v):
    return v.STORE/'_세계관'
def stamp():
    return datetime.now().isoformat(timespec='milliseconds')
def read(path,missing):
    if not path.is_file():return missing
    return json.loads(path.read_text(encoding='utf-8'))
def db(v):
    return read(home(v)/'records.json',[])
def save(v,path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    v.write_json(path,data)
def validate(v,r,ids,people):
    def check(ok,msg):
        if not ok:raise v.ApiError(msg,400)
    check(isinstance(r,dict),'설정 형식을 확인해 주세요.')
    key=r.get('id','')
    check(isinstance(key,str) and re.fullmatch('[a-zA-Z0-9_-]{1,120}',key),'설정 ID에 영문, 숫자, 붙임표, 밑줄만 쓸 수 있습니다.')
    check(r.get('type') in TYPES and r.get('status') in STATES,'설정 유형이나 상태를 확인해 주세요.')
    check(isinstance(r.get('title'),str) and r['title'].strip(),'제목을 입력해 주세요.')
    chars=r.get('characters',[])
    check(isinstance(chars,list) and all(isinstance(c,str) and c in people for c in chars),'연결할 인물을 확인해 주세요.')
    check(len(chars)==len(set(chars)),'같은 인물이 두 번 연결됐습니다.')
    for k,t in [('org','org'),('region','region')]:
        rid=r.get(k)
        if rid:check(isinstance(rid,str) and ids.get(rid,{}).get('type')==t,k+' 연결을 확인해 주세요.')
    if r['type']=='relation':
        check(len(chars)==2 and all(r.get(k) in KINDS for k in ('kind','past','future')),'두 인물과 관계 유형을 확인해 주세요.')
        check(all(isinstance(r.get(k),str) and r[k].strip() for k in ('aView','bView')),'두 사람의 관점을 모두 입력해 주세요.')
        check(isinstance(r.get('mutual'),bool),'관계 방향을 선택해 주세요.')
        check(all(type(r.get(k)) is int for k in ('chapter','endChapter')) and r['chapter']<=r['endChapter'],'관계가 변하는 장의 순서를 확인해 주세요.')
    if r['type']=='profile' and all(k in r for k in ('age','birthYear')):
        check(type(r['age']) is int and type(r['birthYear']) is int and r['age']>=0 and r['age']+r['birthYear']==412,'회력 412년 말 나이와 출생 연도를 확인해 주세요.')
    refs=re.findall(r'{{([a-f0-9]{12})}}',json.dumps(r,ensure_ascii=False))
    check(set(refs)<=people,'본문의 인물 ID를 확인해 주세요.')
def update(v,r):
    if not isinstance(r.get('id'),str):raise v.ApiError('설정 ID를 확인해 주세요.',400)
    rows=db(v)
    index={x['id']:x for x in rows}
    old=index.get(r.get('id'))
    if (old['rev'] if old else 0)!=r.get('rev',0):
        raise v.ApiError('다른 창에서 수정했습니다. 새로 불러온 뒤 변경 이력을 확인해 주세요.',409)
    if old and old['type']!=r.get('type'):raise v.ApiError('기존 설정 유형은 유지해 주세요.')
    existing=set(v.scan()[2])
    if old:existing.update(old.get('characters',[]))
    validate(v,r,index,existing)
    if r['type']=='profile' and (not r.get('characters') or r['id']!='p-'+r['characters'][0]):
        raise v.ApiError('첫 인물과 프로필 ID를 일치시켜 주세요.',400)
    if r['type']=='relation' and r['status']!='폐기':
        for row in rows:
            if row['type']=='relation' and row['status']!='폐기' and row['id']!=r['id'] and set(row['characters'])==set(r['characters']):
                raise v.ApiError('이미 두 사람의 관계가 있어요. 해당 기록에서 양쪽 시점과 변화를 수정하세요.',400)
        if type(r.get('year')) is int and any(index.get('p-'+i,{}).get('birthYear',-10**6)>r['year'] for i in r['characters']):
            raise v.ApiError('첫 만남이 출생 연도보다 앞섭니다.',400)
    r={**r,'rev':(old['rev'] if old else 0)+1,'updated':stamp()}
    if old:
        f=home(v)/'이력'/('record-'+old['id'].encode().hex()+'.json')
        h=read(f,[])
        if not h or h[-1]['rev']!=old['rev']:
            save(v,f,h+[old])
    index[r['id']]=r
    save(v,home(v)/'records.json',list(index.values()))
    return {'record':r}
def cast(v,rows):
    profiles={r['characters'][0]:r for r in rows if r['type']=='profile' and r.get('characters') and r['status']!='폐기'}
    result=[]
    for i,f in v.scan()[2].items():
        info,imgs=v.load_char(f)
        p=profiles.get(i,{})
        url=('/files/'+urllib.parse.quote(imgs[0].relative_to(v.STORE).as_posix())+'?thumb=1&v='+str(imgs[0].stat().st_mtime_ns)) if imgs else ''
        prod=v.studio.read(f)
        result.append(dict(id=i,name=info['name'],cls=f.parent.name,thumb=url,job=prod.get('job',''),heightCm=prod.get('heightCm'),weightKg=prod.get('weightKg'),region=p.get('region',''),org=p.get('org',''),age=p.get('age'),gender=p.get('gender','')))
    return result
def visible(r):
    if r.get('spoiler') or r['type']=='clue' or r['status']=='폐기':return None
    # Explicit publishable fields only. Internal notes, draft scenes and future relationship states never leave via public export.
    fields='id title type region org characters public year chapter x y category kind mutual'.split()
    pub={k:r[k] for k in fields if k in r}
    if r['type']=='profile':
        pub.update({k:r[k] for k in ['age','birthYear','gender'] if k in r})
    pub['body']=pub.pop('public','')
    return pub if pub['body'] or r['type'] in ('profile','region','org') else None
def export_data(v,rows,people,who='',spoilers=False):
    if who and who not in {x['id'] for x in people}:raise v.ApiError('등록된 인물이 아닙니다.',404)
    if who:
        subject=next(c for c in people if c['id']==who)
        rows=[r for r in rows if who in r.get('characters',[]) or who in r.get('researchers',[]) or r['id'] in {subject.get('org'),subject.get('region')}]
    if not spoilers:rows=[p for r in rows if (p:=visible(r))]
    used={i for r in rows for i in r.get('characters',[])}
    if who:used.update(re.findall(r'{{([a-f0-9]{12})}}',json.dumps(rows,ensure_ascii=False)))
    names={c['id']:c['name'] for c in people if not who or c['id'] in used or c['id']==who}
    return dict(people=names,records=rows)
def markdown(data):
    names=data['people']
    def render(t):
        return re.sub(r'{{([a-f0-9]{12})}}',lambda m:names.get(m[1],m[1]),str(t))
    def flatten(obj,level=3):
        if isinstance(obj,dict):
            for k,x in obj.items():
                if x is None or x=='' or x==[] or x=={}:continue
                if isinstance(x,(list,dict)):
                    yield '#'*min(6,level)+' '+str(k)
                    yield from flatten(x,level+1)
                else:yield '**'+k+'**　'+render(x)
        elif isinstance(obj,list):
            for j,x in enumerate(obj):
                if isinstance(x,dict):yield '---'
                yield from flatten(x,level)
        else:yield render(obj)
    out=['# 막차에 없는 이름','회력 412년 · 인물과 세계 기록']
    for r in data['records']:
        out.extend(['## '+LABELS.get(r['type'],r['type'])+' · '+render(r['title']),' · '.join(names.get(c,c) for c in r.get('characters',[])),render(r.get('body',''))])
        out.extend(flatten({k:v for k,v in r.items() if k not in ('title','body','characters','type','updated','rev')}))
    return '\n\n'.join(out)+'\n'
def download(v,h,path,q):
    archive=None
    with v.LOCK:
        if path.endswith('backup'):
            archive=tempfile.TemporaryFile(dir=v.ROOT)
            try:
                with zipfile.ZipFile(archive,'w',allowZip64=True) as z:
                    for folder in (v.STORE,v.TRASH):
                        if not folder.exists():continue
                        for f in folder.rglob('*'):
                            if f.is_file() and f.resolve().is_relative_to(folder.resolve()):
                                z.write(f,f.relative_to(v.ROOT).as_posix(),compress_type=zipfile.ZIP_DEFLATED if f.suffix=='.json' else zipfile.ZIP_STORED)
                size=archive.tell()
                archive.seek(0)
            except Exception:
                archive.close()
                raise
            ext,typ='zip','application/zip'
        else:
            rows=db(v)
            data=export_data(v,rows,cast(v,rows),q.get('character',''),q.get('spoilers')=='1')
            if q.get('format')=='md':
                buf=markdown(data).encode('utf-8-sig')
                ext,typ='md','text/markdown; charset=utf-8'
            else:
                buf=json.dumps(data,ensure_ascii=False,indent=2).encode()
                ext,typ='json','application/json; charset=utf-8'
            archive=io.BytesIO(buf);size=len(buf)
    with archive:
        h.send_response(200)
        h.send_header('Content-Type',typ)
        h.send_header('Cache-Control','no-store')
        h.send_header('Content-Disposition','attachment; filename="RPG-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'.'+ext+'"')
        h.send_header('Content-Length',str(size))
        h.end_headers()
        shutil.copyfileobj(archive,h.wfile)
def route(v,h,method,path,q):
    if method=='GET' and path=='/api/lore':
        rows=db(v)
        return dict(records=rows,cast=cast(v,rows),layout=read(home(v)/'layout.json',{}))
    if method=='GET' and path=='/api/lore/history':
        rid=q.get('id','')
        if not re.fullmatch('[a-zA-Z0-9_-]{1,120}',rid):raise v.ApiError('잘못된 설정 ID입니다.')
        return dict(history=read(home(v)/'이력'/('record-'+rid.encode().hex()+'.json'),[])[::-1])
    if method=='POST':
        if int(h.headers.get('Content-Length') or 0)>2097152:raise v.ApiError('한 번에 편집할 수 있는 분량을 넘었습니다.',413)
        data=h._jbody()
        if not isinstance(data,dict):raise v.ApiError('설정 형식이 잘못됐습니다.')
        if path=='/api/lore/layout':
            save(v,home(v)/'layout.json',data)
            return {'ok':True}
        if path=='/api/lore':return update(v,data)
    raise v.ApiError('세계관 경로를 확인해 주세요.',404)

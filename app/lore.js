(() => {
'use strict';

// The book lives above the studio. Closing the dialog leaves its selected card and tab intact.
const types = {
  world:'세계관', villain:'적대 인물과 세력', region:'국가 및 지역', org:'조직 및 세력',
  event:'세계관 연대표', main:'메인 스토리', profile:'인물 프로필', relation:'인물 관계',
  personal:'개인 스토리', promotion:'전직 스토리', sub:'서브 스토리', quest:'퀘스트',
  voice:'대사', clue:'복선 및 비밀'
};
const pages = {
  home:'캐릭터 도감', world:'세계관', map:'세계지도', region:types.region, org:types.org,
  relation:'전체 인물 관계도', event:types.event, main:types.main, personal:'캐릭터 개인 스토리',
  sub:types.sub, quest:types.quest, clue:types.clue, manage:'설정 관리', search:'통합 검색'
};
const groups = [
  ['세계와 사람들','world','map','region','org','relation','event'],
  ['이야기','main','personal','sub','quest','clue'], ['기록실','manage']
];
const tabs = ['profile','relation','personal','org','promotion','event','quest','voice','clue'];
const states = ['신규 생성','검토 중','확정','수정 필요','폐기'];
const kinds = ['가족','사제','동료','라이벌','적대','애정','동경','배신','계약','기타'];
const icons = {
  home:'M4 20v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2z M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  world:'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1z M12 6v15',
  map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15 M15 6v15',
  region:'M3 21h18 M5 21V10h5v11 M14 21V10h5v11 M3 10l9-7 9 7z',
  org:'M4 4l8-2 8 2v8q0 6-8 10-8-4-8-10z M12 6v10 M8 10h8',
  relation:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M6 15l5-7m2 0 5 7m-10 3h8',
  event:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
  main:'M12 2l8 10-8 10-8-10z M12 8v8 M9 12h6',
  personal:'M4 20l5-1 12-12-4-4L5 15z M14 6l4 4 M3 22h17',
  sub:'M5 4h14v12H5z M8 8h8 M8 12h5 M8 20h8',
  quest:'M6 5H4v16h16V5h-2 M9 3h6v4H9z M8 13l3 3 5-6',
  clue:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6 M8 10h4',
  manage:'M3 6h7m4 0h7 M3 18h12m4 0h2 M3 12h2m4 0h12 M10 4h4v4h-4z M5 10h4v4H5z M15 16h4v4h-4z',
  back:'M20 12H4m7-7-7 7 7 7', close:'M5 5l14 14 M19 5L5 19', menu:'M3 6h18 M3 12h18 M3 18h18',
  edit:'M4 20l5-1 12-12-4-4L5 15z M14 6l4 4', plus:'M4 12h16 M12 4v16',
  next:'M4 12h16m-7-7 7 7-7 7', save:'M4 4h13l3 3v13H4z M8 4v6h8V4 M8 20v-6h8v6'
};
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" class="lb-icon"><path d="${icons[key]}"/></svg>`;
const escapeMap = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = x => String(x ?? '').replace(/[&<>"']/g, sym => escapeMap[sym]);
const validId = x => typeof x === 'string' && /^[0-9a-f]{12}$/i.test(x);
const refs = /\{\{([a-f0-9]{12})\}\}/gi;
const join = (list, fn) => list.map(fn).join('');
const pairs = list => list.map(v => [v,v]);
const count = n => n.toLocaleString('ko-KR');
const chapter = n => n === 0 ? '서장' : n === 10 ? '후일담' : `${n}장`;
const chapters = Array.from({length:11},(_,i)=>[i,chapter(i)]);
const blank = (label,opts) => [['',label],...opts];
const choices = (opts,selected='') => join(opts,([k,v]) =>
  `<option value="${esc(k)}"${String(k)===String(selected)?' selected':''}>${esc(v)}</option>`);
const button = (action,label,value='',cls='',title='') =>
  `<button type="button" class="lb-btn ${cls}" data-lb="${action}" data-val="${esc(value)}"${title?` title="${esc(title)}" aria-label="${esc(title)}"`:''}>${label}</button>`;
const actionIcon = (name,key,label,value='') => button(name,icon(key),value,'lb-square',label);
const note = text => `<p class="lb-note">${esc(text)}</p>`;
const none = text => `<div class="lb-none">${icon('world')}${esc(text)}</div>`;
const api = '/api/lore';
async function request(path='',payload) {
  const init = payload === undefined ? {cache:'no-store'} :
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)};
  const res = await fetch(api+path,init);
  const data = await res.json().catch(()=>null);
  if (!res.ok || !data || data.error) {
    const err = new Error(data?.error || `요청을 처리하지 못했습니다 (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const book = document.createElement('dialog');
book.id = 'loreBook';
book.lang = 'ko';
book.setAttribute('aria-label','막차에 없는 이름 세계관 기록실');
book.innerHTML = `
  <button class="lb-shade" type="button" aria-label="목차 접기" data-lb="menu" tabindex="-1"></button>
  <nav class="lb-nav" aria-label="세계관 목차">
    <div class="lb-title"><span>귀환선 조합 &nbsp; / &nbsp; 기록실</span><strong>막차에 없는 이름</strong></div>
    ${button('exit',icon('back')+pages.home,'','lb-return')}
    ${join(groups,([group,...items])=>`<div class="lb-group">${group}</div>${join(items,k=>button('page',icon(k)+pages[k],k,'lb-navitem'))}`)}
    <div class="lb-stamp">회력 412년 12월 31일</div>
  </nav>
  <div class="lb-shell">
    <header class="lb-top">
      ${button('menu',icon('menu'),'','lb-square lb-menu','목차 열기')}
      ${actionIcon('back','back','이전 화면')}
      <div class="lb-crumb"></div>
      <label class="lb-find">${icon('clue')}<input type="search" autocomplete="off" aria-label="전체 설정 검색" placeholder="인물, 사건, 대사 검색" maxlength="200"></label>
      <select class="lb-mode" aria-label="열람 모드">${choices([['player','플레이어'],['dev','개발자']])}</select>
      <label class="lb-secret-toggle" hidden><input type="checkbox">비밀 표시</label>
      ${actionIcon('exit','close','도감으로 돌아가기')}
    </header>
    <div class="lb-scroll" tabindex="-1"></div>
  </div>
  <div class="lb-toast" role="status" hidden></div>`;
document.body.append(book);
const $ = selector => book.querySelector(selector);
const pane = $('.lb-scroll');
const searchBox = $('.lb-find input');
const launch = document.createElement('button');
launch.id='loreLaunch';
launch.type='button';
launch.innerHTML = icon('world')+'<span>세계관 기록실</span>'+icon('next');
(document.querySelector('.brand') || document.querySelector('h1')?.parentElement || document.body).append(launch);

let cast=[], people=new Map(), records=[], layout={}, visible=[], byId=new Map(), searchable=new Map();
let developer=localStorage.getItem('loreMode')!=='player', reveal=localStorage.getItem('loreSecret')!=='hide', ready=false, route={}, stack=[], editor=null;
let dispose, noticeTimer, findTimer, session=0, busy=false, generation=0, layoutQueue=Promise.resolve();
const secrets = () => developer && reveal;
function notify(message) {
  const n=$('.lb-toast');
  n.textContent=message;
  n.hidden=false;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>n.hidden=true,4200);
}
function name(id) { return people.get(id)?.name || '이름 미상'; }
function label(id) {
  const c=people.get(id);
  const job=c?.job || byId.get('p-'+id)?.details?.['직책'];
  return c ? [c.name,c.cls,job,id].filter(Boolean).join(' · ') : `인물 미상 · ${id}`;
}
function plain(value) { return String(value??'').replace(refs,(_,id)=>name(id)); }
function rich(value) {
  return esc(value).replace(refs,(_,id)=>people.has(id)
    ? button('char',esc(name(id)),id,'lb-inline',label(id)) : '인물 미상');
}
function portrait(c) {
  if(c?.thumb) {
    try {
      const url = new URL(c.thumb,location.href);
      if(url.origin===location.origin && /^https?:$/.test(url.protocol)) {
        return `<img class="lb-face" data-face="${esc(c.id)}" src="${esc(url.href)}" alt="" loading="lazy" decoding="async">`;
      }
    } catch { /* fall back to the initial */ }
  }
  return `<span class="lb-face">${esc(c?.name?.slice(0,1) || '·')}</span>`;
}
const person = id => button('char',portrait(people.get(id))+`<span>${esc(name(id))}<small>${esc(people.get(id)?.cls)}</small></span>`,id,'lb-person',label(id));
const linked = (id,fallback='') => {
  const r=byId.get(id);
  return r ? button('read',esc(plain(r.title)),id,'lb-link') : esc(fallback);
};
const recType = r => Object.hasOwn(types,r.type) ? types[r.type] : '설정';
const chars = r => Array.isArray(r.characters) ? r.characters.filter(validId) : [];
function fieldsText(obj) {
  if (Array.isArray(obj)) return obj.map(fieldsText).join(' ');
  if (obj && typeof obj==='object') return Object.entries(obj).map(([k,v])=>
    `${/[가-힣]/.test(k)?k:''} ${fieldsText(v)}`).join(' ');
  return String(obj??'');
}
const normalize = value => String(value).normalize('NFC').toLocaleLowerCase('ko-KR').replace(/\s+/g,' ');
function install(data) {
  if(!Array.isArray(data.records)||!Array.isArray(data.cast)) throw new Error('설정 목록과 인물 목록을 확인해 주세요.');
  cast=data.cast.filter(c=>validId(c.id));
  people=new Map(cast.map(c=>[c.id,c]));
  records=data.records;
  layout=data.layout || {};
  ready=true;
  indexRecords();
}
// Retain full originals for revision-safe writes. All reading surfaces share a sanitized projection.
function project(r) {
  if (!secrets() && r.spoiler) return null;
  if (secrets()) return r;
  if(r.type==='clue')return null;
  const {id,title,type,characters,region,org,status,age,birthYear,gender,year,chapter,x,y,category,kind,mutual,rev}=r;
  const out={id,title,type,characters,region,org,status,age,birthYear,gender,year,chapter,x,y,category,kind,mutual,rev,body:r.public||''};
  for(const k in out)if(out[k]===undefined)delete out[k];
  if(type==='relation'){
    out.past=kind;out.future=kind;out.aView='';out.bView='';
    out.chapter=0;out.endChapter=10;
  }
  return out;
}
function indexRecords() {
  visible=records.filter(r=>r.status!=='폐기'||developer).map(project).filter(Boolean);
  byId=new Map(visible.map(r=>[r.id,r]));
  const members=new Map();
  for(const c of cast) {
    const p=byId.get('p-'+c.id);
    if(p&&p.status!=='폐기') for(const k of ['org','region','age','gender'])c[k]=p[k]??'';
    for(const id of [c.org,c.region]){
      if(!id)continue;
      if(!members.has(id))members.set(id,[]);
      members.get(id).push(c.id);
    }
  }
  // Resolve membership on read so moving a person never edits a confirmed faction manuscript.
  visible=visible.map(r=>{
    if(!['region','org'].includes(r.type))return r;
    const view={...r,characters:[...new Set([...(members.get(r.id)||[]),...chars(r)])]};
    byId.set(r.id,view);
    return view;
  });
  searchable=new Map();
}
// Defer indexing long story text until the first search after a write or a mode change.
function searchText(r) {
  if(searchable.has(r.id)) return searchable.get(r.id);
  const all=fieldsText(r);
  const refsText=chars(r).map(id=>label(id)).join(' ');
  const context=[recType(r),byId.get(r.region)?.title,byId.get(r.org)?.title,
    r.chapter!=null?chapter(r.chapter):'',r.year!=null?`회력 ${r.year}년`:'',refsText].join(' ');
  const text=normalize(`${plain(all)} ${plain(context)} ${r.id}`);
  searchable.set(r.id,text);
  return text;
}
const active = () => visible.filter(r=>r.status!=='폐기');
const typeRows = t => active().filter(r=>r.type===t);
const recordOptions = t => typeRows(t).map(r=>[r.id,plain(r.title)]);
const charOptions = () => cast.map(c=>[c.id,label(c.id)]);
const originPage = t => ({villain:'world',profile:'personal',voice:'personal',promotion:'personal'})[t] || t;
const where = () => pages[route.page]||pages.world;
const charRoute = (id,type='profile') => ({page:originPage(type),focus:id,tab:type});
function position() {
  return {...route,top:pane.scrollTop,limit:route.limit||36};
}
function cleanup() {
  generation++;
  clearTimeout(findTimer);
  const release=dispose;
  dispose=null;
  if (typeof release==='function') {
    try { release(); } catch { /* An atlas has already been detached. */ }
  }
}
function go(next,replace=false) {
  if(!replace && route.page) {
    stack.push(position());
    if(stack.length>80) stack.shift();
  }
  route=next;
  draw();
}
function back() {
  const last=stack.pop();
  if(last) go(last,true);
  else exit();
}
function exit() {
  cleanup();
  session++;
  ready=false;
  stack=[];
  route={};
  book.classList.remove('lb-menu-open');
  if(book.open) book.close();
  pane.replaceChildren();
  $('.lb-toast').hidden=true;
}
async function open(start) {
  if(editor && !await finishEdit()) return;
  const token=++session;
  cleanup();
  ready=false;
  route=start;
  stack=[];
  pane.innerHTML=none('기록을 불러오는 중입니다…');
  if(!book.open) book.showModal();
  syncHeader();
  try {
    const data=await request();
    if(token!==session) return;
    install(data);
    draw();
  } catch(err) {
    if(token!==session) return;
    ready=false;
    pane.innerHTML=none(`기록을 열 수 없습니다. ${err.message}`)+button('retry','다시 시도','','lb-gold');
  }
}
launch.addEventListener('click',()=>open({page:'world'}));
window.openLoreForChar=(id,type='profile')=>{
  if(!validId(id)) return;
  return open(charRoute(id,tabs.includes(type)?type:'profile'));
};


function syncHeader() {
  book.classList.remove('lb-menu-open');
  book.classList.toggle('lb-editing',!!editor);
  const menu=$('[data-lb="menu"].lb-menu');
  menu.setAttribute('aria-expanded','false');
  for (const node of book.querySelectorAll('.lb-navitem')) {
    if(node.dataset.val===route.page) node.setAttribute('aria-current','page');
    else node.removeAttribute('aria-current');
  }
  $('.lb-crumb').textContent=editor?'설정 편집':where();
  if(searchBox.value!==(route.q||'')) searchBox.value=route.q||'';
  searchBox.disabled=!ready||!!editor;
  $('.lb-mode').value=developer?'dev':'player';
  $('.lb-secret-toggle').hidden=!developer;
  $('.lb-secret-toggle input').checked=secrets();
  $('.lb-navitem[aria-current]')?.scrollIntoView({block:'nearest'});
}
function heading(title,subtitle='',actions='') {
  return `<div class="lb-heading"><div><h2>${esc(title)}</h2>${subtitle?note(subtitle):''}</div><div class="lb-row">${actions}</div></div>`;
}
function exportsFor(id='') {
  const url = format => `${api}/export?format=${format}${validId(id)?'&character='+id:''}&spoilers=${secrets()?1:0}`;
  return join(['json','md'],format=>`<a class="lb-btn" href="${esc(url(format))}" download>${format==='json'?'JSON':'마크다운'} 저장</a>`);
}
function management() {
  const id=route.exportId||'';
  return `<div class="lb-tools">
    <div><h3>설정 내보내기</h3>${note(secrets()?'비밀과 폐기한 기록을 포함합니다.':'공개 소개와 기본 정보만 저장합니다.')}</div>
    <select aria-label="내보낼 인물" data-export>${choices(blank('전체 설정',charOptions()),id)}</select>
    <div class="lb-row" id="lb-export-links">${exportsFor(id)}</div>
    ${developer?`<a class="lb-btn lb-brass" href="${api}/backup" download>전체 백업 · 비밀 포함</a>`:''}
    </div>${developer?'':note('설정을 작성하거나 변경 이력을 보려면 개발자 모드로 전환하세요.')}`;
}
function hero() {
  const stops=typeRows('region').length, stories=typeRows('main').length;
  const first=typeRows('main').sort((a,b)=>a.chapter-b.chapter)[0];
  return `<div class="lb-hero">
    <div class="lb-kicker">회력 412년 12월 31일 &nbsp; · &nbsp; 이음시</div>
    <h2>막차에 없는 이름</h2>
    <p>마지막 열차가 떠나기 직전, 두 승객이 같은 좌석표를 내민다.</p>
    <div class="lb-row">${first ? button('read','첫 장 펼치기 '+icon('next'),first.id,'lb-gold') : button('page','메인 스토리 '+icon('next'),'main','lb-gold')}
    ${button('page',`세계지도 · ${stops}개 지역`,'map','lb-ghost')}</div>
    <svg class="lb-rail" viewBox="0 0 380 210" fill="none" aria-hidden="true">
      <g stroke="currentColor"><circle cx="232" cy="110" r="94" opacity=".6"/><circle cx="232" cy="110" r="83" stroke-dasharray="1 6" stroke-width="5"/>
      <circle cx="232" cy="110" r="71"/><path d="M0 156H380M232 0v210M0 166H380M120 110h225" opacity=".4"/>
      <path d="M35 220L213 126h38l129 78M93 220l123-91h32l110 91M140 210l90-80 97 80M183 159h97m-121 17h148m-173 19h193"/>
      <path fill="currentColor" d="M232 34l5 37 21 6-21 5-5 34-5-34-21-5 21-6z"/><path d="M110 111h12m-6-6v12 M302 58h16m-8-8v16M95 71h8m-4-4v8"/></g>
    </svg>
  </div><div class="lb-stats">${join([['profile',`등장인물 ${count(cast.length)}명`],['event',`연대표 ${typeRows('event').length}건`],['main',`메인 스토리 ${stories}편`]],([k,t])=>button('section',t,k,'lb-quiet'))}</div>`;
}
function charHeader() {
  const id=route.focus, c=people.get(id);
  const job=c.job||byId.get('p-'+id)?.details?.['직책'];
  return `<div class="lb-character">
    ${portrait(c)}
    <div><span class="lb-kicker">${esc([c.cls,job].filter(Boolean).join(' · '))}</span>
      <h2>${esc(name(id))}</h2><small>${esc(id)}</small></div>
    <div class="lb-row">${exportsFor(id)}${button('studio','도감에서 보기 '+icon('next'),id,'lb-brass')}</div>
    </div><div class="lb-tabs" role="group" aria-label="인물별 기록">
    ${join(tabs,t=>button('tab',types[t],t,t===route.tab?'lb-current':''))}</div>`;
}
function characterMatches(r,id) {
  if(r.type==='profile') return r.id==='p-'+id;
  if(chars(r).includes(id) || r.researchers?.includes(id)) return true;
  if(r.type==='org') {
    const p=byId.get('p-'+id);
    return r.id===(p?.org || people.get(id)?.org);
  }
  return false;
}
const pageTypes = key => ({
  world:['world','villain'],personal:['personal','profile','promotion','voice'],
  manage:Object.keys(types),search:Object.keys(types),map:['region']
})[key] || [key];
function filter(key,title,opts) {
  return `<select data-filter="${key}" aria-label="${title}">${choices(blank(title,opts),route[key])}</select>`;
}
function catalog() {
  const {page,tab,focus,q}=route;
  const allowed=tab?[tab]:pageTypes(page);
  const archive=developer && page==='manage';
  let rows=visible.filter(r=>allowed.includes(r.type) && (archive || r.status!=='폐기') &&
    (!focus || characterMatches(r,focus)));
  if((page==='event'||tab==='event') && secrets()) {
    const meetings=typeRows('relation').filter(r=>Number.isInteger(r.year)&&(!focus||chars(r).includes(focus)));
    rows.push(...meetings);
  }
  const tokens=normalize(q||'').trim().split(' ').filter(Boolean);
  if(tokens.length) rows=rows.filter(r=>tokens.every(word=>searchText(r).includes(word)));
  const selects=[];
  if(allowed.length>1) selects.push(filter('type','모든 유형',allowed.map(t=>[t,types[t]])));
  if(archive) selects.push(filter('status','모든 상태',pairs(states)));
  const dynamicFilter=(key,title,opts)=>{
    const values=new Set(rows.map(r=>r[key]).filter(v=>v!=null && v!==''));
    const options=opts.filter(([id])=>values.has(id));
    if(options.length>1||route[key]) selects.push(filter(key,title,options));
  };
  if(page!=='region') dynamicFilter('region','모든 지역',recordOptions('region'));
  if(page!=='org') dynamicFilter('org','모든 조직',recordOptions('org'));
  if(page!=='main') dynamicFilter('chapter','모든 장',chapters);
  if(allowed.includes('quest')) dynamicFilter('category','퀘스트 분류',pairs([...new Set(rows.map(r=>r.category).filter(Boolean))]));
  if(allowed.includes('relation')) dynamicFilter('kind','모든 관계',pairs(kinds));
  const keys=['type','status','region','org','chapter','category','kind'];
  rows=rows.filter(r=>keys.every(k=>!route[k] || String(r[k])===String(route[k])));
  if(focus) rows.sort((a,b)=>Number(chars(b)[0]===focus)-Number(chars(a)[0]===focus));
  if(page==='main'||page==='event') {
    const key=page==='main'?'chapter':'year';
    rows.sort((a,b)=> (a[key]??Infinity)-(b[key]??Infinity));
  }
  const hasFilters=keys.some(k=>route[k]);
  const headingText=tab ? types[tab] : page==='map'?'지역별 기록':page==='relation'?'관계 기록':page==='manage'?'기록 목록':page==='world'?'세계의 기록':where();
  const top=`<div class="lb-bar"><h3>${headingText} <small>${count(rows.length)}</small></h3>
    ${selects.join('')}${hasFilters?button('reset','필터 해제','','lb-quiet'):''}</div>`;
  const show=route.limit||36;
  const style=page==='event'?'lb-time':page==='main'?'lb-chapters':page==='manage'?'lb-compact':'';
  const jump = `<div class="lb-list ${style}">${join(rows.slice(0,show),card)}</div>`+
    (rows.length>show ? button('more',`더 보기 · ${count(rows.length-show)}건 남음`,'','lb-more'):'');
  const noRows=page==='search'?'일치하는 기록이 없습니다. 다른 검색어를 입력해 주세요.':'현재 조건에서 볼 수 있는 기록이 없습니다.';
  const hint=!secrets() && (page==='main'||page==='clue') ?
    note('비공개 기록은 개발자 모드에서 ‘비밀 표시’를 켜면 읽을 수 있습니다.'):'';
  return top+hint+(rows.length?jump:none(noRows));
}
function card(r) {
  const ids=chars(r);
  const meet=(route.page==='event'||route.tab==='event')&&r.type==='relation';
  const marker=(r.type==='event'||meet) && r.year!=null?`회력 ${r.year}년`:r.chapter!=null?chapter(r.chapter):'';
  const preview=plain(r.body || r.scenes?.[0]?.body || fieldsText(r.details)).slice(0,165);
  const meta=[recType(r),r.kind,r.category,byId.get(r.region)?.title].filter(Boolean);
  const first=ids[0];
  const title=(meet?'첫 만남 · ':'')+plain(r.title);
  const badge=developer?`<span class="lb-status" data-status="${esc(r.status)}">${esc(r.status)}</span>`:'';
  return `<button class="lb-card" type="button" data-lb="read" data-val="${esc(r.id)}">
    ${marker?`<span class="lb-marker">${esc(marker)}</span>`:''}
    <span class="lb-cardline">${esc(plain(meta.join(' · ')))}${r.spoiler?' · 비밀':''}${badge}</span>
    <strong>${esc(title)}</strong><span class="lb-summary">${esc(preview)}</span>
    ${first?`<span class="lb-by">${portrait(people.get(first))}${esc(ids.slice(0,3).map(name).join(' · '))}${ids.length>3?' 외 '+(ids.length-3)+'명':''}
    ${['profile','promotion','personal','voice'].includes(r.type)?`<small>${esc(people.get(first)?.cls)} · ${esc(first.slice(-6))}</small>`:''}</span>`:''}
    </button>`;
}
function saveLayout(positions) {
  // Atlas owns the entire set of coordinates, including automatic layout resets.
  const next={...positions};
  layout=next;
  const task=layoutQueue.then(()=>request('/layout',next));
  layoutQueue=task.catch(err=>notify(`배치 저장 실패 · ${err.message}`));
  return task;
}
function attachAtlas() {
  const container=$('.lb-atlas');
  if(!container) return;
  const key=route.page==='map'?'map':'graph';
  if(typeof window.Atlas?.[key]!=='function') {
    container.innerHTML=none('시각화 화면을 불러오지 못했습니다. 아래 목록에서 기록을 열 수 있습니다.');
    return;
  }
  const token=generation;
  const ctx={records:active(),cast,layout,focus:route.focus||'',saveLayout,
    openChar:id=>{if(token===generation && people.has(id)) go(charRoute(id));},
    openRecord:id=>{if(token===generation) read(id);}
  };
  try {
    dispose=window.Atlas[key](container,ctx);
  } catch(err) {
    container.innerHTML=none(`시각화 오류 · ${err.message}`);
  }
}
function draw() {
  cleanup();
  syncHeader();
  if(!ready) return;
  const {focus,tab,page}=route;
  if(focus && !route.id && ['profile','personal','promotion','voice'].includes(tab)) {
    const own=typeRows(tab).filter(r=>chars(r)[0]===focus);
    if(own.length===1) {
      route.id=own[0].id;
    }
  }
  const id=route.id;
  const r=id && byId.get(id);
  const composing=searchBox===document.activeElement;
  if(id) {
    const header=focus && people.has(focus) ? charHeader():'';
    pane.innerHTML=`<div class="lb-wrap lb-reading">${header}${r ? article(r,!!header) : none('현재 모드에서 열 수 없는 기록입니다.')+button('back','목록으로 돌아가기')}</div>`;
  } else if(focus && !people.has(focus)) {
    pane.innerHTML=none('도감에서 해당 인물을 찾을 수 없습니다.');
  } else {
    const atlas=page==='map'||page==='relation';
    const newType=tab||route.type||pageTypes(page)[0];
    const add=developer ? button('new',icon('plus')+'새 기록',newType,'lb-brass'):'';
    const header=focus?charHeader():page==='world'?hero():heading(where(),page==='search'?`“${route.q}”`:'',add);
    const intro=page==='manage'?management():'';
    pane.innerHTML=`<div class="lb-wrap">${header}${intro}
      ${atlas?'<div class="lb-atlas"></div>':''}
      ${focus||page==='world'?`<div class="lb-extra">${add}</div>`:''}
      <div class="lb-catalog">${catalog()}</div></div>`;
    attachAtlas();
  }
  $('.lb-current')?.scrollIntoView({block:'nearest',inline:'nearest'});
  pane.scrollTop=route.top||0;
  if(!composing) pane.focus({preventScroll:true});
}
function read(id) {
  const r=byId.get(id);
  if(!r || (r.status==='폐기' && !developer)) return notify('현재 모드에서 볼 수 없는 기록입니다.');
  if(route.id===id) return;
  if(r.type==='profile' && r.status!=='폐기' && people.has(chars(r)[0])) go({...charRoute(chars(r)[0]),id});
  else go({page:originPage(r.type),id});
}


const standard = new Set(('id type title body public characters region org status secret spoiler details year chapter x y category scenes '+
  'age birthYear gender kind past future mutual endChapter aView bView updated rev created').split(' '));
const extras = (obj,keys=standard) => Object.fromEntries(Object.entries(obj).filter(([k])=>!keys.has(k)));
const sceneKeys = new Set(['title','body','secret','spoiler']);
const objectText = obj => Object.keys(obj).length?JSON.stringify(obj,null,2):'';
const infoList = rows => rows.length ? `<dl class="lb-info">${join(rows,([k,v])=>`<dt>${rich(k)}</dt><dd>${v}</dd>`)}</dl>`:'';
function showDetails(obj) {
  return infoList(Object.entries(obj||{}).map(([k,v])=>[k,rich(typeof v==='object'?fieldsText(v):v)]));
}
const secretBox = text => text ? `<section class="lb-secret"><h3>비공개 설정</h3><div class="lb-prose">${rich(text)}</div></section>`:'';
function article(r,embedded=false) {
  const ids=chars(r);
  const meta=[];
  const add=(label,v)=>{if(v!=null&&v!=='') meta.push([label,rich(v)]);};
  if(r.region && r.region!==r.id && byId.has(r.region)) meta.push(['지역',linked(r.region)]);
  if(r.org && r.org!==r.id && byId.has(r.org)) meta.push(['소속',linked(r.org)]);
  if(r.type==='profile') {
    const c=people.get(ids[0]);
    add('나이',r.age!=null?`${r.age}세 · 회력 412년 말 기준`:'');
    add('출생',r.birthYear!=null?`회력 ${r.birthYear}년`:'');
    add('성별',r.gender);
    add('계열',c?.cls);
    add('직업',c?.job);
    add('키와 몸무게',[c?.heightCm?`${c.heightCm} cm`:'',c?.weightKg?`${c.weightKg} kg`:''].filter(Boolean).join(' · '));
  }
  if(r.type==='relation') {
    add('관계 변화',`${r.past} → ${r.kind} (${chapter(r.chapter)}) → ${r.future} (${chapter(r.endChapter)})`);
    if(Number.isInteger(r.year)&&secrets())add('첫 만남 당시',ids.map(i=>name(i)+' '+(r.year-412+Number(people.get(i)?.age))+'세').join(' · '));
    add('방향',r.mutual?'서로 같은 관계':`${name(ids[0])} → ${name(ids[1])}`);
    add(`${name(ids[0])}의 시선`,r.aView);
    add(`${name(ids[1])}의 시선`,r.bView);
  }
  if(r.type==='region' && r.x!=null && r.y!=null) add('수도 위치',`가로 ${r.x}% · 세로 ${r.y}%`);
  add('퀘스트 분류',r.category);
  const subtitle=[recType(r),r.year!=null?`회력 ${r.year}년`:'',r.chapter!=null?chapter(r.chapter):'',r.spoiler?'비밀 기록':''].filter(Boolean);
  const scenes=r.scenes||[];
  const actions=developer ? button('edit',icon('edit')+'편집',r.id,'lb-brass')+button('history',icon('event')+'변경 이력',r.id)+
    (embedded && r.type!=='profile' ? button('new',icon('plus')+'새 기록',r.type) : '') : '';
  const related=['region','org'].includes(r.type) ? active().filter(x=>x.id!==r.id&&x[r.type]===r.id) : [];
  const mains=r.type==='main'?typeRows('main').sort((a,b)=>a.chapter-b.chapter):[];
  const i=mains.indexOf(r);
  const toMain=(pos,label)=>mains[pos]?button('read',`${label} <b>${esc(plain(mains[pos].title))}</b>`,mains[pos].id,'lb-page-link'):'';
  return `<div class="lb-row">${button('back',icon('back')+'돌아가기','','lb-quiet')}<span class="lb-push"></span>${actions}</div>
    <article class="lb-article">
      <div class="lb-kicker">${esc(subtitle.join('　/　'))}</div><h2>${rich(r.title)}</h2>
      ${developer?note(`${r.status} · 버전 ${r.rev??0} · ${r.id}`):''}
      ${ids.length>Number(embedded)?`<div class="lb-row lb-people">${join(embedded?ids.slice(1):ids,person)}</div>`:''}
      ${!embedded && r.type==='profile' && ids.length?`<div class="lb-row">${button('studio','도감에서 보기',ids[0],'lb-brass')}${button('char','인물별 기록',ids[0])}${button('focus','관계도',ids[0])}${exportsFor(ids[0])}</div>`:''}
      ${infoList(meta)}
      <div class="lb-prose">${rich(r.body)}</div>
      ${scenes.length>1?`<div class="lb-row lb-jumps">${join(scenes,(s,i)=>button('jump',`${i+1}. ${esc(plain(s.title))}`,i,'lb-quiet'))}</div>`:''}
      ${join(scenes,(s,i)=>`<section class="lb-scene" id="lb-scene-${i}">
        <div class="lb-kicker">장면 ${String(i+1).padStart(2,'0')}${s.spoiler?' · 비밀':''}</div>
        <h3>${rich(s.title)}</h3><div class="lb-prose">${rich(s.body)}</div>
        ${showDetails(extras(s,sceneKeys))}${secretBox(s.secret)}</section>`)}
      ${showDetails(r.details)}${showDetails(extras(r))}
      ${developer && r.public ? infoList([['내보내기용 공개 소개',rich(r.public)]]) : ''}${secretBox(r.secret)}
      ${related.length?`<h3>연결된 기록</h3><div class="lb-row">${join(related.slice(0,10),x=>linked(x.id))}
        ${related.length>10?button('related',`전체 ${related.length}건 보기`,r.id):''}</div>`:''}
      ${i>=0?`<div class="lb-pagers">${toMain(i-1,'이전 장')}${toMain(i+1,'다음 장')}</div>`:''}
    </article>${button('up','맨 위로 ↑','','lb-more')}`;
}

// Edit originals only. IDs, revisions and timestamps are managed separately from form fields.
const attr = v => ` value="${esc(v)}"`;
const line = (key,title,value,type='text',props='') =>
  `<label>${esc(title)}<input data-key="${key}" type="${type}"${attr(value)} ${props}></label>`;
const area = (key,title,value,rows=3) =>
  `<label class="lb-wide">${esc(title)}<textarea data-key="${key}" rows="${rows}">${esc(value)}</textarea></label>`;
function pick(key,title,value,opts,props='') {
  if(value!=null && value!=='' && !opts.some(([id])=>String(id)===String(value))) opts=[...opts,[value,value]];
  return `<label>${esc(title)}<select data-key="${key}" ${props}>${choices(opts,value)}</select></label>`;
}
const check = (key,title,value) =>
  `<label class="lb-check"><input type="checkbox" data-key="${key}" ${value?'checked':''}>${esc(title)}</label>`;
const numberField = (key,title,v,props='') => line(key,title,v,'number','step="1" '+props);
const field = (key,root=pane) => root.querySelector(`[data-key="${key}"]`);
const valueAt = (key,root=pane) => field(key,root)?.value||'';
function controls() {
  return `<div class="lb-row lb-move">${button('earlier','↑','','lb-square','앞으로 이동')}${button('later','↓','','lb-square','뒤로 이동')}${actionIcon('remove','close','항목 삭제')}</div>`;
}
function charField(id) {
  return `<div class="lb-item lb-member" data-member="${esc(id)}">
    ${portrait(people.get(id))}<span>${esc(label(id))}</span>${button('insert','이름 삽입',id,'lb-quiet')}${controls()}</div>`;
}
function orderControls() {
  const locked=!editor.fresh && editor.base.type==='profile';
  for(const root of [$('#lb-members'),$('#lb-details'),$('#lb-scenes')]) {
    const items=Array.from(root.children);
    const fixed=locked && root.id==='lb-members';
    items.forEach((node,i)=>{
      node.querySelector('[data-lb="earlier"]').disabled=i===0 || (fixed && i===1);
      node.querySelector('[data-lb="later"]').disabled=i===items.length-1 || (fixed && i===0);
      node.querySelector('[data-lb="remove"]').disabled=fixed && i===0;
    });
  }
  if(editor.base.type==='relation') {
    const ids=Array.from($('#lb-members').children,n=>n.dataset.member);
    for(const [i,k] of ['aView','bView'].entries()) {
      const who=j=>ids[j] ? name(ids[j])+(j===0?' (A)':' (B)') : (j===0?'A':'B');
      field(k).parentElement.firstChild.textContent=who(i)+' → '+who(1-i)+' · 상대를 보는 시선';
    }
  }
}
function detailField([k,v]) {
  return `<div class="lb-item lb-detail">${line('detail-key','항목명',k)}
    ${area('detail-value','내용',v,2)}${controls()}</div>`;
}
function sceneField(s) {
  return `<div class="lb-item lb-scene-edit"><div class="lb-row">${line('scene-title','장면 제목',s.title)}${controls()}</div>
    ${area('scene-body','장면 내용',s.body,6)}${check('scene-spoiler','장면 전체 비공개',s.spoiler)}
    ${area('scene-secret','장면의 비밀',s.secret,2)}
    <details ${objectText(extras(s,sceneKeys))?'open':''}><summary>장면 추가 필드</summary>
    ${area('scene-json','추가 필드 (JSON 객체)',objectText(extras(s,sceneKeys)))}</details></div>`;
}
function specialFields(r) {
  if(r.type==='relation') {
    return `<div class="lb-wide">${note('인물 순서가 시선의 방향을 정합니다. 첫 번째가 A, 두 번째가 B입니다.')}</div>`+
      pick('past','이전 관계',r.past,pairs(kinds))+pick('kind','현재 관계',r.kind,pairs(kinds))+
      pick('future','이후 관계',r.future,pairs(kinds))+pick('endChapter','이후 관계 시작',r.endChapter,chapters)+
      check('mutual','양방향 관계',r.mutual)+area('aView','A가 B를 보는 시선',r.aView)+area('bView','B가 A를 보는 시선',r.bView);
  }
  if(r.type==='profile') return numberField('age','나이 (회력 412년 말)',r.age,'required min="0"')+
    numberField('birthYear','출생 연도',r.birthYear,'required max="412"')+line('gender','성별',r.gender,'text','required');
  if(r.type==='region') return join(['x','y'],k=>line(k,`수도 ${k==='x'?'가로':'세로'} 위치 (%)`,r[k],'number','min="0" max="100" step="any"'));
  if(r.type==='quest') return line('category','퀘스트 분류',r.category);
  return '';
}
function makeId(t) {
  const bytes=crypto.getRandomValues(new Uint8Array(8));
  return `${t==='relation'?'rel':t}-${Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}`;
}
function create(t,focus) {
  const c=people.get(focus);
  const r={id:makeId(t),type:t,title:'',body:'',characters:c?[focus]:[],status:states[0],rev:0,details:{},secret:''};
  if(t==='relation') Object.assign(r,{past:'기타',kind:'동료',future:'동료',chapter:0,endChapter:10,mutual:true});
  if(t==='profile') Object.assign(r,{id:c?'p-'+focus:'',age:c?.age,birthYear:c?.age!=null?412-c.age:undefined,gender:c?.gender,region:c?.region,org:c?.org});
  return r;
}
function editRecord(r,newRecord=false) {
  if(!developer || !r) return;
  if(!secrets() && (r.secret||r.spoiler||r.scenes?.some(s=>s.secret||s.spoiler))) {
    if(!confirm('비공개 내용이 있는 기록입니다. 비밀 표시를 켜고 편집할까요?')) return;
    reveal=true;
    indexRecords();
  }
  const initialScroll=editor?.top??pane.scrollTop;
  cleanup();
  editor={base:r,fresh:newRecord,dirty:false,change:0,timer:null,pending:null,top:initialScroll};
  syncHeader();
  const extra=objectText(extras(r));
  pane.innerHTML=`<div class="lb-wrap lb-writing">
    <div class="lb-editbar">
      ${button('done',icon('back')+'읽기','','lb-quiet')}
      <strong>${newRecord?'새 기록':recType(r)}</strong>
      <span role="status" id="lb-save-state"></span>
      ${button('discard','취소')}${button('save',icon('save')+(newRecord?'등록':'저장'),'','lb-gold')}
    </div>
    <div id="lb-conflict" hidden></div>
    <form class="lb-form" autocomplete="off">
      <div class="lb-grid">
        ${pick('type','기록 유형',r.type,Object.entries(types),newRecord?'':'disabled')}
        ${pick('status','검토 상태',r.status,pairs(states))}
        ${check('spoiler','기록 전체 비공개',r.spoiler)}
        <label class="lb-wide">제목<input data-key="title" required${attr(r.title)}></label>
        ${pick('region','지역',r.region,blank('지정 안 함',recordOptions('region')))}
        ${pick('org','조직',r.org,blank('지정 안 함',recordOptions('org')))}
        ${numberField('year','회력 연도',r.year)}
        ${pick('chapter',r.type==='relation'?'현재 관계 시작':'해당 장',r.chapter,blank('지정 안 함',chapters),['relation','main'].includes(r.type)?'required':'')}
        ${specialFields(r)}
      </div>
      <section><h3>관련 인물</h3>${note('글을 넣을 위치를 선택한 다음 이름 삽입을 누르면 도감의 이름을 따라 바뀝니다.')}
        <div class="lb-row lb-add-person">
          <input type="search" aria-label="추가할 인물 찾기" placeholder="이름, 계열, 직업, ID" data-person-search>
          <select aria-label="추가할 인물" data-person>${choices(blank('인물 선택',charOptions()))}</select>
          ${button('addPerson',icon('plus')+'연결')}</div>
        <div id="lb-members">${join(chars(r),charField)}</div>
      </section>
      ${area('body','본문',r.body,10)}
      ${area('public','내보내기용 공개 소개 · 비밀 제외 파일에 실릴 내용',r.public,3)}
      <section><h3>세부 설정</h3><div id="lb-details">${join(Object.entries(r.details||{}),detailField)}</div>
        ${button('addDetail',icon('plus')+'항목 추가')}</section>
      <section><h3>장면</h3><div id="lb-scenes">${join(r.scenes||[],sceneField)}</div>
        ${button('addScene',icon('plus')+'장면 추가')}</section>
      ${area('secret','비밀 · 플레이어에게 보이지 않는 내용',r.secret,4)}
      <details ${extra?'open':''}><summary>추가 필드 편집</summary>${area('extra','추가 필드 (JSON 객체)',extra,5)}</details>
      ${note('기록 ID · '+(r.id||'프로필의 첫 인물로 지정'))}
      ${note('검토 상태를 폐기로 바꾸면 열람 목록에서 제외됩니다. 설정 관리에서 다시 활성화할 수 있습니다.')}
    </form></div>`;
  $('.lb-form').onsubmit=e=>e.preventDefault();
  orderControls();
  pane.scrollTop=0;
  statusText(newRecord?'등록 후 자동 저장':`저장됨 · 버전 ${r.rev}`);
  field('title').focus({preventScroll:true});
}


function parseExtra(key,scope,keys) {
  const raw=valueAt(key,scope).trim();
  if(!raw) return {};
  let obj;
  try { obj=JSON.parse(raw); } catch { throw Error('추가 필드의 JSON 문법을 확인하세요.'); }
  if(!obj || typeof obj!=='object'||Array.isArray(obj)) throw Error('추가 필드는 JSON 객체로 입력하세요.');
  const dup=Object.keys(obj).find(k=>keys.has(k)||['__proto__','constructor','prototype'].includes(k));
  if(dup!==undefined) throw Error(`추가 필드로 사용할 수 없는 키입니다. ${dup}`);
  return obj;
}
function draft(ed) {
  const invalid=$('.lb-form :invalid');
  if(invalid) {
    invalid.closest('details')?.setAttribute('open','');
    throw Error(`${invalid.closest('label')?.firstChild?.textContent || '필수 입력란'} 항목을 확인하세요.`);
  }
  const r=Object.fromEntries(Object.entries(ed.base).filter(([k])=>standard.has(k)));
  Object.assign(r,parseExtra('extra',pane,standard));
  for(const node of pane.querySelectorAll('.lb-grid [data-key]')) {
    const k=node.dataset.key;
    if(node.type==='checkbox') r[k]=node.checked;
    else if(node.value==='') delete r[k];
    else if(node.type==='number'||k==='chapter'||k==='endChapter') r[k]=Number(node.value);
    else r[k]=node.value;
  }
  if(!r.title?.trim()) throw Error('제목을 입력하세요.');
  r.body=valueAt('body');
  if(valueAt('public') || 'public' in r) r.public=valueAt('public');
  r.secret=valueAt('secret');
  r.characters=Array.from(pane.querySelectorAll('[data-member]'),node=>node.dataset.member);
  if(r.type==='relation') {
    if(r.characters.length!==2 || new Set(r.characters).size!==2) throw Error('관계에는 서로 다른 두 인물을 연결하세요.');
    if(r.endChapter<r.chapter) throw Error('이후 관계 시작 장이 현재 관계보다 빠릅니다.');
    if(!r.aView?.trim() || !r.bView?.trim()) throw Error('두 인물의 시선을 모두 입력하세요.');
  }
  if(r.type==='profile') {
    if(!r.characters.length) throw Error('프로필의 주인공을 연결하세요.');
    if(r.age!==412-r.birthYear) throw Error('나이와 출생 연도를 확인하세요.');
    const key='p-'+r.characters[0];
    if(!ed.fresh&&r.id!==key) throw Error('프로필의 첫 인물은 바꿀 수 없습니다.');
    if(ed.fresh&&records.some(x=>x.id===key)) throw Error('이미 등록된 인물입니다. 기존 프로필을 편집하세요.');
    r.id=key;
  }
  const entries=Array.from(pane.querySelectorAll('.lb-detail'),node=>[
    valueAt('detail-key',node).trim(),valueAt('detail-value',node)]);
  if(entries.some(([k])=>!k)) throw Error('세부 설정에 항목명을 입력하세요.');
  if(new Set(entries.map(([k])=>k)).size!==entries.length) throw Error('세부 설정 항목명이 중복됩니다.');
  r.details=Object.fromEntries(entries);
  const scenes=Array.from(pane.querySelectorAll('.lb-scene-edit'),node=>{
    const scene={title:valueAt('scene-title',node),body:valueAt('scene-body',node),...parseExtra('scene-json',node,sceneKeys)};
    if(!scene.title.trim()&&!scene.body.trim()) throw Error('빈 장면을 채우거나 삭제하세요.');
    if(field('scene-spoiler',node).checked) scene.spoiler=true;
    if(valueAt('scene-secret',node)) scene.secret=valueAt('scene-secret',node);
    return scene;
  });
  if(scenes.length||r.scenes) r.scenes=scenes;
  return r;
}
function statusText(message,warning=false) {
  const el=$('#lb-save-state');
  if(!el) return;
  el.textContent=message;
  el.classList.toggle('lb-warning',warning);
}
function changed() {
  const ed=editor;
  ed.change++;
  ed.dirty=true;
  clearTimeout(ed.timer);
  if(ed.conflict) return;
  statusText(ed.fresh?'등록 전':'저장 대기 중');
  if(!ed.fresh && !ed.composing) ed.timer=setTimeout(()=>save(ed),950);
}
function accept(r) {
  const index=records.findIndex(x=>x.id===r.id);
  if(index<0) records.push(r);
  else records[index]=r;
  indexRecords();
}
function compareBox(record) {
  return `<pre>${esc(JSON.stringify(record,null,2))}</pre>`;
}
async function conflict(ed,id) {
  ed.conflict=true;
  statusText('버전 충돌 · 자동 저장 정지',true);
  const box=$('#lb-conflict');
  box.hidden=false;
  box.textContent='서버에 더 최근 변경이 있습니다. 최신본을 확인하는 중입니다.';
  pane.scrollTop=0;
  try {
    const data=await request();
    if(ed!==editor) return;
    const latest=data.records.find(r=>r.id===id);
    if(!latest) throw Error('해당 기록을 다시 찾을 수 없습니다.');
    ed.latest=latest;
    const allowed=secrets() || !(latest.secret || latest.spoiler || latest.scenes?.some(s=>s.secret||s.spoiler));
    box.innerHTML=`<h3>같은 기록이 먼저 변경되었습니다</h3>
      ${note(`서버 버전 ${latest.rev} · 입력한 내용은 아래 편집기에 남아 있습니다.`)}
      ${allowed?`<details open><summary>서버 최신본과 비교</summary>${compareBox(latest)}</details>`:note('비공개 내용이 있어 최신본 비교에는 비밀 표시가 필요합니다.')}
      <div class="lb-row">${button('latest','서버 최신본 열기')}${allowed&&!ed.fresh?button('overwrite','내 편집본으로 갱신','','lb-brass'):''}
      ${!allowed?button('revealConflict','비밀 표시 후 비교'):''}</div>`;
  } catch(err) {
    box.innerHTML=note(err.message)+button('compare','최신본 다시 확인',id);
  }
}
// Only one POST may own a revision. Changes made in flight are serialized against its reply.
async function save(ed) {
  if(editor!==ed || ed.conflict || ed.composing) return false;
  clearTimeout(ed.timer);
  if(ed.pending) {
    if(!await ed.pending) return false;
    return ed.dirty ? save(ed) : true;
  }
  if(!ed.dirty && !ed.fresh) return true;
  let data;
  try { data=ed.restore && ed.change===0 ? ed.restore : draft(ed); }
  catch(err) { statusText(err.message,true); return false; }
  const version=ed.change;
  statusText('저장 중…');
  ed.pending=(async()=>{
    try {
      const {record}=await request('',data);
      if(!record || record.id!==data.id || !Number.isInteger(record.rev)) throw Error('저장 응답을 확인할 수 없습니다.');
      accept(record);
      if(ed!==editor) return true;
      ed.base=record;
      if(ed.fresh) {
        ed.fresh=false;
        field('type').disabled=true;
        $('.lb-editbar strong').textContent=recType(record);
        $('[data-lb="save"]').innerHTML=icon('save')+'저장';
        stack.push({...route,top:ed.top});
        route={page:originPage(record.type),id:record.id};
        ed.top=0;
      }
      ed.dirty=version!==ed.change;
      statusText(ed.dirty?'저장 대기 중':`저장됨 · 버전 ${record.rev}`);
      if(ed.dirty && !ed.composing) {
        clearTimeout(ed.timer);
        ed.timer=setTimeout(()=>save(ed),950);
      }
      return true;
    } catch(err) {
      if(editor===ed) {
        if(err.status===409) await conflict(ed,data.id);
        else statusText(`저장 실패 · ${err.message}`,true);
      }
      return false;
    } finally {
      ed.pending=null;
    }
  })();
  return ed.pending;
}
async function finishEdit(discard=false) {
  const ed=editor;
  if(!ed) return true;
  clearTimeout(ed.timer);
  if(ed.pending) await ed.pending;
  if(editor!==ed) return false;
  if(ed.dirty) {
    if(discard) {
      if(!confirm('저장되지 않은 변경만 취소할까요? 자동 저장된 내용은 변경 이력에서 복원할 수 있습니다.')) {
        if(!ed.fresh && !ed.conflict) ed.timer=setTimeout(()=>save(ed),950);
        return false;
      }
      if(ed.latest) accept(ed.latest);
    } else {
      if(ed.fresh && !confirm('새 기록을 등록하고 이동할까요? 등록하지 않으려면 취소 버튼을 사용하세요.')) return false;
      if(!await save(ed) || ed.dirty) return false;
    }
  }
  clearTimeout(ed.timer);
  route.top=ed.top;
  editor=null;
  return true;
}
function changeType(t) {
  const ed=editor;
  if(!ed?.fresh || ed.pending || !Object.hasOwn(types,t)) {
    field('type').value=ed.base.type;
    return;
  }
  if(ed.dirty && !confirm('유형을 바꾸면 입력 중인 새 기록이 초기화됩니다. 계속할까요?')) {
    field('type').value=ed.base.type;
    return;
  }
  editRecord(create(t,route.focus),true);
}
function modify(action,id,node) {
  const ed=editor;
  if(!ed) return;
  const item=node.closest('.lb-item');
  const members=$('#lb-members');
  if(action==='addPerson') {
    id=$('[data-person]').value;
    if(!people.has(id)) return notify('연결할 인물을 선택하세요.');
    if(members.querySelector(`[data-member="${id}"]`)) return notify('이미 연결된 인물입니다.');
    if(ed.base.type==='relation'&&members.childElementCount>=2) return notify('관계에는 두 인물만 연결할 수 있습니다.');
    members.insertAdjacentHTML('beforeend',charField(id));
    if(ed.base.type==='profile' && members.childElementCount===1 && ed.fresh) {
      const c=people.get(id);
      for(const key of ['age','gender','region','org']) if(c[key]!=null) field(key).value=c[key];
      if(c.age!=null) field('birthYear').value=412-c.age;
    }
  } else if(action==='insert') {
    const target=ed.target?.isConnected ? ed.target : field('body');
    target.focus();
    target.setRangeText(`{{${id}}}`,target.selectionStart,target.selectionEnd,'end');
  } else if(action==='addDetail'||action==='addScene') {
    const detail=action==='addDetail', root=detail?$('#lb-details'):$('#lb-scenes');
    root.insertAdjacentHTML('beforeend',detail?detailField(['','']):sceneField({}));
    root.lastElementChild.querySelector('input').focus();
  } else if(action==='remove') {
    if(!item || (!item.dataset.member && !confirm('이 항목을 삭제할까요?'))) return;
    item.remove();
  } else if(action==='earlier' && item?.previousElementSibling) item.previousElementSibling.before(item);
  else if(action==='later' && item?.nextElementSibling) item.nextElementSibling.after(item);
  else return;
  orderControls();
  changed();
}
let versions=[];
async function historyView() {
  const id=route.id;
  const token=generation;
  const r=byId.get(id);
  if(!developer||!r) return;
  if(!secrets() && !confirm('변경 이력에는 예전 비밀도 포함됩니다. 비밀 표시를 켤까요?')) return;
  reveal=true;
  indexRecords();
  syncHeader();
  pane.innerHTML=none('변경 이력을 불러오는 중입니다…');
  try {
    const data=await request('/history?id='+encodeURIComponent(id));
    if(token!==generation || !secrets()) return;
    versions=data.history.slice().sort((a,b)=>b.rev-a.rev);
    route.history=true;
    pane.innerHTML=`<div class="lb-wrap lb-reading">
      ${button('article',icon('back')+'읽기로 돌아가기','','lb-quiet')}
      ${heading('변경 이력',plain(r.title)+` · 현재 버전 ${r.rev}`)}
      ${versions.length?join(versions,(v,i)=>`<details class="lb-version"${i===0?' open':''}><summary>버전 ${esc(v.rev)} · ${esc(v.updated)} · ${esc(v.status)}</summary>
        ${note(plain(v.title))}${compareBox(v)}${v.rev!==r.rev?button('restore','이 버전으로 복원',i,'lb-brass'):''}</details>`):none('아직 이전 버전이 없습니다.')}</div>`;
    pane.scrollTop=0;
  } catch(err) {
    if(token===generation) { draw(); notify(err.message); }
  }
}
async function restore(index) {
  const old=versions[index], current=byId.get(route.id);
  if(!secrets()||!current||old?.id!==current.id||!route.history) return;
  if(!confirm(`버전 ${old.rev}의 내용을 새 버전으로 저장할까요?`)) return;
  const next={...old,id:current.id,rev:current.rev,updated:current.updated};
  editRecord(next);
  // Preserve absent optional fields and custom scene metadata exactly, even on old revisions.
  editor.restore=next;
  editor.dirty=true;
  if(await save(editor) && await finishEdit()) {
    route.history=false;
    draw();
    notify('선택한 내용을 새 버전으로 복원했습니다.');
  }
}


function search() {
  if(!ready||editor) return;
  clearTimeout(findTimer);
  const q=searchBox.value;
  if(!q.trim()) {
    if(route.page==='search'&&!route.id) {
      if(stack.length) back();
      else go({page:'world'},true);
    }
    return;
  }
  go({page:'search',q},route.page==='search'&&!route.id);
}
function refreshCatalog() {
  const list=$('.lb-catalog');
  if(list) list.innerHTML=catalog();
}
async function dispatch(action,id,node) {
  if(action==='menu') {
    const show=book.classList.toggle('lb-menu-open');
    $('.lb-menu').setAttribute('aria-expanded',String(show));
    if(show) $('.lb-return').focus();
    else $('.lb-menu').focus();
    return;
  }
  if(action==='retry') return open(route);
  if(!ready && action!=='exit' && action!=='back') return;
  if(editor) {
    const ed=editor;
    switch(action) {
      case 'save': return save(ed);
      case 'compare': return conflict(ed,id);
      case 'latest':
        if(!ed.latest||!confirm('현재 입력을 버리고 서버 최신본을 열까요?')) return;
        accept(ed.latest);
        editor=null;
        route={page:originPage(ed.latest.type),id:ed.latest.id};
        draw();
        return;
      case 'revealConflict':
        reveal=true;
        indexRecords();
        syncHeader();
        return conflict(ed,ed.latest.id);
      case 'overwrite':
        if(!ed.latest || ed.fresh || !confirm('서버의 최신 내용 전체를 내 편집본으로 덮어쓸까요?')) return;
        ed.base={...ed.base,rev:ed.latest.rev};
        if(ed.restore) ed.restore={...ed.restore,rev:ed.latest.rev};
        ed.conflict=false;
        ed.dirty=true;
        $('#lb-conflict').hidden=true;
        return save(ed);
      case 'done':case 'discard':case 'back':case 'exit':case 'page':
        if(!await finishEdit(action==='discard')) return;
        if(action!=='exit'&&action!=='page') { route.history=false;draw();return; }
        break;
      default:return modify(action,id,node);
    }
  }
  switch(action) {
    case 'exit': return exit();
    case 'back':
      if(route.history) { route.history=false;draw();return; }
      return back();
    case 'page':return go({page:id});
    case 'section':return go(id==='profile'?{page:'personal',type:id}:{page:id});
    case 'tab':if(route.tab!==id || route.history) go(charRoute(route.focus,id));return;
    case 'char':
      if(route.focus===id && route.tab==='profile') {pane.scrollTop=0;return;}
      return go(charRoute(id));
    case 'focus':return go(charRoute(id,'relation'));
    case 'studio':
      if(typeof window.showStudioCharacter!=='function') return notify('인물 도감 연결을 확인하세요.');
      if(!people.has(id)) return;
      exit();
      return window.showStudioCharacter(id);
    case 'read':return read(id);
    case 'article':route.history=false;return draw();
    case 'related': {
      const r=byId.get(id);
      if(r && ['region','org'].includes(r.type)) go({page:'manage',[r.type]:id});
      return;
    }
    case 'reset':
      for(const k of ['type','status','region','org','chapter','category','kind','limit']) delete route[k];
      return refreshCatalog();
    case 'more': {
      const from=route.limit||36;
      route.limit=from+36;
      refreshCatalog();
      pane.querySelectorAll('.lb-card')[from]?.focus({preventScroll:true});
      return;
    }
    case 'jump':return document.getElementById('lb-scene-'+id)?.scrollIntoView({block:'start'});
    case 'up':pane.scrollTop=0;return;
    case 'new':
      if(!route.id && route.type) id=route.type;
      if(!developer || !Object.hasOwn(types,id)) return;
      if(id==='profile' && route.focus && byId.has('p-'+route.focus)) return read('p-'+route.focus);
      return editRecord(create(id,route.focus),true);
    case 'edit':return editRecord(records.find(r=>r.id===id));
    case 'history':return historyView();
    case 'restore':return restore(Number(id));
  }
}
async function handle(action,id='',node=null) {
  if(busy) return;
  busy=true;
  try { await dispatch(action,id,node); }
  catch(err) { notify(err.message); }
  finally { busy=false; }
}
book.addEventListener('click',e=>{
  const b=e.target.closest('[data-lb]');
  if(!b) return;
  e.preventDefault();
  handle(b.dataset.lb,b.dataset.val,b);
});
book.addEventListener('change',async e=>{
  const n=e.target;
  if(n.matches('.lb-mode,.lb-secret-toggle input')) {
    if(busy) return syncHeader();
    const nextMode=$('.lb-mode').value==='dev';
    const nextReveal=nextMode&&$('.lb-secret-toggle input').checked;
    busy=true;
    try {
      if(!await finishEdit()) return syncHeader();
      developer=nextMode;
      reveal=nextReveal;
      localStorage.setItem('loreMode',developer?'dev':'player');
      localStorage.setItem('loreSecret',reveal?'show':'hide');
      versions=[];
      route.history=false;
      if(!developer) delete route.status;
      indexRecords();
      // Queries and filters can themselves contain words from a hidden record.
      if(!secrets()) {
        stack=[];
        route=route.focus ? charRoute(route.focus,route.tab) : route.id && byId.has(route.id) ?
          {page:route.page,id:route.id} : {page:route.page==='search'?'world':route.page};
        $('.lb-toast').hidden=true;
      }
      draw();
    } finally { busy=false; }
  } else if(n.matches('[data-export]')) {
    route.exportId=n.value;
    $('#lb-export-links').innerHTML=exportsFor(n.value);
  } else if(n.matches('[data-filter]')) {
    route[n.dataset.filter]=n.value;
    route.limit=36;
    refreshCatalog();
    $(`[data-filter="${n.dataset.filter}"]`)?.focus({preventScroll:true});
  } else if(n.dataset.key==='type') changeType(n.value);
});
book.addEventListener('focusin',e=>{
  if(editor && e.target.matches('textarea[data-key]:not([data-key="extra"],[data-key="scene-json"]),input[data-key="title"],input[data-key="scene-title"]')) editor.target=e.target;
});
book.addEventListener('input',e=>{
  const n=e.target;
  if(n===searchBox) {
    clearTimeout(findTimer);
    if(!e.isComposing) findTimer=setTimeout(search,180);
    return;
  }
  if(!editor) return;
  if(n.matches('[data-person-search]')) {
    const q=normalize(n.value);
    const list=charOptions().filter(([,v])=>normalize(v).includes(q));
    $('[data-person]').innerHTML=choices(q?list:blank('인물 선택',list));
    return;
  }
  const k=n.dataset.key;
  if(!k||k==='type') return;
  if((k==='age'||k==='birthYear')&&n.value!=='') field(k==='age'?'birthYear':'age').value=412-Number(n.value);
  changed();
});
book.addEventListener('compositionstart',()=>{
  clearTimeout(findTimer);
  if(editor) { clearTimeout(editor.timer);editor.composing=true; }
});
book.addEventListener('compositionend',e=>{
  if(editor) {editor.composing=false;if(editor.dirty) changed();}
  else if(e.target===searchBox) { clearTimeout(findTimer);findTimer=setTimeout(search,180); }
});
book.addEventListener('cancel',e=>{
  e.preventDefault();
  handle(book.classList.contains('lb-menu-open')?'menu':'back');
});
book.addEventListener('keydown',e=>{
  if(e.isComposing||e.defaultPrevented) return;
  if(e.target===searchBox && e.key==='Enter') { e.preventDefault();search(); }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&editor) { e.preventDefault();handle('save'); }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!editor) { e.preventDefault();searchBox.select(); }
});
for(const evt of ['dragenter','dragover','dragleave','drop']) book.addEventListener(evt,e=>{
  if(e.dataTransfer?.types?.includes('Files')) {e.stopPropagation();e.preventDefault();}
});
window.addEventListener('beforeunload',e=>{
  if(editor?.dirty||editor?.pending) {e.preventDefault();e.returnValue='';}
});

})();

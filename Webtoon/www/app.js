(()=>{
'use strict';
const $=s=>document.querySelector(s),main=$('#main'),top=$('#top'),tabs=$('#tabs'),shade=$('#shade');
const icons={
home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
episodes:'M3 4h6v6H3zM3 14h6v6H3zM13 5h8m-8 4h6m-6 6h8m-8 4h6',
characters:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0M19 5c3 1 3 5 0 6M5 5c-3 1-3 5 0 6',
shelf:'M5 4q0-1 1-1h12q1 0 1 1v17l-7-5-7 5Z',
settings:'M4 4h11v5M4 4v16h15v-7M9 15l1-4L19 2l3 3-9 9ZM7 7h4',
down:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 6 5 5',
heart:'M12 21C-6 10 5-2 12 6c7-8 18 4 0 15Z',
check:'m4 12 5 5L20 6',next:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',
play:'M6 4v16l13-8Z',close:'M6 6l12 12M18 6 6 18',redo:'M4 10a8 8 0 1 1 0 5M4 4v6h6'
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico=k=>'<svg class="bi" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
const logo='<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="#efbb68" d="M3 8l22-5a2 2 0 0 1 2 2l1 4a4 4 0 0 0 2 8l1 4q.5 2-2 3L7 29q-2 .3-2.5-2L3 23a4 4 0 0 0-1.7-8L.8 11Q.4 9 3 8Z"/><path d="M18 8a7 7 0 1 0 5 10 7.5 7.5 0 0 1-5-10Z" fill="#211c18"/><path d="m20 10 1 2 2 1-2 1-1 2-1-2-2-1 2-1Z" fill="#211c18"/></svg>';
const label={home:'홈',episodes:'전체 회차',characters:'캐릭터',shelf:'보관함',settings:'내 평가',profile:'인물 소개'};
const KEY='lasttrain-v1';
const initial={progress:{},favorites:[],bookmarks:[],reviews:[],settings:{brightness:1,speed:36}};
let state,tm,page='home',current='',group='featured',query='',order='new',shelf='history',book={},casts=new Map(),eps=new Map(),historyStack=[],origin='',y=0;
try{state=Object.assign(initial,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{state=initial}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));return true}catch(e){toast('저장 공간을 확인해 주세요.');return false}}
function toast(msg){const el=$('#tip');el.textContent=msg;el.hidden=false;clearTimeout(tm);tm=setTimeout(()=>el.hidden=true,2700)}
function modal(html){const d=$('#dialog');d.innerHTML=html;shade.hidden=false;d.scrollTop=0;return d}
function closeModal(){shade.hidden=true;$('#dialog').replaceChildren()}
const person=i=>casts.get(i),episode=i=>eps.get(i),isFavorite=i=>state.favorites.includes(i);
function toggleFavorite(i){state.favorites=isFavorite(i)?state.favorites.filter(x=>x!==i):[i,...state.favorites];save();return isFavorite(i)}
const hasReader=()=>window.Reader?.active?.();
function go(to,id=''){
 closeModal();
 if(hasReader())window.Reader.close();
 if(to==='profile'){historyStack.push({page,current,scroll:y||scrollY})}
 else historyStack=[];
 if(to!==page){query='';if(to==='characters')group='featured'}
 page=to;current=id;render();scrollTo(0,0);y=0
}
function openEpisode(id,index){
 if(!episode(id))return toast('이 회차를 찾을 수 없어요.');
 closeModal();
 if(!hasReader()){y=scrollY;origin=page}
 if(!window.Reader)return toast('감상 화면을 준비하고 있습니다.');
 window.Reader.open(id,index)
}
function openReview(args){if(window.Review)window.Review.open(args)}
const Book=window.Book={state,save,toast,go,openEpisode,openReview,isFavorite,toggleFavorite,render,esc,modal,closeModal,person,episode,start,episodes:[],characters:[]};
const btn=(act,txt,id='',cls='',more='')=>'<button type="button" class="'+cls+'" data-book="'+act+'" data-key="'+esc(id)+'" '+more+'>'+txt+'</button>';
const ic=(act,k,t,id='',more='')=>btn(act,ico(k),id,'bicon','aria-label="'+esc(t)+'" '+more);
const name=i=>esc(person(i)?.name||'');
const fam=i=>Book.episodes.filter(e=>e.hero===i);
const progress=e=>state.progress[e.id]||{};
const last=()=>Book.episodes.filter(e=>progress(e).at).sort((a,b)=>progress(b).at-progress(a).at);
const byDate=()=>Book.episodes.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.no-a.no);
function clampFace(img){
 if(!img.matches('.bface img')||!img.naturalHeight)return;
 const t=img.style.transform.match(/translate\(([-.\d]+)%,\s*([-.\d]+)%\)/);
 if(!t)return;
 const x=-Number(t[1]),y=-Number(t[2]);
 const marginX=5000/parseFloat(img.style.width), marginY=marginX*img.naturalWidth/img.naturalHeight;
 img.style.transform='translate(-'+Math.max(marginX,Math.min(100-marginX,x))+'%,-'+Math.max(marginY,Math.min(100-marginY,y))+'%)';
}
document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement)clampFace(e.target)},true);
function face(c,mark=false){
 const [x,y,w]=c.face||[.5,.13,.39];
 return '<span class="bface"><img alt="" src="'+esc(c.avatar)+'" loading="lazy" style="width:'+100/w+'%;left:50%;top:50%;transform:translate('+(-x*100)+'%,'+(-y*100)+'%)">'+(mark?'<span class="doneMark">'+ico('check')+'완료</span>':'')+'</span>';
}
function square(c){
 const done=!!fam(c.id).length;
 return btn('character',face(c,done)+'<strong>'+esc(c.name)+'</strong>',c.id,'heroCard'+(done?' done':''),'aria-label="'+esc(c.name+' · '+c.job+(done?' · 웹툰 완료':' · 제작 대기'))+'"')
}
function heading(txt,n=0,to='',extra=''){return '<div class="heading"><h2>'+txt+(n?'<small>'+n+'</small>':'')+'</h2>'+(to?btn('go','전체 보기'+ico('next'),to,'bmore'):extra)+'</div>'}
const notice=(title,body)=>'<div class="bnotice"><h3>'+title+'</h3>'+body+'</div>';
const section=(content,first=false)=>'<section class="bsection'+(first?' first':'')+'">'+content+'</section>';
const calc=e=>{let nums=Object.values(state.reviews.find(r=>r.episodeId===e.id&&r.kind==='episode'&&r.index<0)?.scores||{}).filter(x=>typeof x==='number'&&x>0);return nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:0};
function row(e,at){
 const p=progress(e),saved=isFavorite(e.id),score=calc(e),thumb=esc(e.thumb),pct=Math.max(0,Math.min(100,Math.round(Number(p.percent)||0)));
 const t=p.done?'읽음':p.at?pct+'% 감상':'미감상';
 const pic='<span class="bthumb"><img loading="lazy" src="'+thumb+'" alt="">'+(!p.at?'<span class="blabel">NEW</span>':'')+'<span class="progress" style="width:'+pct+'%"></span></span>';
 const cast=(e.cast||[]).filter(i=>i!==e.hero).slice(0,2).map(name).filter(Boolean);
 const desc='<span class="binfo"><small class="storywho">'+name(e.hero)+(cast.length?' · '+cast.join(' · '):'')+'　'+(at==null?t:'북마크 '+(Number(at)+1)+'컷')+'</small><b>'+Number(e.no)+'화　'+esc(e.title)+'</b><span class="intro">'+esc(e.summary)+'</span><small>'+esc(e.date).replaceAll('-','.')+' · '+e.panels.length+'컷'+(score?' · ★ '+score.toFixed(1):'')+'</small></span>';
 return '<article class="brow">'+btn('read',pic+desc,e.id,'browhit',at!=null?'data-at="'+Number(at)+'"':'')+ic('fav','heart','즐겨찾기',e.id,'aria-pressed="'+saved+'"')+'</article>'
}
const listing=arr=>'<div class="bepisodes">'+arr.map(e=>row(e)).join('')+'</div>';
function home(){
 const newest=byDate(),first=Book.episodes[0],recent=last(),cur=recent.find(e=>!progress(e).done),saved=Book.episodes.filter(e=>isFavorite(e.id));
 const action=cur?btn('read',ico('play')+' '+Number(cur.no)+'화 이어보기',cur.id,'mainbtn')+btn('first','처음부터',first.id,'quietbtn'):first?btn('first',ico('play')+' 1화부터 보기',first.id,'mainbtn')+btn('go','회차 목록','episodes','quietbtn'):btn('go','인물 보러 가기','characters','mainbtn');
 const people=Book.characters.filter(c=>c.featured).sort((a,b)=>Number(!!fam(b.id).length)-Number(!!fam(a.id).length));
 const hero='<section class="hero"><img class="hero-art" alt="달빛 아래 이음시의 마지막 열차와 시온, 키르, 가온" src="'+esc(book.cover)+'"><div class="posterinfo"><div class="topic">판타지 · 인물 단편　'+Book.episodes.length+'화</div><h1>'+esc(book.title)+'</h1><p>'+esc(book.description)+'</p><div class="bactions">'+action+'</div></div></section>';
 return hero+section(heading('인물별 이야기',people.length,'characters')+'<div class="brail">'+people.map(square).join('')+'</div>')+(recent.length?section(heading('최근 감상',0,'shelf')+listing(recent.slice(0,2))):'')+section(heading('새로 들어온 회차',0,'episodes')+(newest.length?listing(newest.slice(0,4)):notice('첫 이야기를 준비하고 있어요','등록된 이야기부터 이곳에 열립니다.')))+(saved.length?section(heading('즐겨찾기',saved.length,'shelf')+listing(saved.slice(0,4))):'');
}
const field='검색';
const search=txt=>'<label class="ginput">'+ico('search')+'<input type="search" autocomplete="off" aria-label="'+field+'" id="query" value="'+esc(query)+'" placeholder="'+txt+'"></label>';
const filters=(key,opts,val)=>'<div class="bfilters">'+opts.map(([k,t])=>btn(key,t,k,k===val?'chosen':'','aria-pressed="'+(k===val)+'"')).join('')+'</div>';
const match=txt=>txt.toLowerCase().includes(query.trim().toLowerCase());
function peopleList(){
 const data=Book.characters.filter(c=>group==='all'||group==='done'&&fam(c.id).length||group==='featured'&&c.featured).filter(c=>match([c.name,c.job,c.cls,c.region].join(' ')));
 const done=data.filter(c=>fam(c.id).length).length;
 return '<p class="bguide"><b>'+done+'명 완료</b>　'+data.length+'명 중 · 완료된 얼굴을 누르면 바로 감상해요.</p>'+(data.length?'<div class="bgrid">'+data.map(square).join('')+'</div>':notice('일치하는 인물이 없어요','검색어나 분류를 바꿔 보세요.'))
}
function episodeList(){
 const arr=(order==='old'?Book.episodes.slice():byDate()).filter(e=>(order!=='unread'||!progress(e).at)&&match([e.title,e.summary,e.region,...(e.cast||[]).map(i=>person(i)?.name||'')].join(' ')));
 if(order==='person')arr.sort((a,b)=>name(a.hero).localeCompare(name(b.hero),'ko'));
 if(order==='rating')arr.sort((a,b)=>calc(b)-calc(a));
 return arr.length?listing(arr):notice('해당 회차가 없어요','다른 순서나 검색어를 선택해 보세요.')
}
function inProgress(c){
 const stage=c.plan?'개인편 기획 · '+Number(c.plan.no)+'화':'제작 대기 중';
 const intro=c.plan?'<b>〈'+esc(c.plan.title)+'〉</b><p>'+esc(c.plan.location)+'</p>':esc(c.name)+'의 개인편이 등록되면 이 자리에 표시됩니다.';
 return notice(stage,intro)
}
function prose(c){
 if(!c.original?.length)return '';
 return section('<details class="btext"><summary>원작 개인 이야기 읽기 <span>결말 포함</span></summary>'+c.original.map((a,n)=>'<h3>'+(n+1)+'　'+esc(a.title)+'</h3><p>'+esc(a.body)+'</p>').join('')+'</details>')
}
function profile(){
 const c=person(current);if(!c)return '';
 const featured=fam(c.id),others=Book.episodes.filter(e=>e.hero!==c.id&&e.cast?.includes(c.id));
 return section('<div class="bprofile">'+face(c,!!featured.length)+'<h1>'+esc(c.name)+'</h1><span class="beyebrow">'+esc([c.cls,c.job,c.region].filter(Boolean).join(' · '))+'</span><p>'+esc(c.description)+'</p>'+btn('ratePerson',ico('settings')+' 인물 평가',c.id,'quietbtn')+'</div>',true)+section(heading('주인공으로 등장',featured.length)+(featured.length?listing(featured):inProgress(c)))+(others.length?section(heading('함께 등장한 이야기',others.length)+listing(others)):'')+prose(c)
}
function collection(){
 let list='';
 if(shelf==='marks')list=state.bookmarks.slice().sort((a,b)=>b.at-a.at).filter(m=>episode(m.episodeId)).map(m=>row(episode(m.episodeId),m.index)).join('');
 else{const arr=shelf==='history'?last():state.favorites.map(episode).filter(Boolean);if(arr.length)list=listing(arr)}
 return section(filters('shelf',[['history','최근 본 회차'],['favorites','즐겨찾기'],['marks','컷 북마크']],shelf)+(list||notice('아직 저장된 항목이 없어요',shelf==='marks'?'감상 중인 컷을 길게 눌러 보세요.':'회차를 읽거나 하트를 눌러 보관하세요.')),true)
}
function render(){
 const head=page==='home'?'<div class="brand">'+logo+'막차서재</div>':(page==='profile'?ic('back','back','뒤로'):'')+'<h2>'+(page==='settings'?'내 평가 및 설정':label[page])+'</h2>';
 top.innerHTML=head+'<div class="btools">'+ic('find','search','인물·회차 검색')+ic('import','down','회차 ZIP 가져오기')+'</div>';
 tabs.innerHTML='<div class="navin">'+Object.keys(label).filter(k=>k!=='profile').map(k=>btn('go',ico(k)+'<span>'+label[k]+'</span>',k,'',((page==='profile'?'characters':page)===k?'aria-current="page"':''))).join('')+'</div>';
 const sels=[['new','최신 회차순'],['old','첫 회차순'],['unread','미감상'],['person','인물별'],['rating','높은 평가순']];
 if(page==='home')main.innerHTML=home();
 else if(page==='profile')main.innerHTML=profile();
 else if(page==='characters')main.innerHTML=section(search('이름, 직업, 계열, 지역')+filters('group',[['featured','먼저 만날 50명'],['done','제작 완료'],['all','전체 '+Book.characters.length+'명']],group)+'<div id="matches">'+peopleList()+'</div>',true);
 else if(page==='episodes')main.innerHTML=section(search('제목, 등장인물, 장소')+'<div class="bline"><strong>전체 '+Book.episodes.length+'화</strong><select aria-label="회차 정렬" id="order">'+sels.map(([k,t])=>'<option value="'+k+'" '+(order===k?'selected':'')+'>'+t+'</option>').join('')+'</select></div><div id="matches">'+episodeList()+'</div>',true);
 else if(page==='shelf')main.innerHTML=collection();
 else if(page==='settings'){
  main.innerHTML=section('<div id="ratings"></div>',true)+section(heading('서재 관리')+'<p class="bguide">인터넷 연결 없이 이 기기에서 읽을 수 있어요. 감상 기록과 평가는 앱에 저장됩니다. 앱 삭제 전에 평가를 내보내세요.</p><div class="bactions">'+btn('import',ico('down')+' 회차 ZIP 가져오기','','quietbtn')+'</div><p class="bguide" style="margin-top:15px">막차서재 · 개인 소장본　'+Book.characters.length+'명 · '+Book.episodes.length+'화</p>');
  window.Review?.render($('#ratings'));
 }
}
function back(){
 if(!shade.hidden){closeModal();return true}
 if(hasReader()){window.Reader.back();return true}
 if(historyStack.length){const prev=historyStack.pop();page=prev.page;current=prev.current;render();scrollTo(0,prev.scroll);return true}
 if(page!=='home'){go('home');return true}
 return false
}
$('#library').addEventListener('click',e=>{
 const b=e.target.closest('[data-book]');if(!b)return;
 const {book:act,key:id,at}=b.dataset;
 if(act==='go'){if(id==='shelf'&&page==='home'&&b.closest('section')?.textContent.startsWith('즐겨찾기'))shelf='favorites';else if(id==='shelf'&&page==='home')shelf='history';go(id)}
 else if(act==='read')openEpisode(id,at===undefined?undefined:Number(at));
 else if(act==='first')openEpisode(id,0);
 else if(act==='character'){
  const arr=fam(id);if(arr.length===1)openEpisode(arr[0].id);else go('profile',id);
 }
 else if(act==='fav'){const f=toggleFavorite(id);b.setAttribute('aria-pressed',f);toast(f?'즐겨찾기에 추가했어요.':'즐겨찾기에서 뺐어요.');if(page!=='episodes')render()}
 else if(act==='group'){group=id;render()}
 else if(act==='shelf'){shelf=id;render()}
 else if(act==='ratePerson')openReview({kind:'character',index:-1,characterId:id,episodeId:fam(id)[0]?.id||''});
 else if(act==='find'){if(page!=='episodes'){go('characters');group='all';render()}$('#query')?.focus()}
 else if(act==='back')back();
 else if(act==='import'){if(window.Android?.pickZip)Android.pickZip();else toast('Android 앱에서 회차 ZIP을 선택할 수 있어요.')}
});
$('#library').addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;$('#matches').innerHTML=page==='characters'?peopleList():episodeList()}});
$('#library').addEventListener('change',e=>{if(e.target.id==='order'){order=e.target.value;$('#matches').innerHTML=episodeList()}});
shade.addEventListener('click',e=>{if(e.target===shade)closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!hasReader())back()});
window.onNativeMessage=msg=>toast(String(msg));
window.onBookBack=back;
window.onPackageChange=()=>{if(hasReader())window.Reader.close();reload();go('episodes');toast('새 회차를 반영했어요.')};
function reload(){
 const base=Array.isArray(book.episodes)?book.episodes:[];
 eps=new Map(base.map(e=>[e.id,e]));
 try{
  const added=JSON.parse(window.Android?.packages?.()||'[]');
  for(const e of added){
   if(!/^[a-zA-Z0-9_-]{1,80}$/.test(e.id)||!Array.isArray(e.panels)||!e.panels.length||typeof e.title!=='string'||!Number.isSafeInteger(e.no))continue;
   if(!e.cast?.includes?.(e.hero))e.cast=[e.hero,...(Array.isArray(e.cast)?e.cast:[])];
   if(!Array.isArray(e.cast))e.cast=[e.hero];
   eps.set(e.id,e)
  }
 }catch{toast('가져온 회차 목록을 읽지 못했습니다. 기본 회차로 열었어요.')}
 Book.episodes=[...eps.values()].sort((a,b)=>a.no-b.no);
}
async function start(){
 try{
  const r=await fetch('catalog.json',{cache:'no-store'});
  if(!r.ok)throw Error('catalog '+r.status);
  book=await r.json();
  casts=new Map(book.characters.map(c=>[c.id,c]));Book.characters=book.characters;
  reload();render()
 }catch(e){main.innerHTML=section(notice('서재를 열지 못했어요',esc(e.message))+btn('go','다시 열기','home','quietbtn'));main.querySelector('button').onclick=()=>location.reload()}
}
})();

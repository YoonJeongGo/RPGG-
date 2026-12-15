const statusNames=['미작업','작업 중','완료','수정 필요','해당 없음'];
const el=id=>document.getElementById(id);
const options=(list,selected)=>list.map(x=>`<option ${x===selected?'selected':''}>${esc(x)}</option>`).join('');
const btn=(action,label,data='')=>`<button type="button" class="btn sm" data-action="${action}" ${data}>${label}</button>`;
const ratio=chars=>{
  const max=chars.reduce((s,c)=>s+c.total,0);
  return max?Math.floor(100*chars.reduce((s,c)=>s+c.done,0)/max)+'%':'—';
};
let roster=[],tab=0,project=null,section='',slot='',selectedSkill='',pendingSave=null;
let inflight=Promise.resolve(), uploading=0, failed=null, requestId=0;
const categories=['','model','gear','base','attack','skill','output','common'];
const filterSpec={job:'직업',stage:'전직',state:'상태',origin:'출처'};
const field=(c,k)=>k==='state'?statusNames[c.state]:c[k]||'미정';
function filters(){
  for(const [k,title] of Object.entries(filterSpec)){
    const selected=el(k).value;
    const values=[...new Set(S.chars.map(c=>field(c,k)))].sort((a,b)=>a.localeCompare(b,'ko'));
    el(k).innerHTML=`<option value="">전체 ${title}</option>`+options(values,selected);
    el(k).onchange=render;
  }
  el('summary').textContent=`전체 제작 ${ratio(S.chars)} · 완료 ${S.chars.filter(c=>c.state===2).length}명`;
}
const matches=c=>Object.keys(filterSpec).every(k=>!el(k).value||field(c,k)===el(k).value);
el('clear').onclick=()=>{for(const k in filterSpec)el(k).value='';el('search').value='';view='';localStorage.setItem('view','');render()};
const studioId=()=>tab===7?'common':cur;
const url=(route,id=studioId())=>'/api/'+route+'?id='+id;
const patch=(value,id)=>api('PATCH',url('studio',id),value);
function bodySize(c){
  return [c.heightCm && c.heightCm+'cm',c.weightKg && c.weightKg+'kg'].filter(Boolean).join(' · ');
}
function pickOne(list){return list[Math.floor(Math.random()*list.length)]}
function rollName(current){
  const used=new Set([current.trim(),...S.chars.flatMap(c=>[c.name,c.nameIdea])]);
  const names='서율 시하 해솔 이담 유림 다겸 하진 은유 도경 한울 하랑 소하 태린 온유 지안 다현 단아 주원 여름 설휘 연우 수현 시윤 다원 지율 재온 소운 아윤 서진 라온 태림 산하 도하 가람 여명 주안 지온 태하 윤호 하경 아린 루시아 이리스 파비안 비올렛 세실 리아나 제이드 아렌 르네 실비아 카엘 아르센 라비아 에린 이자크 렌 브린 세피아 니아 리안 델리아 로안 아델 미카 엘렌 세이라 오르딘 실반 라온드 에반 드레이 엘리아 시에나 로웰 유리안 리안나 클레아 나엘 제른 메이벨 로한 라우라 케일 네리아 미카엘 루벤스 로제 아로아 카이든 리엘 세르카'.split(' ');
  const unused=names.filter(n=>!used.has(n));
  if(unused.length)return pickOne(unused);
  const more='강 윤 유 한 서 진 백 차 이 민 류 신 전 권 남'.split(' ').flatMap(s=>names.slice(0,41).map(n=>s+n));
  return pickOne(more.filter(n=>!used.has(n)));
}
el('drawName').onclick=()=>{
  const next=rollName(el('newName').value);
  if(next)el('newName').value=next;
  else toast('이름 후보를 모두 사용했어요. 직접 입력해 주세요.');
};
el('drawSize').onclick=()=>{
  const pairs=S.chars.filter(c=>c.heightCm && c.weightKg).map(c=>[c.heightCm,c.weightKg]);
  const all=[...pairs,[164,53],[169,58],[173,62],[178,71],[182,79],[188,93]];
  const [h,w]=pickOne(all.filter(([a,b])=>a!==el('newHeight').valueAsNumber||b!==el('newWeight').valueAsNumber));
  el('newHeight').value=h;
  el('newWeight').value=w;
};
function showIdea(idea){
  el('nameIdea').textContent=idea||'미정';
  el('rerollName').textContent=idea?'다시 뽑기':'이름 뽑기';
  el('useIdea').disabled=!idea;
}
function showProfile(c){
  el('heightCm').value=c.heightCm??'';
  el('weightKg').value=c.weightKg??'';
  showIdea(c.nameIdea);
}
el('rerollName').onclick=async()=>{
  const c=curChar();
  if(!c||!await flush()||cur!==c.id)return;
  const nameIdea=rollName(c.name);
  if(!nameIdea)return toast('이름 후보를 모두 사용했어요.');
  el('rerollName').disabled=true;
  try{
    saveLater(async()=>{
      await patch({nameIdea},c.id);
      c.nameIdea=nameIdea;
      if(cur===c.id)showIdea(nameIdea);
      render();
    },0);
    await flush();
  }finally{el('rerollName').disabled=false}
};
el('useIdea').onclick=async()=>{
  const id=cur;
  if(!await flush()||cur!==id)return;
  const c=curChar();
  if(!c?.nameIdea||!confirm('‘'+c.name+'’을 ‘'+c.nameIdea+'’으로 바꿀까요? 이전 이름은 후보로 남고, 설명 속 이름은 유지됩니다.'))return;
  saveLater(async()=>{
    await api('PATCH','/api/char/'+id,{useNameIdea:c.nameIdea});
    await load();
    if(cur===id){
      el('dName').value=curChar().name;
      showProfile(curChar());
      await refreshStudio();
    }
  },0);
  await flush();
};
function enqueue(task){
  inflight=inflight.then(task).catch(err=>{failed=err;el('saveStat').textContent='저장 실패';fail(err)});
  return inflight;
}
function saveLater(task,delay=500){
  if(pendingSave && pendingSave.node!==document.activeElement)dispatchSave();
  if(pendingSave)clearTimeout(pendingSave.timer);
  el('saveStat').textContent='저장 대기';
  pendingSave={node:document.activeElement,task,timer:setTimeout(dispatchSave,delay)};
}
function dispatchSave(){
  if(!pendingSave)return;
  const {timer,task}=pendingSave;
  clearTimeout(timer);pendingSave=null;
  enqueue(async()=>{el('saveStat').textContent='저장 중';await task();if(!pendingSave)el('saveStat').textContent='저장됨'});
}
async function flush(){
  dispatchSave();await inflight;
  if(failed){fail(failed);failed=null;return false}return true;
}
window.addEventListener('beforeunload',e=>{if(uploading||saving||pendingSave||el('saveStat').textContent==='저장 중'||failed){dispatchSave();e.preventDefault();e.returnValue=''}});
for(const [id,key] of Object.entries({dName:'name',dMemo:'memo',dCls:'cls',role:'job',rank:'stage',description:'description',heightCm:'heightCm',weightKg:'weightKg'})){
  const metric=el(id).type==='number';
  if(metric)el(id).onblur=()=>{
    if(!el(id).validity.valid){
      el(id).value=curChar()?.[key]??'';
      toast('키와 몸무게는 0보다 큰 숫자로 소수 첫째 자리까지 입력해 주세요.','err');
    }
  };
  el(id).oninput=()=>{
    if(metric&&!el(id).validity.valid)return;
    const cid=cur, value=metric?(el(id).valueAsNumber||null):el(id).value, core=id.startsWith('d')&&id!=='description';
    saveLater(async()=>{
      if(core)await api('PATCH','/api/char/'+cid,{[key]:value});
      else await patch({[key]:value},cid);
      const c=S.chars.find(x=>x.id===cid);
      if(c)c[key]=value;
      if(cur===cid){
        if(key==='name'||key==='cls'){await load();await refreshStudio()}
        else render();
      }
    });
  };
}
function photoTools(){
  const c=curChar(),im=c?.images[curIdx];
  if(!im||!project||project.cid!==cur){el('photoTools').replaceChildren();return}
  const cid=cur;
  el('photoTools').innerHTML=`<div class="actions">${btn('movePhoto','← 앞','data-dir="-1"')}${btn('movePhoto','뒤 →','data-dir="1"')}${btn('replacePhoto','교체')}<a class="btn sm" href="${im.url}" download="${esc(im.file)}">원본 저장</a></div><input id="imNote" placeholder="이 그림에 대한 메모" value="${esc(project.data.imageNotes[im.file])}">`;
  el('imNote').oninput=e=>{
    const note=e.target.value;project.data.imageNotes[im.file]=note;
    saveLater(()=>patch({imageNotes:{[im.file]:note}},cid));
  };
  el('photoTools').onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    const names=c.images.map(x=>x.file);
    async function order(images,i){
      await api('POST',url('order',cid),{images});curIdx=i;await load();
    }
    try{
      if(b.dataset.dir){
        const i=(curIdx+Number(b.dataset.dir)+names.length)%names.length;
        names.splice(curIdx,1);names.splice(i,0,im.file);await order(names,i);
      }else pickFiles(async files=>{
        try{
          const r=await api('POST','/api/char/'+cid+'/image',files[0]);
          names.splice(names.indexOf(im.file),1,r.file);names.push(im.file);
          await order(names,names.indexOf(r.file));toast('이전 그림은 마지막에 보존했어요');
        }catch(err){fail(err)}
      });
    }catch(err){fail(err)}
  };
}
function showChecks(){
  const p=project.data,keys=project.schema.checks,c=curChar();
  const values=keys.map(k=>p.checks[k]||0);
  c.total=values.filter(x=>x!==4).length;c.done=values.filter(x=>x===2).length;
  c.state=!c.total?4:values.includes(3)?3:c.done===c.total?2:values.some(x=>[1,2].includes(x))?1:0;
  el('progressTitle').textContent=`제작 체크리스트 · ${c.done}/${c.total} · ${ratio([c])}`;
  el('checks').innerHTML=plateLinks(Object.fromEntries((project.art||[]).map(x=>[x.slot,x.ready])),cur)+'<p class="caption">등록과 검수는 별개입니다. 해당 없음은 계산에서 제외합니다.</p>'+keys.map((k,i)=>`<label class="check">${k}<select data-check="${i}" class="s${values[i]}">${options(statusNames,statusNames[values[i]])}</select></label>`).join('');
  el('checks').onclick=e=>{
    const b=e.target.closest('[data-plate]');
    if(b)openPlate(b.dataset.id,b.dataset.plate);
  };
  el('checks').onchange=e=>{
    const key=keys[e.target.dataset.check],s=e.target.selectedIndex,id=cur;
    p.checks[key]=s;
    saveLater(()=>patch({checks:{[key]:s}},id),0);showChecks();render();
  };
}
// 세계관 화면과의 연결에는 표시 이름 대신 info.json의 ID만 사용한다.
const studioLoreTabs=[
  ['profile','상세 프로필'],['relation','인물 관계'],['personal','개인 스토리'],
  ['org','소속 및 출신'],['promotion','전직 스토리'],['event','관련 사건'],
  ['quest','관련 퀘스트'],['voice','상황별 대사'],['clue','비밀 및 복선']
];
function studioTabs(){
  const production=project.schema.tabs.map((t,i)=>
    `<button type="button" data-i="${i}" ${tab===i?'class="chosen" aria-current="page"':''}>${esc(t)}</button>`).join('');
  const lore=studioLoreTabs.map(([type,label])=>
    `<button type="button" data-lore="${type}">${label}</button>`).join('');
  el('tabs').innerHTML=`<div class="studio-nav" role="group" aria-label="제작 관리">${production}</div>
    <div class="studio-nav studio-lore" role="group" aria-label="세계관">${lore}</div>`;
  document.querySelector('#tabs .chosen')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function studioRoster(){
  const c=curChar();
  return c&&!roster.some(r=>r.id===c.id)?[c,...roster]:roster;
}
window.showStudioCharacter=async id=>{
  if(typeof id!=='string'||!/^[0-9a-f]{12}$/i.test(id))return false;
  try{
    if(!S.chars.some(c=>c.id===id)){
      if(!await flush())return false;
      await load();
      if(!S.chars.some(c=>c.id===id)){toast('보관함에서 이 캐릭터를 찾을 수 없어요.','err');return false}
    }
    await openDetail(id);
    return cur===id&&project?.cid===id&&el('detailOverlay').classList.contains('show');
  }catch(err){fail(err);return false}
};
function adjacent(dir){
  const list=studioRoster(),idx=list.findIndex(c=>c.id===cur);
  if(list.length)openDetail(list[(idx+dir+list.length)%list.length].id,true);
}
el('prevChar').onclick=()=>adjacent(-1);el('nextChar').onclick=()=>adjacent(1);
el('roster').onclick=e=>{const b=e.target.closest('button');if(b)openDetail(b.dataset.cid,true)};
el('commonBtn').onclick=async()=>{if(!await flush())return;tab=7;cur=null;el('detailOverlay').classList.add('show');await refreshStudio()};
el('tabs').onclick=async e=>{
  const b=e.target.closest('button'),id=cur;
  if(!b||!id||!await flush()||cur!==id)return;
  const type=b.dataset.lore;
  if(type){
    if(typeof window.openLoreForChar!=='function')return toast('세계관 화면을 불러온 뒤 다시 열어 주세요.','err');
    try{await window.openLoreForChar(id,type)}catch(err){fail(err)}
    return;
  }
  if(b.dataset.i===undefined)return;
  tab=Number(b.dataset.i);slot='';await refreshStudio();
};
async function refreshStudio(){
  const cid=studioId(), req=++requestId;
  const switching=project?.cid!==cid||project?.selectedTab!==tab;
  if(switching){
    el('basic').inert=el('production').inert=true;
    el('saveStat').textContent='불러오는 중';
  }
  try{
    const result=await api('GET',url('studio',cid));
    if(req!==requestId||cid!==studioId())return;
    project={...result,cid,selectedTab:tab};
    const c=curChar(),p=project.data;
    el('basic').hidden=!!tab;el('production').hidden=!tab;
    el('tabs').hidden=el('roster').hidden=el('export').hidden=el('prevChar').hidden=el('nextChar').hidden=!c;
    el('who').textContent=c?c.name+' · '+c.cls:'공통 애니메이션 보관함';
    el('saveStat').textContent='저장됨';
    if(c){
      el('export').href=url('export',cur);
      el('roster').innerHTML=studioRoster().map(r=>`<button data-cid="${r.id}" class="${r.id===cur?'chosen':''}">${r.images[0]?`<img loading="lazy" src="${r.images[0].url}&thumb=1">`:''}<span>${esc(r.name)}<small>${esc(r.cls)}</small></span></button>`).join('');
      document.querySelector('#roster .chosen')?.scrollIntoView({block:'nearest'});
      studioTabs();
      el('role').value=p.job;el('rank').value=p.stage;el('description').value=p.description;
      el('descTitle').textContent='캐릭터 설명 · '+p.origin+' / 보완 설정은 제안';
      showChecks();photoTools();
    }
    if(tab)drawProduction();else el('production').replaceChildren();
    if(switching)el('production').scrollTop=0;
    el('basic').inert=el('production').inert=false;
  }catch(e){
    if(req!==requestId)return;
    el('saveStat').textContent='불러오기 실패';
    fail(e);
  }
}
const attackFields='평타 명칭|평타 설명|공격 횟수|공격 범위|공격 판정 형태|공격 속도|적중 타이밍|이동 여부|동작별 소요 시간|공격 이펙트|효과음'.split('|');
const skillFields='스킬 이름|스킬 설명|스킬 콘셉트|발동 조건|공격 범위|공격력 계수|상태 이상|지속 시간|마나 소모량|쿨타임|대상|횟수'.split('|');
function fields(obj,list){
  return `<div class="fields"><label>기획 상태<select data-field="상태">${options(['제안','확정'],obj.상태)}</select></label>`+list.map(k=>`<label>${k}<input data-field="${k}" placeholder="미정" value="${esc(obj[k])}"></label>`).join('')+'</div>';
}
const mediaURL=a=>(a.group==='common'?'/files/'+encodeURIComponent('_공통')+'/':project.prefix)+a.file.split('/').map(encodeURIComponent).join('/');
function media(src,thumb=false){
  const ext=src.split('?')[0].split('.').pop().toLowerCase();
  if(ext==='mp4')return `<video src="${src}" preload="metadata" ${thumb?'muted':'controls playsinline'}></video>`;
  if(['glb','gltf'].includes(ext)){
    if(!document.querySelector('script[type=module]')){
      const script=document.createElement('script');script.type='module';script.src='/model-viewer.min.js';document.head.append(script);
    }
    return `<model-viewer src="${src}${ext==='gltf'?'?preview=1':''}" camera-controls autoplay loading="lazy" interaction-prompt="none"></model-viewer>`;
  }
  if(['png','jpg','jpeg','webp','gif','avif','bmp'].includes(ext))return `<img loading="lazy" src="${src}${thumb?'?thumb=1':''}">`;
  return `<span>${esc(ext.toUpperCase())} · 원본 저장 가능</span>`;
}
const studioPlates=[
  {slot:'combat',tab:3,label:'전신'},
  ...[1,2,3].map(n=>({slot:n+'타 일러스트',tab:4,label:n+'타'})),
  {slot:'sheath',tab:2,label:'검집'}, {slot:'blade',tab:2,label:'도검'}
];
function plateLinks(progress,id=''){
  if(!progress||!Object.keys(progress).length)return '';
  const plates=studioPlates.filter(a=>Object.hasOwn(progress,a.slot));
  const count=plates.filter(a=>progress[a.slot]).length;
  return `<div class="studio-links"><span>원화 ${count}/${plates.length}</span>`+plates.map(a=>{
    const ready=progress[a.slot],label=a.label+' '+(ready?'등록됨':'미등록');
    return `<button type="button" data-plate="${a.slot}" data-id="${id}" class="${ready?'ready':''}" title="${label}" aria-label="${label}">${ready?'✓ ':''}${a.label}</button>`;
  }).join('')+'</div>';
}
async function openPlate(id,key){
  const plate=studioPlates.find(a=>a.slot===key);
  if(!plate||!S.chars.some(c=>c.id===id)||!await flush())return;
  tab=plate.tab;slot=plate.slot;
  if(cur===id)await refreshStudio();
  else await openDetail(id,true);
}
function slotLabel(group,key){
  if((!group||group==='gear')&&key==='blade')return '도검 단독 원화';
  if((!group||group==='base')&&key==='combat')return '전투 준비 전신 · 리깅 기준';
  if((!group||group==='gear')&&key==='sheath')return '검집 단독 원화';
  return key;
}
function artPanel(items){
  if(!items.length)return '';
  const combo=section==='attack',p=project.data;
  const style=p.attack['연출 유형'];
  const selector=combo?`<label>연출 유형 <select data-field="연출 유형">
    <option value="자동">자동 · ${esc(project.autoStyle)}</option>${options(['근접','원거리','마법'],style)}</select></label>`:'';
  const cards=items.map((a,i)=>`<article data-art="${esc(a.slot)}" class="studio-plate ${combo&&i===2?'final-beat':''}">
      <div class="studio-plate-heading"><h4>${esc(a.title)}</h4><span class="${a.ready?'s2':'s0'}">${a.ready?'✓ 등록됨':'미등록'}</span></div>
      <p>${esc(a.brief)}</p>
      <div class="actions">${btn('artPick',a.ready?'+ 원화 추가':'+ 원화 등록')}${btn('artPrompt','지시문 보기','aria-expanded="false"')}</div>
    </article>`).join('');
  return `<section class="studio-art" aria-label="원화 제작">
    <div class="actions"><h3>${combo?'평타 3연속 원화':section==='base'?'리깅 참고 원화':'장비 분리 원화'}</h3>
    ${combo?`<span class="studio-impact">충격감　3타 &gt; 1타 &gt; 2타</span>${selector}`:''}</div>
    <div class="studio-plates">${cards}</div><div id="studioPrompt" hidden></div>
    <p class="caption">${combo?'세 장은 공격 횟수와 별개로 관리합니다. ':''}정지 원화를 등록하면 대기 목록에서 빠집니다. 붙여넣기와 드롭은 아래에서 선택한 항목에 저장됩니다.</p>
  </section>`;
}
function markPlate(){
  for(const card of el('production').querySelectorAll('[data-art]')){
    card.classList.toggle('selected',card.dataset.art===slot);
  }
}
function selectStudioSlot(key){
  slot=key;
  el('slot').value=key;
  markPlate();
  const panel=el('studioPrompt');
  if(panel)panel.hidden=true;
  for(const b of el('production').querySelectorAll('[data-action="artPrompt"]'))b.setAttribute('aria-expanded','false');
}
function showArtPrompt(b,key){
  const card=project.art.find(a=>a.group===section&&a.slot===key);
  const closing=b.getAttribute('aria-expanded')==='true';
  selectStudioSlot(key);
  if(closing||!card)return;
  const panel=el('studioPrompt');
  panel.innerHTML=`<div class="actions"><b>${esc(card.title)} · 원화 지시문</b>${btn('copyArt','지시문 복사')}</div>
    <textarea rows="6" readonly aria-label="원화 지시문">${esc(card.prompt)}</textarea>`;
  panel.hidden=false;
  b.setAttribute('aria-expanded','true');
  panel.scrollIntoView({block:'nearest'});
}
async function copyArtPrompt(){
  const t=el('studioPrompt').querySelector('textarea');
  try{await navigator.clipboard.writeText(t.value);toast('지시문을 복사했어요.','ok')}
  catch{t.focus();t.select();toast('선택된 지시문을 Ctrl+C로 복사하세요.')}
}
function sheetTile(a,src){
  if(!Number.isInteger(a.panel))return media(src,true);
  return '<div class="sheet-tile tile-'+a.panel+(a.turn?' turn':'')+'">'+media(src,true)+'</div>';
}
async function saveShot(a){
  const img=new Image();img.src=mediaURL(a);await img.decode();
  const tile=document.createElement('canvas');
  const w=tile.width=Math.floor(img.naturalWidth/(a.turn?1:2)),h=tile.height=Math.floor(img.naturalHeight/2);
  tile.getContext('2d').drawImage(img,a.turn?0:w*(a.panel%2),h*(a.turn?a.panel:Math.floor(a.panel/2)),w,h,0,0,w,h);
  tile.toBlob(blob=>{
    if(!blob)return;
    const aTag=document.createElement('a');
    aTag.href=URL.createObjectURL(blob);aTag.download=curChar().name+' - '+slotLabel(a.group,a.slot)+'.png';
    aTag.click();setTimeout(()=>URL.revokeObjectURL(aTag.href),10000);
  });
}
function assetCard(a,link=false){
  const src=mediaURL(a), k=`data-key="${a.id}"`;
  return `<article class="asset" ${k}><h4>${esc(slotLabel(a.group,a.slot))} · v${a.version} ${a.job?esc(a.job):''}</h4>
  <div class="media" data-action="view">${sheetTile(a,src)}</div>
  <div class="caption">${esc(a.source)} · ${esc(a.name)}</div>
  ${link?`<label><input type="checkbox" data-link="${a.id}" ${project.data.links.includes(a.id)?'checked':''}> 이 캐릭터에 연결</label>`:
    `<input data-note="${a.id}" placeholder="개별 메모" value="${esc(a.note)}">
    <div class="actions">${btn('view','확대')}${btn('left','←')}${btn('right','→')}${btn('replace','교체')}${btn('delete','삭제')}</div>`}
  <div class="actions">${Number.isInteger(a.panel)?btn('shot','선택 컷 저장'):''}<a download="${esc(a.name)}" href="${src}">${Number.isInteger(a.panel)?'전체 시트':'내보내기'}</a>${btn('compare','비교에 담기')}</div></article>`;
}

let compareSrc='',filterJob='',replaceKey='';
function drawProduction(){
  const p=project.data,g=project.groups;
  section=categories[tab];
  let html='', skill;
  const items=(project.art||[]).filter(a=>a.group===section);
  if(tab===5){
    skill=p.skills.find(x=>x.id===selectedSkill)||p.skills[0];
    selectedSkill=skill?.id||'';
    section='skill-'+selectedSkill;
    html=`<div class="actions"><select id="skillPick">${p.skills.map(s=>`<option value="${s.id}" ${s===skill?'selected':''}>${esc(s.종류||'스킬')} · ${esc(s['스킬 이름'])}</option>`).join('')}</select>${['스킬','필살기','컷인'].map(k=>btn('skill','+ '+k,`data-kind="${k}"`)).join('')}</div>`;
    html+='<p class="caption">스킬과 필살기 원화는 제작 대기에서 보류 중입니다. 저장된 기획과 첨부 자료는 유지되며 직접 편집하거나 등록할 수 있습니다.</p>';
    if(skill)html+=fields(skill,skillFields);
  }
  if(items.length)html+=artPanel(items);
  if(tab===2)html+=btn('gear','+ 보유 장비 추가')+'<p class="caption">장비별로 컨셉 원화와 별도 3D 모델을 등록할 수 있습니다.</p>';
  if(tab===6)html+='<p class="caption">GLB · GLTF는 드래그로 회전하고 휠로 확대하세요. GLTF의 BIN 및 텍스처는 같은 항목에 함께 등록하세요. 원본 폴더 구조는 ZIP으로도 보관할 수 있습니다.</p>';
  if(tab===1)html+='<p class="caption">T자세 기준　양쪽 엄지가 위, 새끼손가락이 아래 · 정면은 손바닥, 후면은 손등 · 보이지 않는 후면 디자인은 추정으로 기록</p>';
  if(tab===3||tab===7)html+=`<div class="fields"><label>뼈대 규격<input id="rig" value="${esc(p.skeleton)}"></label>${tab===7?`<label>직업 분류<input id="commonJob" value="${esc(filterJob)}" placeholder="비우면 전체 공통"></label>`:''}</div>`;
  const slots=g[section]||[], assets=p.assets.filter(a=>a.group===section&&!a.deleted);
  if(!slots.includes(slot))slot=items.find(a=>!a.ready)?.slot||slots[0]||'';
  if(slots.length)html+=`<div class="actions dropbar"><select id="slot" aria-label="자료 등록 항목">${slots.map(k=>`<option value="${esc(k)}" ${k===slot?'selected':''}>${esc(slotLabel(section,k))}</option>`).join('')}</select>${btn('pick','+ 파일 등록')}<span class="caption">Ctrl+V · 여러 파일 드롭</span>${btn('folder','폴더 열기')}${btn('deleted','삭제 자료 복구')}<input type="file" multiple id="files" hidden accept="${project.schema.formats.map(x=>'.'+x).join(',')}"></div>
  <div class="caption">${assets.length}개 등록 · ${slots.filter(k=>assets.some(a=>a.slot===k)).length} / ${slots.length}항목 · 교체 시 이전 버전 유지</div>`;
  if(tab===4)html+=fields(p.attack,attackFields)+'<p class="caption">공격 횟수를 입력하면 타격별 동작 자료를 추가로 등록할 수 있습니다. 1·2·3타 원화와 기존 자료는 그대로 유지됩니다.</p>';
  if(tab!==7&&tab!==6&&tab!==5)html+=`<details id="tasks"><summary>미제작 일러스트 · 원본 경로 및 생성 지시문</summary><div id="taskList"></div></details>`;
  html+=`<div class="assets">${assets.slice().sort((a,b)=>slots.indexOf(a.slot)-slots.indexOf(b.slot)).map(a=>assetCard(a)).join('')}</div>`;
  if(tab===3)html+=`<h3>공통 모션 연결</h3><p class="caption">${esc(p.job)} · 공통 뼈대 ${esc(project.commonRig)} · 캐릭터 뼈대와 호환되는지 확인하세요. 고유 자료는 별도로 보존됩니다.</p><div class="assets">${project.common.filter(a=>!a.deleted).map(a=>assetCard(a,true)).join('')||'왼쪽 메뉴의 공통 애니메이션 보관함에서 먼저 모션을 등록하세요.'}</div>`;
  el('production').innerHTML=html;
  if(el('slot')){
    markPlate();
    el('slot').onchange=e=>selectStudioSlot(e.target.value);
  }
  if(el('files'))el('files').onchange=e=>importFiles([...e.target.files],replaceKey);
  if(el('commonJob'))el('commonJob').oninput=e=>filterJob=e.target.value;
  if(el('skillPick'))el('skillPick').onchange=async e=>{selectedSkill=e.target.value;await flush();drawProduction()};
  if(el('tasks'))el('tasks').ontoggle=async e=>{
    if(!e.target.open)return;
    const target=el('taskList'),group=section,cid=studioId();
    try{
      if(!await flush()||!target.isConnected)return;
      const jobs=(await api('GET',url('queue',cid))).filter(x=>x.group===group);
      target.innerHTML=jobs.map(j=>`<details><summary>${esc(slotLabel(group,j.slot))}</summary><p class="caption">${esc(j.reference||'대표 그림 미등록')} → ${esc(j.destination)}</p><textarea rows="6" readonly>${esc(j.prompt)}</textarea></details>`).join('')||'이 탭에 남아 있는 일러스트 항목이 없습니다.';
    }catch(err){fail(err)}
  };
}
el('production').oninput=e=>{
  if(project?.cid!==studioId()||project.selectedTab!==tab)return;
  const t=e.target, {field,note,link}=t.dataset, id=studioId(),p=project.data;
  let value;
  if(field){
    const skill=p.skills.find(s=>s.id===selectedSkill);
    if(tab===4){p.attack[field]=t.value;value={attack:{[field]:t.value}}}
    else{skill[field]=t.value;value={skill:{id:skill.id,[field]:t.value}}}
  }else if(note){
    p.assets.find(a=>a.id===note).note=t.value;
    value={asset:{action:'note',id:note,note:t.value}};
  }else if(link){
    p.links=t.checked?[...p.links,link]:p.links.filter(x=>x!==link);
    value={links:p.links};
  }else if(t.id==='rig'){
    p.skeleton=t.value;value={skeleton:t.value};
  }else return;
  saveLater(()=>patch(value,id),link?0:450);
};
el('production').onchange=async e=>{
  const id=studioId();
  if(['공격 횟수','연출 유형'].includes(e.target.dataset.field)&&await flush()&&id===studioId())await refreshStudio();
};
el('production').onclick=async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  const action=b.dataset.action,key=b.closest('[data-key]')?.dataset.key;
  const p=project.data,a=[...p.assets,...project.common].find(x=>x.id===key);
  if(project.cid!==studioId()||project.selectedTab!==tab)return;
  if(action==='copyArt')return copyArtPrompt();
  if(action==='artPrompt')return showArtPrompt(b,b.closest('[data-art]').dataset.art);
  if(action==='artPick')selectStudioSlot(b.closest('[data-art]').dataset.art);
  if(action==='pick'||action==='replace'||action==='artPick'){
    replaceKey=action==='replace'?key:'';
    if(replaceKey)selectStudioSlot(a.slot);
    const picker=el('files');
    picker.accept=action==='artPick'?'.png,.jpg,.jpeg,.webp,.bmp,.avif':project.schema.formats.map(x=>'.'+x).join(',');
    picker.value='';picker.multiple=!replaceKey;picker.click();return;
  }
  if(action==='shot')return saveShot(a);
  if(action==='view')return preview(mediaURL(a));
  if(action==='compare'){
    const src=mediaURL(a);
    if(compareSrc&&compareSrc!==src){preview(src,compareSrc);compareSrc=''}
    else {compareSrc=src;toast('다른 자료의 비교 버튼을 누르세요')}
    return;
  }
  if(action==='deleted')return recovery(true);
  if(!await flush())return;
  try{
    if(project.data!==p||project.cid!==studioId()||project.selectedTab!==tab)return;
    if(action==='folder')return await api('POST',url('open'));
    if(action==='gear'){
      const name=prompt('보유한 장비 이름')?.trim();if(!name)return;
      await patch({equipment:[...p.equipment,name]});slot=name;
    }else if(action==='skill'){
      const name=prompt(b.dataset.kind+' 이름')?.trim();if(!name)return;
      await patch({skill:{종류:b.dataset.kind,'스킬 이름':name,상태:'제안'}});
      selectedSkill=(await api('GET',url('studio'))).data.skills.at(-1).id;
    }else{
      if(action==='delete'&&!confirm('자료를 휴지통으로 보낼까요?'))return;
      await patch({asset:{id:key,action}});
    }
    await refreshStudio();
  }catch(err){fail(err)}
};
async function importFiles(files,replace=''){
  if(el('production').inert||project?.cid!==studioId()||project.selectedTab!==tab||!slot||!(project.groups[section]||[]).includes(slot))return toast('등록할 항목을 먼저 선택하세요.','err');
  const id=studioId(),group=section,key=slot,job=tab===7?filterJob:'';
  uploading++;
  try{
    if(!await flush())return;
    let i=0;
    for(const f of files){
      const name=f.name||'clipboard.'+(f.type.split('/')[1]||'png');
      const params=new URLSearchParams({group,slot:key,job,name,replace});
      el('saveStat').textContent=`저장 중 ${++i}/${files.length}`;
      await api('POST',url('asset',id)+'&'+params,f);
    }
    toast(`${files.length}개 저장됨`,'ok');
  }catch(err){fail(err)}
  finally{uploading--;if(id===studioId())await refreshStudio()}
}
async function recovery(local){
  const d=el('recovery'),id=studioId();
  try{
    const items=local?project.data.assets.filter(a=>a.deleted):await api('GET','/api/trash');
    d.innerHTML=`<div class="bar"><b>${local?'삭제 자료':'캐릭터 · 일러스트'} 복구</b>${btn('close','닫기')}</div>`+
      items.map(x=>`<div class="actions">${esc([slotLabel(x.group,x.slot),x.name].filter(Boolean).join(' · '))}${btn('restore','복구',`data-id="${x.id}"`)}</div>`).join('')+(items.length?'':'복구 가능한 항목이 없습니다.');
    d.showModal();
    d.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      d.close();const key=b.dataset.id;if(!key)return;
      try{if(local){await patch({asset:{id:key,action:'restore'}},id);await refreshStudio()}
      else{await api('POST','/api/restore?key='+key);await load()}toast('복구했어요','ok')}catch(err){fail(err)}
    };
  }catch(err){fail(err)}
}
el('trashBtn').onclick=()=>recovery(false);
function preview(src,second=''){
  const d=el('preview'),cover=curChar()?.images[0]?.url;
  let zoom=0;
  d.innerHTML=`<div class="actions">${btn('fit','맞춤')}${btn('orig','원본 1:1')}${btn('minus','−')}${btn('plus','＋')}${cover&&src!==cover?btn('cover','대표와 비교'):''}${second?btn('single','하나만'):''}
    ${src.includes('.mp4')?' <select id="speed">'+options(['0.25','0.5','1','1.5','2'],'1')+'</select>배속 '+btn('back','‹ 프레임')+btn('forward','프레임 ›')+'<input id="fps" type="number" min="1" max="240" value="30" style="width:74px">fps':''}
    <span id="dimensions" class="caption"></span>${btn('close','닫기 ×')}</div><div id="screens">${[second,src].filter(Boolean).map(s=>`<section>${media(s)}</section>`).join('')}</div>`;
  if(!d.open)d.showModal();
  d.onclose=()=>d.replaceChildren();
  const images=[...d.querySelectorAll('img')],videos=[...d.querySelectorAll('video')];
  for(const model of d.querySelectorAll('model-viewer')){
    model.addEventListener('load',()=>{
      const clips=model.availableAnimations||[];
      if(!clips.length)return;
      const select=document.createElement('select'),toggle=document.createElement('button');
      select.innerHTML=options(clips,clips[0]);
      select.onchange=()=>{model.animationName=select.value;model.play()};
      toggle.className='btn sm';toggle.textContent='동작 재생 / 정지';
      toggle.onclick=()=>model.paused?model.play():model.pause();
      d.querySelector('.actions').append(select,toggle);
    });
    model.addEventListener('error',()=>{d.querySelector('.caption').textContent='모델과 연결된 리소스를 확인하세요.'});
  }
  for(const im of images)im.onload=()=>{if(el('dimensions'))el('dimensions').textContent=images.map(x=>x.naturalWidth+'×'+x.naturalHeight).join(' / ')};
  if(el('speed'))el('speed').onchange=e=>videos.forEach(v=>v.playbackRate=+e.target.value);
  d.onclick=e=>{
    const action=e.target.dataset.action;if(!action)return;
    if(action==='close')return d.close();
    if(action==='cover')return preview(src,cover);
    if(action==='single')return preview(src);
    if(['forward','back'].includes(action))return videos.forEach(v=>{v.pause();v.currentTime+=(action==='back'?-1:1)/Math.max(1,+el('fps').value)});
    zoom=action==='fit'?0:action==='orig'?1:Math.max(.1,Math.min(6,(zoom||1)*(action==='plus'?1.25:.8)));
    for(const im of images){im.parentElement.classList.toggle('zoom',!!zoom);im.style.width=zoom?im.naturalWidth*zoom+'px':'100%'}
  };
}
el('tasksBtn').onclick=async()=>{
  const d=el('recovery');
  try{
    if(!await flush())return;
    const tasks=await api('GET','/api/summary');
    const pending=tasks.filter(x=>x.remaining>0);
    const count=pending.reduce((n,c)=>n+c.remaining,0);
    const filters=studioPlates.map(a=>{
      const n=tasks.filter(c=>c.artProgress?.[a.slot]===false).length;
      return `<option value="${a.slot}">${a.label} 미등록 · ${n}명</option>`;
    }).join('');
    d.innerHTML=`<div class="bar"><b>제작 대기 · ${pending.length}명 / ${count}장</b>${btn('close','닫기')}</div>
      <p class="caption">원화 버튼으로 해당 등록 항목을 엽니다. ✓는 이미지 등록을 뜻하며 검수는 별도입니다. 전신은 리깅 기준 원화이며 검집은 해당 소품이 있을 때만 표시합니다. 스킬 원화는 대기 목록에서 제외됩니다.</p>
      <div class="actions"><select id="studioQueueFilter" aria-label="원화 등록 필터"><option value="">모든 캐릭터 · ${tasks.length}명</option>${filters}</select>
      <input id="studioQueueSearch" type="search" aria-label="제작 대기 검색" placeholder="이름·계열·직업 검색"></div>
      <div id="studioQueueRows"></div>`;
    function list(){
      const key=el('studioQueueFilter').value,q=el('studioQueueSearch').value.trim().toLowerCase();
      const rows=tasks.filter(c=>(!key||c.artProgress?.[key]===false)&&
        [c.name,c.cls,c.job,c.id].join(' ').toLowerCase().includes(q));
      el('studioQueueRows').innerHTML=rows.map(c=>`<section class="studio-queue-row">
        <div><b>${esc(c.name)}</b> · ${esc(c.cls)} ${esc(c.job)}
        <div class="caption">자료 ${c.assets}개 · 대기 ${c.remaining}장 ${esc(slotLabel('',c.first))}</div></div>
        ${plateLinks(c.artProgress,c.id)}${btn('resume','열기',`data-id="${c.id}"`)}</section>`).join('')||'<p class="caption">조건에 맞는 캐릭터가 없습니다.</p>';
    }
    el('studioQueueFilter').onchange=el('studioQueueSearch').oninput=list;
    list();d.showModal();
    d.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      d.close();
      const id=b.dataset.id;
      if(!id)return;
      try{
        if(b.dataset.plate)return await openPlate(id,b.dataset.plate);
        const jobs=await api('GET',url('queue',id));
        tab=jobs.length?(jobs[0].group.startsWith('skill-')?5:categories.indexOf(jobs[0].group)):1;
        selectedSkill=jobs[0]?.group.slice(6)||'';slot=jobs[0]?.slot||'';
        await openDetail(id,true);
        if(cur===id&&jobs.length&&el('tasks'))el('tasks').open=true;
      }catch(err){fail(err)}
    };
  }catch(e){fail(e)}
};
load().catch(fail);

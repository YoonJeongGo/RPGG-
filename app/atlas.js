/* 《막차에 없는 이름》 • No imports, network dependencies or global event handlers. */
(() => {
'use strict';
const HEX = /^[a-f0-9]{12}$/i;
const REGIONS = {
  r1:['이음시',50,48,'#dbbd7e','귀환선 조합'],
  r2:['백탑 왕국',74,28,'#aecceb','백탑 기사단'],
  r3:['다솔 군도',19,73,'#6bd1bf','물등대 연맹'],
  r4:['설령 자치령',40,15,'#b5e2e4','설문 관측대'],
  r5:['사하 우물국',58,83,'#efb776','샘지기 회의'],
  r6:['연루',20,39,'#e8a7c0','여덟박 극단'],
  r7:['여울국',84,64,'#c3b3f7','여울 마중회']
};
const COLORS = {가족:'#c49aff',사제:'#6798ff',동료:'#65d39a',라이벌:'#ffab5a',적대:'#ff6865',
  애정:'#ff90c0',동경:'#72daff',배신:'#ac435d',계약:'#e7c269',기타:'#b2afbb'};
const TYPES = {world:'세계관',region:'지역',org:'단체',event:'사건',main:'본편',profile:'인물',
  personal:'개인 서사',promotion:'전직',sub:'외전',quest:'의뢰',clue:'단서',villain:'적대 세력',relation:'인연',voice:'목소리'};
const KEYS = Object.keys(REGIONS), GOLD='#f6d596', TAU=Math.PI*2;
const FONT='"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
const SERIF='"Batang","Noto Serif KR",serif';
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const finite=n=>typeof n==='number' && Number.isFinite(n);
const uniq=a=>[...new Set(a)];
const clean=v=>String(v??'').toLowerCase().replace(/\s/g,'');
const chap=n=>n===0?'서장':n===10?'후일담':n+'장';
const date=n=>n===0?'회력 412년 12월 31일':n===10?'회력 414년 봄':'회력 413년 '+n+'월';
const opt=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
const acts=(action,val='')=>' data-act="'+action+'" data-v="'+esc(val)+'"';
function btn(action,label,val='',title='',cls=''){
  return '<button type="button" class="at-btn '+cls+'"'+acts(action,val)+(title?' title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+label+'</button>';
}
function pick(k,title,items){
  return '<select class="at-select" data-pick="'+k+'" aria-label="'+title+'" title="'+title+'">'+items+'</select>';
}
const iconPaths={
  graph:'M5 15 10 7m4 0 5 8M8 18h8M12 2l3 3-3 3-3-3zM5 15l3 3-3 3-3-3zm14 0 3 3-3 3-3-3z',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7', fit:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M9 12h6m-3-3v6',
  search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  save:'M12 2v13m-5-5 5 5 5-5M3 15v5h18v-5',
  pin:'M12 1v4m0 14v4M1 12h4m14 0h4M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M10 12h4m-2-2v4',
  layout:'M4 5h5v5H4zM15 3h5v5h-5zM7 16h5v5H7zM17 14h4v4h-4zM9 7l6-1m-8 4 2 6m3 2 5-2m1-8 1 6',
  close:'M6 6l12 12M6 18 18 6', layers:'M12 3 1 9l11 6 11-6zM2 14l10 6 10-6'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPaths[k]+'"/></svg>';
function dot(color){return '<i class="at-dot" style="--at-dot:'+color+'"></i>';}
function rng(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
function circle(g,x,y,r,fill,stroke,width=1){
  g.beginPath();g.arc(x,y,r,0,TAU);
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke();}
}
function line(g,pts,color,width=1){
  g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.lineWidth=width;g.strokeStyle=color;g.stroke();
}
function pill(g,x,y,w,h,fill,stroke,r=6){
  g.beginPath();g.roundRect(x-w/2,y-h/2,w,h,r);g.fillStyle=fill;g.fill();
  if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
}
function label(g,s,x,y,ink,halo,width=3){
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  if(halo){g.strokeStyle=halo;g.lineWidth=width;g.strokeText(s,x,y);}
  g.fillStyle=ink;g.fillText(s,x,y);
}
function plate(g,w,h){
  const grad=g.createRadialGradient(w*.47,h*.45,0,w/2,h/2,Math.hypot(w,h)*.58);
  grad.addColorStop(0,'#242331');grad.addColorStop(1,'#100f16');
  g.fillStyle=grad;g.fillRect(0,0,w,h);
}
function bounds(points,pad){
  let x=Infinity,y=x,right=-x,bottom=-x;
  for(const p of points){x=Math.min(p.x,x);y=Math.min(p.y,y);right=Math.max(p.x,right);bottom=Math.max(p.y,bottom);}
  return points.length?{x:x-pad,y:y-pad,w:right-x+pad*2,h:bottom-y+pad*2}:{x:0,y:0,w:1,h:1};
}
const overlaps=(a,b)=>Math.abs(a.x-b.x)*2<a.w+b.w&&Math.abs(a.y-b.y)*2<a.h+b.h;
function model(ctx){
  const records=ctx.records||[], cast=new Map(),byId=new Map(),profile=new Map();
  for(const c of ctx.cast||[])if(HEX.test(c.id))cast.set(c.id,c);
  for(const r of records){
    byId.set(r.id,r);
    if(r.type==='profile')profile.set(r.characters?.[0]||r.id.slice(2),r);
  }
  const region=id=>profile.get(id)?.region||cast.get(id)?.region;
  const org=id=>profile.get(id)?.org||cast.get(id)?.org;
  const sub=(s,links)=>String(s??'').split(/(\{\{\s*[a-f0-9]{12}\s*\}\})/ig).map((t,i)=>{
    if(!(i%2))return links?esc(t):t;
    const id=t.slice(2,-2).trim(), c=cast.get(id);
    return c?(links?btn('char',esc(c.name),id,'','at-link'):c.name):'미등록 인물';
  }).join('');
  const plain=s=>sub(s,false), rich=s=>sub(s,true);
  const who=id=>cast.get(id)?.name||'미등록 인물';
  const desc=id=>{
    const c=cast.get(id);
    return uniq([c?.cls,c?.job,REGIONS[region(id)]?.[0]].filter(Boolean)).join(' · ');
  };
  const pic=id=>{
    const c=cast.get(id);
    return '<span class="at-face" data-face="'+esc(c?.id||'')+'">'+esc(c?.name?.slice(0,1))+(c?.thumb?'<img loading="lazy" alt="" src="'+esc(c.thumb)+'">':'')+'</span>';
  };
  const info=id=>pic(id)+'<span class="at-copy"><b>'+esc(who(id))+'</b><small>'+esc(desc(id))+'</small></span>';
  const row=(id,action='center')=>'<div class="at-person">'+btn('char',info(id),id,'','at-row')+
    (action?btn(action,icon('pin'),id,action==='center'?'이 인물 중심으로 보기':'지도에서 찾기','at-square'):'')+'</div>';
  const rec=r=>btn('record','<span class="at-kind">'+esc(TYPES[r.type]||'기록')+'</span><span>'+esc(plain(r.title))+'</span><i>›</i>',r.id,'','at-row at-record');
  const regionOptions=opt('','모든 지역')+KEYS.map(k=>opt(k,REGIONS[k][0])).join('');
  const orgOptions=opt('','모든 단체')+KEYS.map(k=>opt('o'+k.slice(1),REGIONS[k][4])).join('')+opt('o8','도착청');
  const search=q=>[...cast.values()].filter(c=>!q||clean([c.name,c.cls,c.job,desc(c.id),c.id].join(' ')).includes(q))
    .sort((a,b)=>Number(clean(b.name).startsWith(q))-Number(clean(a.name).startsWith(q)));
  return {records,byId,cast,profile,plain,rich,region,org,who,desc,pic,info,row,rec,search,regionOptions,orgOptions};
}

// Camera, pointer capture, hit testing and the accessible DOM live in the same instance.
const active=new WeakMap();
function mount(container,ctx,mode,component){
  active.get(container)?.();
  const m=model(ctx), isMap=mode==='map';
  const root=document.createElement('div');
  root.className='at-root at-'+mode;
  const findTitle=isMap?'지명·인물·기록 검색':'이름·직업·인물 ID 검색';
  root.innerHTML='<div class="at-head"><div class="at-heading">'+icon(mode)+(isMap?'세계 지도':'인물 관계도')+'</div>'+
    '<div class="at-find">'+icon('search')+'<input type="search" placeholder="'+findTitle+'" aria-label="'+findTitle+'" autocomplete="off"><div class="at-results" hidden></div></div>'+
    '<div class="at-actions"></div></div><div class="at-tools"></div><div class="at-extra"></div>'+
    '<div class="at-body"><div class="at-stage"><canvas tabindex="0" role="group" aria-label="'+
    (isMap?'창세의 바다와 일곱 지역':'인물과 관계선')+'. 방향키로 이동, 더하기와 빼기로 확대 및 축소, Home으로 전체 보기"></canvas>'+
    '<div class="at-tip" hidden></div><div class="at-empty" hidden></div><div class="at-message" role="status" hidden></div>'+
    '<div class="at-zoom">'+btn('out','−','','축소')+btn('fit','100%','','화면에 맞추기')+btn('in','+','','확대')+
    btn('fit',icon('fit'),'','전체 보기')+'</div></div>'+
    '<section class="at-panel" aria-label="선택한 항목" hidden><div class="at-bar"><b></b>'+btn('close',icon('close'),'','상세 닫기','at-square')+'</div><div class="at-scroll"></div></section></div>'+
    '<div class="at-track"></div><div class="at-foot"><b aria-live="polite"></b><span></span></div>';
  container.replaceChildren(root);
  const $=sel=>root.querySelector(sel), canvas=$('canvas'), stage=$('.at-stage'), g=canvas.getContext('2d',{alpha:false});
  const input=$('input'), results=$('.at-results'), tip=$('.at-tip'), pane=$('.at-panel'), message=$('.at-message');
  const abort=new AbortController(), on=(el,ev,fn,o={})=>el.addEventListener(ev,fn,{...o,signal:abort.signal});
  const v={w:0,h:0,z:1,x:0,y:0,min:.04,max:5,auto:true};
  let frame=0,timer=0,dead=false,view,hover=null,press=null,ratio=1,needsFit=true,chosen=-1;
  const pointers=new Map();
  function pos(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function world(p){return {x:(p.x-v.x)/v.z,y:(p.y-v.y)/v.z};}
  function render(){
    if(!frame&&!dead)frame=requestAnimationFrame(paint);
  }
  function fitNow(){
    const b=view.box(),k=Math.min(v.w/b.w,v.h/b.h);
    v.min=Math.min(.5,k*.65); v.z=clamp(k,v.min,view.cap||1.35);
    v.x=v.w/2-(b.x+b.w/2)*v.z;v.y=v.h/2-(b.y+b.h/2)*v.z;needsFit=false;v.auto=true;
  }
  function fit(){needsFit=true;render();}
  function go(x,y,z){
    needsFit=false;v.auto=false;v.z=clamp(z,v.min,v.max);
    v.x=v.w/2-x*v.z;v.y=v.h/2-y*v.z;render();
  }
  function paint(){
    frame=0;
    if(dead||!v.w||!v.h)return;
    if(needsFit)fitNow();
    g.setTransform(ratio,0,0,ratio,0,0);g.save();
    view.paint(g,v,hover);g.restore();
    $('.at-zoom button:nth-child(2)').textContent=Math.round(100*v.z)+'%';
  }
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(window.devicePixelRatio||1,2.5);
    if(!w||!h||(w===v.w&&h===v.h&&ratio===d))return;
    if(v.auto)needsFit=true;
    else {v.x+=(w-v.w)/2;v.y+=(h-v.h)/2;}
    v.w=w;v.h=h;ratio=d;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);render();
  }
  function unhover(){
    if(hover){hover=null;render();}
    tip.hidden=true;canvas.style.cursor='grab';
  }
  function zoom(k,p={x:v.w/2,y:v.h/2}){
    const b=world(p);v.z=clamp(v.z*k,v.min,v.max);v.auto=false;
    v.x=p.x-b.x*v.z;v.y=p.y-b.y*v.z;unhover();render();
  }
  function panel(title,html){
    pane.hidden=!title;
    $('.at-bar b').textContent=title||'';
    const area=$('.at-scroll');area.innerHTML=html||'';area.scrollTop=0;
    unhover();resize();render();
  }
  function status(n,hint){$('.at-foot b').textContent=n;$('.at-foot span').textContent=hint;}
  function toast(t,ms=2800){
    clearTimeout(timer);message.hidden=false;message.textContent=t;timer=setTimeout(()=>message.hidden=true,ms);
  }
  function empty(t){
    const el=$('.at-empty');el.hidden=!t;el.innerHTML=t?esc(t)+btn('reset','필터 초기화','','','at-gold'):'';
  }
  function pressed(k,fn){
    root.querySelectorAll('[data-act="'+k+'"]').forEach(b=>b.setAttribute('aria-pressed',String(fn(b.dataset.v))));
  }
  function dismiss(){results.hidden=true;chosen=-1;}
  function suggest(){
    results.innerHTML=view.search(clean(input.value))||'<div class="at-none">일치하는 결과가 없습니다.</div>';
    results.hidden=false;chosen=-1;results.scrollTop=0;
  }
  function action(a,id,b){
    dismiss();
    switch(a){
      case 'char':return ctx.openChar(id);
      case 'record':return ctx.openRecord(id);
      case 'fit':return fit();
      case 'out':return zoom(.8);
      case 'in':return zoom(1.25);
      default:view.action(a,id,b);
    }
  }
  view=component({root,$,ctx,m,v,on,fit,go,panel,status,empty,pressed,toast,render,input,alive:()=>!dead});
  on(root,'click',e=>{
    const el=e.target.closest('[data-act]');
    if(el&&root.contains(el)){e.stopPropagation();action(el.dataset.act,el.dataset.v,el);}
    else if(!e.target.closest('.at-find'))dismiss();
  });
  on(root,'change',e=>{
    if(e.target.dataset.pick)view.action(e.target.dataset.pick,e.target.value,e.target);
  });
  on(root,'error',e=>{if(e.target.matches?.('.at-face img'))e.target.hidden=true;},{capture:true});
  on(root,'load',e=>{
    const img=e.target;
    if(img.matches?.('.at-face img')&&img.naturalWidth/img.naturalHeight<.88){
      const bell=img.parentElement.dataset.face==='a412acbd0261';
      if(bell)img.style.objectPosition='50% 82%';
      img.style.transform='scale('+(bell?3.5:clamp(img.naturalWidth/(img.naturalHeight*.27),1,2.7))+')';
    }
  },{capture:true});
  on(input,'input',suggest);on(input,'focus',suggest);on(input,'click',()=>{if(results.hidden)suggest();});
  on($('.at-find'),'focusout',e=>{if(!$('.at-find').contains(e.relatedTarget))dismiss();});
  on(input,'keydown',e=>{
    if(e.isComposing)return;
    if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(results.hidden)suggest();
    const options=results.querySelectorAll('button');
    if(!options.length)return;
    if(e.key==='Enter'){options[Math.max(chosen,0)].click();input.blur();return;}
    options[chosen]?.classList.remove('at-chosen');
    chosen=(chosen+(e.key==='ArrowDown'?1:chosen===-1?0:-1)+options.length)%options.length;
    options[chosen].classList.add('at-chosen');options[chosen].scrollIntoView({block:'nearest'});
  });
  on(root,'keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){
      if(!results.hidden){dismiss();input.blur();}
      else if(!pane.hidden)action('close');
      else return;
      e.preventDefault();e.stopPropagation();return;
    }
    if(e.target!==canvas)return;
    const k=e.key;
    if(k==='Home'||k==='0')fit();
    else if(k==='+'||k==='=')zoom(1.25);
    else if(k==='-')zoom(.8);
    else if(k.startsWith('Arrow')){
      v.auto=false;v.x+=(k==='ArrowLeft'?1:k==='ArrowRight'?-1:0)*54;
      v.y+=(k==='ArrowUp'?1:k==='ArrowDown'?-1:0)*54;unhover();render();
    }else return;
    e.preventDefault();e.stopPropagation();
  });
  on(canvas,'wheel',e=>{
    e.preventDefault();if(!press)zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-250,250)*.0016),pos(e));
  },{passive:false});
  function pinch(){
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  on(canvas,'pointerdown',e=>{
    if(e.button!==0||pointers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);dismiss();unhover();canvas.focus({preventScroll:true});
    const p=pos(e);pointers.set(e.pointerId,p);
    if(pointers.size===2){
      if(press?.drag)view.drop?.(press.hit);
      press={pair:pinch()};return;
    }
    const hit=view.hit(p);
    press={p,hit,x:v.x,y:v.y,drag:false,move:false};
    canvas.style.cursor='grabbing';
  });
  on(canvas,'pointermove',e=>{
    const p=pos(e);
    if(press){
      if(!pointers.has(e.pointerId))return;
      pointers.set(e.pointerId,p);
      if(press.pair){
        const prev=press.pair,next=pinch();zoom(next.d/prev.d,prev);
        v.x+=next.x-prev.x;v.y+=next.y-prev.y;press.pair=next;return;
      }
      const dx=p.x-press.p.x,dy=p.y-press.p.y;
      if(!press.move&&Math.hypot(dx,dy)<4)return;
      press.move=true;v.auto=false;
      if(press.hit?.node&&view.drag){
        press.drag=true;view.drag(press.hit,dx/v.z,dy/v.z);
      }else{v.x=press.x+dx;v.y=press.y+dy;}
      render();return;
    }
    if(e.pointerType==='touch')return;
    const next=view.hit(p);
    if(!next){unhover();return;}
    if(hover?.key!==next.key){
      hover=next;tip.innerHTML=next.tip;tip.hidden=!next.tip;canvas.style.cursor='pointer';render();
    }
    tip.style.left=clamp(p.x+16,4,Math.max(4,v.w-tip.offsetWidth-6))+'px';
    tip.style.top=(p.y+tip.offsetHeight+22<v.h?p.y+16:Math.max(4,p.y-tip.offsetHeight-12))+'px';
  });
  function release(e){
    if(!press||!pointers.delete(e.pointerId))return;
    const old=press;press=null;unhover();
    if(pointers.size){
      press={p:pointers.values().next().value,x:v.x,y:v.y,move:true};return;
    }
    if(old.drag)view.drop(old.hit);
    else if(!old.move&&old.hit&&e.type==='pointerup')view.click(old.hit,e);
    render();
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(canvas,ev,release);
  on(canvas,'pointerleave',()=>{if(!press)unhover();});
  const ro=new ResizeObserver(resize);
  function dispose(){
    if(dead)return;
    dead=true;abort.abort();ro.disconnect();cancelAnimationFrame(frame);clearTimeout(timer);
    view.destroy?.();root.remove();if(active.get(container)===dispose)active.delete(container);
  }
  active.set(container,dispose);view.init();resize();ro.observe(stage);
  return dispose;
}

// Deterministic force layout. Swap nearby vertices when doing so reduces crossings,
// then separate portraits and captions. Saved points are manual pins, in world units.
function arrange(ids,edges,m,center,pins,origin={x:0,y:0}){
  const N=ids.length, n=new Map(), groups=new Map(), rand=rng(412);
  for(const id of ids){
    const r=m.region(id)||'r1';
    if(!groups.has(r))groups.set(r,[]);
    const p={id,r,links:[],fixed:!!pins[id]||id===center};
    n.set(id,p);groups.get(r).push(p);
  }
  const list=[...n.values()], pairs=[];
  for(const e of edges){
    const a=n.get(e.a),b=n.get(e.b);
    if(!a||!b||a.links.includes(b))continue;
    a.links.push(b);b.links.push(a);pairs.push([a,b]);
  }
  const scale=Math.sqrt(N)*12;
  for(const [r,group] of groups){
    const [,rx,ry]=REGIONS[r]||REGIONS.r1;
    group.sort((a,b)=>b.links.length-a.links.length);
    group.forEach((p,i)=>{
      const angle=2.4*i+rand()*.35,rad=75*Math.sqrt(i+.1);
      p.hx=(rx-50)*scale*.095;p.hy=(ry-48)*scale*.085;
      p.x=p.hx+rad*Math.cos(angle);p.y=p.hy+rad*Math.sin(angle);
    });
  }
  if(center){
    const order=n.get(center).links;
    order.forEach((p,i)=>{
      const a=TAU*i/order.length-Math.PI/2;
      p.x=175*Math.cos(a);p.y=175*Math.sin(a);
    });
  }
  for(const p of list)if(p.fixed){
    p.x=(pins[p.id]||origin).x-origin.x;p.y=(pins[p.id]||origin).y-origin.y;
  }
  const swap=(a,b)=>{[a.x,b.x]=[b.x,a.x];[a.y,b.y]=[b.y,a.y];};
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  function score(a,b){
    let cost=0;
    for(const p of [a,b])for(const q of p.links){
      if(q===a||q===b)continue;
      cost+=Math.hypot(q.x-p.x,q.y-p.y)/240;
      for(let i=0;i<pairs.length;i++){
        const [u,w]=pairs[i];
        if(Math.max(u.x,w.x)<Math.min(p.x,q.x)||Math.min(u.x,w.x)>Math.max(p.x,q.x))continue;
        if(cross(p,q,u)*cross(p,q,w)<0&&cross(u,w,p)*cross(u,w,q)<0)cost+=2;
      }
    }
    return cost;
  }
  const steps=N>350?80:114;
  for(let t=0;t<steps;t++){
    const cool=1-t/steps;
    for(const p of list){
      const k=center ? .025 : .013;
      p.dx=(p.hx*.5-p.x)*k;p.dy=(p.hy*.5-p.y)*k;
    }
    for(let i=0;i<N;i++){
      const a=list[i];
      for(let j=i+1;j<N;j++){
        const b=list[j],dx=b.x-a.x||.01,dy=b.y-a.y||.01;
        const d=Math.sqrt(dx*dx+dy*dy),f=(Math.min(32,51000/(d*d))+.24*Math.max(0,137-d))/d;
        a.dx-=dx*f;a.dy-=dy*f;b.dx+=dx*f;b.dy+=dy*f;
      }
    }
    for(const [a,b] of pairs){
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.1,Math.hypot(dx,dy));
      const f=.079*(d-169)/d;
      a.dx+=dx*f;a.dy+=dy*f;b.dx-=dx*f;b.dy-=dy*f;
    }
    for(const p of list)if(!p.fixed){
      const f=Math.min(.9,(33*cool+1)/(Math.hypot(p.dx,p.dy)||1));
      p.x+=p.dx*f;p.y+=p.dy*f;
    }
    if(t===steps-32&&pairs.length<950){
      for(const a of list){
        if(a.fixed||!a.links.length)continue;
        let b,nearest=Infinity;
        for(const q of list){
          if(q.fixed||q===a||!q.links.length)continue;
          const distance=(q.x-a.x)**2+(q.y-a.y)**2;
          if(distance<nearest){nearest=distance;b=q;}
        }
        if(!b)continue;
        const before=score(a,b);swap(a,b);
        if(score(a,b)>=before)swap(a,b);
      }
    }
  }
  for(let pass=0;pass<45;pass++){
    let done=true;
    for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){
      const a=list[i],b=list[j];
      if(a.fixed&&b.fixed)continue;
      const dx=b.x-a.x||.01,dy=b.y-a.y||.01,d2=dx*dx+dy*dy;
      if(d2>=128**2)continue;
      const d=Math.sqrt(d2),f=(128.1-d)/d/(a.fixed||b.fixed?1:2);
      if(!a.fixed){a.x-=dx*f;a.y-=dy*f;}
      if(!b.fixed){b.x+=dx*f;b.y+=dy*f;}
      done=false;
    }
    if(done)break;
  }
  return Object.fromEntries(list.map(p=>[p.id,{x:Math.round(p.x+origin.x),y:Math.round(p.y+origin.y)}]));
}
function graphView(ui){
  const {$,ctx,m,v,render,pressed,panel,input,toast}=ui;
  const all=[...m.cast.keys()], pictures=new Map(), pins={}, selectedKinds=new Set();
  const links=m.records.filter(r=>r.type==='relation'&&r.characters?.length>=2)
    .map(r=>({r,a:r.characters[0],b:r.characters[1]}))
    .filter(e=>m.cast.has(e.a)&&m.cast.has(e.b)&&e.a!==e.b);
  for(const id of all){
    const p=ctx.layout?.[id],x=p?.x??p?.[0],y=p?.y??p?.[1];
    if(finite(x)&&finite(y))pins[id]={x,y};
  }
  let center=m.cast.has(ctx.focus)?ctx.focus:'',depth=center?1:0,when='kind',direction='',region='',org='',spoilers=false;
  let shown=[],edges=[],adj=new Map(),positions={},base=null,focused=null,hot=[],wires=[],saving=false,pending=false;
  const marked=new Set();
  for(const id of all){
    const src=m.cast.get(id).thumb;
    if(!src)continue;
    const img=new Image();img.decoding='async';img.onload=render;
    pictures.set(id,img);img.src=src;
  }
  const face=(g,id,x,y,r,active)=>{
    const img=pictures.get(id);
    circle(g,x,y,r,'#3b343d');
    if(img?.naturalWidth){
      const w=img.naturalWidth,h=img.naturalHeight;
      const bell=id==='a412acbd0261';
      const s=Math.min(w,h*(bell ? .16 : w/h<.88 ? .27 : .56));
      const sx=Math.max(0,Math.min(w-s,w*.5-s/2)), sy=bell?h*.27:0;
      g.save();g.beginPath();g.arc(x,y,r,0,TAU);g.clip();
      g.drawImage(img,sx,sy,s,s,x-r,y-r,2*r,2*r);g.restore();
    }else{
      g.font='bold '+Math.round(r*.88)+'px '+SERIF;label(g,m.who(id).slice(0,1),x,y+1,GOLD);
    }
    circle(g,x,y,r,null,active?GOLD:'#17141e',active?2:1.4);
  };
  $('.at-actions').innerHTML='<div class="at-segment">'+['전체','1단계','2단계'].map((t,i)=>
    btn('depth',t,i,i?'중심 인물에서 '+i+'단계까지':'거리 제한 해제')).join('')+'</div>'+
    btn('auto',icon('layout')+'자동 배치','','고정한 위치를 풀고 전체 관계망을 다시 배치합니다')+
    btn('png',icon('save')+'PNG 저장','','필터에 맞는 관계도 전체를 이미지로 저장','at-gold');
  $('.at-tools').innerHTML=pick('region','지역',m.regionOptions)+pick('org','단체',m.orgOptions)+
    pick('direction','관계 방향',opt('','모든 방향')+opt('one','일방 →')+opt('both','쌍방 ↔'))+
    pick('when','관계 시점',opt('past','과거')+opt('kind','현재')+opt('future','미래')+'<optgroup label="장별 관계">'+
      Array.from({length:11},(_,i)=>opt(i,chap(i))).join('')+'</optgroup>')+
    (links.some(e=>e.r.spoiler)?btn('spoilers','숨은 인연','','스포일러로 표시된 관계도 포함'):'')+
    btn('reset',icon('reset')+'초기화','','검색과 필터 초기화','at-plain');
  $('.at-extra').innerHTML='<div class="at-kinds">'+Object.entries(COLORS).map(([k,c])=>
    btn('kind',dot(c)+k,k,k+' 관계 선택 또는 해제','at-chip')).join('')+'</div>';
  function kind(r){
    const k=['past','kind','future'].includes(when)?r[when]:
      +when<(r.chapter??0)?r.past:+when>=(r.endChapter??Infinity)?r.future:r.kind;
    return Object.hasOwn(COLORS,k)?k:Object.hasOwn(COLORS,r.kind)?r.kind:'기타';
  }
  function neighbors(arr){
    const a=new Map(all.map(id=>[id,[]]));
    for(const e of arr){a.get(e.a).push(e);a.get(e.b).push(e);}
    return a;
  }
  function refresh(){
    focused=null;panel();
    const allowed=all.filter(id=>(!region||m.region(id)===region)&&(!org||m.org(id)===org));
    const include=new Set(allowed);
    if(center)include.add(center);
    let chosen=links.filter(({a,b,r})=>include.has(a)&&include.has(b)&&(spoilers||!r.spoiler)&&
      (!direction||!!r.mutual===(direction==='both'))&&(!selectedKinds.size||selectedKinds.has(kind(r))));
    const found=neighbors(chosen);
    let ids=all.filter(id=>include.has(id)&&(id===center||!(direction||selectedKinds.size)||found.get(id).length));
    if(depth&&center){
      const seen=new Set([center]);
      for(let k=0;k<depth;k++)for(const id of [...seen])for(const {a,b} of found.get(id)){seen.add(a);seen.add(b);}
      ids=ids.filter(id=>seen.has(id));chosen=chosen.filter(e=>seen.has(e.a)&&seen.has(e.b));
    }
    edges=chosen;adj=neighbors(edges);
    shown=ids.sort((a,b)=>adj.get(b).length-adj.get(a).length);
    const parallel=new Map();
    for(const e of edges){
      const key=[e.a,e.b].sort().join('/');
      if(!parallel.has(key))parallel.set(key,[]);
      parallel.get(key).push(e);
    }
    for(const group of parallel.values())group.forEach((e,i)=>{
      e.arc=(i-(group.length-1)/2)*54*(e.a<e.b?1:-1);e.k=kind(e.r);
    });
    if(!base)base=arrange(all,links,m,'',pins);
    positions=(depth&&center||shown.length<all.length*.65)?
      arrange(shown,edges,m,depth?center:'',pins,center?base[center]:undefined):{...base};
    if(center)centerPanel();
    input.value=center?m.who(center):'';
    for(const [k,val] of Object.entries({region,org,direction,when}))$('[data-pick="'+k+'"]').value=val;
    pressed('depth',n=>+n===depth);pressed('kind',k=>selectedKinds.has(k));pressed('spoilers',()=>spoilers);
    ui.status('인물 '+shown.length+'명  ·  인연 '+edges.length+'건'+(center?'  ·  중심 '+m.who(center):''),
      '휠로 확대 · 인물을 끌어 배치 · Shift+클릭으로 중심 선택 · 선을 눌러 이야기 읽기');
    ui.empty(!shown.length?'조건에 맞는 인연이 없습니다.':'');
    hot=[];wires=[];ui.fit();
  }
  function centerPanel(){
    const s=adj.get(center)||[];
    panel('중심 인물',m.row(center,'')+btn('uncenter','중심 해제','','','at-wide')+
      '<h4>직접 연결된 인연 <em>'+s.length+'</em></h4>'+
      (s.map(e=>{
        const id=e.a===center?e.b:e.a;
        return btn('edge',m.pic(id)+'<span class="at-copy"><b>'+esc(m.who(id))+'</b><small>'+esc(m.plain(e.r.title))+
          '</small></span><span class="at-kind" style="color:'+COLORS[e.k]+'">'+(e.r.mutual?'↔ ':e.a===center?'→ ':'← ')+e.k+'</span>',e.r.id,'','at-row');
      }).join('')||'<p>이 조건에서 연결된 인연이 없습니다. 필터나 관계 시점을 바꿔 보세요.</p>'));
  }
  function details(e){
    focused=e;
    const {r,a,b,k}=e;
    const distinguish=id=>m.who(id)+(m.who(a)===m.who(b)?' ('+(m.cast.get(id).cls||id.slice(-4))+')':'');
    const view=(from,to,s)=>'<div class="at-view"><b>'+esc(distinguish(from))+' → '+esc(distinguish(to))+'</b><p>'+m.rich(s)+'</p></div>';
    const time=(key,title)=>'<span><small>'+title+'</small><b style="color:'+(COLORS[r[key]]||GOLD)+'">'+esc(r[key]||r.kind)+'</b></span>';
    panel('인연의 기록','<div class="at-eyebrow">'+dot(COLORS[k])+k+' · '+(r.mutual?'쌍방':'일방')+'</div><h3>'+m.rich(r.title)+'</h3>'+
      m.row(a)+m.row(b)+'<div class="at-times">'+time('past','과거')+time('kind',finite(r.chapter)?chap(r.chapter)+'부터':'현재')+
      time('future',finite(r.endChapter)?chap(r.endChapter)+'부터':'미래')+'</div>'+
      view(a,b,r.aView)+view(b,a,r.bView)+'<h4>두 사람의 이야기</h4><p>'+m.rich(r.body)+'</p>'+
      Object.entries(r.details||{}).map(([key,val])=>'<h4>'+esc(key)+'</h4><p>'+m.rich(val)+'</p>').join('')+
      (r.secret?'<details><summary>숨은 이야기 열기 · 스포일러</summary><p>'+m.rich(r.secret)+'</p></details>':'')+
      btn('record','인연 기록 열기 ↗',r.id,'','at-wide at-gold'));
  }
  async function save(){
    if(typeof ctx.saveLayout!=='function')return;
    pending=true;if(saving)return;
    saving=true;
    while(pending){
      pending=false;
      try{await ctx.saveLayout({...pins});if(ui.alive()&&!pending)toast('배치를 저장했습니다.',1500);}
      catch{if(ui.alive())toast('배치를 저장하지 못했습니다. 인물을 다시 끌어 저장해 주세요.',4600);}
    }
    saving=false;
  }
  function draw(g,c,hover,exporting=false){
    const {w,h,x,y,z}=c;
    plate(g,w,h);
    const step=72*z*(z<.32?4:z<.65?2:1);
    g.fillStyle='#cab89925';
    for(let u=x%step;u<w;u+=step)for(let t=y%step;t<h;t+=step)g.fillRect(u,t,1.35,1.35);
    const scale=exporting?z:clamp(z,.56,1.65),far=!exporting&&z<.43;
    const activeEdge=!exporting&&(hover?.edge||(!hover&&focused)),node=!exporting&&hover?.node;
    const highlighted=!!(node||activeEdge);
    marked.clear();
    if(activeEdge){marked.add(activeEdge.a);marked.add(activeEdge.b);}
    if(node){marked.add(node);for(const e of adj.get(node)){marked.add(e.a);marked.add(e.b);}}
    const points=new Map(),hits=[],lines=[],taken=[];
    for(const id of shown){
      const p=positions[id],big=id===center||id===node||id===activeEdge?.a||id===activeEdge?.b;
      const r=far?Math.max(4.2,Math.min(z*39,15))*(big?1.24:1):(big?35:29)*scale;
      const point={x:x+p.x*z,y:y+p.y*z,id,r,big};
      points.set(id,point);
      if(point.x<-100||point.x>w+100||point.y<-100||point.y>h+100)continue;
      hits.push(point);taken.push({...point,w:r*2.25,h:r*2.25});
    }
    for(const e of edges){
      const a=points.get(e.a),b=points.get(e.b);
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
      if(d<3)continue;
      const lit=e===activeEdge||e.a===node||e.b===node;
      let bend=e.arc*z;
      // Route around a portrait directly between the endpoints.
      if(!bend&&d>Math.max(80,230*z)){
        let shift=0;
        for(const q of hits){
          if(q===a||q===b)continue;
          const u=((q.x-a.x)*dx+(q.y-a.y)*dy)/(d*d);
          if(u<.12||u>.88)continue;
          const side=((q.y-a.y)*dx-(q.x-a.x)*dy)/d;
          if(Math.abs(side)<q.r+4){shift=side>=0?-1:1;break;}
        }
        bend=shift*Math.min(d*.2,z*102);
      }
      const mid={x:(a.x+b.x)/2-dy/d*bend,y:(a.y+b.y)/2+dx/d*bend};
      const end=(p)=>{
        const ax=mid.x-p.x,ay=mid.y-p.y,k=(p.r+3*scale)/Math.max(1,Math.hypot(ax,ay));
        return {x:p.x+ax*k,y:p.y+ay*k};
      };
      const s=end(a),t=end(b);
      if([s,t,mid].every(p=>p.x<-50)||[s,t,mid].every(p=>p.x>w+50)||
        [s,t,mid].every(p=>p.y<-50)||[s,t,mid].every(p=>p.y>h+50))continue;
      const at=u=>({x:(1-u)**2*s.x+2*u*(1-u)*mid.x+u*u*t.x,y:(1-u)**2*s.y+2*u*(1-u)*mid.y+u*u*t.y});
      const segs=Array.from({length:bend?13:2},(_,i)=>at(i/(bend?12:1)));
      lines.push({s,t,mid,at,segs,e,lit,d});
    }
    lines.sort((a,b)=>Number(a.lit)-Number(b.lit)||b.d-a.d);
    for(const L of lines){
      const {s,t,mid,e,lit}=L,ink=COLORS[e.k];
      g.globalAlpha=lit ? 1 : highlighted ? .16 : far ? .63 : .88;
      g.beginPath();g.moveTo(s.x,s.y);g.quadraticCurveTo(mid.x,mid.y,t.x,t.y);
      g.lineWidth=lit?Math.max(2.8,3*scale):Math.max(1.1,1.85*scale);g.strokeStyle=ink;g.stroke();
      const arrow=p=>{
        const a=Math.atan2(p.y-mid.y,p.x-mid.x),l=(far?4:9)*scale;
        g.save();g.translate(p.x,p.y);g.rotate(a);g.beginPath();g.moveTo(0,0);
        g.lineTo(-l,-l*.52);g.lineTo(-l*.8,0);g.lineTo(-l,l*.52);g.fillStyle=ink;g.fill();g.restore();
      };
      if(!far||lit){arrow(t);if(e.r.mutual)arrow(s);}
    }
    g.globalAlpha=1;
    const sorted=hits.sort((a,b)=>Number(b.big)-Number(a.big)||Number(marked.has(b.id))-Number(marked.has(a.id)));
    for(const p of sorted){
      const {id,r,big}=p;
      if(far&&!big&&!marked.has(id)&&adj.get(id).length<3)continue;
      const fs=exporting?14*z:clamp(14*scale,far?10:11,24);
      p.font='bold '+fs+'px '+FONT;g.font=p.font;
      const caption=m.who(id),box={x:p.x,y:p.y+r+fs*.65,w:g.measureText(caption).width+fs,h:fs*1.58};
      if(!big&&taken.some(b=>b!==p&&overlaps(b,box)&&b.id!==id))continue;
      p.box=box;taken.push(box);
    }
    for(let i=lines.length-1;i>=0;i--){
      const L=lines[i];
      if((z<.55&&!L.lit&&!exporting)||(highlighted&&!L.lit))continue;
      const fs=Math.max(10,12*scale);
      g.font='bold '+fs+'px '+FONT;
      const caption=L.e.k,wid=g.measureText(caption).width+fs*1.15;
      for(const u of [.5,.36,.64,.24,.76]){
        const box={...L.at(u),w:wid,h:fs*1.55};
        if(taken.some(b=>overlaps(box,b)))continue;
        L.box=box;taken.push(box);
        pill(g,box.x,box.y,box.w,box.h,'#17151e',COLORS[L.e.k]+'99',fs*.5);
        label(g,caption,box.x,box.y,L.e.k==='배신'?'#ee859b':COLORS[L.e.k]);break;
      }
    }
    for(let i=sorted.length-1;i>=0;i--){
      const p=sorted[i],{x,y,r,id,big,box}=p;
      const ink=REGIONS[m.region(id)]?.[3]||'#c4b1a2';
      g.globalAlpha=highlighted&&!marked.has(id) ? .35 : 1;
      if(big){
        const halo=g.createRadialGradient(x,y,r,x,y,r*1.9);
        halo.addColorStop(0,'#ffda7d58');halo.addColorStop(1,'#ffda7d00');
        circle(g,x,y,r*1.9,halo);circle(g,x,y,r+5*scale,null,GOLD,1.25*scale);
      }
      if(r<7&&!big)circle(g,x,y,r,ink,'#211c24',1);
      else{circle(g,x,y,r+1.2*scale,'#1a171e',big?GOLD:ink,1.55*scale);face(g,id,x,y,r,big);}
      if(box){
        pill(g,box.x,box.y,box.w,box.h,big?GOLD:'#16131df2',big?'#ffe6ac':'#68586b');
        g.font=p.font;label(g,m.who(id),box.x,box.y+.4,big?'#211922':'#fff1dc');
      }
    }
    g.globalAlpha=1;
    if(!exporting){hot=hits;wires=lines;}
  }
  function hit(p){
    const onBox=b=>b&&Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.y-b.y)<b.h/2;
    for(const q of hot){
      if(Math.hypot(p.x-q.x,p.y-q.y)<=q.r+3||onBox(q.box)){
        return {node:q.id,key:q.id,origin:positions[q.id],tip:m.info(q.id)+'<small>직접 연결 '+adj.get(q.id).length+'건</small>'};
      }
    }
    let dist=6,best;
    for(const l of wires){
      if(onBox(l.box)){best=l.e;break;}
      for(let i=1;i<l.segs.length;i++){
        const a=l.segs[i-1],b=l.segs[i],dx=b.x-a.x,dy=b.y-a.y;
        const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
        const d=Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
        if(d<dist){dist=d;best=l.e;}
      }
    }
    if(best)return {key:best.r.id,edge:best,tip:dot(COLORS[best.k])+esc(m.who(best.a))+(best.r.mutual?' ↔ ':' → ')+
      esc(m.who(best.b))+' · '+best.k+'<small>'+esc(m.plain(best.r.title))+'</small>'};
  }
  const box=()=>bounds(shown.map(id=>positions[id]),shown.length>90?133:88);
  async function download(button){
    if(!shown.length)return;
    button.disabled=true;toast('초상화를 불러와 관계도를 그리는 중입니다.',10000);
    try{
      await Promise.allSettled(shown.map(id=>pictures.get(id)?.decode()));
      if(!ui.alive())return;
      const b=box(),s=Math.min(2,7600/Math.max(b.w,b.h),Math.sqrt(26000000/(b.w*b.h)));
      const w=Math.max(940,Math.ceil(b.w*s)),h=Math.ceil(b.h*s)+126;
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const g=c.getContext('2d');
      draw(g,{w,h,x:(w-b.w*s)/2-b.x*s,y:74-b.y*s,z:s},null,true);
      g.textAlign='left';g.fillStyle=GOLD;g.font='bold 25px '+SERIF;
      g.fillText('막차에 없는 이름   /   인물 관계도',32,46);
      g.textAlign='right';g.font='17px '+FONT;
      g.fillText($('[data-pick="when"]').selectedOptions[0].textContent+'   ·   '+shown.length+'명   /   '+edges.length+'건',w-32,46);
      Object.entries(COLORS).forEach(([k,col],i)=>{
        g.font='bold 16px '+FONT;label(g,'● '+k,w*(i+.5)/10,h-27,col);
      });
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      if(!blob)throw Error();
      const a=document.createElement('a');a.download='막차에 없는 이름_관계도.png';a.href=URL.createObjectURL(blob);
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);toast('관계도 PNG를 만들었습니다.');
    }catch{toast('PNG를 만들지 못했습니다. 초상화 주소와 저장 권한을 확인해 주세요.',4600);}
    finally{button.disabled=false;}
  }
  function action(k,id,b){
    switch(k){
      case 'png':return download(b);
      case 'close':focused=null;panel();return;
      case 'edge':return details(edges.find(e=>e.r.id===id));
      case 'center':center=id;depth=depth||1;break;
      case 'uncenter':center='';depth=0;break;
      case 'auto':
        // The host replaces the snapshot. An empty object clears all manual pins.
        for(const key of Object.keys(pins))delete pins[key];
        base=null;refresh();save();return;
      case 'kind':if(selectedKinds.has(id))selectedKinds.delete(id);else selectedKinds.add(id);break;
      case 'spoilers':spoilers=!spoilers;break;
      case 'depth':
        depth=+id;if(!depth)center='';
        else if(!center)center=shown[0]||all[0]||'';
        break;
      case 'when':when=id;break;
      case 'region':region=id;break;
      case 'org':org=id;break;
      case 'direction':direction=id;break;
      case 'reset':center=region=org=direction='';depth=0;when='kind';spoilers=false;selectedKinds.clear();break;
      default:return;
    }
    refresh();
  }
  return {init:refresh,action,box,paint:draw,hit,
    click:(h,e)=>h.node?e.shiftKey?action('center',h.node):ctx.openChar(h.node):details(h.edge),
    drag(h,dx,dy){positions[h.node]={x:Math.round(h.origin.x+dx),y:Math.round(h.origin.y+dy)};},
    drop(h){pins[h.node]=base[h.node]=positions[h.node];save();},
    search:q=>m.search(q).map(c=>btn('center',m.info(c.id),c.id,'','at-row')).join(''),
    destroy(){for(const img of pictures.values())img.onload=null;pictures.clear();}
  };
}

// Chart coordinates use a 1200 × 800 sheet. Neighbours share the exact same frontier.
const MW=1200,MH=800;
function makeChart(){
  const random=rng(382402),jitter=()=>random()-.5;
  function fray(points,amount){
    const out=[];
    function subdivide(a,b){
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
      if(d<4){out.push(a);return;}
      const r=jitter()*amount;
      const mid=[(a[0]+b[0])/2-dy*r,(a[1]+b[1])/2+dx*r];
      subdivide(a,mid);subdivide(mid,b);
    }
    for(let i=1;i<points.length;i++)subdivide(points[i-1],points[i]);
    out.push(points.at(-1));return out;
  }
  const path=(points,closed=false)=>{
    const p=new Path2D();
    points.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));
    if(closed)p.closePath();return p;
  };
  const reverse=p=>p.slice().reverse(), coast=pts=>fray(pts,.51),border=pts=>fray(pts,.18);
  const A=[395,251],B=[695,247],C=[803,379],D=[801,513],E=[457,506],F=[383,431],
    K=[713,122],H=[977,349];
  const ab=border([A,[449,231],[520,243],[578,227],[626,249],B]),
    bc=border([B,[734,299],[767,305],[775,350],C]),
    cd=border([C,[785,436],[811,468],D]),
    de=border([D,[729,490],[671,519],[583,489],[546,504],[501,484],E]),
    fa=border([F,[387,382],[422,337],[395,298],A]),
    kb=border([K,[683,169],[705,197],[689,218],B]),
    hc=border([H,[919,359],[855,341],C]);
  const north=coast([A,[341,227],[367,211],[336,177],[362,153],[306,118],[355,111],[388,86],
    [372,56],[431,69],[451,28],[476,50],[535,35],[563,64],[619,43],[647,88],[675,78],K]),
    east=coast([K,[768,130],[801,96],[844,119],[866,93],[909,113],[913,152],[998,158],[980,191],
      [1053,223],[1023,250],[1041,281],[1007,290],[963,281],[919,304],[950,326],H]),
    inlet=coast([H,[1013,368],[1037,396],[1060,370],[1124,417],[1093,429],[1126,470],
      [1096,485],[1154,515],[1123,550],[1086,538],[1063,590],[1023,578],[1011,620],[975,607],
      [933,647],[910,597],[853,567],[877,546],[835,531],D]),
    south=coast([D,[819,546],[779,574],[857,629],[823,646],[833,698],[785,704],[735,754],[696,727],
      [656,757],[639,718],[596,734],[535,694],[543,669],[480,650],[501,611],[463,586],[475,559],E]),
    delta=coast([E,[459,481],[431,494],[416,460],[401,476],F]),
    west=coast([F,[330,442],[304,417],[245,466],[220,441],[176,462],[183,433],[113,413],[135,390],
      [79,364],[117,328],[154,337],[175,309],[130,274],[155,253],[191,260],[205,203],[254,229],
      [296,204],[274,243],[310,264],[349,241],A]);
  const areas={
    r1:path([...ab,...bc,...cd,...de,...delta,...fa],true),
    r2:path([...east,...hc,...reverse(bc),...reverse(kb)],true),
    r3:new Path2D(),
    r4:path([...north,...kb,...reverse(ab)],true),
    r5:path([...south,...reverse(de)],true),
    r6:path([...west,...reverse(fa)],true),
    r7:path([...inlet,...reverse(cd),...reverse(hc)],true)
  };
  const land=path([...north,...east,...inlet,...south,...delta,...west],true);
  const islands=[[228,584,61,48],[169,624,38,21],[270,679,34,31],[116,683,40,15],
    [315,559,32,28],[362,633,28,39],[99,548,25,39],[221,730,19,12],[395,700,16,12],
    [141,584,14,10],[198,509,20,11],[332,718,19,12],[271,511,13,8],[77,618,9,6]];
  for(const [cx,cy,w,h] of islands){
    const poly=Array.from({length:18},(_,i)=>{
      const a=TAU*i/18,r=.8+random()*.48;
      return [cx+Math.cos(a)*w*r+Math.sin(a)*h*.26,cy+Math.sin(a)*h*r];
    });
    areas.r3.addPath(path(coast([...poly,poly[0]]),true));
  }
  land.addPath(areas.r3);
  for(const [x,y,s] of [[311,155,11],[287,108,6],[111,290,10],[230,172,7],[1022,136,11],
    [1095,253,12],[1053,318,7],[1134,606,12],[879,699,10],[802,750,6],[55,390,8],[421,535,8]]){
    const p=path(coast([[x-s,y],[x,y-s*.8],[x+s,y],[x+s*.3,y+s],[x-s,y]]),true);land.addPath(p);
  }
  const borders=[ab,bc,cd,de,fa,kb,hc].map(p=>path(p));
  const seaBorder=new Path2D('M46 551 Q55 488 150 491 T345 485 Q435 529 423 648 T339 749 Q212 783 99 728 T46 551');
  const sheet=document.createElement('canvas'),dpi=2.5;
  sheet.width=MW*dpi;sheet.height=MH*dpi;
  const g=sheet.getContext('2d',{alpha:false});g.scale(dpi,dpi);
  const stroke=(p,c,w)=>{g.lineWidth=w;g.strokeStyle=c;g.stroke(p);};
  const fill=(p,c)=>{g.fillStyle=c;g.fill(p);};
  g.lineJoin='round';g.lineCap='round';
  const water=g.createRadialGradient(555,396,120,600,400,740);
  water.addColorStop(0,'#224756');water.addColorStop(.65,'#122f40');water.addColorStop(1,'#0c1d2d');
  g.fillStyle=water;g.fillRect(0,0,MW,MH);
  for(let i=0;i<2700;i++){
    const x=random()*MW,y=random()*MH,s=2+random()*9;
    line(g,[[x-s,y+1],[x,y],[x+s,y+.6]],i%4?'#a2e5ea12':'#9bcfd428',.55);
  }
  for(let i=0;i<31;i++){
    const x=random()*MW,y=random()*MH;
    for(let j=-1;j<=1;j++){
      const p=new Path2D();p.moveTo(x-11,y+3.4*j);
      p.bezierCurveTo(x-6,y+3.4*j-5,x+3,y+3.4*j+4,x+11,y+3.4*j-1);stroke(p,'#8fced747',.85);
    }
  }
  g.setLineDash([2,5]);
  for(let x=60;x<MW;x+=90)line(g,[[x,0],[x,MH]],'#b5d9d421',.7);
  for(let y=40;y<MH;y+=90)line(g,[[0,y],[MW,y]],'#b5d9d421',.7);
  g.setLineDash([]);
  for(const width of [48,31,18,9]){
    stroke(land,'#68bfbe10',width);stroke(land,'#afd6bc30',width*.99);stroke(land,'#12354473',width-1.2);
  }
  stroke(land,'#98cdc394',5);stroke(land,'#f2d79f',2.7);
  fill(land,'#485346');
  const washes={r1:['#778154','#484d40'],r2:['#738591','#3d5060'],r3:['#719477','#376963'],
    r4:['#b5cacf','#547482'],r5:['#bb8951','#775338'],r6:['#846c69','#584953'],r7:['#7c769a','#514866']};
  for(const k of KEYS){
    const [,rx,ry]=REGIONS[k],x=rx*12,y=ry*8;
    const wash=g.createRadialGradient(x,y,5,x,y,k==='r3'?155:246);
    wash.addColorStop(0,washes[k][0]);wash.addColorStop(1,washes[k][1]);fill(areas[k],wash);
  }
  g.save();g.clip(land);
  for(let i=0;i<950;i++){
    const x=random()*MW,y=random()*MH,r=8+random()*68;
    const brush=g.createRadialGradient(x,y,0,x,y,r);
    brush.addColorStop(0,i%2?'#f9e6b619':'#101e3035');brush.addColorStop(1,'#26393700');circle(g,x,y,r,brush);
  }
  stroke(land,'#15272730',19);stroke(land,'#17263449',8);stroke(land,'#eadaaf85',2);
  for(let i=0;i<32000;i++){
    const x=random()*MW,y=random()*MH;
    g.fillStyle=i%2?'#fff5cf26':'#06121829';g.fillRect(x,y,random()*2+.2,.6);
  }
  // Folded ridges, glacier heads and shadow hatching.
  const ridges=[
    [[365,139],[413,122],[469,88],[526,76],[592,103],[655,100]],
    [[406,186],[467,188],[513,168],[561,173],[628,142],[667,184]],
    [[716,162],[750,205],[794,216],[828,189],[863,149],[901,150]],
    [[202,261],[241,251],[290,285],[339,293],[375,270]],
    [[338,401],[401,389],[450,348],[494,319]],
    [[593,282],[636,299],[684,288],[728,333]],
    [[587,538],[642,556],[706,540],[747,559],[779,597]],
    [[848,424],[892,407],[940,418],[989,399],[1052,429]],
    [[881,554],[936,543],[973,572],[1008,563]],
    [[183,584],[208,565],[229,567],[256,580]]
  ];
  for(const ridge of ridges){
    const snow=ridge[0][1]<225,base=ridge[0][1]>500 ? .67 : 1;
    line(g,ridge,'#17243333',16);
    const peaks=[];
    for(let j=1;j<ridge.length;j++){
      const [x,y]=ridge[j-1],[u,v]=ridge[j],d=Math.hypot(u-x,v-y);
      for(let i=0;i<d;i+=11+random()*10)peaks.push([x+(u-x)*i/d,y+(v-y)*i/d+jitter()*15,(13+random()*24)*base]);
    }
    for(const [x,y,h] of peaks.sort((a,b)=>a[1]-b[1])){
      g.save();g.translate(x,y);g.scale(h,h);
      fill(new Path2D('M-1 0L-.52-.44 -.33-.51 0-1 .45-.49 .53-.32 1.08 .05 .09-.08Z'),'#25374599');
      fill(new Path2D('M-1 0L-.52-.44 -.33-.51 0-1 .05-.52 -.16-.34 -.08-.19Z'),snow?'#d9e2dcce':'#d3bd91ae');
      line(g,[[-1,0],[-.51,-.44],[-.33,-.51],[0,-1],[.46,-.49],[.53,-.32],[1.08,.05]],'#243242c7',.035);
      for(let i=1;i<=5;i++)line(g,[[.09*i,-.74+.107*i],[.12+.105*i,-.34+.052*i]],'#d4ceb359',.029);
      if(snow)fill(new Path2D('M-.3-.57 0-1 .35-.61 .15-.67 .06-.51 -.03-.73Z'),'#fff4db');
      g.restore();
    }
  }
  for(const [cx,cy,wide,tall] of [[299,345,65,26],[216,393,34,28],[466,293,54,27],[495,426,41,27],
    [696,417,60,34],[775,260,38,29],[875,303,47,26],[930,195,49,23],[690,190,32,18],
    [980,470,54,32],[1060,531,33,26],[845,493,20,40],[417,216,27,12],[231,606,29,12],[311,561,15,15]]){
    const trees=[];
    for(let i=0;i<wide*tall/12;i++){
      const a=random()*TAU,r=Math.sqrt(random());trees.push([cx+Math.cos(a)*wide*r,cy+Math.sin(a)*tall*r,3+random()*7]);
    }
    for(const [x,y,h] of trees.sort((a,b)=>a[1]-b[1])){
      const r=h*.36;
      line(g,[[x,y-3],[x,y+1]],'#192e30',.8);
      fill(path([[x-r,y-1],[x,y-h],[x+r,y-1]],true),'#193c36ce');
      line(g,[[x-r,y-1],[x,y-h]],'#bac49089',.9);
    }
  }
  for(let i=0;i<86;i++){
    const x=494+random()*311,y=581+random()*153;
    const dune=new Path2D();dune.moveTo(x-13,y+1);dune.quadraticCurveTo(x-5,y-1,x+2,y-6);dune.lineTo(x+13,y);
    fill(dune,'#54331f49');stroke(dune,'#efd29279',.9);
  }
  for(const s of [
    'M544 168 C566 210 517 226 549 268 S519 344 558 375 S526 439 427 479',
    'M688 306 C640 334 632 326 588 366 Q573 383 545 357',
    'M786 204 C779 244 839 241 841 269 S903 291 960 298',
    'M325 289 C342 326 291 317 296 363 S227 397 184 446',
    'M737 563 Q663 558 665 602 T620 656 Q614 696 548 701',
    'M898 416 C928 432 878 487 951 508 S986 567 1051 606',
    'M447 118 Q419 146 394 138 T329 126'
  ]){
    const p=new Path2D(s);stroke(p,'#e9d8a27a',5);stroke(p,'#214454',3.6);stroke(p,'#74b1b7',1.1);
  }
  g.restore();
  const ctx=document.createElement('canvas').getContext('2d');
  return {sheet,areas,borders,seaBorder,contains:(k,x,y)=>ctx.isPointInPath(areas[k],x,y)};
}
function compass(g,x,y,r){
  g.save();g.translate(x,y);
  for(const f of [.62,.69,.92])circle(g,0,0,r*f,null,'#e0c58988',.75);
  for(let i=0;i<32;i++){
    g.rotate(TAU/32);line(g,[[0,-r*.69],[0,-r*(i%4?.76:.88)]],'#dfca9d99',.8);
  }
  for(let i=0;i<8;i++){
    const d=r*(i%2?.64:1),w=r*(i%2?.08:.14);
    const arrow=new Path2D();arrow.moveTo(0,-d);arrow.lineTo(-w,-w);arrow.lineTo(0,0);arrow.lineTo(w,-w);arrow.closePath();
    g.fillStyle='#1a2e38';g.fill(arrow);g.strokeStyle='#ddbf83';g.stroke(arrow);
    g.fillStyle=i%2?'#94835f':'#f2d394';g.fill(new Path2D('M0 0 L0 '+(-d)+' L'+(-w)+' '+(-w)+' Z'));g.rotate(TAU/8);
  }
  circle(g,0,0,r*.106,'#dfbd7a','#19202c',1.5);
  g.font='bold 14px '+SERIF;label(g,'북',0,-r-13,'#e7d2a2');g.restore();
}

const ROUTE=[
  ['r1','마지막 열차'],['r1','중복표'],['r2','백탑의 유리 단추'],['r3','귀항'],
  ['r4','두 번 지난 한 시간'],['r5','우물과 계약'],['r1','옥상과 신호'],
  ['r6','사라진 극장'],['r2','밤재판'],['r7','여울 마지막 역'],['r1','후일담']
];
const SITES={
  city:['도시','#ffe0a2','M-7 6V-3H-4V-6L0-9 4-6V-3H7V6ZM-2 6V1H2V6M0-6V-3'],
  village:['마을','#abd59c','M-8 0 0-7 8 0M-6-1V6H6V-1M-1 6V2H2V6'],
  dungeon:['던전','#e2a486','M-8 6-6-3-2-7H3L7-2 8 6H3L2 0 0-2-2 0-3 6Z'],
  ruin:['유적','#d1b1f0','M-8-4 0-8 8-4ZM-6-1V5M0-1V5M6-1V5M-8 7H8'],
  monster:['마물','#f48587','M-8-7-6 1 0 7 6 1 8-7 3-3H-3ZM-4 0-2 1M4 0 2 1'],
  war:['전쟁터','#edb572','M-6 8V-8C-2-11 2-3 7-7V1C2 5-1-3-6 0M-9 8H-3']
};
const siteNames=Object.keys(SITES);
const siteRE={city:/수도|도시|시가지|항구|중심지/,village:/마을|촌락|취락|어촌/,dungeon:/던전|미궁|지하굴|동굴/,
  ruin:/유적|폐허|유구/,monster:/몬스터|마물|괴물|서식지|괴수/,war:/전쟁|전장|격전지|전투지|전적지|전흔/};
const siteType=title=>siteNames.find(k=>siteRE[k].test(title));
// The cartographic index contains labels and placement only. Descriptions are read
// from the regional entry so that edits and the book's visibility rules are respected.
const atlasIndex={
  r1:['가락지 중앙역','달맞이 체육관','','반송 지하도','','표 먹는 개찰새',''],
  r2:['설백정','동문 공방','','지하 법정','','유리 문지기',''],
  r3:['솔머리','풍차 조선소','집배 장터','썰물 우체국','밀물성 왕좌 계단','닻어미',''],
  r4:['솔귀','유리 관측소','고갯마을','두 겹 성문','','되걷는 설객',''],
  r5:['아홉그늘','계약 장터','수레 마을','마른 샘 지하','옛 둑','갈증 서기',''],
  r6:['막내림 구역','야시장 경매장','','없는 극장','옛 대극장','낙찰왕',''],
  r7:['물목','들물구','','마지막 역','왕궁 터','한 사람의 종점','귀로전쟁 폐선 구간']
};
function cartography(m){
  const records=m.records.filter(r=>!r.spoiler);
  const regions={},places=[],route=[],notes=Object.values(SITES).map(a=>new Path2D(a[2]));
  const tags=Object.fromEntries(KEYS.map(k=>[k,new Set([REGIONS[k][0],['이음시','백탑','다솔','설령','사하','연루','여울국'][+k.slice(1)-1]])]));
  for(const k of KEYS)tags[k].add(atlasIndex[k][0]);
  const named=s=>KEYS.filter(k=>[...tags[k]].some(t=>clean(s).includes(clean(t))));
  const ids=a=>uniq(a.filter(id=>m.cast.has(id)));
  for(const k of KEYS){
    const [name,x,y,ink]=REGIONS[k],r=records.find(r=>r.id===k&&r.type==='region')||
      records.find(r=>r.type==='region'&&r.region===k);
    const region={key:k,name,ink,k,r,capital:atlasIndex[k][0],kind:'capital',x:clamp(finite(r?.x)?r.x:x,0,100)*12,
      y:clamp(finite(r?.y)?r.y:y,0,100)*8,people:[],born:[],active:[],sites:[],records:[]};
    regions[k]=region;places.push(region);
    if(r?.title)tags[k].add(r.title);
  }
  for(const r of records){
    const k=r.region||((r.type==='org'&&/^o[1-8]$/.test(r.id))?'r'+(r.id==='o8'?1:r.id[1]):'')||
      (r.type==='main'?ROUTE[r.chapter]?.[0]:'');
    if(!regions[k]||r===regions[k].r)continue;
    regions[k].records.push(r);
  }
  for(const [id,c] of m.cast){
    const p=m.profile.get(id),k=m.region(id);
    if(regions[k])regions[k].people.push(id);
    const locs=regex=>Object.entries(p?.details||{}).filter(([key])=>regex.test(key)).map(([,v])=>v);
    const origins=[p?.birthRegion,c.birthRegion,p?.birthPlace,...locs(/출생지|출생 지역|출신|태어난 곳|태어난 마을|고향/)].flat().filter(Boolean);
    const keys=uniq([...origins.filter(t=>regions[t]),...origins.flatMap(named)]);
    for(const t of keys.length?keys:[k])if(regions[t])regions[t].born.push(id);
    const act=[p?.activeRegion,p?.activeRegions,c.activeRegion,...locs(/활동지|활동 지역|활동 무대|주요 거점|현재 거주지/)].flat().filter(Boolean);
    for(const t of uniq([...act.filter(v=>regions[v]),...act.flatMap(named)]))regions[t].active.push(id);
  }
  const anchors={
    r1:[[497,316],[705,433],[502,394],[653,292],[461,430],[704,360]],
    r2:[[811,181],[947,225],[801,278],[896,287],[880,158],[751,206]],
    r3:[[171,620],[315,559],[270,678],[362,632],[100,545],[222,729]],
    r4:[[559,97],[436,181],[642,151],[388,127],[584,176],[509,211]],
    r5:[[731,570],[592,618],[772,659],[572,558],[623,700],[682,540]],
    r6:[[331,359],[213,399],[169,349],[257,261],[299,406],[360,300]],
    r7:[[974,425],[1054,557],[1094,461],[942,569],[855,426],[881,480]]
  };
  function site(k,kind,name,body,r,x,y,annotation=false){
    const a=regions[k],idx=siteNames.indexOf(kind);
    if(!a||!name||idx<0)return;
    if(a.sites.some(s=>s.name===name))return;
    if(!finite(x)||!finite(y))[x,y]=anchors[k][idx];
    if(Math.hypot(x-a.x,y-a.y)<32&&kind==='city')return;
    const count=a.sites.filter(s=>s.kind===kind).length;
    if(count){x+=Math.cos(count*2.4)*33;y+=Math.sin(count*2.4)*33;}
    const pt={k,kind,x,y,name,body,r,annotation,ink:SITES[kind][1],glyph:notes[idx],key:k+'-'+a.sites.length};
    a.sites.push(pt);places.push(pt);
  }
  for(const a of Object.values(regions)){
    const k=a.k;
    a.active=ids([...a.active,...a.records.filter(r=>!['profile','relation','voice'].includes(r.type)).flatMap(r=>r.characters||[])]);
    const details=Object.entries(a.r?.details||{}).filter(([,v])=>typeof v==='string'&&v.trim());
    const text=re=>details.find(([key])=>re.test(key))?.[1]||'';
    const facts=[text(/주요.?시설/),text(/인구|주요.?시설/),text(/던전/),
      text(/시설/),text(/우두머리|마물|몬스터/),text(/전쟁|전적지/)];
    if(k==='r3'||k==='r7')facts[1]=a.r?.body;
    if(k==='r4')facts[1]=text(/통치/);
    if(k==='r5')facts[3]=text(/기후/);
    if(k==='r7')facts[3]=a.r?.body;
    if(k==='r7')facts[5]=records.find(r=>r.type==='event'&&r.year===382&&r.region===k)?.body;
    for(const [key,val] of details){
      const kind=siteType(key);
      if(!kind||/인구|던전.?과.?우두머리/.test(key))continue;
      const name=m.plain(val).split(/[|｜—–:：·,，。\n(（]/)[0].trim();
      const short=name.length<18&&!/[다요]$/.test(name)&&!name.includes('.');
      if(kind==='city'&&/수도|중심지/.test(key)){if(short)a.capital=name;continue;}
      if(short)site(k,kind,name,val,a.r);
    }
    const notes={
      'r1-dungeon':'반송 지하도에서는 군중이 흩어질 때마다 출구가 달라진다.',
      'r3-village':'거대한 집배가 닻을 내리면 바다 위에 학교와 장터가 펼쳐진다.',
      'r4-monster':'앞서 지나간 사람의 걸음을 뒤따라 두 겹 성문에 나타난다.',
      'r5-village':'계절을 따라 움직이는 마을이다. 가장 오래 머문 샘 하나에서만 주민 수를 센다.',
      'r6-city':'팔린 물건이 떠나도 그 그림자는 하루 동안 경매장에 남는다.',
      'r7-ruin':'옛 왕궁 자리에서는 이제 햇양파를 판다.',
      'r7-war':'회력 382년 귀로전쟁 때 귀환선 망이 닫혔다. 여울의 귀착 기록이 담보로 넘어간 해다.'
    };
    for(let i=0;i<siteNames.length;i++){
      const kind=siteNames[i],name=atlasIndex[k][i+1],note=notes[k+'-'+kind];
      if(!name||a.sites.some(s=>s.kind===kind))continue;
      if(facts[i]||note)site(k,kind,name,facts[i]||note,a.r,undefined,undefined,!facts[i]);
    }
    for(const r of a.records){
      if(['profile','personal','voice','relation','promotion'].includes(r.type))continue;
      const kind=siteType(r.category)||siteType(r.title);
      if(!kind)continue;
      if(!a.sites.some(s=>s.kind===kind)||finite(r.x)&&finite(r.y)){
        site(k,kind,m.plain(r.title),r.body,r,finite(r.x)?r.x*12:null,finite(r.y)?r.y*8:null);
      }
    }
  }
  ROUTE.forEach(([k,title],n)=>{
    const r=records.find(r=>r.type==='main'&&r.chapter===n);
    const region=regions[r?.region]||regions[k];
    route.push({n,r,title:r?m.plain(r.title):title,k:region.k,x:region.x,y:region.y});
  });
  return {records,regions,places,route};
}
function mapView(ui){
  const {m,$,v,panel,pressed,render,input}=ui;
  const {regions,places,route}=cartography(m),chart=makeChart();
  const countries=Object.values(regions),hidden=new Set(),hits=[];
  const layers={border:true,places:true,names:true,route:true};
  let population='',selected=null,chapter=-1,person='',group='';
  const typeName=s=>s.kind==='capital'?'중심 도시':SITES[s.kind][0];
  const stepName=n=>chap(n)+' · '+route[n].title;
  const slot=(key,label)=>btn('layer',label,key,'','at-toggle');
  $('.at-actions').innerHTML=pick('country','지역 찾아가기',opt('','지역 찾아가기')+KEYS.map(k=>opt(k,REGIONS[k][0])).join(''))+
    btn('reset',icon('reset')+'전체 지도');
  $('.at-tools').innerHTML='<div class="at-segment">'+slot('border','국경')+slot('names','지명')+slot('places','명소')+slot('route','본편 경로')+'</div>'+
    '<div class="at-segment">'+btn('people','출신지','born','출신지별 인물 수')+btn('people','활동지','active','활동지별 인물 수')+'</div>'+
    btn('legend',icon('layers')+'범례','','명소 종류별 표시 설정','at-plain');
  $('.at-extra').innerHTML='<div class="at-kinds" hidden>'+siteNames.map(k=>btn('site',dot(SITES[k][1])+SITES[k][0],k,'','at-chip')).join('')+'</div>';
  $('.at-track').innerHTML='<span>본편 여정</span><div>'+route.map(s=>btn('step',chap(s.n),s.n,stepName(s.n),'at-step')).join('')+'</div>';
  function sync(){
    pressed('layer',k=>layers[k]);pressed('people',k=>population===k);pressed('site',k=>!hidden.has(k));
    pressed('step',n=>+n===chapter);pressed('legend',()=>!$('.at-kinds').hidden);
    $('.at-track').hidden=!layers.route;
    $('[data-pick="country"]').value=selected?.k||'';
    const total=places.filter(p=>p.kind!=='capital'&&layers.places&&!hidden.has(p.kind)).length;
    ui.status(chapter>=0?date(chapter)+'  ·  '+stepName(chapter):'일곱 지역  ·  명소 '+total+'곳',
      population==='born'?'출신지 기록을 우선하고 기록이 없으면 인물의 등록 지역을 사용합니다.':
      population==='active'?'지역별 사건과 활동 기록에 등장한 인물입니다. 여러 지역에 표시될 수 있습니다.':
      '휠로 확대 · 지도를 끌어 이동 · 지명이나 여정의 장을 선택하면 관련 기록이 열립니다.');
    render();
  }
  const list=(rows,empty)=>rows.length?rows.map(m.rec).join(''):'<p>'+empty+'</p>';
  const personList=ids=>ids.length?ids.map(id=>m.row(id,'locate')).join(''):'<p>이 지역에 연결된 인물이 없습니다.</p>';
  const placeRow=p=>btn('place',dot(p.ink)+'<span class="at-copy"><b>'+esc(p.name)+'</b><small>'+
    esc(REGIONS[p.k][0])+' · '+typeName(p)+'</small></span><i>›</i>',p.key,'','at-row');
  function regionPanel(){
    const s=selected,a=regions[s.k],atCapital=a===s,rs=a.records;
    const step=route[chapter];
    const involved=s.r&&s.r!==a.r?s.r.characters||[]:[];
    const match=r=>!atCapital&&(r===s.r||[r.title,r.body,...Object.values(r.details||{})].some(t=>String(t).includes(s.name)));
    const tied=rs.filter(match), people=uniq([...involved,...tied.flatMap(r=>r.characters||[])]).filter(id=>m.cast.has(id));
    const hasChars=id=>!person||id===person;
    const peopleRows=ids=>personList(ids.filter(hasChars));
    const filter=items=>items.filter(r=>!person||r.characters?.includes(person));
    const categories=[
      ['home','지역',null],['people','거주',a.people],['born','출신',a.born],['active','활동',a.active],
      ['quest','의뢰',rs.filter(r=>r.type==='quest')],['event','사건',rs.filter(r=>r.type==='event')],
      ['story','이야기',rs.filter(r=>['main','sub','personal','promotion','clue','villain','world'].includes(r.type))]
    ];
    const title=step?stepName(chapter):s.name;
    let html='<div class="at-eyebrow">'+dot(a.ink)+esc(a.name)+' · '+(step?date(chapter):typeName(s))+'</div>'+
      '<h3>'+esc(title)+'</h3>';
    if(step){
      html+=(step.r?'<p>'+m.rich(step.r.body)+'</p>'+btn('record','본편 열기 ↗',step.r.id,'','at-wide at-gold'):'')+
        '<div class="at-next">'+(chapter>0?btn('step','‹ '+chap(chapter-1),chapter-1):'')+
        (chapter<10?btn('step',chap(chapter+1)+' ›',chapter+1):'')+'</div>';
      if(step.r?.characters?.length)html+='<h4>이 장에 등장하는 인물</h4>'+personList(uniq(step.r.characters).filter(id=>m.cast.has(id)));
    }else if(!atCapital){
      html+=(s.annotation?'<small>지도 주석</small>':'')+'<p>'+m.rich(s.body)+'</p>';
      if(s.r&&s.r!==a.r)html+=m.rec(s.r);
      if(people.length)html+='<h4>연관 인물</h4>'+personList(people);
      if(tied.some(r=>r!==s.r))html+='<h4>이곳의 기록</h4>'+tied.filter(r=>r!==s.r).map(m.rec).join('');
    }
    if(!atCapital||step)html+=btn('place',esc(a.name)+' 전체 보기',a.k,'','at-wide');
    if(person)html+='<h4>선택한 인물</h4>'+m.row(person,'')+btn('clearPerson','모든 인물 보기','','','at-wide');
    html+='<div class="at-tabs">'+categories.map(([k,t,rows])=>btn('group',t+(rows?' '+rows.length:''),k)).join('')+'</div>';
    const rows=categories.find(c=>c[0]===group)?.[2];
    if(!rows){
      if(a.capital)html+='<h4>중심지 · '+esc(a.capital)+'</h4>';
      if(a.r)html+='<p>'+m.rich(a.r.body)+'</p>'+m.rec(a.r);
      html+=rs.filter(r=>r.type==='org').map(m.rec).join('');
      if(a.sites.length)html+='<h4>지역의 명소</h4>'+a.sites.map(placeRow).join('');
      const stops=route.filter(t=>t.k===a.k);
      if(stops.length)html+='<h4>본편 경유지</h4>'+stops.map(t=>btn('step',esc(stepName(t.n)),t.n,'','at-row')).join('');
    }else if(['people','born','active'].includes(group)){
      html+='<p>'+({people:'인물 정보에 이 지역이 등록된 주민입니다.',born:'출신지 정보가 없으면 등록 지역을 기준으로 표시합니다.',
        active:'이 지역에서 활동하거나 관련 기록에 등장한 인물입니다.'})[group]+'</p>'+peopleRows(rows);
    }else{
      const sorted=filter(rows).sort((a,b)=>Number(match(b))-Number(match(a))||(a.year||0)-(b.year||0)||(a.chapter||0)-(b.chapter||0));
      html+=list(sorted,'해당 조건에 맞는 기록이 없습니다.');
    }
    panel('지역 탐방',html);pressed('group',key=>key===(group||'home'));
  }
  function choose(s,n=-1,character='',tab=''){
    if(!s)return;
    selected=s;chapter=n;person=character;group=tab||population||'home';
    if(s.kind!=='capital'){layers.places=true;hidden.delete(s.kind);}
    input.value=character?m.who(character):'';
    if(n>=0)layers.route=true;
    regionPanel();sync();
    const target=clamp(Math.min(v.w/430,v.h/340),.65,1.65);
    if(n>0){
      const prev=route[n-1],b=bounds([prev,s],100);
      ui.go(b.x+b.w/2,b.y+b.h/2,Math.min(target,v.w/b.w,v.h/b.h));
    }else ui.go(s.x,s.y,target);
  }
  function locate(id){
    const options=countries.filter(a=>a.active.includes(id));
    const born=countries.find(a=>a.born.includes(id)),home=regions[m.region(id)];
    const dest=population==='active'&&options.length?options[0]:born||home||options[0];
    if(!dest){ui.ctx.openChar(id);return;}
    population=dest===born?'born':dest===home?'':'active';
    choose(dest,-1,id,population||'people');
    const link=(a,t)=>btn('follow',dot(a.ink)+t+' · '+esc(a.name),a.k,'','at-row');
    panel('인물의 발자취',m.row(id,'')+
      (born?'<h4>출신지</h4>'+link(born,'출신'):'')+(home?'<h4>등록 지역</h4>'+link(home,'거주'):'')+
      (options.length?'<h4>활동지</h4>'+options.map(a=>link(a,'활동')).join(''):'')+
      '<h4>관련 기록</h4>'+list(m.records.filter(r=>r.characters?.includes(id)&&['main','sub','personal','event','quest','profile'].includes(r.type)),
        '연결된 기록이 없습니다.'));
  }
  function clear(){
    selected=null;chapter=-1;person=group=input.value='';panel();sync();
  }
  function action(k,id){
    switch(k){
      case 'reset':
        hidden.clear();population='';for(const key of Object.keys(layers))layers[key]=true;
        $('.at-kinds').hidden=true;clear();ui.fit();return;
      case 'close':clear();ui.fit();return;
      case 'group':group=id;regionPanel();return;
      case 'clearPerson':person='';input.value='';regionPanel();sync();return;
      case 'locate':locate(id);return;
      case 'follow':choose(regions[id],-1,person,'story');return;
      case 'country':if(id)choose(regions[id]);else{clear();ui.fit();}return;
      case 'step':choose(regions[route[+id].k],+id,'','home');return;
      case 'place':choose(places.find(p=>p.key===id));return;
      case 'layer':
        layers[id]=!layers[id];
        if(id==='route'&&!layers.route&&chapter>=0){chapter=-1;regionPanel();}
        break;
      case 'people':population=population===id?'':id;
        if(selected){group=population||'home';regionPanel();}break;
      case 'legend':$('.at-kinds').hidden=!$('.at-kinds').hidden;break;
      case 'site':
        layers.places=true;if(hidden.has(id))hidden.delete(id);else hidden.add(id);break;
      default:return;
    }
    sync();
  }
  function search(q){
    const loc=places.filter(p=>!q||clean([p.name,REGIONS[p.k][0],p.capital,typeName(p),p.r?.title,p.body].join(' ')).includes(q));
    const chars=q?m.search(q):[];
    const rs=q?m.records.filter(r=>r.type!=='profile'&&r.type!=='region'&&clean(m.plain(r.title)).includes(q)):[];
    return loc.map(placeRow).join('')+chars.map(c=>btn('locate',m.info(c.id),c.id,'','at-row')).join('')+rs.map(m.rec).join('');
  }
  function draw(g,c,hover){
    const {x,y,z,w,h}=c,scale=clamp(z,.75,1.32),taken=[];
    const local=p=>({x:x+p.x*z,y:y+p.y*z});
    hits.length=0;
    const ocean=g.createLinearGradient(0,0,w,0);
    ocean.addColorStop(0,'#0c1a28');ocean.addColorStop(.5,'#183444');ocean.addColorStop(1,'#0c1a28');
    g.fillStyle=ocean;g.fillRect(0,0,w,h);
    g.save();g.translate(x,y);g.scale(z,z);
    g.drawImage(chart.sheet,0,0,MW,MH);
    if(layers.border){
      g.lineJoin='round';g.lineCap='round';
      g.strokeStyle='#1a22337a';g.lineWidth=4/z**.48;
      for(const p of chart.borders)g.stroke(p);
      g.setLineDash([7,4]);g.strokeStyle='#ffedb6da';g.lineWidth=1.3/z**.48;
      for(const p of chart.borders)g.stroke(p);
      g.strokeStyle='#f3dfad84';g.stroke(chart.seaBorder);g.setLineDash([]);
    }
    for(const a of countries){
      if(hover?.s?.k===a.k||selected?.k===a.k){
        g.fillStyle=a.ink+'26';g.fill(chart.areas[a.k]);
        g.lineWidth=1.8/z;g.strokeStyle=a.ink;g.stroke(chart.areas[a.k]);
      }
    }
    compass(g,1094,109,49);
    if(layers.names){
      g.font='bold 22px '+SERIF;
      label(g,'창  세  의  바  다',143,117,'#b3d6d7bb','#133043',2);
      g.font='16px '+SERIF;label(g,'다 솔 해 협',395,598,'#cae6ded1','#123443');
      g.font='bold 19px '+SERIF;label(g,'설 령 산 맥',566,116,'#253a49','#c0d6da99');
      g.font='15px '+SERIF;label(g,'사 하 사 막',674,600,'#ffebc0','#86572d');
    }
    // A fine ruled margin sits inside the engraved sheet.
    g.strokeStyle='#e9cd8b73';g.lineWidth=1.2;g.strokeRect(9,9,MW-18,MH-18);
    g.strokeStyle='#e9cd8b39';g.strokeRect(14,14,MW-28,MH-28);
    for(let i=0;i<4;i++){
      const u=i%2?MW-12:12,t=i>1?MH-12:12;
      g.save();g.translate(u,t);g.scale(i%2?-1:1,i>1?-1:1);
      line(g,[[1,40],[8,32],[8,8],[32,8],[40,1]],'#d6c193c9',1.4);circle(g,8,8,3,'#f1da9b');g.restore();
    }
    g.restore();
    if(layers.route){
      const order=route.slice(1).sort((a,b)=>Number(a.n===chapter)-Number(b.n===chapter));
      for(const s of order){
        const a=local(route[s.n-1]),b=local(s);
        const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
        const arc=[0,0,-.16,.18,-.24,-.14,.21,-.18,-.21,.24,-.14][s.n];
        const mid={x:(a.x+b.x)/2-dy*arc,y:(a.y+b.y)/2+dx*arc};
        const active=chapter===s.n,ink=active?'#ffed96':'#ffe5a4';
        g.save();g.globalAlpha=active ? 1 : chapter<0 ? .86 : .35;
        g.beginPath();g.moveTo(a.x,a.y);
        if(d<1)g.bezierCurveTo(a.x-60*scale,a.y-55*scale,a.x+52*scale,a.y-56*scale,a.x,a.y);
        else g.quadraticCurveTo(mid.x,mid.y,b.x,b.y);
        g.strokeStyle='#2d1f21d4';g.lineWidth=active?6:4;g.stroke();
        g.setLineDash(active?[]:[7*scale,5*scale]);g.strokeStyle=ink;g.lineWidth=active?3:1.7;g.stroke();
        g.setLineDash([]);
        if(d>1){
          const u=.59,ax=(1-u)**2*a.x+2*u*(1-u)*mid.x+u*u*b.x,ay=(1-u)**2*a.y+2*u*(1-u)*mid.y+u*u*b.y;
          g.translate(ax,ay);g.rotate(Math.atan2((1-u)*(mid.y-a.y)+u*(b.y-mid.y),(1-u)*(mid.x-a.x)+u*(b.x-mid.x)));
          g.scale(scale,scale);g.fillStyle=ink;g.strokeStyle='#573e27';g.lineWidth=1.1;
          const head=new Path2D('M8 0-6-5-3 0-6 5Z');g.stroke(head);g.fill(head);
        }
        g.restore();
      }
    }
    const visible=places.filter(s=>s.kind==='capital'||(layers.places&&!hidden.has(s.kind)));
    for(const s of visible){
      const p=local(s),big=s.kind==='capital',r=(big?14:11)*scale;
      if(p.x<-180||p.y<-90||p.x>w+180||p.y>h+90)continue;
      const over=hover?.key===s.key,active=selected===s||over;
      const ink=big?GOLD:s.ink;
      if(active){
        circle(g,p.x,p.y,r+8,'#f8d27f3d',GOLD,1.6);
        circle(g,p.x,p.y,r+13,null,'#e5c78682',1);
      }
      if(big){
        g.save();g.translate(p.x,p.y);g.scale(scale,scale);
        circle(g,0,0,15,'#0f1728a3','#fff0beaa',1);
        g.rotate(Math.PI/4);g.fillStyle='#231c21';g.fillRect(-10,-10,20,20);
        g.strokeStyle=ink;g.lineWidth=2;g.strokeRect(-10,-10,20,20);
        g.fillStyle=active?'#fff4bf':s.ink;g.fillRect(-5,-5,10,10);
        g.restore();
      }else{
        circle(g,p.x,p.y,r,'#18202df5',ink,1.25);
        g.save();g.translate(p.x,p.y);g.scale(scale,scale);g.lineWidth=1.6;
        g.lineJoin='round';g.lineCap='round';g.strokeStyle=ink;g.stroke(s.glyph);g.restore();
      }
      hits.push({...p,r:r+3,s});taken.push({...p,w:2*r,h:2*r});
    }
    for(const hit of hits){
      const {s,x,y,r}=hit,big=s.kind==='capital',active=s===selected||hover?.key===s.key;
      if(!active&&(!layers.names&&!population||!big&&(z<.84||!layers.names)))continue;
      const fs=big?clamp(17*scale,12,23):clamp(13*scale,11,18);
      g.font='bold '+fs+'px '+(big?SERIF:FONT);
      const count=big&&population?(person?(s[population].includes(person)?'  ◆':''):'  '+s[population].length+'명'):'';
      const name=(s.name.length>17?s.name.slice(0,16)+'…':s.name)+count;
      const width=g.measureText(name).width+fs*1.4,height=fs*1.85;
      const gap=r+height/2+2;
      const candidates=[[x,y+gap],[x,y-gap],[x+r+width/2,y],[x-r-width/2,y]]
        .map(([x,y])=>({x,y,w:width,h:height}));
      let box=candidates.find(b=>b.x>b.w/2&&b.x<w-b.w/2&&b.y>b.h/2&&b.y<h-b.h/2&&!taken.some(a=>overlaps(a,b)));
      if(!box&&(active||big))box=candidates[0];
      if(!box)continue;
      hit.box=box;taken.push(box);
      if(big||active){
        pill(g,box.x,box.y,width,height,active?'#f6daa0':'#111b29eb',active?'#ffedbe':s.ink,4);
        label(g,name,box.x,box.y+.5,active?'#211c26':'#fff0ca');
      }else label(g,name,box.x,box.y,'#fff8de','#151d2a',4);
    }
    if(layers.route&&chapter>=0){
      const p=local(route[chapter]);
      g.font='bold 12px '+FONT;const t=chap(chapter),width=g.measureText(t).width+18;
      pill(g,p.x,p.y-34*scale,width,21,GOLD,'#47301a',10);label(g,t,p.x,p.y-34*scale,'#362210');
    }
    if(w>530&&h>310&&c.auto){
      g.textAlign='left';g.textBaseline='top';g.font='bold 19px '+SERIF;
      const text='막차에 없는 이름';
      g.save();g.translate(Math.max(0,x),Math.max(0,y));
      g.shadowColor='#0f1422';g.shadowBlur=6;g.fillStyle='#f0dbac';g.fillText(text,23,20);
      g.font='12px '+FONT;g.fillStyle='#b2c3c8';g.fillText(chapter<0?'회력 412년  ·  귀환선 노선도':date(chapter),23,47);
      g.shadowBlur=0;g.restore();
    }
  }
  function hit(p){
    let s=hits.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<=q.r)?.s||
      hits.find(({box:b})=>b&&Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.y-b.y)<b.h/2)?.s;
    if(!s){
      const x=(p.x-v.x)/v.z,y=(p.y-v.y)/v.z;
      s=countries.find(a=>chart.contains(a.k,x,y));
    }
    if(!s)return;
    const a=regions[s.k];
    return {s,key:s.key,tip:dot(s.ink)+esc(s.name)+'<small>'+(s.kind==='capital'?
      esc(a.capital)+' · 주민 '+a.people.length+'명 · 의뢰 '+a.records.filter(r=>r.type==='quest').length+'건 · 사건 '+a.records.filter(r=>r.type==='event').length+'건':
      esc(a.name)+' · '+typeName(s))+'</small>'};
  }
  return {init(){sync();if(m.cast.has(ui.ctx.focus))locate(ui.ctx.focus);},action,search,hit,click:h=>choose(h.s),
    box:()=>({x:0,y:0,w:MW,h:MH}),cap:3,paint:draw,
    destroy(){chart.sheet.width=chart.sheet.height=1;}};
}
window.Atlas={graph:(container,ctx)=>mount(container,ctx,'graph',graphView),
  map:(container,ctx)=>mount(container,ctx,'map',mapView)};
})();

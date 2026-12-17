import * as T from './lib/three.module.min.js';
import { OrbitControls } from './lib/OrbitControls.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
import { MeshoptDecoder } from './lib/meshopt_decoder.module.js';

window.started=true;
clearTimeout(window.boot);
const $=id=>document.getElementById(id), all=q=>Array.from(document.querySelectorAll(q));
const catalog=new Map([['seorin',['서린','격투가','']],['mirea',['미레아','마법사','']],['mirea-sash',['미레아','마법사','옆자락 분리']]]);
const canvas=$('model'),page=document.body,stage=$('stage'),poster=$('poster');
const pick=()=>catalog.has(location.hash.slice(1))?location.hash.slice(1):'seorin';
const toggle=(el,b)=>el.setAttribute('aria-pressed',String(b));
const mark=(data,id)=>all('[data-'+data+']').forEach(b=>toggle(b,b.dataset[data]===id));
let renderer,controls,camera,scene,gl,mixer,actions={},current=null;
let id,clip='Ready',view='full',paused=matchMedia('(prefers-reduced-motion: reduce)').matches,rate=1;
let activeRequest,loaded=false,busy=false,revision=0,tipTimer=0,tipShown=false,contextLost=false;

function header(){
 const [name,role,type]=catalog.get(id);
 $('role').textContent=role;$('title').textContent=name;$('variant').textContent=type;
 page.classList.toggle('warm',id!=='seorin');
 document.title=name+(type?' · '+type:'')+' | 3D 캐릭터';
 for(const link of all('[data-model]')){
   if(link.dataset.model===id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 $('movie').href=$('fallback').href='./media/'+id+'.mp4';
 poster.src='./media/'+id+'.webp';poster.hidden=false;
}
function mount(){
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;
 scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,.015,80);
 camera.position.set(5,.94,0);
 controls=new OrbitControls(camera,canvas);
 controls.enableDamping=true;controls.dampingFactor=.15;controls.minZoom=.42;controls.maxZoom=12;
 controls.autoRotateSpeed=1.6;controls.rotateSpeed=.80;controls.screenSpacePanning=true;
 controls.touches.ONE=T.TOUCH.ROTATE;controls.touches.TWO=T.TOUCH.DOLLY_PAN;
 controls.addEventListener('start',()=>{spin(false);$('hint').hidden=true});
 scene.add(new T.HemisphereLight(0xfffaff,0xe9e3eb,1.78));
 for(const [color,intensity,x,y,z] of [[0xfff3e7,1.50,4,5,3],[0xe8eeff,.74,2,1,-3],[0xf8f2ff,1.96,-3,2,-1]]){
   const light=new T.DirectionalLight(color,intensity);light.position.set(x,y,z);scene.add(light);
 }
 const disc=document.createElement('canvas');disc.width=disc.height=192;
 const ctx=disc.getContext('2d'),grad=ctx.createRadialGradient(96,96,1,96,96,95);
 grad.addColorStop(0,'rgba(48,31,45,.32)');grad.addColorStop(.55,'rgba(52,35,45,.14)');grad.addColorStop(1,'rgba(48,33,43,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,192,192);
 const shadow=new T.Mesh(new T.PlaneGeometry(.92,1.3),new T.MeshBasicMaterial({map:new T.CanvasTexture(disc),transparent:true,depthWrite:false,side:T.DoubleSide}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=-.006;scene.add(shadow);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;problem('3D 화면을 다시 열어 주세요.')});
 renderer.setAnimationLoop(draw);
 resize();
 if(window.ResizeObserver)new ResizeObserver(resize).observe(stage);
 window.addEventListener('resize',resize);
}
function spin(v){
 if(!controls)return;
 controls.autoRotate=v;toggle($('spin'),v);
}
function fit(){
 const w=Math.max(stage.clientWidth,1),h=Math.max(stage.clientHeight,1),r=w/h;
 const face=view==='face',s=id==='seorin';
 const spanX=face ? .57 : clip==='T' ? 1.95 : view==='side' ? (s ? 2.38 : 1.83) : view==='top' ? 2.04 : s ? 1.36 : 1.10;
 const span=Math.max(face ? .49 : view==='top' ? 1.65 : 1.887,spanX/r);
 camera.left=-span*r/2;camera.right=span*r/2;camera.top=span/2;camera.bottom=-span/2;
 camera.updateProjectionMatrix();
}
function resize(){
 if(!renderer||stage.clientWidth<2)return;
 const w=stage.clientWidth,h=stage.clientHeight;
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.9,Math.sqrt(2100000/(w*h))));
 renderer.setSize(w,h,false);fit();
}
function preset(v){
 if(!controls)return;
 view=v;mark('view',view);
 spin(false);
 const s=id==='seorin',face=v==='face',side=v==='side',top=v==='top';
 const theta=({full:s?.13:-.15,side:Math.PI/2,back:Math.PI,face:0,top:.02})[v];
 const elevation=top?Math.PI/2-.025:face?.012:.069;
 const y=face?(s?1.55:1.506):.85;
 const z=(v==='back'||v==='full')&&clip==='Ready'?(s?.142:.084):0;
 controls.enableDamping=false;controls.update();
 controls.target.set(face?.08:side&&s?.23:0,y,z);
 camera.position.copy(controls.target).add(new T.Vector3(Math.cos(theta)*Math.cos(elevation),Math.sin(elevation),Math.sin(theta)*Math.cos(elevation)).multiplyScalar(5));
 camera.zoom=1;fit();controls.update();controls.enableDamping=true;
}
function reset(){
 spin(false);preset('full');
}
function release(obj){
 if(!obj)return;
 const trash=new Set();obj.traverse(n=>{
   if(n.geometry)trash.add(n.geometry);
   if(n.skeleton)trash.add(n.skeleton);
   if(n.material)for(const m of [].concat(n.material)){
     trash.add(m);for(const t of Object.values(m))if(t?.isTexture)trash.add(t);
   }
 });
 for(const item of trash){item.dispose();if(item.isTexture)item.image?.close?.()}
}
function clear(){
 loaded=false;
 if(gl){mixer.stopAllAction();mixer.uncacheRoot(gl);scene.remove(gl);release(gl);renderer.renderLists.dispose();}
 gl=null;mixer=null;actions={};current=null;
}
function hud(){
 const possible=loaded&&clip!=='T';
 for(const el of [$('play'),$('rate'),$('seek')])el.disabled=!possible;
 $('play').querySelector('use').setAttribute('href',paused?'#ic-play':'#ic-pause');
 $('play').setAttribute('aria-label',paused?'재생':'일시 정지');
 $('rate').textContent=rate+'×';
 if(!possible){$('seek').value=0;$('time').textContent='—'}
 mark('clip',clip);
}
function change(k,instant=false){
 if(!instant&&k===clip)return;
 const prev=clip;clip=k;
 if(gl){
   const old=current;current=actions[k]||null;
   gl.traverse(n=>{if(/^(Prop[._]?03|Mirror)/.test(n.name))n.visible=k!=='T'});
   if(current){
     if(instant||paused||!old)mixer.stopAllAction();
     current.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
     if(!instant&&old&&!paused)current.crossFadeFrom(old,.20,false);
     mixer.update(0);
   }else mixer.stopAllAction();
   if(!instant&&camera.zoom===1&&(prev==='T'||k==='T'))preset(view);
   else if(!instant&&camera.zoom===1&&view==='full'){
     const z=clip==='Ready'?(id==='seorin'?.142:.084):0;
     camera.position.z+=z-controls.target.z;controls.target.z=z;
   }
 }
 if(camera)fit();hud();
}
function draw(now){
 const dt=Math.min(.067,Math.max(0,(now-(draw.last??now))/1000));draw.last=now;
 if(!loaded||document.hidden||contextLost)return;
 if(current){
   if(!paused)mixer.update(dt*rate);
   const duration=current.getClip().duration;
   $('seek').value=String(Math.round(current.time*1000/duration));
   $('time').textContent=current.time.toFixed(2)+' s';
 }
 controls.update(dt);renderer.render(scene,camera);
}
function problem(msg){
 poster.hidden=false;page.classList.remove('focus');$('hint').hidden=true;
 window.fallback(msg);
}
async function load(){
 id=pick();header();clearTimeout(tipTimer);$('hint').hidden=true;
 const serial=++revision;
 activeRequest?.abort();
 const controller=activeRequest=new AbortController();
 const meter=$('meter');meter.hidden=false;meter.removeAttribute('value');$('status').hidden=false;$('recover').hidden=true;
 $('message').textContent='3D 모델 불러오는 중';
 let timer=setTimeout(()=>controller.abort(),75000);
 try{
   if(!renderer)mount();
   clear();hud();spin(false);
   const res=await fetch('./models/'+id+'.glb',{signal:controller.signal});
   if(!res.ok)throw new Error('HTTP '+res.status);
   const size=Number(res.headers.get('Content-Length'));
   let buffer;
   if(res.body&&size>0&&!res.headers.get('Content-Encoding')){
      const reader=res.body.getReader(),data=new Uint8Array(size);
      let at=0;
      while(true){
         const {done,value}=await reader.read();if(done)break;
         data.set(value,at);at+=value.length;
         meter.value=Math.min(95,at/size*95);
         $('message').textContent='3D 모델 불러오는 중 · '+Math.round(meter.value)+'%';
      }
      if(at!==size)throw new Error('Incomplete download');
      buffer=data.buffer;
   }else buffer=await res.arrayBuffer();
   clearTimeout(timer);
   if(revision!==serial)return;
   $('message').textContent='움직임과 재질 준비 중';meter.value=97;
   const package3d=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer,'');
   if(revision!==serial){release(package3d.scene);return}
   gl=package3d.scene;
   const seen=new Set();
   gl.traverse(n=>{
     if(!n.isMesh)return;n.frustumCulled=false;
     for(const m of [].concat(n.material)){
       if(seen.has(m))continue;seen.add(m);
       if(m.map){m.map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());m.map.colorSpace=T.SRGBColorSpace}
       if(m.metalness<.15){m.roughness=Math.max(m.roughness,.75);m.specularIntensity=.32}
     }
   });
   scene.add(gl);mixer=new T.AnimationMixer(gl);
   actions=Object.fromEntries(package3d.animations.map(a=>[a.name,mixer.clipAction(a)]));
   if(!actions.Walk||!actions.Run||!actions.Ready)throw new Error('Missing motion');
   loaded=true;change(clip,true);preset(view);renderer.render(scene,camera);
   if(contextLost)return;
   poster.hidden=true;$('status').hidden=true;
   if(!tipShown){tipShown=true;$('hint').hidden=false;tipTimer=setTimeout(()=>$('hint').hidden=true,3100)}
 }catch(err){
   if(revision===serial){loaded=false;problem(renderer?'불러오지 못했습니다. 다시 시도하거나 영상으로 보세요.':'이 브라우저에서 3D를 열 수 없습니다. 영상으로 보세요.');console.warn(err)}
 }finally{clearTimeout(timer)}
}
$('focus').onclick=()=>{
 const full=page.classList.toggle('focus');
 $('focus').setAttribute('aria-label',full?'메뉴 표시':'화면 가득 보기');
 $('focus').title=$('focus').getAttribute('aria-label');resize();
};
$('spin').onclick=()=>spin(!controls?.autoRotate);
$('reset').onclick=reset;
$('retry').onclick=()=>contextLost?location.reload():load();
$('play').onclick=()=>{paused=!paused;hud()};
$('rate').onclick=()=>{rate=({1:.5,.5:.25,.25:2,2:1})[rate];hud()};
$('seek').oninput=()=>{
 if(!current)return;
 paused=true;mixer.stopAllAction();current.reset().play();
 current.time=current.getClip().duration*Math.min(.999999,Number($('seek').value)/1000);mixer.update(0);hud();
};
all('[data-view]').forEach(b=>b.onclick=()=>preset(b.dataset.view));
all('[data-clip]').forEach(b=>b.onclick=()=>change(b.dataset.clip));
window.addEventListener('hashchange',load);
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&page.classList.contains('focus'))$('focus').click();
 if(e.code==='Space'&&e.target===document.body&&current){e.preventDefault();$('play').click()}
});
load();

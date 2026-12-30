import {forms,findForm,choice,linkFor} from './repertoire.js'
import {setupShows} from './show-menu.js'
import {movementPad,followPlayer,lookDelta,freeLook,mouseGain,treePointerGain} from './player.js'
import {advance} from './layout.js'
import {works,setPreview} from './works.js'
import {icon,addIcons} from './glyphs.js'
import {clamp,mix,smooth,idx,wrap,approach} from './math.js'
import {globeKey} from './surfaces.js'
import {treeAngle} from './stage.js'
import {Gallery} from './scene.js'
import {initSensors} from './sensors.js'
import {Leaf} from './leaf.js'
import {CloseSnow} from './magic.js'
const $=id=>document.getElementById(id);
const main=$('gallery'), canvas=$('space');
const isCoarse=matchMedia('(pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const state={
  mode:"gallery",modeTree:false,form:0,intermission:false,stageSelection:-1,stageZoom:1,stamp:0,
  w:innerWidth,h:innerHeight,x:0,z:0,yaw:0,pitch:0,bank:0,displayKey:null,
  aimX:0,panX:0,panY:0,shift:0,lift:0,bob:0,active:0,flight:null,hover:-1,grab:null,hit:null,
  lens:.55,snow:.9,calm:reduced.matches,realWorld:false,fov:1,gust:0,
  display:0,opened:-1,inspect:0,fit:{},zoom:1,pan:{x:0,y:0},tiltX:0,tiltY:0,
};
const s=state;
const leaf=s.leaf=new Leaf();
const snowTrail=new CloseSnow($('magic'),s);
const control={sensitivity:1,keys:new Set(),joyX:0,joyY:0,vx:0,vz:0,vYaw:0,vPitch:0,
  foot:0,zoom:1,panX:0,panY:0,tracking:{headX:0,headY:0,near:0,bank:0,bodyX:0,bodyZ:0,gx:0,gy:0,turn:0,looking:false},
  walk:0,slide:0,camX:0,camY:0,lens:.55};
const c=control;
const stepTime=new Map();
const direction={KeyW:[1,0],KeyS:[-1,0],KeyA:[0,-1],KeyD:[0,1],ArrowUp:[1,0],ArrowDown:[-1,0]};
let scene,ready=false,quiet=false,tour=0,toastTimer=0,openedFrom=null;
const tiles=[];
const head=$('credit').children,views=[$('channels'),$('formDialog'),$('index'),$('guide'),$('camera'),$('ar')];
const panel=() => views.find(d=>d.open)||!$('options').hidden;
const mobileViewer=()=>s.w<=920||s.w<=s.h;
const fit=()=>{
  const mobile=mobileViewer(), short=s.h<=550&&s.w>s.h;
  // Leave space for two lines even when switching from a short title.
  // The measured offsets include notches, landscape insets and text zoom.
  const top=short?13:mobile?Math.ceil($('leave').getBoundingClientRect().bottom)+9:Math.min(44,s.h*.05);
  let bottom=short?14:mobile?Math.min(180,s.h*.222):Math.min(122,s.h*.145);
  if(mobile&&!short){
    const label=$('credit').getBoundingClientRect();
    const leading=parseFloat(getComputedStyle(head[0]).lineHeight);
    const reserve=Math.max(0,leading*2-head[0].getBoundingClientRect().height);
    bottom=Math.max(bottom,Math.ceil(s.h-label.top+reserve+15));
  }
  const height=Math.min(s.h-top-bottom,(s.w*(short?.57:mobile?.935:.78))/.7);
  s.fit={height,width:height*.7,y:(top-bottom)*.5};
  main.style.setProperty('--sheet-margin',(s.w-s.fit.width)/2+'px');
  // Reserve the real footer band, including the phone's safe area.
  const base=parseFloat(getComputedStyle($('centerMessage')).bottom)||24;
  s.footerTop=s.h-base-(parseFloat(getComputedStyle($('return')).height)||42);
  s.footerBounds=[$('catalog').getBoundingClientRect(),$('help').getBoundingClientRect()];
  s.padBounds=$('movement').getBoundingClientRect();
  s.mapFloor=Math.ceil($('modes').getBoundingClientRect().bottom)+15;
};
function say(msg,duration=2700){
  const el=$('toast');el.hidden=false;el.textContent=msg;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.hidden=true,duration);
}
function idle(){
  return !panel()&&!s.flight&&!tour&&s.opened<0&&s.inspect<.02;
}
addIcons();
works.forEach((work,i)=>{
  const tile=document.createElement('button');
  tile.className='tile';
  tile.innerHTML='<img alt="" width="350" height="500" loading="lazy" decoding="async">';
  setPreview(tile.firstChild,work);
  tile.setAttribute('aria-label',work.movie+' — '+work.artist);
  tile.addEventListener('click',()=>{$('index').close();openArt(i,true)});
  $('posters').append(tile);tiles.push(tile);
});
function select(i,announce=true){
  s.active=i;
  const w=works[i];
  if(announce||!$('current').textContent)$('current').textContent=w.movie+' — '+w.artist;
  if(head[0].textContent!==w.movie)head[0].textContent=w.movie;
  if(head[1].textContent!==w.artist)head[1].textContent=w.artist;
  for(const [k,t] of tiles.entries())if(k===i)t.setAttribute('aria-current','true');else t.removeAttribute('aria-current');
}
function show(){
  if(ready)return;
  ready=true;main.classList.add('ready');setTimeout(()=>$('loading').hidden=true,300);
}
const events={
  select,
  imageFailed(i){
    say('Не удалось открыть «'+works[i].movie+'». Обновите страницу.');
    if(!ready&&scene.failed===works.length){
      $('loading').textContent='Не удалось загрузить плакаты. Проверьте соединение и обновите страницу.';
    }
  }
};
async function fallback(){
  if(scene?.graphics===false)return;
  const {FlatGallery}=await import('./flat.js');
  scene?.renderer.dispose?.();scene=new FlatGallery(canvas,s,events);
}
// Start the font requests alongside the renderer. Late fonts update existing label textures.
const fontLoad=Promise.allSettled([document.fonts.load('600 48px Onest','Один дома'),
  document.fonts.load('400 48px Onest','Амина Хаметова-Зен'),document.fonts.load('500 48px Onest','3D')]);
try {scene=new Gallery(canvas,s,events)}
catch(error){console.warn('Доступен облегчённый просмотр.',error);await fallback()}
select(0,false);
const sensors={
  active:false, video:false, tick:()=>{}, dispose:()=>{}, onPanel:()=>{},
};
const touchMap=new Map();
const follow={enabled:true,point:null,lean:0,dx:0,dy:0,edge:0,last:0,first:true,lastGlow:0};
function pauseLook(){
  follow.point=null;follow.dx=follow.dy=follow.edge=0;
  follow.first=false;
}
function aim(x,y,event){
  if(!follow.enabled||tour||s.flight||s.grab||sensors.calibrating||panel()||pair||drag)return;
  const t=performance.now(),nx=clamp(2*x/s.w-1,-1,1),ny=clamp(2*y/s.h-1,-1,1);
  const point={x,y,u:nx*(.446+.247*nx*nx),v:-Math.sign(ny)*(.238*Math.abs(ny)+.388*smooth(.087,.944,Math.abs(ny))),nx};
  const prev=follow.point;
  follow.point=point;
  if(s.opened>=0){
    if(c.zoom>1.03&&prev){
      const w=Math.min(s.w*.96,s.fit.width),h=Math.min(s.h*.95,s.fit.height);
      const deltaX=(x-prev.x)*s.fit.width*(c.zoom-1)/w;
      const deltaY=(y-prev.y)*s.fit.height*(c.zoom-1)/h;
      c.panX-=deltaX;c.panY-=deltaY;limitPan();
    }
    return;
  }
  const gain=(event.pointerType==='mouse'?mouseGain:1)*treePointerGain(s.mode,event.pointerType);
  point.u*=gain;point.v*=gain;
  if(!s.modeTree){
    // A key press must never change the anchor of the mouse. When returning
    // from a menu only take the last actual movement, not the menu position.
    const small=Math.hypot(event.movementX,event.movementY)<82;
    follow.dx+=gain*(prev?x-prev.x:follow.first?x-s.w/2:small?event.movementX:0);
    follow.dy+=gain*(prev?y-prev.y:follow.first?y-s.h/2:small?event.movementY:0);
  }else if(prev||follow.first){
    const factor=s.calm?.6:1;
    const speed=prev?1:.66;
    follow.dx+=factor*speed*(point.u-(prev?.u||0));

  }
  follow.first=false;
  follow.edge=gain*Math.sign(nx)*(s.modeTree?smooth(.779,.986,Math.abs(nx))*1.38:smooth(.865,.988,Math.abs(nx))*1.69)*(1.-smooth(.64,.87,Math.abs(ny)));
  if(prev&&!s.calm&&s.snow>0&&t-follow.lastGlow>32&&Math.hypot(x-prev.x,y-prev.y)>1.5){
    scene.glow?.(x,y,prev.x,prev.y);follow.lastGlow=t;
  }
  follow.last=t;
}
const turnGain=()=>s.mode==='tree'?.79:1;
function followMouse(dt,now){
  if(!follow.point||!follow.enabled||drag||pair||s.flight||tour||panel()||s.opened>=0||sensors.calibrating)return;
  if(!s.modeTree){followPlayer(s,c,follow,dt,now);return}
  const speed=s.calm?1:1.-Math.exp(-18*dt);
  const edge=s.calm?0:smooth(0,.3,(now-follow.last)*.001+.075)*follow.edge;
  // A frontal composition has a viewing angle, unlike a panorama. Let
  // idle edge motion settle into a three-quarter view. Only pointer lean
  // is bounded, so a deliberate drag still turns the whole sculpture.
  const shape=s.mode==='posters'?forms[s.form].id:null;
  const tilt=shape&&!globeKey(shape)&&shape!=='carousel';
  const dx=tilt?(follow.point.u*(s.calm?.42:.905)-follow.lean)*(s.calm?1:1-Math.exp(-6.7*dt)):
    (follow.dx*speed*(s.modeTree?.51:1)+edge*dt)*turnGain();
  const dy=(follow.point.v*(s.mode==='tree'?mix(.178,.87,smooth(1.71,2.83,s.stageZoom)):s.modeTree&&s.stageZoom<1.09?.36:1)-s.pitch)*(s.calm?1:1-Math.exp(-6.3*dt));
  s.aimX=approach(s.aimX,follow.point.nx,16,dt);
  follow.dx*=1-speed;follow.dy*=1-speed;
  if(Math.abs(dx)+Math.abs(dy)<.00002)return;
  s.stageSelection=-1;
  const free=s.modeTree?1-.965*clamp(s.dolly||0):1;
  if(tilt)follow.lean+=dx*free;
  s.yaw+=dx*free;s.pitch=clamp(s.pitch+dy*free,-.67,.69);
  s.gust=clamp(s.gust+dx*1.55,-1.2,1.2);
}
$('followLine').hidden=isCoarse&&!matchMedia('(any-pointer:fine)').matches;
$('follow').onchange=()=>{follow.enabled=$('follow').checked;pauseLook()};
let drag=null,pair=null,lastMouse=null,pressTimer=0,lastTap=0,suppressTap=false;
function emptyInput(){
  game.stop();pauseLook();
  c.keys.clear();stepTime.clear();c.joyX=c.joyY=c.walk=c.slide=0;c.vYaw=c.vPitch=c.vx=c.vz=0;
  stopJoystick();
}
function endGesture(){
  lastMouse=null;leaf.pointAt(null);
  leaf.end(true,performance.now());
  clearTimeout(pressTimer);
  if(s.grab)s.grab=null;
  canvas.classList.remove('dragging');
  touchMap.clear();drag=pair=null;
}
function blurHover(){
  leaf.pointAt(null);
  s.hit=null;s.hover=-1;canvas.classList.remove('over');lastMouse=null;
}
function stopTour(){
  tour=0;$('stopTour').hidden=true;
}
function interrupt(){
  stopTour();s.flight=null;
}
function setQuiet(v){
  s.quiet=quiet=v;main.classList.toggle('quiet',v);
  if(v){blurHover();canvas.focus({preventScroll:true})}
}
function modal(el){
  interrupt();endGesture();emptyInput();blurHover();hideOptions();
  openedFrom=document.activeElement;
  el.showModal();
  if(el===$('index')||el===$('channels'))el.scrollTop=0;
}
for(const el of views){
  el.querySelector('[data-close]').onclick=()=>el.close();
  el.onclick=e=>{
    if(e.target!==el)return;
    const r=el.getBoundingClientRect();
    if(el===$('channels')||el===$('index')||el===$('formDialog')||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close();
  }
  el.addEventListener('close',()=>{if(!panel()&&openedFrom&&openedFrom.isConnected&&!s.locked)openedFrom.focus({preventScroll:true})});
}
function navTo(i,partOfTour=false) {
  i=idx(i);
  if(s.opened>=0){switchArt(i);return}
  if(!partOfTour)stopTour();
  endGesture();emptyInput();blurHover();select(i);setQuiet(false);
  s.aimX=follow.lean=0;
  s.stageSelection=s.modeTree?i:-1;
  pauseLook();
  const target=!s.modeTree&&scene.hall.aim(i,s);
  const chosen=scene.stage?.visible?.poses?.[i];
  // Turn the selected print on the carousel to the near side first.
  const dest=s.mode==='tree'?treeAngle(i):
      s.mode==='posters'&&(globeKey(forms[s.form].id)||forms[s.form].id==='carousel')&&chosen?chosen.ry:
      s.mode==='posters'?0:target.yaw;
  const angle=wrap(dest-s.yaw);
  const duration=s.calm?.01:clamp(.54+Math.abs(angle)*.31,.52,1.55);
  s.flight={pitch:s.pitch,endPitch:target?target.pitch:chosen&&s.mode==='posters'&&globeKey(forms[s.form].id)?clamp(-chosen.rx/.8,-.64,.64):0,base:s.yaw,angle,elapsed:0,duration};
  s.gust=clamp(angle,-1,1)*1.34;
}
const step=direction=>navTo(idx(s.active+direction));
function centerZoom(){
  c.zoom=1;c.panX=c.panY=0;
}
let sceneDescription='';
function reportSide(){
  $('flip').setAttribute('aria-pressed',String(leaf.reversed));
  const {movie,artist}=works[s.opened];
  const side=leaf.reversed?'Оборот':'Лицевая сторона';
  canvas.setAttribute('aria-label',movie+'. '+artist+'. '+side+'. T переворачивает лист. Esc закрывает просмотр.');
}
function turnPrint(){
  if(s.opened<0)return;
  endGesture();centerZoom();lastTap=0;
  snowTrail.clear();leaf.toggle();reportSide();
}
function resetZoom(){
  leaf.reset();lastTap=0;
  snowTrail.clear();centerZoom();s.pan.x=s.pan.y=0;s.zoom=1;
}
function zoomAt(z,x=s.w/2,y=s.h/2+s.fit.y) {
  if(leaf.held){leaf.end(true,performance.now());s.grab=null}
  z=clamp(z,1,5);
  const f=z/c.zoom;
  c.panX=(x-s.w*.5)*(1-f)+c.panX*f;
  c.panY=(y-s.h*.5-s.fit.y)*(1-f)+c.panY*f;
  c.zoom=z;
  limitPan();
}
function limitPan(){
  const maxX=s.fit.width*(c.zoom-1)*.5, maxY=s.fit.height*(c.zoom-1)*.5;
  c.panX=clamp(c.panX,-maxX,maxX);c.panY=clamp(c.panY,-maxY,maxY);
}
function standAt(i){
  follow.lean=0;
  if(s.modeTree){
    s.stageSelection=i;
    const key=forms[s.form].id,card=scene.stage?.visible?.poses?.[i];
    s.yaw=s.mode==='tree'?treeAngle(i):card&&(globeKey(key)||key==='carousel')?card.ry:0;
    s.pitch=s.mode==='posters'&&card&&globeKey(key)?clamp(-card.rx/.8,-.64,.64):0;
    select(i);return;
  }
  const target=scene.hall.aim(i,s);
  s.yaw+=wrap(target.yaw-s.yaw);s.pitch=target.pitch;s.displayKey=target.key;
  s.flight=null;select(i);
}
function openArt(i,fromList=false,contact=null) {
  interrupt();endGesture();blurHover();emptyInput();
  pauseLook();
  if(fromList)standAt(i);
  else if(!s.modeTree){
    const sheet=scene.paperAt(i,contact?.key);
    if(sheet)s.displayKey=sheet.key;else standAt(i);
  }
  if(s.opened<0)sceneDescription=canvas.getAttribute('aria-label');
  s.display=i;s.opened=i;select(i);fit();resetZoom();reportSide();
  scene.burst(i,contact,1.42);
  main.classList.add('viewing');$('viewer').inert=$('nav').inert=false;
  if(document.activeElement!==canvas)canvas.focus({preventScroll:true});
  if(s.calm)s.inspect=1;
}
let controlsClearAt=0;
function closeArt(){
  if(s.opened<0)return;
  endGesture();blurHover();emptyInput();
  const i=s.opened;
  s.opened=-1;snowTrail.clear();centerZoom();
  canvas.setAttribute('aria-label',sceneDescription);
  controlsClearAt=s.calm?0:performance.now()+142;
  main.classList.remove('viewing');$('viewer').inert=$('nav').inert=true;
  if(s.calm)s.inspect=0;
  scene.burst(i,null,.75);
  canvas.focus({preventScroll:true});
}
function switchArt(i){
  if(i===s.opened)return;
  endGesture();resetZoom();standAt(i);s.opened=s.display=i;fit();reportSide();
  s.inspect=s.calm?1:.79;scene.burst(i,null,1.12);
}
function returnHome(){
  if(s.modeTree){switchMode(s.mode,true);return}
  pauseLook();
  switchMode('gallery');
  if(!s.calm)canvas.animate([{opacity:0},{opacity:1}],{duration:290,easing:'ease-out'});
}
function reset(){
  if(s.modeTree)switchMode(s.mode==='posters'?linkFor(s.form).slice(1):s.mode);else returnHome();
  c.lens=.55;s.snow=.90;follow.enabled=true;c.sensitivity=1;s.calm=reduced.matches;setOptions();
}
function updateLabels(){
  const walking=Math.hypot(s.x,s.z)>.26;
  $('centerMessage').hidden=!!(s.modeTree||s.locked||s.opened>=0||(!s.calm&&performance.now()<controlsClearAt)||tour||s.flight||sensors.active||s.realWorld||!walking&&(!!follow.point||Math.abs(s.pitch)<.21));
  s.footerCenter=!$('centerMessage').hidden||!!tour||sensors.active||s.realWorld;
}
function hideOptions(){
  $('options').hidden=true;$('settings').setAttribute('aria-expanded','false');
}
function setOptions(){
  document.documentElement.classList.toggle('still',s.calm);
  if(s.calm)s.replay=false;
  for(const [name,value] of [['snow',s.snow],['lens',c.lens],['lookSpeed',c.sensitivity]]){
    $(name).value=Math.round(value*100);
    $(name+'Value').textContent=$(name).value+'%';
    const field=$(name),min=Number(field.min);
    field.style.setProperty('--pct',100*(Number(field.value)-min)/(Number(field.max)-min)+'%');
  }
  $('follow').checked=follow.enabled;
  $('calm').checked=s.calm;
  $('snow').disabled=s.calm;
}
$('lookSpeed').oninput=()=>{c.sensitivity=Number($('lookSpeed').value)/100;setOptions()};
$('lens').oninput=()=>{c.lens=Number($('lens').value)/100;setOptions()};
$('snow').oninput=()=>{s.snow=Number($('snow').value)/100;setOptions()};
reduced.addEventListener?.('change',event=>{s.calm=event.matches;setOptions()});
$('calm').onchange=()=>{s.calm=$('calm').checked;setOptions()};
setOptions();
$('settings').onclick=()=>{
  if(!$('options').hidden){hideOptions();return}
  stopTour();emptyInput();endGesture();blurHover();
  game.refresh();$('options').hidden=false;$('settings').setAttribute('aria-expanded','true');
};
document.addEventListener('pointerdown',e=>{
  main.classList.remove('keyboard-mode');
  if(!$('options').hidden&&!e.target.closest('#options,#settings')){
    hideOptions();
    if(e.target===canvas)suppressTap=true;
  }
},true);
$('dismiss').onclick=()=>{hideOptions();$('settings').focus()};
$('reset').onclick=reset;
$('tour').onclick=()=>{
  hideOptions();playShows(false);stopTour();navTo(s.active,true);tour=performance.now()+4800;$('stopTour').hidden=false;
};
$('tourStop').onclick=interrupt;
$('return').onclick=returnHome;
$('prev').onclick=()=>step(-1);
$('next').onclick=()=>step(1);
$('flip').onclick=turnPrint;
$('leave').onclick=closeArt;
$('plus').onclick=()=>zoomAt(c.zoom*1.39);
$('minus').onclick=()=>zoomAt(c.zoom/1.39);
$('fit').onclick=centerZoom;
$('contacts').onclick=()=>modal($('channels'));
$('catalog').onclick=()=>modal($('index'));
function guide(){game.refresh();modal($('guide'))}
$('help').onclick=guide;
function cameraDialog(){
  if($('guide').open)$('guide').close();
  modal($('camera'));sensors.onPanel();
}
$('gestures').onclick=$('guideGestures').onclick=cameraDialog;
$('room').onclick=()=>modal($('ar'));
async function fullscreen(){
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)
      await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
    else await (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement);
  }catch{say('Браузер не разрешил полноэкранный режим.')}
}
function fullChanged(){
  const active=!!(document.fullscreenElement||document.webkitFullscreenElement);
  $('fullscreen').setAttribute('aria-pressed',String(active));
  $('fullscreen').innerHTML=icon(active?'exitfull':'full');
  $('fullscreen').setAttribute('aria-label',active?'Выйти из полного экрана':'На весь экран');
}
$('fullscreen').hidden=!(document.fullscreenEnabled||document.webkitFullscreenEnabled);
$('fullscreen').onclick=fullscreen;
document.addEventListener('fullscreenchange',fullChanged);
document.addEventListener('webkitfullscreenchange',fullChanged);


function turn(dx,dy,time=16,inertia=true,source='hand') {
  if(!s.modeTree){lookDelta(s,c,dx,dy,drag?.kind==='touch'||!!pair);return}
  const globe=s.mode==='posters'&&globeKey(forms[s.form].id);
  const k=globe&&scene.stage?clamp((scene.camera.position.z-3.18)/(3.18*scene.metrics.f*s.h),.00025,.016):
    s.modeTree?4.1*turnGain()/Math.min(s.w,s.h):1./(scene.metrics.f*s.h);
  s.stageSelection=-1;
  follow.lean=0;
  const gain=treePointerGain(s.mode,source);
  s.yaw-=gain*clamp(dx*k,-.5,.5);
  s.pitch=clamp(s.pitch+dy*k*gain*(globe?1.13:.75),-.67,.69);
  if(inertia){
    // Scale the velocity limits too, so a fast flick coasts less.
    const rate=k*gain/Math.max(time,10);
    c.vYaw=clamp(mix(c.vYaw,-1000*dx*rate,.47),-3.1*gain,3.1*gain);
    c.vPitch=clamp(mix(c.vPitch,760*dy*rate,.39),-1.2*gain,1.2*gain);
  }
  s.gust=gain*clamp(-dx*.09,-1.8,1.8);
}
function pull(hit,dx=0,dy=0){
  if(!hit)return;
  s.grab={...hit,dx,dy,pull:.52};
  if(s.opened<0)scene.burst(hit.i,hit,.96,.84);
}
function pullTo(dx,dy){
  if(!s.grab)return;
  const k=s.h*.48;
  s.grab.dx=clamp(dx/k*2.85,-1.52,1.52);
  s.grab.dy=clamp(-dy/k*2.85,-1.25,1.25);
  s.grab.pull=clamp(.31+Math.hypot(dx,dy)/k,.3,1.04);
}
function restingPrint(){
  return s.opened>=0&&s.inspect===1&&!s.calm&&c.zoom<=1.01&&s.zoom<=1.01&&!leaf.land&&Math.abs(leaf.roll.x)<.012;
}
function contact(x,y){
  if(restingPrint()){
    const hit=scene.restHit(x,y,s);
    if(hit&&(!leaf.deformed||leaf.corner))return hit;
  }
  return scene.pick(x,y);
}
function hoverAt(x,y) {
  const hit=contact(x,y);
  if(hit?.i!=null){
    if((s.hover!==hit.i||s.hit?.key!==hit.key) && !s.flight && performance.now()-lastEffectAt>950){
      scene.burst(hit.i,hit,.40,.82);lastEffectAt=performance.now();
    }
    s.hover=hit.i;s.hit=hit;canvas.classList.add('over');
  }else{
    blurHover();
    if(s.modeTree&&s.opened<0&&scene.stage?.starPosition&&scene.stage.isStar(x,y))canvas.classList.add('over');
  }
  return hit;
}
let lastEffectAt=0;
function pointerStart(x,y,id,kind='mouse',button=0) {
  if(panel())return;
  if(suppressTap){suppressTap=false;return}
  const t=performance.now();
  if(s.opened>=0)snowTrail.move(x,y);else if(s.modeTree)s.stageSelection=-1;
  pauseLook();interrupt();
  c.vYaw=c.vPitch=0;
  touchMap.set(id,{x,y});
  if(touchMap.size===2){
    const [a,b]=Array.from(touchMap.values());
    clearTimeout(pressTimer);leaf.end(true,t);s.grab=null;drag=null;snowTrail.clear();lastTap=0;
    pair={length:Math.max(15,Math.hypot(a.x-b.x,a.y-b.y)),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};
    return;
  }
  if(touchMap.size>2||pair)return;
  const hit=contact(x,y);
  if(kind!=='mouse'&&kind!=='pen')leaf.pointAt(null);
  lastMouse=null;
  drag={x,y,ox:x,oy:y,id,kind,hit,t,ot:t,moved:false,held:false};
  canvas.classList.add('dragging');
  if(hit){
    if(s.opened>=0){
      snowTrail.press(hit,x,y);
      if(c.zoom<=1.01&&leaf.begin(hit.uv,t))s.grab={...hit,dx:0,dy:0,pull:0};
    }
    else if(s.opened<0&&!scene.list[hit.i]?.stage?.mount?.lock){
      scene.shiver(hit.i,.15,-.12,hit.key);
      if(button===2||kind==='hand')pull(hit);
      else if(s.modeTree||kind!=='touch')pressTimer=setTimeout(()=>{
        if(drag&&drag.id===id&&!drag.moved&&!pair){
          drag.held=true;pull(hit);
          if(kind==='touch')navigator.vibrate?.(14);
        }
      },225);
    }
  }
}
function pointerMove(x,y,id,kind='mouse'){
  if(panel())return;
  if(s.opened>=0&&!pair)snowTrail.move(x,y);
  if(touchMap.has(id))touchMap.set(id,{x,y});
  if(pair&&touchMap.size>=2){
    const [a,b]=Array.from(touchMap.values()),len=Math.max(15,Math.hypot(a.x-b.x,a.y-b.y));
    const cx=(a.x+b.x)*.5,cy=(a.y+b.y)*.5;
    if(s.opened>=0){
      zoomAt(c.zoom*len/pair.length,cx,cy);c.panX+=cx-pair.cx;c.panY+=cy-pair.cy;limitPan();
    }else{
      walk(Math.log(len/pair.length)*2.45,0);
      turn(cx-pair.cx,cy-pair.cy,16,false,kind);
    }
    pair={length:len,cx,cy};
    return;
  }
  if(!drag){
    if(!pair&&kind!=='touch'){
      if(s.opened<0)hoverAt(x,y);
      else if(kind==='mouse'||kind==='pen')lastMouse={x,y};
    }
    return;
  }
  if(id!==drag.id)return;
  const ox=x-drag.ox,oy=y-drag.oy,dx=x-drag.x,dy=y-drag.y;
  if(!drag.moved&&Math.hypot(ox,oy)<(kind==='hand'?13:5))return;
  clearTimeout(pressTimer);drag.moved=true;
  const t=performance.now();
  if(!s.calm&&s.snow>0&&s.opened<0)scene.glow?.(x,y,drag.x,drag.y);
  if(s.grab){
    if(s.opened>=0)leaf.pull(ox,oy,s.fit.height,t);
    else pullTo(ox,oy);
    if(s.opened<0&&t-lastEffectAt>420&&Math.hypot(dx,dy)>4){
      scene.burst(s.grab.i,s.grab,.65,.65);lastEffectAt=t;
    }
  }else if(s.opened>=0){
    c.panX+=dx;c.panY+=dy;limitPan();
  }else{
    const gain=drag.kind==='mouse'?mouseGain:1;
    s.hover=-1;turn(dx*gain,dy*gain,t-drag.t,true,drag.kind);
  }
  drag.x=x;drag.y=y;drag.t=t;
}
function pointerEnd(x,y,id,cancel=false) {
  clearTimeout(pressTimer);touchMap.delete(id);
  if(pair){
    if(!touchMap.size){pair=null;canvas.classList.remove('dragging')}
    return;
  }
  if(!drag||id!==drag.id)return;
  const d=drag,now=performance.now();
  drag=null;canvas.classList.remove('dragging');
  if(now-d.t>105)c.vYaw=c.vPitch=0;
  if(s.grab){
    if(s.opened>=0){
      if(leaf.end(cancel,now))reportSide();
      if(!cancel&&(d.moved||now-d.ot>340))snowTrail.press(s.grab,x,y,true);
    }else if(d.moved)scene.shiver(s.grab.i,s.grab.dx*-1.3,s.grab.dy*-1.4,s.grab.key);
    s.grab=null;
  }
  if(s.opened>=0&&!cancel&&(d.kind==='mouse'||d.kind==='pen'))lastMouse={x,y};
  if(cancel)return;
  if(d.moved||d.held){
    lastTap=0;
    if(s.opened>=0&&!d.hit&&c.zoom<=1&&Math.abs(d.ox-x)>s.w*.24)step(Math.sign(d.ox-x));
    return;
  }
  if(s.opened>=0){
    if(!d.hit)closeArt();
    else if(now-lastTap<350){zoomAt(c.zoom>1.02?1:2.32,x,y);lastTap=0}
    else lastTap=now;
  }else if(d.hit)openArt(d.hit.i,false,d.hit);
  else if(s.modeTree&&scene.stage?.starPosition&&scene.stage.isStar(x,y)){
    if(s.mode==='posters')switchMode(s.mode,true);
    else {scene.stage.illuminate?.();scene.sweep(x,y)}
  }
  else if(quiet)setQuiet(false);
  else {
    if(s.mode==='posters'&&s.form>0&&scene.stage?.visible?.show)scene.stage.visible.sinceTap=0;
    scene.sweep(x,y);
  }
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
  if(s.locked||(e.button>0&&e.button!==2))return;
  canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});
  pointerStart(e.clientX,e.clientY,e.pointerId,e.pointerType,e.button);
});
canvas.addEventListener('pointermove',e=>{
  if(s.locked)return;
  if(!e.buttons&&(e.pointerType==='mouse'||e.pointerType==='pen'))aim(e.clientX,e.clientY,e);
  pointerMove(e.clientX,e.clientY,e.pointerId,e.pointerType);
});
canvas.addEventListener('pointerup',e=>pointerEnd(e.clientX,e.clientY,e.pointerId));
canvas.addEventListener('pointercancel',e=>pointerEnd(e.clientX,e.clientY,e.pointerId,true));
canvas.addEventListener('lostpointercapture',e=>{if(touchMap.has(e.pointerId))pointerEnd(e.clientX,e.clientY,e.pointerId,true)});
canvas.addEventListener('pointerleave',e=>{if(!drag&&!s.locked&&e.pointerType!=='touch'){pauseLook();blurHover()}});
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(panel())return;
  pauseLook();interrupt();blurHover();
  const mul=e.deltaMode===1?17:e.deltaMode===2?s.h:1;
  if(s.opened>=0){
    if(Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.5&&c.zoom>1){c.panX-=e.deltaX*mul;limitPan()}
    else zoomAt(c.zoom*Math.exp(-e.deltaY*mul*(e.ctrlKey?.011:.00255)),e.clientX,e.clientY);
  }else{
    if(s.modeTree&&Math.abs(e.deltaX)<=Math.abs(e.deltaY))modeZoom(-e.deltaY*mul*(e.ctrlKey?.012:.002));
    else if(Math.abs(e.deltaX)>Math.abs(e.deltaY)*.5)turn((s.modeTree?-1:1)*e.deltaX*mul,0,12,false,'wheel');
    else c.walk=clamp(c.walk-e.deltaY*mul*(e.ctrlKey?.031:.0045),-1.35,1.35);
  }
},{passive:false});
const preventTouch=e=>{if(e.target===canvas)e.preventDefault()};
for(const name of ['gesturestart','gesturechange','gestureend'])document.addEventListener(name,preventTouch,{passive:false});
const stopJoystick=movementPad($('movement'),$('joy'),c,()=>{pauseLook();interrupt();blurHover()});
function openTarget(){
  const hit=scene.pick(s.w/2,s.h/2);
  if(hit)openArt(hit.i,false,hit);
  else scene.sweep(s.w/2,s.h/2);
}
const game=freeLook({main,canvas,button:$('game'),help:$('gameHelp'),crosshair:$('crosshair'),s,c,
  allowed:()=>!panel()&&!sensors.calibrating,
  reset:()=>{interrupt();endGesture();emptyInput();blurHover();s.aimX=0},
  hit:openTarget,notice:say
});
$('game').onclick=()=>{hideOptions();game.toggle()};
$('guideGame').onclick=()=>{openedFrom=canvas;$('guide').close();game.toggle()};

function onKey(e) {
  const code=e.code;
  if(sensors.calibrating){if(code==='Escape')sensors.skip?.();return}
  if(code==='Tab')main.classList.add('keyboard-mode');
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(code==='Escape'){
    if(s.locked||game.justLeft()){game.stop();return}
    if(panel()){
      if(!$('options').hidden){hideOptions();$('settings').focus()}
      return;
    }
    if(quiet)setQuiet(false);
    else if(s.opened>=0)closeArt();
    else if(tour)interrupt();
    else if(s.realWorld)sensors.exitRoom?.();
    else if(sensors.active)sensors.dispose();
    else returnHome();
    return;
  }
  if(panel())return;
  if(e.target.closest?.('button,input')&&(code==='Space'||code==='Enter'))return;
  const movement=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','KeyQ','KeyE','ShiftLeft','ShiftRight'];
  if(movement.includes(code)){
    e.preventDefault();
    if(!code.startsWith('Shift')&&!c.keys.has(code)){
      if(s.modeTree||s.opened>=0)pauseLook();
      interrupt();blurHover();
    }
    if(!s.modeTree&&s.opened<0&&direction[code]&&!c.keys.has(code))stepTime.set(code,0);
    c.keys.add(code);return;
  }
  if(e.repeat)return;
  if(s.locked&&(code==='Enter'||code==='Space')){e.preventDefault();openTarget();return}
  const actions={
    KeyL:game.toggle,KeyT:turnPrint,
    ArrowLeft:()=>step(-1),ArrowRight:()=>step(1),
    Enter:()=>s.opened>=0?closeArt():openArt(s.hover>=0?s.hover:s.active,false,s.hit),
    Space:()=>s.opened>=0?zoomAt(c.zoom>1.1?1:2.2):openArt(s.active),
    KeyR:()=>{if(s.opened>=0)centerZoom();else returnHome()},
    KeyV:()=>navigateMode(modes[(modes.indexOf(s.mode)+1)%3]),
    KeyI:()=>setQuiet(!quiet),KeyF:fullscreen,KeyH:guide,Slash:guide,
    KeyG:cameraDialog,KeyM:()=>modal($('index')),
    Equal:()=>s.opened>=0?zoomAt(c.zoom*1.3):c.walk=.6,
    Minus:()=>s.opened>=0?zoomAt(c.zoom/1.3):c.walk=-.6
  };
  if(s.mode==='posters'&&s.opened<0){
    if(code==='BracketLeft'||code==='BracketRight'){e.preventDefault();turnPage(code==='BracketLeft'?-1:1);return}
    if(code==='KeyP'){e.preventDefault();playShows(!auto);return}
  }
  if(/^Digit[0-9]$/.test(code))navTo(idx(Number(code.slice(5))-1));
  else if(actions[code]){e.preventDefault();actions[code]()}
}
window.addEventListener('keydown',onKey);
window.addEventListener('keyup',e=>{
  const code=e.code;
  c.keys.delete(code);
  const held=stepTime.get(code);stepTime.delete(code);
  if(held==null||s.modeTree||s.opened>=0||panel()||held>=.12)return;
  // A brief tap can fall entirely between display frames. Carry the
  // remainder of one small footstep through the same collision solver.
  const [z,x]=direction[code],step=(.12-held)*2.02;
  c.walk=clamp(c.walk+step*z,-1.5,1.5);
  c.slide=clamp(c.slide+step*x,-1.5,1.5);
});
window.addEventListener('blur',()=>{emptyInput();endGesture();blurHover()});
window.addEventListener('resize',()=>{
  s.w=innerWidth;s.h=innerHeight;
  fit();limitPan();scene.resize(s);endGesture();stopJoystick();pauseLook();blurHover();
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){emptyInput();endGesture();stopTour();sensors.hidden?.()}
});
window.addEventListener('pagehide',()=>{sensors.dispose();sensors.exitRoom?.()});
function walk(forward,right){
  if(s.modeTree){if(forward)modeZoom(forward*.47);s.yaw+=right*.82*turnGain();s.stageSelection=-1;return 0}
  return advance(s,forward,right);
}
const down=k=>Number(c.keys.has(k));
function simulate(dt,now) {
  const tr=c.tracking;
  const modalOpen=panel();
  if(tour&&now>tour&&!modalOpen){navTo(s.active+1,true);tour=now+5100}
  const dirX=down('KeyD')-down('KeyA'), dirZ=down('KeyW')+down('ArrowUp')-down('KeyS')-down('ArrowDown');
  const rate=s.calm?1000:12;
  const tracking=!s.locked&&!modalOpen&&!tour&&!s.flight&&!sensors.calibrating;
  const eyeControl=tracking&&tr.looking&&!drag&&!pair&&(!follow.point||now-follow.last>720);
  if(eyeControl){
    if(follow.point)pauseLook();
    const drift=s.calm?0:tr.turn;
    if(s.opened<0){
      s.aimX=approach(s.aimX,tr.gx,9,dt);
      s.yaw+=drift*dt*turnGain();
      s.pitch=approach(s.pitch,tr.gy*turnGain(),9.2,dt);
      s.gust=clamp(s.gust+drift*.9*dt,-1.2,1.2);
    }else if(c.zoom>1.03){
      c.panX-=drift*dt*540;c.panY+=tr.gy*dt*810;limitPan();
    }
  }
  s.panX=approach(s.panX,tracking&&s.opened<0?tr.headX*turnGain():0,11,dt);
  s.panY=approach(s.panY,tracking&&s.opened<0?tr.headY*turnGain():0,11,dt);
  s.lift=approach(s.lift,tracking?tr.headY*.1:0,9,dt);
  s.shift=approach(s.shift,tracking?tr.headX*.12:0,9,dt);
  s.bank=approach(s.bank,tracking?tr.bank:0,9,dt);
  let pace=0;
  if(s.flight){
    const p=s.flight;
    p.elapsed+=dt;
    const t=smooth(0,p.duration,p.elapsed);
    s.pitch=mix(p.pitch,p.endPitch||0,t);
    s.yaw=p.base+p.angle*t;
    if(t>=1){s.flight=null;c.vYaw=c.vPitch=0}
  }else if(s.opened<0&&!modalOpen) {
    if(!eyeControl)followMouse(dt,now);
    if(!drag&&!pair){
      if(!s.calm){s.yaw+=c.vYaw*dt;s.pitch+=c.vPitch*dt}
      c.vYaw*=Math.exp(-9*dt/turnGain());c.vPitch*=Math.exp(-10*dt/turnGain());
      s.yaw+=(down('KeyE')-down('KeyQ'))*dt*1.26*turnGain();
    }
    s.pitch=s.modeTree?clamp(s.pitch,-.67,.69):clamp(s.pitch,-.95,.95);
    const speed=down('ShiftLeft')||down('ShiftRight')?3.75:2.02;
    const x=dirX+c.joyX+(tracking?tr.bodyX:0),z=dirZ+c.joyY+(tracking?tr.bodyZ:0);
    const length=Math.max(Math.hypot(x,z),1);
    const acceleration=s.modeTree?10:17,braking=s.modeTree?10:28;
    c.vx=approach(c.vx,x*speed/length,x?acceleration:braking,dt);
    c.vz=approach(c.vz,z*speed/length,z?acceleration:braking,dt);
    for(const [code,time] of stepTime)stepTime.set(code,time+dt);
    const step=1-Math.exp(-(s.calm?28:14)*dt);
    const advancing=c.walk*step,sliding=c.slide*step;
    c.walk-=advancing;c.slide-=sliding;
    if(Math.hypot(c.vx,c.vz)>.01||Math.hypot(advancing,sliding)>.00015){
      const distance=walk(c.vz*dt+advancing,c.vx*dt+sliding);
      pace=Math.min(distance/dt,3.75);
      c.foot+=distance*4.4;
    }
  }else if(s.opened>=0&&!modalOpen){
    if(dirZ||dirX){
      if(c.zoom<1.01&&dirZ>0)zoomAt(1.5);
      c.panX-=dirX*dt*510;c.panY+=dirZ*dt*510;limitPan();
    }
  }
  s.bob=s.calm?0:approach(s.bob,Math.sin(c.foot)*.022*clamp(pace/2),18,dt);
  s.fov=approach(s.fov,1+tr.near*(s.opened<0?1:0)-(s.calm?0:clamp(pace/2)*.013),8,dt);
  s.lens=approach(s.lens,clamp(c.lens+(s.calm?0:Math.abs(s.gust)*.048)),10,dt);
  s.gust*=Math.exp(-2.2*dt);
  s.inspect=approach(s.inspect,s.opened>=0?1:0,s.calm?1000:8.8,dt);
  if(s.inspect>.999)s.inspect=1;
  if(s.inspect<.001)s.inspect=0;
  s.zoom=approach(s.zoom,clamp(c.zoom*(1+Math.max(0,tr.near)*1.75),1,5),rate+6,dt);
  s.pan.x=approach(s.pan.x,c.panX,rate+9,dt);s.pan.y=approach(s.pan.y,c.panY,rate+9,dt);
  s.tiltX=approach(s.tiltX,s.opened>=0?tr.headX*.27:0,10,dt);
  s.tiltY=approach(s.tiltY,s.opened>=0?-tr.headY*.23:0,10,dt);
  if(s.opened>=0){
    const label=Math.round(s.zoom*100)+'%';
    const fitButton=$('fit');
    if(fitButton.dataset.scale!==label){
      fitButton.dataset.scale=label;
      fitButton.setAttribute('aria-label','Масштаб '+label+'. Вписать плакат в экран');
    }
    $('minus').disabled=c.zoom<=1.001;$('plus').disabled=c.zoom>=4.99;
  }
}

// Each composition has its own bookmark and retains all 10 source prints.
const modes=['gallery','posters','tree'];
const titles=['Галерея','Анимации','3D-ёлка'];
const choices=Array.from($('modes').querySelectorAll('button'));
function modeZoom(delta){
  s.stageZoom=clamp(s.stageZoom*Math.exp(delta*(s.mode==='tree'?.84:1)),.72,3.65);
  $('stageIn').disabled=s.stageZoom>=3.644;$('stageOut').disabled=s.stageZoom<=.721;
}
let auto=false,playtime=0;
const showLength=11;
function playShows(next){
  auto=next;playtime=0;
  const button=$('formAuto');
  button.setAttribute('aria-pressed',String(auto));
  button.setAttribute('aria-label',auto?'Остановить показ':'Смотреть подряд');
  button.innerHTML=icon(auto?'pause':'play');
  button.style.setProperty('--playback','0%');
  if(auto){interrupt();emptyInput();blurHover()}
}
function turnPage(step,automatic=false){
  changeForm(s.form+step,automatic);
}
function changeForm(n,automatic=false){
  if(!automatic)playShows(false);
  const hide=quiet;
  s.form=choice(n);
  const hash=linkFor(s.form);
  try{history.replaceState(null,'',hash)}catch{if(location.hash!==hash){location.hash=hash;return}}
  switchMode(hash.slice(1));
  if(hide)setQuiet(true);
}
function scheduleShows(dt){
  s.intermission=!!(panel()||document.hidden);
  if(!auto||s.mode!=='posters'||s.intermission||s.opened>=0||s.inspect>.001||s.grab||s.dragging||s.hover>=0||s.flight||tour)return;
  playtime+=dt;
  $('formAuto').style.setProperty('--playback',(playtime/showLength*100).toFixed(2)+'%');
  if(playtime>=showLength)turnPage(1,true);
}
$('formPrev').onclick=()=>turnPage(-1);
$('formNext').onclick=()=>turnPage(1);
$('formAuto').onclick=()=>playShows(!auto);
setupShows({$,s,modal,select(n,start=false){
  changeForm(n);
  if(start)playShows(true);
},texture:i=>scene.list[i]?.preview.image});
// Lift the previous exposure before showing the new silhouette. Stage physics
// and input stay live while the outgoing frame darkens.
let dissolve;
function leaveStage(next){
  dissolve?.remove();dissolve=null;
  if((!s.modeTree&&next==='gallery')||s.calm||s.realWorld||s.opened>=0||s.inspect>.04||!ready)return;
  if(s.modeTree&&!scene.stage?.root.visible)return;
  const source=scene.graphics?canvas:$('fallback').firstElementChild;
  if(!source||!source.width)return;
  const last=document.createElement('canvas');
  last.width=source.width;last.height=source.height;
  const curtain=document.createElement('div');curtain.id='departing';
  curtain.setAttribute('aria-hidden','true');curtain.append(last);
  if(scene.graphics){
    // A non-preserved WebGL buffer is cleared after presentation. Render
    // its current state once more, without advancing the physics.
    scene.renderer.clear();
    scene.renderer.render(scene.view,scene.camera);
  }
  last.getContext('2d').drawImage(source,0,0);
  const retire=e=>{
    if(e.target!==curtain)return;
    curtain.remove();if(curtain===dissolve)dissolve=null;
  };
  curtain.addEventListener('animationend',retire);
  curtain.addEventListener('animationcancel',retire);
  $('fallback').after(curtain);
  dissolve=curtain;
}
function switchMode(key,replay=false){
  const [mode,slug]=key.split('/');
  key=mode;
  leaveStage(mode);
  pauseLook();follow.lean=0;
  if(replay&&s.calm)$('replay').animate([{opacity:.63},{opacity:1}],{duration:181});
  if(key==='posters'&&(slug||!replay))s.form=findForm(slug);
  if(key==='posters'&&slug&&forms[s.form].id!==slug){
    try{history.replaceState(null,'',linkFor(s.form))}catch{location.hash=linkFor(s.form)}
  }
  if(key!=='posters')playShows(false);
  playtime=0;
  if(!modes.includes(key))key='gallery';
  const modeTree=key!=='gallery';
  if(s.opened>=0)closeArt();
  s.inspect=0;
  hideOptions();interrupt();endGesture();emptyInput();blurHover();setQuiet(false);
  if(s.realWorld&&modeTree)sensors.exitRoom?.();
  Object.assign(s,{mode:key,modeTree,yaw:0,displayKey:null,bob:0,pitch:0,x:0,z:0,panX:0,panY:0,aimX:0,stageSelection:-1,stageZoom:key==='tree'?mix(1.65,1.72,smooth(.53,1.1,s.w/s.h)):1,replay:replay&&!s.calm,stamp:s.stamp+1});
  select(0);modeZoom(0);
  main.dataset.mode=key;main.classList.toggle('stage',modeTree);
  $('stageActions').hidden=!modeTree;
  $('reels').hidden=key!=='posters';
  $('formName').textContent=forms[s.form].title;
  $('formMenu').setAttribute('aria-label',forms[s.form].title+'. Выбрать анимацию');
  $('room').hidden=modeTree||s.realWorld;
  $('lens').parentNode.hidden=$('speedLine').hidden=modeTree;game.refresh();
  $('printTourName').textContent=key==='posters'?'Показ плакатов':'Автопоказ';
  const rev=key==='tree'?'Вернуть ёлку в исходное положение':s.form?'Повторить анимацию':'Повторить сборку';
  $('replay').setAttribute('aria-label',rev);
  for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.mode===key));
  document.title=modeTree?(key==='posters'?forms[s.form].title:titles[modes.indexOf(key)])+' · Галерея киноплакатов':'Галерея киноплакатов';
  canvas.setAttribute('aria-label',modeTree?titles[modes.indexOf(key)]+'. Потяните для поворота. Колесо меняет масштаб. Нажмите на плакат, чтобы открыть.':'Бесконечная галерея киноплакатов. W и S для шага вперёд и назад, A и D для обхода. Ведите мышь для обзора, нажмите на плакат для просмотра. Справка по клавише H.');
}
function navigateMode(key){
  if(s.mode===key){switchMode(key,true);return}
  const hash=key==='posters'?linkFor(s.form):'#'+key;
  if(location.hash!==hash)location.hash=hash;
  else switchMode(key);
}
for(const button of choices)button.onclick=()=>navigateMode(button.dataset.mode);
$('replay').onclick=()=>switchMode(s.mode,true);
$('stageIn').onclick=()=>modeZoom(.28);
$('stageOut').onclick=()=>modeZoom(-.28);
window.addEventListener('hashchange',()=>switchMode(location.hash.slice(1)));
switchMode(location.hash.slice(1));
follow.first=!s.modeTree;
fit();
if(!document.fonts.check('600 48px Onest','Один дома 3D')){
  fontLoad.then(()=>{scene.refreshLabels();fit()});
}

let then=performance.now(),frames=0,average=16,lastAdapt=then;
function frame(now) {
  const elapsed=now-then;
  then=now;
  const dt=clamp(elapsed/1000,.001,.052);
  s.dragging=!!(drag||pair);
  sensors.tick(now,dt);
  scheduleShows(dt);
  if(ready&&$('formDialog').open&&!sensors.active){
    // The animation chooser has its own loop, restricted to visible previews.
    requestAnimationFrame(frame);return;
  }
  simulate(dt,now);
  updateLabels();
  if(s.opened>=0&&!drag){
    const at=lastMouse&&!pair&&!panel()&&restingPrint()?scene.restHit(lastMouse.x,lastMouse.y,s):null;
    leaf.pointAt(at?.uv,s.fit.height);
  }
  leaf.tick(s,dt);
  snowTrail.tick(dt);
  scene.draw(s,dt);
  if(s.opened>=0&&leaf.travel)snowTrail.shed(scene);
  if(s.locked){
    $('crosshair').classList.toggle('focused',!!scene.pick(s.w/2,s.h/2));
  }else if(follow.point&&!drag&&!pair&&!panel()&&s.opened<0&&(!sensors.active||now-follow.last<250)){
    const p=follow.point;
    if(now-follow.last<350||Math.abs(follow.edge)>.05||(!s.modeTree&&(c.keys.size||Math.hypot(c.vx,c.vz)>.01)))hoverAt(p.x,p.y);
  }
  if(scene.shaderError){fallback().then(()=>requestAnimationFrame(frame));return}
  // Reveal a rendered frame as soon as the central image is present.
  // Do not wait for an image behind the visitor or an optional feature.
  if(!ready && (scene.list[0].ready || (scene.loaded && (scene.list[0].failed || now>scene.startDeadline))))show();
  if(!document.hidden&&!panel()&&elapsed<125&&frames++>36){
    average=mix(average,elapsed,.035);
    if(scene.graphics&&now-lastAdapt>4200){
      const old=scene.displayScale;
      if(average>32)scene.displayScale=Math.max(.65,old-.15);
      else if(average<18&&old<1)scene.displayScale=Math.min(1,old+.06);
      if(scene.displayScale!==old)scene.resize(s);
      lastAdapt=now;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setTimeout(()=>{if(!ready&&!scene.loaded&&scene.failed<works.length)$('loading').textContent='Плакаты загружаются дольше обычного…'},4800);
const api={state:s,c,sensors,$,modal,panel,say,openArt,closeArt,zoomAt,centerZoom,walk,step,turn,interrupt,hoverAt,
  resetInput:emptyInput,magic:(x,y)=>snowTrail.move(x,y),canDwell:()=>!tour&&!drag&&!pair&&performance.now()-follow.last>780,
  panBy:(x,y)=>{c.panX+=x;c.panY+=y;limitPan()},pointerStart,pointerMove,pointerEnd,endGesture,blurHover,getScene:()=>scene};
try{initSensors(api)}catch(e){
  console.error('Камера недоступна.',e);
  $('startCamera').onclick=$('startRoom').onclick=()=>{
    const box=$($('camera').open?'camMsg':'arMsg');box.textContent='Откройте выставку через HTTPS или на локальном сервере и обновите страницу.';box.hidden=false;
  };
}

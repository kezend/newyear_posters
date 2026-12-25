import {clamp,smooth} from './math.js'

// A pad owns exactly one pointer. The other hand goes straight to the
// scene, so a simultaneous look gesture can never turn into a pinch.
export function movementPad(pad,knob,c,start){
  const touch=matchMedia('(any-pointer:coarse)');
  let finger=null,box;
  function reset(){
    const id=finger;
    finger=null;
    c.joyX=c.joyY=0;
    pad.classList.remove('steering','pushed');
    pad.style.removeProperty('--angle');
    knob.style.removeProperty('transform');
    if(id!==null&&pad.hasPointerCapture(id))pad.releasePointerCapture(id);
  }
  function move(e){
    if(finger!==e.pointerId)return;
    const dx=e.clientX-box.left-box.width/2,dy=e.clientY-box.top-box.height/2;
    const r=Math.hypot(dx,dy),unit=box.width;
    const f=clamp((r-unit*.066)/(unit*.246));
    const force=f*(.66+.34*f);
    const x=dx/Math.max(r,.01),y=dy/Math.max(r,.01);
    c.joyX=x*force;c.joyY=-y*force;
    const lift=unit*.216*f;
    knob.style.transform='translate3d('+x*lift+'px,'+y*lift+'px,0)';
    pad.classList.toggle('pushed',f>0);
    if(f>0)pad.style.setProperty('--angle',Math.atan2(dx,-dy)+'rad');
  }
  pad.addEventListener('pointerdown',e=>{
    if(finger!==null||e.button!==0)return;
    e.preventDefault();
    start();
    finger=e.pointerId;
    pad.setPointerCapture(finger);
    box=pad.getBoundingClientRect();
    pad.classList.add('steering');move(e);
  });
  pad.addEventListener('pointermove',move);
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    pad.addEventListener(type,e=>{if(e.pointerId===finger)reset()});
  }
  pad.addEventListener('contextmenu',e=>e.preventDefault());
  // Preserve a discrete step for keyboard and switch-control activation.
  pad.addEventListener('click',e=>{
    if(!e.detail&&finger===null){start();c.walk=.32}
  });
  const refresh=()=>{reset();pad.hidden=!touch.matches};
  touch.addEventListener?.('change',refresh);refresh();
  return reset;
}

// Mouse travel is calibrated independently from swipes, hand tracking,
// zoom and keyboard movement. The personal speed setting still multiplies it.
export const mouseGain=.88;

// The close view of the fir amplifies small screen movements. Keep this
// tuning local to direct manipulation, including trackpad rotation.
export function treePointerGain(mode,source){
  if(mode!=='tree')return 1;
  return (source==='mouse'||source==='touch'||source==='pen'||source==='wheel') ? .7 : 1;
}

// Relative rotation also works while the browser cursor is free. A short
// time-based filter absorbs pixel noise without reducing the distance of
// a fast flick. Vertical pitch is clamped so reversing feels immediate.
export function lookDelta(s,c,dx,dy,touch=false){
  const unit=touch?2.38/Math.max(350,Math.min(s.w,s.h)):2.09/clamp(s.w,780,1536);
  const vertical=touch?unit*.79:clamp(1.65/s.h,unit*.71,unit*1.52);
  s.yaw+=dx*unit*c.sensitivity;
  s.pitch=clamp(s.pitch-dy*vertical*c.sensitivity,-.95,.95);
  s.gust=clamp(s.gust+dx*unit*1.4,-1.2,1.2);
}
export function followPlayer(s,c,f,dt,now){
  const alpha=s.calm?1:1-Math.exp(-39*dt);
  const edge=s.calm?0:f.edge*smooth(.055,.28,(now-f.last)*.001);
  lookDelta(s,c,f.dx*alpha,f.dy*alpha);
  f.dx*=1-alpha;f.dy*=1-alpha;
  s.yaw+=edge*dt*c.sensitivity;
  s.aimX+=(f.point.nx-s.aimX)*(1-Math.exp(-17*dt));
}

// Only a deliberate user gesture may capture the mouse. Ordinary hover,
// touch and keyboard controls remain usable inside restricted embeds.
export function freeLook({main,canvas,button,help,crosshair,s,c,allowed,reset,hit,notice}){
  let wanted=false,exited=-Infinity;
  const fine=matchMedia('(any-pointer:fine)');
  const offered=()=>fine.matches&&typeof canvas.requestPointerLock==='function';
  const eligible=()=>s.mode==='gallery'&&!s.realWorld&&s.opened<0;
  const active=()=>document.pointerLockElement===canvas;
  function refresh(){button.hidden=!offered()||!eligible();help.hidden=button.hidden}
  function stop(){
    wanted=false;
    if(active())document.exitPointerLock();
  }
  function denied(){
    if(!wanted)return;
    wanted=false;
    notice('Браузер не разрешил захват курсора. Для обзора ведите мышь к краю экрана.',4200);
  }
  async function toggle(){
    if(active()||wanted){stop();return}
    if(!eligible()||!allowed())return;
    if(!offered()){notice('Ведите мышь к краю экрана, чтобы повернуться.');return}
    reset();canvas.focus({preventScroll:true});wanted=true;
    try{await canvas.requestPointerLock()}catch{denied()}
  }
  fine.addEventListener?.('change',refresh);
  document.addEventListener('pointerlockerror',denied);
  document.addEventListener('pointerlockchange',()=>{
    const locked=active();
    if(locked&&(!wanted||!eligible()||!allowed())){stop();return}
    if(locked===!!s.locked)return;
    main.classList.toggle('playing',locked);crosshair.hidden=!locked;
    s.locked=locked;
    if(locked)notice('Щелчок открывает плакат. Esc возвращает курсор.',2400);
    else{
      wanted=false;exited=performance.now();
      reset();notice('',0);
    }
  });
  document.addEventListener('mousemove',e=>{
    if(!s.locked||!active()||!eligible()||!allowed())return;
    lookDelta(s,c,e.movementX*mouseGain,e.movementY*mouseGain);
  });
  canvas.addEventListener('mousedown',e=>{
    if(s.locked&&e.button===0&&eligible()&&allowed()){e.preventDefault();hit()}
  });
  refresh();
  return {refresh,toggle,stop,justLeft:()=>performance.now()-exited<220};
}

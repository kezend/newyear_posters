import {mix,clamp,smooth,approach} from './math.js'

// Image coordinates are unmirrored. Both eyes use the same left-to-right
// basis. Normalize distances against the width of each eye, not frame pixels.
const distance=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
function eye(f,a,b,top,bottom,iris,aspect){
  const l=f[a],r=f[b],w=distance(l,r,aspect);
  if(w<.012)return;
  const ex=(r.x-l.x)*aspect/w,ey=(r.y-l.y)/w;
  let x=0,y=0,n=0;
  for(let k=0;k<5;k++){
    const mark=f[iris+k];if(!mark)continue;
    const weight=k===0?4:1;
    x+=weight*mark.x;y+=weight*mark.y;n+=weight;
  }
  if(!n)return;
  const px=(x/n-(l.x+r.x)*.5)*aspect/w, py=(y/n-(l.y+r.y)*.5)/w;
  const opening=distance(f[top],f[bottom],aspect)/w;
  return {x:px*ex+py*ey,y:py*ex-px*ey,open:opening};
}
export function facePose(f,aspect){
  const span=distance(f[33],f[263],aspect);
  if(span<.055)return;
  const l=eye(f,33,133,159,145,468,aspect),r=eye(f,362,263,386,374,473,aspect);
  if(!l||!r)return;
  const cx=(f[33].x+f[263].x)*.5,cy=(f[33].y+f[263].y)*.5;
  const bank=Math.atan2(f[263].y-f[33].y,(f[263].x-f[33].x)*aspect);
  const dx=(f[1].x-cx)*aspect/span,dy=(f[1].y-cy)/span;
  const nx=dx*Math.cos(bank)+dy*Math.sin(bank),ny=dy*Math.cos(bank)-dx*Math.sin(bank);
  let yaw=nx*2.42,pitch=(ny-.27)*2.4;
  const m=f.matrix;
  if(m?.length===16&&m[10]>.25){
    // Choose the indexing convention by the position of the translation.
    const col=Math.abs(m[14])>=Math.abs(m[11]);
    const a=m[col?8:2],b=m[col?9:6],c=m[10];
    yaw=mix(yaw,Math.atan2(a,c),.78);
    pitch=mix(pitch,Math.atan2(-b,Math.hypot(a,c)),.82);
  }
  const w=clamp(l.open/Math.max(.02,l.open+r.open),.27,.73);
  return {yaw,pitch,bank,cx,cy,size:span,gx:mix(r.x,l.x,w),gy:mix(r.y,l.y,w),
    open:(l.open+r.open)*.5, disparity:Math.abs(l.x-r.x)+Math.abs(l.y-r.y)};
}
const median=a=>{const sorted=[...a].sort((a,b)=>a-b),k=sorted.length>>1;return sorted.length%2?sorted[k]:(sorted[k-1]+sorted[k])*.5}
export function typical(samples){
  return Object.fromEntries(Object.keys(samples[0]).map(k=>[k,median(samples.map(p=>p[k]))]));
}
export class PoseFilter {
  constructor(){this.recent=[];this.filtered=null;this.last=0}
  push(pose,now){
    const elapsed=clamp((now-this.last)/1000,.01,.17);
    if(now-this.last>290){this.recent.length=0;this.filtered=null}
    this.last=now;
    this.recent.push(pose);
    if(this.recent.length>3)this.recent.shift();
    const p=typical(this.recent);
    const f=this.filtered??={...p};
    for(const k of Object.keys(p)){
      const isEye=k==='gx'||k==='gy';
      const distance=Math.abs(f[k]-p[k]);
      const rate=isEye?7+18*smooth(.003,.029,distance):10+20*smooth(.008,.115,distance);
      f[k]=approach(f[k],p[k],rate,elapsed);
    }
    return f;
  }
}
// Calibrated local basis in pupil space. Measure horizontal and vertical
// movement separately to account for camera angle, glasses and head pitch.
const pupil=(p,c)=>({x:p.gx-c.gx+.075*(p.yaw-c.yaw), y:p.gy-c.gy+.053*(p.pitch-c.pitch)});
const presets=[[.5,.5],[.14,.5],[.86,.5],[.5,.165],[.5,.835]];
export function eyeMap(samples){
  const center=samples[0];
  const pts=samples.map(p=>pupil(p,center));
  let a=-.102,b=0,c=0,d=.069;
  let fitted=false;
  if(pts.length===5){
    const [,L,R,T,B]=pts;
    const dx=(R.x-L.x)/1.44,dy=(B.y-T.y)/1.34;
    if(dx<-.016&&dx>-.31){a=clamp(dx,-.23,-.028);c=clamp((R.y-L.y)/1.44,-.28*Math.abs(a),.28*Math.abs(a))}
    if(dy>.009&&dy<.22){d=clamp(dy,.022,.165);b=clamp((B.x-T.x)/1.34,-d*.3,d*.3)}
    fitted=dx<-.016&&dy>.009;
  }
  const determinant=a*d-b*c;
  return {fitted,read(p){
    const raw=pupil(p,center);
    return {x:clamp((d*raw.x-b*raw.y)/determinant,-1.08,1.08),y:clamp((a*raw.y-c*raw.x)/determinant,-1.08,1.08)};
  }};
}

export class Calibration{
  constructor(api,eyes,done){
    this.api=api;this.done=done;
    this.$=api.$;this.points=eyes?presets:presets.slice(0,1);
    this.samples=[];this.buffer=[];this.started=performance.now();this.changed=this.started;this.seen=0;
    this.el=this.$('calibration');this.dot=this.$('target');
    api.endGesture();api.blurHover();api.interrupt();api.resetInput();
    this.$('gallery').inert=true;
    this.el.hidden=false;api.sensors.calibrating=true;
    this.$('calTitle').textContent=eyes?'Следите глазами за точкой':'Смотрите прямо на точку';
    this.$('skipCal').onclick=()=>this.stop();
    this.$('stopCal').onclick=()=>api.sensors.dispose();
    this.$('skipCal').focus({preventScroll:true});this.place();
  }
  place(){
    const n=this.samples.length,[x,y]=this.points[n];
    this.dot.style.left=x*100+'%';this.dot.style.top=y*100+'%';
    this.dot.style.setProperty('--done','0%');
    this.$('calText').textContent=n?'Старайтесь не поворачивать голову':'Держите голову прямо';
  }
  collect(p,now){
    if(this.ended||!p||p.open<.09)return;
    if(now-this.seen>280)this.buffer.length=0;
    this.seen=now;
    const center=this.samples[0];
    const time=now-this.changed;
    if(time<(center?515:680))return;
    if(center&&(p.open<center.open*.55||Math.abs(p.yaw-center.yaw)>.26||Math.abs(p.pitch-center.pitch)>.25)){
      this.$('calText').textContent='Держите голову прямо и двигайте только глазами';
      this.buffer.length=0;return;
    }
    this.$('calText').textContent=this.points.length>1?'Задержите взгляд, пока круг не замкнётся':'Секунду, определяю положение головы';
    if(!this.buffer.length)this.from=now;
    this.buffer.push(p);
    const progress=clamp(Math.min((now-this.from)/485,this.buffer.length/7));
    this.dot.style.setProperty('--done',Math.round(progress*100)+'%');
    if(progress<1)return;
    this.samples.push(typical(this.buffer));this.changed=now;this.buffer=[];
    if(this.samples.length===this.points.length)this.stop();
    else this.place();
  }
  tick(now){
    if(this.ended)return;
    if(now-this.changed>10000||now-this.started>32000){this.stop();return}
    if(now-this.seen>670&&now-this.changed>940){
      this.$('calText').textContent='Покажите лицо камере и посмотрите на точку';
      this.dot.style.setProperty('--done','0%');
    }
  }
  stop(cancelled=false){
    if(this.ended)return;
    this.ended=true;
    this.el.hidden=true;this.api.sensors.calibrating=false;
    this.$('gallery').inert=false;
    if(!cancelled){
      this.$('space').focus({preventScroll:true});
      this.done(this.samples);
    }
  }
}

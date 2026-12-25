import {facePose,eyeMap,PoseFilter,Calibration,typical} from './gaze.js'
import {clamp,mix,smooth,approach} from './math.js'

const dead=(n,t)=>(Math.abs(n)>t?n-Math.sign(n)*t:0);
const dist=(a,b,r=1)=>Math.hypot((a.x-b.x)*r,a.y-b.y);
const blank=()=>({headX:0,headY:0,bank:0,near:0,bodyZ:0,bodyX:0,gx:0,gy:0,looking:false,turn:0});
const hx=(a,b)=>(a.x+b.x)*.5;
const hy=(a,b)=>(a.y+b.y)*.5;

function bodyPose(p,aspect){
  if(!p||!p.every(v=>v&&(v.visibility??1)>.55))return null;
  const size=dist(p[0],p[1],aspect);
  return size>.095?{x:hx(...p),size}:null;
}
function handPose(h,aspect){
  const size=Math.max(dist(h[5],h[17],aspect),dist(h[0],h[9],aspect)*.83);
  if(size<.036)return null;
  const folded=[8,12,16,20].filter(k=>dist(h[k],h[0],aspect)<1.09*dist(h[k-2],h[0],aspect)).length;
  const gap=dist(h[4],h[8],aspect)/size;
  return {x:h[8].x,y:h[8].y,base:h[9],fist:folded===4,gap};
}
function average(list){
  const out={...list[0]};
  for(const k of Object.keys(out))out[k]=list.reduce((s,p)=>s+p[k],0)/list.length;
  return out;
}

export class Tracker {
  constructor(api,options){
    this.api=api;this.options=options;this.s=api.state;
    this.t=api.c.tracking;
    this.handNodes=['reticle','other'].map(api.$);
    this.eyeNode=api.$('gaze');
    this.reset();
  }
  reset(){
    this.clear();
    this.filter=new PoseFilter();this.map=null;
    this.samples={face:[],body:[]};this.neutral={};
    this.lastFace=this.lastBody=this.lastHand=-Infinity;
    this.calibrating=this.options.head||this.options.eyes||this.options.body;
  }
  clear(){
    this.guide?.stop(true);this.guide=null;this.steady=null;
    this.release();
    Object.assign(this.t,blank());
    this.eyeNode.hidden=true;
    this.blinkStart=0;this.blinked=false;this.lock=0;this.dwelling=null;this.eye=null;
    this.slots=[null,null];this.hasHand=false;
  }
  release(){
    for(const h of this.slots||[])if(h?.pressed)this.api.pointerEnd(h.x,h.y,h.id,true);
    if(this.hasHand)this.api.blurHover();
    for(const n of this.handNodes)n.hidden=true;
    this.slots=[null,null];this.hasHand=false;
  }
  addSample(id,value){
    if(this.neutral[id])return;
    const samples=this.samples[id];
    samples.push(value);
    if(samples.length>=(id==='body'?6:12))this.neutral[id]=typical(samples);
    this.calibrating=!!(((this.options.head||this.options.eyes)&&!this.neutral.face)||(this.options.body&&!this.neutral.body));
  }
  show(node,x,y,closed){
    node.hidden=false;node.classList.toggle('closed',closed);
    node.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)';
  }
  hands(raw,now,aspect){
    const hands=raw.map(h=>handPose(h,aspect)).filter(Boolean);
    if(!hands.length)return;
    this.lastHand=now;
    const s=this.s,api=this.api;
    const slots=this.slots,assigned=[null,null];
    // Match by palm position so crossings cannot swap pinch anchors.
    const pairs=[];
    for(let i=0;i<2;i++)if(slots[i])for(const h of hands)pairs.push({h,i,d:dist(h.base,slots[i].base,aspect)});
    for(const {h,i} of pairs.sort((a,b)=>a.d-b.d))if(!assigned[i]&&!assigned.includes(h))assigned[i]=h;
    for(const h of hands)if(!assigned.includes(h))assigned[assigned.indexOf(null)]=h;
    this.hasHand=true;let hovered=false;
    for(let i=0;i<2;i++){
      const h=assigned[i],node=this.handNodes[i],prev=slots[i],id=-500-i;
      if(!h){
        if(prev&&now-prev.time<170)continue;
        if(prev?.pressed)api.pointerEnd(prev.x,prev.y,id,true);
        slots[i]=null;node.hidden=true;continue;
      }
      const time=now-(prev?.time??now-33);
      const fist=h.fist&&!prev?.pressed;
      let pressed=!fist&&h.gap<(prev?.pressed?.47:.295);
      const alpha=prev?clamp(1-Math.exp(-time*.021),.23,.85):1;
      let x=clamp(.5+(.5-h.x)*1.51,.015,.985)*s.w;
      let y=clamp(.5+(h.y-.435)*1.38,.01,.99)*s.h;
      if(prev){x=mix(prev.x,x,alpha);y=mix(prev.y,y,alpha)}
      // Keep the point of contact under a closing hand despite finger foreshortening.
      if(pressed&&!prev?.pressed&&prev&&!prev.fist){x=prev.x;y=prev.y}
      if(prev?.pressed&&!pressed){
        if(now-prev.start<360&&Math.hypot(x-prev.firstX,y-prev.firstY)<s.w*.05){x=prev.firstX;y=prev.firstY}
        api.pointerEnd(x,y,id);
      }
      if(fist){
        if(prev?.fist){
          const dx=(prev.base.x-h.base.x)*s.w*1.65,dy=(h.base.y-prev.base.y)*s.h*1.5;
          if(s.opened<0){api.interrupt();api.turn(dx,dy,time,false)}
          else api.panBy(dx,dy);
        }
      }else if(pressed){
        if(!prev?.pressed)api.pointerStart(x,y,id,'hand');
        else api.pointerMove(x,y,id,'hand');
      }else if(!hovered&&!slots.some(h=>h?.pressed)){
        if(s.opened<0)api.hoverAt(x,y,false);else api.magic?.(x,y);
        hovered=true;
      }
      const held=prev?.pressed&&pressed;
      slots[i]={x,y,id,fist,pressed,time:now,base:h.base,
        firstX:held?prev.firstX:x,firstY:held?prev.firstY:y,start:held?prev.start:now};
      this.show(node,x,y,pressed||fist);
    }
  }
  begin(){
    if(!this.options.head&&!this.options.eyes)return;
    this.guide?.stop(true);
    this.guide=new Calibration(this.api,this.options.eyes,points=>{
      this.guide=null;this.lock=performance.now()+1400;
      if(!points.length){
        this.api.say('Посмотрите в центр, когда будете в кадре',2300);
        return;
      }
      this.neutral.face=points[0];this.map=eyeMap(points);
      this.calibrating=!!(this.options.body&&!this.neutral.body);
      this.filter=new PoseFilter();
      if(this.options.eyes)this.api.say(this.map.fitted?'Ведите взглядом в сторону, вверх или вниз':'Включена базовая чувствительность. Повторить калибровку можно по кнопке с прицелом.',this.map.fitted?2300:4200);
    });
  }
  stopGaze(){
    this.eyeNode.hidden=true;this.dwelling=null;this.eye=null;
    this.t.gx=this.t.gy=this.t.turn=0;this.t.looking=false;
    this.steady=null;
  }
  face(f,now,aspect){
    const raw=f&&facePose(f,aspect);
    if(!raw)return;
    const prev=this.lastFace;
    this.lastFace=now;
    if(this.guide){this.guide.collect(raw,now);return}
    const t=this.t,api=this.api,s=this.s;
    if(!this.neutral.face){
      if(raw.open>.095)this.addSample('face',raw);
      return;
    }
    const center=this.neutral.face;
    const blinking=raw.open<Math.max(.065,center.open*.52);
    const pose=this.filter.push(blinking?{...raw,gx:this.filter.filtered?.gx??center.gx,gy:this.filter.filtered?.gy??center.gy}:raw,now);
    const gain=Number(api.$('sensitivity').value)/100;
    if(this.options.head){
      const yaw=dead(pose.yaw-center.yaw,.016);
      const pitch=dead(pose.pitch-center.pitch,.015);
      const side=dead(center.cx-pose.cx,.012);
      const rise=dead(center.cy-pose.cy,.012);
      t.headX=clamp((-yaw*1.82+side*.58)*gain,-.98,.98);
      t.headY=clamp((-pitch*1.98+rise*.54)*gain,-.594,.594);
      t.near=clamp(dead(pose.size/center.size-1,.038)*.87,-.175,.37);
      t.bank=clamp(dead(pose.bank-center.bank,.025)*.3,-.115,.115);
    }
    if(!this.options.eyes||this.hasHand){
      this.stopGaze();this.blinkStart=0;return;
    }
    if(blinking){
      if(!this.blinkStart)this.blinkStart=now;
      if(!this.blinked&&now-this.blinkStart>580&&s.opened>=0){
        this.blinked=true;api.closeArt();this.lock=now+1550;
      }
      this.dwelling=null;this.eyeNode.hidden=true;t.turn=0;
      if(now-this.blinkStart>560)this.stopGaze();
      return;
    }
    this.blinkStart=0;this.blinked=false;
    this.map??=eyeMap([center]);
    const d=this.map.read(pose);
    const x=clamp(d.x*gain,-.96,.96),y=clamp(d.y*gain,-.94,.94);
    const p=this.eye??={x:0,y:0};
    const dt=clamp((now-prev)/1000,.008,.095);
    const speed=6+12*smooth(.048,.36,Math.hypot(p.x-x,p.y-y));
    p.x=approach(p.x,x,speed,dt);p.y=approach(p.y,y,speed,dt);
    const px=(.5+.5*p.x)*s.w,py=(.5+.5*p.y)*s.h;
    const lateral=Math.abs(p.x),vertical=Math.abs(p.y);
    // Ignore small reading saccades and short glances. Once committed, keep
    // turning until the gaze returns to the central band. No rebound in yaw.
    const sign=Math.sign(p.x);
    if(lateral<.265||this.steady?.sign!==sign)this.steady=null;
    if(lateral>.355&&!this.steady)this.steady={sign,since:now};
    const duration=this.steady?now-this.steady.since:0;
    t.turn=sign*smooth(120,335,duration)*smooth(.26,.78,lateral)*1.14;
    t.gx=p.x;
    const row=smooth(.23,.58,vertical);
    t.gy=-Math.sign(p.y)*(.082*vertical+.505*row);
    t.looking=true;
    this.show(this.eyeNode,px,py,false);
    if(s.opened>=0&&this.previousPoint)api.magic?.(px,py);
    this.previousPoint=true;
    let progress=0;
    if(api.$('dwell').checked&&s.opened<0&&now>this.lock&&!s.flight&&Math.abs(t.turn)<.105&&duration<155&&api.canDwell()){
      const hit=api.getScene().pick(px,py);
      if(hit){
        const q=this.dwelling;
        if(!q||q.i!==hit.i||q.key!==hit.key||Math.hypot(px-q.x,py-q.y)>.119*Math.min(s.w,s.h))this.dwelling={i:hit.i,key:hit.key,x:px,y:py,start:now};
        progress=clamp((now-this.dwelling.start)/1610);
        if(progress===1){api.openArt(hit.i,false,hit);this.dwelling=null;this.lock=now+1750}
      }else this.dwelling=null;
    }else this.dwelling=null;
    this.eyeNode.style.setProperty('--progress',Math.round(progress*100)+'%');
  }
  body(p,now,aspect){
    const pose=bodyPose(p,aspect);if(!pose)return;
    this.lastBody=now;
    if(!this.neutral.body){this.addSample('body',pose);return}
    const center=this.neutral.body;
    this.t.bodyX=clamp(dead(center.x-pose.x,.052)*7.25,-.91,.91);
    this.t.bodyZ=clamp(dead(pose.size/center.size-1,.094)*3.1,-.79,.86);
  }
  feed(result,now,aspect){
    if(this.api.panel())return;
    if(!this.guide&&result.hands)this.hands(result.hands,now,aspect);
    if(result.face)this.face(result.face,now,aspect);
    if(!this.guide&&result.shoulders)this.body(result.shoulders,now,aspect);
  }
  tick(now){
    this.guide?.tick(now);
    const t=this.t;
    if(now-this.lastHand>220&&this.hasHand)this.release();
    if(now-this.lastFace>310){
      t.headX=t.headY=t.near=t.bank=0;
      this.blinkStart=0;this.stopGaze();this.blinked=false;
      this.samples.face.length=0;
    }
    if(now-this.lastBody>365){t.bodyX=t.bodyZ=0;this.samples.body.length=0}
    if(this.calibrating&&((this.options.eyes||this.options.head)&&!this.neutral.face))
      return now-this.lastFace<330?'Смотрите в центр':'Покажите лицо';
    if(this.calibrating&&this.options.body&&!this.neutral.body)return 'Покажите плечи';
    if(this.slots.filter(h=>h?.pressed).length===2)return 'Масштаб';
    if(this.slots.some(h=>h?.pressed))return 'Захват';
    if(this.slots.some(h=>h?.fist))return 'Обзор';
    if(this.hasHand)return 'Рука в кадре';
    if(now-this.lastFace<320)return this.options.eyes?'Взгляд':'Голова в кадре';
    if(now-this.lastBody<370)return 'Плечи в кадре';
    return this.options.hands?'Покажите руку':'Встаньте в кадр';
  }
}

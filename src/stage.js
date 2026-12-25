import {createAct,perform} from './show.js'
import {ornamentFrame,swingPose,fromPivot} from './suspension.js'
import * as T from 'three'
import {clamp,mix,smooth,wrap,approach,spring,rest} from './math.js'
import {v,star,starLight,chain,garland,tau} from './ornaments.js'
import {makePine} from './pine.js'

import {firSurface} from './surfaces.js'
import {firPose} from './repertoire.js'
export const treeSlots=[
  // turn about the trunk, height, ornament height
  [0,1.61,1.04],[.565,.105,1.026],[3.05,1.49,1.01],[1.041,-1.616,1.04],
  [-2.49,-1.61,.98],[2.32,-1.56,1.016],[-.614,.199,.991],[-3.05,-.105,1.005],
  [-1.052,-1.598,1.015],[.044,-1.69,1.133]
];
export const treeAngle=i=>treeSlots[i][0];
export const pineRadius=u=>.09+2.67*clamp(u)+.15*Math.sin(Math.PI*clamp(u));
const Z=v(0,0,1);
const Y=v(0,1,0);
function composePosters(group,base) {
  const y=3.73;
  const topper=star(group,y,.366);
  const bulbs=[],strings=[];
  for(let row=0;row<3;row++){
    const pts=[];
    for(let k=0;k<=100;k++){
      const u=k/100;
      const p=v(...firSurface((u-.5)*(row+2)*1.563,1.55-row*1.805+.095*Math.cos(u*tau*(row+1)),row+1));
      p.z+=.088-.091*Math.cos(u*tau);
      pts.push(p);
      if(k%4===0)bulbs.push(p);
    }
    strings.push(chain(group,pts,.006));
  }
  const lights=garland(group,bulbs,starLight(y),base,true);
  return {group,topper,lights,strings};
}

export class Stage{
  constructor(g){
    this.g=g;this.groups={};
    this.time=0;this.zoom=1;this.selected=-1;this.elapsed=0;this.stamp=-1;
    this.root=new T.Group();g.view.add(this.root);
    this.frames=g.list.map(p=>{const frame=ornamentFrame(p.mesh);frame.visible=false;return frame});
  }
  change(s){
    const mode=s.mode;
    if(this.visible?.show)this.visible.dispose();
    if(mode==='posters'&&s.form>0){
      this.visible=createAct(this.root,s.form,this.g.graphics);
      for(const item of Object.values(this.groups))item.group.visible=false;
    }else{
    if(!this.groups[mode]){
      const group=new T.Group();this.root.add(group);
      if(mode==='posters')this.groups[mode]=composePosters(group,this.g.base);
      else this.groups[mode]=makePine(group,this.g.base,pineRadius,this.g.graphics,treeSlots);
    }
    for(const [key,item] of Object.entries(this.groups))item.group.visible=key===mode;
    this.visible=this.groups[mode];
    }
    this.stamp=s.stamp;this.zoom=s.stageZoom;this.elapsed=0;this.mode=mode;
    for(const p of this.g.list){p.reveal=0;p.focused=0}
    this.ready=false;
    this.lastYaw=s.yaw+s.panX;this.spin=0;
    if(this.visible.pins)for(const pin of this.visible.pins){
      pin.swing=rest();pin.torsion=rest();pin.lag=rest();
    }
    this.offset=v();this.velocity=v();this.goal=v();
    this.focusTrack=rest();this.candidate=this.active=-1;
    this.amount=s.dolly=this.residence=0;
  }
  hide(){
    this.root.visible=false;this.frames.forEach(f=>f.visible=false);
    for(const p of this.g.list)p.stage=null;
  }
  // A delayed, critically damped dolly. A traversal across the tree does
  // not engage the camera. Stopping on a print brings the whole bough near.
  focus(s,dt,allow){
    if(s.opened>=0||s.inspect>.08)return;
    const requested=allow&&!s.grab&&!s.dragging&&this.ready?(s.hover>=0?s.hover:s.stageSelection):-1;
    if(this.candidate!==requested){this.candidate=requested;this.residence=0}
    this.residence+=dt;
    if(!allow||s.dragging||s.grab)this.active=-1;
    if(requested!==this.active&&this.residence>(requested<0?.154:.225)){
      this.active=requested;
    }
    const target=this.active>=0?1:0;
    const amount=s.calm?target:spring(this.focusTrack,target,8.4,dt,1);
    this.amount=clamp(amount);
    s.dolly=s.calm?0:this.amount;
  }
  approachCard(s,dt,camera,m){
    const card=this.g.list[this.active];
    const p=card?.anchor;
    const velocity=this.velocity;
    const shift=this.offset;
    const aim=this.goal;
    if(s.inspect<.07&&s.opened<0){
      aim.set(0,0,0);
      if(p&&card.stage?.inFront&&!s.calm){
        const at=camera.position;
        const depth=at.z-p.z;
        const size=card.stage.size*3.5;
        const desired=Math.min(m.aspect*.72,s.mode==='tree'?.354:card.stage.mount?.closed?.417:.361);
        const newDepth=clamp(size*m.f/desired,depth*.322,depth);
        const ratio=1-newDepth/depth;
        // Keep the cursor inside the growing print. Move toward the optical
        // axis in proportion to spare room around the point of contact.
        const x=p.x-at.x,y=p.y-at.y;
        aim.set(x*ratio+clamp(x*.14,-size*.179,size*.179)*ratio,
                y*ratio+clamp(y*.176,-size*.245,size*.245)*ratio,
                -depth*ratio);
        if(s.stageSelection===this.active&&s.hover<0){
          // A keyboard or catalog choice has no pointer anchor to preserve.
          aim.x=x;aim.y=y;
        }
      }
      const n=Math.max(1,Math.ceil(dt/.011)),h=dt/n;
      for(let i=0;i<n;i++){
        const k=8.22;
        velocity.addScaledVector(aim,k*k*h).addScaledVector(shift,-k*k*h);
        velocity.multiplyScalar(Math.exp(-2*k*h));
        shift.addScaledVector(velocity,h);
      }
    }
    camera.position.add(shift);camera.updateMatrixWorld();
  }
  update(s,dt,m){
    const g=this.g,isTree=s.mode==='tree',camera=g.camera;
    const shown=1.-smooth(.04,.61,s.inspect);
    if(this.stamp!==s.stamp)this.change(s);
    if(this.visible.show)return perform(this,s,dt,m);
    const {lights,strings,topper}=this.visible;
    if(s.opened<0&&g.canAnimate)this.elapsed+=dt;
    this.time+=s.calm?0:dt;
    const t=s.calm&&!s.replay?20:this.elapsed;
    const sparks=s.snow>0&&!s.calm&&!isTree&&s.opened<0&&t<3.6;
    this.zoom=approach(this.zoom,s.stageZoom,s.calm?500:12,dt);
    const scale=this.zoom*s.fov;
    const stacked=!isTree&&s.w<900&&s.h>=560;
    const height=stacked?clamp(1-216/s.h,.505,.786):s.h<560?.713:.786;
    let d=Math.max(8.19/height,(isTree?6.42:5.96)/(.936*m.aspect))*1.51;
    let adjustY=isTree?0:stacked?.18-24*d/(s.h*1.51):s.h<500?.04:.178;
    // On tall phones, keep the light switch (the star) below the ink.
    // Preserve the close view whenever the lowest print still has room.
    if(isTree&&m.aspect<=.6&&s.w<900&&s.mapFloor>0){
      const unit=1.65*1.51*s.h;
      const room=Math.max(s.h*.59,s.footerTop-7-s.mapFloor);
      d=Math.max(d,7.03*unit/room);
      const pixels=unit/d;
      const lift=Math.max(0,4.11+(s.mapFloor-s.h*.5)/pixels);
      adjustY=lift*(1-smooth(1.66,2.8,this.zoom));
    }
    const pitch=clamp(s.pitch+s.panY,-.64,.64);
    const yaw=s.yaw+s.panX;
    const pitchAngle=pitch*.28;
    this.angle=yaw;
    this.root.visible=shown>0;
    this.root.rotation.set(pitchAngle,-yaw,0,'XYZ');
    this.root.updateMatrixWorld(true);
    const q=this.root.quaternion;
    this.root.position.set(0,0,0);
    camera.position.set(s.shift,adjustY+pitch*(.35+4.8*clamp(this.zoom-1)),d);
    camera.rotation.set(0,0,s.bank*.54,'YXZ');
    m.f=1.51*scale;
    m.k=m.j=0;m.horizon=.5;
    camera.fov=Math.atan(.5/m.f)*360/Math.PI;camera.aspect=m.aspect;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    g.base.optics.value.set(m.aspect,m.f,0,0);g.base.horizon.value=.5;
    g.ring=9;
    const allowFocus=!s.flight&&s.opened<0&&s.inspect<.08;
    this.focus(s,dt,allowFocus);
    const choice=this.active;
    const starGrow=smooth(2.36,3.35,t);
    topper.scale.setScalar(isTree?.39:.37*Math.max(.0001,starGrow));
    topper.rotation.y=isTree?.12+Math.sin(this.time*.68)*.16:(1-starGrow)*Math.PI*1.44;
    lights.advance(isTree?1:smooth(.88,3.39,t));
    lights.uniforms.light.value=shown*(isTree?1:1.03);
    if(strings)for(let i=0;i<strings.length;i++)strings[i].visible=t>1.26+.51*i;
    if(this.visible.tick)this.visible.tick(this.time,scale,shown);
    lights.uniforms.light.value*=mix(1,isTree?.66:.24,this.amount);
    let best=0,scoreBest=Infinity;
    const raw=clamp(wrap(yaw-this.lastYaw)/Math.max(.003,dt),-3,3);
    this.lastYaw=yaw;
    const prev=this.spin;
    this.spin=approach(prev,raw,14,dt);
    const accel=this.spin-prev;

    for(const p of g.list){
      const {i}=p;
      const pos=p.anchor;
      const angle=new T.Euler(0,0,0,'YXZ');
      let size,fade=1,inFront=true,alignment=1,mount=null;
      p.focused=approach(p.focused||0,choice===i?1:0,5.22,dt);
      const emphasis=p.focused;
      if(isTree){
        const [az,y,h]=treeSlots[i];
        const a=wrap(az-yaw);
        alignment=Math.cos(a);
        inFront=alignment>-.12;
        size=h/3.5;
        fade=1.-smooth(.72,1,s.inspect);
        const score=Math.abs(a)+.05*Math.abs(y);
        if(score<scoreBest){scoreBest=score;best=i}
      }else{
        const card=firPose(i,this.time,t);
        pos.set(card.x,card.y,card.z);
        angle.set(card.rx,card.ry,card.rz,'YXZ');
        size=card.h/3.5;mount=card.mount;
        fade=card.a;
        p.arrival=.07+.115*card.j+1.83;
        if(i===s.active)best=i;
      }
      const rot=new T.Quaternion();
      if(isTree){
        const pin=this.visible.pins[i],a=wrap(pin.az-yaw);
        p.support=pin.pivot.clone().applyQuaternion(q);
        rot.setFromEuler(swingPose(pin,this.time,a,this.spin,accel,dt,s.calm,emphasis));
        rot.premultiply(new T.Quaternion().setFromAxisAngle(v(1,0,0),pitchAngle));
        fromPivot(p.support,size,rot,pos);
      }else {
        pos.applyQuaternion(q);
        rot.setFromEuler(angle).premultiply(q);
      }
      if(sparks){
        if(t>p.arrival&&!p.reveal){
          const corner=v(.98*size,1.68*size,0).applyQuaternion(rot).add(pos);
          g.winter.effect(corner,pos,rot,.89,size*1.05);
          p.reveal=1;
        }
        if(this.prevTime<3.06&&t>=3.06&&i===0){
          const star=topper.position.clone().applyQuaternion(q);
          g.winter.effect(star,star,camera.quaternion,1.6,1.52);
        }
      }
      p.stage={rot,size,alignment,inFront,pivot:isTree?p.support:null,mount};
      p.layout={edge:0,distant:false,lean:0,twist:0,fade:clamp(fade),size};
      p.angle=0;p.turn=0;p.front=1;p.distance=50;
      p.dim=mix(1,isTree?.61:.386,this.amount*(1-emphasis))*(isTree?.94+.06*alignment:1);
      p.angleTo=Math.atan2(pos.x,d-pos.z);
      this.frames[i].visible=isTree&&s.inspect<.001;
    }
    this.approachCard(s,dt,camera,m);
    this.prevTime=t;
    if(allowFocus&&s.grab==null&&s.stageSelection<0&&isTree&&best!==s.active&&choice<0)g.events.select(best);
    if(allowFocus&&choice>=0&&s.active!==choice)g.events.select(choice);
    this.ready=isTree||t>=3.2;
    this.starPosition=topper.position.clone().applyQuaternion(q);
  }
  illuminate(){
    if(!this.visible||this.mode!=='tree')return;
    this.visible.lit=!this.visible.lit;this.visible.pulse=this.visible.lit?1.9:0;
    const p=this.starPosition;
    this.g.winter.effect(p,p,this.g.camera.quaternion,1.45,1.8);
  }
  isStar(x,y){
    const point=this.g.worldToScreen(this.starPosition);
    const r=Math.max(20,.415*this.g.metrics.f*this.g.metrics.h/point.d);
    return Math.hypot(point.x-x,point.y-y)<r;
  }
}

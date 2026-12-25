import {fromPivot} from './suspension.js';
import {Stage} from './stage.js';
import {makeLabel,applyLabel,printLabel} from './lettering.js';
import {eyeHeight,Hall,bend as sheetBend} from './layout.js';
import * as T from 'three';
import {works,printSource,backupPreview} from './works.js';
import {Winter} from './winter.js';
import {paperVS,paperFS} from './shaders.js';
import {clamp,mix,smooth,approach,screen,spring,rest,project,ray} from './math.js';

const yInvalid=(label,m)=>label.y<.11*m.h||Math.abs(label.a)>1.25;
const U=value=>({value});
const tVec=new T.Vector3(), tQ=new T.Quaternion(), roll=new T.Euler(0,0,0,'YXZ');
// Same-origin requests should reuse the preload and catalog image cache.
const loader=new T.TextureLoader().setCrossOrigin(undefined);
// Intersect the outer paint layer directly. A triangle-edge click must not
// vanish between two adjacent triangles or select a print on the far side.
const sphere=new T.Sphere(),crossing=new T.Vector3(),localHit=new T.Vector3();
function pickGlazed(ray,items){
  let best=null,nearest=Infinity;
  for(const item of items){
    const {mesh,stage}=item,{radius,radiansPerUnit,ca,sa,lat}=stage.mount.sphere;
    sphere.center.set(0,0,-radius).applyQuaternion(mesh.quaternion).add(mesh.position);
    sphere.radius=radius;
    if(!ray.intersectSphere(sphere,crossing))continue;
    const distance=ray.origin.distanceToSquared(crossing);
    if(distance>=nearest)continue;
    localHit.copy(crossing).sub(sphere.center);
    if(localHit.dot(ray.direction)>=-.003*radius)continue;
    localHit.applyQuaternion(tQ.copy(mesh.quaternion).invert());
    const {x,y,z}=localHit;
    const lon=Math.atan2(x,z*ca-y*sa),latitude=Math.asin(clamp((y*ca+z*sa)/radius,-1,1));
    const height=3.5*stage.size;
    const u=.5+lon/(radiansPerUnit*.7*height),v=.5+(latitude-lat)*radius/height;
    if(u<0||u>1||v<0||v>1)continue;
    nearest=distance;
    best={i:item.i,uv:new T.Vector2(u,v),point:crossing.clone()};
  }
  return best;
}
// Symmetric finite differences give adjoining tessellation cells the same
// shading normal. Do not interpolate the original plane normal on a sphere.
function relief(geo){
  const {widthSegments:cols,heightSegments:rows}=geo.parameters;
  const a=geo.attributes.position.array,b=geo.attributes.normal,w=(cols+1)*3;
  for(let row=0;row<=rows;row++)for(let c=0;c<=cols;c++){
    const u=row*w+3*c,l=c?u-3:u,r=c===cols?u:u+3;
    const d=row===rows?u:u+w,f=row?u-w:u;
    const x=a[r]-a[l],y=a[r+1]-a[l+1],z=a[r+2]-a[l+2];
    const X=a[f]-a[d],Y=a[f+1]-a[d+1],Z=a[f+2]-a[d+2];
    const i=y*Z-z*Y,j=z*X-x*Z,k=x*Y-y*X;
    const inv=1/Math.sqrt(i*i+j*j+k*k+1e-23);
    b.array[u]=i*inv;b.array[u+1]=j*inv;b.array[u+2]=k*inv;
  }
  b.needsUpdate=true;
}
const flipY=new T.Quaternion(0,1,0,0);
const cardH=3.5,cardW=cardH*.7;
// Put more vertices within a finger's width of each edge. Mapping the
// texture and positions together keeps the ink in register on a tight curl.
function detailGrid(){
  const cols=100,rows=134,grid=new T.PlaneGeometry(cardW,cardH,cols,rows);
  const {position,normal,uv}=grid.attributes;
  grid.userData.cuts={x:[0,25,cols-25,cols],y:[0,25,rows-25,rows]};
  const pack=(t,n,span)=>{
    const k=Math.min(t,1-t)*n,r=.083/span;
    const x=k<=25?k*r/25:r+(k-25)*(1-2*r)/(n-50);
    return t<.5?x:1-x;
  };
  for(let i=0;i<position.count;i++){
    const u=pack(uv.getX(i),cols,.7),v=pack(uv.getY(i),rows,1);
    uv.setXY(i,u,v);position.setXY(i,(u-.5)*cardW,(v-.5)*cardH);
  }
  position.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage);
  grid.boundingSphere=new T.Sphere(new T.Vector3(),6);
  return grid;
}

function image(path,done,fail) {
  const tex=loader.load(printSource(path),done,undefined,fail);
  tex.anisotropy=4;return tex;
}
export class Gallery {
  constructor(canvas,state,events,software=null) {
    this.canvas=canvas;
    this.events=events;
    this.renderer=software||new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance',stencil:false});
    this.renderer.setClearColor(0x000000,0);
    this.renderer.autoClear=false;
    this.renderer.debug.onShaderError=(gl,program,vs,fs)=>{
      console.error('Галерея • WebGL',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs));
      this.shaderError=true;
    };
    this.graphics=!software;
    this.view=new T.Scene();
    this.camera=new T.PerspectiveCamera(52,1,.0175,70);
    this.raycaster=new T.Raycaster();
    this.origin=this.camera.position;
    this.metrics=screen(state.w,state.h,state.lens);
    this.maxAnisotropy=Math.min(this.renderer.capabilities.getMaxAnisotropy(),8);
    this.displayScale=1;
    this.base={stage:U(0),optics:U(new T.Vector4()),time:U(0),pixel:U(1),night:U(0),
      horizon:U(.585),origin:U(this.origin)};
    this.loaded=0;this.failed=0;this.startDeadline=performance.now()+850;
    this.list=works.map((w,i)=>this.makePaper(w,i));
    this.winter=new Winter(this.view,this.base,state.w<750);
    this.focus=-1;this.time=0;this.expanded=-1;this.hall=new Hall();
    this.instances=new Map();this.pool=[];this.papers=this.list;
    this.resize(state);
  }
  get canAnimate(){
    return this.loaded>0 && (this.loaded+this.failed===this.list.length || performance.now()>this.startDeadline);
  }
  makePaper(work,i,source=null){
    const geo=new T.PlaneGeometry(cardW,cardH,42,26);
    const uniform={...this.base,image:U(null),lit:U(1),hover:U(0),touch:U(0),defocus:U(0),
      swell:U(new T.Vector4(0,0,0,0)),echo:U(new T.Vector4(0,0,0,0)),
      film:U(new T.Vector4(0,0,0,0)),crease:U(new T.Vector4(0,0,0,0)),
      grip:U(new T.Vector2(.5,.5)),plane:U(0),opacity:U(0),reverse:U(0),finish:U(0),selvedge:U(0),glassBack:U(0)};
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
      vertexShader:paperVS,fragmentShader:paperFS,uniforms:uniform,transparent:true,depthWrite:true,side:T.DoubleSide,forceSinglePass:true
    }));
    mesh.frustumCulled=false;
    mesh.renderOrder=1;
    this.view.add(mesh);
    const item={i,angle:0,mesh,uniform,geo,anchor:new T.Vector3(),angleTo:0,turn:0,
      original:geo.attributes.position.array.slice(),flexX:rest(),flexY:rest(),flexZ:rest(),
      ready:0,lit:0,detail:null,preview:null,uv:new T.Vector2(.5,.5),hover:0,touch:0,front:0,
      opacity:0,caption:{x:0,y:0,scale:1,visibility:0},close:0};
    item.label=makeLabel(item,work,this.base,source?.label);
    mesh.userData.index=i;
    if(source){mesh.visible=false;return item}
    const loaded=texture=>{
      texture.anisotropy=this.maxAnisotropy;
      if(!item.detail)uniform.image.value=texture;
      item.ready=1;this.loaded++;
    };
    // The WebP copy costs nothing on a normal load. Keep one failed AVIF
    // request from stalling the gallery or leaving an empty slot.
    item.preview=image(work.preview,loaded,()=>{
      item.preview.dispose();
      item.preview=image(backupPreview(work),loaded,()=>{
        item.failed=true;this.failed++;
        this.events.imageFailed(i);
      });
    });
    uniform.image.value=item.preview;
    return item;
  }
  // Texture ownership stays with the ten prints. A visible copy only
  // borrows its art and lettering. Recycle its geometry outside the lens.
  recycle(except=null){
    for(const [key,p] of this.instances){
      if(except?.has(key))continue;
      p.mesh.visible=p.label.mesh.visible=false;
      this.instances.delete(key);this.pool.push(p);
    }
  }
  take(place){
    if(this.instances.has(place.key))return this.instances.get(place.key);
    const i=place.i,source=this.list[i];
    const p=this.pool.pop()||this.makePaper(works[i],i,source);
    this.instances.set(place.key,p);
    p.key=p.mesh.userData.key=place.key;
    p.i=p.mesh.userData.index=i;
    p.source=source;p.label.image=source.label.image;
    p.label.material.uniforms.writing.value=source.label.material.uniforms.writing.value;
    p.label.alpha=p.front=p.hover=p.touch=p.close=0;
    p.flexX=rest();p.flexY=rest();p.flexZ=rest();
    p.uv.set(.5,.5);
    p.resting=false;
    return p;
  }
  paperAt(i,key){
    if(this.metrics.stage)return this.list[i];
    const sheet=this.instances.get(key||this.hall.nearest);
    if(sheet?.i===i)return sheet;
    return this.papers.find(p=>p.i===i&&p.close>0)||this.papers.find(p=>p.i===i);
  }
  walkScene(s,dt,m){
    if(this.stage?.root.visible||this.list[0].stage)this.stage.hide();
    for(const p of this.list){
      p.mesh.visible=false;
      p.opacity=approach(p.opacity,p.ready,13,dt);
    }
    const yaw=s.yaw+s.panX,pitch=s.pitch+s.panY;
    this.camera.position.set(s.x+s.shift*Math.cos(yaw),eyeHeight+s.bob+s.lift,s.z+s.shift*Math.sin(yaw));
    this.camera.rotation.set(pitch,-yaw,s.bank,'YXZ');
    this.camera.updateMatrixWorld();
    const {visible,picked}=this.hall.visible(s,this.camera,m);
    this.recycle(new Set(visible.map(v=>v.p.key)));
    this.papers=[];
    for(const v of visible){
      const slot=v.p,p=this.take(slot);
      p.anchor.set(slot.x,slot.y,slot.z);
      p.angle=-slot.ry;p.angleTo=v.a;
      p.turn=Math.acos(clamp(Math.abs(v.facing)));
      p.rear=v.facing<0;
      p.front=1-smooth(.065,.83,v.focus);
      p.distance=v.d;
      p.dim=(1-.32*v.fog)*(1-.21*Math.abs(slot.tier)*(1-p.front))*(.46+.54*smooth(.06,.49,Math.abs(v.facing)));
      p.layout={slot,fade:v.fade,size:slot.size,edge:v.edge,distant:false};
      p.ready=p.source.ready;p.opacity=p.source.opacity;
      this.papers.push(p);
    }
    if(picked&&s.opened<0&&s.inspect<.01&&!s.flight&&picked.p.i!==s.active)this.events.select(picked.p.i);
  }
  refreshLabels(){
    this.list.forEach((p,i)=>printLabel(works[i],p.label.material.uniforms.writing.value));
  }
  requestDetail(i) {
    const item=this.list[i];
    if(item.detail||item.wait)return;
    item.wait=true;
    image(works[i].detail,t=>{
      item.wait=false;
      if(this.expanded!==i){t.dispose();return}
      item.detail=t;t.anisotropy=this.maxAnisotropy;
      item.uniform.image.value=t;
    },()=>{item.wait=false;});
  }
  resize(state) {
    const {w,h}=state;
    const dpr=Math.min(window.devicePixelRatio||1,Math.sqrt(4100000/(w*h)),2.15)*this.displayScale;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w,h,false);
    this.base.pixel.value=dpr*Math.min(1.36,Math.max(.76,h/870));
  }
  // Intersect the unrolled print, including head tilt. The visible tip
  // moves away from the mouse, but the point it used to cover must stay
  // usable for hover and for the press that starts a pull.
  restHit(x,y,s){
    const p=this.paperAt(s.opened,s.displayKey);
    if(!p?.mesh.visible||p.close<.98)return null;
    const {mesh}=p,f=this.metrics.f*s.h;
    tQ.copy(mesh.quaternion).invert();
    const dir=tVec.set((x-s.w*.5)/f,(s.h*.5-y)/f,-1).applyQuaternion(this.camera.quaternion).applyQuaternion(tQ);
    if(dir.z>-.01)return null;
    localHit.copy(this.origin).sub(mesh.position).applyQuaternion(tQ);
    localHit.addScaledVector(dir,-localHit.z/dir.z);
    const u=.5+localHit.x*(s.leaf.back?-1:1)/(cardW*mesh.scale.x);
    const v=.5+localHit.y/(cardH*mesh.scale.y);
    // Round the rasterized boundary to its nearest screen pixel.
    const slop=1.5/s.fit.height;
    if(u< -slop/.7||u>1+slop/.7||v< -slop||v>1+slop)return null;
    return {i:s.opened,key:p.key,uv:new T.Vector2(clamp(u),clamp(v))};
  }
  pick(x,y) {
    const m=this.metrics;
    {
      // Break shared-edge ties: an exact vertex can be rejected by both
      // adjacent triangles after projection. Bias by < 1/2000 CSS pixel.
      const bias=m.stage&&this.focus<0?1/4096:0;
      const a=ray(x+bias,y+.618*bias,m);
      const eye=tVec.set(a.x,a.y,a.z);
      if(this.focus>=0)eye.set((x-m.w*.5)/(m.f*m.h),(m.h*.5-y)/(m.f*m.h),-1);
      this.raycaster.set(this.origin,eye.normalize().applyQuaternion(this.camera.quaternion));
    }
    const candidates=this.papers.filter(o=>o.mesh.visible&&o.uniform.opacity.value>.064&&(this.focus>=0||!o.stage||o.stage.inFront)&&o.ready&&(this.focus<0||this.focus===o.i&&(m.stage||o.close>0)));
    if(this.focus<0&&candidates[0]?.stage?.mount?.sphere&&candidates.every(o=>o.close<.002))return pickGlazed(this.raycaster.ray,candidates);
    const hits=this.raycaster.intersectObjects(candidates.map(p=>p.mesh),false);
    // Match the frontmost inspected print, even when a second sheet is
    // closer geometrically in a loop or spiral.
    const hit=hits.find(h=>h.object.renderOrder>1&&!h.object.material.depthTest)||hits[0];
    if(!hit)return null;
    const solids=this.stage?.visible?.blockers;
    if(this.focus<0&&m.stage&&solids?.length&&this.stage.visible.motif.visible){
      for(const solid of solids){
        if(!solid.visible)continue;
        let shown=true;
        for(let obj=solid.parent;obj;obj=obj.parent){if(!obj.visible){shown=false;break}}
        if(!shown)continue;
        const geo=solid.geometry;
        if(geo.attributes.position.usage===T.DynamicDrawUsage&&geo.versionAtPick!==geo.attributes.position.version){
          geo.computeBoundingSphere();
          geo.versionAtPick=geo.attributes.position.version;
        }
        const other=this.raycaster.intersectObject(solid,false);
        if(other[0]&&other[0].distance<hit.distance-.0017)return null;
      }
    }
    return {i:hit.object.userData.index,key:hit.object.userData.key,uv:hit.uv,point:hit.point};
  }
  // The same rim as the rendered print, in CSS pixels. Use the actual
  // deformed mesh so a loose snow crystal starts on the moving edge.
  rimPoint(s,right,v){
    const p=this.paperAt(s.opened,s.displayKey);
    if(!p?.mesh.visible||p.close<.98)return null;
    const {geometry:g,matrixWorld}=p.mesh;
    const {widthSegments:cols,heightSegments:rows}=g.parameters;
    const j=Math.round(v*rows)*(cols+1)+(right?cols:0);
    const q=tVec.fromBufferAttribute(g.attributes.position,j).applyMatrix4(matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
    if(q.z>=-.01)return null;
    const f=this.metrics.f*s.h/-q.z;
    return {x:s.w*.5+q.x*f,y:s.h*.5-q.y*f};
  }
  worldToScreen(pos) {
    const m=this.metrics;
    return project(tVec.copy(pos).applyMatrix4(this.camera.matrixWorldInverse),m);
  }
  burst(i,hit,power=1,range=1) {
    const obj=this.paperAt(i,hit?.key);if(!obj)return;
    const mesh=obj.mesh,at=hit?.point||mesh.localToWorld(new T.Vector3(0,-1.3,.04));
    this.winter.effect(at,mesh.position,mesh.quaternion,power,mesh.scale.y*range);
  }
  glow(x,y,px,py){
    if(!this.graphics)return;
    const at=(sx,sy)=>{
      const a=ray(sx,sy,this.metrics);
      return new T.Vector3(a.x,a.y,a.z).applyQuaternion(this.camera.quaternion).multiplyScalar(2).add(this.origin);
    };
    this.winter.trace(at(px,py),at(x,y));
  }
  sweep(x,y){
    const a=ray(x,y,this.metrics);
    const p=new T.Vector3(a.x,a.y,a.z).applyQuaternion(this.camera.quaternion).multiplyScalar(4).add(this.origin);
    this.winter.effect(p,p,this.camera.quaternion,1.12,1.13);
  }
  shiver(i,vx,vy,key) {
    const o=this.paperAt(i,key);if(!o)return;
    o.flexX.v+=clamp(vx,-3,3);o.flexY.v+=clamp(vy,-3,3);o.flexZ.v+=1.1;
  }
  draw(s,dt){
    const inspect=s.inspect;
    this.focus=s.opened;this.time+=dt*(s.calm?0:1);
    const m=this.metrics=screen(s.w,s.h,s.lens,s.fov);
    this.base.time.value=this.time;
    this.base.night.value=inspect;
    this.base.optics.value.set(m.aspect,m.f,m.k,m.j);
    this.base.horizon.value=m.horizon;
    this.base.stage.value=Number(s.modeTree);
    m.stage=s.modeTree;
    if(s.modeTree){
      if(this.papers!==this.list){this.recycle();this.papers=this.list}
      this.stage??=new Stage(this);
      this.stage.update(s,dt,m);
    }else this.walkScene(s,dt,m);
    const close=!m.stage&&this.papers.find(p=>p.key===this.hall.nearest&&p.distance<3.45);
    const detail=s.inspect>.01?s.display:close?close.i:-1;
    if(detail!==this.expanded){
      for(const a of this.list)if(a.detail&&a.i!==detail){a.uniform.image.value=a.preview;a.detail.dispose();a.detail=null}
      this.expanded=detail;
      if(detail>=0)this.requestDetail(detail);
    }
    this.leaf=s.inspect>.26&&s.leaf.prepare(s)?s.leaf:null;
    for(const p of this.papers)this.updatePaper(p,s,dt);
    this.winter.update(dt,s);
    this.renderer.clear();
    this.renderer.render(this.view,this.camera,this,s,dt);
  }
  updatePaper(p,s,dt){
    const m=this.metrics;
    const {mesh,geo,i,uniform:un}=p;
    const active=p.stage?i===s.active:p.key===this.hall.nearest,raised=i===s.display&&(p.stage||p.key===s.displayKey);
    if(!p.stage)un.image.value=p.source.detail||p.source.preview;
    const visible=Math.abs(p.angleTo)<2.34&&p.layout.fade>.002;
    const near=raised?s.inspect:0;
    const hover=s.hover===i&&s.opened<0&&(p.stage||p.key===s.hit?.key);
    const grab=s.grab?.i===i&&(p.stage||p.key===s.grab.key)?s.grab:null;
    const leaf=near>.26&&this.leaf;
    mesh.geometry=geo;
    p.close=near;
    p.hover=approach(p.hover,hover?1:0,6.3,dt);
    p.touch=approach(p.touch,grab?1:0,11,dt);
    p.opacity=approach(p.opacity,p.ready,13,dt);
    if(grab?.uv)p.uv.copy(grab.uv);
    const surface=p.stage?.mount;
    const reserve=(p.stage||near>.01)?1:.59;
    const bendX=spring(p.flexX,(grab?.dx||0)*reserve,13,dt,.65);
    const bendY=spring(p.flexY,(grab?.dy||0)*reserve,13,dt,.65);
    const bendZ=spring(p.flexZ,(grab?.pull||0)*reserve,15,dt,.57);

    mesh.position.copy(p.anchor);
    mesh.position.x+=Math.cos(p.angle)*bendX*.32;
    mesh.position.z+=Math.sin(p.angle)*bendX*.32;
    mesh.position.y+=bendY*.28;
    const turn=p.turn;
    if(!p.stage){
      // The bend and pose belong to the anchor. Looking around or
      // walking never turns, enlarges, or translates a sheet.
      const slot=p.layout.slot;
      mesh.rotation.set(slot.rx,slot.ry,slot.rz,'YXZ');
      if(p.rear)mesh.quaternion.multiply(flipY);
      if(bendX||bendY){
        tQ.setFromEuler(roll.set(-bendY*.092,bendX*.129,-.06*bendX,'YXZ'));
        mesh.quaternion.multiply(tQ);
      }
    }
    if(p.stage){
      mesh.quaternion.copy(p.stage.rot);
      if(p.stage.pivot){
        tQ.setFromEuler(roll.set(-bendY*.33-bendZ*.27,bendX*.29,bendX*.405,'YXZ'));
        mesh.quaternion.multiply(tQ);
        fromPivot(p.stage.pivot,p.stage.size,mesh.quaternion,mesh.position);
      }else if(surface?.lock){
        mesh.position.copy(p.anchor);
      }else {
        tQ.setFromEuler(roll.set(-bendY*.23,bendX*.26,-.105*bendX,'YXZ'));
        mesh.quaternion.multiply(tQ);
        mesh.position.copy(p.anchor);
        mesh.position.x+=bendX*p.stage.size*.61;
        mesh.position.y+=bendY*p.stage.size*.61;
        mesh.position.z+=bendZ*p.stage.size*.45;
      }
    }
    const scale=p.layout.size;
    mesh.scale.setScalar(mix(scale,1.,near));
    if(near>0){
      const height=s.fit.height*s.zoom;
      const targetD=cardH*m.h*m.f/Math.max(1,height);
      const offsetX=s.pan.x*cardH/height;
      const offsetY=(s.pan.y+s.fit.y)*cardH/height;
      const target=tVec.set(offsetX,-offsetY,-targetD).applyQuaternion(this.camera.quaternion).add(this.origin);
      if(near>.999)mesh.position.copy(target);
      else{
        const mid=this.camera.position.clone().add(this.camera.getWorldDirection(new T.Vector3()).multiplyScalar(targetD*.92));
        mid.y+=.095;
        const start=mesh.position.clone().lerp(mid,near);
        mesh.position.copy(start).lerp(mid.lerp(target,near),near);
      }
      tQ.copy(this.camera.quaternion).multiply(new T.Quaternion().setFromEuler(roll.set(-bendY*.285+s.tiltY,bendX*.27+s.tiltX,-.049*bendX,'YXZ')));
      mesh.quaternion.slerp(tQ,near);
    }
    const away=new T.Vector3(0,0,1).applyQuaternion(mesh.quaternion).dot(tVec.copy(this.origin).sub(mesh.position))<0;
    mesh.visible=!!((raised||s.inspect<.998)&&p.ready&&(visible||near>.003)&&p.opacity>.001);
    const watching=1.-smooth(.34,1.77,Math.abs(p.angleTo));
    const l=clamp(.62+.21*watching+.22*p.front+.24*p.hover-.11*p.layout.edge,.35,1.);
    un.opacity.value=p.opacity*(raised?mix(p.layout.fade,1.,near):p.layout.fade*(1.-s.inspect*.97));
    un.hover.value=p.hover*(1.-near);un.touch.value=p.touch*(1.-near);
    if(leaf){
      un.film.value.set(smooth(.45,.9,near),leaf.gain,leaf.through,leaf.curve);
      un.crease.value.fromArray(leaf.crease);
    }else un.film.value.set(0,0,0,0);
    un.plane.value=near;
    if(near>.1&&s.ripples&&s.opened===i&&!s.calm){
      const [a,b]=s.ripples;
      un.swell.value.set(a.x,a.y,a.radius,a.power);
      un.echo.value.set(b.x,b.y,b.radius,b.power);
    }else{
      un.swell.value.w=un.echo.value.w=0;
    }
    un.lit.value=p.stage?p.dim:l*p.dim;
    if(leaf)un.grip.value.set(leaf.u,leaf.v);
    un.reverse.value=away&&near<.61&&!surface?.closed?1:0;
    un.finish.value=surface?.finish||0;
    un.selvedge.value=surface?.edge||0;
    un.glassBack.value=surface?.closed&&near<.005?1:0;
    un.defocus.value=(1-near)*(1-p.hover)*(.63*p.layout.edge+.35*(1-p.dim));
    const resting=!p.stage&&!near&&!grab&&Math.abs(bendX)+Math.abs(bendY)+Math.abs(bendZ)<.0001;
    if(mesh.visible&&!(resting&&p.resting&&p.restSide===p.rear)){
      const pos=geo.attributes.position,org=p.original;
      const px=(p.uv.x-.5)*cardW,py=(p.uv.y-.5)*cardH;
      const flex=(p.stage?.pivot||surface?.lock?smooth(.01,.5,near):1)*clamp(bendZ*.49+Math.hypot(bendX,bendY)*.28,-.34,.65);
      const bow=(p.stage?0:p.rear?-sheetBend:sheetBend)*(1-near);
      for(let j=0;j<org.length;j+=3){
        const x=org[j],y=org[j+1];
        const dx=x-px,dy=y-py;
        const force=flex*(p.stage||near>.34?1:.59)/(1.+1.24*(dx*dx+dy*dy));
        if(surface&&near<1){
          const [sx,sy,sz]=surface.at(x*scale,y*scale),unroll=(1-near)/scale;
          pos.array[j]=sx*unroll+x*near+force*bendX*.32;
          pos.array[j+1]=sy*unroll+y*near+force*bendY*.32;
          pos.array[j+2]=sz*unroll+force;
          continue;
        }
        pos.array[j]=x+force*bendX*.32;
        pos.array[j+1]=y+force*bendY*.32;
        pos.array[j+2]=bow*x*x+force;
      }
      p.resting=resting;p.restSide=p.rear;
      pos.needsUpdate=true;
      let reuse=false;
      if(leaf){
        const h=s.fit.height*s.zoom;
        const dist=m.h*m.f/h,dy=(s.fit.y+s.pan.y)/h;
        // One shared fine grid for the opened print. Keep the lightweight
        // panorama grids (and their captions) independent of this surface.
        if(near===1&&leaf.deformed&&(this.graphics||leaf.info.assist>.015)){
          if(!this.fine){
            this.fine=detailGrid();
            this.basis=this.fine.attributes.position.array.slice();
          }
          mesh.geometry=this.fine;
          // A resting corner can keep the same positions and normals
          // while the pointer stays put.
          const fixed=leaf.stillCorner?[leaf.back,leaf.curve,...leaf.crease,dist,dy].join('/'):null;
          reuse=!!fixed&&this.fixed===fixed;
          this.fixed=fixed;
          if(!reuse){
            const coords=this.fine.attributes.position;
            leaf.deform(this.basis,coords.array,cardH,dist,dy);
            coords.needsUpdate=true;
          }
        }else if(near===1)leaf.deform(org,pos.array,cardH,dist,dy);
        else{
          const temp=this.bent??=new Float32Array(org.length);
          leaf.deform(org,temp,cardH,dist,dy);
          for(let k=0;k<org.length;k++)pos.array[k]+=(temp[k]-org[k])*near;
        }
      }
      if(!reuse&&(leaf||this.graphics&&surface&&near<.999))relief(mesh.geometry);
      geo.boundingSphere ||= new T.Sphere(new T.Vector3(),3.1);geo.boundingSphere.radius=leaf?6:3.1;
    }
    if(mesh.visible)mesh.updateMatrixWorld();
    mesh.renderOrder=near>0?6:1;
    // In inspection the other opaque objects have left the scene. Let
    // the raised flap occlude the rest of its own sheet in either direction.
    mesh.material.depthTest=near<.025||near>=.998;
    if(mesh.visible){
      const pt=mesh.localToWorld(new T.Vector3().fromBufferAttribute(geo.attributes.position,26*43+21));
      const label=this.worldToScreen(pt);
      const cardPixels=cardH*mesh.scale.y*m.f*m.h/Math.max(.25,label.d);
      const width=cardPixels*.7*(1+m.k*3*p.angleTo*p.angleTo)*Math.max(.5,Math.cos(turn));
      const gap=clamp(cardPixels*.061,12,30);
      p.caption={x:label.x,y:label.y+gap,scale:clamp(cardPixels/(active?428:360),.7,1.08),width,
        visibility:near>0||!p.stage&&(label.y>m.h*.91||p.distance>9.2||Math.abs(Math.cos(turn))<.17)||yInvalid(label,m)?0:p.opacity*((active||hover)?1:.61+.21*watching),active,hover};
    }else p.caption.visibility=0;
    applyLabel(p,s,dt,this);
  }
}

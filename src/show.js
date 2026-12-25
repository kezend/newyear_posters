import * as T from 'three'
import {globeKey} from './surfaces.js'
import {forms,pose} from './repertoire.js'
import {approach,clamp,smooth,mix} from './math.js'
import {brass,v} from './ornaments.js'
import {Radiance} from './radiance.js'
import {makeGlassObjects,glassLights} from './glasshouse.js'
import {scenery,animate} from './scenery.js'

export function createAct(root,n,graphics){
  const group=new T.Group();root.add(group);
  const motif=new T.Group();group.add(motif);
  const form=forms[n],key=form.id;
  const light=graphics?new Radiance(group):null;
  const kit=graphics&&globeKey(key)?makeGlassObjects(motif,key):null;
  const objects=graphics?scenery(motif,key):{};
  // Opaque fabric and casing hide the prints on the other side. Keep
  // decorative flecks, threads and individual needles out of the ray pass.
  const blockers=[];
  if(graphics&&!kit)motif.traverse(mesh=>{
    if(mesh.isMesh&&!mesh.isInstancedMesh&&!mesh.material.transparent&&
       mesh.geometry.attributes.position.count<23000)blockers.push(mesh);
  });
  const dispose=()=>{
    const materials=new Set(),geometries=new Set();
    group.traverse(m=>{
      if(m.geometry)geometries.add(m.geometry);
      if(m.material&&m.material!==brass)materials.add(m.material);
      if(m.isInstancedMesh)m.dispose();
    });
    for(const geo of geometries)geo.dispose();
    for(const m of materials)m.dispose();
    root.remove(group);
  };
  return {group,motif,kit,form,objects,light,blockers,dispose,show:true,t:0,sinceTap:5,rate:1};
}
const giftExtents=[
  v(-3.63,-3.59,1.19),v(-1.17,-3.24,.91),v(-3.99,-3.354,.9),
  v(.21,-3.47,.79),v(2.555,-3.47,1.382),v(3.24,-3.17,-.56),
  v(-3.61,3.397,-.99),v(3.61,3.397,-.99),
  v(-1.71,3.59,-.687),v(1.71,3.59,-.687)
];
export function perform(stage,s,dt,m){
  const scene=stage.g,cam=scene.camera,act=stage.visible;
  const {form,light,kit,motif,objects}=act;
  const allow=!s.flight&&s.opened<0&&s.inspect<.08;
  stage.focus(s,dt,allow);
  const n=stage.active;
  const shown=1-smooth(.04,.58,s.inspect);
  const stopped=s.opened>=0||s.intermission||s.inspect>.012;
  const frozen=s.calm&&!s.replay;
  if(!stopped&&scene.canAnimate)stage.elapsed+=dt;
  stage.time+=s.calm?0:dt;
  const parcel=form.id==='gift';
  const entry=frozen?6:Math.max(0,stage.elapsed-(parcel?.404:0));
  act.entry=entry;
  const globe=globeKey(form.id);
  const free=(!stage.ready||s.hover<0&&n<0&&!s.grab&&s.stageSelection<0)&&!s.dragging&&!s.flight;
  act.rate=approach(act.rate,free?1:0,free?4.3:22,dt);
  if(!stopped&&scene.canAnimate&&(!s.calm||s.replay&&entry<2.7)){
    act.t+=act.rate*dt;act.sinceTap+=dt;
  }
  const t=frozen?form.still:act.t;
  const energy=s.calm?0:Math.exp(-act.sinceTap*1.79);
  const pitch=clamp(s.pitch+s.panY,-.68,.68);
  const yaw=s.yaw+s.panX;
  stage.zoom=approach(stage.zoom,s.stageZoom,s.calm?500:12,dt);
  const fov=1.52;
  const stacked=s.w<900&&s.h>=560;
  const heightSpace=clamp(1-(s.h<560?136:stacked?224:181)/s.h,.51,.802);
  const maxWidth=clamp(1-(stacked?28:167)/s.w,.69,.953);
  const tall=parcel&&maxWidth*m.aspect/heightSpace<.96;
  if(parcel)objects.tall=tall;
  let distance=fov*Math.max((tall?10.98:8.1)/heightSpace,(tall?7.99:form.width)/(maxWidth*m.aspect));
  const lift=stacked?Math.min(.48,24*distance/(fov*s.h)):0;
  let centerY=(form.id==='globe'?-.168:.065)-lift;
  stage.angle=yaw;
  stage.root.visible=shown>.001;
  const shake=energy*Math.sin(act.sinceTap*13.8);
  stage.root.rotation.set(pitch*(globe?.80:.41),-yaw,shake*(globe?.017:.026),'XYZ');
  stage.root.updateMatrixWorld(true);
  if(parcel){
    // Reserve the control margins when the lid swings towards the camera.
    // Use a fixed envelope so the camera doesn't bob with the prints.
    const limit=heightSpace*.5/fov;
    let hi=0,lo=0;
    for(const corner of giftExtents){
      const p=corner.clone();
      if(tall){p.x+=p.y<0?.30:0;p.y+=p.y<0?-1.661:1.63}
      p.applyQuaternion(stage.root.quaternion);
      hi=Math.max(hi,p.z+p.y/limit);
      lo=Math.max(lo,p.z-p.y/limit);
    }
    const fit=.5*(hi+lo),weight=smooth(.51,.84,fit/distance);
    distance=Math.max(distance,fit);
    centerY=mix(centerY,clamp((hi-lo)*.5*limit,-.86,.86),weight);
  }
  const orbitY=globe?.14:parcel?0:.39;
  cam.position.set(s.shift,centerY+pitch*(orbitY+(globe?0:4.26*clamp(stage.zoom-1))),distance);
  cam.rotation.set(0,0,s.bank*.54,'YXZ');
  m.f=fov*stage.zoom*s.fov;m.k=m.j=0;m.horizon=.5;
  cam.fov=Math.atan(.5/m.f)*360/Math.PI;cam.aspect=m.aspect;
  cam.updateProjectionMatrix();cam.updateMatrixWorld();
  scene.base.optics.value.set(m.aspect,m.f,0,0);
  scene.base.horizon.value=.5;
  const q=stage.root.quaternion;
  const poses=act.poses=scene.list.map(p=>pose(form,p.i,t,entry,tall));
  let best=s.active,min=Infinity;
  for(const p of scene.list){
    const {i,anchor:pos}=p,card=poses[i];
    p.focused=approach(p.focused||0,n===i?1:0,5.73,dt);
    const emphasis=p.focused;
    const at=card.mount.lock?0:energy*.115*Math.sin(act.sinceTap*10+i*1.83);
    pos.set(card.x,card.y,card.z).applyQuaternion(q);
    const rot=new T.Quaternion().setFromEuler(new T.Euler(card.rx,card.ry,card.rz+at,'YXZ')).premultiply(q);
    if(card.mount.offset)pos.add(v(0,0,card.mount.offset).applyQuaternion(rot));
    const size=card.h/3.5;
    const facing=v(0,0,1).applyQuaternion(rot).dot(cam.position.clone().sub(pos).normalize());
    const align=Math.abs(facing);
    const fade=frozen?Math.max(.83,card.a):mix(card.a,1,emphasis*stage.amount);
    p.stage={rot,size,alignment:align,inFront:!card.mount.closed||facing>-.58,pivot:null,mount:card.mount,facing};
    p.layout={edge:0,distant:false,lean:0,twist:0,fade,size};
    p.angle=0;p.turn=0;p.front=1;p.distance=50;
    p.dim=mix(1,.49,stage.amount*(1-emphasis))*(.98+.02*align);
    p.angleTo=Math.atan2(pos.x,distance-pos.z);
    stage.frames[i].visible=false;
    const score=Math.hypot(pos.x,pos.y)*.62-pos.z*.54+(1-align)*.78-(i===s.active?.59:0);
    if(score<min&&fade>.58&&(!card.mount.closed||facing>.065)){min=score;best=i}
  }
  stage.approachCard(s,dt,cam,m);
  if(allow&&n>=0&&s.active!==n)scene.events.select(n);
  if(allow&&n<0&&s.stageSelection<0&&stage.ready&&!s.grab&&best!==s.active)scene.events.select(best,false);
  stage.ready=entry>(parcel?(tall?2.58:2.47):2.23);
  stage.starPosition=null;
  if(light&&shown>.002){
    const reveal=smooth(.0,1.29,entry);
    const amount=shown*(1-(globe?.46:.62)*stage.amount);
    const individual=globe||parcel||form.id==='fan'||form.id==='carousel';
    motif.scale.setScalar(individual?1:.002+.998*smooth(.02,.76,entry));
    motif.visible=shown>.43;
    light.begin(amount*reveal,m.f*m.h*scene.base.pixel.value);
    if(kit){
      const age=act.sinceTap<4?act.sinceTap:(entry-.54)%17.3;
      const stir=s.calm||s.snow<=0?0:smooth(.0,.61,age)*smooth(0,2.45,3.986-age);
      // Project the farthest string above the viewport, even at the
      // widest zoom, at an angle or in a very tall window.
      const ceiling=Math.max(7.3,Math.abs(cam.position.y)+2+(cam.position.z+6)*.71/m.f);
      glassLights(kit,light,t,amount,energy,form.id,stir*(act.sinceTap<4?1:.704),ceiling);
    }
    animate(form.id,light,objects,poses,t,entry,act.sinceTap);
    light.send();
  }
}

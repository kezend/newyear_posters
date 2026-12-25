import * as T from 'three'
import {mix,clamp} from './math.js'
export const tau=Math.PI*2
export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export function randomStream(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
// Highlights from two tall softboxes and reflected garlands on polished brass.
// A view-dependent reflection keeps the bevels readable while turning the tree.
export const brass=new T.ShaderMaterial({
  side:T.DoubleSide,
  vertexShader:`varying vec3 n,eye;
  void main(){
    vec4 point=vec4(position,1.);
    vec3 localNormal=normal;
    #ifdef USE_INSTANCING
      point=instanceMatrix*point;
      localNormal=mat3(instanceMatrix)*normal;
    #endif
    vec4 p=modelViewMatrix*point;
    eye=-p.xyz;n=normalMatrix*localNormal;
    gl_Position=projectionMatrix*p;
  }`,
  fragmentShader:`varying vec3 n,eye;
  float strip(float t,float w){return exp(-t*t/w);}
  void main(){
    vec3 normal=normalize(n);
    vec3 view=normalize(eye);
    if(!gl_FrontFacing)normal*=-1.;
    vec3 r=reflect(-view,normal);
    float edge=pow(1.-clamp(dot(view,normal),0.,1.),3.);
    float l=.27+.36*(r.y+.5)+.28*max(0.,normal.y)+edge*.56;
    l+=strip(r.x+.45*r.y-.17,.009)*.85+strip(r.x+r.y*.13+.7,.035)*.78;
    l+=strip(r.y-.68,.035)*.88+strip(r.y+.43,.035)*.65;
    float s=strip(r.y-.32,.0015)+strip(r.y+.57,.00065)+strip(r.x+r.y*.4+.77,.0035);
    vec3 color=vec3(1.,.71,.305)*l+vec3(1.,.94,.78)*(s*.77+max(l-1.,0.)*.81);
    gl_FragColor=vec4(color,1.);
  }`
});
const wire=new T.MeshBasicMaterial({color:0x62512b});
const solid=(g,material=brass)=>new T.Mesh(g,material);
function tube(group,points,r,mat=brass,segments=4){
  const line=new T.CatmullRomCurve3(points);
  const tube=solid(new T.TubeGeometry(line,Math.max(points.length*2,12),r,segments,false),mat);
  group.add(tube);return tube;
}
export function star(group,y,size){
  const holder=new T.Group();
  group.add(holder);holder.position.y=y;holder.scale.setScalar(size);
  const pos=[];
  const point=(i,r=1,d=0)=>[Math.sin(tau*i/10)*r*(i%2?.437:1),Math.cos(tau*i/10)*r*(i%2?.437:1),d];
  for(let i=0;i<10;i++){
    const next=i+1;
    for(let side of [-1,1]){
      const A=point(i,.933,side*.061),B=point(next,.933,side*.061);
      const face=[...B,...A,0,0,side*.343];
      if(side>0)pos.push(...face);else pos.push(...A,...B,0,0,side*.343);
      pos.push(...point(i),...A,...B,...point(i),...B,...point(next));
    }
  }
  const mesh=new T.BufferGeometry();mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));mesh.computeVertexNormals();
  holder.add(solid(mesh));
  return holder;
}
const glimmer=`attribute vec4 seed;
uniform float clock,dpi,light,progress;
varying vec4 tint;
varying float twinkle;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*p;
  float flicker=sin(clock*(1.18+2.54*seed.y)+seed.x*87.);
  float blink=pow(max(0.,flicker),14.);
  float fade=smoothstep(seed.w*.91,seed.w*.91+.09,progress);
  float size=seed.z;
  float scale=clamp(projectionMatrix[1][1]/max(2.5,-p.z)*4.15,.62,4.6);
  gl_PointSize=clamp((1.+.13*flicker+.36*blink)*size*dpi*scale,1.,290.);
  vec3 c=mix(vec3(1.,.39,.066),vec3(1.,.81,.435),seed.y);
  tint=vec4(c,fade*light*(.75+blink*.35+.17*flicker));
  twinkle=blink;
}`;
const flare=`varying vec4 tint;
varying float twinkle;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=length(p);
  if(r>=1.)discard;
  float star=(exp(-140.*abs(p.x)-6.*abs(p.y))+exp(-140.*abs(p.y)-6.*abs(p.x)))*twinkle;
  float body=exp(-48.*r*r)*.29+.55*exp(-15.*r);
  float corona=.226*exp(-5.31*r*r)*(1.-r);
  float tip=1.-smoothstep(.012,.069,r);
  vec3 glow=tint.rgb*(corona+body+.48*star)+vec3(1.,.88,.52)*(1.4*tip);
  gl_FragColor=vec4(glow,tint.a);
}`
// Flame-shaped glass capsules are seated in individual brass fittings.
// The hot filament, the coloured glass edge and the lens halo are separate.
const bulbs=()=>new T.ShaderMaterial({
  vertexShader:`varying vec3 tone;
  void main(){
    vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
    vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
    float front=abs(dot(n,normalize(-p.xyz)));
    float filament=pow(front,2.4)*smoothstep(-.96,-.32,position.y);
    float highlight=pow(max(0.,dot(n,normalize(vec3(-.5,.64,.59)))),20.);
    tone=mix(instanceColor*.89,vec3(1.45,1.24,.92),filament)+highlight*.64;
    gl_Position=projectionMatrix*p;
  }`,
  fragmentShader:`varying vec3 tone;void main(){gl_FragColor=vec4(tone,1.);}`
});
export function garland(group,points,extra,base,small=false){
  const rnd=randomStream(751234);
  const all=points.concat(extra);
  const geo=new T.BufferGeometry();
  const pos=[],seed=[];
  const lamps=new T.InstancedMesh(new T.SphereGeometry(1,14,10),small?new T.MeshBasicMaterial():bulbs(),points.length);
  const cap=new T.InstancedMesh(new T.CylinderGeometry(1,.79,1,8),new T.MeshBasicMaterial({color:0xaa853f}),points.length);
  const tmp=new T.Object3D(),up=v(0,1,0);
  for(const [i,p] of all.entries()){
    const tint=p.bulb;
    const warmth=tint?(tint.amber?.04+tint.hue*.21:.36+tint.hue*.63):rnd();
    const r=tint?(tint.large?.72:.878)*tint.length:(small?.0165:.022)*(.77+.56*rnd());
    pos.push(p.x,p.y,p.z);
    seed.push(rnd(),warmth,p.flare||r*(small?2060:tint.large?2430:2260),p.arrival??(i/all.length));
    if(i>=points.length)continue;
    tmp.position.copy(p);
    if(tint)tmp.quaternion.setFromUnitVectors(up,tint.axis);
    tmp.scale.set(r,tint?tint.length:r,r);tmp.updateMatrix();
    lamps.setMatrixAt(i,tmp.matrix);
    lamps.setColorAt(i,tint?new T.Color().setRGB(1,.31+.54*warmth,.079+.43*warmth):new T.Color().setRGB(1,.71+.25*warmth,.38+.41*warmth));
    if(tint)tmp.position.addScaledVector(tint.axis,-tint.length*1.17);
    else tmp.position.y-=r;
    tmp.scale.set(r*.7,r*.86,r*.7);tmp.updateMatrix();cap.setMatrixAt(i,tmp.matrix);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('seed',new T.Float32BufferAttribute(seed,4));
  const uniforms={clock:base.time,dpi:base.pixel,light:{value:1},progress:{value:1}};
  const bloom=new T.Points(geo,new T.ShaderMaterial({
    uniforms,vertexShader:glimmer,fragmentShader:flare,
    transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  bloom.renderOrder=3;bloom.frustumCulled=false;
  group.add(lamps,cap,bloom);
  return {bloom,lamps,cap,uniforms,points,advance(f){
    uniforms.progress.value=f;
    cap.count=lamps.count=Math.round(points.length*f);
  }};
}
export const starLight=y=>[
  Object.assign(v(0,y,.142),{flare:212,arrival:.94}),
  Object.assign(v(0,y,-.142),{flare:212,arrival:.94}),
  ...Array.from({length:5},(_,k)=>Object.assign(v(.33*Math.sin(tau*k/5),y+.33*Math.cos(tau*k/5),0),{flare:49,arrival:.93}))
];
export function chain(group,pts,r=.008){
  return tube(group,pts,r,wire,5);
}

import * as T from 'three'
import {brass, v} from './ornaments.js'
import {clamp, rest, spring} from './math.js'

// Coordinates in the frame use the height of the printed sheet (3.5).
// The tree's coordinate system is in metres. The bottom of the S-hook
// and the centre of the top ring share ONE pivot in both spaces.
export const eyeX=.867,eyeY=1.899,apex=2.658,recess=-1.71;
const height=3.5,hookLength=.105;
const up=v(0,1,0);
export function hangingPoint([az,y,h],radius,index){
  // The attachment is well inside the foliage, above and behind the rail.
  // The longer sloping cords lay the print against the outer branches.
  const reach=radius((3.29-y+.55*h)/6.65)+.295+recess*h/height;
  const dir=v(Math.sin(az),0,Math.cos(az));
  const tangent=v(dir.z,0,-dir.x);
  const pivot=dir.clone().multiplyScalar(reach);
  pivot.y=y+apex/height*h;
  const wood=pivot.clone().addScaledVector(up,hookLength*h);
  return {az,y,h,reach,dir,tangent,pivot,wood,index,lag:rest(),swing:rest(),torsion:rest()};
}

// Batch the metal pieces on each rigid part. All fixtures have a real
// profile so they still catch highlights in a grazing side view.
class Metals{
  constructor(){this.xyz=[];this.norm=[]}
  add(geo,point,quat){
    let g=geo.index?geo.toNonIndexed():geo;
    if(quat)g.applyQuaternion(quat);
    if(point)g.translate(point.x,point.y,point.z);
    const a=g.attributes.position.array,n=g.attributes.normal.array;
    for(let i=0;i<a.length;i++){this.xyz.push(a[i]);this.norm.push(n[i])}
    if(g!==geo)g.dispose();
    geo.dispose();
  }
  bar(x,y,z,w,h,d){
    this.add(new T.BoxGeometry(w,h,d),v(x,y,z));
  }
  ring(x,y,z,r,b,angle=0){
    this.add(new T.TorusGeometry(r,b,7,23),v(x,y,z),new T.Quaternion().setFromAxisAngle(up,angle));
  }
  tube(points,r,count=44){
    this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points),count,r,8,false));
  }
  crimp(at,dir,r,h){
    this.add(new T.CylinderGeometry(r*.91,r,h,12),at,new T.Quaternion().setFromUnitVectors(up,dir));
  }
  dot(at,r){this.add(new T.SphereGeometry(r,11,7),at)}
  bake(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.norm,3));
    return g;
  }
}

const thread=new T.ShaderMaterial({
  vertexShader:`varying vec3 n,p;
  varying vec2 st;
  void main(){
    vec4 q=modelViewMatrix*vec4(position,1.);
    n=normalMatrix*normal;
    st=uv;p=q.xyz;
    gl_Position=projectionMatrix*q;
  }`,
  fragmentShader:`varying vec3 n,p;
  varying vec2 st;
  void main(){
    vec3 normalV=normalize(n);
    float strand=st.x*3.+st.y*19.;
    float band=.5+.5*cos(6.28318*strand);
    float fine=1.-smoothstep(.07,.62,fwidth(strand));
    float braid=mix(.52,band,fine);
    float filament=mix(.23,smoothstep(.63,.91,band),fine);
    vec3 silk=mix(vec3(.43,.081,.035),vec3(.99,.673,.179),.27+filament*.73);
    float facing=clamp(dot(normalV,normalize(vec3(-.54,.6,.72))),0.,1.);
    float spec=pow(abs(dot(normalV,normalize(-p))),9.);
    vec3 color=silk*(.68+.33*facing+.25*braid);
    color+=vec3(1.,.85,.55)*spec*(.19+filament*.75);
    gl_FragColor=vec4(color,1.);
  }`
});

let frameGeos;
function fittings(){
  const metal=new Metals(),cords=[];
  // Recessed print rail, polished inner lip and rounded fasteners.
  for(const sign of [-1,1]){
    metal.bar(sign*1.247,0,-.022,.055,3.603,.081);
    metal.bar(0,sign*1.773,-.022,2.55,.058,.083);
    metal.bar(sign*1.272,0,-.014,.012,3.605,.107);
    metal.bar(0,sign*1.795,-.014,2.553,.012,.104);
    for(const j of [-1,1])metal.dot(v(sign*1.246,1.771*j,.013),.021);

    // Two brass tabs fastened through the rail. Each has an eye and a
    // split ring turned through 90 degrees with the cord looped through it.
    const x=eyeX*sign;
    metal.bar(x,1.806,-.009,.193,.083,.103);
    metal.bar(x,1.848,-.011,.118,.029,.088);
    metal.dot(v(x,1.806,.044),.031);
    metal.ring(x,eyeY,.0,.067,.0185,.33*sign);
    metal.ring(x-sign*.033,eyeY+.063,.0,.049,.014,1.31*sign);
    const from=v(x-sign*.046,eyeY+.09,.006),to=v(sign*.042,apex-.018,recess+.036);
    const direction=to.clone().sub(from),len=direction.length();direction.normalize();
    const axis=new T.Quaternion().setFromUnitVectors(up,direction);
    const cord=new T.CylinderGeometry(.016,.016,len,12,1);
    cord.applyQuaternion(axis);
    const mid=v().lerpVectors(from,to,.5);
    cord.translate(mid.x,mid.y,mid.z);cords.push(cord);
    // Folded and bound ends with narrow collars where the cord returns.
    for(const [end,d] of [[from,1],[to,-1]]){
      metal.crimp(end.clone().addScaledVector(direction,.055*d),direction,.029,.116);
      for(const k of [.019,.105])metal.crimp(end.clone().addScaledVector(direction,k*d),direction,.033,.017);
    }
  }
  metal.ring(0,apex,recess,.072,.019,.18);
  const rail=metal.bake();
  const silk=new T.BufferGeometry();
  for(const attr of ['position','normal','uv']){
    const parts=cords.map(c=>c.toNonIndexed().getAttribute(attr));
    silk.setAttribute(attr,new T.Float32BufferAttribute(parts.flatMap(a=>Array.from(a.array)),parts[0].itemSize));
  }
  for(const c of cords)c.dispose();
  return {rail,silk};
}
export function ornamentFrame(mesh){
  frameGeos??=fittings();
  const frame=new T.Group();
  frame.add(new T.Mesh(frameGeos.rail,brass),new T.Mesh(frameGeos.silk,thread));
  mesh.add(frame);
  return frame;
}

// Branch grows along local Z. A hand bent hook, perpendicular to the
// twig, passes over the bark and turns sideways through the lower ring.
export function installHooks(group,pins){
  const metal=new Metals();
  for(const {az,h,wood} of pins){
    const position=(x,y,z)=>v(x*h,y*h,z*h).applyAxisAngle(up,az).add(wood);
    const path=[
      [-.033,-.031,-.007],[-.038,-.006,-.006],[-.03,.025,0],
      [0,.035,.003],[.03,.027,.006],[.037,.002,.005],
      [.028,-.034,.004],[.012,-.066,.005],[.005,-.093,.02],
      [.002,-.119,.026],[0,-.143,.019],[-.003,-.149,.001],
      [-.006,-.141,-.02],[-.006,-.121,-.027],[-.004,-.105,-.02]
    ].map(([x,y,z])=>position(x*.71,y*hookLength/.128,z));
    metal.tube(path,.0053*h,48);
    metal.dot(path[0],h*.0094);metal.dot(path[path.length-1],h*.0093);
  }
  const fixture=new T.Mesh(metal.bake(),brass);
  group.add(fixture);return fixture;
}

export function fromPivot(pivot,scale,rot,dest){
  return dest.set(0,-apex*scale,-recess*scale).applyQuaternion(rot).add(pivot);
}

// Inertial deflection follows the change in angular velocity, not the
// pointer position. A damped pendulum and a slower torsion spring run
// at each hook. Keeping the lengths fixed prevents the cords stretching.
export function swingPose(pin,time,a,spin,accel,dt,still,hover){
  if(still)return new T.Euler(0,a-.43*Math.sin(a),0,'YXZ');
  const k=pin.index;
  const soft=Math.min(1.72,pin.reach);
  const breeze=.008*Math.sin(time*1.48+k*2.1)+.006*Math.sin(time*.694+k*4.46);
  pin.swing.v+=clamp(accel,-2.1,2.1)*soft*.197;
  pin.torsion.v-=clamp(accel,-2.1,2.1)*.22;
  const roll=spring(pin.swing,breeze,4.18/Math.sqrt(pin.h),dt,.258);
  const forward=spring(pin.lag,-.015-.012*spin*spin-breeze-hover*.051,4.46,dt,.38);
  const turn=spring(pin.torsion,breeze*1.86+.057*spin,3.84+.06*k,dt,.39);
  const facing=(a-.435*Math.sin(a))*(1-.556*hover)+clamp(turn,-.161,.161);
  return new T.Euler(clamp(forward,-.15,.08),facing,clamp(roll,-.153,.153),'YXZ');
}

import * as T from 'three'
import {brass,randomStream,v,tau} from './ornaments.js'
import {smooth,clamp} from './math.js'
import {gold,snow,white} from './radiance.js'
import {globeRadius,crystalRadius,globeCenter,crystalCenter} from './surfaces.js'
import {loop} from './repertoire.js'

const litVertex=`
varying vec3 normalV,eye,p;
void main(){
  vec4 point=vec4(position,1.);
  #ifdef USE_INSTANCING
    point=instanceMatrix*point;
  #endif
  vec4 at=modelViewMatrix*point;
  normalV=normalMatrix*normal;eye=-at.xyz;p=position;
  gl_Position=projectionMatrix*at;
}`;
// Thin blown glass. Long, curved studio reflections, small filament
// highlights and a faint second rim make the clear shell legible over
// black without placing an opaque material over the print.
function glass(tint,sheen){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,uniforms:{tint:{value:v(...tint)},sheen},vertexShader:litVertex,
    fragmentShader:`
      uniform vec3 tint;
      uniform float sheen;
      varying vec3 normalV,eye,p;
      float spot(vec3 r,vec3 n,float w){return exp((dot(r,normalize(n))-1.)*w);}
      float ribbon(float x,float w){return exp(-x*x/w);}
      void main(){
        vec3 V=normalize(eye),N=normalize(normalV),r=reflect(-V,N);
        float v=clamp(dot(N,V),.0,1.);
        float edge=pow(1.-v,3.);
        float coast=ribbon(v-.17,.0029);
        float second=ribbon(v-.225,.00013);
        float gleam=spot(r,vec3(-.64,.81,-.17),32.)*.35;
        gleam+=spot(r,vec3(.67,.62,.081),377.);
        gleam+=spot(r,vec3(-.58,.55,.52),498.);
        gleam+=spot(r,vec3(.54,-.41,-.65),98.)*.64;
        float q=r.y+.28*r.x;
        float left=smoothstep(.05,.44,-r.x)*smoothstep(-.5,.1,r.z)*(1.-smoothstep(.43,.9,r.z));
        float strip=ribbon(q-.36,.0094)*left*.42+ribbon(q-.46,.0012)*left*.53;
        strip+=ribbon(q-.4,.0023)*smoothstep(.27,.62,r.x)*smoothstep(-.21,.82,-r.z)*.91;
        strip+=ribbon(r.y+.33,.00067)*smoothstep(.02,.98,-r.z)*.64;
        float boxLight=smoothstep(.386,.426,r.y-.38*r.x)*(1.-smoothstep(.653,.788,r.y-.38*r.x));
        boxLight*=smoothstep(.37,.65,-r.x)*(1.-smoothstep(.51,.73,r.z))*.287;
        float warmth=smoothstep(.011,.876,-N.y);
        float rim=.19*coast+edge*.93+.19*second+.057*pow(1.-v,1.17);
        float flash=strip+boxLight+gleam;
        vec3 color=mix(tint,mix(vec3(.89,.98,1.),vec3(1.,.697,.32),warmth),.36);
        color=mix(color,vec3(1.),clamp(flash*1.78,.0,1.));
        float alpha=.019+.041*warmth+rim+flash;
        gl_FragColor=vec4(color,sheen*min(.995,alpha));
      }`
  });
}
export function object(parent,geo,mat,where=[0,0,0]){
  const obj=new T.Mesh(geo,mat);obj.position.set(...where);
  parent.add(obj);return obj;
}
export function lathe(parent,profile,mat=brass){
  return object(parent,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),112),mat);
}
export function band(parent,r,y,thick,mat=brass){
  const ring=object(parent,new T.TorusGeometry(r,thick,9,132),mat,[0,y,0]);
  ring.rotation.x=Math.PI*.5;return ring;
}
export function metal(colour,gloss=.66,grain=0){
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{tint:{value:v(...colour)},gloss:{value:gloss},grain:{value:grain}},
    vertexShader:litVertex,fragmentShader:`
      varying vec3 normalV,eye,p;
      uniform vec3 tint;uniform float gloss,grain;
      void main(){
        vec3 V=normalize(eye),N=normalize(normalV);
        if(!gl_FrontFacing)N*=-1.;
        vec3 r=reflect(-V,N);
        float nv=clamp(dot(N,V),0.,1.);
        float rim=pow(1.-nv,2.);
        float l=dot(N,normalize(vec3(-.4,.8,.53)))*.38+.39+.19*rim;
        float s=pow(max(.0,dot(r,normalize(vec3(-.7,.85,.61)))),6.+gloss*33.);
        s+=pow(max(.0,dot(r,normalize(vec3(.853,.43,.049)))),28.)*.68;
        s+=exp(-pow(abs(r.y+.45-r.x*.2),2.)/.0017)*.28;
        s+=exp(-pow(abs(r.y-.63),2.)/.006)*.49;
        float granule=fract(sin(dot(floor(p.xzy*650.),vec3(34.72,16.82,92.21)))*3685.125)-.5;
        vec3 surface=tint*(l+.21+grain*granule)+(.34*tint+vec3(.76,.887,1.))*s*gloss;
        gl_FragColor=vec4(surface,1.);
      }`
  });
}
function crown(parent,r){
  const cap=new T.Group();parent.add(cap);
  cap.scale.setScalar(r);
  lathe(cap,[[.133,.975],[.141,.981],[.139,1.002],[.131,1.019],[.131,1.073],[.111,1.092],[.015,1.096],[.002,1.096]]);
  band(cap,.133,1.068,.008);
  band(cap,.135,.998,.009);
  const flutes=new T.InstancedMesh(new T.CylinderGeometry(.0033,.005,.067,5),brass,36);
  for(let j=0;j<36;j++){
    const phi=j*tau/36;
    flutes.setMatrixAt(j,new T.Matrix4().makeTranslation(Math.sin(phi)*.131,1.036,Math.cos(phi)*.131));
  }
  cap.add(flutes);
  object(cap,new T.TorusGeometry(.063,.0091,9,36),brass,[0,1.147,0]);
}
function pedestal(parent){
  const enamel=metal([.047,.116,.163],.61,.16);
  const soft=metal([.724,.814,.948],.39,.34);
  lathe(parent,[[0,-3.57],[2.17,-3.57],[2.277,-3.481],[2.28,-3.38],[2.24,-3.316],[2.11,-3.22],
    [2.035,-3.103],[2.035,-2.679],[2.14,-2.515],[2.137,-2.367],[1.97,-2.26],[0,-2.26]],enamel);
  for(const [r,y,w] of [[2.24,-3.49,.045],[2.268,-3.38,.032],[2.11,-3.218,.02],[2.04,-3.08,.018],[2.048,-2.707,.035],[2.139,-2.506,.049],[2.141,-2.393,.016]])band(parent,r,y,w);
  const mat=metal([.62,.364,.108],.64);
  const grooves=new T.InstancedMesh(new T.CylinderGeometry(.013,.013,.334,7),mat,260);
  for(let i=0;i<260;i++){
    const a=tau*i/260;
    grooves.setMatrixAt(i,new T.Matrix4().makeTranslation(Math.sin(a)*2.032,-2.897,Math.cos(a)*2.032));
  }
  parent.add(grooves);
  const ground=object(parent,new T.SphereGeometry(2.014,96,32),soft,[0,-2.317,0]);
  ground.scale.y=.081;
  const rnd=randomStream(8414);
  const hills=new T.InstancedMesh(new T.SphereGeometry(1,12,7),soft,117);
  const tmp=new T.Object3D();
  for(let i=0;i<117;i++){
    const u=i*tau/117,r=1.866+.072*rnd();
    tmp.position.set(r*Math.sin(u),-2.27+.048*rnd(),r*Math.cos(u));
    tmp.scale.set(.092+.13*rnd(),.068+.126*rnd(),.084+.116*rnd());
    tmp.updateMatrix();hills.setMatrixAt(i,tmp.matrix);
  }
  parent.add(hills);
}
export function makeGlassObjects(root,key){
  const hanging=key==='crystal';
  const sheen={value:1},group=new T.Group();root.add(group);
  const r=hanging?crystalRadius:globeRadius;
  const mat=glass(hanging?[.972,.782,.61]:snow,sheen);
  const shell=object(group,new T.SphereGeometry(r,120,92,0,tau,0,hanging?Math.PI:2.56),mat);
  shell.renderOrder=3;
  if(hanging)crown(group,r);else pedestal(root);
  group.position.y=hanging?crystalCenter:globeCenter;
  return {sheen,group,r};
}
export function glassLights(kit,b,t,show,energy,key,stir,ceiling){
  const globe=key==='globe',pos=kit.group.position,r=kit.r;
  kit.sheen.value=show;
  if(!globe){
    b.line([0,pos.y+1.191*r,0],[0,ceiling,0],gold,.91);
    b.jewel([-.13,2.985,.33],.36,gold);
  }
  const seed=b.seed;
  for(let i=0;i<(globe?1510:738);i++){
    const a=seed[i]*tau+.102*t+(globe?stir*2.41:energy*1.87)*seed[700+i];
    const u=loop(seed[i+1600]-t*(.055+.087*seed[3100+i])+(globe?stir*.158:energy*.067));
    const y=6.03*u-3;
    const radius=Math.sqrt(Math.max(.012,9.29-y*y))*Math.sqrt(seed[4700+i]);
    const x=Math.sin(a)*radius,z=Math.cos(a)*radius;
    const width=.028+.123*seed[6000+i]**5;
    const alpha=clamp((globe?y+2.58:3.021-Math.abs(y))*4);
    b.dot([x,y+pos.y,z],width*(1.+.73*energy),globe?snow:gold,alpha*(.43+.48*seed[i]));
  }
  if(globe){
    if(stir>.001){
      // Ice dust rises from the foot in a small vortex inside the glass.
      // The glass-bound prints occlude dust according to its real depth.
      for(let i=0;i<1070;i++){
        const u=loop(seed[i+2138]+t*(.277+.059*seed[i]));
        const angle=13.06*u-3.036*t+seed[i+5126]*1.63+.356*seed[i+3947];
        const radius=(.313+.665*seed[1508+i])*(1.12+.237*Math.sin(9*u+.62*t))*(1.47-.62*u);
        const y=-2.168+4.771*u+.547*(seed[3727+i]-.5);
        const p=[Math.sin(angle)*radius,y,.114+Math.cos(angle)*radius];
        const w=stir*smooth(.009,.223,u)*smooth(.0,.393,1-u);
        const flash=seed[6901+i]>.985;
        b.dot(p,flash?.227:.032+.082*seed[i+4800]**2,i%8?snow:gold,w*(flash?1.16:.627),flash?.81:0);
      }
    }
    for(let i=0;i<78;i++){
      const a=tau*i/78;
      b.dot([2.084*Math.sin(a),-2.61,2.084*Math.cos(a)],.148,gold,.604+.308*Math.sin(a*6.-t*2.));
    }
  }
}

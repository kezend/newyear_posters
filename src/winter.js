import * as T from 'three'
import {lensGLSL} from './shaders.js'
import {approach,clamp} from './math.js'
const U=value=>({value});
const vertex=`
${lensGLSL}
uniform float time,pixel,night,strength,wind,drift;
uniform vec3 origin;
attribute vec4 seed;
varying vec4 flake;
varying vec2 direction;
void main(){
  vec3 loc=position;
  float t=time*(.21+.62*seed.y);
  loc.y-=t;
  loc.x+=sin(loc.z*.62+t*1.18+seed.x*27.)*.32+drift*(1.4-seed.x)+time*.046;
  loc.z+=cos(t*.71+loc.x*.53)*.22;
  loc+=vec3(sin(.45*time+loc.y),0.,cos(loc.x+.92*time))*.13;
  vec3 cell=vec3(30.,18.,30.);
  vec3 p=mod(loc-origin+cell*.5,cell)-cell*.5;
  vec3 eye=mat3(viewMatrix)*p;
  float d=length(p);
  float falloff=smoothstep(.5,1.42,d)*(1.-smoothstep(8.,14.8,d));
  float extent=1.-smoothstep(1.7,2.01,abs(atan(eye.x,-eye.z)));
  float amount=1.-smoothstep(strength*.965,strength*1.01+.001,seed.z);
  float a=amount*falloff*extent*(.42+.58*seed.w)*(.88+.12*sin(4.*t+position.x))*(1.-night);
  if(a<.014){gl_Position=vec4(3.);gl_PointSize=1.;return;}
  gl_Position=panorama(eye);
  float nearBlur=1.-smoothstep(.4,4.8,d);
  float focus=pow(nearBlur,2.)*.94+.35*smoothstep(6.5,16.,d);
  float width=(stage>.5?1.36:1.)*(19.8+31.*pow(seed.x,3.))/d*(1.+focus*2.);
  gl_PointSize=clamp(width*pixel,1.,53.*pixel);
  flake=vec4(a*(1.51-.86*focus),focus,seed.z,.0);
  float angle=t*2.+seed.z*19.+wind;
  direction=vec2(cos(angle),sin(angle));
}`;
const fragment=`
varying vec4 flake;
varying vec2 direction;
void main(){
  vec2 xy=gl_PointCoord-.5;
  vec2 p=vec2(dot(direction,xy),dot(vec2(-direction.y,direction.x),xy));
  p.y*=1.+(.29+.26*flake.z)*(1.-flake.y);
  float r=dot(p,p)*4.;
  if(r>1.)discard;
  float glow=exp(-4.8*r);
  float white=exp(-13.*r);
  float outOfFocus=(1.-smoothstep(.35,1.,r))*.48+.11*exp(-210.*(r-.45)*(r-.45));
  float alpha=mix(.69*glow+.6*white,outOfFocus,flake.y);
  alpha+=flake.w*.055*max(0.,1.-r);
  vec3 c=mix(vec3(.62,.77,.99),vec3(1.,.985,.96),flake.z);
  gl_FragColor=vec4(c,alpha*flake.x);
}`;
// Each group travels along the same vortex field at a different speed.
// The initial position and surface normal come from the exact contact point.
const trail=`
${lensGLSL}
uniform vec3 contact,center;
uniform vec4 orientation;
uniform float pixel,age,spread,power,night;
attribute vec4 seed;
varying vec4 flake;
varying vec2 direction;
vec3 rotateVector(vec3 v){return v+2.*cross(orientation.xyz,cross(orientation.xyz,v)+orientation.w*v);}
void main(){
  float lane=floor(seed.x*3.);
  float delay=seed.w*.41+lane*.074;
  float f=clamp((age-delay)/(1.06+.36*seed.y),0.,1.);
  float phase=1.-pow(1.-f,2.2);
  float path=phase*(1.-.27*seed.w);
  float angle=path*9.25+lane*2.094+seed.y*.11;
  float size=spread*(.45+.55*min(1.5,power));
  float radius=(.06+sin(phase*1.79))*(1.04+lane*.18)*size;
  vec3 q=vec3(radius*1.32*cos(angle),radius*.455*sin(angle)+path*1.94*size,sin(angle+.43)*radius*.81+size*.38*path);
  float scatter=.01+pow(seed.z,3.)*.47*phase+f*f*.38;
  q+=position*scatter*size;
  q.y-=f*f*size*.68;
  vec3 world=mix(contact,center,.48*phase)+rotateVector(q);
  vec3 eye=(viewMatrix*vec4(world,1.)).xyz;
  gl_Position=panorama(eye);
  float alpha=smoothstep(.0,.085,f)*(1.-smoothstep(.27,.89,f))*(.91-.54*seed.z)*(.55+.76*seed.y);
  alpha*=smoothstep(.23,.72,length(eye))*min(1.34,power*1.24);
  alpha*=mix(.39,.82,smoothstep(.4,1.41,power));
  float glint=pow(max(0.,cos(f*23.+seed.x*44.)),18.);
  float scale=pixel*size/max(.55,length(eye));
  // The print comes forward through the snowfall during the close-up.
  // Keep the flash behind it, with a softer falloff around the perimeter.
  alpha*=1.-.52*night;
  if(stage>.5)scale*=4.28;
  float sizePx=(9.2+27.*pow(seed.y,5.))*(1.+glint*1.03)*scale;
  float star=step(.964,seed.y)*glint;
  gl_PointSize=clamp(sizePx*.85+star*46.*scale,1.05,31.*pixel);
  flake=vec4(alpha,star,seed.x,seed.z);
  direction=vec2(cos(angle),sin(angle));
}
`;
const shimmer=`
varying vec4 flake;
varying vec2 direction;
void main(){
  vec2 xy=(gl_PointCoord-.5)*2.;
  vec2 p=vec2(dot(direction,xy),dot(vec2(-direction.y,direction.x),xy));
  p.x*=1.+.32*flake.z;
  float r=dot(p,p);
  if(r>1.)discard;
  float glint=exp(-32.*abs(xy.x)-4.*abs(xy.y))+exp(-32.*abs(xy.y)-4.*abs(xy.x));
  float lum=exp(-9.*r)*1.54+exp(-3.1*r)*.12+.43*glint*flake.y;
  vec3 c=mix(vec3(.59,.78,1.),vec3(1.,.962,.895),flake.z);
  c=mix(c,vec3(.67,.85,1.),flake.y);
  gl_FragColor=vec4(c,lum*flake.x);
}
`;
const sparks=`
${lensGLSL}
uniform float time,pixel;
attribute float life;
attribute vec4 seed;
varying vec4 flake;
varying vec2 direction;
void main(){
  float f=clamp((time-life)/(.4+.625*seed.w),0.,1.);
  if(f>=1.){gl_Position=vec4(3.);gl_PointSize=1.;return;}
  float radius=(.008+f*.096)*(.3+seed.z);
  float a=seed.x*6.283+f*3.7;
  vec3 move=vec3(sin(a),cos(a)+f,cos(seed.z*8.))*radius;
  move.y-=.124*f*f;
  vec3 eye=(viewMatrix*vec4(position+move,1.)).xyz;
  gl_Position=panorama(eye);
  gl_PointSize=clamp((1.47+6.8*pow(seed.y,4.))*(1.-f*.69)*pixel,1.,28.*pixel);
  flake=vec4((1.-smoothstep(0.,.95,f))*(.17+seed.y*.46),seed.y*seed.y,seed.z,0.);
  direction=vec2(sin(a),cos(a));
}
`;
function makeCloud(scene,number,material,space,layer){
  const geo=new T.BufferGeometry(),pos=new Float32Array(number*3),seeds=new Float32Array(number*4);
  let seed=738297;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<number;i++){
    for(let j=0;j<3;j++)pos[3*i+j]=(random()-.5)*space[j];
    for(let j=0;j<4;j++)seeds[4*i+j]=random();
  }
  geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('seed',new T.BufferAttribute(seeds,4));
  const cloud=new T.Points(geo,material);cloud.frustumCulled=false;cloud.renderOrder=layer;scene.add(cloud);return cloud;
}
const shader=(v,uniforms)=>new T.ShaderMaterial({vertexShader:v,fragmentShader:v===trail?shimmer:fragment,uniforms,
  transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending});
export class Winter {
  constructor(scene,base,small) {
    this.uniforms={...base,wind:U(0),drift:U(0),strength:U(0)};
    this.snow=makeCloud(scene,small?9650:12950,shader(vertex,this.uniforms),[30,18,30],2);
    this.fx=[];
    for(let n=0;n<4;n++){
      const u={...base,contact:U(new T.Vector3()),center:U(new T.Vector3()),orientation:U(new T.Quaternion()),age:U(2),power:U(1),spread:U(0)};
      const cloud=makeCloud(scene,small?1510:2370,shader(trail,u),[2,2,2],5);
      cloud.visible=false;
      this.fx.push({cloud,u});
    }
    this.n=0;
    const glowMaterial=shader(sparks,base);
    glowMaterial.fragmentShader=shimmer;
    glowMaterial.depthTest=false;
    this.trail=makeCloud(scene,920,glowMaterial,[0,0,0],5);
    this.trail.geometry.setAttribute('life',new T.BufferAttribute(new Float32Array(920).fill(-100),1).setUsage(T.DynamicDrawUsage));
    this.trail.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    this.trail.visible=false;
    this.index=0;this.lastMove=-100;this.clock=base.time;
  }
  trace(a,b){
    const geo=this.trail.geometry.attributes,n=clamp(Math.round(a.distanceTo(b)*73),3,16);
    for(let i=0;i<n;i++){
      const index=this.index++%geo.life.count,t=i/n;
      geo.position.setXYZ(index,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
      geo.life.setX(index,this.clock.value);
    }
    this.lastMove=this.clock.value;
    geo.life.needsUpdate=true;geo.position.needsUpdate=true;
  }
  effect(contact,center,rotation,power,size) {
    const {u,cloud}=this.fx[this.n++%this.fx.length];
    // The same spiral lasts on screen with far fewer visible particles
    // while the visitor skims a print. The brightest burst is for the star.
    const fraction=power<.5?.223:power<.86?.3:power<1.2?.415:.487;
    cloud.geometry.setDrawRange(0,Math.floor(cloud.geometry.attributes.position.count*fraction));
    u.age.value=.006;u.contact.value.copy(contact);u.center.value.copy(center);
    u.orientation.value.copy(rotation);u.power.value=power;u.spread.value=size;
  }
  update(dt,s){
    const u=this.uniforms;
    u.strength.value=approach(u.strength.value,s.calm?0:s.snow,6,dt);
    u.wind.value=approach(u.wind.value,s.gust,3,dt);
    u.drift.value+=u.wind.value*dt*.57;
    this.trail.visible=!s.calm&&s.snow>.001&&s.inspect<.02&&this.clock.value-this.lastMove<1.35;

    this.snow.visible=u.strength.value>.001&&s.inspect<.97;
    for(const {cloud,u} of this.fx){
      u.age.value+=dt*.815;
      if(s.calm||!s.snow)u.age.value=2;
      cloud.visible=u.age.value<1.91;
    }
  }
}

import * as T from 'three'
import {clamp} from './math.js'
import {tau,loop} from './repertoire.js'
import {randomStream} from './ornaments.js'

// Spectral colour values for lights are display-referred. The dark edges
// of a luminous fleck do not write depth or erase the surface behind it.
export const gold=[1,.692,.294],snow=[.772,.896,1],blue=[.27,.541,1],
  ink=[.46,.31,.94],pink=[1,.276,.363],mint=[.36,1,.829],white=[1,.986,.951],lilac=[.89,.567,1];
export const interpolate=(p,q,f)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f];
const vs=`
uniform float weight;
attribute vec4 light;
varying vec4 luminous;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  luminous=vec4(light.rgb,light.a*weight);
  gl_Position=projectionMatrix*p;
}`;
const fs=`
varying vec4 luminous;
void main(){gl_FragColor=luminous;}`;
const dotVS=`
uniform float weight, pixels;
attribute vec4 light;
attribute vec2 shape;
varying vec4 luminous;
varying float flare;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  float size=shape.x*pixels/max(.17,-p.z);
  gl_PointSize=clamp(size,1.8,248.);
  flare=shape.y;
  luminous=vec4(light.rgb,light.a*weight*min(1.,size/1.82));
  gl_Position=projectionMatrix*p;
}`;
const dotFS=`
varying vec4 luminous;varying float flare;
void main(){
  vec2 v=abs(gl_PointCoord*2.-1.);
  float d=dot(v,v);
  if(d>1.)discard;
  float core=exp(-d*24.);
  float a=(.238*exp(-d*5.2)+core*1.41+.196*exp(-d*134.))*(1.-d);
  if(flare>0.){
    a+=flare*.71*(exp(-v.x*78.-v.y*3.8)+exp(-v.y*73.-v.x*4.));
    a+=flare*.211*exp(-abs(v.x-v.y)*47.-d*17.);
  }else if(flare<-.8){
    a=pow(max(0.,1.-d),3.)*.73;
  }
  gl_FragColor=vec4(luminous.rgb+.37*core*max(.0,flare),a*luminous.a);
}`;
class Pool {
  constructor(group,capacity,kind,uniforms){
    const dots=kind==='dots',fabric=kind==='cloth';
    const g=this.geo=new T.BufferGeometry();
    const attribute=(key,n)=>{
      const a=new T.BufferAttribute(new Float32Array(capacity*n),n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(key,a);return a.array;
    };
    this.xyz=attribute('position',3);this.rgb=attribute('light',4);
    if(dots)this.shape=attribute('shape',2);
    this.max=capacity;this.count=0;
    const mat=new T.ShaderMaterial({
      uniforms,vertexShader:dots?dotVS:vs,fragmentShader:dots?dotFS:fs,
      side:T.DoubleSide,forceSinglePass:true,transparent:true,
      blending:T.AdditiveBlending,depthTest:true,depthWrite:false
    });
    this.object=dots?new T.Points(g,mat):fabric?new T.Mesh(g,mat):new T.LineSegments(g,mat);
    this.object.frustumCulled=false;
    this.object.renderOrder=dots?2:0;
    group.add(this.object);
  }
  add(p,c,a,r,flare){
    const i=this.count++;
    this.xyz[i*3]=p[0];this.xyz[i*3+1]=p[1];this.xyz[i*3+2]=p[2];
    this.rgb[i*4]=c[0];this.rgb[i*4+1]=c[1];this.rgb[i*4+2]=c[2];this.rgb[i*4+3]=a;
    if(this.shape){this.shape[i*2]=r;this.shape[i*2+1]=flare}
  }
  send(){
    if(this.count>this.max)throw new RangeError('Stage light buffer capacity exceeded');
    this.geo.setDrawRange(0,this.count);
    this.object.visible=this.count>0;
    for(const attr of Object.values(this.geo.attributes)){
      attr.clearUpdateRanges();attr.addUpdateRange(0,this.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
}
export class Radiance {
  constructor(group){
    const u=this.uniforms={weight:{value:1},pixels:{value:1000}};
    this.dots=new Pool(group,16640,'dots',u);
    this.lines=new Pool(group,9400,'thread',u);
    this.cloth=new Pool(group,24800,'cloth',u);
    const random=randomStream(1374);
    this.seed=new Float32Array(8000);
    for(let j=0;j<this.seed.length;j++)this.seed[j]=random();
  }
  begin(alpha,pixels){
    this.dots.count=this.lines.count=this.cloth.count=0;
    this.uniforms.weight.value=alpha;
    this.uniforms.pixels.value=pixels;
  }
  send(){this.dots.send();this.lines.send();this.cloth.send()}
  dot(p,size=.11,color=snow,alpha=1,flare=0){
    if(alpha>.001)this.dots.add(p,color,alpha,size,flare);
  }
  jewel(p,size=.24,color=gold,alpha=1){
    this.dot(p,size*2.48,color,alpha*.265);
    this.dot(p,size,color,alpha,1);
    this.dot(p,size*.34,white,1.3*alpha);
  }
  line(p,q,color=gold,alpha=.6,tint=color,opacity=alpha){
    this.lines.add(p,color,alpha);this.lines.add(q,tint,opacity);
  }
  path(fn,count,color=gold,alpha=.52,pearl=0){
    let prev=fn(0);
    for(let k=1;k<=count;k++){
      const t=k/count,p=fn(t);
      this.line(prev,p,color,alpha);
      if(pearl)this.dot(p,pearl,color,alpha*.62);
      prev=p;
    }
  }
  // An illuminated moving point and tapering afterimage along a real curve.
  run(fn,t,len,col=white,size=.32,opacity=1,n=36){
    const p=fn(loop(t));this.jewel(p,size,col,opacity);
    let prev=p;
    for(let i=1;i<=n;i++){
      const a=1-i/n,b=fn(loop(t-len*i/n));
      this.line(prev,b,col,opacity*a*.94);
      this.dot(b,size*(.16+.58*a),col,opacity*a*.46);
      prev=b;
    }
  }
  band(a,b,c,d,tint,top,bottom,shade=tint){
    const g=this.cloth;
    g.add(a,tint,top);g.add(b,shade,bottom);g.add(c,tint,top);
    g.add(c,tint,top);g.add(b,shade,bottom);g.add(d,shade,bottom);
  }
  ring(r,y=0,z=0,col=gold,strength=.57){
    this.path(u=>[r*Math.sin(tau*u),r*Math.cos(tau*u)+y,z],144,col,strength);
  }
  // Light, point of emission, gravity and terminal drift are shared by
  // the timed firework and the brief local responses to touch.
  burst(origin,time,radius,col=gold,seed=0,total=105){
    if(time<=0||time>1.87)return;
    const rnd=this.seed;
    const reach=1-Math.exp(-time*3.31);
    this.dot(origin,radius*.88,white,2.18*Math.exp(-time*7.1),1);
    for(let i=0;i<total;i++){
      const j=(i*6+seed*37)%7700;
      const phi=tau*rnd[j],d=2*rnd[j+1]-1;
      const vigour=(.545+.455*rnd[j+2])*radius;
      const q=Math.sqrt(1-d*d)*vigour;
      const dx=q*Math.cos(phi),dy=q*Math.sin(phi),dz=vigour*d*.73;
      const life=clamp((1.11+.65*rnd[j+3]-time)*1.74);
      if(!life)continue;
      const p=[origin[0]+dx*reach,origin[1]+dy*reach-time*time*.31,origin[2]+dz*reach];
      const t=Math.max(0,time-.116),back=1-Math.exp(-t*3.31);
      const b=[origin[0]+dx*back,origin[1]+dy*back-t*t*.31,origin[2]+dz*back];
      const tint=rnd[j+5]>.85?snow:col;
      this.line(p,b,tint,life*.67,tint,0);
      this.dot(p,.061+.092*rnd[j+4],tint,life*(.62+.41*Math.cos(time*11+phi)),i%13?.05:1);
    }
  }
}

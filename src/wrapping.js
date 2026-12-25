import * as T from 'three'
import {v} from './ornaments.js'
import {object} from './glasshouse.js'
import {smooth} from './math.js'

const {sin,cos,PI}=Math;
const vertexShader=`
varying vec3 N,V,P;
varying vec2 st;
void main() {
  vec4 view=modelViewMatrix*vec4(position,1.);
  V=-view.xyz;
  N=normalMatrix*normal;
  P=position;
  st=uv;
  gl_Position=projectionMatrix*view;
}`;
const common=`
varying vec3 N,V,P;
varying vec2 st;
float sq(float a){return a*a;}
float lightbox(float a,float spread){return exp(-spread*sq(a));}
float ink(float d,float width){
  float aa=max(.0001,fwidth(d)*.57);
  return 1.-smoothstep(width-aa,width+aa,abs(d));
}
// Softbox, warm bounce card and a narrow rim several stops above the fill.
vec3 silk(vec3 n,vec3 e,float wave) {
  vec3 r=reflect(-e,n);
  float l=dot(r,vec3(.44,.84,.32))+wave;
  float f=dot(r,vec3(-.89,.31,.32))-.47*wave;
  float facing=abs(dot(n,e));
  float a=.28+.15*r.y+.09*r.x+.125*abs(n.y)
    +.55*lightbox(l-.52,22.)+.34*lightbox(f+.18,35.)
    +.34*lightbox(f-.78,53.)+.37*lightbox(l+.41,41.);
  float spec=.58*lightbox(l-.63,225.)+.42*lightbox(f+.25,268.)
    +.4*lightbox(l+.37,550.)+.62*pow(1.-facing,3.);
  vec3 c=mix(vec3(.32,.105,.029),vec3(1.,.71,.288),clamp(a,0.,1.));
  return mix(c,vec3(1.,.964,.767),clamp(max(0.,a-.78)*1.7+spec,0.,1.));
}`;
const caseShader=common+`
uniform vec3 halfSize;
uniform float cap,unseal;
float stamp(vec2 q) {
  // Offset rows of tiny foil stars stamped into the wrap.
  vec2 a=q*vec2(2.27,3.24);
  a.x+=.5*mod(floor(a.y),2.);
  vec2 b=abs(fract(a)-.5)*vec2(1.,.7);
  float d=min(b.x,b.y)*2.8+max(b.x,b.y);
  float r=.038+.061*step(.5,fract(dot(floor(a),vec2(.23,.43))+.22));
  vec2 footprint=fwidth(q);
  float aa=max(.0002,1.73*length(footprint));
  return (1.-smoothstep(r-aa,r+aa,d))*min(1.,r/aa);
}
void main(){
  vec3 n=normalize(N),e=normalize(V),r=reflect(-e,n);
  vec2 a=abs(P.xz);
  float outer=st.x;
  float level=P.y*(1.-2.*cap);
  float front=step(halfSize.x-a.x,halfSize.z-a.y);
  float s=mix(P.x,P.z,front);
  float band=abs(s);
  float f=abs(dot(n,e));
  float key=clamp(dot(n,vec3(-.46,.67,.58))*.53+.54,0.,1.);
  float glow=lightbox(r.x+.35-.28*r.y,7.)*max(0.,.6+r.y*.37);
  vec3 red=mix(vec3(.165,.003,.023),vec3(.85,.036,.109),
    clamp(key*.86+.18*glow+.14*level+.077*sin(P.x*1.84+.48*P.z)-.07*P.z*P.z-.027*P.x*P.x+.015,0.,1.));
  red+=vec3(.936,.553,.46)*(.134*glow+.047*lightbox(r.x+.31,110.)+.24*pow(1.-f,4.));
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  red*=.982+.036*grain;
  vec3 gilt=silk(n,e,.063*s+.049*level)+vec3(.16,.137,.10);
  float edge=halfSize.y-level;
  float trim=ink(edge-.079,.008)+ink(halfSize.y+level-.071,.006);
  float stars=stamp(vec2(s,level)+vec2(2.281,.26))*smoothstep(.088,.18,halfSize.y-abs(level));
  float contact=exp(-max(0.,band-.231)*36.);
  vec3 color=mix(red,gilt,clamp(.87*trim+.88*stars,0.,1.));
  color*=1.-.32*contact;
  if(cap<.5)color*=1.-.56*(1.-unseal)*lightbox(edge-.118,41.);
  // The base and the broad upper face use the horizontal paper grain.
  if(outer<-.1){
    float knot=exp(-sq(P.x*.98)-sq(P.z*2.41));
    float tail=lightbox(abs(P.x)-P.z*.93,14.)*smoothstep(0.,.29,P.z);
    float shade=clamp(max(.97*knot,.86*tail)+.13*tail,0.,1.);
    float foil=stamp(P.xz+vec2(2.281,1.73));
    float border=min(halfSize.x-a.x,halfSize.z-a.y);
    color=mix(red,gilt,clamp(.73*foil+.9*ink(border-.086,.008),0.,1.));
    color*=1.-.35*exp(-max(0.,min(a.x,a.y)-.23)*41.)-.58*shade*cap;
  }
  // A continuous gilded lip turns down onto the flocked inner walls.
  if(outer>.1) {
    vec2 wall=halfSize.xz-a;
    float clearance=min(wall.x,wall.y);
    float lit=unseal*(1.-cap)*exp(-.53*dot(P.xz,P.xz));
    float shade=.43+.32*smoothstep(-halfSize.y,halfSize.y,level);
    vec3 lining=vec3(.53,.025,.064)*shade+vec3(1.,.58,.18)*lit*(1.15-.44*level);
    lining*=.65+.35*smoothstep(.064,.30,clearance+.24*smoothstep(.0,.19,halfSize.y+level));
    color=mix(gilt+vec3(.49,.25,.08)*lit,lining,smoothstep(1.,1.73,outer));
  }
  gl_FragColor=vec4(color,1.);
}`;
const fabricShader=common+`
void main(){
  vec3 n=normalize(N),e=normalize(V);
  float u=st.x,w=st.y*2.-1.;
  float ripple=.059*w+.023*sin(w*5.+u*4.36)+.062*sin(5.*u+.32*w);
  vec3 c=silk(n,e,ripple);
  float hem=ink(abs(w)-.865,.023);
  float edge=smoothstep(.928,.988,abs(w));
  float thread=sin(w*157.)*max(0.,1.-fwidth(w)*51.);
  c*=1.-.15*pow(abs(w),7.)+.032*thread;
  c=mix(c,vec3(1.,.91,.62),clamp(.69*hem+.97*edge,0.,1.));
  float hide=exp(-dot(P.xz,P.xz)*6.)*smoothstep(.21,.28,P.y)*(1.-smoothstep(.37,.53,P.y));
  float gather=lightbox(P.z,6.)*lightbox(abs(P.x)-.192,117.)*smoothstep(.245,.36,P.y)*(1.-smoothstep(.43,.792,P.y));
  float shade=.32*lightbox(P.y-.324,85.)*exp(-P.x*P.x*.85-P.z*P.z*2.1);
  gl_FragColor=vec4(c*(1.-.61*hide)*(1.-.46*gather)*(1.-shade),1.);
}`;

function geometry(points,uv,indices,normals){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  if(normals)g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  else g.computeVertexNormals();
  return g;
}

// The whole cross-section is swept around one rounded rectangle. The lining
// and floor are actual surfaces, including the underside of the inverted lid.
function tray(parent,x,h,z,cap,unseal){
  const pts=[],normals=[],uv=[],index=[];
  const steps=8,count=4*(steps+1),thick=cap?.059:.076,bevel=.021;
  const ySign=cap?-1:1;
  let rings=0;
  function ring(inset,y,side,up,region,join=true){
    const r=Math.max(.015,.069-inset*.65);
    const start=rings++*count;
    for(let i=0;i<count;i++){
      const j=Math.floor(i/(steps+1)),phi=(j+i%(steps+1)/steps)*PI*.5;
      const a=cos(phi),b=sin(phi);
      pts.push((j===0||j===3?1:-1)*(x-inset-r)+r*a,y*ySign,(j<2?1:-1)*(z-inset-r)+r*b);
      normals.push(side*a,up*ySign,side*b);uv.push(region,0);
      if(start&&join){
        const k=start+i,next=start+(i+1)%count;
        index.push(k-count,k,next,k-count,next,next-count);
      }
    }
  }
  ring(bevel,-h,0,-1,-1);
  for(let i=1;i<count-1;i++)index.push(0,i,i+1);
  for(let j=0;j<=5;j++){
    const a=PI*.1*j;
    ring(bevel*(1-sin(a)),-h+bevel*(1-cos(a)),sin(a),-cos(a),0,j>0);
  }
  for(let j=0;j<=5;j++){
    const a=PI*.1*j;
    ring(bevel*(1-cos(a)),h-bevel*(1-sin(a)),cos(a),sin(a),j/5);
  }
  for(let j=0;j<=5;j++){
    const a=PI*.1*j;
    ring(thick-bevel*(1-sin(a)),h-bevel*(1-cos(a)),-sin(a),cos(a),1+j/5);
  }
  ring(thick,-h+thick,-1,0,2);
  ring(thick,-h+thick,0,1,2,false);
  const floor=(rings-1)*count;
  for(let i=1;i<count-1;i++)index.push(floor,floor+i+1,floor+i);
  if(cap)index.reverse();
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader:caseShader,
    uniforms:{halfSize:{value:v(x,h,z)},cap:{value:+cap},unseal}});
  object(parent,geometry(pts,uv,index,normals),mat);
}

// All seams use a shared ribbon coordinate, from one woven edge to the other.
// A single indexed surface per moving part covers the ties, loops and knot.
class Satin {
  pts=[];uv=[];idx=[];
  strip(sample,steps=72,across=14){
    const start=this.pts.length/3;
    for(let i=0;i<=steps;i++)for(let j=0;j<=across;j++){
      const u=i/steps,w=j/across;
      const p=sample(u,2*w-1);
      this.pts.push(p.x,p.y,p.z);this.uv.push(u,w);
      if(i&&j){
        const n=start+i*(across+1)+j;
        this.idx.push(n-across-2,n-across-1,n,n-across-2,n,n-1);
      }
    }
  }
  wrap(x,h,z,top){
    for(const axis of [0,1]){
      const radius=axis?x:z;
      const rise=.009+(axis===0?.027:0);
      const turn=(s,y,t)=>axis?v(s,y,t):v(t,y,s);
      const camber=w=>.016*(1-w*w)+.003*cos(w*7.4);
      const outer=top?1:-1;
      this.strip((u,w)=>turn((u*2-1)*(radius-.025),
        outer*(h+rise+camber(w)),w*.229),18);
      for(const side of [-1,1]){
        this.strip((u,w)=>{
          const r=.025+camber(w)+rise;
          const a=PI*.5*smooth(0,.36,u);
          const vertical=Math.max(0,(u-.36)/.64);
          const tuck=smooth(.917,1,vertical)*(r-.022);
          const offset=(radius-.025+r*sin(a)-tuck)*(1-.003*sin(PI*vertical));
          return turn(side*offset,outer*(h-.025+r*cos(a)-(2*h-.032)*vertical),w*.229);
        },32);
      }
    }
  }
  weave(){
    for(const d of [-1,1]){
      // A cinched loop turns back on itself. The end nearest the viewer
      // folds onto the lower side of the knot, above the two loose tails.
      const loop=new T.CatmullRomCurve3([
        [.032,.526,-.036],[.29,.632,-.087],[.63,.799,-.151],
        [1.011,.839,-.142],[1.20,.707,-.045],[1.16,.493,.044],
        [.938,.398,.086],[.59,.414,.099],[.27,.463,.064],[.042,.486,.018]
      ].map(([x,y,z])=>v(x*d,y+.041*d*sin(x*2.04),z+d*.048*x)));
      const frames=[];
      this.strip((u,w)=>{
        const k=Math.round(88*u);
        if(!frames[k]){
          const pos=loop.getPointAt(u),tangent=loop.getTangentAt(u);
          const width=v(0,0,1).addScaledVector(tangent,-tangent.z).normalize();
          width.applyAxisAngle(tangent,d*(-.26+.63*sin(PI*u*1.91+.09*d)));
          frames[k]=[pos,width,v().crossVectors(tangent,width).normalize()];
        }
        const [pos,width,normal]=frames[k];
        const pinch=1-Math.pow(sin(PI*u),.52);
        const pleat=.029*sin(6.37*w+u*2.21)*pinch+.041*(1-w*w);
        return pos.clone().addScaledVector(width,w*(.262-.149*pinch)).addScaledVector(normal,d*pleat);
      },88,20);
      // Bias-cut streamers lie on the cover, then flex over the near rim.
      const tip=d>0?1.53:1.48;
      const path=new T.CatmullRomCurve3([
        [.03,.396,.025],[.26,.414,.328],[.547,.353,.566],
        [.802,.384,.838],[.951,.343,1.061],[1.047,.235,1.219],
        [1.156,.071,1.277],[1.216,-.111,1.326]
      ].map(([x,y,z])=>v(x*d,y+(d>0?.035:0),z)));
      this.strip((u,w)=>{
        const a=u*(.891+.097*Math.abs(w)+.011*w*d);
        const pos=path.getPointAt(a);
        const edge=smooth(.47,.78,a);
        const rot=(1-edge)*(.68+.143*sin(4.46*a));
        const width=.161+.055*sin(2.52*a);
        pos.x+=w*width*cos(rot);
        pos.z-=d*w*width*sin(rot);
        pos.y+=.017*cos(4.91*w+4.*a)+d*w*(.029*sin(6.6*a)+.034*edge)+(1.51-tip)*a;
        return pos;
      },60,16);
    }
    // The knot gathers the loop ends into an elliptical cross-section.
    this.strip((u,w)=>{
      const a=u*PI*2,q=.97+.148*w*w+.025*sin(5.13*w+.3);
      return v(w*.176+.036*sin(a),.544+.147*q*cos(a),.009+.241*q*sin(a)+.013*w);
    },54,20);
  }
  finish(parent,material){
    object(parent,geometry(this.pts,this.uv,this.idx),material);
  }
}

export function wrapGift(body,lid,unseal){
  const satin=new T.ShaderMaterial({vertexShader,fragmentShader:fabricShader,side:T.DoubleSide});
  for(const [target,x,h,z,isLid] of [[body,1.51,.757,1.01,false],[lid,1.625,.233,1.125,true]]){
    tray(target,x,h,z,isLid,unseal);
    const cloth=new Satin();
    cloth.wrap(x,h,z,isLid);
    if(isLid)cloth.weave();
    cloth.finish(target,satin);
  }
}

import * as T from 'three'
import {v,tau,randomStream} from './ornaments.js'
import {mix,clamp,smooth,wrap} from './math.js'

// A section through the bole changes shape with height. The grooves are
// modelled into its silhouette. Smaller fissures are shaded in local space.
export function trunkSections(y,a){
  const z=(y+3.855)/7.205,foot=Math.exp(-z*12.4);
  const radius=.021+.151*(1-z)+foot*(.056+.037*Math.cos(5*a+.49*Math.sin(6*a)));
  const phi=a+.11*Math.sin(2.1*y+a*3)+.036*Math.cos(6.6*y+6*a);
  const broad=.034*Math.cos(7*phi+1.5*y)+.041*Math.sin(3*phi+1.3*y)+.027*Math.sin(13*phi+.5*y);
  const groove=Math.pow(.5+.5*Math.sin(26*a+4*phi+2*Math.sin(12*a+3*y)+2.8*y),3);
  const r=radius*(1+broad-.043*groove);
  return v(Math.sin(a)*r+.015*Math.sin(y*2.4),y,Math.cos(a)*r+.018*Math.sin(y*1.44));
}
function wood(group,matParams){
  const pos=[],idx=[],u=110,n=145;
  for(let j=0;j<=n;j++)for(let i=0;i<u;i++){
    const p=trunkSections(-3.855+7.205*j/n,i/u*tau);
    pos.push(p.x,p.y,p.z);
    if(j===n)continue;
    const a=j*u+i,b=j*u+(i+1)%u;
    idx.push(a,b,a+u,a+u,b,b+u);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const mat=new T.ShaderMaterial({uniforms:matParams,
    vertexShader:`varying vec3 localP,normalV;
    void main(){
      normalV=normalMatrix*normal;localP=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,fragmentShader:`
    varying vec3 localP,normalV;
    uniform float level,lit;
    float hash(vec3 a){
      a=fract(a*.1031);
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float grain(vec3 p){
      vec3 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
      vec4 u=vec4(0.,1.,0.,1.);
      return mix(mix(mix(hash(i),hash(i+u.yxx),f.x),mix(hash(i+u.xyx),hash(i+u.yyx),f.x),f.y),
        mix(mix(hash(i+u.xxy),hash(i+u.yxy),f.x),mix(hash(i+u.xyy),hash(i+u.yyy),f.x),f.y),f.z);
    }
    void main(){
      vec3 p=localP;
      vec3 n=normalize(normalV);
      vec3 big=p*vec3(19.,3.4,19.);
      vec3 mid=big*2.62;
      mid.xz+=vec2(.43,-.31)*grain(mid*1.83);
      float plates=grain(big),ripples=grain(mid);
      float splits=smoothstep(.025,.146,abs(ripples-.46));
      float fine=grain(p*vec3(197.,31.,197.)+plates);
      float rough=grain(p*388.);
      float base=.24+.53*plates+.42*fine+.34*rough;
      vec3 color=mix(vec3(.133,.063,.038),vec3(.58,.385,.21),base*.73);
      color*=mix(.46,1.,splits);
      vec3 key=normalize(vec3(-.76,.29,.7));
      float light=.55+.64*max(0.,dot(n,key))+.19*max(0.,dot(n,vec3(.9,.41,.14)));
      float up=smoothstep(-3.67,-2.98,p.y);
      color*=light*(1.-.44*up);
      color+=lit*vec3(.17,.083,.026)*pow(max(0.,dot(n,normalize(vec3(.72,.25,.34)))),6.);
      color*=.47+.53*smoothstep(-3.86,-3.68,p.y);
      gl_FragColor=vec4(color*level,1.);
    }`});
  group.add(new T.Mesh(geo,mat));
}

// Define a sequence of individual hangs between branch tips. The catenary
// has its own tension and depth at each span, with a shorter sag at the top.
export function drape(radius,turns,phase,seed,height,drop,lift){
  const rng=randomStream(seed);
  const pins=[];
  let t=0;
  do{
    pins.push({t,y:height-drop*t+(.033+.091*t)*(2*rng()-1),
      a:t*tau*turns+phase,offset:lift+(.114*rng()-.057),
      sag:(.086+.31*t)*(.76+.54*rng()),slack:.64+rng()*.69});
    t=Math.min(1,t+(1.06+.37*rng()-.28*t)/(turns*tau));
  }while(t<1);
  pins.push({t:1,y:height-drop,a:tau*turns+phase,offset:lift});
  const f=t=>{
    let i=1;
    while(i<pins.length-1&&pins[i].t<t)i++;
    const p=pins[i-1],q=pins[i];
    const d=q.t-p.t,k=clamp((t-p.t)/d);
    const shape=(Math.cosh(p.slack)-Math.cosh((2*k-1)*p.slack))/(Math.cosh(p.slack)-1);
    const sag=p.sag*shape*Math.min(1,d*turns*6.97);
    const a=mix(p.a,q.a,k),h=mix(p.y,q.y,k)-sag;
    const r=radius((3.26-h)/6.59)+mix(p.offset,q.offset,k)+
      .053*Math.sin(2.67*a+.8)+.047*Math.cos(5.73*a)+shape*.021;
    return v(r*Math.sin(a),h,r*Math.cos(a));
  };
  return f;
}

// Each foil strip twists over a fine spine. Short independent facets reflect
// the room as the tree turns. There is no camera-facing ribbon.
function lametta(group,radius,matParams,graphics){
  const thread=drape(radius,3.84,1.21,14353,2.99,5.73,.184);
  const rnd=randomStream(19219);
  const track=[],pos=[],norm=[],c=[],index=[];
  const settings=matchMedia('(max-width:540px) and (pointer:coarse)').matches;
  const samples=880;
  let prev=thread(0);
  track.push(prev);
  const Y=v(0,1,0);
  for(let j=1;j<=samples;j++){
    const next=thread(j/samples);
    track.push(next);
    const tangent=next.clone().sub(prev),length=tangent.length();
    tangent.normalize();
    const side=v().crossVectors(tangent,Y).normalize(),up=v().crossVectors(side,tangent);
    const count=graphics?Math.ceil(length*(settings?264:460)):0;
    for(let k=0;k<count;k++){
      const at=prev.clone().lerp(next,(k+rnd())/count);
      const p=at.clone();
      const a=tau*rnd(),b=tau*rnd(),s=Math.sin(a),co=Math.cos(a);
      const axis=up.clone().multiplyScalar(co).addScaledVector(side,s);
      const bend=side.clone().multiplyScalar(co).addScaledVector(up,-s);
      const size=(.047+.081*rnd())*(.59+.48*Math.sqrt(j/samples));
      const width=(.0032+.0051*Math.pow(rnd(),2))*(settings?1.43:1);
      const lean=(rnd()-.5)*.94;
      const twist=(rnd()-.5)*2.85;
      const dir=axis.clone().addScaledVector(tangent,lean).normalize();
      const across=v().crossVectors(bend,dir).normalize();
      const color=rnd(),tint=rnd();
      for(let m=0;m<3;m++){
        const dist=m*.5,phase=b+twist*dist;
        const spread=bend.clone().multiplyScalar(Math.cos(phase)).addScaledVector(across,Math.sin(phase));
        const n=v().crossVectors(dir,spread).normalize();
        p.copy(at).addScaledVector(dir,size*dist);
        p.y-=size*(.098+.14*tint)*dist*dist;
        const start=pos.length/3;
        for(const sign of [-1,1]){
          pos.push(p.x+spread.x*width*sign,p.y+spread.y*width*sign,p.z+spread.z*width*sign);
          norm.push(n.x,n.y,n.z);
          c.push(color,tint,dist);
        }
        if(m>0)index.push(start-2,start-1,start,start-1,start+1,start);
      }
    }
    prev=next;
  }
  if(!graphics)return track;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('reflector',new T.Float32BufferAttribute(c,3));
  geo.setIndex(index);
  const mat=new T.ShaderMaterial({uniforms:matParams,side:T.DoubleSide,
    vertexShader:`
    attribute vec3 reflector;
    uniform float level,lit,clock;
    varying vec3 foil;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      vec3 n=normalize(normalMatrix*normal);
      vec3 v=normalize(-p.xyz),r=reflect(-v,n);
      float depth=reflector.z;
      float tone=reflector.x;
      vec3 metal=mix(vec3(.99,.707,.344),vec3(.996,.875,.674),smoothstep(.07,.78,tone));
      metal=mix(metal,vec3(.88,.937,1.),smoothstep(.61,.95,tone));
      float skylight=.217+.43*max(0.,r.y)+.22*abs(r.x);
      float softbox=pow(max(0.,1.-abs(r.x+.34*r.y-.26)),7.)*.93;
      float pop=pow(max(0.,dot(r,normalize(vec3(-.26,.74,.57)))),28.);
      float blink=pow(max(0.,cos(clock*2.+reflector.y*142.)),16.);
      float reflected=pow(1.-abs(r.y),5.)*lit;
      float highlight=softbox+.73*pop+(.23+blink*1.3)*reflected;
      float light=(skylight+1.33*highlight)*(.59+reflector.y*.55)*(.49+depth*1.13);
      foil=(metal*light+vec3(.31,.24,.18)*highlight*highlight)*level*(.63+.37*lit);
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying vec3 foil; void main(){gl_FragColor=vec4(foil,1.);}`});
  group.add(new T.Mesh(geo,mat));
  return track;
}

// Hand-placed at the front, distributed on the other sides. Give each
// print, its suspension and its two-line caption some space.
function ornaments(radius,slots){
  const rnd=randomStream(73883),result=[];
  const add=(a,y,r,kind,drop)=>{
    const radial=radius((3.26-y)/6.59)+.189+r*.47;
    const at=v(radial*Math.sin(a),y,radial*Math.cos(a));
    if(result.some(q=>q.at.distanceTo(at)<.26+q.r+r))return;
    if(slots.some(([az,h,size])=>Math.abs(wrap(a-az))*radial<.39*size+r+.051&&
      y+r>h-.746*size&&y-r<h+.96*size))return;
    const height=r*(drop?1.44:1);
    const reach=radial-.018-.038*rnd();
    const end=v(reach*Math.sin(a),y+height+.126+.132*rnd(),reach*Math.cos(a));
    result.push({at,end,r,height,kind,a,drop});
  };
  for(const args of [[.76,2.42,.093,0,false],[-1.26,1.175,.115,2,true],[.035,.411,.133,0,false],
    [-.36,-.648,.097,1,true],[.996,-.444,.126,0,false],[-.585,-1.58,.137,0,false],
    [.541,-1.12,.096,1,true],[.27,-2.57,.14,0,false],[-.691,-2.375,.109,1,false],
    [.909,-2.685,.117,2,true],[-1.41,-1.015,.094,1,true]])add(...args);
  for(let i=0;i<72&&result.length<48;i++){
    const t=(.31+i)/72;
    add(2.399963*i+1.22,2.73-5.56*Math.pow(t,.68),(.072+.067*rnd())*(.71+.34*Math.sqrt(t)),i%7<3?0:i%7<6?1:2,rnd()>.69);
  }
  return result;
}
const glassVertex=`
varying vec3 surfaceNormal,toEye,objectColor,localPoint;
void main(){
  mat3 model=mat3(instanceMatrix);
  vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
  surfaceNormal=normalMatrix*(model*(normal/vec3(dot(model[0],model[0]),dot(model[1],model[1]),dot(model[2],model[2]))));
  toEye=-p.xyz;
  localPoint=position;
  objectColor=instanceColor;
  gl_Position=projectionMatrix*p;
}`;
const glassFragment=`
uniform float lit,clock,level;
varying vec3 surfaceNormal,toEye,objectColor,localPoint;
float stripe(float x,float w){return exp(-x*x/w);}
void main(){
  vec3 n=normalize(surfaceNormal),v=normalize(toEye);
  vec3 r=reflect(-v,n);
  float edge=pow(1.-abs(dot(n,v)),2.57);
  vec3 key=normalize(vec3(-.34,.57,.81));
  vec3 fill=normalize(vec3(.55,-.08,.8));
  float light=max(0.,dot(key,n));
  float belly=pow(abs(n.y),2.);
  float top=pow(max(0.,dot(n,key)),7.);
  float gloss=pow(max(0.,dot(r,key)),86.)+.8*pow(max(0.,dot(r,fill)),175.);
  float strip=(.25+smoothstep(-.11,.33,r.y))*(.66*stripe(r.x+.69+.11*r.y,.0022)+
    .16*stripe(r.x+.48+.11*r.y,.022)+.26*stripe(r.x-.64+.27*r.y,.0017));
  float horizon=stripe(r.y-.21-.159*sin(r.x*4.25),.063);
  float bottom=stripe(r.y+.46-.087*r.x-.042*sin(6.94*r.z),.084);
  float row=sin(16.*r.x+4.52*r.z+.74*sin(4.22*r.x));
  float beads=horizon*pow(row*row,11.)*(.54+.33*cos(1.7*clock+6.1*r.x));
  float glint=gloss*1.1+strip+lit*beads;
  float strength=.105+.31*light+.14*belly+.335*top+.17*bottom+.46*edge;
  vec3 color=objectColor*strength*vec3(1.,.92,.8);
  color+=objectColor*lit*(.21*bottom+.195*horizon);
  color+=vec3(1.,.86,.65)*edge*.52;
  color+=vec3(1.,.96,.85)*glint+vec3(.13,.079,.037)*horizon*lit;
  color+=vec3(.074,.098,.082)*max(0.,-r.z)*(.5+.5*belly);
  gl_FragColor=vec4(color*level,1.);
}`;
function glass(group,pieces,matParams){
  const material=new T.ShaderMaterial({uniforms:matParams,vertexShader:glassVertex,fragmentShader:glassFragment});
  const temp=new T.Object3D(),up=v(0,1,0);
  const globes=new T.InstancedMesh(new T.SphereGeometry(1,32,24),material,pieces.length);
  const top=new T.InstancedMesh(new T.CylinderGeometry(.85,1,1,14),material,pieces.length);
  const rings=new T.InstancedMesh(new T.TorusGeometry(1,.193,5,15),material,pieces.length);
  const hooks=new T.InstancedMesh(new T.CylinderGeometry(.003,.003,1,4),material,pieces.length);
  const gold=new T.Color().setRGB(1.07,.777,.367);
  const colors=[new T.Color().setRGB(.947,.046,.086),gold,new T.Color().setRGB(.94,1.01,1.12)];
  for(let i=0;i<pieces.length;i++){
    const {at,r,a,kind,height,end}=pieces[i];
    const place=(mesh,color=gold)=>{
      temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);mesh.setColorAt(i,color);
    };
    temp.position.copy(at);temp.scale.set(r,height,r);temp.rotation.set(0,a,0);
    place(globes,colors[kind]);
    temp.position.y+=height;temp.scale.set(.251*r,.29*r,.251*r);
    place(top);temp.position.y+=.254*r;temp.scale.setScalar(r*.124);
    place(rings);
    const hook=temp.position.clone();hook.y+=.1*r;
    temp.position.lerpVectors(hook,end,.5);
    const vec=v().subVectors(end,hook);
    temp.scale.set(1,vec.length(),1);temp.quaternion.setFromUnitVectors(up,vec.normalize());
    place(hooks);
  }
  group.add(globes,top,rings,hooks);
}
export function trimTree(group,base,radius,slots,graphics){
  const matParams={level:{value:1},lit:{value:1},clock:base.time};
  const pieces=ornaments(radius,slots);
  if(graphics){
    wood(group,matParams);
    glass(group,pieces,matParams);
  }
  const track=lametta(group,radius,matParams,graphics);
  return {pieces,track,matParams};
}

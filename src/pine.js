import {hangingPoint,installHooks} from './suspension.js'
import * as T from 'three'
import {star,starLight,chain,garland,tau,randomStream,v} from './ornaments.js'
import {trimTree,drape} from './decoration.js'
import {clamp,mix,smooth} from './math.js'

// Every needle has a 3-D origin and growth vector. Expand the blade around
// that axis in view space. Tips taper, while an almost edge-on needle still
// has a little thickness. Negative length metadata marks a woody shoot.
const needleVertex=`
attribute vec4 root;
attribute vec4 axis;
attribute vec4 surface;
uniform float level,light;
varying vec3 shade;
void main(){
  vec3 start=root.xyz;
  vec3 dir=axis.xyz;
  float strand=position.y;
  float sprig=step(0.,axis.w);
  float width=root.w;
  vec3 p=start+dir*strand;
  vec3 eye=(modelViewMatrix*vec4(p,1.)).xyz;
  vec3 tangent=normalize(mat3(modelViewMatrix)*dir);
  vec3 toCam=normalize(-eye);
  vec3 wing=normalize(cross(tangent,toCam)+vec3(.00001));
  float taper=mix(.87,.08,sprig);
  float tip=mix(1.,taper,strand);
  eye+=wing*position.x*width*tip;
  vec3 radial=normalize(vec3(start.x,.29,start.z)+.0001);
  vec3 n=normalize(mat3(modelViewMatrix)*(normalize(dir)*.58+radial*.42));
  vec3 key=normalize(vec3(-.74,.87,.48));
  float d=max(0.,dot(n,key));
  float fill=max(0.,dot(n,vec3(.66,.36,.58)));
  float edge=max(0.,dot(n,vec3(.46,.65,-.58)));
  float sheen=pow(abs(dot(wing,key)),14.)*.16;
  float occlusion=surface.x;
  float warm=surface.y*light;
  float hue=surface.z;
  float brightness=(.29+d*.47+fill*.265+edge*.42+sheen)*(.5+.59*surface.w);
  float life=occlusion*brightness;
  vec3 base=mix(vec3(.064,.214,.136),vec3(.344,.52,.18),hue);
  vec3 pine=base*life*(.91+strand*.61);
  pine+=vec3(.036,.094,.113)*(1.-hue)*edge*occlusion;
  pine+=vec3(.1,.21,.231)*sheen*occlusion;
  pine+=vec3(.013,.029,.023)*occlusion;
  pine+=vec3(.78,.53,.132)*warm*occlusion*(.39+brightness*1.26);
  vec3 bark=vec3(.24,.164,.088)*(.41+life*.94)+vec3(.63,.36,.09)*warm*.6;
  shade=mix(bark,pine,sprig)*level;
  gl_Position=projectionMatrix*vec4(eye,1.);
}`;
const needleFragment=`varying vec3 shade;
void main(){gl_FragColor=vec4(shade,1.);}`;

// The garland is also a 3D light field used for warm spill on nearby shoots.
function festoon(group,base,radius){
  const random=randomStream(13431);
  const points=[],all=[];
  const bins=Array.from({length:27},()=>[]);
  const at=y=>clamp(Math.floor((y+4.1)*3.16),0,bins.length-1);
  const path=drape(radius,6.69,.51,50307,3.19,5.973,.164);
  const other=[];
  let previous=path(0),travel=.22,pitch=.126;
  for(let j=0;j<=2100;j++){
    const t=j/2100;
    const p=path(t);
    travel+=p.distanceTo(previous);
    previous=p;
    if(travel>pitch){
      const turn=Math.atan2(p.x,p.z)+.89*(random()-.5);
      const big=!(points.length%6);
      const length=(big?.049:.023)*(.78+.43*random());
      const tilt=(big?.44:.89)+.61*random();
      const axis=v(Math.sin(turn)*Math.sin(tilt),-Math.cos(tilt),Math.cos(turn)*Math.sin(tilt));
      const center=p.clone().addScaledVector(axis,length*1.46);
      center.bulb={axis,length,large:big,hue:random(),amber:random()<.21};
      points.push(center);
      for(let b=at(center.y-.52);b<=at(center.y+.52);b++)bins[b].push(center);
      travel=0;pitch=(.117+.077*t)*(.65+.64*random());
    }
    if(j%2===0){
      all.push(p);
      const a=Math.atan2(p.x,p.z),b=t*398*Math.PI;
      other.push(p.clone().add(v(.011*Math.sin(a)*Math.cos(b),.011*Math.sin(b),.011*Math.cos(a)*Math.cos(b))));
    }
  }
  const cord=chain(group,all,.0068),thread=chain(group,other,.0042);
  cord.material=new T.MeshBasicMaterial({color:0x363420});
  thread.material=new T.MeshBasicMaterial({color:0x726039});
  const lights=garland(group,points,starLight(3.69),base);
  const warmth=p=>{
    let closest=.269;
    for(const b of bins[at(p.y)]){
      const dx=p.x-b.x,dy=p.y-b.y,dz=p.z-b.z;
      closest=Math.min(closest,dx*dx+dy*dy+dz*dz);
    }
    return Math.max(0,(.024/(.023+closest)-.079)*1.074);
  };
  return {lights,warmth};
}

function foliage(group,radius,heat,graphics,pins,pieces){
  const rnd=randomStream(447123);
  const geometry=new T.InstancedBufferGeometry();
  // A single narrow triangular blade. Stronger boughs use the same
  // geometry with paired tapered pieces in opposite directions.
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,0,1,0],3));
  const compact=matchMedia('(max-width:540px) and (pointer:coarse)').matches;
  let budget=!graphics?230000:compact?740000:1200000;
  let roots=new Float32Array(budget*4),axes=new Float32Array(budget*4),tints=new Uint8Array(budget*4);
  let count=0,twigs=0;
  const density=!graphics?.11:compact?.57:.963;
  function insert(x,y,z,dx,dy,dz,width,wood,shade,warm,green,tint){
    const i=count*4;
    if(count>=budget){
      budget+=Math.ceil(budget*.3);
      const extend=old=>{const result=new old.constructor(budget*4);result.set(old);return result};
      roots=extend(roots);axes=extend(axes);tints=extend(tints);
    }
    roots[i]=x;roots[i+1]=y;roots[i+2]=z;roots[i+3]=width;
    axes[i]=dx;axes[i+1]=dy;axes[i+2]=dz;axes[i+3]=wood?-1:1;
    tints[i]=clamp(shade)*255;tints[i+1]=clamp(warm)*255;tints[i+2]=clamp(green)*255;tints[i+3]=clamp(tint)*255;
    count++;
  }
  const rod=(a,b,w,shade=.55,warm=0)=>{
    const d=b.clone().sub(a);
    insert(a.x,a.y,a.z,d.x*1.3,d.y*1.3,d.z*1.3,w,true,shade,warm,0,.52);
    insert(b.x,b.y,b.z,-d.x*1.16,-d.y*1.16,-d.z*1.16,w*.81,true,shade,warm,0,.53);
  };
  const up=v(0,1,0);
  function spray(start,end,w,rate,leaf,ao,green){
    const mid=start.clone().lerp(end,.58);
    const warm=heat(mid),dir=end.clone().sub(start),length=dir.length();
    if(length<.016)return;
    const n=Math.max(1,Math.floor(length*rate*density));
    const axis=dir.clone().multiplyScalar(1/length);
    const side=v().crossVectors(axis,Math.abs(axis.y)>.97?v(0,0,1):up).normalize();
    const top=v().crossVectors(side,axis).normalize();
    if(w>.0045||!graphics)rod(start,end,w,ao*.8,warm);
    const az0=rnd()*tau;
    const hue=clamp(green+(rnd()-.5)*.22);
    const lift=.03+rnd()*.18;
    for(let j=0;j<n;j++){
      const t=(j+rnd())/n,a=az0+j*2.39996+rnd()*.45;
      const s=Math.cos(a),u=Math.sin(a);
      const spread=leaf*(.54+.58*rnd())*(1-.39*t*t*t);
      const forward=spread*(.34+.58*rnd()+.8*t*t);
      const x=s*spread,y=u*spread*(.38+.4*rnd());
      const dx=axis.x*forward+side.x*x+top.x*y;
      const dy=axis.y*forward+side.y*x+top.y*y+lift*spread;
      const dz=axis.z*forward+side.z*x+top.z*y;
      const width=(.00332+.00414*rnd())*(compact?1.18:1);
      const shadow=ao*(.74+.285*t+.076*u);
      insert(start.x+t*dir.x,start.y+t*dir.y,start.z+t*dir.z,dx,dy,dz,width,false,shadow,warm,hue+.22*(rnd()-.5),rnd());
    }
    twigs++;
  }
  function bough(u,angle,r,h,pin=null){
    const radial=v(Math.sin(angle),0,Math.cos(angle)),side=v(Math.cos(angle),0,-Math.sin(angle));
    const vigor=.85+rnd()*.31,drift=(rnd()-.5)*.273*r;
    const droop=(.19+.54*rnd())*u;
    const upturn=(.106+.248*rnd())*(1.15-.48*u);
    const slope=.135*(1-u)**3-.034;
    const location=t=>{
      if(pin){
        const f=t-.926;
        const y=pin.wood.y+(.24+.14*u)*f*f-.065*Math.sin(3.4*f)+.046*f;
        return radial.clone().multiplyScalar(t*r).addScaledVector(side,drift*2.3*f*t).add(v(0,y,0));
      }
      const h1=h+slope*t-droop*Math.sin(t*1.81)+upturn*t**4;
      return radial.clone().multiplyScalar(t*r).addScaledVector(side,drift*t*t).add(v(0,h1,0));
    };
    let a=location(0);
    for(let j=1;j<=(pin?8:7);j++){
      const b=location(pin&&j>=7?(j===7?.926:1):j/7);
      rod(a,b,.009+.025*u*(1-j/8),.18+.65*j/7);
      if(j>=4)spray(a,b,.009,131,.112,.54+.43*j/7,.31);
      a=b;
    }
    const count=Math.round(3.05+r*3.25);
    const hue=.246+.304*rnd();
    for(let j=0;j<count;j++)for(const sign of [-1,1]){
      const t=.16+(j+.37+rnd()*.6)/count*.799;
      const anchor=location(t);
      const length=(.29+.37*r)*(1-.72*t)*(.77+rnd()*.42)*vigor;
      const phi=(.63+.62*rnd())*(1-.39*t);
      const perp=side.clone().multiplyScalar(Math.cos(phi)).addScaledVector(radial,-sign*Math.sin(phi));
      const dir=radial.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side,sign*Math.sin(phi));
      const spread=(rnd()-.48)*.48-.19*u+.175*t;
      const pitch=(.077+.19*rnd())*(1-.35*u);
      const at=s=>anchor.clone().addScaledVector(dir,length*s).add(v(0,spread*length*s+pitch*s*s,0));
      const shade=(.36+.63*smooth(.06,.856,t))*(.85+.24*rnd());
      let t0=anchor;
      for(let k=1;k<=3;k++){
        const n=at(k/3);
        spray(t0,n,.0072,112,.104,shade*(.67+k*.114),hue);
        t0=n;
      }
      const children=Math.floor(length*5.77+1.29);
      for(let k=0;k<children;k++)for(const d of [-1,1]){
        const b=(k+.4+rnd()*.84)/children*.823;
        const base=at(b);
        const magnitude=(.11+length*.31)*(.69+rnd()*.56)*(1-.36*b);
        const end=base.clone().addScaledVector(dir,magnitude*(.58+rnd()*.31))
          .addScaledVector(perp,magnitude*d*(.37+.4*rnd()));
        end.y+=magnitude*((rnd()-.41)*1.51+.28*b-.13*u+.11);
        const ao=shade*(.72+.29*b)*(1+.38*rnd());
        spray(base,end,.0041,166,.096*(.83+.3*rnd()),ao,hue+(rnd()-.5)*.22);
      }
    }
    if(pin){
      for(const sign of [-1,1])for(let k=0;k<4;k++){
        const i=k*.018-.046;
        const root=location(.926+i);
        const end=root.clone().addScaledVector(radial,.070+.052*rnd()).addScaledVector(side,sign*(.049+.13*rnd()));
        end.y+=.022+.092*rnd();
        spray(root,end,.006,219,.090,.87,.42);
      }
    }
    const leader=location(1);
    const top=leader.clone().addScaledVector(radial,.12+.09*rnd());top.y+=.1+.14*rnd();
    spray(leader,top,.007,260,.105,.91,hue+.12);
  }
  const n=15;
  for(let i=0;i<=n;i++){
    const level=i/n;
    const u=.027+.967*level;
    const stems=Math.floor(4.75+7.75*Math.sqrt(level)+rnd()*2.24);
    const phase=i*2.399963+Math.sin(1.91*i);
    for(let j=0;j<stems;j++){
      const a=phase+tau*(j+rnd()*.45)/stems;
      const r=radius(u)*(.878+.175*rnd());
      const h=2.88-5.84*u+.297*u**4+(rnd()-.5)*(.146+.187*u);
      bough(u,a,r,h);
    }
  }
  spray(v(0,2.97,0),v(.009,3.4,.002),.013,330,.104,.91,.48);
  // Part of the crown itself carries each hanger. No dowels or horizontal
  // supports: the hook sits in a fork of the same natural needle sprays.
  for(const pin of pins){
    const u=clamp((3.24-pin.wood.y)/6.65);
    bough(u,pin.az,pin.reach/.926,pin.wood.y,pin);
  }
  // The end of each supporting twig is also the suspension point for the
  // glass loop, so even the outermost baubles are attached in side views.
  for(const {end,a} of pieces){
    const radial=v(Math.sin(a),0,Math.cos(a)),side=v(Math.cos(a),0,-Math.sin(a));
    const reach=Math.min(.6,Math.hypot(end.x,end.z)*.89);
    const loc=k=>end.clone().addScaledVector(radial,(k-1)*reach).add(v(0,(k-1)*k*.23,0));
    for(let j=0;j<5;j++){
      const from=loc(j/5),to=loc((j+1)/5);
      spray(from,to,.009,134,.086,.81,.316);
      for(const sign of [-1,1]){
        const q=from.clone().addScaledVector(side,sign*(.176-.022*j)).addScaledVector(radial,.112);
        q.y+=rnd()*.108;
        spray(from,q,.005,137,.066,.82,.35);
      }
    }
  }
  const stats={needles:count,twigs};
  if(!graphics)return {stats,roots,axes,tints};
  const params={level:{value:1},light:{value:1}};
  geometry.instanceCount=count;
  geometry.setAttribute('root',new T.InstancedBufferAttribute(roots.slice(0,count*4),4));
  geometry.setAttribute('axis',new T.InstancedBufferAttribute(axes.slice(0,count*4),4));
  geometry.setAttribute('surface',new T.InstancedBufferAttribute(tints.slice(0,count*4),4,true));
  roots=axes=tints=null;
  const mat=new T.ShaderMaterial({uniforms:params,vertexShader:needleVertex,fragmentShader:needleFragment,side:T.DoubleSide});
  const tree=new T.Mesh(geometry,mat);
  tree.frustumCulled=false;group.add(tree);
  return {tree,stats,params};
}

export function makePine(group,base,radius,graphics,slots=[]){
  const {lights,warmth}=festoon(group,base,radius);
  const decor=trimTree(group,base,radius,slots,graphics);
  const pins=slots.map((slot,i)=>hangingPoint(slot,radius,i));
  if(graphics)installHooks(group,pins);
  const greenery=foliage(group,radius,warmth,graphics,pins,decor.pieces);
  const topper=star(group,3.69,.4);
  const stem=new T.Mesh(new T.CylinderGeometry(.032,.065,.331,18),new T.MeshBasicMaterial({color:0xc3984d}));
  stem.position.y=3.355;group.add(stem);
  const tree={group,pins,topper,lights,greenery,decor,lit:true,value:1,pulse:0,
    tick(time,scale,shown){
      this.value=mix(this.value,this.lit?1:.018,.134);
      this.pulse*=.936;
      lights.uniforms.light.value=(this.value*1.12+this.pulse)*shown;
      lights.lamps.visible=lights.cap.visible=this.value>.15;
      decor.matParams.level.value=shown;
      decor.matParams.lit.value=this.value+.18*this.pulse;
      if(greenery.params){
        greenery.params.level.value=shown;
        greenery.params.light.value=this.value+this.pulse;
      }
    }
  };
  return tree;
}

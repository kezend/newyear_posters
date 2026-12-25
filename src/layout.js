import {clamp,idx,smooth,wrap} from './math.js'

// A continuous floor of connected rooms. Boundaries are shared: an east
// or north panel belongs to just one cell, even when seen from behind.
export const eyeHeight=1.44, span=10.2, reach=15.7, bend=.125;
const half=span*.5;
const {sin,cos,atan2,abs,hypot,PI}=Math;
const grid=x=>Math.floor(x/span+.5);
// North and east both cycle through all ten works. Offsets for each
// tier keep neighbouring copies of the same artwork over six units apart.
const stagger=[0,-.031,.027,-.019,.013,.024,-.032,.011,.035,-.016];

export function cell(col,row){
  const cx=col*span,cz=row*span,base=idx(row*7-col);
  const places=[];
  function hang(offset,x,y,z,yaw,height,pitch=0,roll=0,tier=0){
    const i=idx(base+offset), a=cos(yaw),b=sin(yaw);
    const key=col+','+row+':'+places.length;
    const nx=b*cos(pitch),ny=-sin(pitch),nz=a*cos(pitch);
    places.push({key,i,x:x+cx,y:y+eyeHeight,z:z+cz,rx:pitch,ry:yaw,rz:roll,
      tier,height,size:height/3.5,half:height*.35,a,b,nx,ny,nz});
  }
  hang(0,0,.155,-half,0,3.84);
  hang(3,half,.085,0,-PI*.5,3.52);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const index=sz>0?(sx<0?5:2):(sx<0?9:1);
    const delta=stagger[idx(index+base)];
    hang(index,3.66*sx,delta*3.4,3.66*sz,
      atan2(-sx,-sz)+sx*sz*.207+delta,3.1+delta*3.2,.014,delta);
  }
  // The upper and lower rings incline toward the visitor. They clear
  // the walking plane, so their perspective changes as you pass beneath.
  for(const tier of [-1,1]){
    const order=tier>0?[7,4,1,5,0,6]:[5,2,8,6,1,0];
    for(let j=0;j<6;j++){
      const sx=j%2?1:-1, sz=Math.floor(j/2)-1;
      const offset=stagger[idx(base+order[j])];
      const x=sx*(sz?1.94+.14*tier:4.02),z=sz?sz*3.69:offset*5;
      const y=(tier>0?3.77:-4.01)+offset*3;
      hang(order[j],x,y,z,atan2(-x,-z)+offset*3,2.87+.1*tier,
        tier*.49,offset+tier*sx*.061,tier);
    }
  }
  return places;
}

// The footprint of a sheet has a straight face and rounded ends. Its
// buffer is deeper in front than at an edge. A normal push cancels only
// the component into the surface, leaving the tangent free for sidesteps.
const stops=new Map();
function nearby(cx,cz){
  const id=cx+','+cz;
  if(stops.has(id))return stops.get(id);
  const walls=[];
  for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++){
    for(const w of cell(x,z))if(!w.tier&&abs(w.x-cx*span)<9&&abs(w.z-cz*span)<9)walls.push(w);
  }
  if(stops.size>=12)stops.delete(stops.keys().next().value);
  stops.set(id,walls);
  return walls;
}
function resolve(s,w){
  const x=s.x-w.x,z=s.z-w.z;
  if(abs(x)>2.34||abs(z)>2.34)return;
  const u=x*w.a-z*w.b, v=x*w.b+z*w.a;
  const radius=.68,depth=w.height*.315+.063;
  const end=Math.max(0,abs(u)-w.half+.405);
  if(abs(v)>=depth||end>=radius)return;
  const du=end/radius,dv=v/depth,q=du*du+dv*dv;
  if(q>=1)return;
  const gx=Math.sign(u)*du/radius,gz=dv/depth;
  const scale=(1-Math.sqrt(q))*Math.sqrt(q)/Math.max(1e-12,gx*gx+gz*gz);
  s.x+=(w.a*gx+w.b*gz)*scale;
  s.z+=(w.a*gz-w.b*gx)*scale;
}
export function advance(s,forward,right){
  const a=s.yaw+s.panX,x=s.x,z=s.z;
  const count=Math.max(1,Math.ceil(hypot(forward,right)/.068));
  const dx=(sin(a)*forward+cos(a)*right)/count;
  const dz=(-cos(a)*forward+sin(a)*right)/count;
  for(let step=0;step<count;step++){
    s.x+=dx;s.z+=dz;
    const walls=nearby(grid(s.x),grid(s.z));
    for(const w of walls)resolve(s,w);
  }
  return hypot(s.x-x,s.z-z);
}

// Does the segment from eye to centre meet a closer sheet first?
// Evaluate each supporting plane, including its inclination and roll.
function obscured(point,o,places){
  const dx=point.x-o.x,dy=point.y-o.y,dz=point.z-o.z;
  for(const w of places){
    if(w===point)continue;
    const dot=dx*w.nx+dy*w.ny+dz*w.nz;
    if(abs(dot)<.0001)continue;
    const x=o.x-w.x,y=o.y-w.y,z=o.z-w.z;
    const k=-(x*w.nx+y*w.ny+z*w.nz)/dot;
    if(k<.001||k>.999)continue;
    const X=x+k*dx,Y=y+k*dy,Z=z+k*dz;
    const u=X*w.a-Z*w.b,v=Y*cos(w.rx)+(X*w.b+Z*w.a)*sin(w.rx);
    if(abs(u*cos(w.rz)+v*sin(w.rz))<w.half&&abs(v*cos(w.rz)-u*sin(w.rz))<w.height*.5)return true;
  }
  return false;
}

export class Hall{
  constructor(){
    this.places=[];this.nearest=null;
  }
  around(s){
    const x=grid(s.x),z=grid(s.z);
    if(x!==this.x||z!==this.z){
      this.x=x;this.z=z;this.places=[];
      for(let a=x-2;a<=x+2;a++)for(let b=z-2;b<=z+2;b++)this.places.push(...cell(a,b));
    }
    return this.places;
  }
  aim(i,s){
    const o={x:s.x,y:eyeHeight,z:s.z},places=this.around(s);
    let score=Infinity,best;
    for(const p of places){
      if(p.i!==i)continue;
      const x=p.x-o.x,y=p.y-o.y,z=p.z-o.z;
      const distance=hypot(x,y,z),yaw=atan2(x,-z),pitch=atan2(y,hypot(x,z));
      const face=abs(x*p.nx+y*p.ny+z*p.nz)/distance;
      const cost=distance+abs(wrap(yaw-s.yaw))*.54+(1-face)*4+Math.max(0,abs(pitch)-.7)*16
        +Math.max(0,2.9-distance)*1.78+(obscured(p,o,places)?28:0);
      if(cost<score){
        score=cost;best={key:p.key,yaw,pitch:clamp(pitch,-.67,.69)};
      }
    }
    return best;
  }
  visible(s,cam,m){
    const o=cam.position,e=cam.matrixWorldInverse.elements,places=this.around(s);
    const visible=[];
    const halfAngle=clamp(m.aspect/(2*m.f),.365,2.31);
    let limit=halfAngle;
    for(let k=0;k<5;k++)limit=clamp(limit-(limit+m.k*limit**3-halfAngle)/Math.max(.23,1+3*m.k*limit**2),0,2.36);
    const high=Math.atan(.568/m.f);
    // The upper and lower tiers straddle the optical axis. Let either
    // side of the gap take focus as the eye moves past the middle row.
    const tilt=s.pitch+s.panY;
    const verticalAim=Math.sign(tilt)*.061*smooth(.21,.5,abs(tilt));
    const pinned=s.opened>=0||s.inspect>.001?s.displayKey:null;
    for(const p of places){
      const x=p.x-o.x,y=p.y-o.y,z=p.z-o.z;
      const d2=x*x+y*y+z*z;
      if(d2>=reach*reach&&p.key!==pinned)continue;
      const d=Math.sqrt(d2);
      const X=e[0]*x+e[4]*y+e[8]*z,Y=e[1]*x+e[5]*y+e[9]*z,Z=e[2]*x+e[6]*y+e[10]*z;
      const a=atan2(X,-Z),r=hypot(X,Z),up=atan2(Y,r);
      const pad=Math.asin(Math.min(.999,p.height*.622/d));
      if(p.key!==pinned&&(abs(up)>high+pad||abs(a)>limit+pad+.24))continue;
      const facing=-(x*p.nx+y*p.ny+z*p.nz)/d;
      const row=abs(p.tier);
      const fog=smooth(5.01,9.84,d);
      const edge=smooth(.83,1.89,abs(a));
      const fade=(1-smooth(9.6,reach,d))*(1-.67*fog)*(1-row*.81*smooth(5.7,8.2,d));
      if(fade<.012&&p.key!==pinned)continue;
      const aim=s.aimX*(row?.214:.08);
      const focus=hypot(a-aim,(up-verticalAim)*1.17);
      const cost=focus+.079*Math.max(0,d-5.36)+.54*(1-abs(facing))-.05*Number(this.nearest===p.key);
      visible.push({p,a,up,d,edge,fog,fade,facing,cost,focus});
    }
    visible.sort((u,v)=>u.cost-v.cost);
    const picked=visible.find(v=>abs(v.facing)>.11&&!obscured(v.p,o,places))||visible[0];
    if(!pinned)this.nearest=picked?.p.key??null;
    return {visible,picked};
  }
}

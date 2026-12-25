import {clamp,mix,smooth,spring,rest} from './math.js';

// Distances in this file are fractions of the height of the fitted print.
// A grip is stored in material coordinates, even when the ink faces away.
const PI=Math.PI;
function shortening(d,radius,limit){
  const t=Math.min(d/radius,limit);
  return d-radius*Math.sin(t)-(d-radius*t)*Math.cos(t);
}
const finish=p=>{p.x=p.v=0};
function settle(p,target,frequency,dt,drag){
  spring(p,target,frequency,dt,drag);
  if(Math.abs(p.x-target)<.00008&&Math.abs(p.v)<.002){p.x=target;p.v=0}
}
export class Leaf {
  constructor(){
    this.roll=rest();this.dx=rest();this.dy=rest();this.lift=rest();this.peek=rest();
    this.reset();
  }
  reset(){
    this.back=this.held=false;this.land=this.rx=this.ry=0;
    this.pinX=this.pinY=this.travel=0;
    this.corner=this.wanted=null;
    this.u=this.v=.5;this.elapsed=1;this.wake=this.speed=0;
    for(const p of [this.roll,this.dx,this.dy,this.lift,this.peek])finish(p);
  }
  get reversed(){return this.land!==0?!this.back:this.back}
  // Measure from the resting corner so a lifted tip stays easy to grab.
  pointAt(uv,height){
    if(!uv){this.wanted=null;return}
    const x=uv.x-.5,y=uv.y-.5;
    const r=height*Math.hypot((.5-Math.abs(x))*.7,.5-Math.abs(y));
    const zone=Math.min(height*.163,clamp(height*.145,54,116));
    const weight=1-smooth(.446*zone,zone,r);
    this.wanted=weight>0?{x:Math.sign(x),y:Math.sign(y),weight}:null;
  }
  easeCorner(s,dt){
    const goal=s.opened>=0&&s.inspect>.98&&s.zoom<=1.01&&!this.land?this.wanted:null;
    const old=this.corner,tip=this.peek;
    const swap=goal&&old&&(old.x!==goal.x||old.y!==goal.y);
    // Crossing the sheet in a single event must not teleport the fold.
    if(swap&&tip.x>.009){settle(tip,0,39,dt,.85);return}
    if(swap)finish(tip);
    if(goal)this.corner=goal;
    settle(tip,goal?.weight||0,goal?14.7:12.6,dt,.92);
    if(!goal&&!tip.x)this.corner=null;
  }
  begin(uv,now){
    // A second deliberate swipe can catch the sheet as it lands.
    if(this.land&&Math.abs(this.roll.x-this.land)<.025){
      this.back=!this.back;this.land=0;finish(this.roll);
    }
    if(this.land||Math.abs(this.roll.x)>.23)return false;
    this.u=uv.x;this.v=uv.y;
    this.held=true;this.rx=this.ry=this.speed=0;
    this.time=now;this.wake=0;this.elapsed=1;
    return true;
  }
  pull(x,y,height,now){
    if(!this.held)return;
    const dx=x/height;
    const ms=now-this.time;
    this.speed=mix(ms>105?0:this.speed,clamp((dx-this.rx)*1000/Math.max(8,ms),-4,4),.57);
    if(Math.hypot(dx,y/height)>.241)this.wanted=null;
    this.time=now;this.rx=clamp(dx,-.88,.88);this.ry=clamp(-y/height,-.94,.94);
  }
  end(cancel,now){
    if(!this.held)return false;
    this.held=false;
    const x=Math.abs(this.rx),y=Math.abs(this.ry);
    const flick=now-this.time<92&&Math.sign(this.rx)*this.speed>1.04;
    const turn=!cancel&&x>1.28*y&&x>.7*(flick?.245:.385);
    if(turn){this.wanted=null;this.land=-Math.sign(this.rx)}
    this.elapsed=0;
    this.wake=cancel?0:clamp(.19+Math.hypot(this.rx,this.ry)*3.25);
    // Do not let a quick pointer release throw the corner past the grip.
    for(const v of [this.dx,this.dy])v.v=clamp(v.v,-.5,.5);
    return turn;
  }
  toggle(){
    this.end(true,0);this.wanted=null;
    this.land=this.land?0:Math.abs(this.roll.x)>.08?Math.sign(this.roll.x):this.back?-1:1;
    this.wake=0;
  }
  tick(s,dt){
    this.travel=0;
    if(s.inspect<=0&&s.opened<0)return;
    if(s.calm){
      this.back=this.reversed;
      this.land=this.wake=this.pinX=this.pinY=0;
      finish(this.roll);finish(this.dx);finish(this.dy);finish(this.lift);finish(this.peek);
      this.wanted=this.corner=null;
      return;
    }
    this.easeCorner(s,dt);
    this.elapsed=Math.min(1,this.elapsed+dt);
    if(this.elapsed>.62)this.wake=0;
    const h=this.held;
    settle(this.dx,h?this.rx:0,h?48:18,dt,h?.9:.67);
    settle(this.dy,h?this.ry:0,h?48:18,dt,h?.9:.67);
    settle(this.lift,h?1:0,h?30:18,dt,.78);
    let goal=this.land;
    if(h){
      const x=Math.abs(this.rx),y=Math.abs(this.ry),at=(this.u-.5)*(this.back?-1:1);
      const fromEdge=smooth(.07,.44,-Math.sign(this.rx)*at);
      const across=smooth(.59,.93,x/Math.max(.001,Math.hypot(x,y)));
      goal=-Math.sign(this.rx)*across*smooth(.036+.206*fromEdge,.78+.1*fromEdge,x/.7);
    }
    const old=this.roll.x;
    settle(this.roll,goal,h?30:12.8,dt,h?.89:.815);
    this.travel=this.roll.x-old;
    if(!h){
      const ease=Math.exp(-12.4*dt);
      this.pinX*=ease;this.pinY*=ease;
      if(Math.abs(this.pinX)+Math.abs(this.pinY)<.0001)this.pinX=this.pinY=0;
    }
    if(!h&&this.roll.x===goal){
      if(this.land)this.back=!this.back;
      this.land=0;finish(this.roll);
    }
  }
  // Compute the moving crease once per frame. The flat part, circular arc
  // and free tangent share position and slope. Solve for the unrolled
  // distance to the grip rather than pinning the axis to the pointer.
  prepare(s){
    const side=this.back?-1:1;
    let spin=this.roll.x;
    const open=s.opened>=0;
    const zoom=1-smooth(1.01,1.7,s.zoom);
    const pressure=clamp(this.lift.x)*zoom;
    if(!open){
      // Return a reversed print to its original face while it recedes.
      const f=smooth(.26,1,s.inspect);
      spin=mix(this.back?(spin<0?-1:1):0,spin,f);
    }
    const mag=Math.abs(spin),swing=Math.sin(mag*PI);
    const fx=this.dx.x*zoom,fy=this.dy.x*zoom;
    const len=Math.hypot(fx,fy),inv=1/Math.max(.00001,len);
    const gx=(this.u-.5)*.7*side,gy=this.v-.5;
    let nx=-fx*inv+.54*gx,ny=-fy*inv+.69*gy;
    const norm=1/Math.max(.0001,Math.hypot(nx,ny));nx*=norm;ny*=norm;
    const projection=()=>.35*Math.abs(nx)+.5*Math.abs(ny);
    let extent=projection(),grip=gx*nx+gy*ny;
    const edge=smooth(.34,.805,grip/Math.max(.001,extent));
    const curl=edge*smooth(.004,.093,len),wrap=Math.max(0,1-mag);
    // A grip starts with some paper already taken up around the bend.
    // Hand that length over to the drag continuously as the roll widens.
    let hover=this.corner?clamp(this.peek.x)*zoom*(1-smooth(.03,.22,mag)):0;
    if(hover){
      const ax=this.corner.x*.744*side,ay=this.corner.y*.668;
      const alignment=smooth(.06,.76,nx*ax+ny*ay);
      hover*=1-smooth(.001,.072,len)*(1-alignment);
      const blend=len?hover/(hover+curl*1.8+.00001)*(1-smooth(.023,.127,len)):1;
      nx=mix(nx,ax,blend);ny=mix(ny,ay,blend);
      const n=1/Math.max(.0001,Math.hypot(nx,ny));nx*=n;ny*=n;
      extent=projection();grip=gx*nx+gy*ny;
    }
    const assist=smooth(0,.5,hover)*(1-smooth(.014,.207,len));
    const limit=Math.max(3.038*curl,2.86*hover)*wrap**1.72;
    const tipRadius=.0119/Math.max(.22,hover);
    const radius=mix(.044+.033*(1-curl)+.020*smooth(.12,.43,len),tipRadius,assist);
    const root=extent-.063;
    let start=root;
    if(limit>.0001&&len>0){
      const slack=shortening(Math.max(0,grip-root),tipRadius,2.86*hover)*(1-smooth(.01,.18,len));
      const pull=Math.hypot(.62*Math.tanh(len/.62),slack);
      let lo=0,hi=.056+.77*pull;
      for(let i=0;i<12;i++){
        const d=(lo+hi)*.5;
        if(shortening(d,radius,limit)<pull)lo=d;else hi=d;
      }
      start=mix(grip-lo,root,assist*(1-smooth(0,.063,len)));
    }
    // A broad pull in the body of the sheet dissipates toward the
    // opposite edge. Both the roll and the return wave are continuous.
    const bending=Math.max(curl,hover);
    const resistance=.176*Math.tanh(len/.19)*inv*(1-.94*bending)*wrap**2;
    const reach=.139*Math.tanh(len/.183)*(1-.83*bending)*wrap**2;
    const yaw=spin*PI;
    this.deformed=!!(mag||len||pressure||this.wake||hover||this.pinX||this.pinY);
    this.active=this.back||this.deformed;
    this.stillCorner=!!hover&&!this.peek.v&&!mag&&!len&&!pressure&&!this.wake&&!this.pinX&&!this.pinY;
    this.gain=clamp(pressure*.73+len*6+Math.abs(swing)*1.55+hover+this.wake*(1-this.elapsed/.62));
    this.through=this.back?pressure*wrap**2:0;
    this.curve=limit;
    this.crease=[nx*side,ny,start,radius];
    this.info={side,yaw,swing,fx,fy,gx,gy,nx,ny,start,radius,limit,pressure,reach,assist,
      pushX:fx*resistance,pushY:fy*resistance,
      wave:this.wake*zoom*(1-Math.abs(swing))*(1-smooth(.11,.62,this.elapsed)),
      age:this.elapsed,orient:spin<0?-1:1};
    return this.active;
  }
  // Write directly into the Three.js position buffer. The renderer, ray
  // caster and Canvas path all see exactly the same turning surface.
  deform(source,out,H,distance,frameY){
    const {side,yaw,swing,fx,fy,gx,gy,nx,ny,start,radius,limit,pressure,reach,assist,
      pushX,pushY,wave,age,orient}=this.info;
    const inv=1/H;
    const curvature=1.76*swing;
    const anchored=smooth(.1,2.4,limit)*(1-smooth(.055,.29,Math.abs(yaw/PI)));
    const rotate=Math.abs(yaw)>.000001;
    const zCap=Math.min(.54,distance*.68);
    // Transform the material point under the finger first. Its projected
    // error translates the whole leaf, preserving local curvature. Limit
    // the excursion only for long pulls beyond the initial silhouette.
    const useGrip=this.held&&!!(fx||fy||yaw);
    const across=fx||fy?1-assist:0;
    if(this.held&&!useGrip)this.pinX=this.pinY=0;
    for(let j=useGrip?-3:0;j<source.length;j+=3){
      const x=j<0?gx:source[j]*side*inv,y=j<0?gy:source[j+1]*inv;
      const px=x-gx,py=y-gy,rr=px*px+py*py;
      const local=1/(1+11*rr);
      const tension=.20+.80*local;
      let u=x+pushX*tension,v=y+pushY*tension;
      let z=local*(.027*pressure+reach);
      if(wave>0){
        const r=Math.sqrt(rr),delta=r-age*1.85;
        z+=wave*.018*Math.cos(delta*22)*Math.exp(-delta*delta*13);
      }
      if(limit>.0001){
        const off=across*(px*ny-py*nx);
        const d=nx*x+ny*y-start-off*off*.118;
        if(d>0){
          const angle=Math.min(limit,d/radius),free=d-radius*angle;
          const si=Math.sin(angle),co=Math.cos(angle);
          const q=radius*si+free*co-d;
          u+=nx*q;v+=ny*q;z+=radius*(1-co)+free*si;
        }
      }
      if(rotate){
        // Different parts of the sheet follow the hand at different
        // times. Integrating the tangent keeps the arc length constant.
        const cant=y*swing*.32*orient;
        const a=yaw+cant,b=a+curvature*u;
        const si=Math.sin(b),co=Math.cos(b);
        const X=Math.abs(curvature)>.0002?(si-Math.sin(a))/curvature:u*co;
        const Z=Math.abs(curvature)>.0002?(Math.cos(a)-co)/curvature:u*si;
        v+=swing*orient*(u*.044-.016);
        u=X-z*si;z=Z+z*co;
      }
      // Limit the close-focus lens expansion. The corner under a finger
      // should stay there instead of leaping toward a screen boundary.
      z=zCap*Math.tanh(z/zCap);
      const f=z/Math.max(.06,distance);
      u*=1-.69*f;v-=(v-frameY)*f*.914;
      if(j<0){
        const pin=(err,range)=>Math.abs(err)<range?err:Math.sign(err)*(range+.066*Math.tanh((Math.abs(err)-range)/.066));
        this.pinX=(1-assist)*pin(gx+fx-u/(1-f),.236);
        this.pinY=(1-assist)*pin(gy+fy-((v-frameY)/(1-f)+frameY),.102);
        continue;
      }
      // The unturned corner barely moves on a short, diagonal peel.
      const correction=(1-f)*(1-anchored*.96*(1-local));
      out[j]=(u+this.pinX*correction)*H;
      out[j+1]=(v+this.pinY*correction)*H;
      out[j+2]=z*H;
    }
  }
}

import {clamp,mix,smooth} from './math.js'

// The close view uses screen-space flakes. They have a white core and a
// translucent blue penumbra so the same trail shows on paper and in the void.
function sprite(type) {
  const cloud=document.createElement('canvas');
  cloud.width=cloud.height=112;
  const ctx=cloud.getContext('2d');
  ctx.translate(56,56);
  const glow=ctx.createRadialGradient(0,0,0,0,0,54);
  const stops=type===3?
    [[0,'#fff'],[.14,'#f4faff98'],[.42,'#b1d1f42b'],[1,'#8eafda00']]:
    type===0?
    [[0,'#fff'],[.105,'#ffffffdd'],[.23,'#d6ebff83'],[.4,'#90bdeb2c'],[1,'#8aade600']]:
    type===1?[[0,'white'],[.13,'#f8fcffff'],[.22,'#d6edfffc'],[.3,'#739dd885'],[.46,'#729ed127'],[1,'#789ebe00']]:
    [[0,'#fff'],[.17,'#ffffffda'],[.37,'#e6efffb0'],[.58,'#d6e7ff92'],[.7,'#cbdfff47'],[.89,'#5b9dff3a'],[1,'#489aff00']];
  for(const [at,col] of stops)glow.addColorStop(at,col);
  ctx.fillStyle=glow;ctx.fillRect(-56,-56,112,112);
  if(type===0){
    for(let i=0;i<4;i++){
      ctx.rotate(Math.PI*.5);ctx.fillStyle='#fff';
      ctx.beginPath();ctx.moveTo(-4,0);ctx.quadraticCurveTo(-1,-5,0,i%2?-45:-55);ctx.quadraticCurveTo(1,-5,4,0);ctx.closePath();ctx.fill();
    }
  }
  if(type===3){
    ctx.lineCap='round';ctx.strokeStyle='#fff';ctx.shadowColor='#769bcdb0';ctx.shadowBlur=4;
    for(let i=0;i<6;i++){
      ctx.rotate(Math.PI/3);
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,43);
      for(const t of [14,23,30])for(const d of [-1,1]){ctx.moveTo(0,t);ctx.lineTo(9*d,t+8)}
      ctx.lineWidth=2.8;ctx.stroke();
    }
  }
  return cloud;
}
export class CloseSnow{
  constructor(canvas,s){
    this.canvas=canvas;this.state=s;this.particles=[];this.sprites=[0,1,2,3].map(sprite);
    this.ctx=canvas.getContext('2d');
    // Ripples stay at the press point in paper coordinates.
    this.rings=s.ripples=[{},{}];
    this.clear();
  }
  clear(){
    this.last=null;this.particles.length=0;this.nextRing=0;this.flow=0;
    for(const ring of this.rings)Object.assign(ring,{x:.5,y:.5,radius:0,power:0,age:1});
    this.canvas.hidden=true;
  }
  press(hit,x,y,release=false){
    const s=this.state;
    if(s.calm||!hit?.uv||s.opened!==hit.i)return;
    const ring=this.rings[this.nextRing];
    this.nextRing=1-this.nextRing;
    const strength=release?.54:1;
    Object.assign(ring,{x:hit.uv.x,y:hit.uv.y,age:0,radius:0,power:strength,strength});
    if(!s.snow)return;
    // A few unusually bright specks catch the light along the first arc.
    const n=Math.ceil(17*s.snow*strength);
    const reach=clamp(s.fit.height*.187,57,146);
    const start=Math.random()*Math.PI*2;
    for(let i=0;i<n;i++){
      const a=start+2.4*i+(Math.random()-.5)*.65;
      const depth=Math.random(),type=i===1?3:i%5===0?0:1;
      const size=type===3?23:type===0?16+depth*12:4+depth*6;
      this.particles.push({x,y,t:0,type,phase:a,life:.53+depth*.46,drift:.2+depth*.7,
        spin:(i%2?-1:1)*(.4+depth*1.3),r:size,opacity:type===1?.58:.87,
        path:reach*(.3+depth*.72)*strength,lag:i===0?0:Math.random()*.092});
    }
    this.trim();
  }
  shed(scene){
    const s=this.state,l=s.leaf;
    if(s.calm||s.snow<=0||s.inspect<.98||Math.abs(l.roll.x)<.026)return;
    const side=Math.sign(l.roll.x),right=(side>0)!==l.back;
    this.flow+=Math.abs(l.travel)*s.snow*19;
    const n=Math.min(5,Math.floor(this.flow));
    this.flow-=Math.floor(this.flow);
    for(let i=0;i<n;i++){
      const p=scene.rimPoint(s,right,.04+.92*Math.random());
      if(!p)continue;
      const z=Math.random(),star=Math.random()<.25;
      this.particles.push({x:p.x,y:p.y,t:0,phase:Math.random()*6.283,drift:.35+z*.58,
        vx:side*(18+z*48),vy:-32-z*34,spin:side*(.26+z*.61),
        life:.6+z*.62,r:star?12+z*9:4+z*5,type:star?0:1,opacity:star?.8:.49+z*.26});
    }
    this.trim();
  }
  tickRipples(dt){
    for(const wave of this.rings){
      if(wave.age>=1)continue;
      wave.age=Math.min(1,wave.age+dt/(wave.strength===1?.96:.75));
      const t=wave.age;
      wave.radius=.008+.615*(1-(1-t)**1.67);
      wave.power=wave.strength*(1-smooth(.015,1,t))*(1-.52*t);
    }
  }
  trim(){
    if(this.particles.length>200)this.particles.splice(0,this.particles.length-200);
  }
  move(x,y){
    const s=this.state;
    if(!s.snow||s.calm||s.opened<0)return;
    const now=performance.now();
    const p=this.last&&now-this.last.time<130?this.last:{x,y,time:now-24};
    const d=Math.hypot(x-p.x,y-p.y);
    if(d<2.55&&this.last&&now-this.last.time<90)return;
    const len=Math.min(75,d);
    const n=Math.max(1,Math.round(s.snow*(.72+len*.224)));
    const side=x>s.w-110?-1:1;
    for(let i=0;i<n;i++){
      const t=(i+Math.random())/n;
      const size=Math.random(),f=Math.random(),a=Math.random()*Math.PI*2;
      const z=Math.random();
      const type=f>.974?0:f>.893?2:1;
      const r=(type===0?9+size*12:type===2?4+size*10:3.25+Math.pow(size,2.5)*6.4);
      this.particles.push({
        x:mix(p.x,x,t)+side*(11+5*z+1.9*Math.sin(now*.012+t))+Math.cos(a)*6,
        y:mix(p.y,y,t)+Math.sin(a)*3+4*Math.cos(now*.008+t*.38),
        t:0,phase:a,drift:.45+z*.82,side,spin:(Math.random()-.5)*3,
        vx:side*(9+12*z)+14*Math.cos(a)-(x-p.x)*.13,
        vy:-15-28*z+15*Math.sin(a)-(y-p.y)*.12,
        life:.47+z*.57,r,type,opacity:type===2?.35:type===0?.72:.38+Math.random()*.31
      });
    }
    this.trim();
    this.last={x,y,time:now};
  }
  tick(dt){
    const s=this.state,c=this.ctx,cv=this.canvas;
    if(s.opened<0||s.calm){
      if(!cv.hidden||this.last||this.particles.length||this.rings.some(r=>r.power))this.clear();
      return;
    }
    this.tickRipples(dt);
    if(!this.particles.length&&cv.hidden)return;
    if(!s.snow||!this.particles.length){
      this.last=null;this.particles.length=0;
      if(!cv.hidden){c.clearRect(0,0,s.w,s.h);cv.hidden=true}
      return;
    }
    if(cv.hidden||this.w!==s.w||this.h!==s.h){
      cv.hidden=false;this.w=s.w;this.h=s.h;
      const px=Math.min(devicePixelRatio||1,1.55);
      cv.width=Math.round(this.w*px);cv.height=Math.round(this.h*px);
      c.setTransform(px,0,0,px,0,0);
    }
    c.clearRect(0,0,this.w,this.h);
    let n=0;
    for(const p of this.particles){
      p.t+=dt;
      const k=(p.t-(p.lag||0))/p.life;
      if(k<0){this.particles[n++]=p;continue}
      if(k>=1)continue;
      const a=p.phase+p.t*5.1*p.drift;
      let x,y;
      if(p.path){
        const travel=(1-(1-k)**4.1)*p.path,heading=p.phase+.38*k;
        x=p.x+Math.cos(heading)*travel;
        y=p.y+Math.sin(heading)*travel*.91-29*k+17*k*k;
      }else{
        x=p.x+p.vx*p.t+Math.cos(a)*p.t*18*p.drift;
        y=p.y+p.vy*p.t+52*p.t*p.t+p.t*17*Math.sin(a);
      }
      const life=smooth(0,.063,k)*(1.-smooth(.09,1,k));
      const flare=p.type===0?.58+.58*Math.pow(.5+.5*Math.sin(20*p.t+p.phase),3):1;
      const r=p.r*flare*(.4+.6*life);
      c.globalAlpha=life*(.79+.21*Math.cos(a*2))*p.opacity;
      if(p.type===0||p.type===3){
        c.save();c.translate(x,y);c.rotate(p.phase+p.t*p.spin);
        c.drawImage(this.sprites[p.type],-r/2,-r/2,r,r);c.restore();
      }else c.drawImage(this.sprites[p.type],x-r*.5,y-r*.5,r,r);
      this.particles[n++]=p;
    }
    this.particles.length=n;
  }
}

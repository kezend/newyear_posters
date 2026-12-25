import {forms,pose,tau,drape} from './repertoire.js'
import {contact,fanMotion,fanPoint,fanPivot,carouselPoint} from './surfaces.js'
import {works,setPreview} from './works.js'

const {cos,sin}=Math;
// Miniatures use the ten actual prints, sampled on the same curves as
// the main stage. Only visible previews are animated.
export function sketch(ctx,key,cards,t,col,ceiling=6){
  ctx.save();
  ctx.lineWidth=.026;ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle=col;ctx.fillStyle=col;
  const path=(fn,n=72)=>{
    ctx.beginPath();
    for(let i=0;i<=n;i++){const p=fn(i/n);ctx.lineTo(p[0],p[1])}
    ctx.stroke();
  };
  const line=(x,y,X,Y)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()};
  const ring=(x,y,r,fill=false)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,tau);if(fill)ctx.fill();else ctx.stroke();
  };
  const spark=(x,y,r)=>{
    const f=ctx.createRadialGradient(x,y,0,x,y,r);
    f.addColorStop(0,'#fff');f.addColorStop(.21,col);f.addColorStop(1,col+'00');
    ctx.save();ctx.fillStyle=f;ring(x,y,r,true);ctx.restore();
  };
  const glass=(x,y,r)=>{
    const g=ctx.createRadialGradient(x,y,r*.71,x,y,r);
    g.addColorStop(0,col+'08');g.addColorStop(.86,col+'22');g.addColorStop(1,col+'ca');
    ctx.save();ctx.fillStyle=g;ring(x,y,r,true);ring(x,y,r);
    ctx.lineWidth=.04;ctx.strokeStyle='#fff';ctx.beginPath();
    ctx.arc(x,y,r*.922,1.88,2.58);ctx.stroke();ctx.restore();
  };
  ctx.globalAlpha*=.83;
  switch(key){
    case 'fir':
      for(let j=0;j<3;j++)path(u=>[(j+2)*1.53*(u-.5),1.55-j*1.805+.11*cos(u*tau*(j+1))]);
      spark(0,3.7,.69);break;
    case 'globe':
      glass(0,.361,3.219);
      for(let y of [-2.37,-2.55,-3.28,-3.49])line(-2.1,y,2.1,y);
      for(let i=0;i<95;i++){
        const a=tau*i*.047,r=2.89*(.51+.49*sin(i*23.3+t*.5));
        spark(r*sin(a),.41+r*cos(a),.069);
      }
      break;
    case 'crystal':
      glass(0,-.295,3.132);line(0,2.789,0,ceiling);ctx.fillRect(-.43,2.75,.86,.35);break;
    case 'lights':
      for(let k=0;k<2;k++){
        path(u=>[(u-.5)*11.8,drape((u-.5)*11.8,k,t)]);
        for(let i=0;i<38;i++){const x=i*.31-5.8;spark(x,drape(x,k,t),.151+.066*sin(i+t))}
      }
      break;
    case 'gift':
      ctx.fillStyle='#b12839';ctx.fillRect(-1.56,-3.35,3.12,1.22);
      ctx.fillStyle=col;ctx.fillRect(-.224,-3.35,.448,1.22);
      line(-1.56,-2.26,1.56,-2.26);
      ctx.save();ctx.translate(-3.297,-2.583);ctx.rotate(.41);
      ctx.fillStyle='#b12839';ctx.fillRect(-1.39,-.16,2.78,.32);
      for(const d of [-1,1])ring(.342*d,.411,.299);
      ctx.restore();spark(0,-2.117,.621);break;
    case 'fan':{
      const m=fanMotion(t);
      for(let i=-5;i<5;i++){
        const pt=(q,r)=>fanPoint(m,q,r);
        ctx.beginPath();ctx.fillStyle=i%2?'#8b1326':'#ac2639';
        for(let n=0;n<=8;n++)ctx.lineTo(...pt(i+n*.125,5.52).slice(0,2));
        for(let n=8;n>=0;n--)ctx.lineTo(...pt(i+n*.125,2.26).slice(0,2));
        ctx.closePath();ctx.fill();ctx.stroke();
      }
      ctx.lineWidth=.064;
      for(let i=-5;i<=5;i++)line(0,fanPivot,...fanPoint(m,i,2.43).slice(0,2));
      line(0,fanPivot,0,-3.65);spark(0,fanPivot,.512);break;
    }
    case 'carousel':
      for(const sign of [-1,1]){
        path(u=>{const [x,y,z]=carouselPoint(u*tau,sign*1.374,t);return [x*15.6/(15.6-z),y*15.6/(15.6-z)]});
      }
      break;
    case 'domino':
      for(const side of [-1,1])for(const edge of [-1,1]){
        const k=15.6/(15.6-side*1.747-.17*edge),y=k*(-1.115-1.207*side);
        line(-4.895*k,y,4.895*k,y);
      }break;
  }
  ctx.restore();
}
// Map preview pixels through the same sheet. In the small menu one to
// six cells per axis suffice; avoid rendering a second interactive scene.
function swatch(c,p,key){
  const image=p.img;if(!image.width||p.a<.025)return;
  const closed=p.mount.closed,curved=['fan','carousel','fir'].includes(key);
  const cols=closed?5:curved?3:1,rows=closed?4:curved?2:1;
  const dw=image.width/cols,dh=image.height/rows,layer=p.mount.offset||0;
  const sample=(i,j)=>{
    const [x,y,z]=contact(p,(i/cols-.5)*.7*p.h,(.5-j/rows)*p.h,layer);
    const mag=15.6/(15.6-z);
    return [x*mag,y*mag,i*dw,j*dh];
  };
  // In a flipped Canvas y-axis, a clockwise triangle is a front face.
  function triangle(a,b,d){
    const ex=b[0]-a[0],ey=b[1]-a[1],fx=d[0]-a[0],fy=d[1]-a[1];
    const det=ex*fy-ey*fx;
    if((closed&&det>=0)||Math.abs(det)<.00008)return;
    const sx=1/(b[2]-a[2]),sy=1/(d[3]-a[3]);
    const mx=(a[0]+b[0]+d[0])/3,my=(a[1]+b[1]+d[1])/3;
    c.save();c.beginPath();
    for(const q of [a,b,d]){
      const X=q[0]-mx,Y=q[1]-my;
      const f=.021/Math.max(.015,Math.hypot(X,Y));
      c.lineTo(q[0]+X*f,q[1]+Y*f);
    }
    c.closePath();c.clip();
    c.transform(ex*sx,ey*sx,fx*sy,fy*sy,
      a[0]-ex*sx*a[2]-fx*sy*a[3],a[1]-ey*sx*a[2]-fy*sy*a[3]);
    c.drawImage(image,0,0);c.restore();
  }
  const edge=j=>Array.from({length:cols+1},(_,i)=>sample(i,j));
  let a=edge(0);c.globalAlpha=p.a;
  for(let j=0;j<rows;j++){
    const b=edge(j+1);
    for(let i=0;i<cols;i++){
      triangle(a[i],a[i+1],b[i]);triangle(b[i+1],b[i],a[i+1]);
    }
    a=b;
  }
  c.globalAlpha=1;
}
function preview(canvas,form,t,images){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
  const scale=Math.min(w/(form.width+.27),h/8.93);
  c.setTransform(scale,0,0,-scale,w*.5,h*.5);
  const poses=images.map((img,i)=>({...pose(form,i,t),img}));
  sketch(c,form.id,poses,t,form.tone);
  for(const p of poses.sort((x,y)=>x.z-y.z))swatch(c,p,form.id);
}
export function setupShows({$,s,modal,select,texture}){
  const menu=$('formDialog'),grid=$('showGrid');
  let images=[],cards=[],scheduled=0,last=0,hover=-1;
  function paint(now){
    scheduled=0;
    if(!menu.open)return;
    if(now-last>65||s.calm){
      last=now;
      for(const {btn,canvas,form} of cards){
        const r=btn.getBoundingClientRect();
        if(r.bottom<0||r.top>innerHeight)continue;
        if(hover!==-1&&hover!==form.n&&canvas.dataset.ready)continue;
        preview(canvas,form,s.calm?form.still:now*.001,images);canvas.dataset.ready='true';
      }
    }
    if(!s.calm)scheduled=requestAnimationFrame(paint);
  }
  const schedule=()=>{if(!scheduled)scheduled=requestAnimationFrame(paint)};
  function populate(){
    images=works.map((w,i)=>{
      // The menu reuses ten small mip levels. Avoid resampling the print
      // originals hundreds of times each frame on high-density screens.
      const small=document.createElement('canvas');
      small.width=112;small.height=160;
      const img=texture(i)?.naturalWidth?texture(i):new Image();
      const scale=()=>{
        const pen=small.getContext('2d');
        pen.imageSmoothingQuality='high';pen.drawImage(img,0,0,112,160);
        for(const item of cards)delete item.canvas.dataset.ready;
        schedule();
      };
      if(img.naturalWidth)scale();else{img.onload=scale;setPreview(img,w)}
      return small;
    });
    cards=forms.map(form=>{
      const btn=document.createElement('button');btn.className='sample';btn.dataset.form=form.id;
      btn.innerHTML='<canvas width="440" height="296" aria-hidden="true"></canvas>';
      btn.setAttribute('aria-label',form.title);
      const canvas=btn.firstChild;
      btn.onpointerenter=()=>{hover=form.n};
      btn.onpointerleave=()=>{hover=-1};
      btn.onclick=()=>{menu.close();select(form.n)};
      grid.append(btn);return {btn,form,canvas};
    });
  }
  $('watchSelection').onclick=()=>{
    menu.close();select(0,true);
  };
  $('formMenu').onclick=()=>{
    if(!images.length)populate();
    modal(menu);
    for(const {btn,form} of cards)btn.setAttribute('aria-current',String(form.n===s.form));
    menu.scrollTop=0;hover=-1;
    const selected=cards[s.form].btn;
    if(selected.getBoundingClientRect().bottom>innerHeight)selected.scrollIntoView({block:'center'});
    schedule();
  };
  menu.addEventListener('scroll',schedule,{passive:true});
  menu.addEventListener('close',()=>{cancelAnimationFrame(scheduled);scheduled=0;hover=-1});
}

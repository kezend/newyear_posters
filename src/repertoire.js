import {clamp,mix,smooth} from './math.js'

import {bindSheet} from './paper-stock.js'
import {firMount,firSurface,globePose,fanPose,carouselPose} from './surfaces.js'
// All distances, including paper height, are in the same stage units.
// Width is the full space reserved for a composition on narrow screens.
const acts=[
  ['fir','Ёлка из плакатов',6.48,0,'#ffca76'],
  ['globe','Снежный шар',7.7,2,'#afd9ff'],
  ['crystal','Стеклянный шар',7.44,4,'#ffdfb1'],
  ['lights','Гирлянда',11.64,1,'#ffce75'],
  ['gift','Подарок',10.82,0,'#ffc267'],
  ['carousel','Карусель',10.3,0,'#f1c687'],
  ['fan','Веер',11.47,4,'#ffb478'],
  ['domino','Домино',10.68,4,'#c1eaff'],
];
export const forms=acts.map(([id,title,width,entry,tone],n)=>({id,title,width,entry,tone,n,still:2.9}));
export const choice=n=>((n%forms.length)+forms.length)%forms.length;
export const findForm=slug=>Math.max(0,forms.findIndex(f=>f.id===slug));
export const linkFor=n=>n?'#posters/'+forms[n].id:'#posters';
export const tau=Math.PI*2;
const {sin,cos,pow,exp}=Math;
export const sequence=[0,9,5,2,1,6,4,8,3,7];
export function drape(x,row,t){
  const u=x/5.9;
  return (row?-.35:2.64)+.81*u*u+.11*sin(t*.71+2.1*x*.3+row);
}
export const loop=x=>x-Math.floor(x);
function entryPose(e,j,t,x,y,z,h,rx,ry,rz,a){
  const delay=e===1?.16*(j%5)+.18*Math.floor(j/5):.084*j;
  const phase=clamp((t-delay)/1.73);
  const u=clamp(phase/.834);
  if(phase>=1)return {x,y,z,h,rx,ry,rz,a};
  const v=1-u,b=v*v*(1+2*u),c=sin(u*Math.PI)*b;
  a*=smooth(.01,.39,u);
  switch(e){
    case 1:{
      z+=b*(j<5?1:-1)*.39;
      const snap=1-exp(-6.1*u)*cos(6.3*u)-.041*sin(4*Math.PI*u)*b;
      y+=(1-snap)*6.91;x+=c*.24;rz+=.32*sin(7*u+j*3)*b;rx+=b*.56;
      break;
    }
    case 4:
      ry+=b*1.61*(j%2?1:-1);rx+=b*.29;z-=b*3.08;rz+=c*.113;
      break;
  }
  h*=.103+.897*smooth(.18,.969,phase);
  return {x,y,z,h,rx,ry,rz,a};
}

// Each sheet follows its own arc into the triangular arrangement. The
// adjusted bearings separate neighbouring sweeps; the bottom pair comes
// from below the third tier so the leading edges clear one another.
const bearings=[0,0,-.81,0,.162,0,-.216,-1.242,-1.188,0];
export function firPose(i,clock,t){
  const j=sequence.indexOf(i),row=Math.floor((Math.sqrt(8*j+1)-1)/2);
  const offset=j-row*(row+1)*.5-row*.5;
  const phase=clamp((t-.07-.115*j)/1.94),f=smooth(0,1,phase);
  const ease=1-pow(1-phase,2.17),a=j*2.4+.51+bearings[j]+ease*3.61;
  const r=(2.3+row*.57)*(1-f),bend=(1-f)*f;
  const swing=sin(clock*1.17+i*4.81)*.019+sin(clock*.57+i*.79)*.012;
  const flat=offset*1.57,base=firSurface(flat,0,row);
  const x=mix(flat,base[0],f)+sin(a)*r;
  const y=(2.478-1.805*row)*(.41+.59*f)+(1-f)*(sin(i*2.1-3*ease)*2.2-(j>7?1.12:0))
          +1.51*bend+.062*sin(9.1*phase)*sin(phase*Math.PI);
  const z=mix(-.14*offset*offset,base[2],f)+cos(a)*r*.83+2.6*bend;
  const rx=.014+swing*.43+(1-f)*sin(a*1.27)*.89;
  const ry=mix(offset*.15,flat/(3.15+row*.28),f)+Math.sign(i%2-.5)*(1-f)*2.21;
  const rz=sin(3.04*i)*.025+swing*.51+(1-f)*sin(a)*.62;
  return firMount({x,y:y+f*base[1],z,rx,ry,rz,h:1.54*(.78+.22*f),a:smooth(0,.55,t+.055),j},row,flat,y,f);
}

// The back row rises first. Keep separate launch slots inside the box,
// then ease each sheet outwards before it opens to its full height.
// Number of prints in a row, first lift, travel time, and the final arc.
// Portrait screens get a third row so the paper stays readable on phones.
const rows=[
  {n:4,delay:.852,flight:1.412,from:-.265,x:2.143,y:2.591,z:-.457,h:1.851},
  {n:6,delay:1.19,flight:1.202,from:.519,x:1.643,y:.381,z:.98,h:1.544}
];
const tallRows=[
  {n:3,delay:.842,flight:1.551,from:-.416,x:2.324,y:4.014,z:-.599,h:2.236},
  {n:3,delay:1.067,flight:1.366,from:.06,x:2.254,y:1.546,z:.182,h:2.072},
  {n:4,delay:1.263,flight:1.274,from:.584,x:1.777,y:-.902,z:.986,h:1.887}
];
function giftPose(j,t,entry,tall){
  const arcs=tall?tallRows:rows;
  let index=0,slot=j;
  while(slot>=arcs[index].n)slot-=arcs[index++].n;
  const row=arcs[index];
  const u=slot-(row.n-1)*.5;
  const near=row.from>.3;
  const delay=row.delay+.051*Math.abs(u)+.012*u;
  const q=clamp((entry-delay)/row.flight);
  const reach=1-pow(1-q,near?1.758:2.45),rise=1-pow(1-q,near?4.764:3.31);
  const breath=t*.839+.79*j;
  const h=row.h*(.095+.905*smooth(.061,.933,q));
  const X=u*row.x+.041*sin(breath);
  const Y=row.y-(near?.058:.113)*u*u+.055*cos(breath);
  const Z=row.z-(near?.145:.19)*u*u;
  const x=mix((tall?1.72:1.42)+u*(near?.322:.437),X,reach);
  const y=mix(tall?-3.633:-1.972,Y,rise)+.248*sin(Math.PI*q)*(1-q);
  const z=mix(row.from,Z+.099*sin(breath),reach);
  const sail=sin(q*Math.PI)*(1-q);
  const rx=-.058+.071*cos(breath*.811)-.264*sail;
  const ry=-.116*u+.12*sin(breath)+.511*sail*Math.sign(u);
  const rz=-u*((near?.104:.16)+.192*sail)+.034*sin(1.26*breath);
  return bindSheet('gift',{x,y,z,h,rx,ry,rz,a:smooth(0,.103,q)},j,t);
}

// Card positions are shared by the live scene, interactive thumbnails and
// the Canvas fallback. Phase t is frozen while a visitor examines a print.
export function pose(form,i,t,entry=Infinity,tall=false){
  const j=sequence.indexOf(i),row=Math.floor(j/5),col=j%5,side=row?1:-1;
  let x=0,y=0,z=0,h=1.43,rx=0,ry=0,rz=0,a=1;
  const f=t*.64+j*2.37;
  switch(form.id){
    case 'fir':return firPose(i,t,entry);
    case 'globe':case 'crystal':return globePose(form.id,j,t,entry);
    case 'lights':{
      const knot=(col-2)*2.11+(row?.22:-.22);
      const sway=.093*sin(t*1.65+1.15*col-.63*row);
      x=knot+.99*sin(sway);y=drape(knot,row,t)-1.166*cos(sway);z=.16*cos(f)+.26;
      h=1.891;ry=.162*cos(f);rz=sway;break;
    }
    case 'gift':return giftPose(j,t,entry,tall);
    case 'carousel':return carouselPose(j,t,entry);
    case 'fan':return fanPose(j,t,entry);
    case 'domino':{
      const q=loop(t*.139+j*.058);
      const lean=smooth(.07,.32,q)*smooth(0,.284,.789-q);
      x=(col-2)*1.866;rx=-lean*1.385;ry=-.17+.14*cos(f);
      z=side*1.747-.927*sin(rx);
      y=-1.07-1.207*side+.927*cos(rx);h=1.86;
      break;
    }
  }
  return bindSheet(form.id,entryPose(form.entry,j,entry,x,y,z,h,rx,ry,rz,a),j,t);
}

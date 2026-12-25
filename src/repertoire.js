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
  ['gift','Подарок',10.82,7,'#ffc267'],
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
  const delay=e===7?.35+(j%5)*.059+(j<5?0:.199):e===1?.16*(j%5)+.18*Math.floor(j/5):.084*j;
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
    case 7:{
      x*=1-b;y=mix(y,-2.69,b)+1.036*c;z=mix(z,-.411,b)+1.67*c;
      rz+=(j%5-2)*c*.511;ry+=b*1.32;h*=1-.61*b;break;
    }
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

// Card positions are shared by the live scene, interactive thumbnails and
// the Canvas fallback. Phase t is frozen while a visitor examines a print.
export function pose(form,i,t,entry=Infinity){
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
    case 'gift':{
      const f=t*.76+j*2.831,u=col-2;
      x=u*1.981+side*.178+.136*sin(f);
      y=(row?-.59:1.963)+.284*cos(u*1.477+t*.892+row);
      z=.57+.516*cos(u*1.67+t*.611);rz=.119*sin(f*.88);ry=.171*sin(f);h=1.688;break;
    }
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

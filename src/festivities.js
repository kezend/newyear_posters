import {mix,smooth} from './math.js'
import {group} from './miniature.js'
import {gold,white} from './radiance.js'
import {loop,tau} from './repertoire.js'
import {wrapGift} from './wrapping.js'

const {sin,cos,exp,PI}=Math;

export function gift(parent){
  const body=group(parent),lid=group(parent);
  const unseal={value:0};
  wrapGift(body,lid,unseal);
  return {body,lid,unseal};
}

export function placeGift(o,t,entry){
  // Both shells share a rigid transform until the skirt has left the rim.
  // Only the framing changes scale, never the lid relative to its base.
  const lifted=smooth(.23,.69,entry);
  const slide=smooth(.48,1.38,entry);
  const turn=smooth(.65,1.55,entry);
  const pullBack=smooth(.19,.94,entry);
  const drop=smooth(.901,1.589,entry);
  const settle=Math.min(3,Math.max(0,entry-1.589));
  const bounce=.106*Math.abs(sin(settle*13.6))*exp(-5.5*settle);
  const breathe=.022*sin(t*.83)*smooth(2.5,3.9,entry);
  const scale=1.71-.71*pullBack;
  const dx=o.tall?.30:0,dy=o.tall?-1.661:0;
  const x=mix(0,1.435+dx,pullBack),y=mix(-.51,-2.435+dy,pullBack);
  const tilt=.30-.105*pullBack,yaw=-.496+.146*pullBack;
  o.body.scale.setScalar(scale);
  o.body.position.set(x,y+breathe,0);
  o.body.rotation.set(tilt,yaw,0,'XYZ');
  const step=scale*(.875+.845*lifted);
  o.lid.scale.setScalar(scale);
  o.lid.position.set(
    mix(x,-2.307+dx,slide),
    mix(y+cos(tilt)*step+.594*sin(PI*slide),-2.181+dy,drop)+bounce+breathe,
    sin(tilt)*step+.75*sin(slide*PI)+.787*sin(drop*PI)+.078*slide
  );
  o.lid.rotation.set(mix(tilt,1.214,turn)-.212*sin(PI*turn)+bounce*.32,
    mix(yaw,.233,turn)+.115*sin(PI*slide),
    .063*turn+.233*sin(PI*slide)-.43*bounce,'XYZ');
  o.unseal.value=smooth(.26,.67,entry);
  return step;
}

export function openGift(b,o,t,entry){
  const step=placeGift(o,t,entry);
  const {x,y}=o.body.position;
  if(entry<=.38)return;
  const origin=[x,y+step*.475,.22];
  const shine=smooth(.38,.97,entry);
  const flash=exp(-Math.pow((entry-.883)*4.6,2));
  b.dot(origin,3.6,gold,.235*shine+.57*flash);
  b.burst([x,y+.855,.173],entry-.786,1.823,gold,4,110);
  // Dust rises through the opening, with depth on both sides of the prints.
  const warm=[1,.819,.51];
  for(let i=0;i<248;i++){
    const u=loop(t*(.169+.211*b.seed[499+i])+b.seed[i]);
    const alpha=smooth(.39,1.07,entry-u*.97);
    if(!alpha)continue;
    const a=tau*b.seed[i+921]+.351*t+1.73*u;
    const r=(.28+.82*b.seed[i+1172])*(.97+(o.tall?2.61:3.79)*u);
    const at=[x*(1-u)+sin(a)*r,y+.678+(o.tall?7.83:4.813)*u,cos(a)*(.59+.79*u)];
    const power=alpha*(.45+.49*sin(PI*u))*(1-smooth(.59,1,u))*(.672+.306*sin(3.81*t+i));
    const size=.049+.089*b.seed[750+i];
    if(i%19===0)b.jewel(at,size*1.54,warm,power);
    else b.dot(at,size,i%4?gold:white,power);
  }
  // Broad, overlapping pools illuminate the recess without a row of bulbs.
  for(let i=-8;i<=8;i++){
    const k=i/8;
    const at=[x+1.05*k,y+.687+.063*sin(1.52*t+5*k),.22+.353*k];
    b.dot(at,1.145+.508*flash,warm,(.061+.066*flash)*(1-.79*k*k)*shine,-1);
  }
}

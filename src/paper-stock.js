import {paper} from './surfaces.js'
const {sin,cos}=Math;
export function bindSheet(key,p,j,t){
  const phase=t*.81+j*2.4;
  switch(key){
    case 'lights':
      p.ry+=.303*sin(.77*t+j*1.93);p.rx+=.116*cos(phase);
      return paper(p,.302+.103*sin(phase),-.16,.22*cos(phase),.009,1,.33,true);
    case 'gift':
      p.ry+=.433*sin(phase);p.rx+=.245*cos(phase);
      return paper(p,.294,-.29,.45*sin(phase),.033,1,.16,false);
    case 'domino':return paper(p,.015,0,0,0,3,.49,true);
  }
  return p;
}

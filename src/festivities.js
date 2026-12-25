import {brass} from './ornaments.js'
import {smooth} from './math.js'
import {metal} from './glasshouse.js'
import {batch,group,box,ball,ribbon,loopWire,ruby} from './miniature.js'
import {gold,pink} from './radiance.js'
import {loop,tau} from './repertoire.js'
const {sin,cos,PI}=Math;
function bow(parent){
  const g=group(parent,0,0,0);
  const silk=ruby();
  for(const s of [-1,1]){
    // A folded strip, with a narrow brass selvedge and a proper return
    // through the knot, keeps its thickness in profile.
    const loop=[[.12,.09,.11],[1.55,1.45,.29],[3.99,2.224,-.12],[4.68,1.523,-.13],[4.45,.25,-.01],
       [3.736,-.694,.275],[2.62,-.493,.379],[1.67,-.116,.107],[.113,-.011,-.009]];
    ribbon(g,loop.map(([x,y,z])=>[s*x,y,z]),.79,silk,u=>s*(.211+2.94*u-.27*sin(u*6.28)),true);
    const tip=[[.061,-.118,-.35],[1.227,-1.273,-.174],[2.558,-2.787,.074],[3.746,-2.886,-.29],[4.43,-3.379,-.62]];
    ribbon(g,tip.map(([x,y,z])=>[x*s,y,z]),.581,silk,u=>s*(.05+1.24*sin(u*4.078)),true);
  }
  ball(g,[0,0,.416],[.696,.824,.642],silk,45);
  for(const d of [-.34,.34])loopWire(g,[d,0,.416],.671,.023).rotation.y=PI*.5;
  batch(g);
  g.scale.setScalar(.242);
  return g;
}
export function gift(parent){
  const body=group(parent,0,-2.824,0);
  const lid=group(parent,0,-2.071,-.37);
  const velvet=ruby(),dark=metal([.327,.016,.038],.27,.13);
  box(body,[0,-.487,0],3.057,.14,2.147,dark);
  for(const s of [-1,1]){
    box(body,[s*1.469,.013,0],.124,1.15,2.125,velvet);
    box(body,[s*1.541,.013,0],.037,1.163,.461);
    box(body,[0,.014,s*1.021],3.044,1.15,.096,velvet);
    box(body,[0,.018,s*1.08],.462,1.166,.029);
    box(body,[0,.52,s*1.071],3.04,.043,.04);
    box(body,[0,-.453,s*1.071],3.04,.024,.04);
    for(let i=0;i<7;i++)for(const x of [-1,1])ball(body,[x*(.37+i*.166),.394,s*1.079],.021,brass,9);
  }
  box(lid,[0,0,0],3.213,.361,2.276,velvet);
  box(lid,[0,-.164,0],3.23,.047,2.293);
  box(lid,[0,.022,0],3.234,.36,.483);
  box(lid,[0,.022,0],.49,.365,2.304);
  box(body,[0,.278,0],2.819,.087,1.954,metal([.197,.017,.018],.07));
  const knot=bow(lid);knot.position.set(0,.398,0);
  batch(body);batch(lid);
  return {body,lid};
}
export function openGift(b,o,t,entry){
  const p=smooth(.142,1.421,entry);
  o.body.rotation.set(-.092,.101+.095*sin(.719*t),.022);
  o.lid.position.set(-3.253*p,-2.014+1.165*sin(PI*p)-.761*p,-.318+.238*p);
  o.lid.rotation.set(.13+.071*p,.099-.44*p,.417*p);
  o.lid.scale.setScalar(1-.24*p);
  b.burst([0,-1.94,.019],entry-.46,2.198,gold,4,273);
  for(let i=0;i<419;i++){
    const u=loop(t*(.141+.163*b.seed[499+i])+b.seed[i]);
    const a=tau*b.seed[i+921]+.941*t;
    const r=.883+u*(2.49+1.75*b.seed[i+1172]);
    b.dot([sin(a)*r,-2.49+5.919*u,cos(a)*.41],.034+.098*b.seed[750+i],i%4?gold:pink,sin(PI*u)*.887,i%12?0:1);
  }
  b.jewel([0,-2.302,.524],1.195,gold,.69+.199*sin(2.24*t));
}

// Coordinates here are in stage units. A mount describes the actual support
// of a print. Both its visible mesh and its ray tests use this one surface.
import {smooth,clamp,mix} from './math.js'
const {sin,cos,PI,abs,sqrt}=Math;
const tau=2*PI;
export const globeRadius=3.219, globeCenter=.361, crystalRadius=3.132, crystalCenter=-.295;
export const globeKey=key=>key==='globe'||key==='crystal';
const sliver=.012;
export function frame(p){
  const a=cos(p.rx),b=sin(p.rx),c=cos(p.ry),d=sin(p.ry),e=cos(p.rz),f=sin(p.rz);
  return [[c*e+d*b*f,a*f,-d*e+c*b*f],[-c*f+d*b*e,a*e,d*f+c*b*e],[d*a,-b,c*a]];
}
export function contact(p,x=0,y=0,z=0){
  const [r,u,n]=frame(p),q=p.mount?.at(x,y)||[x,y,0];
  return [p.x,p.y,p.z].map((v,i)=>v+r[i]*q[0]+u[i]*q[1]+n[i]*(q[2]+z));
}
const mount=(p,at,finish=1,edge=.18,lock=true,closed=false)=>{
  p.mount={at,finish,edge,lock,closed};return p;
};
// Express a sample of a continuous stage surface in the print's local basis.
// Keep the transform invertible so continued labels and pickup work normally.
export function conform(p,fn,finish=1,edge=.16){
  const basis=frame(p);
  return mount(p,(x,y)=>{
    const pos=fn(x,y),dx=pos[0]-p.x,dy=pos[1]-p.y,dz=pos[2]-p.z;
    const dot=r=>r[0]*dx+r[1]*dy+r[2]*dz;
    return [dot(basis[0]),dot(basis[1]),dot(basis[2])];
  },finish,edge);
}
// Latitude and longitude span the entire printed sheet. The centre is on the
// emulsion just below the outside glass. No vertex is in a tangent plane.
export function spherePatch(p,radius,lat=0,width=1){
  const ca=cos(lat),sa=sin(lat),sx=width/(radius*ca);
  mount(p,(x,y)=>{
    const b=x*sx,c=lat+y/radius,r=radius*cos(c);
    const z=r*cos(b),h=radius*sin(c);
    return [r*sin(b),h*ca-z*sa,z*ca+h*sa-radius];
  },2,.64,true,true);
  p.mount.sphere={radius,radiansPerUnit:sx,ca,sa,lat};
  return p;
}
export function globePose(key,j,t,entry){
  const toy=key==='crystal',lower=j>=5;
  const r=(toy?crystalRadius:globeRadius)-sliver,cy=toy?crystalCenter:globeCenter;
  const intro=smooth(0,1.56,entry);
  const slot=j===8?9:j===9?8:j;
  const orbit=(slot%5+(lower?.5:0))*tau/5;
  const az=orbit+(toy?-.095:.079)*t+(toy?-.028:.067)+(1-intro)*1.04;
  // A staggered second band leaves continuous channels for swirls of snow.
  const lat=toy?(lower?-.537:.537)+.103*sin(orbit):lower?-.447:.533;
  const a=smooth(.025,.79,entry);
  const h=(toy?2.915:2.92)*(.23+.77*smooth(.015,1.16,entry));
  const p={x:r*cos(lat)*sin(az),y:cy+r*sin(lat),z:r*cos(lat)*cos(az),h,
    rx:-lat,ry:az,rz:0,a,j};
  return spherePatch(p,r,lat,1.091);
}
// Softly rolled print stock. The middle line is held at the original pin,
// the two edges bend independently as the wind travels through the paper.
export function paper(p,turn=.23,bow=.03,twist=0,wave=0,finish=1,edge=.155,lock=false){
  const h=p.h,k=turn/(h*.35);
  return mount(p,(x,y)=>{
    const a=x*k,q=y/h,u=x/h;
    const ripple=wave*h*(sin(5.2*q+1.91*u)-sin(5.2*q)*.48);
    return [abs(k)<.001?x:sin(a)/k,y+(bow*.19)*x*u,
      (abs(k)<.001?0:(cos(a)-1)/k)+h*(bow*q*q+twist*u*q)+ripple];
  },finish,edge,lock);
}
export function firSurface(x,y,row){
  const r=3.15+.28*row,a=x/r;
  return [r*sin(a),y-.067*(1-cos(1.32*a)),r*(cos(a)-1)];
}
export function firMount(p,row,x,restY,weight){
  const r=3.15+row*.28;
  return mount(p,(x,y)=>{
    const alpha=x/r;
    return [mix(x,r*sin(alpha),weight),y-.067*weight*(cos(p.ry*1.32)-cos((p.ry+alpha)*1.32)),
      (r*(cos(alpha)-1)-.066*y*y)*weight];
  },1,.42);
}
// The fan is a pleated silk annulus with alternating crests and valleys.
// The ribs, fabric, gilt trim and all ten prints share the same function.
export const fanPivot=-2.16;
export function fanMotion(t,e=Infinity){
  const u=smooth(.025,2.73,e);
  const spread=mix(.032,.284+.026*sin(.67*t),u)+.014*sin(u*PI*3)*sin(u*PI);
  const slope=.096+.098*cos(t*.486)+.218*(1-u);
  return {spread,slope,fold:.132+.105*(1-u)+.042*(.5-.5*sin(.67*t)),u};
}
export function fanPoint(m,q,r,ahead=0){
  const a=q*m.spread;
  const fold=1-4*abs(q-Math.round(q));
  const z=(r/5.45)*(m.fold*fold+.292*cos(a*1.7)-.074)+ahead;
  const x=r*sin(a);
  return [x*cos(m.slope)+z*sin(m.slope),fanPivot+r*cos(a),z*cos(m.slope)-x*sin(m.slope)];
}
export function fanPose(j,t,e){
  const m=fanMotion(t,e),q=j-4.5,r=4.363,h=1.817;
  const [x,y,z]=fanPoint(m,q,r,.022);
  const p={x,y,z,h,rx:0,ry:m.slope,rz:-q*m.spread,a:smooth(.046,.394,e),j};
  return conform(p,(x,y)=>fanPoint(m,q+.887*x/(h*.7),r+y,.022),3,.87);
}
// A hanging strip is a ruled surface: at each abscissa its cross section
// rotates around the moving spine. Borders and prints sample the same spine.
export function carouselPoint(a,v,t){
  return [3.932*sin(a),.87*cos(a)+.42*sin(a+.06)+.25*sin(a*2-.38*t)+v,3.79*cos(a)];
}
export function carouselPose(j,t,e){
  const angle=tau*j/10+t*.264+.892*(1-smooth(0,1.68,e));
  const [x,y,z]=carouselPoint(angle,0,t);
  const h=2.28*(.26+.74*smooth(.07,1.35,e));
  const p={x,y,z,h,rx:0,ry:angle,rz:0,j,a:smooth(.035,.739,e)};
  return conform(p,(x,y)=>carouselPoint(angle+x/3.85,y,t),2,.83);
}

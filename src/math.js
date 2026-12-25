export const idx=i=>((i%10)+10)%10;
export const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
export const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi));
export const mix=(x,y,t)=>x+(y-x)*t;
export function smooth(a,b,v){
  const t=clamp((v-a)/(b-a));return t*t*(3-2*t);
}
export const fmt=i=>String(i).padStart(2,'0');
export const approach=(a,b,rate,dt)=>mix(a,b,1-Math.exp(-dt*rate));
export const rest=()=>({x:0,v:0});
export function spring(p,target,frequency,dt,damping=.65) {
  const count=Math.ceil(dt/.012);
  for(let n=0;n<count;n++) {
    p.v+=(frequency*frequency*(target-p.x)-2*frequency*damping*p.v)*dt/count;
    p.x+=p.v*dt/count;
  }
  return p.x;
}
export function screen(w,h,lens,fov=1) {
  const aspect=w/h;
  const short=1-smooth(390,670,h);
  const f=(.414+.184*smooth(.425,1.22,aspect)+.06*(1-smooth(.51,.84,aspect))+.028*smooth(.41,.76,aspect)+Math.max(0,aspect-1.61)*.235)*fov;
  return {w,h,aspect,f,horizon:.46-.017*short,
          k:.112-.156*lens,j:.33-.37*lens};
}
// Cylindrical wide-angle view and its matching inverse for picking.
export function project(p,m){
  if(m.stage){
    const d=Math.max(.001,-p.z),f=m.f*m.h/d;
    return {x:m.w*.5+p.x*f,y:m.h*.5-p.y*f,d,a:Math.atan2(p.x,-p.z)};
  }
  const d=Math.max(.001,Math.hypot(p.x,p.z)),a=Math.atan2(p.x,-p.z);
  return {x:m.w*.5+m.h*m.f*a*(1+m.k*a*a),y:m.h*(m.horizon-m.f*p.y/d*(1+m.j*a*a)),a,d};
}
export function ray(x,y,m) {
  if(m.stage)return {x:(x-m.w*.5)/(m.f*m.h),y:(m.h*.5-y)/(m.f*m.h),z:-1};
  const u=(x-m.w*.5)/(m.h*m.f);
  let a=u;
  for(let i=0;i<6;i++)a=clamp(a-(a+m.k*a*a*a-u)/Math.max(.24,1+3*m.k*a*a),-2.37,2.37);
  return {x:Math.sin(a),y:(m.horizon-y/m.h)/(m.f*(1+m.j*a*a)),z:-Math.cos(a)};
}

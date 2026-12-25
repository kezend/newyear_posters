import * as T from 'three'
import {placeGift} from './festivities.js'
import {v} from './ornaments.js'

// The small selection tile and the Canvas renderer use the same hinge-free
// motion as the WebGL scene. Paint just the visible facets at this scale.
const rig={body:new T.Group(),lid:new T.Group(),unseal:{value:0}};
const view=new T.Matrix4().makeTranslation(0,0,-15.6);
export function giftPreview(ctx,t,entry=4,eye=view,focal=15.6,tall=false){
  rig.tall=tall;
  placeGift(rig,t,entry);
  ctx.save();
  const paint=(corners,color,trim)=>{
    ctx.beginPath();
    for(const a of corners)ctx.lineTo(a.x,a.y);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
    if(trim){ctx.strokeStyle=trim;ctx.stroke()}
  };
  const gradient=(a,b,colors)=>{
    const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
    colors.forEach((k,i)=>g.addColorStop(i/(colors.length-1),k));
    return g;
  };
  const gold=['#95501b','#ffe2a1','#c58a3c','#ffe9ac','#9a5118'];
  const faces=[rig.body,rig.lid].map(part=>{
    part.updateMatrix();
    const m=new T.Matrix4().multiplyMatrices(eye,part.matrix);
    return {part,m,z:m.elements[14]};
  });
  if(entry<1.17)faces[1].z=faces[0].z+1;
  for(const {part,m} of faces.sort((a,b)=>a.z-b.z)){
    const lid=part===rig.lid;
    const x=lid?1.625:1.51,h=lid?.233:.757,z=lid?1.125:1.01;
    const project=(x,y,z)=>{
      const s=v(x,y,z).applyMatrix4(m);
      return s.multiplyScalar(-focal/s.z);
    };
    const visible=(x,y,z)=>{
      const c=v(x,y,z).applyMatrix4(m);
      return c.dot(v(x,y,z).transformDirection(m))<0;
    };
    ctx.lineJoin='round';ctx.lineWidth=.017*part.scale.x;
    for(const d of [1,-1])for(const side of [false,true]){
      const a=side?z:x;
      if(!visible(side?d*x:0,0,side?0:d*z))continue;
      const pt=(u,w)=>side?project(d*x,w,u):project(u,w,d*z);
      const face=(w,H)=>[pt(-w,H),pt(w,H),pt(w,-H),pt(-w,-H)];
      const red=side?['#ac101d','#59041a']:['#dc2038','#850422'];
      paint(face(a,h),gradient(pt(-a,h),pt(a,-h),red),'#c43135');
      paint(face(.23,h),gradient(pt(-.23,0),pt(.23,0),gold));
    }
    for(const d of [1,-1]){
      if(!visible(0,d*h,0))continue;
      const pt=(u,w,y=h)=>project(u,d*y,w);
      const face=(a,b)=>[pt(-a,-b),pt(a,-b),pt(a,b),pt(-a,b)];
      if(lid?d<0:d>0){
        const c=pt(0,0),r=2*part.scale.x;
        const lining=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,r);
        lining.addColorStop(0,lid?'#881828':'#ffd794');
        lining.addColorStop(.46,lid?'#561022':'#cb461b');lining.addColorStop(1,'#4a0010');
        paint(face(x,z),lining,'#ffe0a0');
        continue;
      }
      paint(face(x,z),gradient(pt(-x,-z),pt(x,z),['#fb2932','#9f0922']),'#fe9352');
      paint(face(x,.22),gradient(pt(0,-.22),pt(0,.22),gold));
      paint(face(.22,z),gradient(pt(-.22,0),pt(.22,0),gold));
      if(!lid)continue;
      for(const sign of [-1,1]){
        const fold=(u,y,z)=>pt(sign*u,z,y);
        const cloth=gradient(fold(.06,.54,0),fold(1.17,.62,-.14),gold);
        paint([fold(.09,.452,.1),fold(1.37,.137,1.24),fold(1.18,.226,1.19),fold(.96,.114,1.34),fold(-.11,.369,.15)],cloth,'#f9cd89');
        const loop=[fold(.01,.51,0),fold(.87,.867,-.356),fold(1.19,.749,-.246),
          fold(1.247,.539,.192),fold(.88,.386,.316),fold(.49,.413,.232)];
        paint(loop,cloth,'#fff0b8');
        paint([fold(.124,.491,.012),fold(.974,.568,.056),fold(1.132,.507,.21),fold(.831,.439,.263)],
             '#9b5f24','#ffe3a1');
      }
      const knot=[pt(-.16,-.22,.675),pt(.16,-.22,.675),pt(.154,.24,.664),pt(-.16,.24,.664)];
      paint(knot,gradient(knot[0],knot[1],gold),'#ffe5a3');
    }
  }
  ctx.restore();
}

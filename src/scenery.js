import {tau,drape,loop,sequence as jToI} from './repertoire.js'
import {gold,snow,white,mint,pink,blue} from './radiance.js'
import {foldingFan,openFan} from './folds.js'
import {contact,carouselPoint} from './surfaces.js'
import {gift,openGift} from './festivities.js'
const {sin,abs}=Math;
export function scenery(root,key){
  if(key==='gift')return gift(root);
  if(key==='fan')return foldingFan(root);
  return {};
}
export function animate(key,b,o,cards,t,entry,sinceTap){
  if(sinceTap<1.9){
    const pos=[0,.026,.0];
    b.burst(pos,sinceTap,3.217,snow,5,267);
    b.burst(pos,sinceTap-.076,1.97,gold,37,137);
  }
  switch(key){
    case 'gift':openGift(b,o,t,entry);break;
    case 'lights':{
      for(let row=0;row<2;row++){
        const path=x=>[x,drape(x,row,t),.092];
        b.path(u=>path((u-.5)*11.8),118,gold,.571,.068);
        for(let k=0;k<68;k++){
          const x=(k/67-.5)*11.8,p=path(x);
          const tint=[gold,snow,gold,pink,mint][k%5];
          const l=.75+.219*sin(1.56*t-.451*k+row)+.18*sin(2.81*t+.417*k);
          const endpoint=[p[0]+.038*sin(k),p[1]-.07-.071*b.seed[k],p[2]];
          b.line(p,endpoint,gold,.79);
          b.jewel(endpoint,(k%5===0?.34:.183)*(.78+.39*b.seed[k]),tint,l);
        }
      }
      for(const [j,i] of jToI.entries()){
        const p=cards[i],row=j>=5?1:0;
        const x=(j%5-2)*2.11+(row?.22:-.22);
        const a=[x,drape(x,row,t),.093];
        const k=contact(p,0,.489*p.h,.01);
        b.line(a,k,gold,.94);
        b.line(contact(p,-.061,.49*p.h,.012),contact(p,.061,.49*p.h,.012),gold,1.2);
        b.line(k,contact(p,0,.455*p.h,.013),gold,1.12);
        b.jewel(k,.165,gold,.96);
      }
      break;
    }
    case 'carousel':{
      const path=(u,side)=>carouselPoint(u*tau,side*1.374,t);
      for(const p of cards){
        for(const sign of [-1,1]){
          const pole=carouselPoint(p.ry+.5*tau/10,sign*1.374,t);
          if(sign>0)b.line(pole,carouselPoint(p.ry+.5*tau/10,-1.374,t),gold,.299);
          b.jewel(pole,.154,gold,.879);
          for(const corner of [-1,1]){
            const a=p.ry+corner*.278*p.h/3.85;
            const bridge=carouselPoint(a,sign*1.374,t),eye=contact(p,corner*.278*p.h,sign*.49*p.h,.009);
            b.line(bridge,eye,gold,.795);
            b.jewel(eye,.108,gold,.83);
          }
          b.path(u=>contact(p,(u-.5)*p.h*.7,.505*p.h*sign,.003),22,gold,.79,.061);
        }
      }
      for(const side of [1,-1]){
        b.path(u=>path(u,side),236,gold,.623,.048);
        b.path(u=>{const p=path(u,side);p[1]+=side*.056;return p},236,gold,.273);
        b.run(u=>path(u,side),t*.081*side,.062,gold,.269,.86);
        for(let i=0;i<91;i++){
          const f=loop(i/91+t*.038);
          b.dot(path(f,side),.142,white,.66);
        }
      }
      break;
    }
    case 'fan':openFan(o,b,t,entry);break;
    case 'domino':{
      for(const k of [-1,1]){
        const y=-1.07-1.207*k,z=k*1.747;
        for(const sign of [-1,1]){
          const path=u=>[(u-.5)*9.79,y-.045,z+.17*sign];
          b.path(path,74,blue,.45,.084);
          b.run(path,1-loop(t*.412),.11,snow,.33);
        }
        for(let j=0;j<5;j++){
          const p=cards[jToI[k<0?j:5+j]];
          b.dot([p.x,y+.011,z],.87,blue,.109+.44*abs(sin(p.rx)),-1);
        }
      }
      break;
    }
  }
}

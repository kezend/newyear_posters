import {globeKey} from './surfaces.js'
import {giftPreview} from './gift-preview.js'
import {sketch} from './show-menu.js'
import {eyeX,eyeY} from './suspension.js'
import * as T from 'three'
import {trunkSections} from './decoration.js'
import {clamp} from './math.js'

// Low-power fallback: project the same individual needles into a cached
// offscreen layer, refreshing it when the camera or the tree moves.
export class RasterTree{
  constructor(){
    this.back=document.createElement('canvas');
    this.light=document.createElement('canvas');this.light.width=this.light.height=96;
    const ctx=this.light.getContext('2d');
    const g=ctx.createRadialGradient(48,48,0,48,48,48);
    for(const [a,c] of [[0,'#fffef4'],[.05,'#fffece'],[.11,'#ffdf84e3'],[.23,'#ffb23868'],[.64,'#ff990d1d'],[1,'#ed720000']])g.addColorStop(a,c);
    ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
    this.colors=[];
    for(let t=0;t<6;t++)for(let j=0;j<11;j++){
      const light=t*.14;
      const shade=j*.093;
      this.colors.push('rgb('+[12+58*shade+180*light,24+98*shade+114*light,17+60*shade+31*light].map(Math.round).join(',')+')');
    }
  }
  foliage(g,s,matrix,scale){
    const v=g.stage.visible;
    const {roots:r,axes:a,tints:b,stats}=v.greenery;
    const m=g.metrics,c=g.camera,e=matrix.elements;
    const key=[s.w,s.h,s.stamp,Math.round(s.yaw*100),Math.round(c.position.y*32),Math.round(c.position.x*32),Math.round(c.position.z*32),Math.round(m.f*43),Math.round(s.panX*66),Math.round(s.pitch*62),Math.round(v.value*5)].join('|');
    if(key===this.key)return;
    this.key=key;
    if(this.back.width!==Math.round(m.w*scale)||this.back.height!==Math.round(m.h*scale)){
      this.back.width=Math.round(m.w*scale);this.back.height=Math.round(m.h*scale);
    }
    const ctx=this.back.getContext('2d');
    ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,m.w,m.h);
    const cx=m.w*.5,cy=m.h*.5,l=m.h*m.f;
    const eye=new T.Vector3();
    const project=p=>{
      eye.copy(p).applyMatrix4(matrix);
      return [cx-l*eye.x/eye.z,cy+l*eye.y/eye.z,-eye.z];
    };
    const cuts=66;
    for(let i=0;i<cuts;i++){
      const az=s.yaw+(i/cuts-.5)*Math.PI;
      ctx.beginPath();
      for(let j=0;j<=18;j++){
        const [x,y]=project(trunkSections(-3.855+j*.39,az));
        ctx.lineTo(x,y);
      }
      ctx.lineWidth=Math.max(1.1,.018*l/c.position.z);
      const b=.45+.3*Math.sin(i*.73)+.12*Math.cos(i*5.3);
      ctx.strokeStyle='rgb('+[53+55*b,29+40*b,17+19*b].map(Math.round)+')';
      ctx.stroke();
    }
    const parts=Array.from({length:this.colors.length},()=>new Path2D());
    for(let i=0;i<stats.needles*4;i+=4){
      const depth=-(e[2]*r[i]+e[6]*r[i+1]+e[10]*r[i+2]+e[14]);
      if(depth>c.position.z+.23)continue;
      const z=l/depth;
      const x=cx+z*(e[0]*r[i]+e[4]*r[i+1]+e[8]*r[i+2]+e[12]);
      const y=cy-z*(e[1]*r[i]+e[5]*r[i+1]+e[9]*r[i+2]+e[13]);
      if(x<-70||x>s.w+70||y<-70||y>s.h+70)continue;
      const dx=z*(e[0]*a[i]+e[4]*a[i+1]+e[8]*a[i+2]);
      const dy=-z*(e[1]*a[i]+e[5]*a[i+1]+e[9]*a[i+2]);
      const norm=Math.hypot(dx,dy);
      if(norm<.08)continue;
      const t=Math.floor(clamp(b[i+1]/255*v.value)*5.999);
      const j=Math.floor(clamp(b[i]/255*(.72+b[i+3]/710)*(.77-.27*dy/norm))*10);
      const stroke=parts[j+11*t];stroke.moveTo(x,y);stroke.lineTo(x+dx,y+dy);
    }
    ctx.lineWidth=clamp(s.h*.00189*m.f/1.5,1,6);
    for(const [i,batch] of parts.entries()){ctx.strokeStyle=this.colors[i];ctx.stroke(batch)}
    const tinsel=v.decor.track;
    const metals=['#c0af91','#fff6dd','#958266','#e7c38f','#836f48','#f5ebc9'];
    const foil=metals.map(()=>new Path2D());
    for(let i=0;i<tinsel.length;i++){
      const [x,y,z]=project(tinsel[i]);if(z>c.position.z)continue;
      const length=l*.109/z;
      for(let k=0;k<8;k++){
        const a=i*7.46+k*2.26,w=(.6+.36*Math.sin(a*4.5))*length;
        const line=foil[(i*7+k*17)%foil.length];
        line.moveTo(x,y);line.lineTo(x+w*Math.sin(a),y+w*Math.cos(a));
      }
    }
    ctx.lineWidth=Math.max(.86,.012*l/c.position.z);
    for(const [i,path] of foil.entries()){ctx.strokeStyle=metals[i];ctx.stroke(path)}
    for(const piece of v.decor.pieces){
      const [x,y,d]=project(piece.at);if(d>c.position.z)continue;
      const [x1,y1]=project(piece.end),r=l*piece.r/d;
      ctx.lineWidth=Math.max(.7,r*.051);ctx.strokeStyle='#b4893c';
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x,y);ctx.stroke();
      ctx.save();ctx.translate(x,y);ctx.scale(r,l*piece.height/d);
      const gradient=ctx.createRadialGradient(-.34,-.46,0,.14,.22,1.27);
      const palette=[['#ffcfa3','#db2634','#580414','#e0454a'],['#fff4c5','#d4943b','#564220','#ffd685'],['#fffdf7','#bbbcb6','#514936','#f1e6d9']][piece.kind];
      for(const [j,t] of [0,.18,.65,1].entries())gradient.addColorStop(t,palette[j]);
      ctx.fillStyle=gradient;
      ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff9e0';
      ctx.beginPath();ctx.arc(-.32,-.43,.12,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }
  }
  render(ctx,g,s,scale){
    if(s.inspect>.87)return;
    const stage=g.stage,v=stage.visible;
    const matrix=new T.Matrix4().multiplyMatrices(g.camera.matrixWorldInverse,stage.root.matrixWorld);
    const m=g.metrics;
    ctx.save();ctx.globalAlpha=1.-s.inspect;
    if(v.show){
      const px=m.f*m.h/g.camera.position.z;
      ctx.translate(.5*m.w-px*g.camera.position.x,.5*m.h+px*g.camera.position.y);
      const key=v.form.id;
      if(key==='gift'){
        ctx.translate(g.camera.position.x*px,-g.camera.position.y*px);
        ctx.scale(px,-px);
        giftPreview(ctx,s.calm?v.form.still:v.t,v.entry,matrix,g.camera.position.z,v.objects.tall);
        ctx.restore();return;
      }
      if(globeKey(key)){
        // A glass shell keeps its circular silhouette at any azimuth.
        const pitch=stage.root.rotation.x,cy=key==='globe'?.361:-.295;
        const z=g.camera.position.z-cy*Math.sin(pitch);
        const k=m.f*m.h/z,mag=1/Math.sqrt(1-10.36/(z*z));
        ctx.translate(0,cy*(k-px*Math.cos(pitch)));
        ctx.scale(k*mag,-k*mag);
      }else ctx.scale(px*Math.cos(stage.angle),-px*Math.cos(s.pitch*.41));
      sketch(ctx,key,v.poses,s.calm?v.form.still:v.t,v.form.tone,Math.abs(g.camera.position.y)+2+.67*m.h/px);ctx.restore();return;
    }
    if(v.greenery){
      this.foliage(g,s,matrix,scale);
      ctx.drawImage(this.back,0,0,m.w,m.h);
    }
    const eye=new T.Vector3();
    const project=pos=>{
      eye.copy(pos).applyMatrix4(matrix);
      return [m.w*.5-m.f*m.h*eye.x/eye.z,m.h*.5+m.f*m.h*eye.y/eye.z,-eye.z];
    };
    const brightness=v.lights.uniforms.light.value;
    for(let i=0;i<v.lights.lamps.count;i++){
      const [x,y,d]=project(v.lights.points[i]);
      if(v.greenery&&d>g.camera.position.z+.1)continue;
      const r=clamp(m.h*m.f*.45/d,14,93);
      ctx.globalAlpha=clamp(brightness*(.77+.23*Math.sin(g.time*2.26+i*4.37)));
      ctx.drawImage(this.light,x-r/2,y-r/2,r,r);
    }
    const [x,y,d]=project(stage.visible.topper.position),r=stage.visible.topper.scale.x*m.f*m.h/d;
    ctx.globalAlpha=1.-s.inspect;
    ctx.drawImage(this.light,x-r*2,y-r*2,r*4,r*4);
    const round=i=>{
      const a=i*.2*Math.PI;
      return [x+Math.sin(a)*r*(i%2?.45:1),y-Math.cos(a)*r*(i%2?.45:1)];
    };
    for(let i=0;i<10;i++){
      ctx.fillStyle=['#fed789','#ffefe2','#fffbd1','#c9974d','#e5ab43'][i%5];
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(...round(i));ctx.lineTo(...round(i+1));ctx.fill();
    }
    if(v.greenery)for(const p of g.list)if(p.stage.inFront&&p.mesh.visible){
      if(s.inspect>.001)continue;
      const {x:ax,y:ay}=g.worldToScreen(p.support);
      const [bx,by]=project(v.pins[p.i].wood);
      const pt=(x,y)=>g.worldToScreen(p.mesh.localToWorld(new T.Vector3(x,y,0)));
      const line=(x,y)=>{let a=pt(x,y);ctx.lineTo(a.x,a.y)};
      ctx.strokeStyle='#f2c778';ctx.lineWidth=1.45;ctx.beginPath();
      for(const [x,y] of [[-1.225,1.75],[-1.225,-1.75],[1.225,-1.75],[1.225,1.75]])line(x,y);
      ctx.closePath();ctx.stroke();
      const r=clamp(Math.abs(ay-by)*.23,1.35,6);
      ctx.lineWidth=1.15;
      ctx.beginPath();ctx.moveTo(bx-r,by);
      ctx.bezierCurveTo(bx-r,by-r*2,bx+r,by-r*2,bx+r,by);
      ctx.bezierCurveTo(bx+r,by+r,ax-r,ay-r,ax,ay);
      for(const k of [-1,1]){
        ctx.moveTo(ax,ay);line(eyeX*k,eyeY);line(eyeX*k,1.75);
        const end=pt(eyeX*k,eyeY);ctx.moveTo(end.x+r,end.y);
        ctx.arc(end.x,end.y,r,0,Math.PI*2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

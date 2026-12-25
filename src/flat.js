import * as T from 'three'
import {RasterTree} from './raster-tree.js';
import {Gallery} from './scene.js'
import {mix,clamp,project,smooth} from './math.js'
// Canvas has no shadow map. Project the raised edge along its crease,
// using the same angle and radius as the WebGL paper material.
function paperShadow(l,u,v){
  const [nx,ny,start,r]=l.crease;
  const x=.7*(u-.5),y=v-.5,d=x*nx+y*ny-start;
  const scale=clamp(r/.055,.21,1);
  if(d<-.14||d>.065*scale)return 0;
  const dx=(.35-x*Math.sign(nx))/Math.max(.0001,Math.abs(nx));
  const dy=(.5-y*Math.sign(ny))/Math.max(.0001,Math.abs(ny));
  const reach=Math.max(0,Math.min(dx,dy)+d);
  const angle=Math.min(l.curve,reach/r),free=reach-angle*r;
  const z=r*(1-Math.cos(angle))+free*Math.sin(angle);
  const foot=r*Math.sin(angle)+free*Math.cos(angle)-.029*scale-.19*z;
  const blur=.018*scale+.32*z;
  return smooth(foot-blur,foot+blur,d)*(1-smooth(0,.065*scale,d))*
    smooth(.003*scale,.07*scale,z)*(.13+.18*2**(-((d/(.064*scale))**2)));
}
// Keep the camera, 3D geometry, ray casts and controls identical on devices
// without WebGL2. Only rasterization changes.
class CanvasRenderer {
  constructor(canvas){
    const host=document.getElementById('fallback');
    this.layer=document.createElement('canvas');
    host.replaceChildren(this.layer);host.hidden=false;
    canvas.style.opacity='0';
    this.ctx=this.layer.getContext('2d',{alpha:true});
    this.debug={};this.capabilities={getMaxAnisotropy:()=>1};
    this.dust=Array.from({length:510},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
    this.pearl=document.createElement('canvas');this.pearl.width=this.pearl.height=36;
    const c=this.pearl.getContext('2d'),g=c.createRadialGradient(18,18,0,18,18,18);
    g.addColorStop(0,'#fff');g.addColorStop(.35,'#dcecffaa');g.addColorStop(1,'#abcfff00');
    c.fillStyle=g;c.fillRect(0,0,36,36);
  }
  setClearColor(){}
  setPixelRatio(scale){this.scale=Math.min(1.65,scale)}
  setSize(w,h){
    this.layer.width=w*this.scale;this.layer.height=h*this.scale;
    this.layer.style.width=w+'px';this.layer.style.height=h+'px';
    this.ctx.scale(this.scale,this.scale);
  }
  clear(){this.ctx.clearRect(0,0,this.layer.width/this.scale,this.layer.height/this.scale)}
  render(view,camera,g,s){
    if(s.modeTree){this.tree??=new RasterTree();this.tree.render(this.ctx,g,s,this.scale)}
    const order=g.papers.filter(p=>p.mesh.visible&&(!p.stage||p.stage.inFront||p.close>.001))
      .sort((a,b)=>a.mesh.renderOrder-b.mesh.renderOrder||b.anchor.distanceTo(camera.position)-a.anchor.distanceTo(camera.position));
    for(const p of order)this.paper(p,g);
    for(const p of order)if(p.label.mesh.visible)this.letter(p,g);
    const ctx=this.ctx;
    if(s.snow>.001&&!s.calm){
      if(s.inspect<.99)for(let i=0;i<this.dust.length*s.snow;i++){
        const [u,v,d,a]=this.dust[i];
        const px=u+Math.sin(g.time+d*13)*.025-s.yaw*.32-s.x*.11*d,py=v+g.time*(.023+d*.042)+s.pitch*.66+s.z*.08*d;
        const x=(px-Math.floor(px))*s.w,y=(py-Math.floor(py))*s.h,r=1.5+Math.pow(d,6)*7;
        ctx.globalAlpha=(.25+.49*a)*(1-s.inspect);
        ctx.drawImage(this.pearl,x-r/2,y-r/2,r,r);
      }
      for(const {u,cloud} of g.winter.fx)if(cloud.visible){
        const o=g.worldToScreen(u.contact.value);
        for(let k=0;k<300;k++){
          const [shift,t,d,a]=this.dust[k];
          const f=clamp((u.age.value-t*.18)/(.89+.35*shift));
          const q=1-(1-f)**2.8,angle=k%3*2.09+q*6.95-t*1.1;
          const r=q*s.h*.145*u.power.value*(1.+shift*.4);
          const x=o.x+Math.cos(angle)*r+(t-.5)*r*.35,y=o.y+Math.sin(angle)*r*.67-r*.9+(a-.5)*r*.32;
          ctx.globalAlpha=Math.sin(f*Math.PI);
          ctx.drawImage(this.pearl,x,y,2+6*d,2+6*d);
        }
      }
    }
    ctx.globalAlpha=1;
  }
  letter(p,g){
    const l=p.label,a=l.geometry.attributes.position;
    const model=new T.Matrix4().multiplyMatrices(g.camera.matrixWorldInverse,p.mesh.matrixWorld);
    const matrix=l.material.uniforms;
    const sample=(i,j)=>{
      const v=new T.Vector3().fromBufferAttribute(a,j*43+i).applyMatrix4(model);
      const q=project(v,g.metrics);
      return {x:q.x,y:q.y,u:(matrix.flipSide.value?1-i/42:i/42)*l.image.width,v:j*l.image.height};
    }
    this.ctx.globalAlpha=matrix.strength.value;
    for(let i=0;i<42;i+=3){
      const a=sample(i,0),b=sample(i+3,0),c=sample(i+3,1),d=sample(i,1);
      this.tri(this.ctx,l.image,a,b,d);
      this.tri(this.ctx,l.image,c,d,b);
    }
    this.ctx.globalAlpha=1;
  }
  // Map only the press waves onto the projected paper.
  ripples(u,a,b,d,ctx=this.ctx){
    const {swell:{value:first},echo:{value:second}}=u;
    if(first.w+second.w<=0)return;
    ctx.save();
    ctx.transform((b.x-a.x)/.7,(b.y-a.y)/.7,d.x-a.x,d.y-a.y,a.x,a.y);
    for(const ring of [first,second]){
      if(ring.w<=0)continue;
      const x=.7*ring.x,y=1-ring.y,r=ring.z,wide=.007+.035*r;
      const min=Math.max(0,r-wide*5),max=r+wide*4;
      const wave=ctx.createRadialGradient(x,y,min,x,y,max);
      const stop=(offset,color)=>wave.addColorStop(clamp((r+wide*offset-min)/(max-min)),color);
      stop(-5,'#142b4b00');stop(-1.7,'#142b4b16');stop(-.45,'#ffffff10');
      stop(0,'#ffffff34');stop(1.1,'#f5faff14');stop(4,'#ffffff00');
      ctx.globalAlpha=ring.w;ctx.fillStyle=wave;ctx.fillRect(x-max,y-max,2*max,2*max);
    }
    ctx.restore();
  }
  // With no depth buffer, paint the facets from the far side out.
  // Pre-light both faces in UV space so reflections travel with the fold.
  inspection(p,g,src,sample,model){
    const ctx=this.ctx,u=p.uniform,l=g.leaf;
    const geo=p.mesh.geometry,{widthSegments:cols,heightSegments:rows}=geo.parameters;
    const cuts=geo.userData.cuts,uv=geo.attributes.uv;
    const W=Math.min(src.width,960),H=Math.round(W/.7);
    if(!this.faces||this.faces.front.width!==W){
      const layer=(w,h)=>{
        const node=document.createElement('canvas');node.width=w;node.height=h;return node;
      };
      this.faces={front:layer(W,H),back:layer(W,H),shade:layer(43,27)};
    }
    const {front,back,shade}=this.faces;
    const live=!!(u.swell.value.w+u.echo.value.w);
    const a=sample(0,0),b=sample(cols,0),d=sample(0,rows);
    const flat=!l.deformed&&a.x>b.x&&Math.abs(a.y-b.y)<.3&&Math.abs(d.x-a.x)<.3;
    if(!flat||live||this.faces.cached!==src){
      const rev=back.getContext('2d');
      rev.drawImage(src,0,0,W,H);
      if(l.through>0){
        const x=l.u*W,y=(1-l.v)*H;
        const pressure=rev.createRadialGradient(x,y,0,x,y,H*.227);
        const strength=.576*l.through*(1-.6*clamp(l.curve));
        pressure.addColorStop(0,'rgba(238,237,233,'+(.895-strength)+')');
        pressure.addColorStop(.52,'rgba(238,237,233,'+(.895-.55*strength)+')');
        pressure.addColorStop(1,'rgba(238,237,233,.895)');
        rev.fillStyle=pressure;
      }else rev.fillStyle='rgba(238,237,233,.895)';
      rev.fillRect(0,0,W,H);
      const field=rev.createLinearGradient(0,0,W*.28,H);
      field.addColorStop(0,'#0e17270e');field.addColorStop(.36,'#fff1');
      field.addColorStop(1,'#11172810');
      rev.fillStyle=field;rev.fillRect(0,0,W,H);
      const face=front.getContext('2d');
      if(!flat)face.drawImage(src,0,0,W,H);
      if(l.deformed){
        if(shade.width!==cols+1){shade.width=cols+1;shade.height=rows+1}
        const texture=shade.getContext('2d');
        const grid=texture.createImageData(cols+1,rows+1),nums=grid.data;
        const mat=new T.Matrix3().getNormalMatrix(model),v=new T.Vector3();
        for(let i=0;i<uv.count;i++){
          v.fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(mat).normalize();
          if(v.z<0)v.multiplyScalar(-1);
          const diffuse=clamp(v.z*.81-v.x*.49+v.y*.36);
          const shade=cuts&&l.curve>.1?paperShadow(l,uv.getX(i),uv.getY(i)):0;
          const amount=l.gain*((diffuse-.81)*.62-(1-v.z)*.245+.26*(1-v.z)**5-shade);
          nums[4*i]=amount<0?7:235;nums[4*i+1]=amount<0?12:244;nums[4*i+2]=amount<0?28:255;
          nums[4*i+3]=Math.abs(amount)*255;
        }
        texture.putImageData(grid,0,0);
        // Unpack the edge-weighted grid into the same paper coordinates
        // as the ink. Each section has constant spacing between normals.
        if(cuts){
          for(let j=1;j<cuts.y.length;j++)for(let i=1;i<cuts.x.length;i++){
            const x=cuts.x[i-1],y=cuts.y[j-1],x1=cuts.x[i],y1=cuts.y[j];
            const a=uv.getX(x)*W,b=uv.getX(x1)*W;
            const c=(1-uv.getY(y*(cols+1)))*H,d=(1-uv.getY(y1*(cols+1)))*H;
            for(const target of [face,rev])target.drawImage(shade,x+.5,y+.5,x1-x,y1-y,a,c,b-a,d-c);
          }
        }else for(const target of [face,rev])target.drawImage(shade,.5,.5,cols,rows,0,0,W,H);
      }
      if(live)for(const target of flat?[rev]:[face,rev]){
        this.ripples(u,{x:0,y:0},{x:W,y:0},{x:0,y:H},target);
      }
      this.faces.cached=flat&&!live?src:null;
    }
    if(flat){
      ctx.translate(a.x,a.y);ctx.scale(-1,1);
      ctx.drawImage(back,0,0,a.x-b.x,d.y-a.y);
      return;
    }
    const detail=l.curve>.65;
    const pairs=[],nx=detail&&Math.abs(l.crease[0])>.7?42:21,ny=detail&&nx===21?26:13;
    // Only the folding corner needs fine facets on Canvas.
    const taps=(cuts,far)=>{
      const axis=[];
      for(let k=1;k<cuts.length;k++){
        const step=k===1?2:k===2?6:9;
        for(let v=cuts[k-1];v<cuts[k];v+=step)axis.push(v);
      }
      const end=cuts.at(-1);axis.push(end);
      return far?axis.map(v=>end-v).reverse():axis;
    };
    const xs=cuts?taps(cuts.x,l.corner.x>0):Array.from({length:nx+1},(_,i)=>i*cols/nx);
    const ys=cuts?taps(cuts.y,l.corner.y<0):Array.from({length:ny+1},(_,j)=>j*rows/ny);
    let prev;
    const add=(a,b,c)=>{
      const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if(Math.abs(area)>.001)pairs.push({a,b,c,z:a.z+b.z+c.z,side:area>0?front:back});
    };
    for(let j=0;j<ys.length;j++){
      const line=[];
      for(let i=0;i<xs.length;i++){
        const pt=sample(xs[i],ys[j]);
        pt.u=uv.getX(xs[i])*W;pt.v=(1-uv.getY(ys[j]*(cols+1)))*H;
        line.push(pt);
        if(i&&j){
          add(prev[i-1],prev[i],line[i-1]);
          add(line[i],line[i-1],prev[i]);
        }
      }
      prev=line;
    }
    pairs.sort((a,b)=>a.z-b.z);
    for(const {a,b,c,side} of pairs)this.tri(ctx,side,a,b,c);
  }
  paper(p,g){
    const ctx=this.ctx,m=g.metrics,u=p.uniform;
    const img=u.image.value?.image;
    if(!img?.width)return;
    const model=new T.Matrix4().multiplyMatrices(g.camera.matrixWorldInverse,p.mesh.matrixWorld);
    const point=new T.Vector3(),self=this;
    const opacity=u.opacity.value;
    const geo=p.mesh.geometry,stride=geo.parameters.widthSegments+1;
    const sample=(i,j)=>{
      point.fromBufferAttribute(geo.attributes.position,i+stride*j).applyMatrix4(model);
      const q=project(point,m);
      if(p.close>.001&&point.z<-.001) {
        q.x=mix(q.x,m.w*.5-point.x*m.f*m.h/point.z,p.close);
        q.y=mix(q.y,m.h*.5+point.y*m.f*m.h/point.z,p.close);
      }
      return {x:q.x,y:q.y,z:point.z,u:(u.reverse.value?1-i/42:i/42)*img.width,v:j/26*img.height};
    }
    ctx.save();
    if(g.leaf&&u.film.value.x>.01){
      this.inspection(p,g,img,sample,model);ctx.restore();return;
    }
    const a=sample(0,0),b=sample(42,0),c=sample(42,26),d=sample(0,26);
    const xs=[a.x,b.x,c.x,d.x],ys=[a.y,b.y,c.y,d.y];
    const width=Math.max(...xs)-Math.min(...xs);
    if(Math.min(...xs)>m.w+30||Math.max(...xs)<-30||Math.min(...ys)>m.h+30||Math.max(...ys)<-30){ctx.restore();return}
    // The selected print becomes one native bitmap once the camera settles.
    if(p.close===1&&Math.abs(a.y-b.y)<.4&&Math.abs(a.x-d.x)<.4&&
      Math.abs(p.flexX.x)+Math.abs(p.flexY.x)+Math.abs(p.flexZ.x)<.003){
      ctx.drawImage(img,a.x,a.y,b.x-a.x,d.y-a.y);
      ctx.beginPath();ctx.rect(a.x,a.y,b.x-a.x,d.y-a.y);ctx.clip();
      this.ripples(u,a,b,d);
      ctx.restore();return;
    }
    const glazed=!!p.stage?.mount?.closed&&p.close<.01;
    let cols=glazed?14:width>280?14:7,rows=glazed?9:width>280?5:3;
    const pts=Array.from({length:rows+1},(_,j)=>Array.from({length:cols+1},
      (_,i)=>sample(Math.round(i*42/cols),Math.round(j*26/rows))));
    const path=new Path2D();
    path.moveTo(a.x,a.y);
    for(const pt of pts[0])path.lineTo(pt.x,pt.y);
    for(const line of pts)path.lineTo(line[cols].x,line[cols].y);
    for(let i=cols;i>=0;i--)path.lineTo(pts[rows][i].x,pts[rows][i].y);
    for(let j=rows;j>=0;j--)path.lineTo(pts[j][0].x,pts[j][0].y);
    path.closePath();if(!glazed)ctx.clip(path);
    ctx.globalAlpha=clamp(opacity);
    for(let r=0;r<rows;r++)for(let l=0;l<cols;l++){
      const one=pts[r][l],two=pts[r][l+1],three=pts[r+1][l+1],four=pts[r+1][l];
      self.tri(ctx,img,one,two,four,glazed);self.tri(ctx,img,three,four,two,glazed);
    }
    if(p.close>.55)this.ripples(u,a,b,d);
    const alpha=(1.-u.lit.value)*(1-p.close);
    if(alpha>0&&!glazed){ctx.globalAlpha=alpha;ctx.fillStyle='#000';ctx.fill(path)}
    ctx.restore();
  }
  tri(ctx,img,a,b,c,glazed=false){
    if(glazed&&(b.x-a.x)*(c.y-a.y)<=(c.x-a.x)*(b.y-a.y))return;
    const dx=(b.x-a.x)/(b.u-a.u),dy=(b.y-a.y)/(b.u-a.u);
    const ex=(c.x-a.x)/(c.v-a.v),ey=(c.y-a.y)/(c.v-a.v);
    const cx=(a.x+b.x+c.x)/3,cy=(a.y+b.y+c.y)/3;
    ctx.save();ctx.beginPath();
    for(const pt of [a,b,c]){
      const t=1.36/Math.max(1,Math.hypot(pt.x-cx,pt.y-cy));
      ctx.lineTo(pt.x+(pt.x-cx)*t,pt.y+(pt.y-cy)*t);
    }
    ctx.closePath();ctx.clip();
    ctx.transform(dx,dy,ex,ey,a.x-dx*a.u-ex*a.v,a.y-dy*a.u-ey*a.v);
    const x=Math.min(a.u,b.u)-4,y=Math.min(a.v,c.v)-4,w=Math.abs(a.u-b.u)+8,h=Math.abs(a.v-c.v)+8;
    ctx.drawImage(img,x,y,w,h,x,y,w,h);ctx.restore();
  }
}
export class FlatGallery extends Gallery {
  constructor(canvas,s,events){super(canvas,s,events,new CanvasRenderer(canvas))}
}

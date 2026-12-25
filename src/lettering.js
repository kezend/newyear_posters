import * as T from 'three'
import {lensGLSL} from './shaders.js'
import {clamp,approach,smooth} from './math.js'

// Extend the same mesh under the trimmed edge of the sheet. Following the
// last two rows preserves curl, local perspective and the user's pull.
const columns=42, rows=26, res=1200, height=432;
const titleLines={
  'Иван Васильевич меняет профессию':['Иван Васильевич','меняет профессию'],
  'Чарли и шоколадная фабрика':['Чарли и','шоколадная фабрика']
};
export function printLabel(work,existing){
  const image=existing?.image||document.createElement('canvas');image.width=res;image.height=height;
  const g=image.getContext('2d');
  const lines=titleLines[work.movie]||[work.movie];
  g.textAlign='center';g.fillStyle='#fff';g.fontKerning='normal';
  function typeset(text,weight,cap,baseline,leading,tracking){
    g.font=weight+' 100px Onest, sans-serif';g.letterSpacing=tracking+'px';
    const width=Math.max(...text.map(line=>g.measureText(line).width));
    const size=Math.min(cap,100*(res-98)/width);
    g.font=weight+' '+size+'px Onest, sans-serif';g.letterSpacing=(tracking*size/100)+'px';
    text.forEach((line,i)=>g.fillText(line,res/2,baseline+i*leading));
  }
  const two=lines.length===2;
  typeset(lines,595,two?84:105,two?118:158,99,-3.1);
  g.globalAlpha=.89;
  typeset([work.artist],425,66,two?329:270,0,-1.1);
  if(existing){existing.needsUpdate=true;return existing}
  const texture=new T.CanvasTexture(image);texture.anisotropy=4;
  return texture;
}
export function makeLabel(item,work,base,source){
  const texture=source?.material.uniforms.writing.value??printLabel(work),image=texture.image;
  const geometry=new T.PlaneGeometry(1,1,columns,1);
  const material=new T.ShaderMaterial({
    uniforms:{...base,writing:{value:texture},strength:{value:0},flipSide:{value:0}},
    transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,depthTest:false,
    vertexShader:`${lensGLSL}
    varying vec2 st;
    uniform float flipSide;
    void main(){
      st=vec2(mix(uv.x,1.-uv.x,flipSide),uv.y);
      gl_Position=panorama((modelViewMatrix*vec4(position,1.)).xyz);
    }`,
    fragmentShader:`varying vec2 st;
    uniform float strength,stage;
    uniform sampler2D writing;
    void main(){
      vec4 label=texture2D(writing,st,-.64);
      float letters=smoothstep(.016,.964,label.a);
      vec2 q=abs(st-.5)*2.;
      float fog=mix(.64,.85,stage)*(1.-smoothstep(.69,1.,q.x))*(1.-smoothstep(.55,1.,q.y));
      float alpha=letters+(1.-letters)*fog;
      gl_FragColor=vec4(min(label.rgb*1.025,vec3(1.))*letters/max(.001,alpha),alpha*strength);
    }`
  });
  const label=new T.Mesh(geometry,material);
  label.frustumCulled=false;label.visible=false;label.renderOrder=4;
  item.mesh.add(label);
  return {mesh:label,material,image,geometry,alpha:0,ink:titleLines[work.movie] ? .96 : .73};
}
// A caption is a continuation of one hem in camera space. Use the edge
// tangent for its baseline and retain the varying depth across that curve.
// On a lower glass band, the upper edge faces the visitor. At the pole the
// lower edge is so foreshortened that the lettering would disappear.
const tagView=new T.Matrix4(),tagLocal=new T.Matrix4();
const samples=Array.from({length:columns+1},()=>new T.Vector3());
const p0=new T.Vector3(),p1=new T.Vector3();
function stageCaption(item,g){
  const {label,mesh,geo}=item,attr=geo.attributes.position;
  const {w,h,f}=g.metrics, focal=h*f;
  tagView.multiplyMatrices(g.camera.matrixWorldInverse,mesh.matrixWorld);
  tagLocal.copy(tagView).invert();
  const view=(q,i,row)=>q.fromBufferAttribute(attr,row*(columns+1)+i).applyMatrix4(tagView);
  const x=q=>w*.5-focal*q.x/q.z,y=q=>h*.5+focal*q.y/q.z;
  const sphere=item.stage.mount?.sphere;
  const preferred=sphere&&sphere.lat<0?0:rows;
  const width=clamp(.89*item.caption.width,Math.min(226,w*.48),Math.min(327,w*.68));
  const high=width*height/res,mid=columns/2;
  const rim=row=>{
    const inside=row===0?1:row-1;
    const c=view(samples[mid],mid,row),d=view(p1,mid,inside);
    const A=view(samples[0],0,row),B=view(samples[columns],columns,row);
    const dx=x(B)-x(A),dy=y(B)-y(A);
    const len=Math.max(1,Math.hypot(dx,dy)),s=dx<0?-1:1;
    const X=s*dx/len,Y=s*dy/len;
    const out=(y(c)-y(d))*X-(x(c)-x(d))*Y>=0?1:-1;
    const cx=x(c),cy=y(c);
    const lx=cx-Y*out*high*.59,ly=cy+X*out*high*.59;
    const W=width*.428*Math.abs(X)+high*.392*Math.abs(Y);
    const H=high*.392*Math.abs(X)+width*.428*Math.abs(Y);
    const cut=Math.max(0,W-lx,lx+W-w,H+52-ly,ly+H-h+58);
    // Prefer the lower edge of a legible, upright print, unless the
    // view would hide the words behind the controls or the glass rim.
    const penalty=cut*3+(row===preferred?0:26)+(out<0&&!sphere?18:0);
    const zAcross=clamp((B.z-A.z)/len,-.91*-c.z/focal,.91*-c.z/focal)*s;
    const zDown=clamp((c.z-d.z)*out/Math.max(.5,Math.hypot(x(c)-x(d),y(c)-y(d))),
      -1.03*-c.z/focal,1.03*-c.z/focal);
    return {row,cx,cy,cz:c.z,len,X,Y,out,penalty,s,zAcross,zDown};
  };
  const low=rim(rows),upper=rim(0);
  const {row,cx,cy,cz,len,X,Y,out,s,zAcross,zDown}=low.penalty<=upper.penalty?low:upper;
  const dst=label.geometry.attributes.position;
  for(let i=0;i<=columns;i++)view(samples[i],s===1?i:columns-i,row);
  const A=samples[0],B=samples[columns],M=samples[mid];
  const mm=-cz/focal;
  const depth=(z)=>clamp(z,-width*.079*mm,width*.079*mm);
  for(let i=0;i<=columns;i++){
    const q=samples[i],t=i/columns-.5;
    const bow=clamp(((y(q)-y(M))*X-(x(q)-x(M))*Y)*width/Math.max(22,len),-.066*width,.066*width);
    const relief=depth((q.z-M.z-t*(B.z-A.z))*width/Math.max(22,len));
    for(let j=0;j<2;j++){
      const u=t*width,v=(out<0?j-1:j)*high+out*2.8;
      const z=cz+zAcross*u+zDown*v+relief;
      p0.set((cx-w*.5)*-z/focal+(u*X-(v+bow)*Y)*mm,
             (h*.5-cy)*-z/focal-(u*Y+(v+bow)*X)*mm,z);
      p0.applyMatrix4(tagLocal);
      dst.setXYZ(i+j*(columns+1),p0.x,p0.y,p0.z);
    }
  }
  dst.needsUpdate=true;
  label.material.uniforms.flipSide.value=0;
}
export function applyLabel(item,s,dt,g){
  const {label,mesh}=item,front=item.stage?item.focused>.58:item.caption.active;
  const alpha=label.alpha=approach(label.alpha,front?1:0,front?11.4:14.55,dt);
  const visible=mesh.visible&&alpha>.01&&!s.quiet&&s.opened<0&&s.inspect<.035&&item.caption.visibility>0;
  label.mesh.visible=visible;
  if(!visible)return;
  label.material.depthTest=!item.stage;
  label.material.uniforms.strength.value=alpha*item.opacity*item.caption.visibility*item.layout.fade;
  if(item.stage){stageCaption(item,g);return}
  const pos=item.geo.attributes.position.array,dst=label.geometry.attributes.position;
  const n=columns+1;
  const width=clamp(2.45*item.caption.scale*332/Math.max(1,item.caption.width),2.12,2.48);
  for(let j=0;j<=columns;j++){
    const at=3*(rows*n+j),upper=at-3*n;
    for(let row=0;row<=1;row++){
      const target=3*(j+row*n);
      const span=(row*height/res+.006)*width*rows/3.5;
      for(let k=0;k<3;k++)dst.array[target+k]=pos[at+k]+(pos[at+k]-pos[upper+k])*span;
    }
  }
  if(item.caption.width<244){
    const stretch=clamp(250/Math.max(1,item.caption.width),1,1.49);
    for(let i=0;i<dst.count;i++){
      const a=dst.array,offset=3*i;
      a[offset]*=stretch;
      a[offset+1]=-1.79+(a[offset+1]+1.75)*stretch;
      a[offset+2]+=.045;
    }
  }
  // Leave the footer clear before either line could be covered. Follow the
  // projected ink edge, since even a small roll moves one end down the page.
  const ink=(item.source?.label||label).ink;
  const [left,right]=s.footerBounds,pad=s.padBounds;
  let clearance=s.h;
  for(let i=0;i<=columns;i+=3){
    p0.fromBufferAttribute(dst,i);p1.fromBufferAttribute(dst,i+n);
    const q=g.worldToScreen(p0.lerp(p1,ink).applyMatrix4(mesh.matrixWorld));
    if(q.x<-12||q.x>s.w+12)continue;
    let base=s.h;
    if(!s.locked){
      // A low print can still be labelled in the gap between the tools.
      if(q.x<left.right+8)base=left.top;
      if(q.x>right.left-8)base=right.top;
      if(s.footerCenter&&Math.abs(q.x-s.w/2)<111)base=Math.min(base,s.footerTop);
      if(pad.width&&q.x>pad.left-7&&q.x<pad.right+7&&q.y>=pad.top-48)base=pad.top;
    }
    clearance=Math.min(clearance,base-q.y);
  }
  label.material.uniforms.strength.value*=smooth(3,clamp(s.h*.045,18,37),clearance);
  if(clearance<=3)label.mesh.visible=false;
  dst.needsUpdate=true;
  label.material.uniforms.flipSide.value=item.uniform.reverse.value;
}

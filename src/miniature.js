import * as T from 'three'
import {v,brass} from './ornaments.js'
import {object,metal} from './glasshouse.js'

// Assemble many tiny stationary elements in the local coordinates of a
// moving parent. A whole carriage or a bell costs a draw per material.
export function batch(root){
  const groups=new Map();
  for(const child of root.children.slice()){
    if(!child.isMesh||child.isInstancedMesh||child.children.length||child.material.transparent)continue;
    const mat=child.material;
    if(!groups.has(mat))groups.set(mat,[]);
    groups.get(mat).push(child);
  }
  for(const [mat,list] of groups){
    if(list.length<2)continue;
    let count=0,indices=0;
    for(const part of list){
      const geo=part.geometry;
      count+=geo.attributes.position.count;
      indices+=geo.index?.count??geo.attributes.position.count;
    }
    const mesh=new T.BufferGeometry();
    const pos=new Float32Array(count*3),normal=new Float32Array(count*3);
    const ids=count>65535?new Uint32Array(indices):new Uint16Array(indices);
    let idx=0,offset=0;
    for(const part of list){
      part.updateMatrix();
      const geo=part.geometry;
      geo.applyMatrix4(part.matrix);
      const attr=geo.attributes;
      pos.set(attr.position.array,3*offset);
      normal.set(attr.normal.array,3*offset);
      if(geo.index)for(const k of geo.index.array)ids[idx++]=k+offset;
      else for(let k=0;k<attr.position.count;k++)ids[idx++]=k+offset;
      offset+=attr.position.count;
      root.remove(part);geo.dispose();
    }
    mesh.setAttribute('position',new T.BufferAttribute(pos,3));
    mesh.setAttribute('normal',new T.BufferAttribute(normal,3));
    mesh.setIndex(new T.BufferAttribute(ids,1));
    object(root,mesh,mat);
  }
  return root;
}
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}
export const box=(g,pos,w,h,d,mat=brass)=>object(g,new T.BoxGeometry(w,h,d),mat,pos);
export function ball(g,pos,r,mat=brass,n=28){
  const mesh=object(g,new T.SphereGeometry(1,n,Math.max(8,Math.round(n*.69))),mat,pos);
  if(Array.isArray(r))mesh.scale.set(...r);else mesh.scale.setScalar(r);
  return mesh;
}
export const cyl=(g,pos,r1,r2,h,mat=brass,n=36)=>object(g,new T.CylinderGeometry(r1,r2,h,n),mat,pos);
export const loopWire=(g,pos,r,w=.011,mat=brass)=>object(g,new T.TorusGeometry(r,w,7,57),mat,pos);
export function tube(g,pts,r,mat=brass,n=24,k=7){
  const path=new T.CatmullRomCurve3(pts.map(p=>v(...p)));
  return object(g,new T.TubeGeometry(path,n,r,k,false),mat);
}
export function ribbon(g,pts,width,mat,turn=()=>0,edges=false){
  const curve=new T.CatmullRomCurve3(pts.map(p=>v(...p)));
  const pos=[],idx=[],uv=[],edgeA=[],edgeB=[];
  const front=v(0,0,1),N=84,M=6;
  for(let i=0;i<=N;i++){
    const s=i/N,p=curve.getPointAt(s),d=curve.getTangentAt(s);
    const w=v().crossVectors(front,d).normalize();
    const b=v().crossVectors(d,w).normalize();
    const phi=turn(s);
    const W=w.clone().multiplyScalar(Math.cos(phi)).addScaledVector(b,Math.sin(phi));
    const B=b.multiplyScalar(Math.cos(phi)).addScaledVector(w,-Math.sin(phi));
    for(let j=0;j<=M;j++){
      const m=j/M*2-1;
      const at=p.clone().addScaledVector(W,m*width).addScaledVector(B,(1-m*m)*.163*width);
      pos.push(...at.toArray());uv.push(s,j/M);
      const a=i*(M+1)+j;
      if(i>0&&j>0)idx.push(a-M-2,a-1,a,a-M-2,a,a-M-1);
      if(i%4===0&&j===0)edgeA.push(at.toArray());
      if(i%4===0&&j===M)edgeB.push(at.toArray());
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setIndex(idx);geom.computeVertexNormals();
  if(edges){tube(g,edgeA,.009,brass,76);tube(g,edgeB,.009,brass,76)}
  return object(g,geom,mat);
}
export const ruby=()=>metal([.801,.026,.064],.346,.27);
export const enamel=()=>metal([.032,.117,.147],.54,.194);
export const night=()=>metal([.051,.061,.079],.388,.111);
export const pearl=()=>metal([.783,.903,1],.24,.146);
export function lamp(tint,intensity=1){
  return new T.ShaderMaterial({
    uniforms:{tint:{value:v(...tint)},intensity:{value:intensity}},side:T.DoubleSide,
    vertexShader:`varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 n;uniform vec3 tint;uniform float intensity;
      void main(){float b=.74+.37*abs(normalize(n).z);gl_FragColor=vec4(tint*b*intensity,1.);}`
  });
}

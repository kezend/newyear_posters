// Geometry and content checks for the hosted source. Run with npm test from this directory.
import assert from 'node:assert/strict';
import {Group,Matrix4,Vector3} from 'three';
import {gift,placeGift} from './src/festivities.js';
import {accessSync,readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {lookDelta,followPlayer,treePointerGain} from './src/player.js';
import {Leaf} from './src/leaf.js';
import {works,backupPreview} from './src/works.js';
import {cell,span,advance,Hall,bend} from './src/layout.js';
import {findForm,linkFor,choice} from './src/repertoire.js';
import {forms,pose} from './src/repertoire.js';
import {frame,globeKey,crystalCenter,crystalRadius,globeCenter,globeRadius} from './src/surfaces.js';

for(const subset of ['cyrillic','latin'])accessSync(new URL('./fonts/onest-'+subset+'-wght-normal.woff2',import.meta.url));
assert.equal(works.length,10);
for(const {movie,artist,preview,detail} of works){
  assert(movie&&artist);
  for(const name of [preview,detail,backupPreview({preview})])accessSync(new URL('./assets/'+name,import.meta.url));
}
// Count the complete initial scene, including off-centre thumbnails and both
// fonts. Never put camera models or full-size images back into the HTML.
const asset=path=>readFileSync(new URL(path,import.meta.url));
const startBytes=['index.html','style.css','gallery.min.js'].reduce((n,path)=>n+gzipSync(asset(path)).length,0)
  + ['cyrillic','latin'].reduce((n,lang)=>n+asset('fonts/onest-'+lang+'-wght-normal.woff2').length,0)
  + works.reduce((n,w)=>n+asset('assets/'+w.preview).length,0);
assert(startBytes<650000,'Initial scene exceeds 650 kB');
assert(!/<(?:link|script)[^>]+(?:-detail\.|\/vision\/)/.test(asset('index.html').toString()));
console.log('Initial scene including all ten thumbnails (gzip):',startBytes,'bytes');

// The plane opens the credits directly, without a visible label or heading.
const contactPage=asset('index.html').toString();
const contactButton=contactPage.match(/<button\b[^>]*\bid="contacts"[^>]*>[\s\S]*?<\/button>/)?.[0]||'';
assert.match(contactButton,/data-icon="plane"/);
assert.match(contactButton,/aria-label="Контакты"/);
assert.match(contactButton,/aria-controls="channels"/);
assert.equal(contactButton.replace(/<[^>]*>/g,'').trim(),'');
const contactDialog=contactPage.match(/<dialog\b[^>]*\bid="channels"[^>]*>([\s\S]*?)<\/dialog>/)?.[1]||'';
assert.doesNotMatch(contactDialog,/<h[1-6]\b|Каналы в Telegram|data-icon="plane"/i);
const channels=Array.from(contactDialog.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>\s*<strong>([^<]+)<\/strong>/g),m=>[m[2],m[1]]);
assert.deepEqual(channels,[
  ['Ярослав Субботин','https://t.me/scholar_kebab'],
  ['Марина Устиновская','https://t.me/sakelta']
]);
console.log('Icon-only contact button and both Telegram credits verified.');

assert.equal(new Set(works.map(w=>w.movie+'/'+w.artist)).size,works.length);
assert.deepEqual(forms.map(f=>f.id),['fir','globe','crystal','lights','gift','carousel','fan','domino']);
assert.equal(new Set(forms.map(f=>f.id)).size,forms.length);
assert.equal(findForm('removed'),0);
assert.equal(choice(-1),7);assert.equal(choice(8),0);
for(const f of forms)assert.equal(findForm(linkFor(f.n).split("/")[1]),f.n);

// Keep the material point under the pointer at different frame rates,
// from either side. The reverse mirrors once and never changes the art.
const state={inspect:1,opened:0,zoom:1,calm:false};
const source=new Float32Array([-.35,-.5,0,.35,-.5,0,.35,.5,0,-.35,.5,0,0,0,0]);
const output=new Float32Array(source.length);
for(const hz of [24,60,120]){
  const leaf=new Leaf();
  const animate=seconds=>{
    for(let i=0;i<seconds*hz;i++){
      leaf.tick(state,1/hz);leaf.prepare(state);
      leaf.deform(source,output,1,.69,-.07);
      assert(output.every(Number.isFinite));
      for(let j=2;j<output.length;j+=3)assert(output[j]<.69);
    }
  };
  for(const back of [false,true]){
    const sign=back?-1:1;
    assert.equal(leaf.back,back);
    const u=back?.05:.95;
    assert(leaf.begin({x:u,y:.95},100));
    leaf.pull(-.19,.21,1,395);animate(.74);
    const pin=[];
    leaf.deform([(u-.5)*.7,.45,0],pin,1,.69,-.07);
    const depth=1-pin[2]/.69;
    assert(Math.abs(pin[0]/depth-(.315-.19))<.001);
    assert(Math.abs((pin[1]+.07)/depth-.07-(.45-.21))<.001);
    assert(leaf.curve>2.45);
    assert(!leaf.end(false,720));
    animate(1.32);
    assert.equal(leaf.back,back);
    assert(!leaf.deformed);
    assert(Math.abs(output[0]+sign*.35)<.00001);
    assert(leaf.begin({x:u,y:.5},1250));
    leaf.pull(-.4,.02,1,1565);animate(.42);
    assert(!leaf.end(true,1570));
    animate(1.35);assert.equal(leaf.back,back);
    assert(leaf.begin({x:u,y:.5},2100));
    leaf.pull(-.4,0,1,2390);animate(.42);
    assert(leaf.end(false,2520));
    animate(1.35);assert.equal(leaf.back,!back);
    assert(Math.abs(output[0]-sign*.35)<.00001);
  }
  leaf.toggle();animate(.13);leaf.toggle();animate(1.25);
  assert(!leaf.back&&!leaf.deformed);
  state.calm=true;leaf.toggle();animate(1/hz);
  assert(leaf.back&&!leaf.deformed);
  leaf.reset();state.calm=false;
}
console.log('Grip, paper curl, projection, interruption and both faces verified at 24, 60 and 120 Hz.');

// Each corner has its own orientation on either face. A hover should
// settle in place and leave the other three corners and centre untouched.
for(const hz of [24,60,120]){
  for(const back of [false,true]){
    const leaf=new Leaf();
    leaf.back=back;
    const step=()=>{
      leaf.tick(state,1/hz);leaf.prepare(state);leaf.deform(source,output,1,.69,-.07);
      assert(output.every(Number.isFinite));
    };
    const wait=ms=>{for(let i=0;i<Math.round(ms*hz/1000);i++)step()};
    const at=i=>({x:source[3*i]>0?.987:.013,y:source[3*i+1]>0?.987:.013});
    const dist=i=>Math.hypot(output[i*3]-source[i*3]*(back?-1:1),output[i*3+1]-source[i*3+1],output[i*3+2]);
    for(let i=0;i<4;i++){
      leaf.pointAt(at(i),640);
      step();assert(leaf.peek.x>0&&leaf.peek.x<.27);
      wait(310);assert(leaf.curve>2.6&&dist(i)>.06&&dist(i)<.115);
      wait(800);assert(leaf.stillCorner);
      const held=output.slice();wait(490);assert.deepEqual(output,held);
      for(let k=0;k<5;k++)if(k!==i)assert(dist(k)<.000001);
      const x=-Math.sign(source[3*i])*(back?-1:1),y=Math.sign(source[3*i+1]);
      assert(leaf.begin(at(i),100));
      for(let j=1;j<=10;j++){
        leaf.pull(4*j*x,3.8*j*y,640,100+60*j);wait(60);
        assert(leaf.curve>2.45,'The tip must stay rolled as the grip takes over');
      }
      assert(!leaf.end(false,850));leaf.pointAt(null);wait(1400);
      assert(!leaf.deformed&&leaf.back===back);
    }
    leaf.pointAt(at(0),640);wait(820);leaf.pointAt(at(2),640);step();
    assert(dist(2)<.001&&dist(0)>.005);wait(680);assert(dist(2)>.06&&dist(0)<.001);
    leaf.pointAt({x:.5,y:.5},640);step();assert(leaf.peek.x>.68);
    wait(1100);assert(!leaf.deformed);
    leaf.pointAt(at(1),640);state.zoom=2;wait(900);assert(!leaf.deformed);
    state.zoom=1;state.calm=true;wait(100);assert(!leaf.deformed);state.calm=false;
  }
}
console.log('Four-corner hover, stable contact, gradual take-up, swaps, zoom and reduced motion verified.');

// Triangulate the curved prints for the collision check.
const {min,max,abs}=Math;
const args=process.argv.slice(2),fraction=+(args[0]||1);
const filter=f=>args.length<2||args.slice(1).includes(f.id);
const d=+(process.env.SUBDIV||6);
const eps=.001;
const bounds=()=>[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
function extend(b,p){
  for(let k=0;k<3;k++){
    b[k]=min(b[k],p[k]);b[k+3]=max(b[k+3],p[k]);
  }
}
function overlap(a,b){
  for(let k=0;k<3;k++)if(a[k]>b[k+3]+eps||a[k+3]+eps<b[k])return false;
  return true;
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
function cross(a,b){
 return [a[1]*b[2]-b[1]*a[2],a[2]*b[0]-b[2]*a[0],a[0]*b[1]-b[0]*a[1]];
}
const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
function collide(a,b){
 const x=sub(a[0],a[1]),y=sub(a[1],a[2]);
 const j=sub(b[0],b[1]),k=sub(b[1],b[2]);
 const n=cross(x,y),m=cross(j,k);
 const outside=v=>{
   const a0=dot(a[0],v),a1=dot(a[1],v),a2=dot(a[2],v);
   const b0=dot(b[0],v),b1=dot(b[1],v),b2=dot(b[2],v);
   const gap=eps*Math.sqrt(dot(v,v));
   return min(a0,a1,a2)>max(b0,b1,b2)+gap||min(b0,b1,b2)>max(a0,a1,a2)+gap;
 };
 if(outside(n)||outside(m))return false;
 const e=[x,y,sub(a[2],a[0])],f=[j,k,sub(b[2],b[0])];
 for(const u of e)if(outside(cross(u,n)))return false;
 for(const v of f)if(outside(cross(v,m)))return false;
 for(const u of e)for(const v of f)if(outside(cross(u,v)))return false;
 return true;
}
function sample(p,i,form){
 const [r,u,n]=frame(p),b=bounds(),grid=[];
 for(let y=0;y<=d;y++)for(let x=0;x<=d;x++){
   const [a,c,w]=p.mount.at((x/d-.5)*.7*p.h,(y/d-.5)*p.h);
   const e=w+(p.mount.offset||0);
   const v=[p.x+a*r[0]+c*u[0]+e*n[0],p.y+a*r[1]+c*u[1]+e*n[1],p.z+a*r[2]+c*u[2]+e*n[2]];
   extend(b,v);grid.push(v);
   if(globeKey(form.id)){
     const toy=form.id==='crystal',z=toy?crystalCenter:globeCenter,rad=toy?crystalRadius:globeRadius;
     assert(abs(Math.hypot(v[0],v[1]-z,v[2])-(rad-.012))<1e-6,form.id);
   }
 }
 if(!b.every(Number.isFinite))throw Error(form.id+' non-finite geometry');
 return {b,i,grid};
}
function cells(a){
 if(a.cells)return a.cells;
 const out=[];
 for(let y=0;y<d;y++)for(let x=0;x<d;x++){
    const i=(d+1)*y+x,grid=a.grid;
    const p=grid[i],q=grid[i+1],r=grid[i+d+1],s=grid[i+d+2];
    const b=bounds();extend(b,p);extend(b,q);extend(b,r);extend(b,s);
    out.push({b,tri:[[p,q,s],[s,r,p]]});
 }
 return a.cells=out;
}
function hit(a,b){
 if(!overlap(a.b,b.b))return false;
 for(const u of cells(a))for(const v of cells(b))if(overlap(u.b,v.b)){
   for(const p of u.tri)for(const q of v.tri)if(collide(p,q))return true;
 }
 return false;
}

// Exercise the actual curved meshes, not just their centre points.
// Only five distinct stagger patterns occur per axis, but use ten
// cells so every artwork is represented on both sides of the plane.
let closest=Infinity,checked=0;
function gridCell(x,z){
  return cell(x,z).map(p=>{
    const mount={at:(u,v)=>[u,v,bend*u*u/p.size]};
    const mesh=sample({...p,h:p.height,mount},p.key,{id:'gallery'});
    return {...mesh,p};
  })
}
for(let x=-1;x<=1;x++)for(let z=0;z<10;z++){
 const centre=gridCell(x,z);
 assert.equal(new Set(centre.map(v=>v.i)).size,centre.length);
 for(let a=x-1;a<=x+1;a++)for(let b=z-1;b<=z+1;b++){
  const other=gridCell(a,b);
  for(const q of centre)for(const t of other){
   if(t.i===q.i)continue;
   checked++;
   if(q.p.i===t.p.i)closest=Math.min(closest,Math.hypot(q.p.x-t.p.x,q.p.y-t.p.y,q.p.z-t.p.z));
   assert(!hit(q,t),'3D sheet intersection '+q.i+' / '+t.i);
  }
 }
}
assert(closest>6);
const at=(yaw=0,x=0,z=0)=>({yaw,panX:0,x,z});
const equal=(a,b,eps=.00001)=>assert(abs(a-b)<eps,a+' is not within '+eps+' of '+b);
// Only direct pointer rotation of the 3D fir uses the lower gain.
for(const source of ['mouse','touch','wheel','pen']){
  assert.equal(treePointerGain('tree',source),.7);
  for(const mode of ['gallery','posters'])assert.equal(treePointerGain(mode,source),1);
}
assert.equal(treePointerGain('tree','hand'),1);

// The same mouse travel should give the same heading at 30, 60 and 144 Hz.
const eye=()=>({...at(),pitch:0,gust:0,aimX:0,w:1280,h:770});
const controller={sensitivity:1};
const direct=eye();lookDelta(direct,controller,297,-141);
assert(direct.yaw>0&&direct.pitch>0);
for(const fps of [30,60,144]){
  const walker=eye(),f={point:{nx:.46},dx:297,dy:-141,last:0,edge:0};
  for(let i=0;i<fps;i++)followPlayer(walker,controller,f,1/fps,i*1000/fps);
  equal(walker.yaw,direct.yaw);equal(walker.pitch,direct.pitch);
  advance(walker,.7,0);equal(walker.x,.7*Math.sin(direct.yaw));equal(walker.z,-.7*Math.cos(direct.yaw));
  lookDelta(walker,controller,-297,141);equal(walker.yaw,0);equal(walker.pitch,0);
}
const finger={...eye(),w:390,h:844};
lookDelta(finger,controller,98,70,true);assert(finger.yaw>.4&&finger.pitch<-.23);
lookDelta(finger,controller,-98,-70,true);equal(finger.yaw,0);equal(finger.pitch,0);
lookDelta(finger,controller,0,5000,true);assert(finger.pitch> -Math.PI/2);
const bottom=finger.pitch;lookDelta(finger,controller,0,-1,true);assert(finger.pitch>bottom);
console.log('Mouse, touch, pitch reversal and movement relative to heading verified.');
const visitor=at();
const hall=new Hall();
assert.equal(hall.aim(0,visitor).key,'0,0:0');
for(let i=0;i<10;i++)assert.ok(hall.aim(i,visitor).key);
for(const axis of [0,Math.PI/2,Math.PI,-Math.PI/2]){
 const front=at(axis);
 advance(front,60,0);
 const d0=Math.hypot(front.x,front.z);
 assert(d0>3.6&&d0<4.2);
 equal(advance(front,12,0),0);
 advance(front,-d0,0);
 equal(Math.hypot(front.x,front.z),0);
 for(const dir of [1,-1]){
   const walker=at(axis);
   advance(walker,6,0);
   advance(walker,0,dir*1.945);
   const lane=span*52-d0;
   equal(advance(walker,lane,0),lane);
   advance(walker,0,-dir*1.945);
   equal(walker.x,span*52*Math.sin(axis));equal(walker.z,-span*52*Math.cos(axis));
 }
}
for(const axis of [0,1]){
 const seen=new Set();
 for(let j=0;j<10;j++)seen.add(cell(axis*j,(1-axis)*j)[axis].i);
 assert.equal(seen.size,10);
}
for(let i=0;i<36;i++){
 const a=2*Math.PI*i/36;
 const fast=at(a),slow=at(a);
 advance(fast,32,0);
 for(let k=0;k<1600;k++)advance(slow,.02,0);
 for(const p of [fast,slow]){
   const x=Math.round(p.x/span),z=Math.round(p.z/span);
   for(let k=x-1;k<=x+1;k++)for(let r=z-1;r<=z+1;r++){
    for(const w of cell(k,r).filter(t=>!t.tier)){
     const X=p.x-w.x,Z=p.z-w.z;
     const u=X*w.a-Z*w.b,v=X*w.b+Z*w.a;
     assert(abs(u)>w.half+.09||abs(v)>bend*u*u/w.size+.2,'Viewer clipped the print '+w.key);
    }
   }
 }
}
console.log('Walk verified along four axes and both bypasses. '+checked+' gallery pairs, nearest repeat '+closest.toFixed(2)+' units.');

// Check clearances throughout the launch, in the moving shells' local space.
const parcel=gift(new Group());
const inverseBase=new Matrix4(),inverseLid=new Matrix4(),point=new Vector3();
function moveParcel(t,tall,entering){
 parcel.tall=tall;
 placeGift(parcel,entering?t+.404:t,entering?t:t+4);
 parcel.body.updateMatrix();parcel.lid.updateMatrix();
 assert(parcel.body.scale.equals(parcel.lid.scale),'Lid must keep its fit');
 inverseBase.copy(parcel.body.matrix).invert();
 inverseLid.copy(parcel.lid.matrix).invert();
}
function checkClearance(card,t){
 for(const pos of card.grid){
   point.fromArray(pos).applyMatrix4(inverseBase);
   const a=abs(point.x),b=abs(point.z);
   if(a<1.51&&b<1.01&&abs(point.y)<.757)
     assert(a<=1.434&&b<=.934&&point.y>=-.681,'Box contact at '+t);
   point.fromArray(pos).applyMatrix4(inverseLid);
   assert(abs(point.x)>1.625||abs(point.y)>.233||abs(point.z)>1.125,'Lid contact at '+t);
   assert(abs(point.x)>1.33||point.y<.22||point.y>.93||point.z<-.44||point.z>1.38,'Bow contact at '+t);
 }
}

const seen=new Set();
let count=0,steps=0;
for(const form of forms.filter(filter))for(const tall of form.id==='gift'?[false,true]:[false]){
 for(const entering of [true,false]){
  const frames=entering?1650:890;
  for(let f=0;f<Math.ceil(frames*fraction);f++){
   const t=f*(entering?.002:.077)/fraction;
   if(form.id==='gift')moveParcel(t,tall,entering);
   const cards=[];
   for(let i=0;i<10;i++){
     const p=pose(form,i,t,entering?t:Infinity,tall);
     assert([p.x,p.y,p.z,p.h,p.rx,p.ry,p.rz,p.a].every(Number.isFinite),form.id);
     if(p.a>.048){
       const card=sample(p,i,form);
       if(form.id==='gift')checkClearance(card,t);
       cards.push(card);
     }
   }
   steps++;
   for(let j=1;j<cards.length;j++)for(let i=0;i<j;i++){
    count++;
    const a=cards[i],b=cards[j],key=[form.id,+tall,+entering,a.i,b.i].join("/");
    if(!seen.has(key)&&hit(a,b)){
      seen.add(key);console.log('contact',key,t.toFixed(4));
    }
   }
  }
 }
}
console.log(forms.filter(filter).length+' scenes, '+steps+' time samples, '+count+' sheet pairs, '+seen.size+' contacts.');
if(seen.size)process.exitCode=1;

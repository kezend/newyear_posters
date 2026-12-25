import * as T from 'three'
import {v,brass,randomStream} from './ornaments.js'
import {object,metal} from './glasshouse.js'
import {group,box,ball,cyl,loopWire,tube,batch} from './miniature.js'
import {fanMotion,fanPoint,fanPivot} from './surfaces.js'
import {gold,snow} from './radiance.js'
import {clamp,mix,smooth} from './math.js'
const {sin,cos,PI}=Math;
const vert=`
  varying vec3 n,eye;
  varying vec2 weave;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    weave=uv;eye=-p.xyz;n=normalMatrix*normal;
    gl_Position=projectionMatrix*p;
  }`;
const frag=`
  varying vec3 n,eye;
  varying vec2 weave;
  uniform vec3 dye;
  uniform float kind;
  float stitch(float x,float w) {
    float filterWidth=max(.0001,min(.045,fwidth(x)));
    return 1.-smoothstep(w-filterWidth*.55,w+filterWidth*.55,abs(x));
  }
  void main(){
    vec3 N=normalize(n),V=normalize(eye);
    if(dot(N,V)<0.)N=-N;
    vec3 refl=reflect(-V,N);
    float d=clamp(dot(N,normalize(vec3(-.57,.67,.65))),.0,1.);
    float f=1.-clamp(dot(N,V),0.,1.);
    float key=exp(-13.*pow(abs(refl.x-.31*refl.y+.31),2.));
    float rim=exp(-36.*pow(abs(refl.x+.56*refl.y-.51),2.));
    float soft=pow(1.-abs(dot(N,normalize(vec3(.83,.63,-.21)))),4.);
    float u=weave.x,w=weave.y;
    float thread=cos(1782.*u)*cos(1146.*w);
    thread*=1.-smoothstep(.0005,.003,max(fwidth(u),fwidth(w)));
    vec3 base=dye*(.36+.69*d+.28*rim+.43*key+.17*soft+.084*thread);
    vec3 shine=(.026+.112*key+.107*rim+.094*soft+.216*f*f)*mix(vec3(1.),dye,.46);
    vec3 trim=vec3(1.,.735,.347)*(.39+.45*d+.76*key+.24*rim+.07*soft);
    float foil=0.;
    float alpha=1.;
    if(kind<.5){
      // The folded leaf is printed with botanical gold damask and double
      // threads of gold at each hem. Its specular response follows the ribs.
      float q=u*10.,a=fract(q),r=abs(a-.5)*2.;
      base*=.71+.319*r;
      base*=.76+.28*smoothstep(.0,.15,abs(fract(q)-.5));
      float radial=.076+.035*cos((q-.5)*6.28318);
      float seam=stitch(w-.017,.007)+stitch(w-.046,.0028)+stitch(w-.973,.004)+stitch(w-.989,.009);
      float border=stitch(fract(q+.5)-.5,.0163)+.62*stitch(abs(fract(q+.5)-.5)-.037,.0046);
      float line=stitch(w-radial-.082,.0031)+stitch(w-radial-.11,.0027);
      float feathers=0.;
      for (int k=0;k<4;k++){
        float b=float(k);
        float v=length(vec2((a-.5)*.325,(w-.149)*1.23));
        feathers+=stitch(v-.027-.025*b,.0027)*smoothstep(.107,.143,w);
      }
      float knot=length(vec2((a-.5)*.37,w-.187));
      foil=max(border,min(1.,seam+.78*line+.62*feathers+.81*stitch(knot-.023,.0048)));
      float embossed=sin((w+sin(6.28318*q)*.012)*335.)*cos(37.7*q);
      base*=1.+.073*embossed;
      shine*=.63;
    }else if(kind<1.5){
      float y=abs(w-.5);
      vec2 hole=abs(vec2(fract(u*55.)-.5,(y-.429)*11.2))-vec2(.323,.294);
      float outer=length(max(hole,0.))+min(max(hole.x,hole.y),0.)-.048;
      if(outer<0.)discard;
      float divider=stitch(fract(u*5.+.5)-.5,.009)*step(y,.376);
      float mat=stitch(abs(fract(5.*u)-.5)-.358,.006)*step(y,.376);
      base*=1.-.82*divider;
      shine*=.49;
      foil=.29*stitch(outer,.029)+stitch(y-.375,.0036)+.85*stitch(y-.496,.004)+.28*mat;
    }else if(kind>4.5){
      float gate=pow(abs(cos(15.708*u)),21.);
      base*=.811+.182*cos(157.08*u)+.2*gate;
      shine*=.225+.15*gate;
      foil=.53*stitch(abs(w-.5)-.489,.003);
    }else if(kind>3.5){
      float grain=sin(w*333.+.7*cos(u*47.))*.024;
      base*=.581+.487*key+.251*rim+.182*w+grain;
      shine=.124*(rim+key)*trim+.088*soft*trim;
      foil=.84*stitch(w-.957,.004)+.41*stitch(w-.896,.0027)+.32*stitch(u-.026,.008);
    }else{
      float H=abs(w-.5);
      float bias=.028*cos(76.*u)*sin(12.*w);
      float warp=sin(w*173.+sin(19.*u)*3.);
      float satin=pow(abs(cos(17.*u+2.*w+.66*refl.x)),7.);
      base*=.839+warp*.031+satin*.182+bias;
      shine+=.16*satin*dye+.187*pow(f,2.)*dye;
      float selvedge=stitch(H-.486,.005)+.59*stitch(H-.457,.0024);
      if(kind<2.5){
        foil=selvedge+.53*stitch(H-.44,.002)*step(.44,fract(134.*u));
      }else{
        trim=vec3(.39,.893,1.)*(.68+.471*key);
        foil=selvedge*mix(.21,.77,.5+.5*cos(u*11.8));
        base+=vec3(.011,.108,.167)*(.61+.41*cos(123.*w+4.92*sin(12.*u)));
        alpha=.72*smoothstep(.0,.035,u)*smoothstep(.0,.035,1.-u);
      }
    }
    gl_FragColor=vec4(mix(base+shine,trim,clamp(foil,0.,1.)),alpha);
  }`;
function cloth(root,nu,nv,kind,tint){
  const geo=new T.PlaneGeometry(1,1,nu,nv);
  const mat=new T.ShaderMaterial({uniforms:{kind:{value:kind},dye:{value:v(...tint)}},
    vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,forceSinglePass:true,
    transparent:kind===3,depthWrite:kind!==3});
  const mesh=object(root,geo,mat);mesh.frustumCulled=false;
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  pos.setUsage(T.DynamicDrawUsage);
  return fn=>{
    for(let i=0;i<pos.count;i++){
      const p=fn(uv.getX(i),uv.getY(i));
      pos.setXYZ(i,p[0],p[1],p[2]);
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
  };
}
export function foldingFan(parent){
  const leaf=cloth(parent,200,14,0,[.494,.023,.048]);
  const wood=metal([.217,.056,.019],.438,.294);
  const cinnabar=metal([.647,.018,.034],.511,.166);
  const pivot=group(parent,0,fanPivot,0);
  const sticks=Array.from({length:11},(_,i)=>{
    const stick=group(pivot);
    const outer=i===0||i===10;
    const width=outer?.137:.092;
    const length=outer?5.53:2.551;
    box(stick,[0,.5*length,0],width,length,.061,wood);
    box(stick,[0,.512*length,.031],width*.37,length*.954,.012,outer?brass:cinnabar);
    for(const s of [-1,1])box(stick,[s*width*.43,.55*length,.034],.01,length*.842,.009);
    for(const y of [.52,1.59,2.02,outer?5.31:2.117]){
      box(stick,[0,y,.037],width+.009,.039,.013);
      if(y===1.59)ball(stick,[0,1.73,.029],[.041,.084,.021],brass,10);
    }
    return batch(stick);
  });
  ball(pivot,[0,0,.054],[.263,.263,.133],wood);
  loopWire(pivot,[0,0,.189],.173,.032);
  ball(pivot,[0,0,.183],[.134,.134,.075],brass);
  ball(pivot,[0,0,.244],.069,cinnabar);
  const pendant=group(pivot,0,0,.109),rnd=randomStream(752);
  loopWire(pendant,[0,-.235,0],.074,.019);
  for(let i=0;i<2;i++){
    const s=i?1:-1;
    tube(pendant,[[0,-.272,0],[s*.075,-.387,0],[s*.031,-.526,0],[0,-.557,0]],.012,cinnabar);
  }
  ball(pendant,[0,-.572,0],.086);
  ball(pendant,[0,-.737,0],[.118,.141,.115],cinnabar);
  cyl(pendant,[0,-.826,0],.126,.105,.101);
  for(let j=0;j<47;j++){
    const a=j*2.4,r=.118*rnd(),x=r*cos(a),z=r*sin(a),b=1.24+rnd()*.78;
    tube(pendant,[[x,-.847,z],[x*1.36,-1.053,z*1.43],[x*b,-1.44-.105*rnd(),z*b]],.013,j%11?cinnabar:brass,6,4);
  }
  batch(pendant);batch(pivot);
  return {leaf,sticks,pendant};
}
const axis=v(0,1,0);
export function openFan(o,lights,t,entry){
  const m=fanMotion(t,entry);
  const fabric=(q,w)=>fanPoint(m,q,2.267+3.206*w+.068*(1-cos(q*PI*2))*w);
  o.leaf((u,w)=>fabric(u*10-5,w));
  for(const [i,stick] of o.sticks.entries()){
    const r=i===0||i===10?5.53:2.551;
    const a=fanPoint(m,i-5,r,.009);
    const d=v(a[0],a[1]-fanPivot,a[2]);
    stick.scale.y=d.length()/r;
    stick.quaternion.setFromUnitVectors(axis,d.normalize());
    stick.rotateY(m.slope);
  }
  o.pendant.rotation.z=.076*sin(t*1.04)+.341*(1-m.u)*sin(entry*6.99);
  lights.jewel([0,fanPivot,.299],.238,gold,.968);
  for(let i=0;i<=10;i++){
    const p=fanPoint(m,i-5,5.424,.014);
    lights.jewel(p,.129,snow,.631+.31*cos(t*1.68-i*.91));
  }
}

export const lensGLSL=`
uniform vec4 optics;
uniform float horizon,stage;
vec4 panorama(vec3 eye){
  if(stage>.5)return projectionMatrix*vec4(eye,1.);
  float r=max(length(eye.xz),.001);
  // atan(y,x) is undefined for x == 0 on some mobile and Metal GPUs.
  // The single-argument form stays continuous through both side views.
  float acute=atan(abs(eye.x)/max(.000001,abs(eye.z)));
  float a=(eye.x<0.?-1.:1.)*(eye.z>0.?3.14159265359-acute:acute);
  vec2 p=vec2(a*(1.+optics.z*a*a)/optics.x,eye.y/r*(1.+optics.w*a*a))*2.*optics.y;
  p.y+=1.-2.*horizon;
  return vec4(p*r,r*.9996-.034,r);
}`;
export const paperVS=`
${lensGLSL}
uniform float plane;
varying vec2 st;
varying vec3 eye,face;
void main(){
  st=uv;
  vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
  eye=-p;face=normalMatrix*normal;
  vec4 wide=panorama(p);
  vec4 flatPrint=vec4(p.xy*vec2(1./optics.x,1.)*2.*optics.y,-p.z*.9996-.034,-p.z);
  gl_Position=stage>.5?wide:mix(wide,flatPrint,plane);
}`;
export const paperFS=`
uniform sampler2D image;
uniform float stage,lit,hover,touch,plane,opacity,reverse,defocus;
uniform vec2 grip;
uniform vec4 swell,echo,film,crease;
uniform float finish,selvedge,glassBack;
varying vec3 eye,face;
varying vec2 st;
// Paired light and shade reveal a travelling crease on white as well as
// black inks. The asymmetry makes a grazing reflection instead of a halo.
float silverBand(float d,float width){
  float t=d/width;
  return exp2(-t*t);
}
vec2 caustic(vec4 wave,vec2 px){
  if(wave.w<=.0001)return vec2(0.);
  vec2 q=px-wave.xy*vec2(.7,1.);
  float r=length(q);
  vec2 dir=q/max(.0001,r);
  float bias=dot(dir,vec2(-.58,.813));
  float d=r-wave.z+wave.z*dir.x*dir.y*(.042+.031*dir.x);
  float spread=.007+.035*wave.z;
  float ridge=silverBand(d,spread);
  float glint=silverBand(d+.002,spread*.25);
  float wash=silverBand(d-.014,spread*3.35);
  float shade=silverBand(d+spread*1.92,spread*1.8);
  float lobe=.065+.935*pow(abs(bias),2.6);
  float start=silverBand(r,.056)*silverBand(wave.z,.097);
  float radiance=lobe*(.155*ridge+.141*glint+.11*wash)+.28*start;
  float fold=(.012+.108*lobe)*shade+.022*wash*lobe;
  return vec2(radiance,fold)*wave.w;
}
vec3 ripples(vec3 ink){
  vec2 p=st*vec2(.7,1.);
  vec2 light=caustic(swell,p)+caustic(echo,p);
  vec3 shade=vec3(1.,.886,.745)*light.y;
  vec3 pearly=vec3(.888,.954,1.)*light.x;
  return ink*(1.-shade)+pearly*(1.-.83*ink);
}
float grain(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z)-.5;
}
vec3 vellum(vec3 ink,float edge){
  // The reverse sees the same image through an unprinted fibre layer.
  // Its winding supplies the mirror, so registration survives any fold.
  // Pressure reveals ink through the back at the original grip.
  vec2 q=(st-grip)*vec2(.7,1.);
  float hold=.629*film.z*exp2(-dot(q,q)*mix(95.,46.,film.z))
      *(1.-.71*smoothstep(.025,1.6,film.w));
  float mottling=grain(floor(st*vec2(755.,1080.)))*.026+
                 grain(floor(st*vec2(162.,1576.)))*.011;
  float field=1.-.058*dot(st-.5,st-.5)+.024*(st.y-.5);
  vec3 fibres=vec3(1.,.998,.987)*(field+mottling);
  vec3 ghost=mix(texture2D(image,st,1.8).rgb,ink,.32+hold);
  return mix(fibres,ghost,.093+hold)+vec3(.036,.042,.055)*edge;
}
vec3 reliefLight(vec3 paper,float edge){
  vec3 n=normalize(face);
  if(!gl_FrontFacing)n=-n;
  vec3 v=normalize(eye);
  vec3 r=reflect(-v,n);
  float grazing=pow(max(0.,1.-abs(dot(n,v))),3.);
  float tilt=clamp(length(n.xy)*1.27,0.,1.);
  float light=clamp(dot(n,vec3(-.49,.36,.81)),0.,1.);
  float castShade=0.;
  if(film.w>.1){
    // Project the rolled free edge back onto the still-flat paper.
    vec2 p=(st-.5)*vec2(.7,1.),axis=crease.xy;
    float d=dot(p,axis)-crease.z;
    vec2 border=(vec2(.35,.5)-p*sign(axis))/max(abs(axis),vec2(.0001));
    float reach=max(0.,min(border.x,border.y)+d);
    float radius=crease.w;
    float scale=clamp(radius/.055,.21,1.);
    float a=min(film.w,reach/radius);
    float tangent=reach-a*radius;
    float z=radius*(1.-cos(a))+tangent*sin(a);
    float foot=radius*sin(a)+tangent*cos(a)-.029*scale-.19*z;
    float blur=.018*scale+.32*z;
    castShade=smoothstep(foot-blur,foot+blur,d)*(1.-smoothstep(.0,.065*scale,d))*
         smoothstep(.003*scale,.07*scale,z)*(.13+.18*silverBand(d,.064*scale));
  }
  float streak=r.x+.42*r.y-.46;
  float glint=(.12*silverBand(streak,.23)+.146*silverBand(streak,.059))*tilt;
  float shine=glint+.207*grazing+.087*edge*tilt;
  float shade=(.81-light)*.58+.151*tilt+castShade;
  vec3 litPaper=paper*(1.-shade*vec3(1.,.952,.89))+vec3(.855,.928,1.)*shine;
  return mix(paper,litPaper,film.x*film.y);
}
void main(){
  // A cylindrical lens has a seam behind the camera. Cull fragments of
  // a triangle straddling it before they can span the entire view.
  if(stage<.5&&plane<.05&&eye.z<-.731*length(eye.xz))discard;
  vec2 uv=mix(st,vec2(1.-st.x,st.y),reverse);
  vec2 offset=st-.5;
  vec2 margin=abs(offset)-vec2(.493,.4951);
  float roundEdge=length(max(margin,0.))+min(max(margin.x,margin.y),0.)-.0049;
  float fw=max(.00001,fwidth(roundEdge));
  float alpha=1.-smoothstep(-fw*.6,fw*.6,roundEdge);
  if(alpha<.01)discard;
  vec3 color=texture2D(image,uv,defocus).rgb;
  float soft=pow(max(0.,1.-abs(offset.x*1.6)),3.);
  float edge=1.-smoothstep(.0005,fw*1.1+.0013,abs(roundEdge));
  float light=lit*(1.-.12*offset.x*offset.x+.015*offset.y);
  vec3 rim=vec3(.76,.85,1.);
  vec3 sheet=color*light+rim*(edge*(.12+hover*.31)+.017*soft);
  float coverage=opacity;
  if(finish>.5 && plane<.9999){
    vec3 v=normalize(eye),n=normalize(face);
    float nv=dot(n,v);
    if(glassBack>.5&&!gl_FrontFacing){
      // Only the faint, frosted reverse of the card is visible through glass.
      vec3 fibre=texture2D(image,st,4.4).rgb;
      float lum=dot(fibre,vec3(.233,.62,.147));
      gl_FragColor=vec4(mix(fibre,vec3(.233,.329,.451)*lum,.61),coverage*alpha*.148);
      return;
    }
    if(nv<0.)n=-n;
    float cosV=abs(nv),fres=pow(1.-min(1.,cosV),3.);
    vec3 refl=reflect(-v,n);
    vec3 key=normalize(vec3(-.54,.72,.69)),fill=normalize(vec3(.84,.19,.43));
    float diffuse=.65+.364*max(0.,dot(n,key))+.106*max(0.,dot(n,fill));
    float left=exp((dot(refl,normalize(vec3(-.68,.553,.44)))-1.)*23.);
    float right=exp((dot(refl,normalize(vec3(.87,.57,.05)))-1.)*71.);
    float streak=refl.x+.28*refl.y-.92;
    float glint=exp(-streak*streak*116.)*max(0.,refl.y+.39);
    float shine=left*.88+right*.71+glint*.5;
    vec3 foil=finish>2.5?vec3(1.,.756,.411):vec3(.83,.948,1.);
    float band=1.-smoothstep(.0048,.0056+fw,abs(roundEdge));
    float tight=1.-smoothstep(.00074,.0013+fw*.75,abs(roundEdge));
    float sheen=finish<1.5?.038:finish<2.5?.125:finish<3.5?.071:finish<4.5?.043:.085;
    if(finish>3.5&&finish<4.5){
      diffuse+=.105*exp(-7.*dot(offset,offset));
      diffuse-=.098*pow(abs(cos(st.y*31.416)),18.);
    }
    if(finish>2.5&&finish<3.5)diffuse+=.084*pow(abs(dot(refl,normalize(vec3(.52,.31,.84)))),5.);
    vec3 spec=mix(vec3(.73,.846,1.),foil,.52)*sheen*(shine+fres*.66);
    vec3 varnish=color*diffuse+spec;
    varnish=mix(varnish,foil*(.31+.44*diffuse+.48*shine+.29*fres),selvedge*band*.72);
    varnish+=foil*tight*(.118+.39*selvedge+.236*hover);
    sheet=varnish*lit;
  }
  vec3 finalColor=mix(sheet,color,plane)+rim*touch*.075*edge;
  if(film.x>.0001){
    if(!gl_FrontFacing){
      finalColor=mix(finalColor,vellum(color,edge),film.x);
      coverage*=1.-film.x*(.066-.024*edge);
    }
    if(film.y>.0001)finalColor=reliefLight(finalColor,edge);
  }
  if(plane>.1 && swell.w+echo.w>.0001){
    finalColor=mix(finalColor,ripples(finalColor),smoothstep(.1,.91,plane));
  }
  gl_FragColor=vec4(finalColor,coverage*alpha);
}`;

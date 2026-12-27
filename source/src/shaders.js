const atmosphere = /* glsl */ `
uniform float time, storm, mist, flash;
uniform vec3 strike, haze;
uniform sampler2D field;
float fb(vec2 p){return texture2D(field,p).r;}
`
export const skyVert = /* glsl */ `
varying vec3 vRay;
void main(){
  vRay=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
  gl_Position.z=gl_Position.w;
}`
export const skyFrag =
  atmosphere +
  /* glsl */ `
varying vec3 vRay;
uniform float wind;
void main(){
  vec3 ray=normalize(vRay);
  float y=max(ray.y,0.);
  vec2 uv=ray.xz/(y+.17)*.25;
  vec2 drift=vec2(wind,.17*wind);
  vec2 q=uv+drift;
  vec2 warp=vec2(fb(q*.83),fb(q*.67+.4))-.5;
  q+=.19*warp;
  float top=fb(q*.54+.2)+.39*fb(q*1.8-.5*drift)+.16*fb(q*4.7)+.064*fb(q*12.);
  float base=fb(uv*1.3+.27*warp+1.6*drift)+.29*fb(q*4.)+.09*fb(q*9.1);
  float cover=smoothstep(.37,1.12,top+storm*.19);
  float shadow=smoothstep(.49,1.,base+storm*.14);
  float light=pow(max(0.,dot(ray,normalize(vec3(-.7,.26,-1.)))),4.);
  vec3 silver=vec3(.41,.64,.88)*(.34+light*.57);
  vec3 graphite=vec3(.012,.028,.059)*(1.-storm*.55);
  vec3 cloud=mix(silver,graphite,cover);
  cloud=mix(cloud,graphite*.62,shadow*.88);
  cloud*=1.19-.87*storm;
  cloud+=vec3(.056,.08,.105)*pow(1.-shadow,4.)*(1.-cover);
  cloud*=1.-.56*smoothstep(.08,.69,y);
  float fog=exp(-y*(19.-mist*9.));
  vec3 col=mix(cloud,haze*(.85+.18*light),mix(fog,1.,.42*smoothstep(.47,1.,mist)));
  col+=vec3(.55,.73,1.)*flash*(.24+5.*pow(max(0.,dot(strike,ray)),22.))*(1.2-.83*shadow);
  gl_FragColor=vec4(col,min(1.,flash*4.));
}`

export const seaVert = /* glsl */ `
uniform float waveTime,storm;
varying vec3 vWorld, vNormalSea;
varying float vCrest;
const float tau=6.2831853;
void swell(vec2 axis, float lengthWave, float amp, float phase, inout vec3 p,
           inout vec3 tangent, inout vec3 binormal, inout float crest){
  vec2 d=normalize(axis);
  float k=tau/lengthWave;
  float a=amp*(.09+storm*1.24);
  float f=k*dot(d,position.xz)-sqrt(9.81*k)*waveTime+phase;
  float s=sin(f), c=cos(f);
  float chop=.78;
  p+=vec3(chop*d.x*c,s,chop*d.y*c)*a;
  vec3 diff=k*a*vec3(-chop*d.x*s,c,-chop*d.y*s);
  tangent+=d.x*diff;
  binormal+=d.y*diff;
  crest+=k*amp*s;
}
void main(){
  vec3 p=position, t=vec3(1,0,0), b=vec3(0,0,1);
  float crest=0.;
  swell(vec2(.64,.63),14.8,.74,.4,p,t,b,crest);
  swell(vec2(-.43,1.),8.1,.34,1.7,p,t,b,crest);
  swell(vec2(.93,-.25),5.7,.21,.9,p,t,b,crest);
  swell(vec2(.23,.87),3.4,.102,4.1,p,t,b,crest);
  swell(vec2(.87,.52),2.1,.055,1.2,p,t,b,crest);
  swell(vec2(-.22,.98),1.33,.026,3.2,p,t,b,crest);
  swell(vec2(.54,.13),.89,.016,2.7,p,t,b,crest);
  vCrest=crest;
  vWorld=p;
  vNormalSea=normalize(cross(b,t));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
export const seaFrag =
  atmosphere +
  /* glsl */ `
uniform float waveTime, density;
uniform vec3 lantern, beamDir, spotColor;
uniform vec2 spotCone;
varying vec3 vWorld, vNormalSea;
varying float vCrest;
void main(){
  vec3 eye=cameraPosition-vWorld;
  float dist=length(eye);
  vec3 V=eye/dist;
  vec2 p=vWorld.xz, uv=p*vec2(.115,.18);
  vec2 flow=waveTime*vec2(.037,.023);
  vec3 n1=texture2D(field,uv*.54-flow).rgb;
  vec3 n2=texture2D(field,uv*1.57+flow.yx).rgb;
  vec3 n3=texture2D(field,uv*4.9-flow).rgb;
  vec3 n4=texture2D(field,uv*11.+flow).rgb;
  vec2 ripple=(n1.gb-.5)+.64*(n2.gb-.5)+.36*(n3.gb-.5);
  vec3 N=normalize(vNormalSea+vec3(ripple.x,0.,ripple.y)*(.18+.78*storm));
  float fresnel=.028+.94*pow(1.-clamp(dot(N,V),0.,1.),4.);
  vec3 R=reflect(-V,N);
  float sky=exp(-max(R.y,0.)*3.);
  float silver=pow(max(0.,dot(R,normalize(vec3(-.5,.33,-1.)))),8.);
  vec3 reflection=haze*(.21+sky*.85+silver*.78);
  vec3 water=mix(vec3(.001,.009,.019),vec3(.005,.064,.106),
    smoothstep(-.92,1.4,vWorld.y)*(.22+.68*max(0.,N.z)));
  water+=vec3(.002,.045,.062)*smoothstep(.17,.75,vCrest);
  vec3 col=mix(water,reflection,fresnel);

  float shore=length(p/vec2(10.1,7.1));
  float wash=1.-smoothstep(.92,1.49,shore+.21*(n1.r-.5));
  float grit=(n1.r-.5)*.68+(n2.r-.5)*.47+(n3.r-.5)*.32;
  float white=vCrest+grit+.36*wash;
  float cap=smoothstep(.74-.38*storm,.97-.38*storm,white);
  cap*=.18+.82*storm;
  float foam=clamp(cap+wash*smoothstep(-.12,.21,grit+.04+vWorld.y*.14)*(.39+.63*storm),0.,1.);
  float bubbles=.24+.76*smoothstep(-.18,.18,grit+n3.r+n4.r-.98);
  float specks=smoothstep(.65,.89,n4.r+grit+.13*(n3.r-.5));
  foam=clamp(foam+specks*storm*(.14+.4*wash),0.,1.);
  col=mix(col,vec3(.42,.57,.66)*bubbles*(.6+.4*N.y),foam);
  col*=.56+.44*smoothstep(.75,1.48,shore);
  col*=1.+flash*(.85+2.*pow(max(0.,dot(R,strike)),9.));

  // Evaluate the actual spotlight's cone, radiance and falloff on the displaced surface.
  vec3 path=vWorld-lantern;
  float d=length(path);
  vec3 L=-path/d;
  float spot=smoothstep(spotCone.x,spotCone.y,dot(-L,beamDir));
  float glint=pow(max(0.,dot(N,normalize(V+L))),55.);
  float facing=max(0.,dot(normalize(p),normalize(cameraPosition.xz)));
  float mirror=pow(facing,38.)*smoothstep(5.,9.,length(p));
  vec3 warm=spotColor/(d*d);
  col+=warm*spot*(.13*max(dot(N,L),0.)+.22*foam+1.85*glint);
  col+=vec3(1.,.44,.12)*mirror*(.72*glint+.027*foam+.009);
  // Blend the far mesh into the horizon even on clear days.
  float fog=max(smoothstep(145.,430.,dist),1.-exp(-density*density*dist*dist));
  col=mix(col,haze*(.85+.18*pow(max(0.,dot(normalize(-V),normalize(vec3(-.7,.26,-1.)))),4.)+flash*.5),fog);
  gl_FragColor=vec4(min(col,vec3(1.45)),0.);
}`

// A ray integral approximated by the projected chord of each cone slice.
export const beamVert = /* glsl */ `
varying vec3 vPos;
void main(){
  vPos=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`
export const beamFrag = /* glsl */ `
uniform vec3 lantern, beamDir;
uniform float mist;
varying vec3 vPos;
void main(){
  vec3 delta=vPos-lantern;
  float axial=dot(delta,beamDir);
  vec3 radial=normalize(delta-beamDir*axial);
  vec3 view=normalize(cameraPosition-vPos);
  float parallel=dot(beamDir,view);
  vec3 perp=view-beamDir*parallel;
  float slope=9.61/86.;
  float chord=clamp((slope*parallel-dot(perp,radial))/max(.001,length(perp)+slope*parallel),0.,1.);
  float core=pow(chord,5.)+.36*pow(chord,1.6);
  float decay=exp(-axial*(.057+mist*.023))*(1.-smoothstep(48.,85.,axial));
  float intensity=(.31+1.75*mist)*decay*core;
  intensity*=1.-.37*smoothstep(.6,1.,mist);
  gl_FragColor=vec4(vec3(1.,.59,.21)*intensity,1.);
}`

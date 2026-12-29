// Single scattering with a Chapman approximation for the light path, plus a small multiple-scattering term.
// Lengths are in planet radii: the surface is 1.
export const ATMO = /* glsl */ `
uniform vec3 uRay; uniform float uMie; uniform vec3 uMieCol; uniform vec3 uAbs; uniform float uH; uniform float uTop; uniform float uG;
float chap(float X,float h,float c){ float cc=sqrt(X+h); if(c>=0.0) return cc/(cc*c+1.0)*exp(-h); float x0=sqrt(max(1.0-c*c,0.0))*(X+h); float c0=sqrt(x0); return 2.0*c0*exp(min(X-x0,40.0))-cc/(1.0-cc*c)*exp(-h); }
vec3 ext(){ return uRay+vec3(uMie)*1.1+uAbs; }
vec3 sunT(vec3 p,vec3 L){ float r=length(p); float c=dot(p,L)/r; float d=chap(1.0/uH,max(r-1.0,0.0)/uH,c)*uH; vec3 T=exp(-ext()*d); float hz=sqrt(max(1.0-1.0/max(r*r,1.0),0.0)); return T*smoothstep(-.012,.012,c+hz); }
vec2 sph(vec3 o,vec3 d,float R){ float b=dot(o,d); vec3 q=o-b*d; float h=R*R-dot(q,q); if(h<0.0)return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
float softOcc(vec3 p,vec3 L);
vec3 scatter(vec3 o,vec3 d,float t0,float t1,vec3 L,int N,float jit,out vec3 T){
  T=vec3(1); vec3 S=vec3(0); float mu=dot(d,L); float pr=.0597*(1.0+mu*mu); float g=uG; float pm=.0796*(1.0-g*g)/pow(max(1.0+g*g-2.0*g*mu,1e-3),1.5);
  float dt=(t1-t0)/float(N); for(int i=0;i<N;i++){ vec3 p=o+d*(t0+(float(i)+jit)*dt); float r=length(p); float rho=exp(-max(r-1.0,0.0)/uH)*dt; vec3 e=ext()*rho; vec3 st=exp(-e); vec3 Ls=sunT(p,L); float occ=softOcc(p,L);
    vec3 src=(uRay*pr+uMieCol*uMie*pm)*Ls+(uRay+uMieCol*uMie)*.0796*.20*sqrt(Ls)*smoothstep(-.12,.40,dot(p,L)/r); S+=T*src*occ*(1.0-st)/max(ext(),1e-4); T*=st; }
  return S; }
`;
export const OCC = /* glsl */ `
uniform vec4 uOcc[8]; uniform int uOccN; // other bodies, in this planet's units: eclipses and moon shadows
float softOcc(vec3 p,vec3 L){ float v=1.0; for(int i=0;i<8;i++){ if(i>=uOccN)break; vec3 c=uOcc[i].xyz-p; float a=dot(c,L); if(a<=0.0)continue; float d=length(c-a*L); float s=a*.034, w=uOcc[i].w; v*=mix(.38,1.0,smoothstep(w*.35-s,w*1.15+s,d)); } return v; }
`;

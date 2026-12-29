// Shared GLSL. Everything procedural is built from these; nothing is a downloaded texture.
export const NOISE = /* glsl */ `
#define PI 3.14159265359
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v ^= v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 hash33(vec3 p){ return vec3(pcg3(uvec3(ivec3(floor(p))+ivec3(32768)))) * (1.0/4294967295.0); }
float hash13(vec3 p){ return hash33(p).x; }
// Gradient noise, about -1..1
vec3 g3(vec3 i){ return normalize(hash33(i)*2.0-1.0+1e-4); }
float gn(vec3 p){
  vec3 i=floor(p), f=p-i; vec3 u=f*f*f*(f*(f*6.0-15.0)+10.0);
  return 1.5*mix(mix(mix(dot(g3(i),f),dot(g3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
    mix(dot(g3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(g3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
    mix(mix(dot(g3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(g3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
    mix(dot(g3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(g3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);
}
const mat3 ROT = mat3(0.00,0.80,0.60,-0.80,0.36,-0.48,-0.60,-0.48,0.64);
float fbm(vec3 p,int oct,float gain){ float a=1.0,s=0.0,n=0.0; for(int i=0;i<oct;i++){ s+=a*gn(p); n+=a; p=ROT*p*2.03+17.1; a*=gain; } return s/n; }
float ridged(vec3 p,int oct,float gain){ float a=1.0,s=0.0,n=0.0,w=1.0; for(int i=0;i<oct;i++){ float r=1.0-abs(gn(p)); r*=r; s+=a*r*w; n+=a; w=clamp(r*1.6,0.0,1.0); p=ROT*p*2.07+9.2; a*=gain; } return s/n; }
vec3 warp3(vec3 p,float f,int o){ return vec3(fbm(p*f+1.7,o,.5),fbm(p*f+31.3,o,.5),fbm(p*f+73.9,o,.5)); }
// Cellular: x=F1, y=F2, z=cell id
vec3 cell(vec3 p){ vec3 i=floor(p),f=p-i; float a=9.0,b=9.0,id=0.0; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 o=vec3(x,y,z),h=hash33(i+o),r=o+h-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h.x;}else if(d<b)b=d; } return vec3(sqrt(a),sqrt(b),id); }
// Divergence-free flow on the sphere
vec3 curl(vec3 p,int o){ const float e=.01; float n=fbm(p,o,.5); vec3 g=vec3(fbm(p+vec3(e,0,0),o,.5)-n,fbm(p+vec3(0,e,0),o,.5)-n,fbm(p+vec3(0,0,e),o,.5)-n)/e; return cross(normalize(p),g); }
mat3 rotAxis(vec3 a,float t){ float c=cos(t),s=sin(t),k=1.0-c; return mat3(c+a.x*a.x*k,a.y*a.x*k+a.z*s,a.z*a.x*k-a.y*s,a.x*a.y*k-a.z*s,c+a.y*a.y*k,a.z*a.y*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,c+a.z*a.z*k); }
float sat(float x){return clamp(x,0.0,1.0);} vec3 sat(vec3 x){return clamp(x,0.0,1.0);}
`;

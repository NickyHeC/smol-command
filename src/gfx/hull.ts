import * as THREE from 'three';
import { NOISE } from './noise.ts';
/** The one material every built thing wears, and the one shadow map that follows whatever the camera is looking at. */
export class HullLight {
  size: number; target: THREE.WebGLRenderTarget; cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100); depthMat: THREE.ShaderMaterial; depthInst: THREE.ShaderMaterial; matrix = new THREE.Matrix4(); radius = 40; center = new THREE.Vector3();
  uniforms = { uSun: { value: new THREE.Vector3() }, uE: { value: 33 }, uFill: { value: new THREE.Vector3(.36, .40, .47) }, uFillDir: { value: new THREE.Vector3(.45, -.62, -.40).normalize() }, uAmb: { value: new THREE.Vector3(.050, .054, .062) }, tShadow: { value: null as THREE.Texture | null }, uShadowM: { value: this.matrix }, uShadowT: { value: 1 / 4096 }, uTime: { value: 0 }, uPoint: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uSolid: { value: 1 }, tEnv: { value: null as THREE.Texture | null }, uPointC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } };
  constructor(sun: THREE.Vector3, size = 4096) {
    this.size = size;
    this.uniforms.uSun.value.copy(sun); this.target = new THREE.WebGLRenderTarget(this.size, this.size, { depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType }); this.target.depthTexture = new THREE.DepthTexture(this.size, this.size, THREE.FloatType); this.uniforms.tShadow.value = this.target.depthTexture;
    const fs = `void main(){ gl_FragColor=vec4(1.0); }`; this.depthMat = new THREE.ShaderMaterial({ vertexShader: `void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`, fragmentShader: fs, side: THREE.DoubleSide }); this.depthInst = new THREE.ShaderMaterial({ vertexShader: `void main(){ gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }`, fragmentShader: fs, side: THREE.DoubleSide });
  }
  render(r: THREE.WebGLRenderer, casters: THREE.Scene) {
    const R = this.radius, s = this.uniforms.uSun.value; this.cam.left = this.cam.bottom = -R; this.cam.right = this.cam.top = R; this.cam.near = .1; this.cam.far = R * 8; this.cam.position.copy(this.center).addScaledVector(s, R * 4); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.center); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); this.uniforms.uShadowT.value = 1 / this.size; r.setRenderTarget(this.target); r.clear(); r.render(casters, this.cam); /* Only now: the first drawing with this camera settles which way its depth runs. */ this.matrix.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); r.setRenderTarget(null);
    (this.uniforms as any).uShadowR ??= { value: R }; (this.uniforms as any).uShadowR.value = R;
  }
}
export function hullMaterial(light: HullLight, o: { windows?: number; tint?: [number, number, number]; band?: [number, number, number]; scale?: number; wear?: number; instanced?: boolean; seed?: number; plate?: number; /** Never drawn part built. Leaving out the test for that lets the graphics chip skip whatever is hidden behind something else. */ whole?: boolean } = {}) {
  (light.uniforms as any).uShadowR ??= { value: 40 };
  return new THREE.ShaderMaterial({
    uniforms: { ...light.uniforms, uTint: { value: new THREE.Vector3(...(o.tint ?? [.885, .91, .95])) }, uSolid: { value: 1 }, uBand: { value: new THREE.Vector3(...(o.band ?? [.70, .71, .73])) }, uS: { value: o.scale ?? 1 }, uWear: { value: o.wear ?? .10 }, uWin: { value: o.windows ?? 1 }, uSeed: { value: o.seed ?? 0 }, uPower: { value: 1 }, uPl: { value: o.plate ?? 1 } } as Record<string, THREE.IUniform>,
    side: THREE.DoubleSide, defines: o.whole ? { WHOLE: 1 } : {},
    vertexShader: /* glsl */ `attribute vec4 aux; varying vec3 vW,vN,vL; varying vec2 vU; varying vec4 vA; varying vec4 vI; varying float vR;
#ifdef USE_INSTANCING
attribute vec4 aInst;
#endif
void main(){ mat4 m=modelMatrix; vI=vec4(1.0,0.0,0.0,1.0); vR=0.0;
#ifdef USE_INSTANCING
m=modelMatrix*instanceMatrix; vI=aInst; vR=floor(aInst.y/128.0); vI.y-=vR*128.0;
#endif
vec4 w=m*vec4(position,1.0); vW=w.xyz; vN=mat3(m)*normal; vL=position; vU=uv; vA=aux; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `precision highp float; precision highp int; varying vec3 vW,vN,vL; varying vec2 vU; varying vec4 vA; varying vec4 vI; varying float vR;
uniform vec3 uSun,uFill,uFillDir,uAmb,uTint,uBand; uniform samplerCube tEnv; uniform float uPl,uSolid,uE,uS,uWear,uWin,uTime,uSeed,uShadowT,uShadowR,uPower; uniform sampler2D tShadow; uniform mat4 uShadowM; uniform vec4 uPoint[6]; uniform vec3 uPointC[6];
${NOISE}
float h2(vec2 p){ return hash13(vec3(p,uSeed+3.0)); } float n2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float f2(vec2 p){ return n2(p)*.5+n2(p*2.1+7.0)*.28+n2(p*4.3+3.0)*.22; }
// Plates: a coarse grid, some cells cut again. Returns distance to the nearest seam and a plate id.
vec2 plates(vec2 u,vec2 c,out vec2 g){ float row=floor(u.y/c.y); u.x+=h2(vec2(row,5.0))*c.x; vec2 i=floor(u/c),f=u/c-i; float id=h2(i+13.0); vec2 s=c; for(int k=0;k<2;k++){ float q=h2(i*1.7+float(k)*9.1+id*31.0); if(q<.33){ f.x*=2.0; float b=floor(f.x); f.x-=b; s.x*=.5; id=fract(id*7.31+b*.37+.1);} else if(q<.6){ f.y*=2.0; float b=floor(f.y); f.y-=b; s.y*=.5; id=fract(id*5.17+b*.41+.2);} } vec2 e=min(f,1.0-f)*s; g=e.x<e.y?vec2(f.x<.5?-1.0:1.0,0.0):vec2(0.0,f.y<.5?-1.0:1.0); return vec2(min(e.x,e.y),id); }
float shadow(vec3 p,vec3 N){ float tx=2.0*uShadowR*uShadowT; vec4 q=uShadowM*vec4(p+N*tx*1.8+uSun*tx*1.2,1.0); vec3 s=q.xyz; s.xy=s.xy*.5+.5; if(s.x<.002||s.x>.998||s.y<.002||s.y>.998) return 1.0; float a=hash13(vec3(gl_FragCoord.xy,1.0))*6.283; float v=0.0; for(int i=0;i<9;i++){ float r=sqrt((float(i)+.5)/9.0)*1.9; float t=float(i)*2.4+a; float d=textureLod(tShadow,s.xy+vec2(cos(t),sin(t))*r*uShadowT,0.0).r; 
#ifdef USE_REVERSED_DEPTH_BUFFER
v+=step(d,s.z+.00002);
#else
v+=step(s.z*.5+.5-.00002,d);
#endif
} return v/9.0; }
vec3 env(vec3 d,float r){ // the giant's lit face, a long band of the galaxy, and black: what silver out here would really mirror, drawn soft
  float g=dot(d,uFillDir); float w=mix(.10,.55,r); vec3 c=uFill*1.15*smoothstep(.62-w,.80+w*.4,g); float h=dot(d,normalize(vec3(.12,.96,.22))); c+=vec3(.32,.35,.40)*exp(-pow((h-.10)/(.16+r*.5),2.0))*.85; c+=vec3(.10,.11,.13)*(.5+.5*h); c+=textureLod(tEnv,d,r*7.0).rgb*1.2; return c; }
float D(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.0)+1.0; return a2/(PI*d*d); } float G(float nl,float nv,float a){ float k=(a+1.0)*(a+1.0)*.125; return .25/((nl*(1.0-k)+k)*(nv*(1.0-k)+k)); }
void main(){
  vec3 Ng=normalize(vN); vec3 V=normalize(cameraPosition-vW); if(dot(Ng,V)<0.0) Ng=-Ng; vec2 u=vU/uS; float px=max(length(dFdx(u)),length(dFdy(u)))+1e-6; int m=int(vA.x+.5); float part=fract(vA.y*.61803+vI.y*.37); float wear=vA.z;
  vec3 dpx=dFdx(vW),dpy=dFdy(vW); vec2 dux=dFdx(vU),duy=dFdy(vU); vec3 T=dpx*duy.y-dpy*dux.y; T=normalize(T-Ng*dot(Ng,T)+1e-7); vec3 B=cross(Ng,T); vec3 B2=dpy*dux.x-dpx*duy.x; if(dot(B,B2)<0.0)B=-B;
  float frontier=0.0; float solid=min(vI.w,uSolid);
#ifndef WHOLE
  if(solid<.999){ vec2 gg; bool ship=vI.w<uSolid; vec2 W=plates(u*1.35+part*3.0,ship?vec2(.13,.09):vec2(.62,.42),gg); float k=ship?W.y*.16+.84*sat(.5-vL.z*.42):W.y*.55+.45*f2(vL.zy*2.6+vI.y*3.0); k=clamp(k*1.15-.05,0.0,.995); if(k>solid) discard; frontier=smoothstep(.10,.0,solid-k)*smoothstep(0.0,.06,solid)*smoothstep(1.0,.9,solid); }
#endif
  vec3 alb=uTint; float rough=.52,metal=0.0; vec3 emis=vec3(0); vec2 bump=vec2(0);
  float far=smoothstep(.05,.22,px); // plates fade into an average before they alias
  float big=f2(u*.35+part*17.0), grime=f2(vec2(u.x*3.1,u.y*.33)+part*9.0);
  if(m==0||m==7||m==1||m==6||m==4){ // painted metal: one even coat over panels laid in straight courses, their seams running with the hull
    vec2 c=vec2(1.30,.62)*uPl; vec2 f=fract(u/c)-.5; vec2 d=(.5-abs(f))*c; vec2 aw=vec2(fwidth(u.x),fwidth(u.y))+1e-6; float w=.0042*uPl; vec2 l=(1.0-smoothstep(vec2(w),vec2(w)+aw*1.4,d))*min(vec2(1.0),w*2.6/aw); l*=1.0-smoothstep(vec2(.10),vec2(.45),aw/c); float gr=max(l.x,l.y*.85);
    // Beside each seam the coat rolls over the panel's edge and catches the light.
    vec2 roll=exp(-d/(w*3.2))*(1.0-smoothstep(vec2(w*2.0),vec2(w*7.0),aw)); bump+=sign(f)*roll*.10; float id=h2(floor(u/c)+part*31.0);
    if(m==0){ alb=uTint*(1.0+vA.w*.06+(id-.5)*.018); metal=.40; rough=.34; } if(m==4) metal=.40;
    if(m==7){ alb=uBand*(1.0+vA.w*.08); rough=.40; metal=.35; } if(m==1){ alb=vec3(.15,.155,.168)*(1.0+vA.w*.16+(id-.5)*.05); rough=.38; metal=.70; } if(m==6){ alb=vec3(.82,.83,.85); rough=.21; metal=1.0; }
    float soot=smoothstep(.45,.95,grime)*uWear*(1.0-far*.5); alb*=1.0-.10*soot; rough+=.05*soot+(big-.5)*.05; alb*=1.0-(m==0||m==4?.42:.50)*gr; metal*=1.0-gr*.6; if(wear>.5&&m!=6) rough=min(rough,.36); }
  if(m==4){ // a wall with rooms behind it
    alb=uTint*.80; vec2 c=vec2(.115,.20); vec2 i=floor(u/c),f=u/c-i; float room=floor(i.x/ (2.0+floor(h2(vec2(i.y,3.0))*4.0))); float on=step(.40,h2(vec2(room,i.y)+part*50.0)); float deck=step(.22,h2(vec2(i.y*3.0,part*20.0))); vec2 w=smoothstep(vec2(0),vec2(px*1.2)/c+1e-4,.5-vec2(.17,.23)-abs(f-.5)+.0); vec2 a=min(w,1.0); float win=a.x*a.y*deck; float cover=.66*.54*deck; float s=smoothstep(.03,.12,px); win=mix(win,cover*.62,s);
    float t=h2(vec2(room*1.3,i.y+2.0)); vec3 wc=t<.62?vec3(1.0,.70,.40):t<.88?vec3(1.0,.86,.68):vec3(.66,.82,1.0); float br=mix(.35,1.5,h2(vec2(room,i.y+9.0))); float inner=.55+.45*smoothstep(.2,.9,f.y)+.35*(n2(f*vec2(4.,3.)+i*7.0)-.5); on=mix(on,.6,s); emis+=wc*br*inner*on*win*12.0*uWin; alb=mix(alb,vec3(.018),win); rough=mix(rough,.12,win); metal*=1.0-win; bump*=1.0-win; }
  if(m==2){ vec2 w=u*11.0; vec3 q=vec3(w,part*20.0); vec3 k=cell(q); alb=vec3(.80,.52,.20)*(.7+.5*k.z); metal=1.0; rough=.26; bump+=(vec2(fract(k.z*17.0),fract(k.z*29.0))-.5)*.75+(vec2(n2(w*2.0),n2(w*2.0+9.0))-.5)*.5; }
  if(m==3){ float f=fract(u.x*3.2); float l=smoothstep(.02,.02+px*3.2,min(f,1.0-f)); float s=smoothstep(.1,.35,px*3.2); l=mix(l,.93,s); vec2 c=floor(vec2(u.x*3.2/4.0,u.y/.9)); alb=vec3(.70,.71,.73)*(.94+.08*h2(c)); metal=1.0*mix(.35,1.0,l)*1.0; rough=.24; float seam=smoothstep(.012,.012+px,abs(fract(u.y/.9)-.5)*-0.9+.45); alb*=mix(.5,1.0,mix(seam,1.0,s)); emis+=vec3(.075,.006,.001)*uPower*(vA.w)*(.6+.4*l); }
  if(m==5){ alb=vec3(.02); emis+=vA.w<.5?vec3(16.,11.,6.5):vA.w<1.5?vec3(24.,2.2,.8):vA.w<2.5?vec3(1.6,20.,6.):vec3(7.,14.,26.); emis*=vI.x; }
  if(m==8){ alb=mix(vec3(.10,.085,.075),vec3(.24,.17,.13),f2(u*4.0)); metal=.9; rough=.42; emis+=mix(vec3(.16,.42,1.0)*6.0,vec3(.62,.84,1.0)*46.0,pow(sat(dot(Ng,V)),3.0))*vI.z*vI.z*vA.w; }
  if(m==9){ alb=vec3(.008,.011,.018); rough=.07; metal=0.0; emis+=vec3(1.0,.74,.48)*(.25+1.6*smoothstep(.55,.9,fract(vU.x*.55+.2))*h2(floor(vec2(vU.x*.55+.2,1.0))))*uWin; }
  if(m==10){ // a park: grass, trees, a pale path, water; lit by its own lamps so it is never night there
    vec2 q=vU; float land=f2(q*.55+part*9.0), t=n2(q*5.0), wood=smoothstep(.47,.58,f2(q*1.3+part*31.0)); vec3 k=cell(vec3(q*9.0,part*20.0)); float crown=sat(1.0-k.x*1.5), lit=crown-sat(1.0-cell(vec3(q*9.0+vec2(.20,.13),part*20.0)).x*1.5);
    vec3 c=mix(vec3(.034,.046,.023),vec3(.056,.066,.034),t)*(.8+.4*n2(q*31.0)); vec3 tree=mix(vec3(.012,.025,.013),vec3(.034,.052,.022),k.z)*(.30+.95*crown)*(1.0+1.3*lit*(1.0-far)); float tr=max(wood,step(.84,k.z)*smoothstep(.15,.3,crown)); c=mix(c,tree,tr);
    float pw=.007+px*.25, path=(1.0-smoothstep(pw*.6,pw*1.4,abs(land-.5)))*.8, water=smoothstep(.335,.325,f2(q*.6+part*50.0)); c=mix(c,vec3(.15,.13,.105),path*(1.0-tr*.7)); c=mix(c,vec3(.007,.018,.024),water); alb=c; metal=0.0; rough=mix(.95,.10,water);
    vec2 li=floor(q*1.3),lf=fract(q*1.3)-.25-.5*vec2(h2(li+part),h2(li+7.0+part)); emis+=c*vec3(1.0,.84,.60)*(1.0+8.0*exp(-dot(lf,lf)*42.0))*uWin; }
  emis*=(m==4||m==9||m==10)?max(vI.x,0.0):1.0; alb*=mix(1.0,.72,sat(-vI.x)); /* a ship with nothing going on is grey, never dark */
  if(vR>.5&&(m==0||m==1||m==4||m==6||m==7)){ // a ribbon across both wings, swept like their edges; the second four have two
    int n=int(vR+.5); int r=n>4?n-4:n; vec3 c=r==1?vec3(.07,.27,1.0):r==2?vec3(.05,.70,.26):r==3?vec3(1.0,.56,.03):vec3(1.0,.07,.04); float s=vL.z+abs(vL.x)*1.15, w=fwidth(s)+1e-5; float k=smoothstep(-w,w,s+.30)*smoothstep(-w,w,-.10-s)+(n>4?smoothstep(-w,w,s+.56)*smoothstep(-w,w,-.36-s):0.0); k=sat(k); alb=mix(alb,c,k); metal*=1.0-k; rough=mix(rough,.45,k); emis+=c*k*.35; }
  emis+=frontier*vec3(.55,.80,1.25)*(vI.w<uSolid?16.0:1.6); // a new ship is drawn from the nose back, in a line of light
  vec3 N=normalize(Ng+T*bump.x+B*bump.y); rough=clamp(rough,.08,1.0); float a=rough*rough; { float v=length(fwidth(N)); a=sqrt(min(1.0,a*a+min(v*v*.5,.18))); }
  vec3 F0=mix(vec3(.04),alb,metal), dif=alb*(1.0-metal); float nv=max(dot(N,V),.02); vec3 Lo=vec3(0);
  float nl=dot(N,uSun); if(nl>0.0&&dot(Ng,uSun)>-.05){ float sh=shadow(vW,Ng)*smoothstep(-.02,.06,dot(Ng,uSun)); vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0); vec3 F=F0+(1.0-F0)*pow(1.0-vh,5.0); Lo+=(dif/PI*(1.0-F)+F*D(nh,a)*G(nl,nv,a)+(m==0||m==4||m==7?.075:0.0)*D(nh,max(a*.30,.02))*G(nl,nv,.1))*nl*uE*vec3(1.0,.965,.91)*sh; }
  // Light from the giant: broad, so it reads as a second, soft, warm sky.
  float fw=sat(dot(N,uFillDir)*.55+.45); fw*=fw; Lo+=dif*uFill*fw; vec3 R=reflect(-V,N); vec3 Fv=F0+(max(vec3(1.0-rough),F0)-F0)*pow(1.0-nv,5.0); float under=mix(1.0,.55,sat(-dot(N,vec3(0,1,0))*.6)); Lo+=Fv*env(R,rough)*under+dif*uAmb*1.6;
  for(int i=0;i<6;i++){ if(uPoint[i].w<=0.0)continue; vec3 d=uPoint[i].xyz-vW; float r2=dot(d,d); vec3 l=d/sqrt(r2); float k=sat(dot(N,l)*.8+.2); vec3 H=normalize(V+l); Lo+=(dif/PI+F0*D(max(dot(N,H),0.0),max(a,.12))*.25)*k*uPointC[i]/(r2+uPoint[i].w); }
  Lo+=alb*sat(-vI.x)*(.10+.10*nv); // and whichever way it is turned, it can be seen
  gl_FragColor=vec4(max(Lo+emis,0.0),1.0);
}` });
}

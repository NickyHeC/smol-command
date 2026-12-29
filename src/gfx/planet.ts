import * as THREE from 'three';
import { NOISE } from './noise.ts';
import { ATMO, OCC } from './atmo.ts';
import type { PlanetMaps } from './planet-bake.ts';

export interface AtmoSpec { ray: [number, number, number]; mie: number; mieCol: [number, number, number]; abs?: [number, number, number]; H: number; top: number; g: number }
export interface PlanetSpec {
  radius: number; atmo: AtmoSpec | null; tilt: [number, number]; spin: number; phase: number;
  emis?: [number, number, number]; emisHot?: [number, number, number]; emisAlways?: boolean; giant?: boolean; seaGloss?: number; metal?: number;
  ring?: { inner: number; outer: number; gaps: number };
}
export const SUN = 20; // irradiance at the planets, scene units

const VS = /* glsl */ `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp samplerCube;
varying vec3 vW; uniform vec3 uCenter; uniform float uRadius; uniform vec3 uSun; uniform vec3 uFill; uniform vec3 uFillDir; uniform mat3 uBody; uniform float uTime; uniform float uE;
uniform float uReveal; uniform sampler2D tRing; uniform vec3 uRing; // inner, outer, on
${NOISE}${ATMO}${OCC}
// On the chart a world is a drawing until you point at it; then the picture is laid over it from the lit side.
float revK(vec3 p){ return sat(.5-.44*dot(p,normalize(vec3(.35,.80,.50)))+gn(p*7.0)*.05+gn(p*23.0)*.02); }
float ringDens(float r){ float k=texture2D(tRing,vec2(clamp((r-uRing.x)/max(uRing.y-uRing.x,1e-3),.0005,.9995),.5)).r; float e=.004; return uRing.z<.5?0.0:k*smoothstep(uRing.x-e,uRing.x+e,r)*smoothstep(uRing.y+e,uRing.y-e,r); } // read before any choice, so its sharpness is known everywhere
float ringShadow(vec3 p,vec3 L){ if(uRing.z<.5)return 1.0; vec3 up=uBody*vec3(0,1,0); float k=dot(L,up); float t=-dot(p,up)/(abs(k)<1e-3?1e-3:k); if(t<=0.0)return 1.0; float r=length(p+L*t); return exp(-ringDens(r)*1.6/max(abs(k),.15)); }
`;

export class Planet {
  private balls: [THREE.Mesh, THREE.BufferGeometry, THREE.BufferGeometry][] = []; /** Few enough points for a small ball far away, where no more could be seen. */ small(on: boolean) { for (const [m, full, few] of this.balls) m.geometry = on ? few : full; }
  group = new THREE.Group(); surface: THREE.Mesh; limb: THREE.Mesh | null = null; ring: THREE.Mesh | null = null;
  uniforms: Record<string, THREE.IUniform>; maps: PlanetMaps | null = null; body = new THREE.Matrix4(); /** How the world leans: its rings and its equator lie across this. */ axis: THREE.Quaternion;
  spec: PlanetSpec; id: string;
  constructor(id: string, spec: PlanetSpec, center: THREE.Vector3, sunDir: THREE.Vector3) {
    this.id = id; this.spec = spec; this.group.position.copy(center);
    const a = spec.atmo; const ringTex = spec.ring ? makeRing(spec.ring.gaps) : blank();
    const u = this.uniforms = {
      uCenter: { value: center }, uRadius: { value: spec.radius }, uSun: { value: sunDir }, uFill: { value: new THREE.Vector3(0, 0, 0) }, uFillDir: { value: new THREE.Vector3(1, 0, 0) }, uBody: { value: new THREE.Matrix3() }, uTime: { value: 0 }, uE: { value: SUN },
      tGround: { value: null }, tShape: { value: null }, tSky: { value: null }, uHasSky: { value: 0 }, uTexel: { value: 1 / 512 }, uGiant: { value: spec.giant ? 1 : 0 }, uMetal: { value: spec.metal ?? 0 },
      uEmis: { value: new THREE.Vector3(...(spec.emis ?? [0, 0, 0])) }, uEmisHot: { value: new THREE.Vector3(...(spec.emisHot ?? spec.emis ?? [0, 0, 0])) }, uEmisAlways: { value: spec.emisAlways ? 1 : 0 }, uSea: { value: spec.seaGloss ?? 0 },
      uRay: { value: new THREE.Vector3(...(a?.ray ?? [0, 0, 0])) }, uMie: { value: a?.mie ?? 0 }, uMieCol: { value: new THREE.Vector3(...(a?.mieCol ?? [1, 1, 1])) }, uAbs: { value: new THREE.Vector3(...(a?.abs ?? [0, 0, 0])) }, uH: { value: a?.H ?? .004 }, uTop: { value: a?.top ?? 1.0001 }, uG: { value: a?.g ?? .76 }, uAir: { value: a ? 1 : 0 },
      uOcc: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uOccN: { value: 0 },
      uReveal: { value: 1 }, tRing: { value: ringTex }, uRing: { value: new THREE.Vector3(spec.ring?.inner ?? 0, spec.ring?.outer ?? 0, spec.ring ? 1 : 0) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: COMMON + /* glsl */ `
uniform samplerCube tGround,tShape,tSky; uniform float uHasSky,uTexel,uGiant,uMetal,uEmisAlways,uSea,uAir; uniform vec3 uEmis,uEmisHot;
float ggx(float nh,float a){ float a2=a*a; float d=nh*nh*(a2-1.0)+1.0; return a2/(PI*d*d); }
void main(){
  vec3 o=(cameraPosition-uCenter)/uRadius, d=normalize(vW-cameraPosition); vec2 hit=sph(o,d,1.0); vec3 p=hit.x<1e8?o+d*hit.x:normalize(o-dot(o,d)*d); p=normalize(p); float tS=hit.x<1e8?hit.x:-dot(o,d);
  float fr=0.0; if(uReveal<.999){ float k=revK(p); float r=uReveal*1.05; if(k>r) discard; fr=smoothstep(.030,0.0,r-k)*step(uReveal,.985); } vec3 L=uSun,V=-d; vec3 b=transpose(uBody)*p; // body frame
  vec4 g=textureCube(tGround,b); vec4 s=textureCube(tShape,b); vec3 alb=g.rgb*g.rgb; vec3 nb=normalize(s.xyz*2.0-1.0);
  float foot=length(fwidth(b)); // pixel size on the ground
  float close=smoothstep(uTexel*1.6,uTexel*.25,foot),fine=0.0;
  if(close>.01&&uGiant<.5){ vec3 q=b/uTexel*.55; float land=1.0-g.a; float a0=gn(q),a1=gn(q*2.3+5.0),a2=gn(q*5.1+9.0); vec3 dn=vec3(gn(q+31.0),gn(q+57.0),gn(q+83.0))+.6*vec3(gn(q*2.3+31.0),gn(q*2.3+57.0),gn(q*2.3+83.0)); nb=normalize(nb+dn*.20*close*land); alb*=1.0+(a0*.28+a1*.20+a2*.14)*close*land;
    // From low orbit the ground keeps going: smaller and smaller relief, each size faded out before a pixel could miss it.
    float f=9.0,am=.30; vec3 dd=vec3(0); float tone=0.0; for(int i=0;i<4;i++){ float w=1.0-smoothstep(.18,.55,foot*f*.55/uTexel); if(w<=0.0)break; vec3 k=q*f+float(i)*17.0; float r0=1.0-abs(gn(k))*2.2; dd+=vec3(gn(k+31.0),gn(k+57.0),gn(k+83.0))*am*w; tone+=(r0-.5)*am*w; f*=2.3; am*=.82; } nb=normalize(nb+dd*.34*close*land); alb*=max(.35,1.0+tone*.75*close*land); fine=tone*close; }
  vec3 N=normalize(uBody*nb); float sea=g.a*uSea; if(uSea>0.0) N=normalize(mix(N,p,sea));
  float nl=dot(N,L), ng=dot(p,L); float occ=softOcc(p,L)*ringShadow(p,L); vec3 Ts=uAir>.5?sunT(p*1.0001,L):vec3(smoothstep(-.004,.004,ng));
  // Cloud deck: its own height, so it slides over the ground and shades it.
  float cov=0.0,shade=1.0; vec3 cN=p; vec3 cp=p; float cirrus=0.0;
  if(uHasSky>.5){ mat3 B=transpose(uBody); vec2 ch=sph(o,d,1.0042); cp=normalize(o+d*ch.x); vec3 cb=B*cp; float dr=uTime*.0011; mat3 R=rotAxis(vec3(0,1,0),dr); cb=R*cb; vec4 k=textureCube(tSky,cb); cov=k.x; cirrus=k.a;
    vec3 sp=normalize(p+L*.0042/max(ng,.10)); vec3 sb=R*(B*sp); vec4 ks=textureCube(tSky,sb); shade=1.0-.80*sat(ks.x*1.25); shade*=1.0-.25*ks.a;
    vec3 e=normalize(cross(abs(cb.y)<.999?vec3(0,1,0):vec3(1,0,0),cb)),t=cross(cb,e); vec2 cg=(k.yz-.5)*2.0; cN=normalize(uBody*(transpose(R)*normalize(cb-e*cg.x*1.9-t*cg.y*1.9)));
    if(close>.01){ vec3 q=cb/uTexel*.5; float w=gn(q)*.5+gn(q*2.2)*.3+gn(q*4.7)*.2; cov=sat(cov+w*.55*close*smoothstep(.02,.4,cov)*(1.0-cov*.6)); float f=9.0,am=.5,er=0.0; vec3 bn=vec3(0); for(int i=0;i<4;i++){ float ww=1.0-smoothstep(.18,.55,foot*f*.5/uTexel); if(ww<=0.0)break; vec3 kq=q*f+float(i)*11.0; er+=gn(kq)*am*ww; bn+=vec3(gn(kq+31.0),gn(kq+57.0),gn(kq+83.0))*am*ww; f*=2.2; am*=.72; } cov=sat((cov+er*.75*close*smoothstep(.0,.3,cov)*smoothstep(1.05,.55,cov))); cov=mix(cov,smoothstep(.22,.80,cov),close); cN=normalize(cN+bn*.42*close); } }
  vec3 E=uE*Ts*occ; float day=max(nl,0.0)*smoothstep(-.02,.06,ng);
  vec3 sky=uAir>.5?(uRay/(uRay.x+uRay.y+uRay.z+1e-4)*3.0*.028+.012*uMieCol)*uE*smoothstep(-.16,.35,ng)*min(length(uRay)*.02+uMie*.02,1.0)*occ:vec3(0);
  vec3 Lo;
  if(uGiant>.5){ float wrap=sat((ng+.05)/1.05); float mu=max(dot(p,V),0.0); float lom=pow(max(wrap,1e-4),.92)*pow(max(mu,1e-3),-.12+.22); Lo=alb/PI*E*lom*1.08; }
  else {
    // Dusty ground throws light back toward the sun: rough bodies look flat at full phase, not like a ball in a studio.
    float nv=max(dot(N,V),1e-3); float ls=day/(day+nv+1e-3)*1.7; float rough=uAir>.5?.35:1.0; Lo=alb/PI*(E*shade*mix(day,ls*day+day*.25,rough*.6)+sky*PI);
    vec3 H=normalize(L+V); float nh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0); 
    if(sea>.01){ float F=.02+.98*pow(1.0-vh,5.0); float D=ggx(nh,.21)+.35*ggx(nh,.36); Lo+=sea*E*shade*day*D*F*.32/max(max(nl,nv),.12); float Fv=.02+.98*pow(1.0-nv,5.0); Lo+=sea*Fv*sky*1.6; }
    else if(uMetal>.0){ float D=ggx(nh,.42); Lo+=g.a*uMetal*alb*E*day*D*.8/max(max(nl,nv),.15); }
  }
  float em=s.a*2.0; em*=max(0.0,1.0+fine*1.6); if(em>0.0&&(uEmis.x+uEmis.y+uEmis.z)>0.0){ float night=uEmisAlways>.5?1.0:smoothstep(.10,-.10,ng); float hot=smoothstep(.35,1.4,em); vec3 ec=mix(uEmis,uEmisHot,hot)*em*(uEmisAlways>.5?em:1.0); Lo+=ec*night; }
  Lo+=alb*uFill*sat(dot(N,uFillDir)*.9+.1);
  if(uHasSky>.5){ float cl=dot(cN,L); float cg=dot(cp,L); vec3 Tc=sunT(cp*1.0042,L); float lit=sat(cl*.72+.28*cg+.02)*smoothstep(-.05,.10,cg); float fwd=pow(sat(dot(d,L)),6.0)*.5; float thick=smoothstep(.0,.9,cov); vec3 cc=vec3(.80,.81,.82)*mix(.86,1.0,thick)/PI*uE*Tc*occ*(lit+fwd*.4*smoothstep(-.02,.1,cg))+vec3(.8)*sky*.75+vec3(.7)*uFill*sat(dot(cp,uFillDir)); float a=sat(cov*1.12); Lo=mix(Lo,cc,cirrus*.75*(1.0-a)); Lo=mix(Lo,cc,a*.97); }
  if(uAir>.5){ vec2 at=sph(o,d,uTop); float t0=max(at.x,0.0); vec3 T; float j=.5; vec3 S=scatter(o,d,t0,tS,L,10,j,T); Lo=Lo*T+S*uE; }
  Lo+=fr*vec3(4.2,4.8,5.6); gl_FragColor=vec4(max(Lo,0.0),1.0);
}` });
    this.surface = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 192, 96), mat); this.surface.userData.repo = id;
    this.group.add(this.surface);
    if (a) {
      const lm = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, premultipliedAlpha: true, fragmentShader: COMMON + /* glsl */ `
void main(){ vec3 o=(cameraPosition-uCenter)/uRadius,d=normalize(vW-cameraPosition); vec2 at=sph(o,d,uTop); if(at.x>1e8||uReveal<.02)discard; vec2 h=sph(o,d,1.0); float t1=at.y; if(h.x<1e8&&h.x>0.0) t1=h.x; vec3 T; vec3 S=scatter(o,d,max(at.x,0.0),t1,uSun,20,.5,T); float rv=smoothstep(.35,1.0,uReveal); gl_FragColor=vec4(S*uE,1.0-dot(T,vec3(.333)))*rv; }` });
      this.limb = new THREE.Mesh(new THREE.SphereGeometry(spec.radius * a.top * 1.004, 160, 80), lm); this.limb.renderOrder = 2; this.group.add(this.limb);
    }
    if (spec.ring) {
      const rg = spec.ring; const geo = new THREE.RingGeometry(spec.radius * rg.inner * .99, spec.radius * rg.outer * 1.01, 256, 1); geo.rotateX(-Math.PI / 2);
      const rm = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VS, fragmentShader: COMMON + /* glsl */ `
void main(){ vec3 p=(vW-uCenter)/uRadius; vec3 d=normalize(vW-cameraPosition); float r=length(p); float fr=fwidth(r)*1.5+1e-5; float den=ringDens(r)*smoothstep(uRing.y,uRing.y-fr,r)*smoothstep(uRing.x,uRing.x+fr,r); if(den<.002)discard; vec3 up=uBody*vec3(0,1,0); float mv=max(abs(dot(d,up)),.06), ml=max(abs(dot(uSun,up)),.06);
 float tau=den*den*1.05; float a=1.0-exp(-tau/mv); float same=step(0.0,dot(-d,up)*dot(uSun,up)); float c=dot(d,uSun); float hg=.6*(1.0-.36)/pow(1.36+1.2*c,1.5)+.55*(1.0-.49)/pow(1.49-1.4*c,1.5); hg=hg/(1.0+.55*hg); // held back, so a backlit ring keeps its bands
 float refl=(1.0-exp(-tau*(1.0/mv+1.0/ml)))*ml/(ml+mv); float mt=abs(ml-mv)<.01?ml-.01:mv; float trans=ml/abs(ml-mt)*abs(exp(-tau/ml)-exp(-tau/mt)); /* never equal: that would divide by nothing and draw a bright line */ float b=mix(trans*1.1,refl,same)*hg*.42;
 float sh=1.0; { float k=dot(p,uSun); vec3 q=p-k*uSun; if(k<0.0) sh=smoothstep(.985,1.012,length(q)); }
 float u1=(r-uRing.x)/(uRing.y-uRing.x); vec3 col=mix(vec3(.56,.54,.52),vec3(.86,.85,.83),texture2D(tRing,vec2(u1,.5)).g); vec3 L=col*b*uE*.55*sh*softOcc(p,uSun)+col*.0025*a; float rv=uReveal<.999?smoothstep(0.0,.06,uReveal*1.12-(r-uRing.x)/(uRing.y-uRing.x)-.04):1.0; gl_FragColor=vec4(L,a)*rv; }` });
      this.ring = new THREE.Mesh(geo, rm); this.ring.renderOrder = 2; this.group.add(this.ring);
    }
    for (const m of [this.surface, this.limb]) if (m) { const r = (m.geometry as THREE.SphereGeometry).parameters.radius; this.balls.push([m, m.geometry, new THREE.SphereGeometry(r, 72, 36)]); }
    this.axis = new THREE.Quaternion().setFromEuler(new THREE.Euler(spec.tilt[0], 0, spec.tilt[1]));
    if (this.ring) this.ring.quaternion.copy(this.axis);
    this.update(0);
  }
  setMaps(m: PlanetMaps) {
    const old = this.maps; this.maps = m; const u = this.uniforms;
    u.tGround.value = m.ground.texture; u.tShape.value = m.shape.texture; u.tSky.value = m.sky?.texture ?? null; u.uHasSky.value = m.sky ? 1 : 0; u.uTexel.value = 2 / m.size; return old;
  }
  update(t: number) {
    const q = this.axis.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.spec.phase + t * this.spec.spin));
    this.body.makeRotationFromQuaternion(q); this.uniforms.uBody.value.setFromMatrix4(this.body); this.uniforms.uTime.value = t;
  }
  /** Air and rings are see-through, so they must be drawn far to near across all the worlds, never by kind. */
  setDepthRank(n: number) { if (this.limb) this.limb.renderOrder = 2 + n * .1; if (this.ring) this.ring.renderOrder = 2.05 + n * .1; }
  setOccluders(list: { c: THREE.Vector3; r: number }[]) {
    let n = 0; const c = this.group.position, R = this.spec.radius; for (const o of list) { if (n >= 8 || o.c.equals(c)) continue; (this.uniforms.uOcc.value as THREE.Vector4[])[n++].set((o.c.x - c.x) / R, (o.c.y - c.y) / R, (o.c.z - c.z) / R, o.r / R); } this.uniforms.uOccN.value = n;
  }
}
let _blank: THREE.DataTexture | null = null;
function blank() { if (!_blank) { _blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); _blank.needsUpdate = true; } return _blank; }

/** Radial density: broad ringlets, sharp-edged gaps, fine grooves. `gaps` main divisions make `gaps + 1` rings. */
function makeRing(gaps: number) {
  const W = 4096, d = new Uint8Array(W * 4); let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n1 = () => { const v = Array.from({ length: 4097 }, () => rnd()); return (x: number) => { const i = Math.floor(x) & 4095, f = x - Math.floor(x), k = f * f * (3 - 2 * f); return v[i] * (1 - k) + v[i + 1] * k; }; };
  const a = n1(), b = n1(), c = n1(), tone = n1(); const edges: number[] = [0]; for (let i = 0; i < gaps; i++) edges.push((i + .8 + rnd() * .5) / (gaps + 1)); edges.push(1);
  const base = [.34, .82, .95, .55, .42, .30, .5, .4];
  for (let i = 0; i < W; i++) {
    const x = i / W; let v = 0; for (let k = 0; k < edges.length - 1; k++) { const w = k === 1 ? .008 : .0045; const e0 = edges[k] + (k ? w : 0), e1 = edges[k + 1] - w; const m = Math.min(1, Math.max(0, (x - e0) / .005)) * Math.min(1, Math.max(0, (e1 - x) / .003)); v += m * base[k % base.length]; }
    v *= .50 + .5 * a(x * 24) + .42 * (b(x * 150) - .5) + .40 * (c(x * 900) - .5); if (x < .1) v *= x / .1; if (x > .97) v *= .6;
    d[i * 4] = Math.max(0, Math.min(255, v * 235)); d[i * 4 + 1] = Math.max(0, Math.min(255, (tone(x * 14) * .7 + b(x * 60) * .3) * 255)); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, 1); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

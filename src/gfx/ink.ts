import * as THREE from 'three';
/** Chart ink: lines with a width in screen pixels, drawn as quads. One draw per set. */
export type RGB = [number, number, number];
export const INK = { silver: [2.5, 2.5, 2.5] as RGB, dim: [.80, .80, .80] as RGB, faint: [.30, .30, .30] as RGB, blue: [.75, 2.1, 6.0] as RGB, amber: [5.4, 3.6, .75] as RGB, cyan: [.9, 2.8, 3.4] as RGB, red: [5.2, .7, .4] as RGB, green: [.9, 3.0, 1.7] as RGB };
export const inkU = { uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uInk: { value: 1 }, uTime: { value: 0 } };
export class Lines {
  mesh: THREE.Mesh; geo = new THREE.InstancedBufferGeometry(); private a: number[] = []; private b: number[] = []; private c: number[] = []; private w: number[] = []; mat: THREE.ShaderMaterial; n = 0;
  /** opt.wire: endpoints are directions on a world; the shader lifts them by its real relief. */
  constructor(opt: { uniforms?: Record<string, THREE.IUniform>; wire?: boolean; front?: boolean } = {}) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...inkU, uK: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, ...opt.uniforms }, transparent: true, depthWrite: false, depthTest: !opt.wire && !opt.front, blending: THREE.NormalBlending, defines: opt.wire ? { WIRE: 1 } : {},
      vertexShader: /* glsl */ `precision highp samplerCube; attribute vec3 aA,aB; attribute vec4 aC; attribute vec3 aW; uniform vec2 uRes; uniform float uPx; varying vec4 vC; varying float vE,vS; varying vec2 vD; varying vec3 vP;
#ifdef WIRE
uniform samplerCube tH; uniform mat3 uBody; uniform float uR,uLift;
vec3 lift(vec3 d){ float h=texture(tH,d).x; return uBody*d*uR*(1.0+clamp(h,-.6,.9)*uLift); }
#endif
void main(){ vec3 A=aA,B=aB; vC=aC;
#ifdef WIRE
 vP=uBody*normalize(mix(A,B,position.x)); A=lift(A); B=lift(B); vec3 wp=(modelMatrix*vec4(mix(A,B,position.x),1.0)).xyz; float f=dot(vP,normalize(cameraPosition-wp)); vC.a*=mix(.10,1.0,smoothstep(-.08,.16,f));
#else
 vP=vec3(0);
#endif
 vec4 p=projectionMatrix*modelViewMatrix*vec4(A,1.0),q=projectionMatrix*modelViewMatrix*vec4(B,1.0); float n=.02; if(p.w<n&&q.w<n){ gl_Position=vec4(2,2,2,1); return; } if(p.w<n) p=mix(q,p,(q.w-n)/(q.w-p.w)); if(q.w<n) q=mix(p,q,(p.w-n)/(p.w-q.w));
 vec2 a=p.xy/p.w*uRes*.5,b=q.xy/q.w*uRes*.5; vec2 d=b-a; float L=length(d); d=L>1e-4?d/L:vec2(1,0); vec2 nn=vec2(-d.y,d.x); float w=aW.x*uPx*.5+.75; vec4 o=mix(p,q,position.x); vec2 s=mix(a,b,position.x)+nn*position.y*w; vE=position.y*w; vS=aW.x*uPx*.5; vD=vec2(L*position.x/uPx+aW.z,aW.y); gl_Position=vec4(s/(uRes*.5)*o.w,o.z,o.w); }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec4 vC; varying float vE,vS; varying vec2 vD; varying vec3 vP; uniform float uInk,uK,uTime; uniform vec3 uTint;
#ifdef WIRE
uniform float uReveal; float hh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
#endif
void main(){ float a=vC.a*smoothstep(vS+.75,vS-.75,abs(vE)); if(vD.y>0.0) a*=step(fract(vD.x/vD.y),.55); 
#ifdef WIRE
 float k=.5-.44*dot(normalize(vP),normalize(vec3(.35,.80,.50))); a*=smoothstep(-.03,.04,k-uReveal*1.05+.0)*step(uReveal,.98);
#endif
 a*=uInk*uK; if(a<.003) discard; gl_FragColor=vec4(vC.rgb*uTint,a); }` });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false;
  }
  seg(A: THREE.Vector3Like, B: THREE.Vector3Like, col: RGB, alpha = 1, w = 1, dash = 0, off = 0) { this.a.push(A.x, A.y, A.z); this.b.push(B.x, B.y, B.z); this.c.push(...col, alpha); this.w.push(w, dash, off); this.n++; return this; }
  path(p: THREE.Vector3Like[], col: RGB, alpha = 1, w = 1, dash = 0) { for (let i = 0; i < p.length - 1; i++) this.seg(p[i], p[i + 1], col, alpha, w, dash); return this; }
  circle(c: THREE.Vector3Like, r: number, col: RGB, alpha = 1, w = 1, dash = 0, n = 180, a0 = 0, a1 = Math.PI * 2) { const p: THREE.Vector3Like[] = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push({ x: c.x + Math.cos(a) * r, y: c.y, z: c.z + Math.sin(a) * r }); } return this.path(p, col, alpha, w, dash); }
  from(g: THREE.BufferGeometry, col: RGB, alpha = 1, w = 1) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 6) { this.a.push(p[i], p[i + 1], p[i + 2]); this.b.push(p[i + 3], p[i + 4], p[i + 5]); this.c.push(...col, alpha); this.w.push(w, 0, 0); this.n++; } return this; }
  clear() { this.a = []; this.b = []; this.c = []; this.w = []; this.n = 0; return this; }
  done() { const set = (k: string, v: number[], n: number) => { const old = this.geo.getAttribute(k) as THREE.InstancedBufferAttribute | undefined; if (old && old.array.length >= v.length) { (old.array as Float32Array).set(v); old.needsUpdate = true; } else { this.geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(Math.max(v.length, n * 8)), n)); ((this.geo.getAttribute(k) as THREE.InstancedBufferAttribute).array as Float32Array).set(v); } }; if (this.geo.getAttribute('aA') && (this.geo.getAttribute('aA').array.length < this.a.length)) this.geo.dispose(); set('aA', this.a, 3); set('aB', this.b, 3); set('aC', this.c, 4); set('aW', this.w, 3); this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; return this; }
}

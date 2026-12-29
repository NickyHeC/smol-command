import * as THREE from 'three';

const FS = `varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.0,1.0); }`;
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const LEVELS = 7;
/** Bright colours in 32 bits a pixel instead of 64: half as much to move, and nothing here needs an alpha. The grain laid over the finished picture hides the coarser steps. */
const SMALL = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } as const;

export interface Look { exposure: number; stars: number; glare: number; saturation: number; contrast: number; vignette: number; fade: number }
export const LOOK: Look = { exposure: .125, stars: 1, glare: .045, saturation: 1.12, contrast: 1.42, vignette: .30, fade: 1 };

/** One HDR frame in, one graded frame out. Glare is a lens response to intensity, with no threshold and no per-object glow. */
export class Engine {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, 1, .05, 60000); look = { ...LOOK };
  private hdr!: THREE.WebGLRenderTarget; private chain: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(tri); private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private out: THREE.ShaderMaterial; scale = 1; samples = 4; w = 1; h = 1; private frame = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false });
    this.renderer.debug.checkShaderErrors = location.search.includes('check'); // asking makes the page wait for the graphics driver
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.autoClear = false; this.renderer.info.autoReset = false;
    this.quad.frustumCulled = false; this.qs.add(this.quad);
    const m = (u: Record<string, THREE.IUniform>, f: string, blend = false) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FS, fragmentShader: `precision highp float; varying vec2 v; ${f}`, depthTest: false, depthWrite: false, blending: blend ? THREE.AdditiveBlending : THREE.NoBlending, transparent: blend });
    this.down = m({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 px; vec3 s(float x,float y){return min(texture2D(t,v+vec2(x,y)*px).rgb,vec3(6000.));} void main(){ vec3 a=s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(0.,-2.)+s(-2.,0.)+s(2.,0.)+s(0.,2.))*.0625+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125; gl_FragColor=vec4(a,1.); }`);
    this.up = m({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D t; uniform vec2 px; uniform float k; vec3 s(float x,float y){return texture2D(t,v+vec2(x,y)*px).rgb;} void main(){ vec3 a=s(0.,0.)*.25+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.0625; gl_FragColor=vec4(a*k,1.); }`, true);
    this.out = m({ t: { value: null }, g: { value: null }, px: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, exposure: { value: 1 }, glare: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, vig: { value: 0 }, fade: { value: 1 }, seed: { value: 0 }, sharp: { value: 0 } }, /* glsl */ `
uniform sampler2D t,g; uniform vec2 px,res; uniform float exposure,glare,sat,con,vig,fade,seed,sharp;
vec3 agx(vec3 c){ // AgX by Troy Sobotka, polynomial fit by Benjamin Wrensch
  c=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*c;
  c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
  float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(con)); c=l+(c-l)*1.0; float l2=dot(c,vec3(.2126,.7152,.0722)); c=l2+(c-l2)*(sat*1.18);
  c=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*c; return clamp(c,0.,1.); } // already display-encoded
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+seed); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 c=v-.5; float r2=dot(c,c); vec3 a=texture2D(t,v).rgb;
  if(sharp>0.){ vec3 n=texture2D(t,v+vec2(px.x,0)).rgb+texture2D(t,v-vec2(px.x,0)).rgb+texture2D(t,v+vec2(0,px.y)).rgb+texture2D(t,v-vec2(0,px.y)).rgb; vec3 la=log2(a+.001),ln=log2(n*.25+.001); a=max(exp2(la+clamp((la-ln)*sharp,-.35,.35))-.001,0.); }
  vec3 b=texture2D(g,v).rgb; vec3 x=(a*(1.-glare)+b*glare)*exposure; x*=mix(1.,1./pow(1.+r2*1.5,2.),vig);
  x=agx(x*2.2); float l=dot(x,vec3(.3,.6,.1)); float n=(h(gl_FragCoord.xy)+h(gl_FragCoord.xy+71.7)-1.); x+=n*(.012+.018*sqrt(l)*(1.-l)); gl_FragColor=vec4(x*fade,1.); }`);
  }
  size(w: number, h: number, dpr: number, scale = this.scale) {
    this.scale = scale; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.w = w; this.h = h; const W = Math.max(8, Math.round(w * dpr * scale)), H = Math.max(8, Math.round(h * dpr * scale));
    this.hdr?.dispose(); this.chain.forEach(c => c.dispose()); this.chain = [];
    this.hdr = new THREE.WebGLRenderTarget(W, H, { ...SMALL, samples: this.samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    let a = W, b = H; for (let i = 0; i < LEVELS; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.chain.push(new THREE.WebGLRenderTarget(a, b, { ...SMALL, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); }
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  /** Has the graphics driver prepare these things ahead, hidden or not, without a frame waiting for it. Drawing anything before it is prepared would hold up the whole page, on some computers for many seconds. */
  async ready(things: THREE.Object3D[], scene: THREE.Scene) {
    const r = this.renderer, was = r.getRenderTarget(), seen = new Set<string>(), one: THREE.Object3D[] = []; for (const t of things) t.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined, k = m && m.uuid + (o as THREE.InstancedMesh).isInstancedMesh; if (k && !seen.has(k)) { seen.add(k); one.push(o); } });
    r.setRenderTarget(this.hdr); const done = one.map(o => { const kids = o.children; o.children = []; const p = r.compileAsync(o as unknown as THREE.Scene, this.camera, scene); o.children = kids; return p; }); r.setRenderTarget(was); await Promise.all(done);
  }
  /** The same for the last steps of every picture. */
  finish() { return this.ready([this.down, this.up, this.out].map(m => new THREE.Mesh(tri, m)), this.qs); }
  get px() { return this.renderer.getPixelRatio() * this.scale; }
  private pass(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = mat; this.renderer.setRenderTarget(to); this.renderer.render(this.qs, this.qc); }
  render(extra?: (r: THREE.WebGLRenderer, hdr: THREE.WebGLRenderTarget) => void) {
    const r = this.renderer; r.info.reset(); r.setRenderTarget(this.hdr); r.setClearColor(0, 1); r.clear(); r.render(this.scene, this.camera); extra?.(r, this.hdr);
    let src: THREE.WebGLRenderTarget = this.hdr; for (const c of this.chain) { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.pass(this.down, c); src = c; }
    // Weights fall by a constant factor per octave: the wide, faint skirt a real lens has.
    for (let i = LEVELS - 1; i > 0; i--) { this.up.uniforms.t.value = this.chain[i].texture; this.up.uniforms.px.value.set(1 / this.chain[i].width, 1 / this.chain[i].height); this.up.uniforms.k.value = .62; this.pass(this.up, this.chain[i - 1]); }
    const u = this.out.uniforms, L = this.look; u.t.value = this.hdr.texture; u.g.value = this.chain[0].texture; u.px.value.set(1 / this.hdr.width, 1 / this.hdr.height); u.exposure.value = L.exposure; u.glare.value = L.glare; u.sat.value = L.saturation; u.con.value = L.contrast; u.vig.value = L.vignette; u.fade.value = L.fade; u.seed.value = (this.frame++ % 64) / 64; u.sharp.value = .35; this.pass(this.out, null);
  }
}

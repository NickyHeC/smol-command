import * as THREE from 'three';
/** The far sky is the real one: the Milky Way and 11,000 stars from NASA's Deep Star Maps, turned so the band crosses the picture well. Exposure decides how much of it is seen. */
const POLE = new THREE.Vector3(.30, .78, -.55).normalize(), CORE = new THREE.Vector3().crossVectors(POLE, new THREE.Vector3(.9, .1, .35)).normalize(), EAST = new THREE.Vector3().crossVectors(POLE, CORE);
/** Behind everything: the far end of the depth range, whichever way round this computer keeps it. */
const FAR = `
#ifdef USE_REVERSED_DEPTH_BUFFER
#define FAR 0.0
#else
#define FAR gl_Position.w*.9999999
#endif
`;
export class Sky {
  group = new THREE.Group(); private stars: THREE.ShaderMaterial; private band: THREE.ShaderMaterial; sun: THREE.Mesh; private geo: THREE.BufferGeometry; private renderer: THREE.WebGLRenderer; target: THREE.WebGLCubeRenderTarget;
  constructor(renderer: THREE.WebGLRenderer, sunDir: THREE.Vector3) {
    this.renderer = renderer;
    this.target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.band = new THREE.ShaderMaterial({ uniforms: { t: { value: this.target.texture }, k: { value: 1 } }, side: THREE.BackSide, depthWrite: false, vertexShader: `${FAR}varying vec3 v; void main(){ v=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position=p; gl_Position.z=FAR; }`, fragmentShader: `uniform samplerCube t; uniform float k; varying vec3 v; void main(){ gl_FragColor=vec4(textureCube(t,v).rgb*k,1.0); }` });
    const box = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), this.band); box.frustumCulled = false; box.renderOrder = -20; this.group.add(box);
    const g = this.geo = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['aC', 3], ['aM', 1]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(k), k));
    this.stars = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 }, px: { value: 2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `${FAR}attribute vec3 aC; attribute float aM; uniform float k,px; varying vec3 vC; void main(){ gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position.z=FAR; gl_PointSize=px*2.6; vC=aC*aM*k; }`, fragmentShader: `varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); if(r>1.0)discard; gl_FragColor=vec4(vC*exp(-r*4.2),1.0); }` });
    const pts = new THREE.Points(g, this.stars); pts.frustumCulled = false; pts.renderOrder = -19; this.group.add(pts);
    const sm = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, vertexShader: `${FAR}varying vec2 q; void main(){ q=uv*2.0-1.0; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*modelMatrix*vec4(position,1.0); gl_Position.z=FAR; }`, fragmentShader: `varying vec2 q; uniform float k; void main(){ float r=length(q)*6.0; float limb=sqrt(max(1.0-r*r,0.0)); float disc=smoothstep(1.02,.98,r)*(.45+.55*limb); float corona=.0009/(r*r*r*.6+.12)*smoothstep(6.0,1.0,r); gl_FragColor=vec4(vec3(1.0,.93,.82)*(disc*5200.0+corona*900.0)*k,1.0); }` });
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sm); const S = 40 * .0075 * 6; this.sun.scale.set(S, S, S); this.sun.position.copy(sunDir).multiplyScalar(40); this.sun.lookAt(0, 0, 0); this.sun.frustumCulled = false; this.sun.renderOrder = -18; this.group.add(this.sun);
  }
  /** Reads the two sky files. Without them the sky is simply black: nothing is made up in their place. */
  async load() {
    const [img, raw] = await Promise.all([new THREE.TextureLoader().loadAsync('/sky/milky-way.jpg'), fetch('/sky/stars.bin').then(r => { if (!r.ok) throw new Error('no stars'); return r.arrayBuffer(); })]); img.wrapS = THREE.RepeatWrapping; img.minFilter = THREE.LinearFilter; img.generateMipmaps = false;
    const bake = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: { value: img }, pole: { value: POLE }, core: { value: CORE }, east: { value: EAST } }, vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`, fragmentShader: `precision highp float; varying vec3 v; uniform sampler2D t; uniform vec3 pole,core,east;
void main(){ vec3 d=normalize(v); float b=asin(clamp(dot(d,pole),-1.0,1.0)),l=atan(dot(d,east),dot(d,core)); vec3 c=pow(textureLod(t,vec2(.5-l/6.2831853,.5+b/3.14159265),0.0).rgb,vec3(2.5)); c=max(c-.006,0.0); c=mix(c,vec3(dot(c,vec3(.35,.5,.15)))*vec3(.74,.90,1.20),.45); gl_FragColor=vec4(c*.62,1.0); }` });
    const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), bake); s.add(box); new THREE.CubeCamera(.1, 10, this.target).update(this.renderer, s); bake.dispose(); box.geometry.dispose(); img.dispose();
    const d = new Uint16Array(raw), n = d.length / 5, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n), v = new THREE.Vector3(); const u = (x: number) => x / 65535 * 2 - 1;
    for (let i = 0; i < n; i++) { const o = i * 5; v.set(0, 0, 0).addScaledVector(CORE, u(d[o])).addScaledVector(EAST, u(d[o + 1])).addScaledVector(POLE, u(d[o + 2])).normalize().multiplyScalar(50); pos.set([v.x, v.y, v.z], i * 3); mag[i] = Math.pow(10, -.4 * (d[o + 3] / 4000 - 2)); const c = d[o + 4]; col.set([(c >> 11) / 31, (c >> 5 & 63) / 63, (c & 31) / 31], i * 3); }
    for (const [k, a, z] of [['position', pos, 3], ['aC', col, 3], ['aM', mag, 1]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(a, z));
  }
  set(k: number, px: number) { this.band.uniforms.k.value = k; this.stars.uniforms.k.value = k * 150; this.stars.uniforms.px.value = px; }
}

import * as THREE from 'three';
import { Kit } from './kit.ts'; import { HullLight, hullMaterial } from './hull.ts'; import { CLASSES, type ShipClass } from './fleet-classes.ts';
/** One ship, as it is drawn. Its outlines are in fleet-classes.ts. */
export interface ShipVisual { cls: ShipClass; pos: THREE.Vector3; quat: THREE.Quaternion; scale: number; lights: number; engine: number; solid: number; seed: number; beacon: [number, number, number]; visible: boolean; /** The stripe of its project, see `ribbonOf`. */ livery?: number }
/** Every hull is white or grey. Ships of one project wear the same stripe: blue, green, yellow or red, one band or two. A ship with no project wears none. */
const RIBBONS = 8, given = new Map<string, number>();
export function ribbonOf(project: string | null | undefined): number {
  if (!project) return 0; let n = given.get(project); if (n) return n;
  const used = Array(RIBBONS).fill(0); for (const v of given.values()) used[v - 1]++; n = used.indexOf(Math.min(...used)) + 1; given.set(project, n); return n;
}
/** The shader reads both from one number. */ const worn = (s: ShipVisual) => s.seed % 128 + 128 * (s.livery ?? 0);
export const NEAR_MAX = 18, FAR_MAX = 160, IDS = Object.keys(CLASSES) as ShipClass[];
interface Hull { near: THREE.InstancedMesh; shadow: THREE.InstancedMesh; far: THREE.InstancedMesh; nI: THREE.InstancedBufferAttribute; fI: THREE.InstancedBufferAttribute; lines: THREE.BufferGeometry }

export class Ships {
  group = new THREE.Group(); casters = new THREE.Group(); hulls = {} as Record<ShipClass, Hull>; private plume: THREE.InstancedMesh; private pI: THREE.InstancedBufferAttribute; pts: THREE.Points; private ptsP: THREE.BufferAttribute; private ptsC: THREE.BufferAttribute; nearDist = 75; nearList: ShipVisual[] = []; list: ShipVisual[] = []; light: HullLight; tris = 0;
  private whole: THREE.ShaderMaterial; private part: THREE.ShaderMaterial;
  plumeU = { uTime: { value: 0 } }; ptU = { px: { value: 2 } };
  constructor(light: HullLight) {
    this.light = light; const mat = this.whole = hullMaterial(light, { scale: .17, plate: 2.6, windows: .9, whole: true }); this.part = hullMaterial(light, { scale: .17, plate: 2.6, windows: .9 });
    const inst = (g: THREE.BufferGeometry, n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aInst', a); return a; };
    for (const id of IDS) {
      const k = CLASSES[id].build(), g = k.build(); this.tris += g.index!.count / 3; const nI = inst(g, NEAR_MAX); Kit.detail = .3; const f = CLASSES[id].build().build(); Kit.detail = 1; const fI = inst(f, FAR_MAX);
      const h: Hull = { near: new THREE.InstancedMesh(g, mat, NEAR_MAX), shadow: new THREE.InstancedMesh(g, light.depthInst, NEAR_MAX), far: new THREE.InstancedMesh(f, mat, FAR_MAX), nI, fI, lines: k.lineGeo() }; this.hulls[id] = h;
      for (const m of [h.near, h.shadow, h.far]) { m.frustumCulled = false; m.count = 0; } this.group.add(h.near, h.far); this.casters.add(h.shadow);
    }
    // Plumes: the brightness along a view ray through a widening gaussian column, worked out in closed form. No shock diamonds: there is no air.
    const pg = new THREE.CylinderGeometry(3, 9.5, 1, 20, 1, false); pg.rotateX(Math.PI / 2); pg.translate(0, 0, -.5); this.pI = new THREE.InstancedBufferAttribute(new Float32Array(NEAR_MAX * 4 * 2), 2); pg.setAttribute('aP', this.pI);
    const pm = new THREE.ShaderMaterial({ uniforms: this.plumeU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: /* glsl */ `attribute vec2 aP; varying vec3 vP,vO,vD,vR; varying vec2 vK; void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.0); vP=w.xyz; vO=(m*vec4(0,0,0,1)).xyz; vec3 e=(m*vec4(0,0,-1,1)).xyz-vO; vD=e; vR=vec3(length(m[0].xyz)); vK=aP; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vP,vO,vD,vR; varying vec2 vK; uniform float uTime; void main(){ float L=length(vD); vec3 a=vD/L; vec3 d=normalize(vP-cameraPosition); vec3 w=cameraPosition-vO; float b=dot(a,d),dd=dot(a,w),e=dot(d,w); float den=max(1.0-b*b,.02); float s=clamp((dd-b*e)/den,0.0,L); vec3 q=vO+a*s; float t=max(dot(q-cameraPosition,d),0.0); float r=length(cameraPosition+d*t-q); float z=s/L; float R0=vR.x; float W=R0*(1.0+z*2.6); float th=vK.x; float fl=1.0+.05*sin(uTime*61.0+vK.y*9.0)+.04*sin(uTime*97.0+vK.y*5.0);
 float core=exp(-pow(r/(W*.42),2.0))*exp(-z*15.0); float body=exp(-pow(r/W,2.0))*exp(-z*4.6)*(1.0-z); float path=min(1.0/sqrt(den),3.0); vec3 c=vec3(.80,.92,1.0)*core*60.0+vec3(.30,.55,1.0)*body*5.0+vec3(.05,.12,.55)*exp(-pow(r/(W*2.0),2.0))*exp(-z*2.2)*(1.0-z)*.55; gl_FragColor=vec4(c*th*th*fl*path*.5,1.0); }` });
    this.plume = new THREE.InstancedMesh(pg, pm, NEAR_MAX * 4); this.plume.frustumCulled = false; this.plume.count = 0; this.plume.renderOrder = 6; this.group.add(this.plume);
    // Running lights that stay a visible size however far away the ship is.
    const bg = new THREE.BufferGeometry(); this.ptsP = new THREE.BufferAttribute(new Float32Array(FAR_MAX * 3), 3); this.ptsC = new THREE.BufferAttribute(new Float32Array(FAR_MAX * 3), 3); bg.setAttribute('position', this.ptsP); bg.setAttribute('aC', this.ptsC); this.pts = new THREE.Points(bg, new THREE.ShaderMaterial({ uniforms: this.ptU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec3 aC; uniform float px; varying vec3 c; void main(){ vec4 v=viewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*v; float d=length(v.xyz); c=aC*smoothstep(12.0,60.0,d); gl_PointSize=px*3.4; }`, fragmentShader: `varying vec3 c; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); if(r>1.0)discard; gl_FragColor=vec4(c*exp(-r*4.0),1.0); }` })); this.pts.frustumCulled = false; this.pts.renderOrder = 7; this.group.add(this.pts);
  }
  /** Everything it can wear, to be prepared ahead: the material for a ship part drawn is only put on when one is. */ all() { const h = this.hulls[IDS[0]], m = new THREE.InstancedMesh(h.near.geometry, this.part, 1); return [this.group, this.casters, m]; }
  update(list: ShipVisual[], cam: THREE.Vector3, t: number, px: number) {
    this.list = list; this.plumeU.uTime.value = t; this.ptU.px.value = px; const vis = list.filter(s => s.visible && s.solid > 0); const d = new Map(vis.map(s => [s, s.pos.distanceToSquared(cam)])); const sorted = vis.sort((a, b) => d.get(a)! - d.get(b)!); this.nearList = sorted.filter(s => d.get(s)! < this.nearDist ** 2).slice(0, NEAR_MAX); const isNear = new Set(this.nearList); const M = new THREE.Matrix4(), sc = new THREE.Vector3(), q = new THREE.Quaternion(), off = new THREE.Matrix4(), o = new THREE.Vector3();
    const n = {} as Record<ShipClass, number>, f = {} as Record<ShipClass, number>; for (const id of IDS) n[id] = f[id] = 0; let p = 0;
    for (const s of this.nearList) { const h = this.hulls[s.cls], i = n[s.cls]++; M.compose(s.pos, s.quat, sc.setScalar(s.scale)); h.near.setMatrixAt(i, M); h.shadow.setMatrixAt(i, M); h.nI.setXYZW(i, s.lights, worn(s), s.engine, s.solid);
      if (s.engine > .01) for (const [x, y, z, r] of CLASSES[s.cls].bells) { off.compose(o.set(x, y, z - r * .75), q, sc.set(r * .74, r * .74, r * (8 + 17 * s.engine))); off.premultiply(M); this.plume.setMatrixAt(p, off); this.pI.setXY(p, s.engine, s.seed); p++; } }
    sorted.forEach((s, i) => { if (i >= FAR_MAX) return; const near = isNear.has(s), br = near ? 0 : 1; this.ptsP.setXYZ(i, s.pos.x, s.pos.y, s.pos.z); this.ptsC.setXYZ(i, s.beacon[0] * br, s.beacon[1] * br, s.beacon[2] * br); if (!near) { const h = this.hulls[s.cls], j = f[s.cls]++; M.compose(s.pos, s.quat, sc.setScalar(s.scale)); h.far.setMatrixAt(j, M); h.fI.setXYZW(j, s.lights, worn(s), s.engine, s.solid); } });
    const mat = vis.some(s => s.solid < .999) ? this.part : this.whole; for (const id of IDS) { const h = this.hulls[id]; h.near.material = h.far.material = mat; h.near.count = h.shadow.count = n[id]; h.far.count = f[id]; if (n[id]) { h.near.instanceMatrix.needsUpdate = h.shadow.instanceMatrix.needsUpdate = h.nI.needsUpdate = true; } if (f[id]) h.far.instanceMatrix.needsUpdate = h.fI.needsUpdate = true; }
    this.plume.count = p; this.plume.instanceMatrix.needsUpdate = this.pI.needsUpdate = true; this.pts.geometry.setDrawRange(0, Math.min(sorted.length, FAR_MAX)); this.ptsP.needsUpdate = this.ptsC.needsUpdate = true;
    // Engines throw light on what is around them, their own hull first.
    const P = this.light.uniforms.uPoint.value, C = this.light.uniforms.uPointC.value; for (let i = 0; i < 6; i++) { const s = this.nearList[i]; if (s && s.engine > .02) { const b = CLASSES[s.cls].bells[0]; o.set(0, b[1], b[2] - .28).applyQuaternion(s.quat).multiplyScalar(s.scale).add(s.pos); P[i].set(o.x, o.y, o.z, .03); C[i].set(.35, .75, 1.6).multiplyScalar(s.engine * s.engine * .22); } else P[i].w = 0; }
  }
}

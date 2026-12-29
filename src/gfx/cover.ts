import * as THREE from 'three';

/** The solid body of the drawn ships: it has no colour, only depth, so what lies behind a ship is not drawn through it. */
export class Cover {
  mesh: THREE.Mesh; private at = new Float32Array(9 * 512); private n = 0; private cuts = new Map<number[][], number[][]>();
  constructor() {
    // A little deeper than the ship's own lines, which lie in the same plane.
    const m = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.0); }', colorWrite: false, transparent: true, depthWrite: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mesh.frustumCulled = false; this.fit();
  }
  private fit() { this.mesh.geometry.dispose(); this.mesh.geometry = new THREE.BufferGeometry(); this.mesh.geometry.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage)); }
  clear() { this.n = 0; }
  /** A closed outline, and where its points lie in the world. */
  add(outline: number[][], put: (p: number[]) => { x: number; y: number; z: number }) {
    let cut = this.cuts.get(outline); if (!cut) this.cuts.set(outline, cut = THREE.ShapeUtils.triangulateShape(outline.map(p => new THREE.Vector2(p[0], p[1])), []));
    if ((this.n + cut.length) * 9 > this.at.length) { const more = new Float32Array(this.at.length * 2); more.set(this.at); this.at = more; this.fit(); }
    /* Slightly larger than the ship, so the lines behind it stop short of it. */ const q = outline.map(p => put([p[0] * 1.35, p[1] * 1.35])); for (const t of cut) { t.forEach((i, k) => { const o = this.n * 9 + k * 3; this.at[o] = q[i].x; this.at[o + 1] = q[i].y; this.at[o + 2] = q[i].z; }); this.n++; }
  }
  done() { const g = this.mesh.geometry; g.setDrawRange(0, this.n * 3); g.attributes.position.needsUpdate = true; }
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Collects simple coloured shapes and welds them into one mesh (one draw call). */
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4) {
    const q = g.index ? g.toNonIndexed() : g.clone();
    if (m) q.applyMatrix4(m);
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const c = new THREE.Color(color), n = q.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(q);
    g.dispose();
    return this;
  }
  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, ry = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
  }
  ball(r: number, color: THREE.ColorRepresentation, p: THREE.Vector3, s: [number, number, number] = [1, 1, 1], seg = 16, e?: THREE.Euler) {
    return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(e ?? new THREE.Euler()), new THREE.Vector3(...s)));
  }
  /** Rounded limb between two points. */
  limb(a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, color: THREE.ColorRepresentation, seg = 10, round = true) {
    const d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    this.add(new THREE.CylinderGeometry(r2, r1, d.length(), seg, 1, !round), color, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    if (round) { this.ball(r1, color, a, [1, 1, 1], seg); this.ball(r2, color, b, [1, 1, 1], seg); }
    return this;
  }
  get empty() { return !this.parts.length; }
  build() { const g = mergeGeometries(this.parts)!; this.parts.forEach((p) => p.dispose()); this.parts = []; return g; }
}

export const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

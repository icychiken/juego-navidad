import * as THREE from 'three';
import { Kit, canvasTex, rng } from './build';

/** Everything around the horses: track, rails, grandstands, a snowy village, the finish and the sky. */
export const HALF = 6.1; // half width of the track
export const FOG = '#a88fa8';
const M4 = () => new THREE.Matrix4();

export interface World { group: THREE.Group; update(o: { camX: number; clock: number; excite: number; cheer: number; finishing: boolean }): void }

export function buildWorld(LB: number, uTime: { value: number }, friends = false): World {
  // Friends: the same track in summer. No snow, no candy canes, no Christmas tree.
  const stripe = friends ? '#2f7fd0' : '#d8303c';
  const group = new THREE.Group();
  const lambert = new THREE.MeshLambertMaterial({ vertexColors: true });
  const toon = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  // ---- sky: painted once on a dome that travels with the camera ----
  const r0 = rng(11);
  const skyTex = canvasTex(2048, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 560);
    [[0, '#0a1540'], [0.35, '#233a78'], [0.62, '#5a5a9c'], [0.8, '#b0769c'], [0.92, '#f0a183'], [1, '#ffc793']].forEach(([o, k]) => g.addColorStop(o as number, k as string));
    c.fillStyle = g; c.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 520; i++) { const y = Math.pow(r0(), 1.4) * 370; c.globalAlpha = (0.25 + r0() * 0.75) * (1 - y / 420); c.fillStyle = '#fff'; const q = 0.6 + r0() * 1.3; c.beginPath(); c.arc(r0() * 2048, y, q, 0, 7); c.fill(); }
    // long thin clouds lit from below
    for (let i = 0; i < 46; i++) { const x = r0() * 2048, y = 360 + r0() * 150, w = 120 + r0() * 320; const cg = c.createRadialGradient(0, 0, 0, 0, 0, 1); cg.addColorStop(0, r0() > 0.5 ? '#ffd2b0' : '#e79aa6'); cg.addColorStop(1, '#e79aa600'); c.save(); c.globalAlpha = 0.28; c.translate(x, y); c.scale(w, 5 + r0() * 9); c.fillStyle = cg; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); }
    c.globalAlpha = 1;
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  sky.renderOrder = -10;
  group.add(sky);
  const moonTex = canvasTex(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 30, 128, 128, 128); g.addColorStop(0, '#fff6dccc'); g.addColorStop(0.35, '#ffe9c444'); g.addColorStop(1, '#ffe9c400');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(128, 128, 40, 0, 7); c.fill();
    c.fillStyle = '#ece0cc'; for (const [x, y, q] of [[115, 118, 9], [140, 135, 12], [122, 146, 6], [146, 112, 5]]) { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, toneMapped: false }));
  moon.scale.setScalar(74); moon.renderOrder = -9;
  group.add(moon);

  // ---- mountains: two ridges that move slower than the ground ----
  const ridge = (z: number, h: number, step: number, seed: number, rock: string, snow: string) => {
    const r = rng(seed), kit = new Kit();
    for (let x = -420; x < 420; x += step * (0.5 + r() * 0.5)) {
      const hh = h * (0.55 + r() * 0.6), w = hh * (1.0 + r() * 0.5), ry = r() * 3, zc = z + r() * 20, seg = 6 + Math.floor(r() * 3);
      kit.add(new THREE.ConeGeometry(w, hh, seg), rock, M4().makeRotationY(ry).setPosition(x, hh / 2 - 2, zc));
      const s = kit.parts[kit.parts.length - 1], m = M4().makeScale(0.46, 0.46, 0.46);
      const cap = s.clone(); cap.translate(-x, -hh + 2, -zc).applyMatrix4(m).translate(x, hh - 2 + 0.25, 0);
      // ragged snow line: each corner of the cap runs a different way down the slope
      const cp = cap.getAttribute('position'), top = hh - 2 + 0.25;
      for (let i = 0; i < cp.count; i++) {
        const dy = cp.getY(i) - top; if (dy > -0.5) continue;
        const an = Math.atan2(cp.getZ(i), cp.getX(i) - x), f = 0.72 + 0.62 * Math.abs(Math.sin(an * 3.7 + x));
        cp.setXYZ(i, x + (cp.getX(i) - x) * f, top + dy * f, cp.getZ(i) * f);
      }
      const col = new THREE.Color(snow), a = cap.getAttribute('color').array as Float32Array;
      for (let i = 0; i < a.length; i += 3) { a[i] = col.r; a[i + 1] = col.g; a[i + 2] = col.b; }
      cap.translate(0, 0, zc + 0.3); cap.deleteAttribute('normal'); cap.computeVertexNormals();
      kit.parts.push(cap);
    }
    const m = new THREE.Mesh(kit.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false }));
    group.add(m);
    return m;
  };
  const far = ridge(-300, 92, 46, 21, '#6f6a9a', '#e9dcea'), near = ridge(-215, 46, 34, 33, '#4f5684', '#dfe0f2');

  // ---- ground ----
  const snowTex = canvasTex(256, 256, (c) => { const r = rng(5); c.fillStyle = friends ? '#5f9a52' : '#eef2fb'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 500; i++) { c.fillStyle = r() > 0.5 ? (friends ? '#6dab5c' : '#ffffff') : friends ? '#528a49' : '#dbe3f4'; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(r() * 256, r() * 256, 3 + r() * 14, 2 + r() * 5, 0, 0, 7); c.fill(); } c.globalAlpha = 1; });
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping; snowTex.repeat.set(50, 34);
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(700, 476), new THREE.MeshLambertMaterial({ map: snowTex }));
  snow.rotation.x = -Math.PI / 2; snow.position.y = -0.03; snow.receiveShadow = true;
  group.add(snow);
  const TILE = 14;
  const dirtTex = canvasTex(1024, 1024, (c) => {
    const r = rng(9);
    c.fillStyle = '#b57f52'; c.fillRect(0, 0, 1024, 1024);
    const wrap = (x: number, w: number, f: (x: number) => void) => { f(x); if (x + w > 1024) f(x - 1024); if (x - w < 0) f(x + 1024); };
    for (let i = 0; i < 260; i++) { const y = r() * 1024, w = 120 + r() * 300, x = r() * 1024; c.globalAlpha = 0.16; c.fillStyle = r() > 0.5 ? '#cf9a6a' : '#94613a'; wrap(x, w, (q) => { c.beginPath(); c.ellipse(q, y, w, 3 + r() * 9, 0, 0, 7); c.fill(); }); }
    for (let i = 0; i < 5200; i++) { c.globalAlpha = 0.5; c.fillStyle = ['#8d5c38', '#d8a877', '#7d4f30', '#e6bd90'][Math.floor(r() * 4)]; c.fillRect(r() * 1024, r() * 1024, 1 + r() * 3, 1 + r() * 2); }
    for (let i = 0; i < 150; i++) { const x = r() * 1024, y = r() * 1024; c.globalAlpha = 0.5; c.strokeStyle = '#7b4c2c'; c.lineWidth = 4; wrap(x, 14, (q) => { c.beginPath(); c.arc(q, y, 7, 0.7, 5.6); c.stroke(); }); }
    // snow blown in from both edges, and faint lane lines
    for (const y0 of [0, 1024]) for (let i = 0; i < 260; i++) { const d = Math.pow(r(), 2.4) * 120; c.globalAlpha = 0.6; c.fillStyle = friends ? '#5f9a52' : '#f2f4fb'; const x = r() * 1024, w = 10 + r() * 46; wrap(x, w, (q) => { c.beginPath(); c.ellipse(q, Math.abs(y0 - d), w, 4 + r() * 6, 0, 0, 7); c.fill(); }); }
    c.fillStyle = '#fff'; for (let i = 1; i < 6; i++) { c.globalAlpha = 0.13; c.fillRect(0, (i / 6) * 1024 - 3, 1024, 6); }
    c.globalAlpha = 1;
  });
  dirtTex.wrapS = THREE.RepeatWrapping; dirtTex.repeat.set(420 / TILE, 1); dirtTex.anisotropy = 8;
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(420, HALF * 2), new THREE.MeshLambertMaterial({ map: dirtTex }));
  dirt.rotation.x = -Math.PI / 2; dirt.receiveShadow = true;
  group.add(dirt);

  // ---- static scenery, welded in 50 m chunks so only the ones in view are drawn ----
  const chunks: { x: number; o: THREE.Object3D[] }[] = [];
  const CH = 50, X0 = -150, X1 = LB + 200;
  const standAt = (x: number) => (x > -45 && x < 45) || (x > LB - 105 && x < LB + 45);
  const r = rng(77);
  const pine = (k: Kit, x: number, z: number, h: number) => {
    k.add(new THREE.CylinderGeometry(h * 0.035, h * 0.05, h * 0.2, 5), '#4a3020', M4().makeTranslation(x, h * 0.1, z));
    for (let i = 0; i < 3; i++) {
      const y = h * (0.32 + i * 0.22), w = h * (0.27 - i * 0.065), hh = h * 0.36, ry = r() * 3;
      k.add(new THREE.ConeGeometry(w, hh, 7), ['#1d5a49', '#236853', '#2a765d'][i], M4().makeRotationY(ry).setPosition(x, y, z));
      k.add(new THREE.ConeGeometry(w * 0.6, hh * 0.55, 7), friends ? '#3a8f6c' : '#f3f6ff', M4().makeRotationY(ry).setPosition(x, y + hh * 0.235, z));
    }
  };
  const cabin = (k: Kit, g: Kit, x: number, z: number, s: number) => {
    const wall = ['#8a5236', '#a8433f', '#6f4a3c'][Math.floor(r() * 3)];
    k.box(5 * s, 2.6 * s, 4 * s, wall, x, 1.3 * s, z).box(0.6 * s, 1.6 * s, 0.6 * s, '#7a4a3a', x + 1.4 * s, 4.1 * s, z - 0.6 * s).box(0.75 * s, 0.2 * s, 0.75 * s, friends ? '#5a3424' : '#ffffff', x + 1.4 * s, 4.95 * s, z - 0.6 * s);
    for (const q of [1, -1]) k.add(new THREE.BoxGeometry(5.8 * s, 0.34 * s, 3.1 * s), friends ? '#b5533c' : '#fbfcff', M4().makeRotationX(q * 0.72).setPosition(x, 3.35 * s, z + q * 1.12 * s));
    k.add(new THREE.CylinderGeometry(0.01, 2.0 * s, 1.75 * s, 4), wall, M4().makeRotationY(Math.PI / 4).setPosition(x, 3.3 * s, z));
    for (const q of [-1.5, 1.5]) g.box(0.95 * s, 0.95 * s, 0.06, '#ffcf6b', x + q * s, 1.45 * s, z + 2.02 * s);
    g.box(0.8 * s, 1.7 * s, 0.05, '#ff9d4a', x, 0.85 * s, z + 2.02 * s);
    for (const q of [-1.5, 1.5]) k.box(0.07 * s, 1 * s, 0.1, '#5a3424', x + q * s, 1.45 * s, z + 2.04 * s).box(1 * s, 0.07 * s, 0.1, '#5a3424', x + q * s, 1.45 * s, z + 2.04 * s);
  };
  const crowdAt: { x: number; y: number; z: number }[] = [];
  for (let x0 = X0; x0 < X1; x0 += CH) {
    const k = new Kit(), g = new Kit(), cx = x0 + CH / 2;
    // forest behind (and a little in front, for the shots that look back)
    for (let i = 0; i < 34; i++) { const x = x0 + r() * CH, z = -(standAt(x) ? 27 : 14.5) - r() * r() * 60; pine(k, x, z, 5 + r() * 6); }
    for (let i = 0; i < 8; i++) pine(k, x0 + r() * CH, 26 + r() * 40, 5 + r() * 5);
    if (!standAt(cx)) for (let i = 0; i < 2; i++) cabin(k, g, x0 + 10 + i * 25 + r() * 8, -13 - r() * 4.5, 0.95 + r() * 0.25);
    // snow banks along both rails
    for (let x = x0; x < x0 + CH; x += 2.4) for (const z of [-HALF - 1.5, HALF + 1.6]) k.add(new THREE.SphereGeometry(1, 8, 4), friends ? '#4a8a45' : '#f4f7ff', M4().compose(new THREE.Vector3(x + r(), -0.05, z + (r() - 0.5) * 0.5), new THREE.Quaternion(), new THREE.Vector3(1.9 + r(), 0.28 + r() * 0.26, 0.8)));
    // candy-cane rails
    for (const z of [-HALF - 0.25, HALF + 0.3]) {
      k.add(new THREE.CylinderGeometry(0.055, 0.055, CH, 8), '#ffffff', M4().makeRotationZ(Math.PI / 2).setPosition(cx, 1.08, z));
      for (let x = x0; x < x0 + CH; x += 2.5) for (let i = 0; i < 5; i++) k.add(new THREE.CylinderGeometry(0.065, 0.065, 0.216, 7), i % 2 ? stripe : '#ffffff', M4().makeTranslation(x, 0.108 + i * 0.216, z));
    }
    // lamp posts that carry the light garlands
    for (let x = x0 + 5; x < x0 + CH; x += 10) k.add(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 7), '#394066', M4().makeTranslation(x, 2.3, -HALF - 1.1));
    // grandstand
    for (let x = x0; x < x0 + CH; x += 10) if (standAt(x + 5)) {
      const xm = x + 5;
      for (let i = 0; i < 6; i++) {
        k.box(10, 0.7 + i * 0.75, 1.35, i % 2 ? '#8a2e3a' : '#7a2632', xm, (0.7 + i * 0.75) / 2, -9.6 - i * 1.35);
        for (let q = 0; q < 11; q++) if (r() < 0.93) crowdAt.push({ x: x + 0.45 + q * 0.92 + r() * 0.25, y: 0.7 + i * 0.75, z: -9.6 - i * 1.35 });
      }
      k.box(10, 8.6, 0.4, '#8c3a46', xm, 4.3, -18.2);
      for (let i = 0; i < 8; i++) k.add(new THREE.BoxGeometry(1.25, 0.16, 10.6), i % 2 ? '#fbf3ea' : '#d8303c', M4().makeRotationX(0.1).setPosition(x + 0.625 + i * 1.25, 8.6, -13.4));
      k.add(new THREE.BoxGeometry(10, 0.3, 9.6), '#f8faff', M4().makeRotationX(0.1).setPosition(xm, 8.82, -13.6));
      for (let i = 0; i < 8; i++) k.add(new THREE.ConeGeometry(0.62, 0.62, 3), i % 2 ? '#fbf3ea' : '#d8303c', M4().makeRotationX(Math.PI).multiply(M4().makeScale(1, 1, 0.12)).setPosition(x + 0.625 + i * 1.25, 7.78, -8.15));
      k.add(new THREE.CylinderGeometry(0.1, 0.1, 8.2, 8), '#fbf3ea', M4().makeTranslation(x, 4.1, -8.5));
    }
    const o: THREE.Object3D[] = [];
    const m = new THREE.Mesh(k.build(), toon); o.push(m);
    if (!g.empty) o.push(new THREE.Mesh(g.build(), glowMat));
    o.forEach((q) => { q.matrixAutoUpdate = false; group.add(q); });
    chunks.push({ x: cx, o });
  }

  // ---- crowd: instanced, jumping in the shader ----
  const uCheer = { value: 0 };
  {
    const bob = (m: THREE.MeshLambertMaterial) => { m.onBeforeCompile = (s) => {
      s.uniforms.uTime = uTime; s.uniforms.uCheer = uCheer;
      s.vertexShader = 'uniform float uTime; uniform float uCheer;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.7;
        transformed.y += abs(sin(uTime * (3.0 + 2.0 * fract(ph)) + ph)) * (0.05 + 0.32 * uCheer * (0.4 + 0.6 * fract(ph * 1.7)));`);
    }; return m; };
    const kb = new Kit().add(new THREE.CylinderGeometry(0.2, 0.3, 0.75, 7), '#ffffff', M4().makeTranslation(0, 0.38, 0));
    for (const z of [1, -1]) kb.add(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 5), '#ffffff', M4().makeRotationZ(z * -0.7).setPosition(z * 0.34, 0.82, 0.05));
    const kh = new Kit().add(new THREE.SphereGeometry(0.2, 8, 6), '#ffffff', M4().makeTranslation(0, 0.92, 0));
    const khat = new Kit().add(new THREE.ConeGeometry(0.21, 0.36, 7), '#ffffff', M4().makeTranslation(0, 1.18, -0.02));
    const shirts = ['#d8303c', '#f2c14e', '#2f9e6c', '#3e7ef0', '#fbf6ec', '#9a63d0', '#f0702a', '#e86a8a'], skins = ['#f1c9a0', '#e0a878', '#b97a50', '#8a5636', '#f7d9bd'], hats = friends ? ['#3e7ef0', '#f0702a', '#2f9e6c', '#fbf6ec', '#f2c14e'] : ['#d8303c', '#d8303c', '#2f9e6c', '#fbf6ec', '#f2c14e'];
    for (const [kit, cols] of [[kb, shirts], [kh, skins], [khat, hats]] as [Kit, string[]][]) {
      const geo = kit.build();
      // two halves (start and finish) so the far one is not even sent to the card
      for (const half of [crowdAt.filter((p) => p.x < 100), crowdAt.filter((p) => p.x >= 100)]) {
        const im = new THREE.InstancedMesh(geo, bob(new THREE.MeshLambertMaterial({ vertexColors: true })), half.length);
        half.forEach((p, i) => { im.setMatrixAt(i, M4().makeScale(1, 0.92 + r() * 0.2, 1).setPosition(p.x, p.y, p.z)); im.setColorAt(i, new THREE.Color(cols[Math.floor(r() * cols.length)])); });
        im.computeBoundingSphere();
        group.add(im);
      }
    }
  }

  // ---- garlands, tree and arch bulbs: one cloud of glowing points ----
  const bulbs: number[] = [], bcol: number[] = [], bsize: number[] = [];
  const BC = ['#ffd36b', '#ff5a5a', '#6bffb0', '#6bc4ff', '#ff9df0'].map((q) => new THREE.Color(q));
  const bulb = (x: number, y: number, z: number, c: THREE.Color, s: number) => { bulbs.push(x, y, z); bcol.push(c.r, c.g, c.b); bsize.push(s); };
  for (let x = X0 + 5, i = 0; x < X1 - 10; x += 10) for (let q = 0; q < 14; q++, i++) { const u = q / 14; bulb(x + u * 10, 4.5 - 4 * 0.95 * u * (1 - u), -HALF - 1.1, BC[i % 5], 0.5); }
  // ---- finish and start ----
  const kf = new Kit(), gf = new Kit();
  // The near post of the finish is a mesh of its own: it steps aside for the finish, or it would hide the photo.
  const kp = new Kit();
  const arch = (x: number) => {
    for (const z of [-HALF - 0.9, HALF + 0.95]) for (let i = 0; i < 12; i++) (x === LB && z > 0 ? kp : kf).add(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 14), i % 2 ? stripe : '#ffffff', M4().makeTranslation(x, 0.25 + i * 0.5, z));
    kf.box(0.5, 1.5, HALF * 2 + 2.4, '#d8303c', x, 6.6, 0).box(0.6, 0.25, HALF * 2 + 2.6, '#f8faff', x, 7.45, 0);
    for (let q = 0; q <= 26; q++) for (const [dx, y] of [[0.3, 5.95], [-0.3, 5.95], [0.3, 7.25], [-0.3, 7.25]]) bulb(x + dx, y, -HALF - 0.9 + (q / 26) * (HALF * 2 + 1.85), BC[0], 0.42);
  };
  arch(0); arch(LB);
  const label = (text: string, w: number, h: number, bg: string, fg: string) => canvasTex(Math.round(w * 64), Math.round(h * 64), (c) => { c.fillStyle = bg; c.fillRect(0, 0, w * 64, h * 64); c.fillStyle = fg; c.font = `${h * 46}px "Bagel Fat One", "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w * 32, h * 35); });
  const sign = (text: string, w: number, h: number, x: number, y: number, z: number, ry: number, bg = '#d8303c', fg = '#fff6df') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: label(text, w, h, bg, fg) })); m.position.set(x, y, z); m.rotation.y = ry; group.add(m);
  };
  for (const [x, t] of [[0, 'SALIDA'], [LB, 'META']] as const) { sign(t, 7, 1.3, x + 0.27, 6.6, 0, Math.PI / 2); sign(t, 7, 1.3, x - 0.27, 6.6, 0, -Math.PI / 2); }
  // big sign that faces the main camera
  const board = (x: number, t: string, w: number, y: number, z: number, bg: string, fg: string) => { for (const q of [-1, 1]) kf.add(new THREE.CylinderGeometry(0.08, 0.08, y, 8), '#ffffff', M4().makeTranslation(x + q * w * 0.36, y / 2, z - 0.1)); kf.box(w + 0.3, 1.65, 0.14, '#fff6df', x, y, z - 0.09); sign(t, w, 1.35, x, y, z, 0, bg, fg); };
  board(LB + 4.2, 'META', 5, 4.6, -HALF - 1.6, '#f2c14e', '#102a20');
  for (const m of [400, 200, 100]) board(LB * (1 - m / 1200), `${m} m`, 3.4, 3.1, -HALF - 1.6, '#d8303c', '#fff6df');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 24; j++) kf.box(0.5, 0.012, HALF / 12, (i + j) % 2 ? '#14181c' : '#ffffff', LB - 0.25 + i * 0.5, 0.012, -HALF + (j + 0.5) * (HALF / 12));
  kf.box(0.25, 0.012, HALF * 2, '#ffffff', 0, 0.012, 0);
  // the big Christmas tree beyond the finish
  if (!friends) {
    const tx = LB + 24, tz = -19, Ht = 17;
    kf.add(new THREE.CylinderGeometry(0.6, 0.8, 2.4, 10), '#5a3622', M4().makeTranslation(tx, 1.2, tz));
    for (let i = 0; i < 6; i++) { const w = 5.6 - i * 0.86; kf.add(new THREE.ConeGeometry(w, 4.4, 14), i % 2 ? '#1c6a4e' : '#17573f', M4().makeRotationY(i).setPosition(tx, 3.4 + i * 2.25, tz)); }
    for (let i = 0; i < 190; i++) { const u = i / 190, a = u * 46, w = 5.5 * (1 - u) + 0.2; bulb(tx + Math.cos(a) * w, 2 + u * Ht * 0.86, tz + Math.sin(a) * w, BC[i % 5], 0.62); }
    for (let i = 0; i < 5; i++) gf.add(new THREE.ConeGeometry(0.42, 1.5, 4), '#ffe07a', M4().makeRotationZ((i / 5) * Math.PI * 2).multiply(M4().makeTranslation(0, 0.75, 0)).premultiply(M4().makeTranslation(tx, 17.6, tz)));
    bulb(tx, 17.6, tz + 0.6, BC[0], 6);
    for (let i = 0; i < 9; i++) { const c = ['#d8303c', '#3e7ef0', '#f2c14e', '#9a63d0'][i % 4], s = 1 + r() * 0.9, x = tx - 6 + i * 1.6, z = tz + 6 + r() * 1.6; kf.box(s, s, s, c, x, s / 2, z, r()).box(s * 0.2, s * 1.02, s * 1.03, '#fff6df', x, s / 2, z, 0); }
  }
  const nearPost = new THREE.Mesh(kp.build(), lambert);
  group.add(nearPost, new THREE.Mesh(kf.build(), lambert));
  if (!gf.empty) group.add(new THREE.Mesh(gf.build(), glowMat));
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3)); bg.setAttribute('aSize', new THREE.Float32BufferAttribute(bsize, 1));
  const uH = { value: 720 };
  const pts = new THREE.Points(bg, new THREE.ShaderMaterial({
    uniforms: { uTime, uH }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float aSize; uniform float uTime, uH; varying vec3 vC; varying float vA;
      void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; float d = -m.z; gl_PointSize = clamp(aSize * uH * projectionMatrix[1][1] * 0.75 / d, 2.0, 160.0);
      vC = color; vA = (0.75 + 0.25 * sin(uTime * 2.6 + position.x * 1.7 + position.z)) * smoothstep(230.0, 60.0, d); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float core = smoothstep(0.34, 0.22, r); float halo = pow(max(0.0, 1.0 - r), 2.4); gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.65) * (core + halo * 0.55) * vA, 1.0); }`,
  }));
  pts.frustumCulled = false; pts.renderOrder = 4;
  pts.onBeforeRender = (rn) => { uH.value = rn.getDrawingBufferSize(new THREE.Vector2()).y; };
  group.add(pts);

  return {
    group,
    update({ camX, excite, cheer, finishing }) {
      nearPost.visible = !finishing;
      sky.position.x = camX; moon.position.set(camX + 120, 128, -370);
      far.position.x = camX * 0.96; near.position.x = camX * 0.9;
      snow.position.x = Math.round(camX / 14) * 14; dirt.position.x = Math.round(camX / TILE) * TILE;
      for (const c of chunks) { const on = Math.abs(c.x - camX) < 215; for (const o of c.o) o.visible = on; }
      uCheer.value = Math.max(0.25 + excite * 0.6, cheer);
    },
  };
}

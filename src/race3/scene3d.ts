import * as THREE from 'three';
import type { Horse } from '../config/horses';
import { FINISH_TIMES } from '../logic/race';
import type { Stage } from '../logic/raceTimeline';
import { LEGS, bodyMotion, hoofContacts, jockeyOffset } from '../race2/horseArt';
import type { RaceScene, SceneFrame, createRaceScene } from '../race2/scene';
import { isFriends } from '../lib/mode';
import { rng } from './build';
import { PART, PIVOT, POSE_GLSL, S, bakeHorse, prepareHorse } from './horse3d';
import { TAG_Y, riderGeometry } from './riders3d';
import { FOG, buildWorld } from './world3d';

/**
 * The race in real 3D (three.js). Same contract as race2/scene: React calls `update` with the race
 * time and everything here is a function of that time, so slow motion and reloads just work.
 * World units are metres; the track runs along +x from 0 to LB, lane 0 is the farthest.
 */
const LB = 680; // metres shown; the ground speed that suits the gallop
const GAP = 105; // metres that separate horses per unit of progress (as in 2D, gaps are not to scale)
/** Long gaps are squeezed (never reordered) so stragglers stay on screen; close ones stay true. */
const squeeze = (d: number) => 4.5 * Math.asinh(d / 4.5);
const STRIDE = 4.5; // metres per gallop stride
const LANE = 1.78;
const F0 = FINISH_TIMES[0];

/** From the most to the least work for the graphics card. Steps down by itself, never up. */
const LEVELS = [
  { px: 2_700_000, shadow: 2048, snow: 1500 },
  { px: 2_075_000, shadow: 1024, snow: 900 },
  { px: 1_300_000, shadow: 0, snow: 500 },
  { px: 700_000, shadow: 0, snow: 200 },
];
const KEY = 'carrera-3d-calidad';
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The browser inside a TV set: start low instead of finding out during the countdown. */
const TV_SET = /SMART-?TV|SmartTV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|AFT[A-Z]|GoogleTV|Android TV|CrKey/i;

const fonts = () => Promise.race([Promise.all([document.fonts.load('40px "Bagel Fat One"'), document.fonts.load('700 40px "Atkinson Hyperlegible"')]).catch(() => {}), new Promise((ok) => setTimeout(ok, 1200))]);
/** What can be done ahead, while the teams pick and bet. */
export async function prepareRace3D() { await Promise.all([prepareHorse(), fonts()]); }

export const createRaceScene3D: typeof createRaceScene = async (host, opts): Promise<RaceScene> => {
  const t0 = performance.now();
  // The signs and numbers are painted on canvases: have the game's fonts ready, but never wait long.
  await prepareRace3D();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
  const W = () => Math.max(1, host.clientWidth), H = () => Math.max(1, host.clientHeight);
  let q = 0;
  if (TV_SET.test(navigator.userAgent)) q = 2;
  try { const v = localStorage.getItem(KEY); if (v !== null) q = clamp(Number(v) || 0, 0, LEVELS.length - 1); } catch { /* private mode */ }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = LEVELS[q].shadow > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // A graphics card that gives up mid-race: say so on the next frame, and the 2D race takes over.
  let lost = false;
  renderer.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.appendChild(renderer.domElement);
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 58%,#0a103a77 100%)';
  const flash = document.createElement('div');
  flash.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:#fff;opacity:0';
  host.append(veil, flash);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 70, 260);
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.3, 700);
  const uTime = { value: 0 };

  // ---- light: cold sky, warm low sun-lamp from the camera side, pink rim from behind ----
  scene.add(new THREE.HemisphereLight('#b9c8ff', '#b98a78', 1.55));
  const key = new THREE.DirectionalLight('#ffdcb0', 2.7);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(LEVELS[q].shadow || 1024);
  Object.assign(key.shadow.camera, { left: -19, right: 19, top: 13, bottom: -13, near: 1, far: 70 });
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.035;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#ff9fc0', 1.3);
  scene.add(rim, rim.target);

  const world = buildWorld(LB, uTime, isFriends());
  scene.add(world.group);

  // ---- horses: one instanced mesh, posed in the shader ----
  const N = opts.horses.length;
  const bake = await bakeHorse();
  const g = bake.geometry;
  g.instanceCount = N;
  const inst = (name: string, size: number, f: (h: Horse) => number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(opts.horses.flatMap(f)), size));
  const col = (c: string) => new THREE.Color(c).toArray() as number[];
  inst('iCoat', 3, (h) => { const c = new THREE.Color(h.coat); c.multiplyScalar(1.25).lerp(new THREE.Color('#a86a40'), 0.1); return c.toArray(); });
  inst('iMane', 3, (h) => { const c = new THREE.Color(h.mane); c.lerp(new THREE.Color('#5a4436'), 0.12); return c.toArray(); });
  inst('iSilk', 3, (h) => col(h.silk));
  inst('iInfo', 2, (h) => [h.n === 1 || h.n === 4 ? 1 : 0, h.n]);
  const pose = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  pose.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aPose', pose);
  const digits = document.createElement('canvas'); digits.width = 128 * N; digits.height = 128;
  { const c = digits.getContext('2d')!; c.fillStyle = '#fff'; c.font = '112px "Bagel Fat One", "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < N; i++) c.fillText(String(i + 1), 64 + i * 128, 70); }
  const digitTex = new THREE.CanvasTexture(digits); digitTex.anisotropy = 4;
  const poseU = { uPos: { value: bake.pos }, uNor: { value: bake.nor }, uRows: { value: bake.rows } };
  const horseMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  horseMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, poseU, { uDigits: { value: digitTex } });
    s.vertexShader = POSE_GLSL + `attribute float aPart; attribute vec2 aUv; attribute vec3 iCoat, iMane, iSilk; attribute vec2 iInfo;
      varying vec3 vPaint; varying float vRough; varying vec3 vCloth; varying vec3 vSilk;\n` + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(posed(uNor));')
      .replace('#include <begin_vertex>', `vec3 transformed = posed(uPos);
        int part = int(aPart + 0.5); float mk = iInfo.x;
        vPaint = iCoat; vRough = 0.55; vCloth = vec3(aUv, 0.0); vSilk = iSilk;
        if (part == ${PART.mane}) { vPaint = iMane; vRough = 0.7; }
        else if (part == ${PART.hoof}) { vPaint = vec3(0.055, 0.04, 0.035); vRough = 0.4; }
        else if (part == ${PART.sock}) vPaint = mix(iCoat * 0.42, vec3(0.9, 0.86, 0.8), mk);
        else if (part == ${PART.eye}) { vPaint = vec3(0.012, 0.008, 0.006); vRough = 0.12; }
        else if (part == ${PART.tack}) { vPaint = vec3(0.09, 0.035, 0.02); vRough = 0.4; }
        else if (part == ${PART.cloth}) { vPaint = iSilk; vRough = 0.8; vCloth.z = 1.0 + iInfo.y; }
        else if (part == ${PART.saddle}) { vPaint = vec3(0.16, 0.06, 0.03); vRough = 0.35; }
        else if (part == ${PART.muzzle}) vPaint = mix(iCoat * 0.5, vec3(0.45, 0.26, 0.24), 0.25);
        else if (part == ${PART.white}) { vPaint = vec3(1.0); vRough = 0.2; }
        else if (part == ${PART.blaze}) vPaint = mix(iCoat, vec3(0.92, 0.88, 0.82), mk);
        // soft contact shade under the belly
        if (part == 0) vPaint *= mix(0.72, 1.0, smoothstep(0.62, 1.1, transformed.y)) ;`);
    s.fragmentShader = `uniform sampler2D uDigits; varying vec3 vPaint; varying float vRough; varying vec3 vCloth; varying vec3 vSilk;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `diffuseColor.rgb = vPaint;
        if (vCloth.z > 0.5) {
          vec2 e = min(vCloth.xy, 1.0 - vCloth.xy); e.y = vCloth.y;
          float border = 1.0 - smoothstep(0.045, 0.06, min(e.x, e.y));
          vec2 d = (vCloth.xy - vec2(0.27, 0.36)) / vec2(0.5, 0.56) + 0.5;
          float ink = (d.x > 0.0 && d.x < 1.0 && d.y > 0.0 && d.y < 1.0) ? texture2D(uDigits, vec2((d.x + vCloth.z - 1.0) / ${N}.0, d.y)).a : 0.0;
          diffuseColor.rgb = mix(vSilk, vec3(1.0, 0.97, 0.9), max(border, ink));
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;')
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(1.0, 0.66, 0.62) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * 0.34 * (0.35 + vPaint);\n#include <opaque_fragment>`);
  };
  const horses = new THREE.InstancedMesh(g, horseMat, N);
  horses.frustumCulled = false; horses.castShadow = true; horses.receiveShadow = true;
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.onBeforeCompile = (s) => { Object.assign(s.uniforms, poseU); s.vertexShader = POSE_GLSL + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = posed(uPos);'); };
  horses.customDepthMaterial = depthMat;
  scene.add(horses);

  const riderMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const riders = opts.horses.map((h) => { const m = new THREE.Mesh(riderGeometry(h), riderMat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; });

  // soft contact shadow under each horse (the only shadow on the lowest levels)
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 128;
  { const c = blobC.getContext('2d')!, gr = c.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#1b0c14cc'); gr.addColorStop(0.5, '#1b0c1466'); gr.addColorStop(1, '#1b0c1400'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); }
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.1, 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobC), transparent: true, depthWrite: false }), N);
  blobs.frustumCulled = false; blobs.renderOrder = 1;
  scene.add(blobs);

  // ---- falling snow (moves in the shader, wraps around the camera) ----
  const r = rng(3);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: LEVELS[0].snow * 3 }, () => r()), 3));
  const uCam = { value: new THREE.Vector3() }, uH = { value: 720 };
  const flakes = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: { uTime, uCam, uH }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uH; uniform vec3 uCam; varying float vA;
      void main() { vec3 box = vec3(44.0, 16.0, 40.0); vec3 p = position * box; p.y -= uTime * (1.1 + position.x * 0.9); p.x += sin(uTime * 0.7 + position.z * 40.0) * 0.6; p.z += cos(uTime * 0.6 + position.x * 40.0) * 0.5;
      vec3 c = uCam + vec3(0.0, 0.0, -17.0); p = c + mod(p - c, box) - box * 0.5; vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; float d = -m.z;
      gl_PointSize = clamp((0.045 + 0.05 * position.y) * uH * projectionMatrix[1][1] * 0.5 / d, 1.0, 14.0); vA = smoothstep(1.5, 5.0, d) * 0.85; }`,
    fragmentShader: `varying float vA; void main() { float a = smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(1.0, 0.98, 0.97, a * vA); }`,
  }));
  flakes.frustumCulled = false; flakes.renderOrder = 5;
  if (!isFriends()) scene.add(flakes);

  // ---- dirt and snow kicked up by every hoof that leaves the ground ----
  const MAXP = 900, pp = new Float32Array(MAXP * 3), pv = new Float32Array(MAXP * 4), pb = new Float32Array(MAXP * 2).fill(-99);
  const pg = new THREE.BufferGeometry();
  const aP = new THREE.BufferAttribute(pp, 3), aV = new THREE.BufferAttribute(pv, 4), aB = new THREE.BufferAttribute(pb, 2);
  for (const a of [aP, aV, aB]) a.setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute('position', aP); pg.setAttribute('aVel', aV); pg.setAttribute('aBorn', aB);
  const uT = { value: 0 };
  const puffs = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { uT, uH }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aVel; attribute vec2 aBorn; uniform float uT, uH; varying float vA; varying float vK;
      void main() { float a = uT - aBorn.x; float clod = step(0.5, aBorn.y); float life = mix(0.95, 0.62, clod); float u = a / life;
      vec3 p = position + aVel.xyz * mix((1.0 - exp(-a * 3.2)) / 3.2, a, clod); p.y += mix(0.25 * a, -4.9 * a * a, clod); p.y = max(p.y, 0.02);
      vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = (u < 0.0 || u > 1.0) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * m;
      float size = mix(aVel.w * (0.35 + 1.5 * sqrt(max(u, 0.0))), aVel.w * 0.17, clod);
      gl_PointSize = clamp(size * uH * projectionMatrix[1][1] * 0.5 / -m.z, 1.0, 220.0); vA = mix(0.34 * (1.0 - u) * (1.0 - u), 1.0, clod); vK = clod; }`,
    fragmentShader: `varying float vA; varying float vK; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = mix(pow(max(0.0, 1.0 - r), 1.4), smoothstep(1.0, 0.7, r), vK); gl_FragColor = vec4(mix(vec3(0.95, 0.84, 0.76), vec3(0.42, 0.26, 0.16), vK), a * vA); }`,
  }));
  puffs.frustumCulled = false; puffs.renderOrder = 3;
  scene.add(puffs);

  // ---- name tags, drawn on top in screen pixels ----
  const over = new THREE.Scene(), ocam = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
  const stemMat = new THREE.MeshBasicMaterial({ color: '#fbf6ec', transparent: true, opacity: 0.85, depthTest: false });
  const tags = opts.horses.map((h, i) => {
    const b = opts.badges[i];
    if (!b) return null;
    const c = document.createElement('canvas'), x = c.getContext('2d')!, font = '700 52px "Atkinson Hyperlegible", Arial, sans-serif', text = `${b.emoji} ${b.name}`;
    x.font = font; const w = Math.ceil(x.measureText(text).width) + 56;
    c.width = w; c.height = 84; x.font = font;
    x.beginPath(); x.roundRect(5, 5, w - 10, 74, 37); x.fillStyle = '#fbf6ec'; x.fill(); x.lineWidth = 9; x.strokeStyle = h.silk; x.stroke();
    x.fillStyle = '#102a20'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 45);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false }));
    const stem = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), stemMat);
    m.renderOrder = 2; over.add(stem, m);
    return { m, stem, ar: w / 84, lift: 0 };
  });

  // ---- where every horse is ----
  const order = opts.track.standings(FINISH_TIMES[N - 1] + 1);
  const place = opts.horses.map((h) => order.indexOf(h.n));
  const winner = order[0];
  // Horses gather speed out of the start instead of leaving at full gallop; the delay is made up over the first half minute.
  const eased = (t: number) => (t <= 0 ? 0 : t - 0.9 * (1 - Math.exp(-t / 0.9)) * Math.exp(-t / 8));
  const prog = (i: number, t: number) => { // past the line they run on instead of braking
    const T = FINISH_TIMES[place[i]], e = eased(t);
    if (e <= T) return opts.track.progress(opts.horses[i].n, e);
    return 1 + ((1 - opts.track.progress(opts.horses[i].n, T - 0.25)) / 0.25) * (e - T);
  };
  const wi = opts.horses.findIndex((h) => h.n === winner);
  const at = (i: number, t: number) => { const w = prog(wi, t); return w * LB + squeeze((prog(i, t) - w) * GAP); };
  const laneZ = (i: number) => (i - (N - 1) / 2) * LANE;
  const phase = (i: number, x: number) => x / STRIDE + i * 0.37 + 10;

  // Particles: deterministic from the race time, so jumps (replay) just replay the last second.
  const LIFT = LEGS.map((l) => (l.land + 0.24) % 1), HOOF = LEGS.map((_, k) => hoofContacts(LIFT[k])[k]);
  let head = 0, pt = -1;
  const pr = rng(19);
  const emit = (from: number, to: number) => {
    let dirty = false;
    for (let i = 0; i < N; i++) {
      const x1 = at(i, to), a = phase(i, at(i, from)), b = phase(i, x1), v = (x1 - at(i, to - 0.05)) / 0.05;
      if (v < 3) continue;
      LEGS.forEach((l, k) => {
        if (Math.floor(b - LIFT[k]) === Math.floor(a - LIFT[k])) return;
        for (let j = 0; j < 7; j++) {
          const clod = j > 3 ? 1 : 0, o = head * 3;
          pp[o] = x1 + (HOOF[k].x - 311) * S; pp[o + 1] = 0.05; pp[o + 2] = laneZ(i) + (l.near ? 0.16 : -0.16);
          pv.set([-(clod ? 2.5 : 0.6) - pr() * 2.5 + v * (clod ? 0.1 : 0.12), (clod ? 1.8 : 0.5) + pr() * (clod ? 2 : 0.9), (pr() - 0.5) * 1.6, 0.45 + pr() * 0.5], head * 4);
          pb[head * 2] = to; pb[head * 2 + 1] = clod;
          head = (head + 1) % MAXP; dirty = true;
        }
      });
    }
    return dirty;
  };

  // ---- camera: a list of shots; it glides from one to the next and always keeps the leaders framed ----
  type Shot = { p: [number, number, number]; l: [number, number, number]; f: number };
  const SIDE: Shot = { p: [-0.6, 4.3, 18.5], l: [-3.6, 1.45, 0], f: 28 };
  const SHOTS: [number, Shot][] = [
    [0, { p: [10.5, 2.1, 12.5], l: [-2.6, 1.7, 0], f: 34 }],
    [6, SIDE],
    [15, { p: [9.5, 3.4, 12.5], l: [-3.2, 1.5, -0.4], f: 33 }],
    [22, { p: [-1.5, 9.5, 17], l: [-3.4, 0.9, -0.6], f: 31 }],
    [29, { p: [-1, 1.9, 16.5], l: [-3.4, 1.75, 0], f: 29 }],
    [36, { p: [-15.5, 5.4, 11.5], l: [-1.2, 1.2, -0.8], f: 33 }],
    [42.5, SIDE],
    [49, { p: [5.5, 2.5, 15], l: [-3, 1.6, 0], f: 29 }],
    [53, { p: [1.2, 3, 16.5], l: [-2.6, 1.6, 0], f: 28 }],
  ];
  const mix = (a: Shot, b: Shot, k: number): Shot => ({ p: a.p.map((v, i) => v + (b.p[i] - v) * k) as Shot['p'], l: a.l.map((v, i) => v + (b.l[i] - v) * k) as Shot['l'], f: a.f + (b.f - a.f) * k });
  const shotAt = (t: number) => {
    if (opts.reduceMotion) return SIDE;
    let s = SHOTS[0][1];
    for (let i = 1; i < SHOTS.length; i++) if (t > SHOTS[i][0]) s = mix(s, SHOTS[i][1], ss(SHOTS[i][0], SHOTS[i][0] + 2.4, t));
    return s;
  };

  const setLevel = (n: number) => {
    q = n;
    const L = LEVELS[q], w = W(), h = H();
    renderer.setPixelRatio(Math.max(0.4, Math.min(devicePixelRatio || 1, 2, Math.sqrt(L.px / (w * h)))));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    ocam.right = w; ocam.top = h; ocam.updateProjectionMatrix();
    sg.setDrawRange(0, L.snow);
    key.castShadow = L.shadow > 0;
    if (L.shadow && key.shadow.mapSize.x !== L.shadow) { key.shadow.mapSize.setScalar(L.shadow); key.shadow.map?.dispose(); key.shadow.map = null; }
    uH.value = renderer.domElement.height;
  };
  setLevel(q);
  const ro = new ResizeObserver(() => setLevel(q));
  ro.observe(host);

  let clock = 0, stageClock = 0, last: Stage | null = null, wall = 0, frames = 0, warm = 0, slow = 0, hopeless = 0;
  const m4 = new THREE.Matrix4(), rot = new THREE.Matrix4(), v3 = new THREE.Vector3(), look = new THREE.Vector3();
  const xs = new Array<number>(N).fill(0);

  function update({ t: rt, dt, stage, excite }: SceneFrame) {
    if (lost) throw new Error('contexto WebGL perdido');
    clock += dt;
    if (stage !== last) { stageClock = 0; }
    const jumped = stage !== last; last = stage; stageClock += dt;
    // After the replay the winner keeps running, very slowly, behind the result card.
    const t = stage === 'done' ? F0 + 0.4 + Math.min(3, stageClock * 0.12) : stage === 'countdown' ? 0 : rt;
    uTime.value = clock; uT.value = t;

    const run = opts.reduceMotion ? (t > 0 ? 1 : 0) : ss(0, 0.8, t);
    for (let i = 0; i < N; i++) {
      const x = (xs[i] = at(i, t)), ph = phase(i, x), z = laneZ(i), s = ((ph % 1) + 1) % 1;
      const idle = 0.5 + 0.5 * Math.sin(clock * (1.1 + i * 0.13) + i * 1.9);
      pose.setXYZ(i, s, run, idle);
      m4.makeTranslation(x, 0, z);
      horses.setMatrixAt(i, m4);
      blobs.setMatrixAt(i, rot.makeTranslation(x - 1.35, 0.02, z));
      const bm = bodyMotion(s), y = -(bm.y + jockeyOffset(s)) * S * run, a = (-bm.pitch * Math.PI) / 180 * run;
      const M = riders[i].matrix.copy(m4).multiply(rot.makeTranslation(PIVOT.x, PIVOT.y + y, 0)).multiply(rot.makeRotationZ(a)).multiply(rot.makeTranslation(-PIVOT.x, -PIVOT.y, 0));
      riders[i].matrixWorld.copy(M);
    }
    pose.needsUpdate = true; horses.instanceMatrix.needsUpdate = true; blobs.instanceMatrix.needsUpdate = true;

    // particles
    let dirty = false;
    if (jumped || t < pt || t - pt > 0.5) { pb.fill(-99); for (let k = 0; k < 60; k++) { const b = t - 1 + (k + 1) / 60; if (b > 0.02) dirty = emit(b - 1 / 60, b) || dirty; } dirty = true; } else if (t > pt) dirty = emit(pt, t);
    pt = t;
    if (dirty) for (const b of [aP, aV, aB]) b.needsUpdate = true;

    // camera
    const so = [...xs].sort((a, b) => b - a), lead = so[0] * 0.5 + so[1] * 0.3 + so[2] * 0.2;
    let s: Shot, ref = lead;
    if (stage === 'countdown') {
      const k = opts.reduceMotion ? 1 : ss(0, 5, stageClock);
      s = mix({ p: [8.5, 1.9, 11], l: [-1.6, 1.75, -0.6], f: 40 }, SHOTS[0][1], k); ref = 0;
    } else if (stage === 'live') {
      s = shotAt(t);
      // pull back a little when the pack is strung out
      const wide = clamp((so[0] - so[N - 1] - 7) / 7) * 0.36 * (1 - ss(F0 - 6, F0 - 1, t));
      s = { ...s, f: s.f * (1 + wide), l: [s.l[0] - wide * 8, s.l[1], s.l[2]] };
      ref = lead;
    } else if (stage === 'photo') { s = { p: [0, 2.6, 15.5], l: [-1.6, 1.55, 0], f: 24 }; ref = LB; } else if (stage === 'replay' && !opts.reduceMotion) {
      const k = ss(F0 - 2.2, F0 - 0.1, t);
      s = mix({ p: [7.5, 1.5, 9.5], l: [-2.4, 1.75, 0], f: 29 }, { p: [1.4, 2.1, 13.5], l: [-1.7, 1.6, 0], f: 25 }, k); ref = lead + (Math.min(xs[wi], LB) - lead) * k;
    } else if (stage === 'done' && !opts.reduceMotion) {
      const a = 0.75 - stageClock * 0.05; s = { p: [-1.2 + Math.sin(a) * 9, 2.2, laneZ(wi) + Math.cos(a) * 9 + 1], l: [-1.2, 1.7, laneZ(wi)], f: 32 }; ref = xs[wi];
    } else { s = SIDE; ref = xs[wi]; }
    const asp = cam.aspect, fit = asp < 1.6 ? Math.min(2, 1.6 / asp) : 1; // narrow screens: keep the same width of track
    cam.fov = (Math.atan(Math.tan((s.f * Math.PI) / 360) * fit) * 360) / Math.PI;
    cam.position.set(ref + s.p[0], s.p[1], s.p[2]);
    if (stage === 'live' && !opts.reduceMotion) { cam.position.y += Math.sin(clock * 1.7) * 0.03; cam.position.x += Math.sin(clock * 1.1) * 0.05; }
    look.set(ref + s.l[0], s.l[1], s.l[2]);
    cam.lookAt(look); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const mid = ref - 3;
    // Snap the shadow map to its own texels: the edges must not crawl while the camera travels.
    const tx = Math.round(mid / 0.25) * 0.25;
    key.position.set(tx + 11, 21, 15); key.target.position.set(tx, 0, 0);
    rim.position.set(mid + 8, 7, -18); rim.target.position.set(mid, 1, 0);
    uCam.value.copy(cam.position);
    world.update({ camX: cam.position.x, clock, excite: stage === 'countdown' ? 0 : excite, finishing: stage !== 'countdown' && t > F0 - 5, cheer: stage === 'live' || stage === 'countdown' ? 0 : 1 });
    flash.style.opacity = stage === 'photo' ? String(Math.max(0, 1 - stageClock * 2.6)) : '0';

    // name tags: pinned above each jockey, pushed up when they would cover one another
    const w = W(), h = H(), th = clamp(h * 0.042, 18, 64);
    const show = stage === 'done' ? 0 : 1;
    const put: { x: number; y: number; w: number }[] = [];
    const list = tags.map((tg, i) => { v3.set(xs[i] - 1.12, TAG_Y, laneZ(i)).project(cam); return { tg, i, x: (v3.x * 0.5 + 0.5) * w, y: (v3.y * 0.5 + 0.5) * h, vis: v3.z < 1 }; }).sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (!e.tg) continue;
      const tw = th * e.tg.ar, base = e.y + th * 0.75;
      let y = base;
      for (let k = 0; k < 8; k++) { const hit = put.find((o) => Math.abs(o.x - e.x) < (o.w + tw) / 2 + 4 && Math.abs(o.y - y) < th * 1.08); if (!hit) break; y = hit.y + th * 1.1; }
      put.push({ x: e.x, y, w: tw });
      e.tg.lift += (y - base - e.tg.lift) * (jumped ? 1 : 1 - Math.exp(-dt * 9));
      const yy = Math.min(h * 0.9, base + e.tg.lift);
      e.tg.m.visible = e.tg.stem.visible = show > 0 && e.vis && e.x > -tw && e.x < w + tw;
      e.tg.m.position.set(e.x, yy, 0); e.tg.m.scale.set(tw, th, 1); e.tg.m.renderOrder = 20 + e.i;
      const len = yy - e.y; e.tg.stem.position.set(e.x, e.y + len / 2, 0); e.tg.stem.scale.set(Math.max(1.5, th * 0.07), Math.max(1, len), 1);
    }

    renderer.autoClear = true;
    renderer.render(scene, cam);
    renderer.autoClear = false;
    if (show) renderer.render(over, ocam);

    // Quality: measured over about a second of real time. Clearly slow drops a level at once,
    // slightly slow needs two bad seconds in a row; a weak TV settles before the horses leave.
    const now = performance.now();
    if (now - wall > 1500) { wall = now; frames = 0; } // first frame, or back from a hidden tab
    frames++;
    if (now - wall >= 900) {
      const ms = (now - wall) / (frames - 1 || 1); wall = now; frames = 1;
      slow = ms > 40 ? 2 : ms > 23 ? slow + 1 : 0;
      if (warm++ > 0 && !document.hidden) {
        if (slow >= 2 && q < LEVELS.length - 1) { slow = 0; setLevel(ms > 80 ? LEVELS.length - 1 : q + 1); try { localStorage.setItem(KEY, String(q)); } catch { /* private mode */ } }
        // Under 20 frames a second with nothing left to remove, three seconds running.
        else hopeless = q === LEVELS.length - 1 && ms > 50 ? hopeless + 1 : 0;
      }
    }
  }

  // Compile and upload everything now, during the countdown, so nothing stalls at the start.
  const loadMs0 = performance.now();
  update({ t: 0, dt: 0, stage: 'countdown', track: opts.track, excite: 0 });
  last = null; clock = 0; stageClock = 0; wall = 0;
  console.info(`[carrera 3D] lista en ${Math.round(performance.now() - t0)} ms (primer dibujo ${Math.round(performance.now() - loadMs0)} ms), calidad ${q}`);

  return {
    update,
    tooSlow: () => hopeless >= 3,
    destroy() {
      ro.disconnect();
      const seen = new Set<{ dispose(): void }>();
      for (const sc of [scene, over]) sc.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) seen.add(m.geometry); for (const k of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) { seen.add(k); const map = (k as THREE.MeshBasicMaterial).map; if (map) seen.add(map); } });
      for (const d of [bake.pos, bake.nor, digitTex, key.shadow, depthMat]) seen.add(d);
      seen.forEach((d) => d.dispose());
      renderer.dispose(); renderer.forceContextLoss();
      renderer.domElement.remove(); veil.remove(); flash.remove();
    },
  };
};


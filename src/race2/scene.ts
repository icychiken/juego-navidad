import { Application, Assets, ColorMatrixFilter, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { DUST_LEVELS, createDustLayer, dustGeometries, dustTables, type DustLayer } from './dust';
import type { Horse } from '../config/horses';
import { FINISH_TIMES, type RaceTrack } from '../logic/race';
import type { Stage } from '../logic/raceTimeline';
import { ART_H, ART_W, BODY_PIVOT, GALLOP_FRAMES, GROUND, HAIR_POSES, HAIR_SCALE, MANE_CROP, NOSE_X, TAIL_CROP, bodyMotion, hasMarkings, hoofContacts, horseBodySVG, jockeyOffset, riderSVG } from './horseArt';

/**
 * The race drawn with PixiJS (WebGL). Purely imperative: React calls `update` every frame with the
 * race time and nothing here touches React state. World units are pixels at zoom 1; the track runs
 * from x = 0 (start) to x = L (finish).
 */
export interface SceneFrame { t: number; dt: number; stage: Stage; track: RaceTrack; excite: number }
export interface RaceScene { update(f: SceneFrame): void; destroy(): void }

const NOSE = NOSE_X / ART_W; // anchor so progress 1 = nose on the line
const HOOF = GROUND / ART_H;
/**
 * Live, the stride has GALLOP_FRAMES (30) poses shown at 60 per second: 2 strides/s, close to a real
 * racehorse. The slow-motion replay uses twice as many poses (60) so the legs stay smooth at 0.25×.
 * `?fps=` overrides the live rate in the demo.
 */
const GALLOP_FPS = Number(new URLSearchParams(location.hash.split('?')[1] ?? '').get('fps')) || 60;
const STRIDES_PER_SEC = GALLOP_FPS / GALLOP_FRAMES;
const POSES = GALLOP_FRAMES * 2; // textures per layer: even ones live, all of them in the replay
const poseFrame = (p: number) => (p * GALLOP_FRAMES) / POSES; // pose index → art frame (fractional)
/** Neutral coat the shared frames are drawn in; each horse tints it to its own colour. */
const BASE_COAT = '#e3dbd2';
const coatTint = (coat: string) => {
  const c = parseInt(coat.slice(1), 16), b = parseInt(BASE_COAT.slice(1), 16);
  const ch = (sh: number) => Math.min(255, Math.round((((c >> sh) & 255) * 255) / ((b >> sh) & 255)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const CONTACTS = Array.from({ length: POSES }, (_, p) => hoofContacts(p / POSES));
const MOTION = Array.from({ length: POSES }, (_, p) => ({ ...bodyMotion(p / POSES), jy: jockeyOffset(p / POSES) }));
const RACE_METRES = 1200;
const FONT = 'Atkinson Hyperlegible, Arial, sans-serif';
const DISPLAY = 'Bagel Fat One, Arial Black, sans-serif';

const rand = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

type Crop = { x: number; y: number; w: number; h: number };
const FULL: Crop = { x: 0, y: 0, w: ART_W, h: ART_H };
/** Rasterize an art-space SVG (optionally only the `crop` rectangle of it) to a canvas. */
async function rasterize(svg: string, scale: number, crop: Crop = FULL): Promise<HTMLCanvasElement> {
  const img = new Image();
  const cropped = svg.replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="${crop.x} ${crop.y} ${crop.w} ${crop.h}" width="${crop.w}" height="${crop.h}"`);
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cropped)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.ceil(crop.w * scale); c.height = Math.ceil(crop.h * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** The baked hair images, one per pose and layer. */
export function raceHairUrls() {
  const base = import.meta.env.BASE_URL;
  const n = (p: number) => String(p).padStart(2, '0');
  return [...Array.from({ length: HAIR_POSES }, (_, p) => `${base}pelo/tail-${n(p)}.webp`), ...Array.from({ length: HAIR_POSES }, (_, p) => `${base}pelo/mane-${n(p)}.webp`)];
}
/** Start downloading the hair images early (before the race) so the scene starts instantly. */
export function preloadRaceHair() {
  for (const u of raceHairUrls()) { const i = new Image(); i.src = u; }
}

export async function createRaceScene(host: HTMLElement, opts: { horses: Horse[]; badges: ({ emoji: string; name: string } | null)[]; reduceMotion: boolean; track: RaceTrack }): Promise<RaceScene> {
  const t0 = performance.now();
  const app = new Application();
  const resolution = Math.min(window.devicePixelRatio || 1, 1.5);
  await app.init({ resizeTo: host, backgroundAlpha: 0, antialias: true, resolution, autoDensity: true, preference: 'webgl' });
  host.appendChild(app.canvas);
  app.ticker.stop(); // we render from our own loop
  const W = host.clientWidth, H = host.clientHeight;
  const L = W * 2.6;
  const r = rand(7);

  // ---- textures, sized for how big the horses appear on screen ----
  // One shared set of gallop frames in a neutral coat (tinted per horse), one set of white markings,
  // and a saddle + jockey per horse that only move with the body.
  const horseH = H * 0.22;
  const texScale = Math.min(2, Math.max(0.8, (horseH * 1.45 * resolution) / ART_H));
  const raster = async (svg: string, crop?: Crop) => Texture.from(await rasterize(svg, texScale, crop));
  // Tail and mane: 100 000 hairs per pose, baked into images (public/pelo). If they cannot be
  // loaded, fall back to drawing the lighter 1000-hair version.
  let tailFrames: Texture[], maneFrames: Texture[], hairScale = HAIR_SCALE, hairOwned = false;
  try {
    const urls = raceHairUrls();
    const loaded = await Assets.load<Texture>(urls);
    tailFrames = urls.filter((u) => u.includes('/tail-')).map((u) => loaded[u]);
    maneFrames = urls.filter((u) => u.includes('/mane-')).map((u) => loaded[u]);
    if (tailFrames.length !== POSES || tailFrames.some((t) => !t)) throw new Error('pelo incompleto');
  } catch (e) {
    console.warn('[carrera] pelo horneado no disponible, dibujo la versión ligera', e);
    hairScale = texScale; hairOwned = true;
    tailFrames = await Promise.all(Array.from({ length: POSES }, (_, p) => raster(horseBodySVG(poseFrame(p), BASE_COAT, 'tail'), TAIL_CROP)));
    maneFrames = await Promise.all(Array.from({ length: POSES }, (_, p) => raster(horseBodySVG(poseFrame(p), BASE_COAT, 'mane'), MANE_CROP)));
  }
  const bodyFrames = await Promise.all(Array.from({ length: POSES }, (_, p) => raster(horseBodySVG(poseFrame(p), BASE_COAT))));
  const markFrames = opts.horses.some(hasMarkings) ? await Promise.all(Array.from({ length: POSES }, (_, p) => raster(horseBodySVG(poseFrame(p), BASE_COAT, 'marks')))) : [];
  const riders = await Promise.all(opts.horses.map(async (h) => ({ saddle: await raster(riderSVG(h, 'saddle', h.n + 1)), jockey: await raster(riderSVG(h, 'jockey')) })));
  const allTextures = [...bodyFrames, ...markFrames, ...(hairOwned ? [...tailFrames, ...maneFrames] : []), ...riders.flatMap((r) => [r.saddle, r.jockey])];

  // ---- layout (screen fractions) ----
  const TRACK_TOP = H * 0.43, TRACK_BOT = H * 0.86;
  const laneY = (i: number) => TRACK_TOP + H * 0.055 + i * ((TRACK_BOT - TRACK_TOP - H * 0.07) / 5);
  const laneScale = (i: number) => 0.8 + i * 0.04;

  // ---- background (screen space, parallax) ----
  const bg = new Container();
  app.stage.addChild(bg);
  const sky = new Graphics();
  const bands = ['#06202b', '#0a2f3a', '#0e3f47', '#155552', '#1f6b5c'];
  bands.forEach((c, i) => sky.rect(0, (i * H * 0.45) / bands.length, W, H * 0.45 / bands.length + 1).fill(c));
  sky.circle(W * 0.82, H * 0.1, H * 0.05).fill({ color: '#f2e6b8' });
  sky.circle(W * 0.82, H * 0.1, H * 0.075).fill({ color: '#f2e6b8', alpha: 0.12 });
  for (let i = 0; i < 70; i++) sky.circle(r() * W, r() * H * 0.3, 0.6 + r() * 1.4).fill({ color: '#fbf6ec', alpha: 0.4 + r() * 0.5 });
  bg.addChild(sky);

  const layer = (factor: number) => { const c = new Container(); (c as Container & { factor: number }).factor = factor; bg.addChild(c); return c as Container & { factor: number }; };
  const span = (factor: number) => W * 1.4 + (L + W) * factor;

  // Mountains with snow caps
  const mountains = layer(0.06);
  {
    const g = new Graphics();
    const len = span(0.06);
    for (let x = -W * 0.2; x < len; x += W * (0.14 + r() * 0.1)) {
      const w = W * (0.18 + r() * 0.14), h = H * (0.12 + r() * 0.1), base = H * 0.36;
      g.poly([x, base, x + w / 2, base - h, x + w, base]).fill('#24475a');
      g.poly([x + w / 2 - w * 0.12, base - h + h * 0.24, x + w / 2, base - h, x + w / 2 + w * 0.12, base - h + h * 0.24, x + w / 2 + w * 0.04, base - h + h * 0.18, x + w / 2 - w * 0.03, base - h + h * 0.26]).fill('#e8f0f2');
    }
    mountains.addChild(g);
  }
  // Pine forest
  const pines = layer(0.22);
  {
    const g = new Graphics();
    const len = span(0.22);
    for (let x = -W * 0.1; x < len; x += H * (0.025 + r() * 0.03)) {
      const h = H * (0.08 + r() * 0.07), w = h * 0.55, base = H * 0.335 + r() * H * 0.01;
      g.rect(x - w * 0.06, base - h * 0.12, w * 0.12, h * 0.14).fill('#3b2a1e');
      for (let k = 0; k < 3; k++) {
        const y0 = base - h * 0.1 - k * h * 0.28, ww = w * (1 - k * 0.25);
        g.poly([x - ww / 2, y0, x, y0 - h * 0.42, x + ww / 2, y0]).fill(k % 2 ? '#0f3a2c' : '#134634');
        g.poly([x - ww * 0.18, y0 - h * 0.3, x, y0 - h * 0.42, x + ww * 0.18, y0 - h * 0.3]).fill('#e8f0f2');
      }
    }
    pines.addChild(g);
  }
  // Grandstand with crowd
  const stand = layer(0.5);
  const crowd: { s: Sprite; y: number; p: number; f: number }[] = [];
  {
    const len = span(0.5);
    const g = new Graphics();
    const top = H * 0.315, bot = H * 0.43;
    g.rect(-W * 0.1, top, len, bot - top).fill('#4a1d24');
    for (let x = -W * 0.1; x < len; x += W * 0.1) {
      g.rect(x, top - H * 0.035, W * 0.1, H * 0.035).fill('#c8323b');
      g.poly([x, top - H * 0.035, x + W * 0.05, top - H * 0.065, x + W * 0.1, top - H * 0.035]).fill('#a0242c');
      g.rect(x, top - H * 0.004, W * 0.1, H * 0.008).fill('#f2c14e');
    }
    stand.addChild(g);
    const person = new Graphics();
    person.roundRect(-6, 0, 12, 16, 5).fill('#ffffff');
    person.circle(0, -5, 5.5).fill('#ffffff');
    const tex = app.renderer.generateTexture(person);
    const shirts = [0xc8323b, 0xf2c14e, 0x30a46c, 0x3e8ef7, 0xfbf6ec, 0xa06cd5, 0xf76b15, 0xe5484d];
    const rows = 4;
    for (let row = 0; row < rows; row++) {
      const y = top + H * 0.022 + row * H * 0.026;
      for (let x = -W * 0.1 + r() * 10; x < len; x += 13 + r() * 9) {
        const s = new Sprite(tex);
        s.anchor.set(0.5, 1);
        s.scale.set((H / 1080) * (0.9 + row * 0.1));
        s.tint = shirts[Math.floor(r() * shirts.length)];
        s.position.set(x, y + 16 * s.scale.y);
        stand.addChild(s);
        crowd.push({ s, y: s.y, p: r() * Math.PI * 2, f: 5 + r() * 5 });
      }
    }
  }

  // ---- world (track, horses), scaled by the camera ----
  const world = new Container();
  app.stage.addChild(world);
  const ground = new Graphics();
  ground.rect(-W * 2, TRACK_TOP - H * 0.02, L + W * 5, H).fill('#2c6b45');
  ground.rect(-W * 2, TRACK_TOP, L + W * 5, TRACK_BOT - TRACK_TOP).fill('#b98a5c');
  for (let i = 0; i < 6; i++) ground.rect(-W * 2, laneY(i) - 2, L + W * 5, 4).fill({ color: '#a57a4f', alpha: 0.6 });
  for (let i = 0; i < 260; i++) ground.circle(-W * 2 + r() * (L + W * 5), TRACK_TOP + r() * (TRACK_BOT - TRACK_TOP), 1 + r() * 2.5).fill({ color: r() > 0.5 ? '#9c714a' : '#cfa274', alpha: 0.7 });
  ground.rect(-W * 2, TRACK_BOT, L + W * 5, H * 0.02).fill('#e8f0f2');
  // start and finish lines
  ground.rect(-4, TRACK_TOP, 8, TRACK_BOT - TRACK_TOP).fill('#fbf6ec');
  const sq = H * 0.018;
  for (let y = TRACK_TOP, k = 0; y < TRACK_BOT; y += sq, k++) {
    ground.rect(L - sq, y, sq, sq).fill(k % 2 ? '#102a20' : '#fbf6ec');
    ground.rect(L, y, sq, sq).fill(k % 2 ? '#fbf6ec' : '#102a20');
  }
  world.addChild(ground);

  // Far rail: candy-cane posts with distance markers
  const rail = (y: number) => {
    const g = new Graphics();
    g.rect(-W * 2, y - H * 0.03, L + W * 5, H * 0.008).fill('#fbf6ec');
    for (let x = -W * 2; x < L + W * 3; x += H * 0.09) {
      g.rect(x, y - H * 0.035, H * 0.008, H * 0.04).fill('#fbf6ec');
      g.rect(x, y - H * 0.025, H * 0.008, H * 0.007).fill('#c8323b');
      g.rect(x, y - H * 0.008, H * 0.008, H * 0.007).fill('#c8323b');
    }
    return g;
  };
  world.addChild(rail(TRACK_TOP + H * 0.005));
  for (const m of [400, 200, 100]) {
    const x = L * (1 - m / RACE_METRES);
    const post = new Graphics();
    post.rect(x - H * 0.004, TRACK_TOP - H * 0.08, H * 0.008, H * 0.08).fill('#fbf6ec');
    post.roundRect(x - H * 0.045, TRACK_TOP - H * 0.12, H * 0.09, H * 0.045, H * 0.01).fill('#c8323b');
    const tx = new Text({ text: `${m} m`, style: { fontFamily: FONT, fontWeight: '700', fontSize: H * 0.026, fill: '#fbf6ec' } });
    tx.anchor.set(0.5); tx.position.set(x, TRACK_TOP - H * 0.0975);
    world.addChild(post, tx);
  }
  // Finish arch
  {
    const g = new Graphics();
    const top = TRACK_TOP - H * 0.13;
    g.rect(L - H * 0.008, top, H * 0.016, TRACK_TOP - top).fill('#fbf6ec');
    g.roundRect(L - H * 0.13, top - H * 0.06, H * 0.26, H * 0.07, H * 0.015).fill('#f2c14e');
    world.addChild(g);
    const tx = new Text({ text: 'META', style: { fontFamily: DISPLAY, fontSize: H * 0.045, fill: '#102a20' } });
    tx.anchor.set(0.5); tx.position.set(L, top - H * 0.025);
    world.addChild(tx);
  }

  // Stride phase of every horse as a function of race time (integrated speed), sampled at 60 Hz.
  // The gallop and the GPU dust both read it, so legs and dust always agree, also in the replay.
  const FRAMES = Math.ceil((FINISH_TIMES[FINISH_TIMES.length - 1] + 4) * 60);
  const phaseTab = opts.horses.map((_, i) => {
    const a = new Float32Array(FRAMES);
    let ph = i * 0.37;
    for (let f = 0; f < FRAMES; f++) { a[f] = ph; ph += opts.track.speed(i, f / 60) * STRIDES_PER_SEC / 60; }
    return a;
  });
  const phaseAt = (i: number, t: number) => {
    const x = Math.max(0, Math.min(FRAMES - 1.001, t * 60)), f0 = Math.floor(x);
    return phaseTab[i][f0] + (phaseTab[i][f0 + 1] - phaseTab[i][f0]) * (x - f0);
  };
  const tables = dustTables(opts.horses.length, FRAMES,
    (h, f) => [opts.track.progress(h, f / 60) * L, phaseTab[h][f], opts.track.speed(h, f / 60)],
    POSES, (p, k) => { const c = CONTACTS[p][k]; return [c.x, c.y, c.stance ? 1 : 0, c.u]; });
  // Quality: start with the most dust and step down while the frame rate cannot keep up.
  const dustUrl = Number(new URLSearchParams(location.hash.split('?')[1] ?? '').get('polvo'));
  const dustFixed = new URLSearchParams(location.hash.split('?')[1] ?? '').has('polvo') && Number.isInteger(dustUrl) && dustUrl >= 0 && dustUrl < DUST_LEVELS.length;
  // Start in the middle; during the countdown (no dust yet, but the GPU still does all the work)
  // climb towards the full 1000× while the computer keeps 60 fps, and drop whenever it cannot.
  let dustLevel = dustFixed ? dustUrl : 2;
  const dustLayers: DustLayer[] = [];
  const geoms = dustGeometries();

  // Horses (far lanes drawn first); each lane has its own dust layer just behind its horse.
  const horses = opts.horses.map((h, i) => {
    const k = (horseH / ART_H) * laneScale(i); // world px per art px
    const dust = createDustLayer(geoms, tables, i, laneY(i), k, NOSE_X, GROUND, dustLevel);
    dustLayers.push(dust);
    world.addChild(dust.mesh);
    const c = new Container();
    const sk = k / texScale;
    const hairLayer = (tex: Texture, crop: Crop) => {
      const sp = new Sprite(tex);
      sp.anchor.set((NOSE_X - crop.x) / crop.w, (GROUND - crop.y) / crop.h); sp.scale.set(k / hairScale); sp.tint = h.mane;
      return sp;
    };
    const tail = hairLayer(tailFrames[0], TAIL_CROP);
    c.addChild(tail);
    const body = new Sprite(bodyFrames[0]);
    body.anchor.set(NOSE, HOOF); body.scale.set(sk); body.tint = coatTint(h.coat);
    c.addChild(body);
    const marks = hasMarkings(h) && markFrames.length ? new Sprite(markFrames[0]) : null;
    if (marks) { marks.anchor.set(NOSE, HOOF); marks.scale.set(sk); c.addChild(marks); }
    const mane = hairLayer(maneFrames[0], MANE_CROP);
    c.addChild(mane);
    // Saddle and jockey rotate about the body pivot like the torso does.
    const pivotX = (BODY_PIVOT.x - NOSE_X) * k, pivotY = (BODY_PIVOT.y - GROUND) * k;
    const mk = (t: Texture) => { const sp = new Sprite(t); sp.anchor.set(BODY_PIVOT.x / ART_W, BODY_PIVOT.y / ART_H); sp.scale.set(sk); c.addChild(sp); return sp; };
    const saddle = mk(riders[i].saddle), jockey = mk(riders[i].jockey);
    const b = opts.badges[i];
    let badge: Container | null = null;
    if (b) {
      badge = new Container();
      const tx = new Text({ text: `${b.emoji} ${b.name}`, style: { fontFamily: FONT, fontWeight: '700', fontSize: H * 0.024, fill: '#102a20' } });
      tx.anchor.set(0.5);
      const bgp = new Graphics();
      const pw = tx.width + H * 0.03, ph = tx.height + H * 0.01;
      bgp.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2).fill('#fbf6ec').stroke({ color: h.silk, width: H * 0.005 });
      bgp.poly([-H * 0.008, ph / 2 - 1, 0, ph / 2 + H * 0.01, H * 0.008, ph / 2 - 1]).fill('#fbf6ec');
      badge.addChild(bgp, tx);
      badge.position.set(-ART_W * k * 0.42, -ART_H * k * 0.98);
      c.addChild(badge);
    }
    c.y = laneY(i);
    world.addChild(c);
    return { c, body, marks, tail, mane, saddle, jockey, pivotX, pivotY, k, phase: i * 0.37, badge, lastFrame: -1 };
  });

  // Near rail in front of the horses
  world.addChild(rail(TRACK_BOT + H * 0.06));

  // Photo flash
  const flash = new Graphics(); flash.rect(0, 0, W, H).fill('#ffffff'); flash.alpha = 0;
  app.stage.addChild(flash);
  const cm = new ColorMatrixFilter();

  let camX = 0, zoom = 1, lastStage: Stage | null = null, clock = 0, perfN = -10, perfT = 0;
  const trackMid = (TRACK_TOP + TRACK_BOT) / 2;

  function update({ t, dt, stage, track, excite }: SceneFrame) {
    clock += dt;
    const xs = opts.horses.map((h) => track.progress(h.n, t) * L);
    const order = xs.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).map((p) => p[1]);
    const live = stage === 'live';

    // Camera: follow the front of the pack; lock on the line for the photo and the replay.
    let targetX: number, targetZoom = 1;
    if (stage === 'countdown') targetX = W * 0.12;
    else if (stage === 'live') {
      const lead = (xs[order[0]] * 0.5 + xs[order[1]] * 0.3 + xs[order[2]] * 0.2);
      targetX = lead + W * 0.08;
      const left = FINISH_TIMES[0] - t;
      if (!opts.reduceMotion && left < 10) targetZoom = 1 + Math.min(1, (10 - left) / 6) * 0.3;
    } else { targetX = L - W * 0.04; targetZoom = opts.reduceMotion ? 1 : 1.45; }
    const snap = stage !== lastStage && (stage === 'photo' || stage === 'replay');
    const ease = snap ? 1 : 1 - Math.exp(-dt * (stage === 'live' ? 3.5 : 2));
    camX += (targetX - camX) * ease;
    zoom += (targetZoom - zoom) * (snap ? 1 : 1 - Math.exp(-dt * 1.5));

    world.pivot.set(camX, trackMid);
    world.position.set(W * 0.55, trackMid + H * 0.02 * (zoom - 1));
    world.scale.set(zoom);
    for (const child of bg.children) {
      const f = (child as Container & { factor?: number }).factor;
      if (f !== undefined) child.x = -camX * f;
    }

    // Horses
    horses.forEach((hh, i) => {
      if (stage !== 'countdown') hh.phase = phaseAt(i, t);
      else hh.phase = i * 0.37 + Math.sin(clock * 2 + i) * 0.01;
      const cyc = ((hh.phase % 1) + 1) % 1;
      const fr = stage === 'replay' ? Math.floor(cyc * POSES) % POSES : (Math.floor(cyc * GALLOP_FRAMES) % GALLOP_FRAMES) * 2;
      if (fr !== hh.lastFrame) {
        hh.lastFrame = fr;
        hh.body.texture = bodyFrames[fr];
        if (hh.marks) hh.marks.texture = markFrames[fr];
        hh.tail.texture = tailFrames[fr]; hh.mane.texture = maneFrames[fr];
        const m = MOTION[fr];
        const rot = (m.pitch * Math.PI) / 180;
        hh.saddle.position.set(hh.pivotX, hh.pivotY + m.y * hh.k); hh.saddle.rotation = rot;
        hh.jockey.position.set(hh.pivotX, hh.pivotY + (m.y + m.jy) * hh.k); hh.jockey.rotation = rot;
      }
      hh.c.x = xs[i];
      if (hh.badge) hh.badge.scale.set(order[0] === i && live && t > 2 ? 1.12 : 1);
      dustLayers[i].set(t, zoom * resolution);
    });

    // Crowd jumps more as the finish nears
    const jump = opts.reduceMotion ? 0 : (H / 1080) * (2 + excite * 9);
    for (const c of crowd) c.s.y = c.y - Math.max(0, Math.sin(clock * c.f + c.p)) * jump;

    // Photo finish: white flash and a sepia tint while frozen and replaying
    if (stage === 'photo' && lastStage !== 'photo') flash.alpha = 0.9;
    flash.alpha = Math.max(0, flash.alpha - dt * 1.6);
    const tinted = stage === 'photo' || stage === 'replay';
    if (tinted && !app.stage.filters?.length) { cm.reset(); cm.sepia(true); cm.saturate(-0.25, true); app.stage.filters = [cm]; }
    if (!tinted && app.stage.filters?.length) app.stage.filters = [];

    // Adapt the amount of dust to this computer (checked every 12 frames).
    perfN++; perfT += dt;
    if (perfN >= 12 && !dustFixed) {
      const avg = perfT / perfN;
      let next = dustLevel;
      if (avg > 1 / 50) next = Math.min(DUST_LEVELS.length - 1, dustLevel + (avg > 0.05 ? 2 : 1));
      else if (stage === 'countdown' && avg < 1 / 57 && dustLevel > 0) next = dustLevel - 1;
      if (next !== dustLevel) {
        dustLevel = next;
        dustLayers.forEach((d) => d.setLevel(dustLevel));
        console.info(`[carrera] polvo: ${DUST_LEVELS[dustLevel] * 6} motas`);
      }
      perfN = 0; perfT = 0;
    }

    lastStage = stage;
    app.render();
  }

  console.info(`[carrera] escena lista en ${Math.round(performance.now() - t0)} ms`);
  return {
    update,
    destroy() {
      allTextures.forEach((t) => t.destroy(true));
      tables.track.destroy(true); tables.hooves.destroy(true); geoms.destroy();
      app.destroy(true, { children: true, texture: true });
    },
  };
}

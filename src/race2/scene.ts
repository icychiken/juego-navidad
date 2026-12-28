import { isFriends } from '../lib/mode';
import { Application, Assets, CanvasSource, ColorMatrixFilter, Container, Graphics, Rectangle, Sprite, Text, Texture, TilingSprite } from 'pixi.js';
import { MotionBlurFilter, ZoomBlurFilter } from 'pixi-filters';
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
export interface RaceScene {
  update(f: SceneFrame): void; destroy(): void;
  /** Even at the lowest quality this screen cannot keep up: a lighter scene should take over. */
  tooSlow?(): boolean;
}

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

/** Texture resolution of the horse art: depends only on the screen, so it can be prepared early. */
function artScale() {
  const res = Math.min(window.devicePixelRatio || 1, 1.5);
  return Math.min(2, Math.max(0.8, (window.innerHeight * 0.17 * 1.45 * res) / ART_H));
}
type Art = { body: HTMLCanvasElement[]; marks: HTMLCanvasElement[]; riders: { saddle: HTMLCanvasElement; jockey: HTMLCanvasElement }[] };
const artCache = new Map<string, Promise<Art>>();
/**
 * Rasterize every gallop pose (and saddles and jockeys) once per page. Called while the teams pick
 * their horses, so the race scene is ready the moment the countdown starts.
 */
export function prepareRaceArt(horses: Horse[]): Promise<Art> {
  const scale = artScale();
  const key = `${scale.toFixed(3)}:${horses.map((h) => h.n).join(',')}`;
  let p = artCache.get(key);
  if (!p) {
    p = (async () => {
      const body: HTMLCanvasElement[] = [], marks: HTMLCanvasElement[] = [];
      for (let i = 0; i < POSES; i++) {
        body.push(await rasterize(horseBodySVG(poseFrame(i), BASE_COAT), scale));
        if (horses.some(hasMarkings)) marks.push(await rasterize(horseBodySVG(poseFrame(i), BASE_COAT, 'marks'), scale));
      }
      const riders = await Promise.all(horses.map(async (h) => ({ saddle: await rasterize(riderSVG(h, 'saddle', h.n + 1), scale), jockey: await rasterize(riderSVG(h, 'jockey'), scale) })));
      return { body, marks, riders };
    })();
    p.catch(() => artCache.delete(key));
    artCache.set(key, p);
  }
  return p;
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

/**
 * Quality levels, from the most to the least work for the GPU. Each computer remembers the level it
 * managed last time (localStorage), starts there and only steps down during a race, never up.
 * 0: blurs on, up to ~2.7 Mpx drawn. 1: no blurs, ~2.1 Mpx (1080p). 2: no blurs, ~1.3 Mpx, less dust.
 */
const QUALITY_KEY = 'carrera-calidad';
const PIXEL_BUDGET = [2_700_000, 2_075_000, 1_300_000];
const MAX_DUST_AT = [0, 1, 3]; // finest dust level allowed per quality
function startQuality(): number {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '').get('calidad');
  if (q !== null && /^[0-2]$/.test(q)) return Number(q);
  try { const v = Number(localStorage.getItem(QUALITY_KEY)); return v >= 0 && v <= 2 ? v : 0; } catch { return 0; }
}
/** Backbuffer scale: never above the screen's density (max 1.5), never above the level's pixel budget. */
const resFor = (q: number, w: number, h: number) =>
  Math.max(0.5, Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(PIXEL_BUDGET[q] / Math.max(1, w * h))));

export async function createRaceScene(host: HTMLElement, opts: { horses: Horse[]; badges: ({ emoji: string; name: string } | null)[]; reduceMotion: boolean; track: RaceTrack }): Promise<RaceScene> {
  const t0 = performance.now();
  const app = new Application();
  const fixedQuality = new URLSearchParams(location.hash.split('?')[1] ?? '').has('calidad');
  let quality = startQuality();
  let resolution = resFor(quality, host.clientWidth, host.clientHeight);
  // No MSAA (sprites carry their own soft edges), opaque canvas, and no texture garbage collection:
  // the replay poses sit unused for the whole race and must not be dropped and re-uploaded mid-replay.
  await app.init({ resizeTo: host, backgroundAlpha: 1, background: '#06202b', antialias: false, resolution, autoDensity: true, preference: 'webgl', powerPreference: 'high-performance', textureGCActive: false });
  host.appendChild(app.canvas);
  app.ticker.stop(); // we render from our own loop
  const W = host.clientWidth, H = host.clientHeight;
  const L = W * 2.6;
  const r = rand(7);

  // ---- textures, sized for how big the horses appear on screen ----
  // One shared set of gallop frames in a neutral coat (tinted per horse), one set of white markings,
  // and a saddle + jockey per horse that only move with the body.
  const horseH = H * 0.22;
  const texScale = artScale();
  const raster = async (svg: string, crop?: Crop) => Texture.from(await rasterize(svg, texScale, crop));
  const art = await prepareRaceArt(opts.horses);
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
  // Fresh textures per scene (the canvases are shared and cached across races).
  const fromCanvas = (c: HTMLCanvasElement) => new Texture({ source: new CanvasSource({ resource: c }) });
  const bodyFrames = art.body.map(fromCanvas);
  const markFrames = art.marks.map(fromCanvas);
  const riders = art.riders.map((r) => ({ saddle: fromCanvas(r.saddle), jockey: fromCanvas(r.jockey) }));
  const allTextures = [...bodyFrames, ...markFrames, ...(hairOwned ? [...tailFrames, ...maneFrames] : []), ...riders.flatMap((r) => [r.saddle, r.jockey])];

  // ---- layout (screen fractions) ----
  const TRACK_TOP = H * 0.43, TRACK_BOT = H * 0.86;
  const laneY = (i: number) => TRACK_TOP + H * 0.055 + i * ((TRACK_BOT - TRACK_TOP - H * 0.07) / 5);
  const laneScale = (i: number) => 0.8 + i * 0.04;

  // ---- speed ----
  // The track is SPEED× longer than the gaps between horses: the ground rushes past at a real gallop
  // (~700 px/s on a TV) while the horses stay close enough to share the screen. Every horse keeps
  // its gap to the winner, and the winner reaches the line exactly when the race says so.
  const SPEED = 8;
  const LB = L * SPEED;
  const winner = opts.track.standings(FINISH_TIMES[FINISH_TIMES.length - 1] + 1)[0];
  const worldX = (h: number, t: number) => {
    const pw = opts.track.progress(winner, t);
    return pw * LB + (opts.track.progress(h, t) - pw) * L;
  };

  // ---- background (screen space, parallax, motion-blurred) ----
  const tile = (draw: (g: Graphics) => void, w: number, h: number) => {
    const g = new Graphics();
    g.rect(0, 0, w, h).fill({ color: 0x000000, alpha: 0 });
    draw(g);
    const tex = app.renderer.generateTexture({ target: g, frame: new Rectangle(0, 0, w, h) });
    g.destroy();
    return tex;
  };
  const bgSky = new Container(), bgFar = new Container(), bgNear = new Container();
  app.stage.addChild(bgSky, bgFar, bgNear);
  const friends = isFriends(); // no snow and no candy canes
  const sky = new Graphics();
  const bands = ['#06202b', '#0a2f3a', '#0e3f47', '#155552', '#1f6b5c'];
  bands.forEach((c, i) => sky.rect(0, (i * H * 0.45) / bands.length, W, H * 0.45 / bands.length + 1).fill(c));
  sky.circle(W * 0.82, H * 0.1, H * 0.05).fill({ color: '#f2e6b8' });
  sky.circle(W * 0.82, H * 0.1, H * 0.075).fill({ color: '#f2e6b8', alpha: 0.12 });
  for (let i = 0; i < 70; i++) sky.circle(r() * W, r() * H * 0.3, 0.6 + r() * 1.4).fill({ color: '#fbf6ec', alpha: 0.4 + r() * 0.5 });
  bgSky.addChild(sky);

  // Parallax: how fast each layer moves compared with the ground.
  const FAR = { mountains: 0.012, pines: 0.06, stand: 0.3 };
  const scrollers: { s: TilingSprite; f: number }[] = [];
  const scroller = (parent: Container, tex: Texture, y: number, f: number) => {
    const s = new TilingSprite({ texture: tex, width: W, height: tex.height });
    s.y = y; parent.addChild(s); scrollers.push({ s, f });
    return s;
  };
  // Mountains with snow caps
  {
    const tw = Math.ceil(W * 1.6), th = Math.ceil(H * 0.36);
    scroller(bgSky, tile((g) => {
      for (let x = -W * 0.1; x < tw; x += W * (0.14 + r() * 0.1)) {
        const w = W * (0.18 + r() * 0.14), h = H * (0.12 + r() * 0.1), base = th;
        g.poly([x, base, x + w / 2, base - h, x + w, base]).fill('#24475a');
        g.poly([x + w / 2 - w * 0.12, base - h + h * 0.24, x + w / 2, base - h, x + w / 2 + w * 0.12, base - h + h * 0.24, x + w / 2 + w * 0.04, base - h + h * 0.18, x + w / 2 - w * 0.03, base - h + h * 0.26]).fill('#e8f0f2'); // high peaks keep their snow all year
      }
    }, tw, th), 0, FAR.mountains); // far away: barely moves, stays sharp
  }
  // Pine forest
  {
    const tw = Math.ceil(W * 1.2), th = Math.ceil(H * 0.17), y0 = H * 0.335 - th;
    scroller(bgFar, tile((g) => {
      for (let x = H * 0.03; x < tw - H * 0.05; x += H * (0.025 + r() * 0.03)) {
        const h = H * (0.08 + r() * 0.07), w = h * 0.55, base = th - r() * H * 0.01;
        g.rect(x - w * 0.06, base - h * 0.12, w * 0.12, h * 0.14).fill('#3b2a1e');
        for (let k = 0; k < 3; k++) {
          const y = base - h * 0.1 - k * h * 0.28, ww = w * (1 - k * 0.25);
          g.poly([x - ww / 2, y, x, y - h * 0.42, x + ww / 2, y]).fill(k % 2 ? '#0f3a2c' : '#134634');
          g.poly([x - ww * 0.18, y - h * 0.3, x, y - h * 0.42, x + ww * 0.18, y - h * 0.3]).fill(friends ? '#1d5a41' : '#e8f0f2');
        }
      }
    }, tw, th), y0 + H * 0.01, FAR.pines);
  }
  // Grandstand with crowd (the people wrap around so a few hundred fill the whole race)
  const crowd: { s: Sprite; x: number; y: number; p: number; f: number }[] = [];
  const standTop = H * 0.315, standBot = H * 0.43;
  {
    const bay = W * 0.1;
    scroller(bgNear, tile((g) => {
      g.rect(0, H * 0.065, bay * 4, standBot - standTop).fill('#4a1d24');
      for (let i = 0; i < 4; i++) {
        const x = i * bay;
        g.rect(x, H * 0.03, bay, H * 0.035).fill('#c8323b');
        g.poly([x, H * 0.065, x + bay / 2, H * 0.035, x + bay, H * 0.065]).fill('#a0242c');
        g.rect(x, H * 0.061, bay, H * 0.008).fill('#f2c14e');
      }
    }, Math.ceil(bay * 4), Math.ceil(H * 0.065 + standBot - standTop)), standTop - H * 0.065, FAR.stand);
    const person = new Graphics();
    person.roundRect(-6, 0, 12, 16, 5).fill('#ffffff');
    person.circle(0, -5, 5.5).fill('#ffffff');
    const tex = app.renderer.generateTexture(person);
    const shirts = [0xc8323b, 0xf2c14e, 0x30a46c, 0x3e8ef7, 0xfbf6ec, 0xa06cd5, 0xf76b15, 0xe5484d];
    for (let row = 0; row < 4; row++) {
      const y = standTop + H * 0.022 + row * H * 0.026;
      for (let x = r() * 10; x < W * 1.3; x += 13 + r() * 9) {
        const s = new Sprite(tex);
        s.anchor.set(0.5, 1);
        s.scale.set((H / 1080) * (0.9 + row * 0.1));
        s.tint = shirts[Math.floor(r() * shirts.length)];
        s.y = y + 16 * s.scale.y;
        bgNear.addChild(s);
        crowd.push({ s, x, y: s.y, p: r() * Math.PI * 2, f: 5 + r() * 5 });
      }
    }
  }

  // ---- world (track, horses), scaled by the camera ----
  const world = new Container();
  app.stage.addChild(world);
  const groundLayer = new Container();
  world.addChild(groundLayer);
  const X0 = -W * 2, XW = LB + W * 5;
  const ground = new Graphics();
  ground.rect(X0, TRACK_TOP - H * 0.02, XW, H).fill('#2c6b45');
  ground.rect(X0, TRACK_TOP, XW, TRACK_BOT - TRACK_TOP).fill('#b98a5c');
  for (let i = 0; i < 6; i++) ground.rect(X0, laneY(i) - 2, XW, 4).fill({ color: '#a57a4f', alpha: 0.6 });
  ground.rect(X0, TRACK_BOT, XW, H * 0.02).fill(friends ? '#3a8257' : '#e8f0f2');
  groundLayer.addChild(ground);
  // Hoof-marked dirt, repeated along the whole track
  {
    const tw = Math.ceil(W * 0.6), th = Math.ceil(TRACK_BOT - TRACK_TOP);
    const t = tile((g) => {
      for (let i = 0; i < 90; i++) g.circle(r() * tw, r() * th, 1 + r() * 2.5).fill({ color: r() > 0.5 ? '#9c714a' : '#cfa274', alpha: 0.7 });
      for (let i = 0; i < 26; i++) { const x = r() * tw, y = r() * th; g.ellipse(x, y, 5 + r() * 4, 2 + r()).fill({ color: '#8e6440', alpha: 0.45 }); }
    }, tw, th);
    const ts = new TilingSprite({ texture: t, width: XW, height: th });
    ts.position.set(X0, TRACK_TOP);
    groundLayer.addChild(ts);
  }
  // start and finish lines
  const lines = new Graphics();
  lines.rect(-4, TRACK_TOP, 8, TRACK_BOT - TRACK_TOP).fill('#fbf6ec');
  const sq = H * 0.018;
  for (let y = TRACK_TOP, k = 0; y < TRACK_BOT; y += sq, k++) {
    lines.rect(LB - sq, y, sq, sq).fill(k % 2 ? '#102a20' : '#fbf6ec');
    lines.rect(LB, y, sq, sq).fill(k % 2 ? '#fbf6ec' : '#102a20');
  }
  groundLayer.addChild(lines);

  // Rails: candy-cane posts, repeated along the track
  const railTex = tile((g) => {
    const step = H * 0.09;
    g.rect(0, 0, step * 8, H * 0.008).fill('#fbf6ec');
    for (let i = 0; i < 8; i++) {
      const x = i * step;
      g.rect(x, 0, H * 0.008, H * 0.04).fill('#fbf6ec');
      g.rect(x, H * 0.01, H * 0.008, H * 0.007).fill(friends ? '#3b8fd9' : '#c8323b');
      g.rect(x, H * 0.027, H * 0.008, H * 0.007).fill(friends ? '#3b8fd9' : '#c8323b');
    }
  }, Math.ceil(H * 0.09 * 8), Math.ceil(H * 0.04));
  const rail = (y: number) => { const t = new TilingSprite({ texture: railTex, width: XW, height: railTex.height }); t.position.set(X0, y - H * 0.035); return t; };
  groundLayer.addChild(rail(TRACK_TOP + H * 0.005));
  for (const m of [400, 200, 100]) {
    const x = LB * (1 - m / RACE_METRES);
    const post = new Graphics();
    post.rect(x - H * 0.004, TRACK_TOP - H * 0.08, H * 0.008, H * 0.08).fill('#fbf6ec');
    post.roundRect(x - H * 0.045, TRACK_TOP - H * 0.12, H * 0.09, H * 0.045, H * 0.01).fill('#c8323b');
    const tx = new Text({ text: `${m} m`, style: { fontFamily: FONT, fontWeight: '700', fontSize: H * 0.026, fill: '#fbf6ec' } });
    tx.anchor.set(0.5); tx.position.set(x, TRACK_TOP - H * 0.0975);
    groundLayer.addChild(post, tx);
  }
  // Finish arch
  {
    const g = new Graphics();
    const top = TRACK_TOP - H * 0.13;
    g.rect(LB - H * 0.008, top, H * 0.016, TRACK_TOP - top).fill('#fbf6ec');
    g.roundRect(LB - H * 0.13, top - H * 0.06, H * 0.26, H * 0.07, H * 0.015).fill('#f2c14e');
    groundLayer.addChild(g);
    const tx = new Text({ text: 'META', style: { fontFamily: DISPLAY, fontSize: H * 0.045, fill: '#102a20' } });
    tx.anchor.set(0.5); tx.position.set(LB, top - H * 0.025);
    groundLayer.addChild(tx);
  }

  // Panning blur: the scenery is smeared along the direction of travel (stronger the closer it is),
  // the horses stay sharp, like a camera tracking the pack. In the final stretch a slight zoom blur
  // pulls the background towards the leader.
  // Each blur reads the layer kernelSize times per pixel, so kernels are kept small; a blur whose
  // velocity is (nearly) zero is switched off rather than left running as a pass-through.
  const blurFar = new MotionBlurFilter({ velocity: { x: 0, y: 0 }, kernelSize: 5 });
  const blurNear = new MotionBlurFilter({ velocity: { x: 0, y: 0 }, kernelSize: 7 });
  const blurGround = new MotionBlurFilter({ velocity: { x: 0, y: 0 }, kernelSize: 7 });
  const zoomBlur = new ZoomBlurFilter({ strength: 0, center: { x: W * 0.5, y: H * 0.5 }, innerRadius: H * 0.3, maxKernelSize: 12 });
  for (const fl of [blurFar, blurNear, blurGround, zoomBlur]) { fl.resolution = 0.5; fl.enabled = false; }
  bgFar.filters = [blurFar];
  bgNear.filters = [blurNear, zoomBlur];
  groundLayer.filters = [blurGround];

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
    (h, f) => [worldX(h, f / 60), phaseTab[h][f], opts.track.speed(h, f / 60)],
    POSES, (p, k) => { const c = CONTACTS[p][k]; return [c.x, c.y, c.stance ? 1 : 0, c.u]; });
  // Quality: start with the most dust and step down while the frame rate cannot keep up.
  const dustUrl = Number(new URLSearchParams(location.hash.split('?')[1] ?? '').get('polvo'));
  const dustFixed = new URLSearchParams(location.hash.split('?')[1] ?? '').has('polvo') && Number.isInteger(dustUrl) && dustUrl >= 0 && dustUrl < DUST_LEVELS.length;
  // Start in the middle; during the countdown (no dust yet, but the GPU still does all the work)
  // climb towards the full 1000× while the computer keeps 60 fps, and drop whenever it cannot.
  let dustLevel = dustFixed ? dustUrl : Math.max(2, MAX_DUST_AT[quality]);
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
    // Two forms of the name tag: the full one, and the emoji alone for when this horse runs right
    // beside another and the full tag would sit on that horse's rider (see «Name tags» in update).
    // A third copy, `side`, is the line-up: during the countdown all horses stand on the same line,
    // so any tag above them covers a rider. There the name waits behind the tail and points at it.
    let badge: Container | null = null, full: Container | null = null, mini: Container | null = null, side: Container | null = null, bw = 0, bh = 0;
    if (b) {
      badge = new Container();
      const style = { fontFamily: FONT, fontWeight: '700' as const, fontSize: H * 0.024, fill: '#102a20' };
      const tx = new Text({ text: `${b.emoji} ${b.name}`, style });
      tx.anchor.set(0.5);
      const bgp = new Graphics();
      const pw = tx.width + H * 0.03, ph = tx.height + H * 0.01;
      const tip = [-H * 0.008, ph / 2 - 1, 0, ph / 2 + H * 0.01, H * 0.008, ph / 2 - 1];
      bgp.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2).fill('#fbf6ec').stroke({ color: h.silk, width: H * 0.005 });
      bgp.poly(tip).fill('#fbf6ec');
      full = new Container();
      full.addChild(bgp, tx);
      const em = new Text({ text: b.emoji, style });
      em.anchor.set(0.5);
      const mg = new Graphics();
      mg.circle(0, 0, ph / 2).fill('#fbf6ec').stroke({ color: h.silk, width: H * 0.005 });
      mg.poly(tip).fill('#fbf6ec');
      mini = new Container();
      mini.addChild(mg, em);
      mini.alpha = 0;
      badge.addChild(full, mini);
      badge.position.set(-ART_W * k * 0.42, -ART_H * k * 0.98);
      badge.alpha = 0;
      badge.visible = false;
      c.addChild(badge);
      const sg = new Graphics();
      sg.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2).fill('#fbf6ec').stroke({ color: h.silk, width: H * 0.005 });
      sg.poly([pw / 2 - 1, -H * 0.008, pw / 2 + H * 0.01, 0, pw / 2 - 1, H * 0.008]).fill('#fbf6ec');
      const st = new Text({ text: `${b.emoji} ${b.name}`, style });
      st.anchor.set(0.5);
      side = new Container();
      side.addChild(sg, st);
      side.position.set(-ART_W * k * 0.8 - H * 0.012 - pw / 2, -ART_H * k * 0.55);
      c.addChild(side);
      bw = pw; bh = ph;
    }
    c.y = laneY(i);
    world.addChild(c);
    return { c, body, marks, tail, mane, saddle, jockey, pivotX, pivotY, k, phase: i * 0.37, badge, full, mini, side, bw, bh, tag: 0, clear: 0, lastFrame: -1 };
  });

  // Near rail in front of the horses
  const nearRail = rail(TRACK_BOT + H * 0.06);
  // The near rail stays sharp: a second pass of the ground blur cost a full extra render per frame.
  world.addChild(nearRail);

  // Photo flash
  const flash = new Graphics(); flash.rect(0, 0, W, H).fill('#ffffff'); flash.alpha = 0;
  app.stage.addChild(flash);
  const cm = new ColorMatrixFilter();

  let camX = 0, camRel = W * 0.12, zoom = 1, lastStage: Stage | null = null, clock = 0, perfN = -20, perfT = 0, slowWindows = 0, vel = 0, lineup = 1;

  // Upload every texture to the GPU now (the replay poses would otherwise upload mid-replay).
  const gl = app.renderer as unknown as { texture?: { initSource?: (s: Texture['source']) => void } };
  for (const t of [...bodyFrames, ...markFrames, ...tailFrames, ...maneFrames]) { try { gl.texture?.initSource?.(t.source); } catch { /* uploads on first use */ } }

  // Compile every filter now (blurs and the replay's sepia), so the photo finish does not stall.
  try {
    for (const fl of [blurFar, blurNear, blurGround, zoomBlur]) fl.enabled = true;
    app.stage.filters = [cm]; app.render();
    app.stage.filters = [];
    for (const fl of [blurFar, blurNear, blurGround, zoomBlur]) fl.enabled = false;
  } catch { /* compiled on first use */ }

  const setQuality = (q: number) => {
    quality = q;
    resolution = resFor(q, W, H);
    app.renderer.resize(W, H, resolution);
    if (!dustFixed && dustLevel < MAX_DUST_AT[q]) { dustLevel = MAX_DUST_AT[q]; dustLayers.forEach((d) => d.setLevel(dustLevel)); }
    try { localStorage.setItem(QUALITY_KEY, String(q)); } catch { /* private mode */ }
    console.info(`[carrera] calidad ${q}: ${Math.round(W * resolution)}×${Math.round(H * resolution)}, desenfoques ${q === 0 ? 'sí' : 'no'}`);
  };
  const trackMid = (TRACK_TOP + TRACK_BOT) / 2;

  function update({ t, dt, stage, excite }: SceneFrame) {
    clock += dt;
    const xs = opts.horses.map((h) => worldX(h.n, t));
    const order = xs.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).map((p) => p[1]);
    const live = stage === 'live';

    // Camera: follow the front of the pack; lock on the line for the photo and the replay.
    let targetX: number, targetZoom = 1;
    const base = opts.track.progress(winner, t) * LB; // the fast-moving part of the camera
    if (stage === 'countdown') targetX = W * 0.12;
    else if (stage === 'live') {
      const lead = (xs[order[0]] * 0.5 + xs[order[1]] * 0.3 + xs[order[2]] * 0.2);
      targetX = lead + W * 0.08;
      const left = FINISH_TIMES[0] - t;
      if (!opts.reduceMotion && left < 10) targetZoom = 1 + Math.min(1, (10 - left) / 6) * 0.3;
    } else {
      // Photo: frozen on the line. Replay and result: follow the winner in slow motion over the line.
      targetX = stage === 'photo' ? LB - W * 0.04 : xs[winner] - W * 0.03;
      targetZoom = opts.reduceMotion ? 1 : 1.45;
    }
    const snap = stage !== lastStage && (stage === 'photo' || stage === 'replay');
    const ease = snap ? 1 : 1 - Math.exp(-dt * (stage === 'live' ? 3.5 : 2));
    // Ease only the offset from the pack, so the camera never lags behind at full speed.
    camRel += (targetX - base - camRel) * ease;
    const prevCam = camX;
    camX = base + camRel;
    const scroll = (camX - prevCam) * zoom; // screen px the ground moved this frame
    zoom += (targetZoom - zoom) * (snap ? 1 : 1 - Math.exp(-dt * 1.5));

    world.pivot.set(camX, trackMid);
    world.position.set(W * 0.55, trackMid + H * 0.02 * (zoom - 1));
    world.scale.set(zoom);
    for (const { s, f } of scrollers) s.tilePosition.x = -camX * f;
    const span = W * 1.3;
    for (const c of crowd) c.s.x = ((((c.x - camX * FAR.stand) % span) + span) % span) - W * 0.15;
    // Blur length follows the ground speed, measured per 1/60 s and smoothed, so a late frame does
    // not make the blur flicker; rounded so the filters' padding (and working texture) stays steady.
    const perFrame = stage === 'live' && dt > 0 && Math.abs(scroll) < W * 0.3 ? scroll / (dt * 60) : 0;
    vel += (perFrame - vel) * Math.min(1, dt * 8);
    const blurs = quality === 0 && !opts.reduceMotion;
    const mb = (f: MotionBlurFilter, k: number) => {
      const v = Math.round(Math.max(-60, Math.min(60, -vel * k)) * 2) / 2;
      f.enabled = blurs && Math.abs(v) >= 1;
      if (f.enabled && f.velocity.x !== v) f.velocity = { x: v, y: 0 };
    };
    mb(blurGround, 1.1); mb(blurNear, FAR.stand * 1.4); mb(blurFar, FAR.pines * 1.6);
    zoomBlur.strength = stage === 'live' && blurs ? 0.06 * excite : 0;
    zoomBlur.enabled = zoomBlur.strength > 0.004;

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

    // Name tags. Lanes are closer together than a horse is tall, so when horses run side by side a
    // full tag lands on the rider of the horse in the lane behind and the pack turns into a ladder
    // of tags. Such a tag shrinks to its emoji (same as in the standings below) and comes back
    // 0.4 s after the way is clear. The leader always keeps its name. During the countdown the names
    // wait in a column behind the tails (`side`) and cross-fade to the tags above at the start.
    const lineupWant = stage === 'countdown' ? 1 : 0;
    if (lastStage === null) lineup = lineupWant; // the scene came late, after the start
    lineup += (lineupWant - lineup) * Math.min(1, dt * 14);
    if (Math.abs(lineupWant - lineup) < 0.01) lineup = lineupWant;
    horses.forEach((hh, i) => {
      if (!hh.badge || !hh.full || !hh.mini || !hh.side) return;
      hh.side.alpha = lineup; hh.side.visible = lineup > 0;
      hh.badge.alpha = 1 - lineup; hh.badge.visible = lineup < 1;
      let cover = false;
      if (stage !== 'countdown' && order[0] !== i) {
        const s = hh.badge.scale.x, hw = (hh.bw * s) / 2, hv = (hh.bh * s) / 2;
        const lx = xs[i] + hh.badge.x, ly = laneY(i) + hh.badge.y;
        for (let j = 0; j < horses.length && !cover; j++) {
          if (j === i) continue;
          const kj = horses[j].k;
          // Horse j's rider, head and neck: the top half of its picture, ahead of the tail.
          const x1 = xs[j] - ART_W * kj * 0.8, x2 = xs[j], y1 = laneY(j) - ART_H * kj * 0.92, y2 = laneY(j) - ART_H * kj * 0.45;
          cover = lx + hw > x1 && lx - hw < x2 && ly + hv > y1 && ly - hv < y2;
        }
      }
      hh.clear = cover ? 0 : hh.clear + dt;
      const want = cover ? 1 : hh.clear > 0.4 ? 0 : hh.tag;
      // While the tag above is still (partly) hidden by the line-up, take the right form at once,
      // so at the start a tag in the pack appears as its emoji instead of flashing the full name.
      hh.tag = lineup > 0 ? want : hh.tag + (want - hh.tag) * Math.min(1, dt * 12);
      if (Math.abs(want - hh.tag) < 0.01) hh.tag = want;
      hh.full.alpha = 1 - hh.tag; hh.full.scale.set(1 - 0.3 * hh.tag);
      hh.mini.alpha = hh.tag; hh.mini.scale.set(0.7 + 0.3 * hh.tag);
      hh.full.visible = hh.tag < 1; hh.mini.visible = hh.tag > 0;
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

    // Adapt to this computer, checked every 20 frames. Too slow twice in a row: first less dust,
    // then the next quality level down (blurs off, fewer pixels). More dust is only tried in the
    // countdown, and quality never goes back up during a race. 45 fps is the line, so a TV that
    // runs at 50 Hz is not taken for a slow computer.
    perfN++; perfT += dt;
    if (perfN >= 20) {
      const avg = perfT / perfN;
      const slow = avg > 1 / 45;
      slowWindows = slow ? slowWindows + 1 : 0;
      if (slowWindows >= 2 || avg > 1 / 25) {
        slowWindows = 0;
        const canDust = !dustFixed && dustLevel < DUST_LEVELS.length - 1 && (dustLevel < 3 || quality === 2 || fixedQuality);
        if (canDust) { dustLevel++; dustLayers.forEach((d) => d.setLevel(dustLevel)); console.info(`[carrera] polvo: ${DUST_LEVELS[dustLevel] * 6} motas`); }
        else if (!fixedQuality && quality < 2) setQuality(quality + 1);
      } else if (!slow && stage === 'countdown' && avg < 1 / 57 && !dustFixed && dustLevel > MAX_DUST_AT[quality]) {
        dustLevel--; dustLayers.forEach((d) => d.setLevel(dustLevel));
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

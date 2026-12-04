import { BufferImageSource, Geometry, GlProgram, Mesh, Shader, Texture } from 'pixi.js';

/**
 * Dust computed entirely on the GPU, so it can run to millions of motes.
 *
 * Nothing is simulated frame by frame on the CPU. Every mote has a fixed index; from it the vertex
 * shader derives, for the current race time, when the mote was last kicked up, from which hoof, and
 * with what random velocity, size and colour. It looks up where the horse was and which hooves were
 * on the ground at that moment (two small data textures), and evaluates the motion in closed form:
 *  - grains: thrown back and up by the hoof, slowed by air drag, falling under gravity, coming to
 *    rest on the track;
 *  - fine dust: lifted gently, braked hard by the air, drifting slightly up and sideways in the
 *    turbulence of the wake, spreading out and fading over a couple of seconds.
 * Because it only depends on time, the slow-motion replay shows exactly the same dust.
 */

const VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
out vec4 vColor;
out float vRound;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

uniform sampler2D uTrack;   // per horse and 1/60 s: world x of the nose, stride phase, speed
uniform sampler2D uHooves;  // per pose and hoof: art x, art y, on the ground, stance progress
uniform float uTime;
uniform float uLane;
uniform float uLaneY;
uniform float uK;
uniform float uNose;
uniform float uGround;
uniform float uPx;
uniform float uFrames;
uniform float uRows;
uniform float uPoses;

float hash(float n, float m) { return fract(sin(n * 12.9898 + m * 78.233) * 43758.5453); }

vec4 track(float t) {
  int f = int(clamp(floor(t * 60.0 + 0.5), 0.0, uFrames - 1.0));
  return texelFetch(uTrack, ivec2(f - (f / 1024) * 1024, int(uLane) * int(uRows) + f / 1024), 0);
}

void main() {
  float id = float(gl_VertexID);
  float hoof = mod(id, 4.0);
  float slot = floor(id / 4.0);
  bool fine = hash(slot, 0.37) < 0.3;
  float life = fine ? 2.2 : 0.75;
  float offs = hash(slot, 1.91) * life;
  float cyc = floor((uTime - offs) / life);
  float te = cyc * life + offs;           // when this mote was kicked up
  float age = uTime - te;
  float seed = slot * 0.731 + cyc * 13.17;

  vec4 tr = track(te);
  vec4 hf = texelFetch(uHooves, ivec2(int(floor(fract(tr.y) * uPoses)), int(hoof)), 0);
  float pushOff = hf.w > 0.7 ? 1.0 : 0.0;
  bool alive = te > 0.25 && hf.z > 0.5 && tr.z > 0.2 && hash(seed, 3.0) < mix(0.45, 1.0, pushOff);
  if (!alive) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 0.0; vColor = vec4(0.0); vRound = 0.0; return; }

  float power = 0.6 + tr.z * 0.5 + 0.5 * pushOff;
  vec2 p0 = vec2(tr.x + (hf.x - uNose) * uK + (hash(seed, 4.0) - 0.5) * 7.0 * uK,
                 uLaneY + (hf.y - uGround) * uK - hash(seed, 5.0) * 3.0 * uK);
  vec2 v0; float c; float g; float r; float a0;
  if (fine) {
    v0 = vec2(-(40.0 + 120.0 * hash(seed, 6.0)), -(20.0 + 90.0 * hash(seed, 7.0))) * uK * power;
    c = 3.0 + 2.5 * hash(seed, 8.0);           // strong air drag
    g = -12.0 * uK;                            // light enough to drift up in the wake
    r = (0.7 + 0.6 * hash(seed, 9.0)) * uK * (1.0 + 1.6 * age);  // spreads as it diffuses
    a0 = 0.1;
  } else {
    v0 = vec2(-(120.0 + 300.0 * hash(seed, 6.0)), -(50.0 + 240.0 * hash(seed, 7.0))) * uK * power;
    c = 1.6 + 1.6 * hash(seed, 8.0);
    g = 1500.0 * uK;
    r = (0.24 + 0.48 * hash(seed, 9.0)) * uK;
    a0 = 0.95;
  }
  // Closed-form motion with linear drag: v' = g - c v
  float e = 1.0 - exp(-c * age);
  vec2 pos = p0 + vec2(v0.x / c * e, g / c * age + (v0.y - g / c) / c * e);
  if (fine) pos += vec2(sin(age * 2.3 + hash(seed, 10.0) * 6.283), sin(age * 1.7 + hash(seed, 11.0) * 6.283)) * 5.0 * uK * age;
  else pos.y = min(pos.y, p0.y + 2.0 * uK);    // grains come to rest on the track

  float fade = min(1.0, age * 12.0) * pow(max(0.0, 1.0 - age / life), 1.3);
  float px = 2.0 * r * uPx;
  float a = a0 * fade;
  if (px < 1.0) { a *= px * px; px = 1.0; }   // smaller than a pixel: same size, less coverage
  vec3 col = mix(vec3(0.612, 0.463, 0.314), vec3(0.965, 0.925, 0.859), hash(seed, 12.0));
  vColor = vec4(col * a, a);
  vRound = px > 2.5 ? 1.0 : 0.0;
  mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((m * vec3(pos, 1.0)).xy, 0.0, 1.0);
  gl_PointSize = px;
}
`;

const FRAG = /* glsl */ `#version 300 es
in vec4 vColor;
in float vRound;
out vec4 finalColor;
void main() {
  if (vRound > 0.5) { vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard; }
  finalColor = vColor;
}
`;

export interface DustTables { track: Texture; hooves: Texture; frames: number; rows: number; poses: number }

/** Data textures: horse track per 1/60 s and hoof contacts per pose. */
export function dustTables(horses: number, frames: number, at: (h: number, f: number) => [number, number, number], poses: number, hoof: (p: number, k: number) => [number, number, number, number]): DustTables {
  const rows = Math.ceil(frames / 1024);
  const tr = new Float32Array(1024 * rows * horses * 4);
  for (let h = 0; h < horses; h++) for (let f = 0; f < frames; f++) {
    const [x, ph, sp] = at(h, f);
    const i = ((h * rows + Math.floor(f / 1024)) * 1024 + (f % 1024)) * 4;
    tr[i] = x; tr[i + 1] = ph; tr[i + 2] = sp;
  }
  const hv = new Float32Array(poses * 4 * 4);
  for (let k = 0; k < 4; k++) for (let p = 0; p < poses; p++) hv.set(hoof(p, k), (k * poses + p) * 4);
  const tex = (data: Float32Array, width: number, height: number) => new Texture({
    source: new BufferImageSource({ resource: data, width, height, format: 'rgba32float', alphaMode: 'no-premultiply-alpha', scaleMode: 'nearest', autoGenerateMipmaps: false }),
  });
  return { track: tex(tr, 1024, rows * horses), hooves: tex(hv, poses, 4), frames, rows, poses };
}

/** One shared points geometry per mote count, owned by one race scene. */
export function dustGeometries() {
  const cache = new Map<number, Geometry>();
  return {
    get(count: number) {
      let g = cache.get(count);
      if (!g) {
        g = new Geometry({ attributes: { aPosition: { buffer: new Float32Array(count * 2), format: 'float32x2' } }, topology: 'point-list' });
        cache.set(count, g);
      }
      return g;
    },
    destroy() { for (const g of cache.values()) g.destroy(true); cache.clear(); },
  };
}
export type DustGeometries = ReturnType<typeof dustGeometries>;

/** Quality levels: motes per lane. The top level is ~1000× the first CPU version. */
export const DUST_LEVELS = [1_300_000, 650_000, 325_000, 160_000, 80_000, 40_000];

export interface DustLayer { mesh: Mesh<Geometry, Shader>; set(time: number, pxPerUnit: number): void; setLevel(level: number): void }

export function createDustLayer(geoms: DustGeometries, t: DustTables, lane: number, laneY: number, k: number, noseX: number, ground: number, level: number): DustLayer {
  const glProgram = GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'race-dust' });
  const shader = new Shader({
    glProgram,
    resources: {
      dust: {
        uTime: { value: 0, type: 'f32' }, uLane: { value: lane, type: 'f32' }, uLaneY: { value: laneY, type: 'f32' },
        uK: { value: k, type: 'f32' }, uNose: { value: noseX, type: 'f32' }, uGround: { value: ground, type: 'f32' },
        uPx: { value: 1, type: 'f32' }, uFrames: { value: t.frames, type: 'f32' }, uRows: { value: t.rows, type: 'f32' },
        uPoses: { value: t.poses, type: 'f32' },
      },
      uTrack: t.track.source,
      uHooves: t.hooves.source,
    },
  });
  const mesh = new Mesh({ geometry: geoms.get(DUST_LEVELS[level]), shader });
  const u = (shader.resources.dust as { uniforms: Record<string, number> }).uniforms;
  return {
    mesh,
    set(time, px) { u.uTime = time; u.uPx = px; },
    setLevel(l) { mesh.geometry = geoms.get(DUST_LEVELS[l]); },
  };
}


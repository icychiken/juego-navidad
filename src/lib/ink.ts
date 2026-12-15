import { getStroke } from 'perfect-freehand';

/** A stroke in normalized coordinates (0..1 on a 4:3 canvas). */
export interface Stroke { id: string; color: string; w: number; pts: [number, number][] }

// Strokes are shaped in one fixed virtual canvas, so the phone and the TV draw exactly the same
// outline whatever their size (perfect-freehand reads speed in pixels to fake pen pressure).
const VW = 1000, VH = 750;
// size × average pressure ≈ the old line width, so «Fino» and «Grueso» keep their weight.
const WEIGHT = 1.15;
const OPTIONS = { thinning: 0.25, smoothing: 0.5, streamline: 0.25, simulatePressure: true, last: true };

const cache = new Map<string, { n: number; w: number; path: Path2D }>();

/** Outline polygon → smooth closed path: a quadratic curve per vertex (control = vertex, end = the
 *  midpoint to the next one). The «T» shortcut reflects control points and wobbles on uneven spacing. */
function pathFrom(poly: number[][]): Path2D {
  const path = new Path2D(), n = poly.length;
  const last = poly[n - 1], first = poly[0];
  path.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  path.closePath();
  return path;
}

function outline(s: Stroke): Path2D {
  const hit = cache.get(s.id);
  if (hit && hit.n === s.pts.length && hit.w === s.w) return hit.path;
  const size = s.w * VW * WEIGHT;
  const raw: number[][] = [];
  for (const [x, y] of s.pts) {                            // repeated samples make blobs at the corners
    const p = [x * VW, y * VH], q = raw[raw.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) raw.push(p);
  }
  const poly = getStroke(raw, { ...OPTIONS, size });
  let path: Path2D;
  if (poly.length >= 4) path = pathFrom(poly);
  else {                                                   // a single tap: a round dot
    path = new Path2D();
    path.arc(s.pts[0][0] * VW, s.pts[0][1] * VH, (s.w * VW) / 2, 0, Math.PI * 2);
  }
  if (cache.size > 500) cache.clear();
  cache.set(s.id, { n: s.pts.length, w: s.w, path });
  return path;
}

/** Paints every stroke as a filled, pen-like outline (thinner where the finger moved fast). */
export function paint(cv: HTMLCanvasElement, strokes: Stroke[]) {
  const c = cv.getContext('2d');
  if (!c) return;
  const { width: W, height: H } = cv;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  c.setTransform(W / VW, 0, 0, H / VH, 0, 0);
  for (const s of strokes) {
    if (!s.pts.length) continue;
    c.fillStyle = s.color;
    c.fill(outline(s));
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
}

/** New points of one stroke, starting at index `at` (the first message of a stroke has at = 0). */
export interface PtsMsg { id: string; color: string; w: number; at: number; pts: [number, number][] }

/**
 * Appends the points of a delta message. `gap` means points were lost (a message went missing,
 * or we joined mid-stroke): the caller should ask the drawer for the full drawing.
 */
export function applyPts(strokes: Stroke[], m: PtsMsg): { strokes: Stroke[]; gap: boolean } {
  const i = strokes.findIndex((s) => s.id === m.id);
  if (i < 0) {
    if (m.at > 0) return { strokes, gap: true };
    return { strokes: [...strokes, { id: m.id, color: m.color, w: m.w, pts: m.pts.slice() }], gap: false };
  }
  const s = strokes[i];
  if (m.at > s.pts.length) return { strokes, gap: true };
  const next = strokes.slice();
  next[i] = { ...s, pts: [...s.pts.slice(0, m.at), ...m.pts] };
  return { strokes: next, gap: false };
}

/** Replaces (or adds) a whole stroke: the message the older drawers sent. */
export function upsert(strokes: Stroke[], s: Stroke): Stroke[] {
  const i = strokes.findIndex((x) => x.id === s.id);
  if (i < 0) return [...strokes, s];
  const next = strokes.slice(); next[i] = s; return next;
}


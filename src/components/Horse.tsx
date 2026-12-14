import { HEADS } from './heads';
import { GALLOP_FRAMES, horseSVG } from '../race2/horseArt';
import type { Horse } from '../config/horses';

/** The jockey's head: a drawn Christmas character. */
export function JockeyHead({ horse, size = 24 }: { horse: Horse; size?: number | string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden dangerouslySetInnerHTML={{ __html: HEADS[horse.head] }} />;
}

const cache = new Map<string, string>();
function frameUrl(horse: Horse, frame: number, number?: number) {
  const key = `${horse.n}:${frame}:${number ?? ''}`;
  let url = cache.get(key);
  if (!url) { url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(horseSVG(horse, frame, { number }))}`; cache.set(key, url); }
  return url;
}

/** Decode every pose of these horses ahead of time, so swapping poses never waits for a decode. */
export function preloadHorseFrames(horses: Horse[]) {
  for (const h of horses) for (let f = 0; f < GALLOP_FRAMES; f++) {
    const img = new Image(); img.src = frameUrl(h, f, h.n + 1); img.decode().catch(() => {});
  }
}

/**
 * A galloping horse seen from the side, facing right (the same drawing as the race).
 * `phase` is in radians of stride: the caller advances it faster when the horse runs faster.
 */
export function HorseFigure({ horse, phase = 0, width = 150, number }: { horse: Horse; phase?: number; width?: number; number?: number }) {
  const stride = (((phase / (2 * Math.PI)) % 1) + 1) % 1;
  const frame = Math.floor(stride * GALLOP_FRAMES) % GALLOP_FRAMES;
  return (
    <img src={frameUrl(horse, frame, number)} alt={`Caballo de ${horse.name}`} draggable={false}
      style={width ? { width, height: width * 0.75 } : { height: '100%', width: 'auto' }} />
  );
}

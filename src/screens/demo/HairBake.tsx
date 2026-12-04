import { useEffect, useState } from 'react';
import { GALLOP_FRAMES, HAIR_POSES as BAKE_POSES, HAIR_SCALE as BAKE_SCALE, MANE_CROP, TAIL_CROP, hairTransforms } from '../../race2/horseArt';
import { drawHairLayer } from '../../race2/hair';

/**
 * Development tool: bakes the dense tail and mane (100 000 hairs) for every race pose into images
 * (public/pelo/*.webp). The race loads those instead of drawing the hair at start-up.
 */

export default function HairBake() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const out: { name: string; url: string }[] = [];
    let p = 0;
    const step = () => {
      if (p >= BAKE_POSES) { (window as unknown as { __hair: typeof out }).__hair = out; return; }
      const frame = (p * GALLOP_FRAMES) / BAKE_POSES;
      const tf = hairTransforms(frame);
      for (const layer of ['tail', 'mane'] as const) {
        const crop = layer === 'tail' ? TAIL_CROP : MANE_CROP;
        const c = document.createElement('canvas');
        c.width = Math.ceil(crop.w * BAKE_SCALE); c.height = Math.ceil(crop.h * BAKE_SCALE);
        const ctx = c.getContext('2d')!;
        ctx.setTransform(BAKE_SCALE, 0, 0, BAKE_SCALE, -crop.x * BAKE_SCALE, -crop.y * BAKE_SCALE);
        const m = layer === 'tail' ? tf.tail : tf.neck;
        ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
        drawHairLayer(ctx, layer, frame / GALLOP_FRAMES, layer === 'mane' ? tf.headRel : undefined);
        out.push({ name: `${layer}-${String(p).padStart(2, '0')}`, url: c.toDataURL('image/webp', 0.85) });
      }
      p++; setDone(p);
      setTimeout(step, 0);
    };
    step();
  }, []);
  return <p style={{ padding: 20 }}>Horneando pelo: {done} / {BAKE_POSES}</p>;
}

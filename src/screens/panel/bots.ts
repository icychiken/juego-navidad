import { useEffect, useRef } from 'react';
import { phone } from '../../lib/api';
import { emojis, isFriends } from '../../lib/mode';
import { IS_FAMILION } from '../../config/edition';
import { RIDERS_PER_HORSE } from '../../config/horses';
import { freeHorses } from '../../logic/derive';
import type { RoundData } from '../../lib/hostData';
import type { Game, HostPair } from '../../logic/types';

const NAMES = ['Los Polvorones', 'Renos Locos', 'Turrón Duro', 'Las Zambombas', 'Cava y Peladillas', IS_FAMILION ? 'Los Mantecados' : 'Caganers Pro', 'Bolas de Nieve', 'Elfos Cansados'];
const FRIEND_NAMES = ['Los Trasnochadores', 'Resaca FC', 'Los Impuntuales', 'Sin Cobertura', 'Los del Fondo', 'Última Ronda', 'Modo Avión', 'Los Que Faltaban'];
const QUIPS = ['Un calcetín usado', 'Una suscripción al gimnasio', 'Un pijama de leopardo', 'Otro jersey feo', 'Un karaoke a las 3 am', 'Un libro de autoayuda'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Test pairs that play by themselves through the same RPCs a phone uses. */
export function useBots(enabled: boolean, g: Game | null, pairs: HostPair[], data: RoundData) {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const key = g ? `${g.round}|${g.phase}|${g.item}|${g.step}|${g.lobby_stage}|${data.loaded}` : '';

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (!enabled || !g) return;
    const bots = pairs.filter((p) => p.is_bot);
    const later = (ms: number, fn: () => unknown) => timers.current.push(setTimeout(() => { Promise.resolve(fn()).catch(() => {}); }, ms));
    const item = data.items.find((i) => i.idx === g.item);

    for (const b of bots) {
      const t = b.token;
      if (!b.joined || !b.team_name) {
        later(rnd(500, 4000), async () => { await phone.join(b.id, b.join_code); await phone.setTeam(t, pick(isFriends() ? FRIEND_NAMES : NAMES), emojis()[b.slot % emojis().length]); });
        continue;
      }
      if (g.phase === 'intro' && g.round >= 1 && g.round <= 6 && !b.turron_round && Math.random() < 0.25) later(rnd(1000, 5000), () => phone.turron(t));
      if (g.phase !== 'play') continue;
      switch (g.round) {
        case 1:
          if (g.step !== 0) break;
          later(rnd(1500, 16000), () => phone.submit(t, { choice: Math.random() < 0.6 ? item?.solution?.index ?? 0 : Math.floor(Math.random() * 4) }));
          break;
        case 2: {
          if (item?.kind !== 'hum' || g.drawer_pair === b.id) break;
          const song = item.solution?.song ?? {};
          later(rnd(5000, 40000), () => phone.submit(t, {
            title: Math.random() < 0.6 ? song.title : 'ni idea',
            artist: Math.random() < 0.5 ? song.artist : '',
            year: String((song.year ?? 2000) + Math.round(rnd(-8, 8))),
          }));
          break;
        }
        case 3: {
          if (item?.meta?.vote) {
            if (g.step === 1) later(rnd(2000, 15000), async () => {
              const opts = ((await phone.item())?.options ?? []) as { es: string }[];
              if (opts.length) await phone.submit(t, { answers: [pick(opts).es] });
            });
            break;
          }
          const board: { text: { es: string } }[] = item?.solution?.board ?? [];
          later(rnd(3000, 30000), () => phone.submit(t, { answers: [Math.random() < 0.7 ? pick(board)?.text.es ?? 'no sé' : 'turrón'] }));
          break;
        }
        case 4:
          if (g.drawer_pair === b.id) break;
          later(rnd(4000, 20000), () => phone.submit(t, { text: 'un dibujo raro' }));
          later(rnd(8000, 45000), () => phone.submit(t, { text: Math.random() < 0.6 ? (Math.random() < 0.4 ? item?.solution?.word?.ca : item?.solution?.accept?.[0]) ?? 'x' : 'ni idea' }));
          break;
        case 5:
          if (g.step === 0) later(rnd(3000, 30000), () => phone.submit(t, { text: pick(QUIPS) }));
          else later(rnd(2000, 15000), async () => { const o = await phone.voteOptions(t); if (o.length) await phone.vote(t, pick(o).id); });
          break;
        case 6:
          if (g.step === 0) later(rnd(1500, 25000), async () => {
            const taken = (await phone.racePicks()).map((x) => x.horse);
            const free = freeHorses(taken, [0, 1, 2, 3, 4, 5], RIDERS_PER_HORSE);
            if (free.length) await phone.submit(t, { horse: pick(free) });
          });
          if (g.step === 1) later(rnd(2000, 20000), () => phone.submit(t, { bet: Math.round(rnd(100, 900) / 10) * 10 }));
          break;
        case 7:
          if (g.step === 0) later(rnd(2000, 15000), () => phone.submit(t, { bet: Math.round(rnd(100, 1500) / 10) * 10 }));
          else later(rnd(3000, 25000), () => phone.submit(t, {
            text: item?.kind === 'final_year'
              ? String((item.solution?.year ?? 1900) + Math.round(rnd(-15, 15)))
              : Math.random() < 0.5 ? item?.solution?.accept?.[0] ?? '' : 'no lo sé',
          }));
          break;
      }
    }
    return () => { timers.current.forEach(clearTimeout); timers.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, pairs.length]);
}

export type Tri = { es: string; en?: string; ca?: string };

export type Phase = 'intro' | 'play' | 'reveal' | 'scores';

export interface Game {
  id: number;
  round: number; // 0 bienvenida, 1..7, 8 podio
  phase: Phase;
  item: number;
  step: number;
  item_started_at: string | null;
  timer_ends_at: string | null;
  scoreboard_hidden: boolean;
  drawer_pair: string | null;
  skipped: number[];
  lobby_stage: 'qr' | 'draw' | 'ready';
  survey_open: boolean;
  race: { order: number[]; seed: number; started_at: string } | null;
  updated_at: string;
  /** Familion: chosen when the room is created. */
  mode?: 'familia' | 'amigos';
  difficulty?: string;
}

export interface Pair {
  id: string;
  slot: number;
  members: string;
  team_name: string | null;
  emoji: string | null;
  joined: boolean;
  turron_round: number | null;
  is_bot: boolean;
}

export interface HostPair extends Pair {
  join_code: string;
  token: string;
}

export interface Item {
  round: number;
  idx: number;
  kind: string;
  prompt: { es?: string; en?: string; ca?: string; category?: Tri; question?: Tri };
  options: Tri[] | null;
  solution: any;
  meta: any;
}

export interface Answer {
  id: number;
  pair_id: string;
  round: number;
  idx: number;
  payload: any;
  created_at: string;
  updated_at: string;
}

export interface Vote {
  voter: string;
  round: number;
  idx: number;
  answer_id: number;
}

export interface ScoreEvent {
  id?: number;
  pair_id: string;
  round: number;
  points: number;
  tag?: string;
  reason: string;
}

export interface Patch {
  expect?: { round: number; phase: Phase; item: number; step: number };
  round?: number;
  phase?: Phase;
  item?: number;
  step?: number;
  timer_seconds?: number;
  timer_stop?: boolean;
  timer_add?: number;
  race_start?: boolean;
  race_clear?: boolean;
  scoreboard_hidden?: boolean;
  drawer_pair?: string;
  skipped?: number[];
  lobby_stage?: Game['lobby_stage'];
}

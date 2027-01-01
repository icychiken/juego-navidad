import { boost } from './mode';
import { rpc } from './supabase';
import { IS_FAMILION } from '../config/edition';
import { ping } from './live';

/** Runs an RPC, then tells every screen which table changed (see ping). */
const andPing = <T,>(t: Parameters<typeof ping>[0], p: Promise<T>): Promise<T> => p.then((r) => { ping(t); return r; });
import type { SurveyResp } from '../logic/survey';
import type { BoardSlot } from '../logic/scoring';
import type { Answer, Game, HostPair, Item, Patch, ScoreEvent, Vote } from '../logic/types';

export type RemoteAction = 'next' | 'skip' | 'pause' | 'resume' | 'more' | 'give' | 'again';
export type Result = { ok: boolean; reason?: string; [k: string]: any };

/** Phone side: every call carries the pair token. */
export const phone = {
  join: (pairId: string, code?: string) => andPing('pairs', rpc<string>('join_pair', { p_pair: pairId, p_code: code ?? null })),
  lobbyQuestions: () => rpc<{ idx: number; prompt: { es: string; en?: string }; options: { es: string }[] }[]>('lobby_questions'),
  lobbyVote: (respondent: string, idx: number, choice: number) => rpc<Result>('cast_lobby_vote', { p_respondent: respondent, p_idx: idx, p_choice: choice }),
  lobbyVoters: () => rpc<number>('lobby_voters'),
  tableVote: (respondent: string, choice: number) => andPing('counts', rpc<Result>('cast_table_vote', { p_respondent: respondent, p_choice: choice })),
  createPair: (members: string) => andPing('pairs', rpc<{ pair: string; token: string; code: string }>('create_pair', { p_members: members })),
  setTeam: (t: string, name: string, emoji: string) => andPing('pairs', rpc<void>('set_team', { p_token: t, p_name: name, p_emoji: emoji })),
  status: (t: string) => rpc<{ pair: any; score: number; answer: any; vote: number | null }>('my_status', { p_token: t }),
  turron: (t: string) => andPing('pairs', rpc<Result>('use_turron', { p_token: t })),
  item: () => rpc<Item | null>('current_item'),
  secretWord: (t: string) => rpc<{ ca?: string; es: string; en?: string } | null>('my_secret_word', { p_token: t }),
  submit: (t: string, payload: Record<string, unknown>) => andPing('counts', rpc<Result>('submit_answer', { p_token: t, p_payload: payload })),
  voteOptions: (t: string) => rpc<{ id: number; text: string }[]>('vote_options', { p_token: t }),
  vote: (t: string, answerId: number) => andPing('counts', rpc<Result>('cast_vote', { p_token: t, p_answer: answerId })),
  /** Familion without presenter. */
  beat: (t: string) => rpc<void>('player_beat', { p_token: t }),
  ready: (t: string) => andPing('pairs', rpc<Result>('set_ready', { p_token: t })),
  remote: (t: string, action: RemoteAction, expect: Patch['expect'], to?: string) =>
    rpc<Result & { game?: Game }>('remote_command', { p_token: t, p_action: action, p_expect: expect ?? null, p_to: to ?? null }),
  remoteCodes: (t: string) => rpc<{ id: string; code: string }[]>('remote_codes', { p_token: t }),
  /** Who this player is in the next room. Null if there is none; token null if they are not in it yet. */
  rematch: (t: string) => rpc<{ room: string; token: string | null } | null>('my_rematch', { p_token: t }),
  racePicks: () => rpc<{ pair_id: string; horse: number; bet: boolean }[]>('race_picks'),
  qrNext: (t: string) => rpc<{ solved: number; total: number; done: boolean; next_hint: any }>('my_qr_next', { p_token: t }),
  scan: (t: string, code: string) => rpc<Result>('scan_qr', { p_token: t, p_code: code }),
  answerQr: (t: string, code: string, answer: string) => rpc<Result>('answer_qr', { p_token: t, p_code: code, p_answer: answer }),
};

/** Family survey for round 3 (anyone with the link; each device keeps its own id). */
export const survey = {
  questions: () => rpc<{ open: boolean; questions: { idx: number; prompt: { es: string; en?: string; ca?: string } }[] }>('survey_questions'),
  mine: (id: string) => rpc<{ name: string | null; answers: { idx: number; answer: string }[] }>('my_survey', { p_respondent: id }),
  submit: (id: string, name: string, answers: { idx: number; answer: string }[]) =>
    rpc<Result>('submit_survey', { p_respondent: id, p_name: name, p_answers: answers }),
};

/** Host side: every call carries the presenter PIN. */
export const host = {
  check: (p: string) => rpc<boolean>('host_check', { p }),
  changePin: (p: string, next: string) => rpc<void>('host_change_pin', { p, p_new: next }),
  setGame: (p: string, patch: Patch) => rpc<Game & { stale?: boolean }>('host_set_game', { p, patch }),
  setPresenter: (p: string, on: boolean) => rpc<Game>('host_set_presenter', { p, p_on: on }),
  watchPlayers: (p: string) => rpc<{ away: string[]; game: Game }>('host_watch_players', { p }),
  /** Same players, mode and level in a new room. Asking twice gives the same room. */
  rematch: (p: string, seen: string[]) => rpc<Result & { game?: Game }>('host_rematch', { p, p_seen: seen }),
  pairs: (p: string) => rpc<HostPair[]>('host_pairs', { p }),
  savePairs: (p: string, list: { id?: string; members: string; slot: number; is_bot?: boolean }[]) =>
    andPing('pairs', rpc<HostPair[]>('host_save_pairs', { p, list })),
  items: (p: string, round: number) => rpc<Item[]>('host_items', { p, p_round: round }),
  answers: (p: string, round: number) => rpc<Answer[]>('host_answers', { p, p_round: round }),
  votes: (p: string, round: number) => rpc<Vote[]>('host_votes', { p, p_round: round }),
  setScores: (p: string, tag: string, events: ScoreEvent[]) => andPing('scores', rpc<void>('host_set_scores', { p, p_tag: tag, events })),
  patchAnswer: (p: string, id: number, patch: Record<string, unknown>) =>
    andPing('counts', rpc<void>('host_patch_answer', { p, p_id: id, p_patch: patch })),
  undo: (p: string) => andPing('scores', rpc<void>('host_undo_score', { p })),
  setAnswer: (p: string, pair: string, round: number, idx: number, payload: Record<string, unknown>) =>
    andPing('counts', rpc<void>('host_set_answer', { p, p_pair: pair, p_round: round, p_idx: idx, p_payload: payload })),
  reset: (p: string) => rpc<void>('host_reset', { p }),
  survey: (p: string) => rpc<SurveyResp[]>('host_survey', { p }),
  setBoard: (p: string, idx: number, board: BoardSlot[]) => rpc<void>('host_set_board', { p, p_idx: idx, p_board: board }),
  setSurveyOpen: (p: string, open: boolean) => rpc<void>('host_set_survey_open', { p, p_open: open }),
  clearSurvey: (p: string) => rpc<void>('host_clear_survey', { p }),
};

/** Friendly Spanish text for RPC refusals. */
export function reasonText(reason?: string): string {
  switch (reason) {
    case 'late': return 'Se acabó el tiempo';
    case 'closed': return 'Ahora no se puede responder';
    case 'already': return 'Ya habíais respondido';
    case 'drawer': return IS_FAMILION ? 'Ahora te toca a ti: no puedes contestar' : 'Vosotros estáis dibujando';
    case 'used': return IS_FAMILION ? `Ya usaste ${boost().el}` : 'Ya usasteis el turrón dorado';
    case 'invalid': return 'Esa opción no vale';
    case 'unknown': return 'Ese código no es de este juego';
    case 'taken': return IS_FAMILION ? 'Ese caballo ya lo ha cogido otro jugador' : 'Ese caballo ya lo ha cogido otro equipo';
    case 'stale': return 'La partida ya había avanzado';
    case 'notyours': return 'Ahora el mando lo lleva otro jugador';
    case 'noclock': return 'Ahora no hay reloj en marcha';
    case 'nohorse': return 'Primero elegid caballo';
    default: return 'Algo ha fallado, prueba otra vez';
  }
}

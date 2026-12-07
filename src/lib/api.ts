import { rpc } from './supabase';
import type { SurveyResp } from '../logic/survey';
import type { FeedbackForm, FeedbackRow } from '../logic/feedback';
import type { BoardSlot } from '../logic/scoring';
import type { Answer, Game, HostPair, Item, Patch, ScoreEvent, Vote } from '../logic/types';

export type Result = { ok: boolean; reason?: string; [k: string]: any };

/** Phone side: every call carries the pair token. */
export const phone = {
  join: (pairId: string, code?: string) => rpc<string>('join_pair', { p_pair: pairId, p_code: code ?? null }),
  setTeam: (t: string, name: string, emoji: string) => rpc<void>('set_team', { p_token: t, p_name: name, p_emoji: emoji }),
  status: (t: string) => rpc<{ pair: any; score: number; answer: any; vote: number | null }>('my_status', { p_token: t }),
  turron: (t: string) => rpc<Result>('use_turron', { p_token: t }),
  item: () => rpc<Item | null>('current_item'),
  secretWord: (t: string) => rpc<{ ca?: string; es: string; en?: string } | null>('my_secret_word', { p_token: t }),
  submit: (t: string, payload: Record<string, unknown>) => rpc<Result>('submit_answer', { p_token: t, p_payload: payload }),
  voteOptions: (t: string) => rpc<{ id: number; text: string }[]>('vote_options', { p_token: t }),
  vote: (t: string, answerId: number) => rpc<Result>('cast_vote', { p_token: t, p_answer: answerId }),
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

/** Opinion form + app waitlist (anyone with the link; each device keeps its own id and can edit). */
export const feedback = {
  mine: (id: string) => rpc<FeedbackForm | null>('my_feedback', { p_respondent: id }),
  submit: (id: string, f: FeedbackForm, source: string) =>
    rpc<Result>('submit_feedback', {
      p_respondent: id, p_liked: f.liked, p_change: f.change, p_would_pay: f.would_pay, p_price: f.price,
      p_email: f.email, p_notify: f.notify, p_source: source,
    }),
};

/** Host side: every call carries the presenter PIN. */
export const host = {
  check: (p: string) => rpc<boolean>('host_check', { p }),
  changePin: (p: string, next: string) => rpc<void>('host_change_pin', { p, p_new: next }),
  setGame: (p: string, patch: Patch) => rpc<Game & { stale?: boolean }>('host_set_game', { p, patch }),
  pairs: (p: string) => rpc<HostPair[]>('host_pairs', { p }),
  savePairs: (p: string, list: { id?: string; members: string; slot: number; is_bot?: boolean }[]) =>
    rpc<HostPair[]>('host_save_pairs', { p, list }),
  items: (p: string, round: number) => rpc<Item[]>('host_items', { p, p_round: round }),
  answers: (p: string, round: number) => rpc<Answer[]>('host_answers', { p, p_round: round }),
  votes: (p: string, round: number) => rpc<Vote[]>('host_votes', { p, p_round: round }),
  setScores: (p: string, tag: string, events: ScoreEvent[]) => rpc<void>('host_set_scores', { p, p_tag: tag, events }),
  patchAnswer: (p: string, id: number, patch: Record<string, unknown>) =>
    rpc<void>('host_patch_answer', { p, p_id: id, p_patch: patch }),
  undo: (p: string) => rpc<void>('host_undo_score', { p }),
  setAnswer: (p: string, pair: string, round: number, idx: number, payload: Record<string, unknown>) =>
    rpc<void>('host_set_answer', { p, p_pair: pair, p_round: round, p_idx: idx, p_payload: payload }),
  reset: (p: string) => rpc<void>('host_reset', { p }),
  survey: (p: string) => rpc<SurveyResp[]>('host_survey', { p }),
  setBoard: (p: string, idx: number, board: BoardSlot[]) => rpc<void>('host_set_board', { p, p_idx: idx, p_board: board }),
  setSurveyOpen: (p: string, open: boolean) => rpc<void>('host_set_survey_open', { p, p_open: open }),
  clearSurvey: (p: string) => rpc<void>('host_clear_survey', { p }),
  feedback: (p: string) => rpc<FeedbackRow[]>('host_feedback', { p }),
};

/** Friendly Spanish text for RPC refusals. */
export function reasonText(reason?: string): string {
  switch (reason) {
    case 'late': return 'Se acabó el tiempo';
    case 'closed': return 'Ahora no se puede responder';
    case 'already': return 'Ya habíais respondido';
    case 'drawer': return 'Vosotros estáis dibujando';
    case 'used': return 'Ya usasteis el turrón dorado';
    case 'invalid': return 'Esa opción no vale';
    case 'unknown': return 'Ese código no es de este juego';
    case 'taken': return 'Ese caballo ya lo ha cogido otro equipo';
    case 'nohorse': return 'Primero elegid caballo';
    default: return 'Algo ha fallado, prueba otra vez';
  }
}

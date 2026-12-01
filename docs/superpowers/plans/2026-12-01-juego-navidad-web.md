# Juego de Navidad — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web app with three live-synced screens (TV `/tv`, pair phone `/jugar`, host panel `/panel`) that runs the 7 rounds of the family Christmas game.

**Architecture:** Static React SPA (hash routes) on GitHub Pages. Supabase Postgres holds all state; phones and host talk to it only through `security definer` RPCs (token per pair, host PIN). Public tables (`game`, `pairs`, `score_events`, `answer_counts`) stream over Realtime; the R4 drawing travels over a Realtime broadcast channel. Scoring is pure TypeScript run in the host client, written as `score_events`.

**Tech Stack:** React 19, Vite, TypeScript, motion, @supabase/supabase-js, qrcode, jsqr, vitest.

**Spec:** https://claude.ai/artifact/8RQPUY87GD6dmBeGPbjEMT (design) and https://claude.ai/artifact/5A6H794bscNtHWXcpkybrU (game plan)

## Global Constraints

- 2–8 pairs (a pair may have 3 members); one phone per pair.
- Points: R1 100 + up to 50 speed, 20 s/question, 8 questions · R2 300/200/150/100 per reto, 3 retos, 60 s · R3 20 × family count, up to 3 answers, 6 questions · R4 guess 150 first / 75 rest, +25 Catalan, drawer 25 per correct pair, 60 s · R5 30 per vote + 100 top, 4 prompts · R6 50 per QR + 400/300/200/100/50 finish order, 5 QRs · R7 bet up to half own score, ± bet.
- Turrón dorado: once per pair, rounds 1–6, activated during that round's intro, doubles that round's points.
- Texts trilingual `{es, en, ca?}`; English subtitle under Spanish everywhere.
- No family names or questions in the repo (they live in Supabase).
- Solutions never reach a phone before reveal; R4 word only reaches the drawer.
- TV text ≥ 32 px; `prefers-reduced-motion` → fades only; sounds synthesized (Web Audio), mutable.

## Review Focus

- Phone locks / tab closes mid-round → reopening `/jugar` restores the pair from localStorage token.
- Answer sent after the timer → rejected server-side (1 s grace), UI says "tiempo agotado".
- Odd players (trio) and 2–8 pairs → layouts and R4 rotation work for any count.
- TV reload mid-round → resumes the exact phase from `game`.
- Host double-clicks "siguiente" → flow advances once (patch keyed on current state).

## Tasks

### Task 1: Database schema + RPCs (migration `001_core`)
Tables `game`, `pairs`, `pair_secrets`, `items`, `answers`, `votes`, `score_events`, `answer_counts`, `host_secret`; RLS; Realtime publication; phone RPCs (`join_pair`, `set_team`, `my_status`, `use_turron`, `submit_answer`, `current_item`, `my_secret_word`, `vote_options`, `cast_vote`, `scan_qr`, `answer_qr`, `my_qr_next`, `server_now`) and host RPCs (`host_check`, `host_set_game`, `host_pairs`, `host_save_pairs`, `host_items`, `host_answers`, `host_votes`, `host_add_scores`, `host_undo_score`, `host_reset`, `host_change_pin`). Verify with SQL scenario through `execute_sql`.

### Task 2: Pure logic (`src/logic/*.ts`, vitest)
`scoring.ts` (`scoreR1..scoreR7`, `applyTurron`, `totals`, `ranking`), `flow.ts` (`nextPatch(game, ctx)`), `text.ts` (`normalize`, `matches`). Tests pin every number above.

### Task 3: Client plumbing
`lib/supabase.ts`, `lib/api.ts` (typed RPC wrappers), `lib/useLive.ts` (game/pairs/scores/counts with Realtime + refetch on reconnect), `lib/clock.ts` (server offset), `lib/sound.ts`, `config/rounds.ts`, hash router in `App.tsx`.

### Task 4: Visual system + shared components
`styles.css` tokens, `Snow`, `TimerRing`, `RoundCard`, `Scoreboard` (motion layout reorder + count-up), `Confetti`, `Tri` (trilingual text), `PairChip`.

### Task 5: TV screens (lobby/sorteo, per-round play/reveal, scores, podium)
### Task 6: Phone screens (join, team, per-round inputs, QR scanner, waiting)
### Task 7: Host panel (PIN, pairs editor, run-of-show, scoring inputs per round, undo, jury, hide scoreboard, skip, test bots, reset)
### Task 8: Seed sample content, deploy workflow (GitHub Pages), end-to-end run with bots in the browser, screenshots.

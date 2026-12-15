import type { ScoreEvent } from './types';

/**
 * Automatic points waiting to be saved, by tag. They are kept until saved even if the host has
 * already moved on (the old debounce was cancelled by «Siguiente» and those points were lost),
 * and a failed save is retried.
 */
export class ScoreQueue {
  private pending = new Map<string, ScoreEvent[]>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  private send: (tag: string, events: ScoreEvent[]) => Promise<unknown>;
  private debounceMs: number;
  private retryMs: number;

  constructor(send: (tag: string, events: ScoreEvent[]) => Promise<unknown>, debounceMs = 400, retryMs = 3000) {
    this.send = send; this.debounceMs = debounceMs; this.retryMs = retryMs;
  }

  get size() { return this.pending.size; }

  /** The points `tag` should have now; null when this moment has nothing to score (nothing is dropped). */
  offer(tag: string, events: ScoreEvent[] | null) {
    if (!events) return;
    this.pending.set(tag, events);
    this.schedule(this.debounceMs);
  }

  /** The database already has these points for `tag`. */
  done(tag: string) { this.pending.delete(tag); }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, ms);
  }

  async flush() {
    if (this.running) return;
    this.running = true;
    let failed = false;
    try {
      for (const [tag, events] of [...this.pending]) {
        try {
          await this.send(tag, events);
          if (this.pending.get(tag) === events) this.pending.delete(tag);
        } catch { failed = true; }
      }
    } finally { this.running = false; }
    if (failed) this.schedule(this.retryMs);
    else if (this.pending.size) this.schedule(this.debounceMs); // offered while sending
  }

  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; }
}

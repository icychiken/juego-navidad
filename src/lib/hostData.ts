import { useEffect, useState } from 'react';
import { IS_FAMILION } from '../config/edition';
import { ROOM } from './room';
import { host } from './api';
import type { Answer, HostPair, Item, Vote } from '../logic/types';

export const hostKey = (room: string) => (IS_FAMILION ? `familion-key-${room}` : 'jn-host-pin');
const PIN_KEY = hostKey(ROOM);
export const getPin = () => localStorage.getItem(PIN_KEY) ?? '';
export const setPin = (p: string) => (p ? localStorage.setItem(PIN_KEY, p) : localStorage.removeItem(PIN_KEY));

export interface RoundData {
  items: Item[];
  answers: Answer[];
  votes: Vote[];
  loaded: boolean;
  /** Fetch the round's content again (e.g. after the boards were built). */
  reload?: () => void;
}

/** Host-only data for one round (content with solutions, answers, votes). Refetches when `version` changes. */
export function useRoundData(pin: string, round: number, version: number): RoundData {
  const [items, setItems] = useState<Item[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [k, setK] = useState(0);

  useEffect(() => {
    let on = true;
    setLoaded(false);
    if (!pin || round < 1 || round > 7) { setItems([]); return; }
    host.items(pin, round).then((x) => { if (on) { setItems(x ?? []); setLoaded(true); } }).catch(() => {});
    return () => { on = false; };
  }, [pin, round, k]);

  useEffect(() => {
    let on = true;
    if (!pin || round < 1 || round > 7) { setAnswers([]); setVotes([]); return; }
    const t = setTimeout(() => {
      host.answers(pin, round).then((x) => on && setAnswers(x ?? [])).catch(() => {});
      if (round === 5) host.votes(pin, round).then((x) => on && setVotes(x ?? [])).catch(() => {});
    }, 120);
    return () => { on = false; clearTimeout(t); };
  }, [pin, round, version]);

  return { items, answers, votes, loaded, reload: () => setK((x) => x + 1) };
}

export function useHostPairs(pin: string, version: unknown): [HostPair[], () => void] {
  const [pairs, setPairs] = useState<HostPair[]>([]);
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!pin) return;
    host.pairs(pin).then((x) => setPairs(x ?? [])).catch(() => {});
  }, [pin, version, k]);
  return [pairs, () => setK((x) => x + 1)];
}

import { useEffect, useState } from 'react';
import { host } from './api';
import type { Answer, HostPair, Item, Vote } from '../logic/types';

const PIN_KEY = 'jn-host-pin';
export const getPin = () => localStorage.getItem(PIN_KEY) ?? '';
export const setPin = (p: string) => (p ? localStorage.setItem(PIN_KEY, p) : localStorage.removeItem(PIN_KEY));

export interface RoundData {
  items: Item[];
  answers: Answer[];
  votes: Vote[];
  loaded: boolean;
}

/** Host-only data for one round (content with solutions, answers, votes). Refetches when `version` changes. */
export function useRoundData(pin: string, round: number, version: number): RoundData {
  const [items, setItems] = useState<Item[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let on = true;
    setLoaded(false);
    if (!pin || round < 1 || round > 7) { setItems([]); return; }
    host.items(pin, round).then((x) => { if (on) { setItems(x ?? []); setLoaded(true); } }).catch(() => {});
    return () => { on = false; };
  }, [pin, round]);

  useEffect(() => {
    let on = true;
    if (!pin || round < 1 || round > 7) { setAnswers([]); setVotes([]); return; }
    const t = setTimeout(() => {
      host.answers(pin, round).then((x) => on && setAnswers(x ?? [])).catch(() => {});
      if (round === 5) host.votes(pin, round).then((x) => on && setVotes(x ?? [])).catch(() => {});
    }, 120);
    return () => { on = false; clearTimeout(t); };
  }, [pin, round, version]);

  return { items, answers, votes, loaded };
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

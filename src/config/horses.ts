import { IS_FAMILION } from './edition';
import type { HeadKind } from '../components/heads';

/** The six horses of round 6. Jockeys are original Christmas characters with pun names. */
export interface Horse { n: number; name: string; jockey: string; silk: string; coat: string; mane: string; head: HeadKind; emoji: string }

export const HORSES: Horse[] = [
  { n: 0, name: 'Rudi Mentario', jockey: 'Reno', silk: '#e5484d', coat: '#7a4a2a', mane: '#1f1915', head: 'reindeer', emoji: '🦌' },
  { n: 1, name: 'Elsa Capuntas', jockey: 'Elfa', silk: '#30a46c', coat: '#a0643a', mane: '#d4b783', head: 'elf', emoji: '🧝‍♀️' },
  { n: 2, name: 'Susana Oria', jockey: 'Muñeco de nieve', silk: '#3e8ef7', coat: '#5b3a22', mane: '#17110d', head: 'snowman', emoji: '⛄' },
  { n: 3, name: IS_FAMILION ? 'Polvorón Express' : 'Ben Dover', jockey: IS_FAMILION ? 'Pastorcillo' : 'Caganer', silk: '#f5b83d', coat: '#2f2a26', mane: '#141110', head: 'caganer', emoji: IS_FAMILION ? '🐑' : '💩' },
  { n: 4, name: 'Justin Time', jockey: 'Pingüino', silk: '#a06cd5', coat: '#c8a27a', mane: '#f0e6cf', head: 'penguin', emoji: '🐧' },
  { n: 5, name: 'Holly Days', jockey: 'Galleta de jengibre', silk: '#f76b15', coat: '#8c5a3c', mane: '#5a3420', head: 'ginger', emoji: '🍪' },
];

/** Familion with friends: same horses, riders that have nothing to do with Christmas. */
export const FRIEND_HORSES: Pick<Horse, 'name' | 'jockey' | 'head' | 'emoji'>[] = [
  { name: 'Rudi Mentario', jockey: 'Robot', head: 'robot', emoji: '🤖' },
  { name: 'Elsa Capuntas', jockey: 'Gata', head: 'cat', emoji: '🐱' },
  { name: 'Susana Oria', jockey: 'Rana', head: 'frog', emoji: '🐸' },
  { name: 'Aitor Menta', jockey: 'Extraterrestre', head: 'alien', emoji: '👽' },
  { name: 'Justin Time', jockey: 'Pingüino', head: 'penguin', emoji: '🐧' },
  { name: 'Armando Bronca', jockey: 'Panda', head: 'panda', emoji: '🐼' },
];

/** Payout multiplier of the bet by finishing place (index 0 = winner). */
export const RACE_PAYOUT = [3, 1, 0, -1, -1, -1];
export const RACE_SECONDS = 60;

/** Familion has up to 12 players and 6 horses: two players may ride the same horse. */
export const RIDERS_PER_HORSE = IS_FAMILION ? 2 : 1;

/** Minimum race bet (or everything a player has, if less). */
export const RACE_MIN_BET = IS_FAMILION ? 100 : 200;

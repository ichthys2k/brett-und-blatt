import bruecheText from '../../../../content/paare/brueche.txt';
import einmaleinsText from '../../../../content/paare/einmaleins.txt';
import englischText from '../../../../content/paare/englisch.txt';
import ganzeZahlenText from '../../../../content/paare/ganze-zahlen.txt';
import groessenText from '../../../../content/paare/groessen.txt';
import grossesEinmaleinsText from '../../../../content/paare/grosses-einmaleins.txt';
import kopfrechnenText from '../../../../content/paare/kopfrechnen.txt';
import teilbarkeitText from '../../../../content/paare/teilbarkeit.txt';
import tiereText from '../../../../content/paare/tiere.txt';
import { pairsPackFromText } from '@brett-und-blatt/engine';

const brueche = pairsPackFromText(bruecheText, 'paare/brueche');
const einmaleins = pairsPackFromText(einmaleinsText, 'paare/einmaleins');
const englisch = pairsPackFromText(englischText, 'paare/englisch');
const ganzeZahlen = pairsPackFromText(ganzeZahlenText, 'paare/ganze-zahlen');
const groessen = pairsPackFromText(groessenText, 'paare/groessen');
const grossesEinmaleins = pairsPackFromText(grossesEinmaleinsText, 'paare/grosses-einmaleins');
const kopfrechnen = pairsPackFromText(kopfrechnenText, 'paare/kopfrechnen');
const teilbarkeit = pairsPackFromText(teilbarkeitText, 'paare/teilbarkeit');
const tiere = pairsPackFromText(tiereText, 'paare/tiere');

/**
 * Lern-Bingo nutzt die Paare-Pakete (CC BY-SA 4.0): `a` wird angesagt, `b` steht auf der Karte.
 * Die `b`-Seiten eines Pakets müssen eindeutig sein.
 */
export interface BingoPack {
  id: string;
  name: string;
  pairs: { a: string; b: string }[];
}

export const PACKS: Record<string, BingoPack> = {
  einmaleins,
  'grosses-einmaleins': grossesEinmaleins,
  kopfrechnen,
  groessen,
  teilbarkeit,
  brueche,
  'ganze-zahlen': ganzeZahlen,
  englisch,
  tiere,
};

/** Zahlen-Bingo: 75 Zahlen in fünf Spalten B, I, N, G, O zu je 15. */
export const NUMBERS = 'zahlen';
export const NUMBER_COUNT = 75;
export const LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;

/** Spalte einer Bingo-Zahl (0 = B … 4 = O). */
export function columnOf(n: number): number {
  return Math.min(4, Math.floor((n - 1) / 15));
}

/** Alle Kennungen eines Inhalts: bei Zahlen 1–75, sonst die Nummern der Paare. */
export function entryIds(content: string, custom?: { a: string; b: string }[]): number[] {
  if (custom) return custom.map((_, i) => i);
  const pack = PACKS[content];
  if (!pack) return Array.from({ length: NUMBER_COUNT }, (_, i) => i + 1);
  return pack.pairs.map((_, i) => i);
}

/** Was auf der Karte steht. */
export function faceOf(content: string, id: number, custom?: { a: string; b: string }[]): string {
  if (custom) return custom[id]?.b ?? '?';
  const pack = PACKS[content];
  return pack ? (pack.pairs[id]?.b ?? '?') : String(id);
}

/** Was angesagt wird: bei Zahlen mit Spaltenbuchstabe („B 7“), im Lern-Bingo die Aufgabe. */
export function callOf(content: string, id: number, custom?: { a: string; b: string }[]): string {
  if (custom) return custom[id]?.a ?? '?';
  const pack = PACKS[content];
  return pack ? (pack.pairs[id]?.a ?? '?') : `${LETTERS[columnOf(id)]} ${id}`;
}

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

export interface PairSet {
  id: string;
  name: string;
  pairs: { a: string; b: string }[];
}

export const PAIR_SETS: Record<string, PairSet> = {
  tiere,
  einmaleins,
  'grosses-einmaleins': grossesEinmaleins,
  kopfrechnen,
  groessen,
  teilbarkeit,
  brueche,
  'ganze-zahlen': ganzeZahlen,
  englisch,
};

/** Die Paar-Nummer des Schwarzen Peters. */
export const PETER = -1;

export function pairSet(id: string): PairSet {
  return PAIR_SETS[id] ?? tiere;
}

export function faceOf(setId: string, pair: number, side: 'a' | 'b', custom?: { a: string; b: string }[]): string {
  if (pair === PETER) return '🐈‍⬛';
  const entry = (custom ?? pairSet(setId).pairs)[pair];
  return entry ? entry[side] : '?';
}

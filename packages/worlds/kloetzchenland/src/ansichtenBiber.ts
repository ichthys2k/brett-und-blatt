/*
 * Baumeister Biber führt durch „Drei Ansichten“: was er sagt und welche Tipps er gibt. Alle Sätze stehen fest (keine Namen,
 * keine Zahlen zum Einsetzen), damit man sie einsprechen kann (`BIBER_SAETZE`).
 */
import type { Ansichten } from './ansichten';

export const BIBER = 'Baumeister Biber';

export const BAUTEN = [
  'Hallo, ich bin Baumeister Biber, und ich brauche dich auf meiner Baustelle! Bau im Feld nach meinen drei Plänen. Fang am besten mit „Von oben“ an.',
  'Stark, dein erster Bau steht! Beim zweiten werden die Türme höher. Bau um oder räum erst ab.',
  'Du denkst ja schon wie ein Bauleiter! Jetzt kommt mein kniffligster Plan.',
] as const;
export const NOCH_EINER = 'Wieder geschafft! Magst du noch einen? Ich habe genug Pläne.';

export const GESCHAFFT = 'Geschafft! Alle drei Ansichten stimmen. Das hast du richtig gut gemacht.';
export const ZU_HOCH = 'Halt, so hoch baue ich nicht. Höchstens drei Blöcke übereinander.';
export const LOB = {
  vorne: 'Sehr gut, „Von vorne“ stimmt schon!',
  rechts: 'Prima, „Von rechts“ passt!',
  oben: 'Super, „Von oben“ stimmt! Jetzt fehlen nur noch die Höhen.',
} as const;

const ALLGEMEIN = {
  oben: 'Schau auf „Von oben“: Der Plan zeigt, wo überhaupt Blöcke stehen. Leg zuerst genau diese Plätze auf den Boden.',
  vorne: 'Von vorne zählt in jeder Spalte nur der höchste Turm. Vergleich die Spalten von links nach rechts.',
  rechts: 'Geh in Gedanken an die orange Kante. Von dort ist die vordere Reihe links und die hintere rechts.',
} as const;

const REIHE = ['hinteren', 'mittleren', 'vorderen'] as const;
const SPALTE = ['links', 'in der Mitte', 'rechts'] as const;
const VORNE_SPALTE = ['linke', 'mittlere', 'rechte'] as const;
const RECHTS_SPALTE = ['vordere', 'mittlere', 'hintere'] as const;

const obenSatz = (r: number, c: number, fehlt: boolean) => `In der ${REIHE[r]} Reihe ${SPALTE[c]} ${fehlt ? 'fehlt noch ein Block' : 'steht ein Block zu viel'}.`;
const vorneSatz = (c: number, niedrig: boolean) => `Von vorne ist die ${VORNE_SPALTE[c]} Spalte noch zu ${niedrig ? 'niedrig' : 'hoch'}.`;
const rechtsSatz = (c: number, niedrig: boolean) => `Von rechts ist die ${RECHTS_SPALTE[c]} Reihe noch zu ${niedrig ? 'niedrig' : 'hoch'}.`;

const spalte = (bild: boolean[][], c: number) => bild.filter((zeile) => zeile[c]).length;

/** Tipp zum ersten Plan, der noch nicht stimmt: erst wie man vorgeht, beim zweiten Mal (`genau`) die Stelle. */
export function biberTipp(stand: Ansichten, ziel: Ansichten, genau: boolean): string {
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      if (stand.oben[r]![c] !== ziel.oben[r]![c]) return genau ? obenSatz(r, c, ziel.oben[r]![c]!) : ALLGEMEIN.oben;
  for (const [id, satz] of [['vorne', vorneSatz], ['rechts', rechtsSatz]] as const)
    for (let c = 0; c < 3; c++) {
      const unterschied = spalte(ziel[id], c) - spalte(stand[id], c);
      if (unterschied !== 0) return genau ? satz(c, unterschied > 0) : ALLGEMEIN[id];
    }
  return GESCHAFFT;
}

const drei = [0, 1, 2] as const;

/** Alles, was der Biber sagen kann (für die Aufnahmen). */
export const BIBER_SAETZE: readonly string[] = [
  ...BAUTEN,
  NOCH_EINER,
  GESCHAFFT,
  ZU_HOCH,
  ...Object.values(LOB),
  ...Object.values(ALLGEMEIN),
  ...drei.flatMap((r) => drei.flatMap((c) => [obenSatz(r, c, true), obenSatz(r, c, false)])),
  ...drei.flatMap((c) => [vorneSatz(c, true), vorneSatz(c, false), rechtsSatz(c, true), rechtsSatz(c, false)]),
];

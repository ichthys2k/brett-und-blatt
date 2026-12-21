/*
 * Musik-Funktionen für Ausdrücke in Aufgabenvorlagen (#2006). Alle nehmen und liefern Zahlen in der Schreibweise von `theory.ts`; null heißt
 * „geht hier nicht“ (die Vorlage würfelt dann neu). `expr.ts` trägt sie in seine Funktionstabelle ein.
 */
import { chordCode, timeCode } from './formats';
import { CHORD_KINDS, chordTones, intervalBetween, isTon, makeTon, midiOf, noteValue, SCALE_KINDS, scaleTones, signatureOf, splitTon, tonicOf, transpose } from './theory';

export interface MusicFunction {
  min: number;
  max: number;
  /** Ergebnis als Bruch [Zähler, Nenner]; null, wenn es keines gibt. */
  run: (a: number[]) => [number, number] | null;
}

const tenth = (x: number | null | undefined): [number, number] | null => (x === null || x === undefined ? null : [Math.round(x * 10), 10]);
const whole = (x: number): [number, number] => [x, 1];

export const MUSIC_FUNCTIONS: Readonly<Record<string, MusicFunction>> = {
  /** `tonplus(ton; intervall)`: der Ton im genauen Abstand darüber (e' + kleine Terz = g'). */
  tonplus: { min: 2, max: 2, run: ([t, i]) => (isTon(t!) && isTon(i!) ? tenth(transpose(t!, i!)) : null) },
  tonminus: { min: 2, max: 2, run: ([t, i]) => (isTon(t!) && isTon(i!) ? tenth(transpose(t!, i!, -1)) : null) },
  /** `intervallvon(ton1; ton2)`: das Intervall zwischen zwei Tönen. */
  intervallvon: { min: 2, max: 2, run: ([a, b]) => (isTon(a!) && isTon(b!) ? tenth(intervalBetween(a!, b!)) : null) },
  /** `halbtoene(ton1; ton2)`: Zahl der Halbtonschritte dazwischen. */
  halbtoene: { min: 2, max: 2, run: ([a, b]) => (isTon(a!) && isTon(b!) ? whole(Math.abs(midiOf(a!) - midiOf(b!))) : null) },
  /** `stammton(ton)`: ohne Vorzeichen (fis → f); `versatz(ton)`: −1 Be, 0, 1 Kreuz. */
  stammton: { min: 1, max: 1, run: ([t]) => (isTon(t!) ? whole(splitTon(t!)!.step) : null) },
  versatz: { min: 1, max: 1, run: ([t]) => (isTon(t!) ? whole(splitTon(t!)!.acc) : null) },
  /** `versetzt(ton; vorzeichen)`: Stammton mit diesem Vorzeichen (−1, 0, 1). */
  versetzt: { min: 2, max: 2, run: ([t, v]) => (isTon(t!) && Number.isInteger(v!) && Math.abs(v!) <= 2 ? tenth(makeTon(splitTon(t!)!.step, v!)) : null) },
  /** `andererschluessel(ton; schluessel)`: der Ton, den man im jeweils anderen Schlüssel an derselben Stelle liest. */
  andererschluessel: { min: 2, max: 2, run: ([t, s]) => (isTon(t!) && (s === 1 || s === 2) ? tenth(t! + (s === 1 ? -12 : 12)) : null) },
  /** `grundton(vorzeichen; art)`: Grundton der Tonart (art 1 Dur, 2 Moll). */
  grundton: { min: 2, max: 2, run: ([n, k]) => (k === 1 || k === 2 ? tenth(tonicOf(n!, k === 2)) : null) },
  /** `vorzeichen(ton; art)`: Zahl der Vorzeichen, Kreuze positiv, Bes negativ; nur Tonarten bis sieben. */
  vorzeichen: {
    min: 2,
    max: 2,
    run: ([t, k]) => {
      if (!isTon(t!) || (k !== 1 && k !== 2)) return null;
      const n = signatureOf(t!, k === 2);
      return Math.abs(n) <= 7 ? whole(n) : null;
    },
  },
  /** `klang(ton; art)`: Akkord oder Tonart für die Formate `musik:akkord` und `musik:symbol`. */
  klang: { min: 2, max: 2, run: ([t, k]) => (isTon(t!) && CHORD_KINDS[k! - 1] ? tenth(chordCode(t!, k!)) : null) },
  /** `leiterton(grundton; art; nr)`: der wievielte Ton der Tonleiter (nr ab 1). */
  leiterton: { min: 3, max: 3, run: ([t, k, n]) => (isTon(t!) && SCALE_KINDS[k! - 1] ? tenth(scaleTones(t!, SCALE_KINDS[k! - 1]!)?.[n! - 1]) : null) },
  /** `akkordton(grundton; art; nr)`: 1 Grundton, 2 Terz, 3 Quinte, 4 Septime. */
  akkordton: { min: 3, max: 3, run: ([t, k, n]) => (isTon(t!) && CHORD_KINDS[k! - 1] ? tenth(chordTones(t!, CHORD_KINDS[k! - 1]!)?.[n! - 1]) : null) },
  /** `dauer(wert)`: Anteil an der ganzen Note (dauer(4) = 1/4, dauer(4,5) = 3/8, Pausen ebenso). */
  dauer: {
    min: 1,
    max: 1,
    run: ([v]) => {
      const n = noteValue(v!);
      return n && [n.ticks, 192];
    },
  },
  /** `taktart(zähler; nenner)`: für das Format `musik:takt`. */
  taktart: { min: 2, max: 2, run: ([z, n]) => (Number.isInteger(z) && z! >= 1 && z! <= 16 && [2, 4, 8, 16].includes(n!) ? [Math.round(timeCode(z!, n!) * 100), 100] : null) },
};

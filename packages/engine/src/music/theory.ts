/*
 * Musiklehre-Kern (#2006): reine Rechnung ohne Oberfläche und ohne Importe.
 *
 * **Ein Ton ist eine Zahl**: die Stufe über c' (c' = 0, d' = 1, … h' = 6, c'' = 7; abwärts h = −1, a = −2, c = −7) plus ein Zehntel je Kreuz
 * bzw. minus ein Zehntel je Be: fis' = 3,1, b' = 5,9, es' = 1,9, cisis' = 0,2. So bleibt die Schreibweise erhalten (fis ≠ ges), und
 * Aufgabenvorlagen können mit Tönen rechnen (`t + 2` ist die Note eine Terz höher im System).
 *
 * **Ein Intervall ist dieselbe Zahl**, gemessen von c' aus: große Terz = e' = 2, kleine Terz = es' = 1,9, reine Quinte = 4,
 * übermäßige Quarte = 3,1, verminderte Quinte = 3,9, Oktave = 7.
 *
 * Deutsche Namen: h ist der Stammton, b das erniedrigte h.
 */

const LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'h'] as const;
/** Halbtöne der Stammtöne über c. */
const NATURAL = [0, 2, 4, 5, 7, 9, 11] as const;
/** Quintenabstand der Stammtöne von c (f = −1, c = 0, g = 1 …). */
const FIFTHS = [0, 2, 4, -1, 1, 3, 5] as const;

const mod7 = (n: number): number => ((n % 7) + 7) % 7;
const clean = (x: number): number => Math.round(x * 10) / 10 + 0;

export interface TonParts {
  /** Stufe über c' (c' = 0). */
  step: number;
  /** Vorzeichen: −2 bis 2 (Doppel-Be bis Doppelkreuz). */
  acc: number;
}

/** Zerlegt einen Ton in Stufe und Vorzeichen; null, wenn die Zahl kein Ton ist (mehr als zwei Vorzeichen, krumme Zahl). */
export function splitTon(ton: number): TonParts | null {
  if (!Number.isFinite(ton) || Math.abs(ton) > 60) return null;
  const tenths = Math.round(ton * 10);
  if (Math.abs(tenths - ton * 10) > 1e-6) return null;
  const step = Math.round(tenths / 10) + 0;
  const acc = tenths - step * 10 + 0;
  return Math.abs(acc) <= 2 ? { step, acc } : null;
}

const parts = (ton: number): TonParts => {
  const p = splitTon(ton);
  if (!p) throw new RangeError(`Kein Ton: ${ton}`);
  return p;
};

export const isTon = (x: number): boolean => splitTon(x) !== null;

export const makeTon = (step: number, acc = 0): number => clean(step + acc / 10);

/** MIDI-Nummer eines Tons (c' = 60, a' = 69). */
export function midiOf(ton: number): number {
  const { step, acc } = parts(ton);
  return 60 + 12 * Math.floor(step / 7) + NATURAL[mod7(step)]! + acc;
}

/** Frequenz in Hertz in gleichstufiger Stimmung (a' = 440 Hz). */
export const frequencyOfMidi = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const frequencyOf = (ton: number): number => frequencyOfMidi(midiOf(ton));

/** Frequenz der Klaviertaste `semitone` Halbtöne über c'. */
export const frequencyOfKey = (semitone: number): number => frequencyOfMidi(60 + semitone);

// ---------------------------------------------------------------- Namen

/** Tonname ohne Oktavlage: „c“, „fis“, „es“, „as“, „b“, „heses“. */
export function tonName(ton: number): string {
  const { step, acc } = parts(ton);
  const letter = LETTERS[mod7(step)]!;
  if (acc > 0) return letter + 'is'.repeat(acc);
  if (acc === 0) return letter;
  if (letter === 'h') return acc === -1 ? 'b' : 'heses';
  const first = letter === 'e' || letter === 'a' ? `${letter}s` : `${letter}es`;
  return acc === -1 ? first : `${first}es`;
}

const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Tonname mit Oktavlage: „C“ (groß), „c“ (klein), „c'“, „c''“, „c'''“; tiefer „Kontra-C“. */
export function tonNameWithOctave(ton: number): string {
  const octave = Math.floor(parts(ton).step / 7);
  const name = tonName(ton);
  if (octave >= 0) return name + "'".repeat(octave + 1);
  if (octave === -1) return name;
  if (octave === -2) return upperFirst(name);
  return `${octave === -3 ? 'Kontra' : 'Subkontra'}-${upperFirst(name)}`;
}

/**
 * Liest eine Kennung wie `c1`, `fis2`, `b0`, `esm1`: Tonname und Oktavziffer (0 = kleine Oktave, 1 = eingestrichen, 2, 3; `m1` = große
 * Oktave). Ohne Ziffer gilt die eingestrichene Oktave. Null, wenn es keine ist.
 */
export function parseTonId(id: string): number | null {
  const m = /^([a-h])((?:is){0,2}|(?:es){0,2}|s(?:es)?)(m?\d)?$/.exec(id.trim().toLowerCase().replace(/-(?=\d$)/, 'm'));
  if (!m) return null;
  let letter = m[1]!;
  const suffix = m[2]!;
  let acc = 0;
  if (suffix.startsWith('is')) acc = suffix.length / 2;
  else if (suffix.startsWith('s')) {
    if (letter !== 'e' && letter !== 'a') return null;
    acc = suffix === 's' ? -1 : -2;
  } else if (suffix) {
    if (letter === 'e' || letter === 'a') return null;
    acc = -suffix.length / 2;
  }
  if (letter === 'b') {
    if (suffix) return null;
    letter = 'h';
    acc = -1;
  } else if (letter === 'h' && acc === -1) return null;
  const octave = m[3] === undefined ? 1 : Number(m[3].replace('m', '-'));
  if (octave < -2 || octave > 4) return null;
  return makeTon(LETTERS.indexOf(letter as (typeof LETTERS)[number]) + 7 * (octave - 1), acc);
}

// ---------------------------------------------------------------- Intervalle

const PERFECT = [0, 3, 4];
const INTERVAL_NAMES = ['Prime', 'Sekunde', 'Terz', 'Quarte', 'Quinte', 'Sexte', 'Septime', 'Oktave', 'None', 'Dezime', 'Undezime', 'Duodezime'] as const;

/** Halbtöne eines Intervalls (große Terz = 4). */
export const semitonesOf = (interval: number): number => midiOf(interval) - 60;

/** Der Ton im Abstand `interval` über (`direction` 1) bzw. unter (−1) `ton`; null, wenn er mehr als zwei Vorzeichen bräuchte. */
export function transpose(ton: number, interval: number, direction: 1 | -1 = 1): number | null {
  const step = parts(ton).step + direction * parts(interval).step;
  const acc = midiOf(ton) + direction * semitonesOf(interval) - midiOf(step);
  return Math.abs(acc) <= 2 ? makeTon(step, acc) : null;
}

/** Das Intervall zwischen zwei Tönen (Reihenfolge egal); null, wenn es mehr als doppelt vermindert oder übermäßig wäre. */
export function intervalBetween(a: number, b: number): number | null {
  const [pa, pb] = [parts(a), parts(b)];
  const swap = pa.step > pb.step || (pa.step === pb.step && pa.acc > pb.acc);
  const [low, high] = swap ? [b, a] : [a, b];
  const step = parts(high).step - parts(low).step;
  const acc = midiOf(high) - midiOf(low) - semitonesOf(step);
  return Math.abs(acc) <= 2 ? makeTon(step, acc) : null;
}

/** Name ohne Art: „Terz“, „Quinte“; null über der Duodezime oder unter der Prime. */
export function intervalNumberName(interval: number): string | null {
  const p = splitTon(interval);
  return (p && INTERVAL_NAMES[p.step]) ?? null;
}

/** Name mit Art: „große Terz“, „reine Quinte“, „übermäßige Quarte“; null, wenn die Schulmusik keinen Namen hat (doppelt vermindert). */
export function intervalName(interval: number): string | null {
  const p = splitTon(interval);
  const name = intervalNumberName(interval);
  if (!p || !name) return null;
  const kind = PERFECT.includes(p.step % 7) ? { '-1': 'verminderte', '0': 'reine', '1': 'übermäßige' }[String(p.acc)] : { '-2': 'verminderte', '-1': 'kleine', '0': 'große', '1': 'übermäßige' }[String(p.acc)];
  if (!kind || (p.step === 0 && p.acc < 0)) return null;
  return `${kind} ${name}`;
}

/** Die gebräuchlichen Intervalle bis zur Oktave, der Größe nach. */
export const COMMON_INTERVALS: readonly number[] = [0, 0.9, 1, 1.9, 2, 3, 3.1, 3.9, 4, 4.9, 5, 5.9, 6, 7];

// ---------------------------------------------------------------- Tonarten

/** Quintenabstand eines Tons von c: g = 1, d = 2, f = −1, b = −2, fis = 6. */
export function fifthsOf(ton: number): number {
  const { step, acc } = parts(ton);
  return FIFTHS[mod7(step)]! + 7 * acc;
}

/** Vorzeichen einer Tonart: positiv Kreuze, negativ Bes (D-Dur 2, h-Moll 2, F-Dur −1). */
export const signatureOf = (tonic: number, minor = false): number => fifthsOf(tonic) - (minor ? 3 : 0);

/** Grundton der Dur- bzw. Molltonart mit `signature` Vorzeichen (−7 bis 7), in der eingestrichenen Oktave; null außerhalb. */
export function tonicOf(signature: number, minor = false): number | null {
  if (!Number.isInteger(signature) || Math.abs(signature) > 7) return null;
  const f = signature + (minor ? 3 : 0);
  for (let step = 0; step < 7; step++) {
    const acc = (f - FIFTHS[step]!) / 7;
    if (Number.isInteger(acc)) return makeTon(step, acc);
  }
  return null;
}

/** Die Töne der Vorzeichen in Schreibreihenfolge (fis, cis, gis … bzw. b, es, as …) an ihrem Platz im Violinschlüssel. */
export function signatureTones(signature: number): number[] {
  const sharps = [10.1, 7.1, 11.1, 8.1, 5.1, 9.1, 6.1];
  const flats = [5.9, 8.9, 4.9, 7.9, 3.9, 6.9, 2.9];
  return signature >= 0 ? sharps.slice(0, signature) : flats.slice(0, -signature);
}

// ---------------------------------------------------------------- Tonleitern

export const SCALE_KINDS = ['dur', 'moll', 'harmonisch', 'melodisch', 'durpentatonik', 'mollpentatonik', 'blues', 'chromatisch', 'ganzton'] as const;
export type ScaleKind = (typeof SCALE_KINDS)[number];

const SCALES: Readonly<Record<ScaleKind, readonly number[]>> = {
  dur: [0, 1, 2, 3, 4, 5, 6, 7],
  moll: [0, 1, 1.9, 3, 4, 4.9, 5.9, 7],
  harmonisch: [0, 1, 1.9, 3, 4, 4.9, 6, 7],
  // aufwärts mit großer Sexte und Septime, abwärts wie natürliches Moll
  melodisch: [0, 1, 1.9, 3, 4, 5, 6, 7],
  durpentatonik: [0, 1, 2, 4, 5, 7],
  mollpentatonik: [0, 1.9, 3, 4, 5.9, 7],
  blues: [0, 1.9, 3, 3.9, 4, 5.9, 7],
  chromatisch: [0, 0.1, 1, 1.1, 2, 3, 3.1, 4, 4.1, 5, 5.1, 6, 7],
  ganzton: [0, 1, 2, 3.1, 4.1, 5.1, 7],
};

/** Die Töne einer Tonleiter aufwärts vom Grundton bis zur Oktave (melodisches Moll mit `withDescent` auch abwärts); null, wenn sie Dreifachvorzeichen bräuchte. */
export function scaleTones(tonic: number, kind: ScaleKind, withDescent = false): number[] | null {
  const up = SCALES[kind].map((i) => transpose(tonic, i));
  const down = withDescent && kind === 'melodisch' ? SCALES.moll.slice(0, -1).reverse().map((i) => transpose(tonic, i)) : [];
  const all = [...up, ...down];
  return all.every((t): t is number => t !== null) ? all : null;
}

// ---------------------------------------------------------------- Akkorde

export const CHORD_KINDS = ['dur', 'moll', 'vermindert', 'uebermaessig', 'septakkord', 'majorseptakkord', 'mollseptakkord'] as const;
export type ChordKind = (typeof CHORD_KINDS)[number];

const CHORDS: Readonly<Record<ChordKind, readonly number[]>> = {
  dur: [0, 2, 4],
  moll: [0, 1.9, 4],
  vermindert: [0, 1.9, 3.9],
  uebermaessig: [0, 2, 4.1],
  septakkord: [0, 2, 4, 5.9],
  majorseptakkord: [0, 2, 4, 6],
  mollseptakkord: [0, 1.9, 4, 5.9],
};

/** Zahl der Töne einer Akkordart (3 oder 4). */
export const chordSize = (kind: ChordKind): number => CHORDS[kind].length;

/** Töne eines Akkords von unten nach oben; Umkehrung 1 legt die Terz nach unten, 2 die Quinte, 3 die Septime. Null bei unmöglichen Vorzeichen. */
export function chordTones(root: number, kind: ChordKind, inversion = 0): number[] | null {
  const tones = CHORDS[kind].map((i) => transpose(root, i));
  if (!tones.every((t): t is number => t !== null)) return null;
  for (let i = 0; i < inversion; i++) tones.push(clean(tones.shift()! + 7));
  return tones;
}

/** Name eines Akkords oder einer Tonart: „C-Dur“, „fis-Moll“, „h vermindert“, „C übermäßig“, „G7“, „Cmaj7“, „Am7“. */
export function chordName(root: number, kind: ChordKind): string {
  const lower = tonName(root);
  const upper = upperFirst(lower);
  switch (kind) {
    case 'dur': return `${upper}-Dur`;
    case 'moll': return `${lower}-Moll`;
    case 'vermindert': return `${lower} vermindert`;
    case 'uebermaessig': return `${upper} übermäßig`;
    case 'septakkord': return `${upper}7`;
    case 'majorseptakkord': return `${upper}maj7`;
    case 'mollseptakkord': return `${upper}m7`;
  }
}

/** Akkordsymbol: „C“, „Am“, „H°“, „C+“, „G7“. */
export function chordSymbol(root: number, kind: ChordKind): string {
  return upperFirst(tonName(root)) + { dur: '', moll: 'm', vermindert: '°', uebermaessig: '+', septakkord: '7', majorseptakkord: 'maj7', mollseptakkord: 'm7' }[kind];
}

/** Hauptfunktionen einer Tonart; in Moll ist die Dominante ein Durakkord (Leitton). */
export interface CadenceChord {
  /** Stufe: 1, 4 oder 5. */
  degree: 1 | 4 | 5;
  root: number;
  kind: ChordKind;
  /** Töne in enger Lage mit gemeinsamen Tönen zum Nachbarakkord. */
  tones: number[];
}

/** Kadenz T – S – D – T in enger Lage; null, wenn ein Ton nicht schreibbar ist. */
export function cadence(tonic: number, minor = false): CadenceChord[] | null {
  const plan: [1 | 4 | 5, number, ChordKind, number, number][] = [
    [1, 0, minor ? 'moll' : 'dur', 0, 0],
    [4, 3, minor ? 'moll' : 'dur', 2, -7],
    [5, 4, 'dur', 1, -7],
    [1, 0, minor ? 'moll' : 'dur', 0, 0],
  ];
  const out: CadenceChord[] = [];
  for (const [degree, interval, kind, inversion, shift] of plan) {
    const root = transpose(tonic, interval);
    const tones = root === null ? null : chordTones(root, kind, inversion);
    if (root === null || !tones) return null;
    out.push({ degree, root, kind, tones: tones.map((t) => clean(t + shift)) });
  }
  return out;
}

export const functionName = (degree: number): string | null => ({ 1: 'Tonika', 4: 'Subdominante', 5: 'Dominante' })[degree] ?? null;
export const functionLetter = (degree: number, minor = false): string | null => ({ 1: minor ? 't' : 'T', 4: minor ? 's' : 'S', 5: 'D' })[degree] ?? null;
export const degreeName = (degree: number): string | null => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][degree - 1] ?? null;

// ---------------------------------------------------------------- Notenwerte

/** Zeiteinheiten je ganzer Note: teilbar durch Sechzehntel, punktierte Sechzehntel und Triolenachtel. */
export const TICKS_PER_WHOLE = 192;

export interface NoteValue {
  /** 1, 2, 4, 8, 16; Triolenachtel haben 8 und `triplet`. */
  base: 1 | 2 | 4 | 8 | 16;
  dotted: boolean;
  triplet: boolean;
  rest: boolean;
  ticks: number;
}

/**
 * Notenwert als Zahl: 1, 2, 4, 8, 16 = Ganze bis Sechzehntel; +0,5 punktiert (4,5 = punktierte Viertel); 12 = Triolenachtel; negativ =
 * Pause (−4 = Viertelpause, −4,5 = punktierte Viertelpause). Null bei allem anderen.
 */
export function noteValue(code: number): NoteValue | null {
  const abs = Math.abs(code);
  const rest = code < 0;
  if (abs === 12) return { base: 8, dotted: false, triplet: true, rest, ticks: 16 };
  const base = Math.floor(abs);
  const dotted = abs - base === 0.5;
  if (![1, 2, 4, 8, 16].includes(base) || (!dotted && abs !== base)) return null;
  return { base: base as NoteValue['base'], dotted, triplet: false, rest, ticks: (TICKS_PER_WHOLE / base) * (dotted ? 1.5 : 1) };
}

const VALUE_NAMES: Readonly<Record<number, string>> = { 1: 'ganze', 2: 'halbe', 4: 'Viertel', 8: 'Achtel', 16: 'Sechzehntel' };

/** Name eines Notenwerts: „ganze Note“, „halbe Pause“, „Viertelnote“, „punktierte Achtelnote“, „Triolenachtel“. */
export function noteValueName(code: number): string | null {
  const v = noteValue(code);
  if (!v) return null;
  if (v.triplet) return v.rest ? 'Triolenachtelpause' : 'Triolenachtel';
  const base = VALUE_NAMES[v.base]!;
  const name = v.base <= 2 ? `${base} ${v.rest ? 'Pause' : 'Note'}` : `${base}${v.rest ? 'pause' : 'note'}`;
  return v.dotted ? `punktierte ${name}` : name;
}

/** Zahlencode zum Anteil an der ganzen Note (1/4 → 4, 3/8 → 4,5, 1/12 → 12); null, wenn kein einzelner Wert so lang ist. */
export function valueCodeOf(fraction: number): number | null {
  for (const code of [1, 2, 4, 8, 16, 1.5, 2.5, 4.5, 8.5, 16.5, 12]) if (Math.abs(noteValue(code)!.ticks / TICKS_PER_WHOLE - fraction) < 1e-9) return code;
  return null;
}

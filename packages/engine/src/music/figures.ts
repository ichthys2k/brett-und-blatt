/*
 * Notenbilder und Hörbeispiele für Lernstoff (#2006): Figuren im selben Katalog wie `math/figures.ts` (Aufruf `name(wert; …)` im Feld
 * „Bild“). Bild und Ton entstehen aus demselben Aufruf und widersprechen sich nie. Anders als die übrigen Figuren nehmen sie auch Wörter:
 * `noten(violin; c1; fis1)` ist dasselbe wie `noten(1; 0; 3.1)`; intern und im Dateinamen stehen Zahlen (`theory.ts`).
 *
 * `hoeren(intervall(c1; g1))` zeigt nur einen Lautsprecher (die Oberfläche setzt den Abspielknopf dazu), `stumm(…)` nur das Bild.
 * Der Alternativtext beschreibt die Lage der Zeichen, nie die Lösung. Anleitung für Paket-Autoren: `docs/spiele/werkzeuge-musik.md`.
 */
import { MathError } from '../math/rational';
import { ACCENT, accidentalWidth, beatTicks, type Clef, CLEF_RANGE, drawAccidental, drawRest, drawRhythm, drawTime, f, S, Sheet, splitBars, Staff } from './engrave';
import { GLYPHS } from './glyphs';
import {
  cadence, CHORD_KINDS, chordSize, chordTones, degreeName, frequencyOf, frequencyOfMidi, functionLetter, intervalBetween, isTon, makeTon, midiOf, noteValue, parseTonId, SCALE_KINDS, scaleTones, signatureOf, splitTon, tonicOf, tonName, chordName,
} from './theory';

/** Ein Klang: Beginn und Dauer in Sekunden, Stärke 0 bis 1; `click` ist ein kurzer Schlag (Metronom) statt eines Tons. */
export interface SoundNote {
  frequency: number;
  start: number;
  duration: number;
  strength: number;
  click?: boolean;
}

export interface MusicFigureDef {
  label: string;
  usage: string;
  min: number;
  max: number;
  check: (a: number[]) => void;
  draw: (a: number[]) => { w: number; h: number; body: string };
  alt: (a: number[]) => string;
  /** Wörter für diese Figur, gehen vor den allgemeinen (`f` ist bei `zeichen` forte, sonst der Ton). */
  vocab?: Readonly<Record<string, number>>;
  /** Derselbe Inhalt als Klang; null, wenn es nichts zu hören gibt. */
  sound: (a: number[]) => SoundNote[] | null;
}

const INK = 'currentColor';
const need = (ok: boolean, msg: string) => {
  if (!ok) throw new MathError(msg);
};
const intIn = (x: number, lo: number, hi: number, what: string) => need(Number.isInteger(x) && x >= lo && x <= hi, `${what} muss eine ganze Zahl von ${lo} bis ${hi} sein, nicht ${x}`);
const needTon = (x: number) => need(isTon(x), `„${x}“ ist kein Ton (Beispiele: c1, fis1, b0, es2)`);
const needClef = (x: number) => need(x === 1 || x === 2, 'Der Schlüssel ist violin (1) oder bass (2)');

// ---------------------------------------------------------------- Beschreibungen (Lage, nie Namen)

const ORDINAL = ['ersten', 'zweiten', 'dritten', 'vierten', 'fünften'];
const CLEF_NAME: Readonly<Record<Clef, string>> = { 1: 'Violinschlüssel', 2: 'Bassschlüssel' };

/** „auf der zweiten Linie“, „im ersten Zwischenraum“, „auf der ersten Hilfslinie unten“. */
export function staffPosition(ton: number, clef: Clef): string {
  const p = splitTon(ton)!.step - (clef === 1 ? 2 : -10);
  if (p >= 0 && p <= 8) return p % 2 === 0 ? `auf der ${ORDINAL[p / 2]} Linie` : `im ${ORDINAL[(p - 1) / 2]} Zwischenraum`;
  const out = p < 0 ? -p : p - 8;
  const side = p < 0 ? 'unten' : 'oben';
  if (out === 1) return p < 0 ? 'direkt unter der ersten Linie' : 'direkt über der fünften Linie';
  return out % 2 === 0 ? `auf der ${ORDINAL[out / 2 - 1] ?? 'letzten'} Hilfslinie ${side}` : `${p < 0 ? 'unter' : 'über'} der ${ORDINAL[(out - 1) / 2 - 1] ?? 'letzten'} Hilfslinie ${side}`;
}
const ACC_TEXT: Readonly<Record<string, string>> = { '-2': ' mit zwei Bes', '-1': ' mit Be', '0': '', '1': ' mit Kreuz', '2': ' mit Doppelkreuz' };
const placeText = (ton: number, clef: Clef) => staffPosition(ton, clef) + ACC_TEXT[String(splitTon(ton)!.acc)];
const placesText = (tones: readonly number[], clef: Clef) => tones.map((t) => placeText(t, clef)).join('; ');

// ---------------------------------------------------------------- Klang

const tone = (ton: number, start: number, duration: number, strength = 0.8): SoundNote => ({ frequency: frequencyOf(ton), start, duration, strength });
const melody = (tones: readonly number[], each = 0.5, start = 0, strength = 0.8) => tones.map((t, i) => tone(t, start + i * each, each, strength));
const together = (tones: readonly number[], start: number, duration: number, strength = 0.7) => tones.map((t) => tone(t, start, duration, strength));
/** Nacheinander, dann zusammen. */
const broken = (tones: readonly number[]) => [...melody(tones, 0.45), ...together(tones, tones.length * 0.45 + 0.1, 1.6)];
/** Viertel = 88 je Minute. */
const TICK_SECONDS = 60 / 88 / 48;

/** Kleines Motiv für Dynamik, Tempo und Formteile. */
const MOTIF = [0, 2, 4, 2, 5, 4, 2, 0];

// ---------------------------------------------------------------- Bausteine

const autoClef = (tones: readonly number[]): Clef => (Math.max(...tones.map((t) => splitTon(t)!.step)) <= -1 ? 2 : 1);

function checkRange(tones: readonly number[], clef: Clef): void {
  const [lo, hi] = CLEF_RANGE[clef];
  for (const t of tones) {
    const { step } = splitTon(t)!;
    need(step >= lo && step <= hi, `Ein Ton liegt zu weit außerhalb des Systems im ${CLEF_NAME[clef]} (erlaubt sind Stufen von ${lo} bis ${hi})`);
  }
}

/** Zeichnet Töne nacheinander; ein Eintrag ist ein Ton oder ein Akkord. Vorzeichen gelten je Note, Auflösungen stehen, wo sie nötig sind. */
function drawTones(clef: Clef, items: readonly (readonly number[])[], options: { value?: number; labels?: readonly string[]; arcs?: readonly number[] } = {}): { w: number; h: number; body: string } {
  const sheet = new Sheet();
  const staff = new Staff(sheet, clef);
  const active = new Map<number, number>();
  const xs: number[] = [];
  /** Tiefster Punkt je Note samt Hals. */
  const bottoms: number[] = [];
  for (const tones of items) {
    const shown = tones.map((t) => {
      const { step, acc } = splitTon(t)!;
      const before = active.get(step) ?? 0;
      active.set(step, acc);
      return acc !== 0 || before !== 0 ? acc : undefined;
    });
    const natural = shown.some((a) => a === 0);
    const accidentals = Math.max(accidentalWidth(tones), natural ? 1.1 * S : 0);
    // das erste Vorzeichen hält Abstand zum Schlüssel
    staff.x += accidentals + (accidentals && xs.length === 0 ? 0.5 * S : 0);
    const second = tones.length > 1 && tones.some((t, i) => i > 0 && Math.abs(splitTon(t)!.step - splitTon(tones[i - 1]!)!.step) <= 1);
    // Bei Sekunden rückt ein Kopf zur Seite: Platz links (Hals nach unten) und rechts
    const cx = staff.x + (second && options.value !== 1 ? 1.9 : 0.7) * S;
    const { up, stemY } = staff.chord(cx, tones, options.value ?? 4, shown);
    xs.push(cx);
    bottoms.push(Math.max(up || options.value === 1 ? staff.y(Math.min(...tones.map((t) => splitTon(t)!.step))) + 0.5 * S : stemY, staff.top + 4 * S));
    staff.x = cx + (second ? 3.4 : 2.4) * S;
  }
  const lowest = Math.max(...bottoms);
  // Bögen auf gemeinsamer Höhe unter allen Noten
  for (const i of options.arcs ?? []) {
    const y = lowest + 0.7 * S;
    const [a, b] = [xs[i]!, xs[i + 1]!];
    sheet.path(`M${f(a)} ${f(y)}Q${f((a + b) / 2)} ${f(y + 1.8 * S)} ${f(b)} ${f(y)}`, 2, ` stroke="${ACCENT}" stroke-linecap="round"`);
    sheet.mark(a, y, b, y + S);
  }
  options.labels?.forEach((label, i) => sheet.text(xs[i]!, lowest + 2.2 * S, label, 1.7 * S, ' font-weight="700"'));
  staff.lines(staff.x + 0.2 * S, 'bar');
  return sheet.done();
}

/** Zwei Systeme übereinander; je Stimme eine Folge aus Notenwert und Tönen (leer = Pause). */
type Voice = readonly (readonly [number, readonly number[]])[];
function drawGrand(voices: readonly [Voice, Voice], barTicks: number, labels?: readonly string[], time?: [number, number]): { w: number; h: number; body: string } {
  const sheet = new Sheet();
  const staves = [new Staff(sheet, 1, 0, 1.6 * S), new Staff(sheet, 2, 9.5 * S, 1.6 * S)] as const;
  let x = staves[0].x + 0.4 * S;
  if (time) {
    for (const s of staves) drawTime(sheet, x + 0.7 * S, s.top + 2 * S, time[0], time[1]);
    x += 2.2 * S;
  }
  const events = voices.map((voice) => {
    let t = 0;
    return voice.map(([value, tones]) => {
      const e = { value, tones, start: t };
      t += noteValue(value)!.ticks;
      return e;
    });
  });
  const starts = [...new Set(events.flat().map((e) => e.start))].sort((a, b) => a - b);
  const end = Math.max(...events.map((v) => v.reduce((sum, e) => sum + noteValue(e.value)!.ticks, 0)));
  starts.forEach((start, i) => {
    if (start > 0 && barTicks && start % barTicks === 0) {
      sheet.line(x, staves[0].top, x, staves[1].top + 4 * S, 1.3);
      x += 0.9 * S;
    }
    const here = events.map((v) => v.find((e) => e.start === start));
    x += Math.max(...here.map((e) => (e && e.tones.length ? accidentalWidth(e.tones) : 0)));
    const cx = x + 0.8 * S;
    here.forEach((e, k) => {
      if (!e) return;
      if (e.tones.length) staves[k]!.chord(cx, e.tones, e.value);
      else drawRest(sheet, e.value === -1 ? cx + 4 * S : cx, staves[k]!.top + 2 * S, -Math.abs(e.value));
    });
    if (labels?.[i]) sheet.text(cx, staves[1].top + 8.6 * S, labels[i]!, 1.6 * S, ' font-weight="700"');
    x = cx + (2.1 + ((starts[i + 1] ?? end) - start) / 64) * S;
  });
  for (const s of staves) s.lines(x);
  const [top, bottom] = [staves[0].top, staves[1].top + 4 * S];
  sheet.line(staves[0].left, top, staves[0].left, bottom, 1.3);
  if (barTicks) {
    sheet.line(x - 0.8 * S, top, x - 0.8 * S, bottom, 1.2);
    sheet.line(x - 0.22 * S, top, x - 0.22 * S, bottom, 0.45 * S);
  }
  // Akkolade
  const m = (top + bottom) / 2;
  const l = staves[0].left - 0.5 * S;
  sheet.add(`<path d="M${f(l)} ${f(top)}C${f(l - 1.6 * S)} ${f(top + 3 * S)} ${f(l + 0.5 * S)} ${f(m - 2.4 * S)} ${f(l - 1.1 * S)} ${f(m)}C${f(l + 0.5 * S)} ${f(m + 2.4 * S)} ${f(l - 1.6 * S)} ${f(bottom - 3 * S)} ${f(l)} ${f(bottom)}C${f(l - 0.6 * S)} ${f(bottom - 3 * S)} ${f(l + 1.1 * S)} ${f(m + 2.4 * S)} ${f(l - 1.1 * S)} ${f(m)}C${f(l + 1.1 * S)} ${f(m - 2.4 * S)} ${f(l - 0.6 * S)} ${f(top + 3 * S)} ${f(l)} ${f(top)}Z" fill="${INK}"/>`);
  sheet.mark(l - 1.2 * S, top);
  return sheet.done();
}
const voiceSound = (voice: Voice, strength: number): SoundNote[] => {
  let t = 0;
  return voice.flatMap(([value, tones]) => {
    const len = noteValue(value)!.ticks * TICK_SECONDS;
    const at = t;
    t += len;
    return tones.map((x) => tone(x, at, len, strength));
  });
};

// ---------------------------------------------------------------- Rhythmus

const rhythmOptions = ([z, n]: number[]) => ({ beats: Math.abs(z!) || 4, unit: n!, showTime: z! > 0, bars: z !== 0 });
const VALUE_WORDS: Readonly<Record<string, number>> = (() => {
  const out: Record<string, number> = { luecke: 0, triolenachtel: 12, triolenachtelpause: -12, triole: 12 };
  for (const [word, code] of [['ganze', 1], ['halbe', 2], ['viertel', 4], ['achtel', 8], ['sechzehntel', 16]] as const) {
    out[word] = code;
    out[`${word}pause`] = -code;
    out[`punktierte${word}`] = code + 0.5;
    out[`punktierte${word}pause`] = -code - 0.5;
  }
  return out;
})();
const SHAPE: Readonly<Record<number, string>> = { 1: 'hohler Kopf ohne Hals', 2: 'hohler Kopf mit Hals', 4: 'voller Kopf mit Hals', 8: 'voller Kopf mit Hals und einem Fähnchen', 16: 'voller Kopf mit Hals und zwei Fähnchen' };
const REST_SHAPE: Readonly<Record<number, string>> = { 1: 'Balken, der unter der Linie hängt', 2: 'Balken, der auf der Linie liegt', 4: 'gezackter senkrechter Strich', 8: 'schräger Strich mit einem Häkchen', 16: 'schräger Strich mit zwei Häkchen' };
const valueShape = (code: number): string => {
  if (code === 0) return 'Lücke';
  const v = noteValue(code)!;
  return `${v.rest ? 'Pause' : 'Note'}: ${(v.rest ? REST_SHAPE : SHAPE)[v.base]}${v.dotted ? ', dahinter ein Punkt' : ''}${v.triplet ? ', Triole' : ''}`;
};

function rhythmSound(a: number[]): SoundNote[] {
  const o = rhythmOptions(a);
  const bars = splitBars(a.slice(2), o.beats, o.unit, o.bars) as Exclude<ReturnType<typeof splitBars>, string>;
  const events = bars.flat();
  const total = events.reduce((sum, e) => Math.max(sum, e.start + e.ticks), 0);
  const beat = beatTicks(o.beats, o.unit);
  const barTicks = (192 * o.beats) / o.unit;
  const out: SoundNote[] = [];
  // leiser Grundschlag, die Eins etwas stärker
  for (let t = 0; t < total; t += beat) out.push({ frequency: o.bars && t % barTicks === 0 ? 1500 : 1000, start: t * TICK_SECONDS, duration: 0.04, strength: o.bars && t % barTicks === 0 ? 0.35 : 0.18, click: true });
  for (const e of events) if (e.value > 0) out.push(tone(5, e.start * TICK_SECONDS, e.ticks * TICK_SECONDS * 0.92, o.bars && e.start % barTicks === 0 ? 0.95 : 0.7));
  return out;
}

// ---------------------------------------------------------------- Zeichen

const SIGNS = [
  ['pp', 'zwei Buchstaben p'], ['p', 'ein Buchstabe p'], ['mp', 'Buchstaben m und p'], ['mf', 'Buchstaben m und f'], ['f', 'ein Buchstabe f'], ['ff', 'zwei Buchstaben f'],
  ['crescendo', 'Gabel, die sich nach rechts öffnet'], ['decrescendo', 'Gabel, die sich nach rechts schließt'], ['fermate', 'Bogen mit einem Punkt darunter über einer Note'],
  ['wiederholung', 'Doppelstrich mit zwei Punkten davor'], ['staccato', 'Noten mit Punkten unter den Köpfen'], ['legato', 'Bogen über verschiedenen Noten'],
  ['haltebogen', 'Bogen zwischen zwei gleich hohen Noten'], ['akzent', 'Noten mit einem liegenden Keil'], ['kreuz', 'zwei senkrechte und zwei schräge Striche'], ['be', 'Strich mit Bauch'],
  ['aufloesung', 'kleines Viereck mit zwei versetzten Strichen'], ['violinschluessel', 'geschwungenes Zeichen um die zweite Linie'], ['bassschluessel', 'Bogen mit zwei Punkten an der vierten Linie'],
  ['taktstrich', 'einfacher senkrechter Strich durch die Notenlinien'], ['schlussstrich', 'dünner und dicker senkrechter Strich am Ende'], ['ritardando', 'Abkürzung rit. über den Noten'], ['accelerando', 'Abkürzung accel. über den Noten'],
] as const;
type SignName = (typeof SIGNS)[number][0];
const SIGN_WORDS = Object.fromEntries(SIGNS.map(([name], i) => [name, i + 1]));
const signOf = (n: number): SignName => SIGNS[n - 1]![0];
const DYNAMICS: Readonly<Partial<Record<SignName, number>>> = { pp: 0.12, p: 0.25, mp: 0.42, mf: 0.6, f: 0.82, ff: 1 };

function drawSign(name: SignName): { w: number; h: number; body: string } {
  const sheet = new Sheet();
  if (DYNAMICS[name]) {
    sheet.text(0, 0, name, 5 * S, ' font-weight="700" font-style="italic"', true);
    sheet.mark(-4.5 * S, -4 * S, 4.5 * S, 2 * S);
    return sheet.done();
  }
  if (name === 'crescendo' || name === 'decrescendo') {
    const [open, tip] = name === 'crescendo' ? [14 * S, 0] : [0, 14 * S];
    sheet.path(`M${f(open)} ${f(-1.6 * S)}L${f(tip)} 0L${f(open)} ${f(1.6 * S)}`, 1.8, ' stroke-linejoin="round" stroke-linecap="round"');
    sheet.mark(0, -2 * S, 14 * S, 2 * S);
    return sheet.done();
  }
  if (name === 'kreuz' || name === 'be' || name === 'aufloesung') {
    for (let i = 0; i < 3; i++) sheet.line(-5 * S, (i - 1) * 3 * S, 5 * S, (i - 1) * 3 * S, 1);
    drawAccidental(sheet, { kreuz: 1, be: -1, aufloesung: 0 }[name], (name === 'aufloesung' ? 1 : 1.44) * S, 0, 3 * S);
    return sheet.done();
  }
  if (name === 'violinschluessel' || name === 'bassschluessel') {
    const staff = new Staff(sheet, name === 'violinschluessel' ? 1 : 2);
    staff.lines(4.6 * S);
    return sheet.done();
  }
  // Zeichen im System: vier Noten ohne Schlüssel
  const lineTo = 17 * S;
  for (let i = 0; i < 5; i++) sheet.line(0, i * S, lineTo, i * S, 0.9);
  const staff = Object.create(Staff.prototype) as Staff;
  Object.assign(staff, { sheet, clef: 1, top: 0, left: 0, x: 0 });
  if (name === 'taktstrich' || name === 'schlussstrich' || name === 'wiederholung') {
    const tones = name === 'taktstrich' ? [3, 4, 5, 3] : [5, 4, 3];
    tones.forEach((t, i) => staff.chord((name === 'taktstrich' ? [2, 5.4, 11, 14.4] : [2.4, 6, 9.6])[i]! * S, [t]));
    if (name === 'taktstrich') staff.bar(8.2 * S);
    else staff.bar(lineTo, true);
    if (name === 'wiederholung') for (const y of [1.5, 2.5]) sheet.add(`<circle cx="${f(lineTo - 1.5 * S)}" cy="${f(y * S)}" r="${f(0.24 * S)}" fill="${INK}"/>`);
    return sheet.done();
  }
  if (name === 'fermate') {
    staff.chord(8.5 * S, [4], 2);
    sheet.add(`<path transform="translate(${f(8.5 * S)} ${f(-1.4 * S)}) scale(${f(S * 1.3)})" d="${GLYPHS.fermate}" fill="${INK}"/>`);
    sheet.mark(0, -3.4 * S);
    return sheet.done();
  }
  if (name === 'haltebogen') {
    for (const x of [4.5, 12.5]) staff.chord(x * S, [4], 2);
    sheet.add(slur(4.7 * S, 12.3 * S, 4.4 * S, 1.6 * S));
    sheet.mark(0, 6 * S);
    return sheet.done();
  }
  const xs = [2.6, 6.6, 10.6, 14.6].map((x) => x * S);
  const tones = [2, 3, 4, 5];
  xs.forEach((x, i) => {
    staff.chord(x, [tones[i]!]);
    const y = staff.y(tones[i]!);
    if (name === 'staccato') sheet.add(`<circle cx="${f(x)}" cy="${f(y + 1.3 * S)}" r="${f(0.23 * S)}" fill="${INK}"/>`);
    if (name === 'akzent') sheet.path(`M${f(x - 0.8 * S)} ${f(y + 1.2 * S)}L${f(x + 0.8 * S)} ${f(y + 1.65 * S)}L${f(x - 0.8 * S)} ${f(y + 2.1 * S)}`, 1.5);
  });
  if (name === 'legato') sheet.add(slur(xs[0]!, xs[3]!, 5.6 * S, 1.6 * S, 3.4 * S));
  if (name === 'ritardando' || name === 'accelerando') sheet.text(5 * S, -2 * S, name === 'ritardando' ? 'rit.' : 'accel.', 2.6 * S, ' font-style="italic"', true);
  if (name === 'staccato' || name === 'legato' || name === 'akzent') sheet.mark(0, 6.6 * S);
  return sheet.done();
}
/** Sichelförmiger Bogen unter den Noten von (x0, y) nach (x1, y1). */
const slur = (x0: number, x1: number, y: number, depth: number, y1 = y): string =>
  `<path d="M${f(x0)} ${f(y)}C${f(x0 + (x1 - x0) * 0.25)} ${f(y + depth)} ${f(x0 + (x1 - x0) * 0.75)} ${f(y1 + depth)} ${f(x1)} ${f(y1)}C${f(x0 + (x1 - x0) * 0.75)} ${f(y1 + depth * 1.3)} ${f(x0 + (x1 - x0) * 0.25)} ${f(y + depth * 1.3)} ${f(x0)} ${f(y)}Z" fill="${INK}" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>`;

function signSound(name: SignName): SoundNote[] | null {
  const level = DYNAMICS[name];
  if (level) return melody(MOTIF, 0.4, 0, level);
  const ramp = (from: number, to: number) => MOTIF.map((t, i) => tone(t, i * 0.4, 0.4, from + ((to - from) * i) / (MOTIF.length - 1)));
  const steps = (lengths: readonly number[]) => {
    let at = 0;
    return MOTIF.map((t, i) => {
      const note = tone(t, at, lengths[i]!, 0.75);
      at += lengths[i]!;
      return note;
    });
  };
  switch (name) {
    case 'crescendo': return ramp(0.12, 1);
    case 'decrescendo': return ramp(1, 0.12);
    case 'ritardando': return steps([0.3, 0.3, 0.33, 0.38, 0.45, 0.55, 0.7, 1.1]);
    case 'accelerando': return steps([0.7, 0.6, 0.5, 0.42, 0.35, 0.29, 0.24, 0.24]);
    case 'staccato': return [2, 3, 4, 5].map((t, i) => tone(t, i * 0.5, 0.12));
    case 'legato': return [2, 3, 4, 5].map((t, i) => tone(t, i * 0.5, 0.62));
    case 'akzent': return [2, 3, 4, 5].map((t, i) => tone(t, i * 0.5, 0.4, 1));
    case 'fermate': return [...melody([2, 3], 0.5), tone(4, 1, 2.2)];
    case 'haltebogen': return [tone(4, 0, 2.4)];
    case 'wiederholung': return [...melody([5, 4, 3], 0.45), ...melody([5, 4, 3], 0.45, 1.6)];
    default: return null;
  }
}

// ---------------------------------------------------------------- Form, Satz, Naturtöne

const FORM_PARTS: readonly [word: string, label: string, color: string][] = [
  ['a', 'A', '#4c8dd6'], ['b', 'B', '#e8912d'], ['c', 'C', '#58a55c'], ['d', 'D', '#b36ad1'], ['astrich', 'A′', '#86b4ea'], ['bstrich', 'B′', '#f2bb7c'],
  ['strophe', 'Strophe', '#4c8dd6'], ['refrain', 'Refrain', '#e8912d'], ['intro', 'Intro', '#8a9099'], ['bridge', 'Bridge', '#58a55c'], ['outro', 'Outro', '#8a9099'], ['solo', 'Solo', '#b36ad1'], ['tutti', 'Tutti', '#e8912d'],
];
const FORM_MOTIFS: readonly (readonly number[])[] = [[0, 2, 4, 2], [5, 4, 3, 1], [7, 6, 7, 4], [2, 1.9, 1, 0.9], [0, 2, 5, 4], [5, 4, 3, 3], [0, 1, 2, 4], [7, 5, 4, 7], [0, 4, 0, 4], [3, 5, 8, 6], [4, 2, 1, 0], [7, 8, 9, 11], [0, 4, 7, 4]];

const SATZ: readonly { name: string; voices: readonly [Voice, Voice] }[] = [
  { name: 'homofon', voices: [[[4, [2, 4, 7]], [4, [3, 5, 7]], [2, [1, 4, 6]], [4, [2, 4, 7]], [4, [1, 4, 6]], [2, [2, 4, 7]]], [[4, [-7]], [4, [-4]], [2, [-3]], [4, [-7]], [4, [-3]], [2, [-7]]]] },
  { name: 'polyfon', voices: [[[4, [4]], [4, [5]], [4, [4]], [4, [2]], [2, [7]], [4, [6]], [4, [7]], [1, [7]]], [[-1, []], [4, [-3]], [4, [-2]], [4, [-3]], [4, [-5]], [1, [-7]]]] },
  { name: 'melodie', voices: [[[4, [4]], [4, [5]], [4, [4]], [4, [2]], [4, [3]], [4, [1]], [2, [0]]], [[2, [-7, -5, -3]], [2, [-7, -5, -3]], [2, [-8, -6, -3]], [2, [-7, -5, -3]]]] },
];
const SATZ_ALT = ['alle Stimmen bewegen sich im gleichen Rhythmus', 'die untere Stimme setzt später ein und bewegt sich selbstständig', 'oben eine bewegte Stimme, unten lange Akkorde'];

const HARMONICS = [-14, -7, -3, 0, 2, 4, 5.9, 7, 8, 9, 10.1, 11];
const harmonicVoices = (n: number): [Voice, Voice] => [
  HARMONICS.slice(0, n).map((t) => (t >= 0 ? [1, [t]] : [1, []])),
  HARMONICS.slice(0, n).map((t) => (t < 0 ? [1, [t]] : [1, []])),
];

// ---------------------------------------------------------------- Klaviatur

const WHITE_SEMITONE = [0, 2, 4, 5, 7, 9, 11];
/** Oktavbereich der Tasten: mindestens zwei Oktaven ab c', tiefer oder höher, wenn eine Markierung es braucht (höchstens drei). */
function keyRange(tones: readonly number[]): [number, number] | null {
  const midis = tones.map(midiOf);
  const low = Math.min(60, ...midis.map((m) => Math.floor(m / 12) * 12));
  const high = Math.max(low + 24, ...midis.map((m) => (m % 12 === 0 && m > low ? m : Math.floor(m / 12) * 12 + 12)));
  return high - low <= 36 ? [low, high] : null;
}
function drawKeys(tones: readonly number[], names: boolean): { w: number; h: number; body: string } {
  const [low, high] = keyRange(tones)!;
  const marked = new Set(tones.map(midiOf));
  const [kw, kh, bw, bh] = [16, 74, 10, 46];
  let white = '';
  let black = '';
  let i = 0;
  // Feste Farben: Tasten bleiben auch im dunklen Aussehen weiß und schwarz.
  for (let m = low; m <= high; m++) {
    const x = 4 + i * kw;
    if (WHITE_SEMITONE.includes(m % 12)) {
      white += `<rect x="${x}" y="4" width="${kw}" height="${kh}" rx="1.5" fill="${marked.has(m) ? ACCENT : '#ffffff'}" stroke="#1f2328" stroke-width="1"/>`;
      if (names) white += `<text x="${x + kw / 2}" y="${kh - 3}" font-size="8" text-anchor="middle" fill="#1f2328" font-family="system-ui, sans-serif">${tonName(WHITE_SEMITONE.indexOf(m % 12))}</text>`;
      i++;
    } else black += `<rect x="${x - bw / 2}" y="4" width="${bw}" height="${bh}" rx="1" fill="${marked.has(m) ? ACCENT : '#1f2328'}" stroke="#1f2328" stroke-width="1"/>`;
  }
  return { w: 8 + i * kw, h: kh + 8, body: white + black };
}
const keyText = (ton: number, low: number): string => {
  const m = midiOf(ton);
  const inOctave = m % 12;
  const octave = Math.floor((m - low) / 12) + 1;
  if (WHITE_SEMITONE.includes(inOctave)) return `${WHITE_SEMITONE.indexOf(inOctave) + 1}. weiße Taste der ${octave}. Oktave`;
  return `${[1, 3, 6, 8, 10].indexOf(inOctave) + 1}. schwarze Taste der ${octave}. Oktave`;
};
const keyDef = (names: boolean): Pick<MusicFigureDef, 'min' | 'max' | 'check' | 'draw' | 'alt' | 'sound'> => ({
  min: 0,
  max: 12,
  check: (a) => {
    a.forEach(needTon);
    need(keyRange(a) !== null, 'Die Klaviatur reicht über höchstens drei Oktaven');
  },
  draw: (a) => drawKeys(a, names),
  alt: (a) => `Klaviatur${names ? ' mit Tastennamen' : ''}, ${a.length ? `markiert: ${a.map((t) => keyText(t, keyRange(a)![0])).join('; ')}` : 'keine Taste markiert'}`,
  sound: (a) => (a.length ? (a.length === 1 ? melody(a, 1) : broken(a)) : null),
});

// ---------------------------------------------------------------- Quintenzirkel

const NO_MARK = 99;
function drawCircle(marked: number, hidden: number): { w: number; h: number; body: string } {
  const sheet = new Sheet();
  const [ro, rm, ri, c] = [92, 62, 32, 0];
  const at = (r: number, k: number): [number, number] => [c + r * Math.sin((k * Math.PI) / 6), c - r * Math.cos((k * Math.PI) / 6)];
  const index = ((marked % 12) + 12) % 12;
  for (let k = 0; k < 12; k++) {
    const here = marked !== NO_MARK && k === index;
    const [a, b] = [k - 0.5, k + 0.5];
    const wedge = (r0: number, r1: number) => `M${at(r1, a).map(f).join(' ')}A${r1} ${r1} 0 0 1 ${at(r1, b).map(f).join(' ')}L${at(r0, b).map(f).join(' ')}A${r0} ${r0} 0 0 0 ${at(r0, a).map(f).join(' ')}Z`;
    if (here) sheet.add(`<path d="${wedge(ri, ro)}" fill="${ACCENT}" fill-opacity="0.3"/>`);
    sheet.path(wedge(ri, rm) + wedge(rm, ro), 1.2);
    const n = k <= 6 ? k : k - 12;
    const signatures = k === 6 ? [6, -6] : [n];
    const label = (minor: boolean) => signatures.map((s) => {
      const name = tonName(tonicOf(s, minor)!);
      return minor ? name : name.charAt(0).toUpperCase() + name.slice(1);
    }).join('/');
    const put = (r: number, text: string, size: number, hide: boolean) => {
      const [x, y] = at(r, k);
      const s = hide ? 19 : size;
      sheet.text(x, y + s * 0.35, hide ? '?' : text, s, ' font-weight="700"');
    };
    put((ro + rm) / 2, label(false), k === 6 ? 10.5 : 15, here && hidden === 1);
    put((rm + ri) / 2, label(true), k === 6 ? 8.5 : 12.5, here && hidden === 2);
    const [x, y] = at(ro + 13, k);
    if (here && hidden === 3) sheet.text(x, y + 6, '?', 19, ` font-weight="700" fill="${ACCENT}"`);
    else if (n === 0) sheet.text(x, y + 4, '0', 11);
    else {
      // unten treffen sich sechs Kreuze und sechs Bes
      for (const [dx, sign] of k === 6 ? [[-11, 1], [11, -1]] : [[0, Math.sign(n)]]) {
        sheet.text(x + dx! - 4, y + 4, String(Math.abs(n)), 11);
        drawAccidental(sheet, sign!, x + dx! + 6, y, 4.4);
      }
    }
  }
  return sheet.done(8);
}

// ---------------------------------------------------------------- Katalog

const CLEF_WORDS = { violin: 1, violinschluessel: 1, bass: 2, bassschluessel: 2 };
const SCALE_WORDS: Readonly<Record<string, number>> = { ...Object.fromEntries(SCALE_KINDS.map((k, i) => [k, i + 1])), pentatonik: 5 };
const CHORD_WORDS: Readonly<Record<string, number>> = { ...Object.fromEntries(CHORD_KINDS.map((k, i) => [k, i + 1])), sept: 5 };
const chordClef = (tones: readonly number[], clef: number | undefined): Clef => (clef as Clef | undefined) ?? autoClef(tones);
const chordOf = ([root, kind, inversion = 0]: number[]) => chordTones(root!, CHORD_KINDS[kind! - 1]!, inversion);
const BARE: Pick<MusicFigureDef, 'draw'> = {
  draw: () => ({
    w: 120,
    h: 64,
    body:
      `<path d="M34 24h12l16-13v42l-16-13h-12z" fill="${INK}"/>` +
      [10, 18, 26].map((r) => `<path d="M${f(66 + r * 0.35)} ${f(32 - r * 0.72)}A${r} ${r} 0 0 1 ${f(66 + r * 0.35)} ${f(32 + r * 0.72)}" fill="none" stroke="${ACCENT}" stroke-width="3.2" stroke-linecap="round"/>`).join(''),
  }),
};

const BASE_FIGURES: Readonly<Record<string, MusicFigureDef>> = {
  noten: {
    label: 'Noten im System',
    usage: 'noten(schluessel; ton1; ton2; …) – 1 bis 12 Viertelnoten nacheinander; Schlüssel violin oder bass, Töne wie c1, fis1, b0, es2 (Ziffer = Oktave: 0 klein, 1 eingestrichen)',
    min: 2,
    max: 13,
    vocab: CLEF_WORDS,
    check: ([clef, ...tones]) => {
      needClef(clef!);
      tones.forEach(needTon);
      checkRange(tones, clef as Clef);
    },
    draw: ([clef, ...tones]) => drawTones(clef as Clef, tones.map((t) => [t])),
    alt: ([clef, ...tones]) => `Notensystem mit ${CLEF_NAME[clef as Clef]}, ${tones.length === 1 ? 'eine Note' : `${tones.length} Noten`}: ${placesText(tones, clef as Clef)}`,
    sound: ([, ...tones]) => melody(tones, tones.length === 1 ? 1.2 : 0.55),
  },
  wert: {
    label: 'Notenwert',
    usage: 'wert(name) – ein Noten- oder Pausenzeichen: ganze, halbe, viertel, achtel, sechzehntel, punktierteviertel, viertelpause, achtelpause …',
    min: 1,
    max: 1,
    check: ([v]) => need(noteValue(v!) !== null && Math.abs(v!) !== 12, `„${v}“ ist kein Notenwert (Beispiele: viertel, punktiertehalbe, achtelpause)`),
    draw: ([v]) => {
      const sheet = new Sheet();
      const value = noteValue(v!)!;
      if (value.rest) {
        // Pausen mit Notenlinien, sonst sind ganze und halbe Pause nicht zu unterscheiden
        for (let i = 0; i < 5; i++) sheet.line(-5 * S, (i - 2) * S, 5 * S, (i - 2) * S, 0.9);
        drawRest(sheet, 0, 0, v!);
      } else {
        const staff = Object.create(Staff.prototype) as Staff;
        Object.assign(staff, { sheet, clef: 1, top: 0, left: 0, x: 0 });
        staff.chord(0, [4], v!);
      }
      sheet.mark(-5 * S, 0, 5 * S, 0);
      return sheet.done();
    },
    alt: ([v]) => valueShape(v!),
    sound: ([v]) => (v! > 0 ? [tone(5, 0, noteValue(v!)!.ticks * TICK_SECONDS)] : null),
  },
  takt: {
    label: 'Rhythmus',
    usage: 'takt(zaehler; nenner; wert1; wert2; …) – bis 24 Werte auf einer Linie mit Taktstrichen und Balken; Werte wie viertel, achtelpause, punktierteviertel, triolenachtel, luecke („?“, füllt den Rest des Takts); Zähler negativ: Taktangabe ausgeblendet; Zähler 0: ohne Takte',
    min: 3,
    max: 26,
    check: ([z, n, ...values]) => {
      intIn(z!, -16, 16, 'Zähler');
      need([2, 4, 8, 16].includes(n!), `Der Nenner ist 2, 4, 8 oder 16, nicht ${n}`);
      for (const v of values) need(v === 0 || noteValue(v) !== null, `„${v}“ ist kein Notenwert`);
      const bars = splitBars(values, Math.abs(z!) || 4, n!, z !== 0);
      if (typeof bars === 'string') throw new MathError(bars);
    },
    draw: (a) => drawRhythm(a.slice(2), rhythmOptions(a)),
    alt: ([z, n, ...values]) => {
      const bars = splitBars(values, Math.abs(z!) || 4, n!, z !== 0) as Exclude<ReturnType<typeof splitBars>, string>;
      const list = bars.map((b, i) => `${z ? `Takt ${i + 1}: ` : ''}${b.map((e) => valueShape(e.value)).join('; ')}`).join('. ');
      return `Rhythmus${z! > 0 ? ` im ${z}/${n}-Takt` : z! < 0 ? ' ohne Taktangabe' : ''}. ${list}`;
    },
    sound: rhythmSound,
  },
  tonleiter: {
    label: 'Tonleiter',
    usage: 'tonleiter(grundton; art; schluessel; marke) – art: dur, moll, harmonisch, melodisch, durpentatonik, mollpentatonik, blues, chromatisch, ganzton; Schlüssel wahlweise (Vorgabe violin); marke 1 zeigt Bögen an den Halbtonschritten',
    min: 2,
    max: 4,
    vocab: { ...CLEF_WORDS, ...SCALE_WORDS },
    check: ([t, kind, clef = 1, mark = 0]) => {
      needTon(t!);
      intIn(kind!, 1, SCALE_KINDS.length, 'Art der Tonleiter');
      needClef(clef);
      intIn(mark, 0, 1, 'Marke');
      const tones = scaleTones(t!, SCALE_KINDS[kind! - 1]!, true);
      need(tones !== null, 'Diese Tonleiter bräuchte Dreifachvorzeichen');
      checkRange(tones!, clef as Clef);
    },
    draw: ([t, kind, clef = 1, mark = 0]) => {
      const tones = scaleTones(t!, SCALE_KINDS[kind! - 1]!, true)!;
      const arcs = mark ? tones.slice(1).flatMap((b, i) => (Math.abs(midiOf(b) - midiOf(tones[i]!)) === 1 ? [i] : [])) : [];
      return drawTones(clef as Clef, tones.map((x) => [x]), { arcs });
    },
    alt: ([t, kind, clef = 1, mark = 0]) => `Tonleiter im ${CLEF_NAME[clef as Clef]}: ${placesText(scaleTones(t!, SCALE_KINDS[kind! - 1]!, true)!, clef as Clef)}${mark ? '; Halbtonschritte mit Bögen markiert' : ''}`,
    sound: ([t, kind]) => melody(scaleTones(t!, SCALE_KINDS[kind! - 1]!, true)!, 0.42),
  },
  intervall: {
    label: 'Intervall',
    usage: 'intervall(ton1; ton2; lage; schluessel) – zwei Töne; lage: nacheinander (Vorgabe) oder zusammen; Schlüssel wahlweise',
    min: 2,
    max: 4,
    vocab: { ...CLEF_WORDS, nacheinander: 0, zusammen: 1 },
    check: ([a, b, mode = 0, clef]) => {
      needTon(a!);
      needTon(b!);
      need(intervalBetween(a!, b!) !== null, 'Dieses Intervall hat keinen Namen');
      intIn(mode, 0, 1, 'Lage');
      if (clef !== undefined) needClef(clef);
      checkRange([a!, b!], chordClef([a!, b!], clef));
    },
    draw: ([a, b, mode = 0, clef]) => {
      const c = chordClef([a!, b!], clef);
      const same = splitTon(a!)!.step === splitTon(b!)!.step;
      return drawTones(c, mode === 1 && !same ? [[a!, b!].sort((x, y) => x - y)] : [[a!], [b!]], { value: 2 });
    },
    alt: ([a, b, mode = 0, clef]) => {
      const c = chordClef([a!, b!], clef);
      return `Zwei Noten ${mode === 1 ? 'übereinander' : 'nacheinander'} im ${CLEF_NAME[c]}: ${placesText([a!, b!], c)}`;
    },
    sound: ([a, b, mode = 0]) => (mode === 1 ? together([a!, b!], 0, 2) : [...melody([a!, b!], 0.75), ...together([a!, b!], 1.65, 1.6)]),
  },
  akkord: {
    label: 'Akkord',
    usage: 'akkord(grundton; art; umkehrung; schluessel) – art: dur, moll, vermindert, uebermaessig, septakkord, majorseptakkord, mollseptakkord; Umkehrung 0 (Vorgabe) bis 2, bei Septakkorden bis 3',
    min: 2,
    max: 4,
    vocab: { ...CLEF_WORDS, ...CHORD_WORDS },
    check: (a) => {
      const [root, kind, inversion = 0, clef] = a;
      needTon(root!);
      intIn(kind!, 1, CHORD_KINDS.length, 'Art des Akkords');
      intIn(inversion, 0, chordSize(CHORD_KINDS[kind! - 1]!) - 1, 'Umkehrung');
      if (clef !== undefined) needClef(clef);
      const tones = chordOf(a);
      need(tones !== null, 'Dieser Akkord bräuchte Dreifachvorzeichen');
      checkRange(tones!, chordClef(tones!, clef));
    },
    draw: (a) => drawTones(chordClef(chordOf(a)!, a[3]), [chordOf(a)!], { value: 1 }),
    alt: (a) => {
      const tones = chordOf(a)!;
      const c = chordClef(tones, a[3]);
      return `Akkord aus ${tones.length === 3 ? 'drei' : 'vier'} Noten übereinander im ${CLEF_NAME[c]}: ${placesText(tones, c)}`;
    },
    sound: (a) => broken(chordOf(a)!),
  },
  kadenz: {
    label: 'Kadenz',
    usage: 'kadenz(grundton; art; beschriftung) – die vier Akkorde T–S–D–T; art dur (Vorgabe) oder moll; beschriftung: ohne (Vorgabe), stufen (I IV V I) oder funktionen (T S D T)',
    min: 1,
    max: 3,
    vocab: { dur: 1, moll: 2, ohne: 0, stufen: 1, funktionen: 2 },
    check: ([t, kind = 1, labels = 0]) => {
      needTon(t!);
      intIn(kind, 1, 2, 'Tongeschlecht');
      intIn(labels, 0, 2, 'Beschriftung');
      const chords = cadence(t!, kind === 2);
      need(chords !== null, 'Diese Kadenz bräuchte Dreifachvorzeichen');
      checkRange(chords!.flatMap((c) => c.tones), 1);
    },
    draw: ([t, kind = 1, labels = 0]) => {
      const chords = cadence(t!, kind === 2)!;
      return drawTones(1, chords.map((c) => c.tones), { value: 2, ...(labels ? { labels: chords.map((c) => (labels === 1 ? degreeName(c.degree)! : functionLetter(c.degree, kind === 2)!)) } : {}) });
    },
    alt: ([t, kind = 1]) => `Vier Dreiklänge nacheinander im Violinschlüssel: ${cadence(t!, kind === 2)!.map((c, i) => `${i + 1}. Akkord ${placesText(c.tones, 1)}`).join('. ')}`,
    sound: ([t, kind = 1]) => cadence(t!, kind === 2)!.flatMap((c, i, all) => together([makeTon(splitTon(c.root)!.step - (splitTon(c.root)!.step > 3 ? 14 : 7), splitTon(c.root)!.acc), ...c.tones], i * 0.95, i === all.length - 1 ? 1.8 : 0.92, 0.6)),
  },
  tonart: {
    label: 'Vorzeichen einer Tonart',
    usage: 'tonart(vorzeichen; schluessel) – Schlüssel mit Vorzeichen am Zeilenanfang: 1 bis 7 Kreuze, −1 bis −7 Bes, 0 ohne; Schlüssel wahlweise',
    min: 1,
    max: 2,
    vocab: CLEF_WORDS,
    check: ([n, clef = 1]) => {
      intIn(n!, -7, 7, 'Zahl der Vorzeichen');
      needClef(clef);
    },
    draw: ([n, clef = 1]) => {
      const sheet = new Sheet();
      const staff = new Staff(sheet, clef as Clef, 0, 0, n);
      staff.lines(Math.max(staff.x + 1.5 * S, 11 * S));
      return sheet.done();
    },
    alt: ([n, clef = 1]) => `${CLEF_NAME[clef as Clef]} mit ${n === 0 ? 'keinen Vorzeichen' : `${Math.abs(n!)} ${n! > 0 ? (n === 1 ? 'Kreuz' : 'Kreuzen') : n === -1 ? 'Be' : 'Bes'} am Zeilenanfang`}`,
    sound: () => null,
  },
  klaviatur: { label: 'Klaviatur', usage: 'klaviatur(ton1; ton2; …) – zwei Oktaven ab c1 (weiter, wenn nötig), genannte Töne orange markiert; ohne Töne keine Markierung', ...keyDef(false) },
  klaviaturnamen: { label: 'Klaviatur mit Tastennamen', usage: 'klaviaturnamen(ton1; …) – wie klaviatur, mit den Namen auf den weißen Tasten', ...keyDef(true) },
  quintenzirkel: {
    label: 'Quintenzirkel',
    usage: 'quintenzirkel(markiert; verdeckt) – Dur außen, Moll innen; markiert −6 (Bes) bis 6 (Kreuze) oder ohne; verdeckt: nichts (Vorgabe), durname, mollname oder anzahl zeigt dort „?“',
    min: 0,
    max: 2,
    vocab: { ohne: NO_MARK, nichts: 0, durname: 1, mollname: 2, anzahl: 3 },
    check: ([m = NO_MARK, hidden = 0]) => {
      if (m !== NO_MARK) intIn(m, -6, 6, 'Markierte Stelle');
      intIn(hidden, 0, 3, 'Verdeckt');
      need(hidden === 0 || m !== NO_MARK, 'Verdecken geht nur an einer markierten Stelle');
    },
    draw: ([m = NO_MARK, hidden = 0]) => drawCircle(m, hidden),
    alt: ([m = NO_MARK, hidden = 0]) => `Quintenzirkel mit Durtonarten außen und Molltonarten innen${m === NO_MARK ? '' : `, markiert ist die Stelle ${m === 0 ? 'ganz oben' : `${Math.abs(m)} Schritte ${m > 0 ? 'im' : 'gegen den'} Uhrzeigersinn`}`}${hidden ? `, dort fehlt ${['', 'der Name der Durtonart', 'der Name der Molltonart', 'die Zahl der Vorzeichen'][hidden]}` : ''}`,
    sound: ([m = NO_MARK]) => (m === NO_MARK ? null : broken(chordTones(tonicOf(m)!, 'dur')!)),
  },
  zeichen: {
    label: 'Musikzeichen',
    usage: `zeichen(name) – ein einzelnes Zeichen: ${SIGNS.map(([n]) => n).join(', ')}`,
    min: 1,
    max: 1,
    vocab: SIGN_WORDS,
    check: ([n]) => intIn(n!, 1, SIGNS.length, 'Nummer des Zeichens'),
    draw: ([n]) => drawSign(signOf(n!)),
    alt: ([n]) => `Musikzeichen: ${SIGNS[n! - 1]![1]}`,
    sound: ([n]) => signSound(signOf(n!)),
  },
  tempo: {
    label: 'Tempo',
    usage: 'tempo(schlaege) – Tempoangabe „Viertel = 40 bis 208“ mit einem Motiv in diesem Tempo',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 40, 208, 'Schläge je Minute'),
    draw: ([n]) => {
      const sheet = new Sheet();
      const staff = Object.create(Staff.prototype) as Staff;
      Object.assign(staff, { sheet, clef: 1, top: 0, left: 0, x: 0 });
      staff.chord(0, [2]);
      sheet.text(6.2 * S, 4.3 * S, `= ${n}`, 3.2 * S, ' font-weight="700"');
      return sheet.done();
    },
    alt: ([n]) => `Tempoangabe: Viertelnote gleich ${n} Schläge je Minute`,
    sound: ([n]) => melody(MOTIF, 60 / n!),
  },
  form: {
    label: 'Formteile',
    usage: 'form(teil1; teil2; …) – 2 bis 12 Blöcke: a, b, c, d, astrich, bstrich oder strophe, refrain, intro, bridge, outro, solo, tutti; jeder Teil klingt mit eigenem Motiv',
    min: 2,
    max: 12,
    vocab: Object.fromEntries(FORM_PARTS.map(([w], i) => [w, i + 1])),
    check: (a) => a.forEach((p) => intIn(p, 1, FORM_PARTS.length, 'Formteil')),
    draw: (a) => {
      const wide = a.some((p) => p > 6);
      const [w, h] = [wide ? 58 : 34, 34];
      const perRow = wide ? 6 : 12;
      let s = '';
      a.forEach((p, i) => {
        const [, label, color] = FORM_PARTS[p - 1]!;
        const x = 4 + (i % perRow) * (w + 4);
        const y = 4 + Math.floor(i / perRow) * (h + 6);
        s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${color}" stroke="${INK}" stroke-width="1"/><text x="${x + w / 2}" y="${y + h / 2 + (wide ? 4 : 6)}" font-size="${wide ? 11.5 : 17}" font-weight="700" text-anchor="middle" fill="#14181d" font-family="system-ui, sans-serif">${label}</text>`;
      });
      return { w: 4 + Math.min(a.length, perRow) * (w + 4), h: 8 + Math.ceil(a.length / perRow) * (h + 6) - 6, body: s };
    },
    alt: (a) => `Ablauf in ${a.length} Teilen: ${a.map((p) => FORM_PARTS[p - 1]![1]).join(', ')}`,
    sound: (a) => a.flatMap((p, i) => melody(FORM_MOTIFS[p - 1]!, 0.28, i * 1.4)),
  },
  satz: {
    label: 'Satzweise',
    usage: 'satz(art) – zwei Systeme mit einem kurzen Beispiel: homofon, polyfon oder melodie (Melodie mit Begleitung)',
    min: 1,
    max: 1,
    vocab: Object.fromEntries(SATZ.map((s, i) => [s.name, i + 1])),
    check: ([k]) => intIn(k!, 1, SATZ.length, 'Satzweise'),
    draw: ([k]) => drawGrand(SATZ[k! - 1]!.voices, 192, undefined, [4, 4]),
    alt: ([k]) => `Zwei Notensysteme übereinander: ${SATZ_ALT[k! - 1]}`,
    sound: ([k]) => [...voiceSound(SATZ[k! - 1]!.voices[0], 0.75), ...voiceSound(SATZ[k! - 1]!.voices[1], k === 3 ? 0.45 : 0.65)],
  },
  naturton: {
    label: 'Naturtonreihe',
    usage: 'naturton(anzahl) – die ersten 2 bis 12 Naturtöne über dem großen C, nummeriert',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 2, 12, 'Anzahl der Naturtöne'),
    draw: ([n]) => {
      const [upper, lower] = harmonicVoices(n!);
      const sheet = new Sheet();
      const staves = [new Staff(sheet, 1, 0, 0), new Staff(sheet, 2, 9.5 * S, 0)] as const;
      let x = staves[0].x + S;
      upper.forEach(([, tones], i) => {
        const [staff, own] = tones.length ? [staves[0], tones] : [staves[1], lower[i]![1]];
        x += accidentalWidth(own);
        staff.chord(x + 0.8 * S, own, 1);
        sheet.text(x + 0.8 * S, staves[1].top + 9 * S, String(i + 1), 1.7 * S, ' font-weight="700"');
        x += 3.4 * S;
      });
      for (const s of staves) s.lines(x);
      sheet.line(0, 0, 0, 13.5 * S, 1.3);
      return sheet.done();
    },
    alt: ([n]) => `Naturtonreihe über dem großen C: ${n} nummerierte Töne, die Abstände werden nach oben kleiner`,
    // reine Vielfache der Grundfrequenz, nicht gleichstufig gestimmt
    sound: ([n]) => Array.from({ length: n! }, (_, i) => ({ frequency: frequencyOfMidi(36) * (i + 1), start: i * 0.55, duration: 0.8, strength: 0.7 })),
  },
};

const WRAPPED = Object.keys(BASE_FIGURES);
const innerOf = (a: readonly number[]): { name: string; def: MusicFigureDef; args: number[] } | null => {
  const name = WRAPPED[a[0]! - 1];
  return name ? { name, def: BASE_FIGURES[name]!, args: a.slice(1) } : null;
};
function checkInner(a: number[], audible: boolean): void {
  const inner = innerOf(a);
  need(inner !== null, `hoeren(…) und stumm(…) brauchen eine Musikfigur, z. B. hoeren(intervall(c1; g1)); möglich sind ${WRAPPED.join(', ')}`);
  const { name, def, args } = inner!;
  need(args.length >= def.min && args.length <= def.max, `${def.label}: ${def.usage}`);
  def.check(args);
  if (audible) need(def.sound(args) !== null, `${name}: Dieses Bild hat keinen Ton`);
}
const WRAP_WORDS = Object.fromEntries(WRAPPED.map((n, i) => [n, i + 1]));

export const MUSIC_FIGURES: Readonly<Record<string, MusicFigureDef>> = {
  ...BASE_FIGURES,
  hoeren: {
    label: 'Hörbeispiel',
    usage: 'hoeren(figur(…)) – nur Ton, kein Notenbild: z. B. hoeren(intervall(c1; g1)) oder hoeren(akkord(d1; moll))',
    min: 2,
    max: 27,
    vocab: WRAP_WORDS,
    check: (a) => checkInner(a, true),
    draw: BARE.draw,
    alt: () => 'Hörbeispiel',
    sound: (a) => innerOf(a)!.def.sound(innerOf(a)!.args),
  },
  stumm: {
    label: 'Notenbild ohne Ton',
    usage: 'stumm(figur(…)) – nur das Bild, ohne Abspielknopf: z. B. stumm(akkord(d1; moll))',
    min: 1,
    max: 27,
    vocab: WRAP_WORDS,
    check: (a) => checkInner(a, false),
    draw: (a) => innerOf(a)!.def.draw(innerOf(a)!.args),
    alt: (a) => innerOf(a)!.def.alt(innerOf(a)!.args),
    sound: () => null,
  },
};

export const isMusicFigureName = (name: string): boolean => Object.prototype.hasOwnProperty.call(MUSIC_FIGURES, name);

// ---------------------------------------------------------------- Wörter in Aufrufen

const GENERAL_WORDS: Readonly<Record<string, number>> = VALUE_WORDS;

function wordValue(figure: string, inner: string | undefined, index: number, word: string): number | null {
  const own = MUSIC_FIGURES[figure]?.vocab;
  const wrapped = figure === 'hoeren' || figure === 'stumm';
  if (wrapped && index === 0) return own![word] ?? null;
  const words = wrapped ? inner && MUSIC_FIGURES[inner]?.vocab : own;
  if (words && Object.prototype.hasOwnProperty.call(words, word)) return words[word]!;
  if (Object.prototype.hasOwnProperty.call(GENERAL_WORDS, word)) return GENERAL_WORDS[word]!;
  return parseTonId(word);
}

const asWord = (s: string): string => s.trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** `hoeren(intervall(a; b))` → `hoeren(intervall; a; b)`; alles andere bleibt. */
export function flattenMusicCall(call: string): string {
  const m = /^(\s*(?:figur:)?\s*(?:hoeren|hören|stumm))\s*\(\s*([a-zäöüß]+)\s*\(([\s\S]*)\)\s*\)(\s*)$/i.exec(call);
  return m ? `${m[1]}(${m[2]}${m[3]!.trim() ? `; ${m[3]}` : ''})${m[4]}` : call;
}

/**
 * Ersetzt in den Werten einer Musikfigur die Wörter durch Zahlen (`violin` → 1, `fis1` → 3.1); Unbekanntes und alles aus `keep` (Variablen
 * einer Vorlage) bleibt stehen. Ein Wort darf auch in einem Ausdruck stehen: `tonplus(c1; i)`.
 */
export function musicArgs(figure: string, args: readonly string[], keep: ReadonlySet<string> = new Set()): string[] {
  const inner = figure === 'hoeren' || figure === 'stumm' ? asWord(args[0] ?? '') : undefined;
  return args.map((arg, index) =>
    arg.replace(/[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_]*(?!\s*\()(?![A-Za-z0-9ÄÖÜäöüß_])/g, (word) => {
      if (keep.has(word)) return word;
      const value = wordValue(figure, inner, index, asWord(word));
      if (value === null) return word;
      return value < 0 && word !== arg.trim() ? `(${value})` : String(value);
    }),
  );
}

/** Der Klang einer Figur aus geprüften Werten; null, wenn sie keinen hat. */
export const musicSound = (name: string, args: readonly number[]): SoundNote[] | null => (isMusicFigureName(name) ? MUSIC_FIGURES[name]!.sound([...args]) : null);

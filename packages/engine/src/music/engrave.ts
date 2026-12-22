/*
 * Notensatz (#2006): setzt Töne, Akkorde und Rhythmen aus den Zeichen in `glyphs.ts` als SVG. Koordinaten in Pixeln, `S` ist der Abstand
 * zweier Notenlinien. Alles in `currentColor`; Schrift nur als feste Ziffern und Beschriftungen aus dem Code, nie fremder Text.
 */
import { GLYPHS, type GlyphName } from './glyphs';
import { noteValue, signatureTones, splitTon } from './theory';

export const S = 8;
const INK = 'currentColor';
export const ACCENT = '#e8590c';

export const f = (x: number): string => String(Math.round(x * 100) / 100 + 0);

export type Clef = 1 | 2;

/** Stufe der Mittellinie: h' im Violinschlüssel, d im Bassschlüssel. */
const MIDDLE: Readonly<Record<Clef, number>> = { 1: 6, 2: -6 };
/** Tiefste und höchste Stufe, die noch lesbar ins System passt (bis vier Hilfslinien). */
export const CLEF_RANGE: Readonly<Record<Clef, readonly [number, number]>> = { 1: [-5, 18], 2: [-18, 5] };

/** Zeichnung mit gemessener Höhe: sammelt SVG-Teile und den Rahmen. */
export class Sheet {
  private parts: string[] = [];
  private box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

  /** Nimmt eine Fläche in den Rahmen auf. */
  mark(x0: number, y0: number, x1 = x0, y1 = y0): void {
    this.box = { x0: Math.min(this.box.x0, x0), y0: Math.min(this.box.y0, y0), x1: Math.max(this.box.x1, x1), y1: Math.max(this.box.y1, y1) };
  }
  add(svg: string): void {
    this.parts.push(svg);
  }
  glyph(name: GlyphName, x: number, y: number, box: readonly [number, number, number, number], scale = S, flip = false, color = INK): void {
    this.add(`<path transform="translate(${f(x)} ${f(y)}) scale(${f(scale)}${flip ? ` ${f(-scale)}` : ''})" d="${GLYPHS[name]}" fill="${color}"/>`);
    const [x0, y0, x1, y1] = box;
    this.mark(x + x0 * scale, y + (flip ? -y1 : y0) * scale, x + x1 * scale, y + (flip ? -y0 : y1) * scale);
  }
  line(x1: number, y1: number, x2: number, y2: number, width: number, extra = ''): void {
    this.add(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"${extra.includes('stroke=') ? '' : ` stroke="${INK}"`} stroke-width="${f(width)}"${extra}/>`);
    this.mark(Math.min(x1, x2), Math.min(y1, y2) - width / 2, Math.max(x1, x2), Math.max(y1, y2) + width / 2);
  }
  path(d: string, width: number, extra = ''): void {
    this.add(`<path d="${d}" fill="none"${extra.includes('stroke=') ? '' : ` stroke="${INK}"`} stroke-width="${f(width)}"${extra}/>`);
  }
  poly(points: readonly (readonly [number, number])[], color = INK): void {
    this.add(`<polygon points="${points.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')}" fill="${color}"/>`);
    for (const [x, y] of points) this.mark(x, y);
  }
  text(x: number, y: number, text: string, size: number, extra = '', serif = false): void {
    const family = serif ? "'Times New Roman', 'Liberation Serif', 'Noto Serif', serif" : 'system-ui, sans-serif';
    this.add(`<text x="${f(x)}" y="${f(y)}" font-size="${f(size)}" text-anchor="middle"${extra.includes('fill=') ? '' : ` fill="${INK}"`} font-family="${family}"${extra}>${text}</text>`);
    const half = (text.length * size * 0.6) / 2;
    this.mark(x - half, y - size * 0.8, x + half, y + size * 0.25);
  }
  /** Fertige Zeichnung mit Rand, an den Ursprung geschoben. */
  done(margin = 5): { w: number; h: number; body: string } {
    const { x0, y0, x1, y1 } = this.box;
    return { w: Math.ceil(x1 - x0 + 2 * margin), h: Math.ceil(y1 - y0 + 2 * margin), body: `<g transform="translate(${f(margin - x0)} ${f(margin - y0)})">${this.parts.join('')}</g>` };
  }
}

/** Rahmen der Zeichen in Linienabständen (für Höhe und Breite des Bildes). */
const BOX = {
  violinschluessel: [-1.45, -4.4, 1.15, 2.7],
  bassschluessel: [-1.2, -1.05, 1.75, 2.45],
  head: [-0.66, -0.52, 0.66, 0.52],
  headWhole: [-0.86, -0.5, 0.86, 0.5],
  kreuz: [-0.5, -1.45, 0.5, 1.45],
  be: [-0.42, -1.75, 0.5, 0.75],
  aufloesung: [-0.35, -1.4, 0.35, 1.4],
  doppelkreuz: [-0.5, -0.5, 0.5, 0.5],
  flag: [0, 0, 1.12, 3.25],
  flagShort: [0, 0, 1.08, 2.3],
  rest: [-0.65, -1.5, 0.65, 1.55],
} as const;

/** Vorzeichen (−2 bis 2, dazu 0 als Auflösungszeichen) mit rechtem Rand bei `right`; liefert die Breite in Pixeln. */
export function drawAccidental(sheet: Sheet, acc: number, right: number, y: number, scale = S): number {
  if (acc === 2) {
    sheet.glyph('doppelkreuz', right - 0.5 * scale, y, BOX.doppelkreuz, scale);
    return scale;
  }
  if (acc === 1) {
    sheet.glyph('kreuz', right - 0.48 * scale, y, BOX.kreuz, scale);
    return 0.96 * scale;
  }
  if (acc === 0) {
    sheet.glyph('aufloesung', right - 0.33 * scale, y, BOX.aufloesung, scale);
    return 0.66 * scale;
  }
  sheet.glyph('be', right - 0.48 * scale, y, BOX.be, scale);
  if (acc === -2) sheet.glyph('be', right - 1.3 * scale, y, BOX.be, scale);
  return (acc === -2 ? 1.72 : 0.9) * scale;
}

/** Fünf Notenlinien mit Schlüssel und Vorzeichen; danach Noten ab `x`. `top` ist die oberste Linie. */
export class Staff {
  /** Hier beginnt das nächste Zeichen. */
  x: number;

  constructor(
    readonly sheet: Sheet,
    readonly clef: Clef,
    readonly top = 0,
    readonly left = 0,
    signature = 0,
  ) {
    if (clef === 1) sheet.glyph('violinschluessel', left + 2.0 * S, top + 3 * S, BOX.violinschluessel);
    else sheet.glyph('bassschluessel', left + 1.7 * S, top + 1 * S, BOX.bassschluessel);
    this.x = left + 4 * S;
    for (const ton of signatureTones(signature)) {
      const { step, acc } = splitTon(ton)!;
      drawAccidental(sheet, acc, this.x + 0.96 * S, this.y(step - (clef === 2 ? 14 : 0)));
      this.x += 1.15 * S;
    }
    if (signature) this.x += 0.6 * S;
  }

  y(step: number): number {
    return this.top + 2 * S - ((step - MIDDLE[this.clef]) * S) / 2;
  }

  /** Linien bis `right`, mit Schlussstrich; zuletzt aufrufen. */
  lines(right: number, end: 'none' | 'bar' | 'final' = 'none'): void {
    for (let i = 0; i < 5; i++) this.sheet.line(this.left, this.top + i * S, right, this.top + i * S, 0.9);
    if (end !== 'none') this.bar(right, end === 'final');
  }
  bar(x: number, final = false): void {
    if (final) {
      this.sheet.line(x - 0.75 * S, this.top - 0.45, x - 0.75 * S, this.top + 4 * S + 0.45, 1.2);
      this.sheet.line(x - 0.22 * S, this.top - 0.45, x - 0.22 * S, this.top + 4 * S + 0.45, 0.45 * S);
    } else this.sheet.line(x - 0.6, this.top - 0.45, x - 0.6, this.top + 4 * S + 0.45, 1.3);
  }

  /**
   * Eine Note oder ein Akkord mit Kopf der ersten Note bei `cx`; Vorzeichen stehen links davor (Platz: `accidentalWidth`). `shown`: welche
   * Vorzeichen gezeichnet werden (undefined: keines). Liefert die Lage des Halses.
   */
  chord(cx: number, tones: readonly number[], value = 4, shown: readonly (number | undefined)[] = tones.map((t) => splitTon(t)!.acc || undefined)): { up: boolean; stemX: number; stemY: number } {
    const v = noteValue(value)!;
    const notes = tones.map((t, i) => ({ step: splitTon(t)!.step, acc: shown[i], shift: 0 })).sort((a, b) => a.step - b.step);
    const pos = (step: number) => step - MIDDLE[this.clef];
    const [low, high] = [notes[0]!, notes[notes.length - 1]!];
    // Hals nach oben, wenn die äußerste Note unter der Mittellinie weiter weg ist; auf der Mittellinie nach unten.
    const up = Math.abs(Math.min(0, pos(low.step))) > Math.max(0, pos(high.step));
    // Sekunden: der Kopf auf der „falschen“ Halsseite rückt zur Seite.
    const right = up || v.base === 1;
    const order = right ? notes : [...notes].reverse();
    order.forEach((note, i) => {
      const before = order[i - 1];
      if (before && Math.abs(before.step - note.step) <= 1 && before.shift === 0) note.shift = right ? 1 : -1;
    });
    const headW = v.base === 1 ? 1.72 * S : 1.22 * S;
    for (const note of notes) {
      const x = cx + note.shift * headW;
      const y = this.y(note.step);
      // Hilfslinien
      const p = pos(note.step);
      for (let l = 6; l <= Math.abs(p); l += 2) {
        const ly = this.y(MIDDLE[this.clef] + Math.sign(p) * l);
        this.sheet.line(x - headW / 2 - 0.42 * S, ly, x + headW / 2 + 0.42 * S, ly, 1.1);
      }
      if (v.base === 1) this.sheet.glyph('kopfGanze', x, y, BOX.headWhole);
      else this.sheet.glyph(v.base === 2 ? 'kopfHalbe' : 'kopf', x, y, BOX.head);
      if (v.dotted) dot(this.sheet, cx + headW / 2 + (v.base >= 8 && up ? 1.1 : 0.55) * S + (right && notes.some((k) => k.shift > 0) ? headW : 0), p % 2 === 0 ? y - S / 2 : y);
    }
    // Vorzeichen: von oben nach unten, enge Nachbarn in der nächsten Spalte weiter links
    const base = cx - headW / 2 - 0.28 * S + (notes.some((k) => k.shift < 0) ? -headW : 0);
    const columns: number[] = [];
    for (const note of [...notes].reverse()) {
      if (note.acc === undefined) continue;
      let c = columns.findIndex((last) => last - note.step >= 6);
      if (c < 0) c = columns.length;
      columns[c] = note.step;
      drawAccidental(this.sheet, note.acc, base - c * 1.12 * S, this.y(note.step));
    }
    const stemX = up ? cx + headW / 2 - 0.65 : cx - headW / 2 + 0.65;
    const far = up ? this.y(high.step) - 3.5 * S : this.y(low.step) + 3.5 * S;
    // Hälse von Noten mit Hilfslinien reichen bis zur Mittellinie
    const mid = this.y(MIDDLE[this.clef]);
    const stemY = up ? Math.min(far, mid) : Math.max(far, mid);
    if (v.base > 1) {
      this.sheet.line(stemX, up ? this.y(low.step) - 0.15 * S : this.y(high.step) + 0.15 * S, stemX, stemY, 1.2);
      if (v.base >= 8) drawFlags(this.sheet, stemX, stemY, v.base, up);
    }
    return { up, stemX, stemY };
  }
}

/** Breite der Vorzeichen vor einem Akkord. */
export function accidentalWidth(tones: readonly number[]): number {
  const accs = tones.map((t) => splitTon(t)!.acc).filter((a) => a !== 0);
  return accs.length ? (Math.min(accs.length, 3) * 1.12 + (accs.some((a) => a === -2) ? 0.8 : 0) + 0.1) * S : 0;
}

export const dot = (sheet: Sheet, x: number, y: number, r = 0.21): void => {
  sheet.add(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * S)}" fill="${INK}"/>`);
  sheet.mark(x - r * S, y - r * S, x + r * S, y + r * S);
};

function drawFlags(sheet: Sheet, x: number, y: number, base: number, up: boolean): void {
  if (base === 8) sheet.glyph('faehnchen', x - 0.4, y, BOX.flag, S, !up);
  else for (const level of [0, 0.88]) sheet.glyph('faehnchenKurz', x - 0.4, y + (up ? 1 : -1) * level * S, BOX.flagShort, S, !up);
}

/** Pausenzeichen; `mid` ist die mittlere Linie (bei ganzer und halber Pause mit eigener kurzer Linie, wenn `ownLine`). */
export function drawRest(sheet: Sheet, x: number, mid: number, value: number, ownLine = false): void {
  const v = noteValue(value)!;
  if (v.base <= 2) {
    // Die ganze Pause hängt an der vierten Linie, die halbe liegt auf der dritten; auf einer einzelnen Linie hängt bzw. liegt sie dort.
    const line = v.base === 1 && !ownLine ? mid - S : mid;
    sheet.add(`<rect x="${f(x - 0.62 * S)}" y="${f(v.base === 1 ? line : line - 0.55 * S)}" width="${f(1.24 * S)}" height="${f(0.55 * S)}" fill="${INK}"/>`);
    if (ownLine) sheet.line(x - 1.2 * S, line, x + 1.2 * S, line, 1.1);
    sheet.mark(x - 1.2 * S, line - 0.6 * S, x + 1.2 * S, line + 0.6 * S);
  } else if (v.base === 4) sheet.glyph('pauseViertel', x, mid, BOX.rest);
  else sheet.glyph(v.base === 8 ? 'pauseAchtel' : 'pauseSechzehntel', x, mid, v.base === 8 ? [-0.65, -0.8, 0.6, 1.05] : [-0.8, -0.8, 0.7, 2.05]);
  if (v.dotted) dot(sheet, x + 1.05 * S, mid - S / 2);
}

/** Taktangabe, die beiden Ziffern übereinander um `mid`. */
export function drawTime(sheet: Sheet, x: number, mid: number, beats: number, unit: number, gap = 0): void {
  const size = 2.85 * S;
  const extra = ` font-weight="700" style="font-variant-numeric: lining-nums"`;
  sheet.text(x, mid - (0.06 + gap) * S, String(beats), size, extra, true);
  sheet.text(x, mid + (1.95 + gap) * S, String(unit), size, extra, true);
}

// ---------------------------------------------------------------- Rhythmuszeile

export interface RhythmOptions {
  beats: number;
  unit: number;
  /** Taktangabe zeigen. */
  showTime: boolean;
  /** Taktstriche setzen (sonst nur eine Folge von Werten). */
  bars: boolean;
}

export interface RhythmEvent {
  /** Notenwert-Code; 0 = Lücke. */
  value: number;
  ticks: number;
  /** Beginn seit Anfang der Zeile. */
  start: number;
}

/** Teilt Werte in Takte; eine Lücke (0) füllt den Rest ihres Takts. Eine Meldung, wenn ein Wert über den Taktstrich ragt. */
export function splitBars(values: readonly number[], beats: number, unit: number, bars: boolean): RhythmEvent[][] | string {
  const barTicks = bars ? (192 * beats) / unit : Infinity;
  const out: RhythmEvent[][] = [[]];
  let filled = 0;
  let start = 0;
  for (const value of values) {
    if (filled === barTicks) {
      out.push([]);
      filled = 0;
    }
    const ticks = value === 0 ? (bars ? barTicks - filled : 48) : noteValue(value)!.ticks;
    if (filled + ticks > barTicks) return `Takt ${out.length} ist länger als ${beats}/${unit}`;
    out[out.length - 1]!.push({ value, ticks, start });
    filled += ticks;
    start += ticks;
  }
  return out;
}

const eventWidth = (e: RhythmEvent): number => (e.value === 0 ? 3.6 : 2.3 + 0.62 * Math.log2(e.ticks / 12)) * S;
/** Länge einer Schlagzeit für die Balken: punktierte Viertel in 6/8, 9/8, 12/8, ganzer Takt in 3/8, sonst Viertel. */
export const beatTicks = (beats: number, unit: number): number => (unit === 8 && beats % 3 === 0 ? 72 : 48);

/** Zeichnet eine Rhythmuszeile auf einer Linie; lange Folgen brechen am Taktstrich um. */
export function drawRhythm(values: readonly number[], options: RhythmOptions): { w: number; h: number; body: string } {
  const sheet = new Sheet();
  const bars = splitBars(values, options.beats, options.unit, options.bars);
  if (typeof bars === 'string') throw new RangeError(bars);
  const barTicks = (192 * options.beats) / options.unit;
  const maxWidth = 46 * S;
  const rows: RhythmEvent[][][] = [[]];
  let width = 0;
  for (const bar of bars) {
    const w = bar.reduce((sum, e) => sum + eventWidth(e), 1.6 * S);
    if (width > 0 && width + w > maxWidth) {
      rows.push([]);
      width = 0;
    }
    rows[rows.length - 1]!.push(bar);
    width += w;
  }
  rows.forEach((row, r) => {
    const y = r * 7.5 * S;
    let x = 0.8 * S;
    if (options.showTime) {
      if (r === 0) drawTime(sheet, x + (options.beats > 9 ? 1.4 : 0.9) * S, y, options.beats, options.unit, 0.3);
      x += (options.beats > 9 ? 3.6 : 2.6) * S;
    }
    row.forEach((bar, b) => {
      x += 0.8 * S;
      const placed = bar.map((e) => {
        const cx = x + 0.7 * S;
        x += eventWidth(e);
        return { ...e, cx };
      });
      drawBarNotes(sheet, placed, y, beatTicks(options.beats, options.unit));
      if (!options.bars) return;
      const full = bar.reduce((sum, e) => sum + e.ticks, 0) === barTicks;
      const last = r === rows.length - 1 && b === row.length - 1;
      x += 0.1 * S;
      if (full && last) {
        sheet.line(x, y - 2 * S, x, y + 2 * S, 1.2);
        sheet.line(x + 0.55 * S, y - 2 * S, x + 0.55 * S, y + 2 * S, 0.45 * S);
        x += 0.75 * S;
      } else if (full) sheet.line(x, y - 2 * S, x, y + 2 * S, 1.3);
    });
    sheet.line(0, y, x, y, 0.9);
  });
  sheet.mark(0, -4 * S);
  return sheet.done();
}

function drawBarNotes(sheet: Sheet, events: readonly (RhythmEvent & { cx: number })[], y: number, beat: number): void {
  const stemTop = y - 3.6 * S;
  const barStart = events[0]?.start ?? 0;
  const stemOf = (cx: number) => cx + 0.61 * S - 0.65;
  // Balkengruppen: aufeinanderfolgende Fähnchennoten innerhalb einer Schlagzeit; Triolen zu dritt
  const groups: (RhythmEvent & { cx: number })[][] = [];
  let current: (RhythmEvent & { cx: number })[] = [];
  const flush = () => {
    if (current.length) groups.push(current);
    current = [];
  };
  for (const e of events) {
    const v = e.value === 0 ? null : noteValue(e.value)!;
    if (!v || v.rest || v.base < 8) {
      flush();
      continue;
    }
    const slot = (t: RhythmEvent) => Math.floor((t.start - barStart) / beat);
    const first = current[0];
    if (first && (slot(first) !== slot(e) || noteValue(first.value)!.triplet !== v.triplet || (v.triplet && current.length === 3))) flush();
    current.push(e);
  }
  flush();
  const beamed = new Set(groups.filter((g) => g.length > 1).flat());
  for (const e of events) {
    if (e.value === 0) {
      sheet.add(`<rect x="${f(e.cx - 0.9 * S)}" y="${f(y - 2.6 * S)}" width="${f(2.6 * S)}" height="${f(3.6 * S)}" rx="4" fill="none" stroke="${ACCENT}" stroke-width="1.6" stroke-dasharray="4 3"/>`);
      sheet.text(e.cx + 0.4 * S, y - 0.1 * S, '?', 2 * S, ` font-weight="700" fill="${ACCENT}"`);
      continue;
    }
    const v = noteValue(e.value)!;
    if (v.rest) {
      drawRest(sheet, e.cx, y, e.value, v.base <= 2);
      continue;
    }
    sheet.glyph(v.base === 1 ? 'kopfGanze' : v.base === 2 ? 'kopfHalbe' : 'kopf', e.cx, y, v.base === 1 ? BOX.headWhole : BOX.head);
    if (v.dotted) dot(sheet, e.cx + (v.base >= 8 && !beamed.has(e) ? 1.8 : 1.25) * S, y - S / 2);
    if (v.base > 1) sheet.line(stemOf(e.cx), y - 0.15 * S, stemOf(e.cx), stemTop, 1.2);
    if (v.base >= 8 && !beamed.has(e)) drawFlags(sheet, stemOf(e.cx), stemTop, v.base, true);
  }
  for (const g of groups) {
    const [a, z] = [stemOf(g[0]!.cx) - 0.6, stemOf(g[g.length - 1]!.cx) + 0.6];
    if (g.length > 1) {
      const beam = (x0: number, x1: number, level: number) => sheet.poly([[x0, stemTop + level * 0.78 * S], [x1, stemTop + level * 0.78 * S], [x1, stemTop + level * 0.78 * S + 0.5 * S], [x0, stemTop + level * 0.78 * S + 0.5 * S]]);
      beam(a, z, 0);
      const short = (i: number) => g[i] !== undefined && noteValue(g[i]!.value)!.base === 16;
      g.forEach((e, i) => {
        if (!short(i)) return;
        const x = stemOf(e.cx);
        if (short(i + 1)) beam(x - 0.6, stemOf(g[i + 1]!.cx) + 0.6, 1);
        else if (!short(i - 1)) beam(i === 0 ? x - 0.6 : x - 1.1 * S, i === 0 ? x + 1.1 * S : x + 0.6, 1);
      });
    }
    if (noteValue(g[0]!.value)!.triplet) sheet.text((a + z) / 2, stemTop - 0.5 * S, '3', 1.7 * S, ' font-weight="700" font-style="italic"', true);
  }
}

/*
 * Erzeugte Bilder für Aufgabenvorlagen (#1190): Eine Vorlage nennt im Feld „Bild“ eine Zeichnung mit Ausdrücken, z. B. `uhr(h; m)` oder
 * `zehnerfeld(a)`. Beim Würfeln werden die Ausdrücke ausgerechnet; die Aufgabe trägt dann einen kurzen Code wie `figur:uhr(3; 45)` im
 * Bildfeld der Frage. Spiele reichen ihn wie jedes andere Bild weiter, `figureSvg` zeichnet daraus ein SVG (nur aus Zahlen, ohne fremden
 * Text, darum gefahrlos direkt einzusetzen), `figureAlt` beschreibt es für Bildschirmleser. Für Anki und den Karteikasten gibt es denselben
 * Inhalt als Mediendatei `figur-uhr-3-45.svg` (`figureFileName`, `figureFromFileName`).
 *
 * Farben: Linien und Schrift in `currentColor` (passt zu hell und dunkel), gefüllte Plättchen in einem festen Orange.
 */
import { MAP_FIGURES } from '../geo/maps';
import { CHEM_FIGURES } from '../chem/chemFigures';
import { GEO_FIGURES } from './geoFigures';
import { PHYSICS_FIGURES } from './physicsFigures';
import { ZONE_FIGURES } from './zoneBoards';
import { flattenMusicCall, isMusicFigureName, MUSIC_FIGURES, musicArgs, musicSound, type SoundNote } from '../music/figures';
import { MathError } from './rational';

export interface Figure {
  name: string;
  args: number[];
}

interface FigureDef {
  /** Anzeigename für Hilfe und Fehlermeldungen. */
  label: string;
  /** Beschreibung der Argumente für die Hilfe. */
  usage: string;
  min: number;
  max: number;
  /** Wirft `MathError`, wenn die Werte nicht passen. */
  check: (a: number[]) => void;
  draw: (a: number[]) => { w: number; h: number; body: string };
  alt: (a: number[]) => string;
  /** Braucht nachgeladene Daten (Karten, #2006): lädt sie; null, wenn schon alles da ist. */
  prepare?: (a: number[]) => Promise<void> | null;
  /** Kennungen statt Zahlen im Aufruf (`karte(europa; FR)`): übersetzt sie in Zahlen und zurück; `read` wirft `MathError`. */
  words?: { read: (parts: readonly string[]) => number[]; write: (a: readonly number[]) => string[] };
}

const ACCENT = '#e8590c';
const INK = 'currentColor';

const de = (x: number): string => {
  const r = Math.round(x * 1000) / 1000;
  return String(r).replace('-', '−').replace('.', ',');
};
const fmt = (x: number): string => String(Math.round(x * 100) / 100);
const int = (x: number) => Number.isInteger(x);
const need = (ok: boolean, msg: string) => {
  if (!ok) throw new MathError(msg);
};
const intIn = (x: number, lo: number, hi: number, what: string) => need(int(x) && x >= lo && x <= hi, `${what} muss eine ganze Zahl von ${lo} bis ${hi} sein, nicht ${de(x)}`);

const circle = (cx: number, cy: number, r: number, filled: boolean) =>
  filled ? `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="${ACCENT}"/>` : `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="1"/>`;
/** Linie; eine Farbe in `extra` (` stroke="…"`) ersetzt die Standardfarbe (kein Attribut doppelt, sonst ist das SVG ungültig). */
const line = (x1: number, y1: number, x2: number, y2: number, width = 1.5, extra = '') =>
  `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}"${/\sstroke=/.test(extra) ? '' : ` stroke="${INK}"`} stroke-width="${width}" stroke-linecap="round"${extra}/>`;
/** Text; eine Farbe in `extra` (` fill="…"`) ersetzt die Standardfarbe. */
const text = (x: number, y: number, s: string, size = 10, anchor = 'middle', extra = '') =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}" text-anchor="${anchor}"${/\sfill=/.test(extra) ? '' : ` fill="${INK}"`} font-family="system-ui, sans-serif"${extra}>${s}</text>`;
const rect = (x: number, y: number, w: number, h: number, extra = '') => `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"${extra}/>`;

/** Zehnerfeld-Raster (5 × 2) ab (x, y), `n` Plättchen gefüllt, Zelle `c` groß. */
function tenFrame(x: number, y: number, n: number, c = 20): string {
  let s = rect(x, y, 5 * c, 2 * c, ` fill="none" stroke="${INK}" stroke-width="1.5"`);
  for (let i = 1; i < 5; i++) s += line(x + i * c, y, x + i * c, y + 2 * c, i === 5 ? 2 : 1);
  s += line(x, y + c, x + 5 * c, y + c, 1);
  for (let i = 0; i < 10; i++) s += circle(x + ((i % 5) + 0.5) * c, y + (Math.floor(i / 5) + 0.5) * c, c * 0.36, i < n);
  return s;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

/** Euro-Scheine und -Münzen in Cent, größte zuerst. */
const MONEY = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
const moneyLabel = (c: number) => (c >= 100 ? `${c / 100} €` : `${c} ct`);
function moneyPieces(euro: number): number[] {
  let rest = Math.round(euro * 100);
  const out: number[] = [];
  for (const v of MONEY) while (rest >= v) {
    out.push(v);
    rest -= v;
  }
  return out;
}

/** Schöne Schrittweite für eine Achse bis `max` (1, 2, 5, 10, 20, 50 …). */
function niceStep(max: number): number {
  const raw = max / 5;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  for (const f of [1, 2, 5, 10]) if (f * p >= raw) return f * p;
  return 10 * p;
}

const FIGURES: Record<string, FigureDef> = {
  zehnerfeld: {
    label: 'Zehnerfeld',
    usage: 'zehnerfeld(anzahl) – 0 bis 10 Plättchen',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 0, 10, 'Anzahl'),
    draw: ([n]) => ({ w: 110, h: 50, body: tenFrame(5, 5, n!) }),
    alt: ([n]) => `Zehnerfeld mit ${n} Plättchen`,
  },
  zwanzigerfeld: {
    label: 'Zwanzigerfeld',
    usage: 'zwanzigerfeld(anzahl) – 0 bis 20 Plättchen, das obere Feld zuerst',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 0, 20, 'Anzahl'),
    draw: ([n]) => ({ w: 110, h: 100, body: tenFrame(5, 5, Math.min(10, n!)) + tenFrame(5, 55, Math.max(0, n! - 10)) }),
    alt: ([n]) => `Zwanzigerfeld mit ${n} Plättchen`,
  },
  hunderterfeld: {
    label: 'Hunderterfeld',
    usage: 'hunderterfeld(anzahl) – 0 bis 100 Punkte, zeilenweise',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 0, 100, 'Anzahl'),
    draw: ([n]) => {
      let s = '';
      const pos = (i: number) => 8 + i * 15 + (i >= 5 ? 6 : 0);
      for (let i = 0; i < 100; i++) s += circle(pos(i % 10), pos(Math.floor(i / 10)), 5.5, i < n!);
      return { w: 166, h: 166, body: s };
    },
    alt: ([n]) => `Hunderterfeld mit ${n} gefüllten Punkten`,
  },
  wuerfel: {
    label: 'Würfelbild',
    usage: 'wuerfel(a; b; …) – 1 bis 4 Würfel mit je 1 bis 6 Augen',
    min: 1,
    max: 4,
    check: (a) => a.forEach((x) => intIn(x, 1, 6, 'Augenzahl')),
    draw: (a) => {
      let s = '';
      a.forEach((n, k) => {
        const x = 5 + k * 60;
        s += rect(x, 5, 50, 50, ` rx="8" fill="none" stroke="${INK}" stroke-width="2"`);
        for (const [i, j] of PIPS[n]!) s += `<circle cx="${x + 12 + i * 13}" cy="${17 + j * 13}" r="5" fill="${INK}"/>`;
      });
      return { w: 60 * a.length, h: 60, body: s };
    },
    alt: (a) => (a.length === 1 ? `Würfel mit ${a[0]} Augen` : `${a.length} Würfel mit ${a.join(', ')} Augen`),
  },
  uhr: {
    label: 'Uhr',
    usage: 'uhr(stunde; minute) – Zeigeruhr, Stunde 0 bis 23, Minute 0 bis 59',
    min: 2,
    max: 2,
    check: ([h, m]) => {
      intIn(h!, 0, 23, 'Stunde');
      intIn(m!, 0, 59, 'Minute');
    },
    draw: ([h, m]) => {
      const c = 60;
      let s = `<circle cx="${c}" cy="${c}" r="55" fill="none" stroke="${INK}" stroke-width="2.5"/>`;
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30;
        const r1 = i % 5 === 0 ? 47 : 51;
        s += line(c + Math.sin(a) * r1, c - Math.cos(a) * r1, c + Math.sin(a) * 54, c - Math.cos(a) * 54, i % 5 === 0 ? 2 : 0.8);
      }
      for (let i = 1; i <= 12; i++) {
        const a = (i * Math.PI) / 6;
        s += text(c + Math.sin(a) * 38, c - Math.cos(a) * 38 + 4, String(i), 11);
      }
      const hourAngle = (((h! % 12) + m! / 60) * Math.PI) / 6;
      const minAngle = (m! * Math.PI) / 30;
      s += line(c, c, c + Math.sin(hourAngle) * 27, c - Math.cos(hourAngle) * 27, 5);
      s += `<line x1="${c}" y1="${c}" x2="${fmt(c + Math.sin(minAngle) * 44)}" y2="${fmt(c - Math.cos(minAngle) * 44)}" stroke="${ACCENT}" stroke-width="3" stroke-linecap="round"/>`;
      s += `<circle cx="${c}" cy="${c}" r="3.5" fill="${INK}"/>`;
      return { w: 120, h: 120, body: s };
    },
    alt: ([h, m]) => `Zeigeruhr: kleiner Zeiger bei ${(h! % 12) || 12}, großer Zeiger bei Minute ${m}`,
  },
  geld: {
    label: 'Geld',
    usage: 'geld(betrag) – Betrag in Euro (0,01 bis 1000), als Scheine und Münzen mit möglichst wenigen Stücken',
    min: 1,
    max: 1,
    check: ([b]) => {
      need(b! > 0 && b! <= 1000 && Math.abs(b! * 100 - Math.round(b! * 100)) < 1e-9, `Betrag muss zwischen 0,01 und 1000 € liegen und auf Cent genau sein, nicht ${de(b!)}`);
      need(moneyPieces(b!).length <= 16, `Zu viele Scheine und Münzen für ${de(b!)} €`);
    },
    draw: ([b]) => {
      const pieces = moneyPieces(b!);
      let s = '';
      let x = 4;
      let y = 4;
      let rowH = 0;
      const width = 300;
      for (const v of pieces) {
        const note = v >= 500;
        const w = note ? 66 : v >= 100 ? 34 : v >= 10 ? 30 : 26;
        const h = note ? 36 : w;
        if (x + w > width) {
          x = 4;
          y += rowH + 6;
          rowH = 0;
        }
        if (note) s += rect(x, y, w, h, ` rx="4" fill="${INK}" fill-opacity="0.08" stroke="${INK}" stroke-width="1.5"`) + text(x + w / 2, y + h / 2 + 4, moneyLabel(v), 12, 'middle', ' font-weight="700"');
        else s += `<circle cx="${fmt(x + w / 2)}" cy="${fmt(y + h / 2)}" r="${fmt(w / 2 - 1)}" fill="${v >= 10 && v < 100 ? '#e0b000' : v >= 100 ? '#c9c9c9' : '#c06a2b'}" fill-opacity="0.55" stroke="${INK}" stroke-width="1.2"/>` + text(x + w / 2, y + h / 2 + 3.5, moneyLabel(v), v >= 100 ? 10 : 8.5, 'middle', ' font-weight="700"');
        x += w + 6;
        rowH = Math.max(rowH, h);
      }
      return { w: width + 4, h: y + rowH + 4, body: s };
    },
    alt: ([b]) => {
      const counts = new Map<number, number>();
      for (const v of moneyPieces(b!)) counts.set(v, (counts.get(v) ?? 0) + 1);
      return `Geld: ${[...counts].map(([v, k]) => `${k} × ${moneyLabel(v).replace('.', ',')}`).join(', ')}`;
    },
  },
  zahlenstrahl: {
    label: 'Zahlenstrahl',
    usage: 'zahlenstrahl(von; bis; schritt; markiert) – Pfeil mit „?“ an der markierten Stelle',
    min: 4,
    max: 4,
    check: ([von, bis, step, x]) => {
      need(bis! > von!, 'Beim Zahlenstrahl muss „bis“ größer als „von“ sein');
      need(step! > 0 && (bis! - von!) / step! <= 50 && Math.abs((bis! - von!) / step! - Math.round((bis! - von!) / step!)) < 1e-9, 'Der Schritt muss den Zahlenstrahl in höchstens 50 gleiche Teile teilen');
      need(x! >= von! && x! <= bis!, 'Die markierte Zahl muss auf dem Zahlenstrahl liegen');
    },
    draw: ([von, bis, step, x]) => {
      const n = Math.round((bis! - von!) / step!);
      const left = 16;
      const len = 288;
      const px = (v: number) => left + ((v - von!) / (bis! - von!)) * len;
      let s = line(left - 6, 40, left + len + 10, 40, 1.8) + `<path d="M${left + len + 14} 40 l-8 -4 v8 z" fill="${INK}"/>`;
      const labelEvery = n <= 10 ? 1 : n % 10 === 0 ? n / 10 : n % 5 === 0 ? n / 5 : n;
      for (let i = 0; i <= n; i++) {
        const v = von! + i * step!;
        const big = i % labelEvery === 0 || i === n;
        s += line(px(v), big ? 32 : 35, px(v), big ? 48 : 45, big ? 1.6 : 1);
        if (big) s += text(px(v), 62, de(v), 10);
      }
      s += `<path d="M${fmt(px(x!))} 30 l-5 -9 h10 z" fill="${ACCENT}"/>` + text(px(x!), 16, '?', 13, 'middle', ` font-weight="700" fill="${ACCENT}"`);
      return { w: 330, h: 70, body: s };
    },
    alt: ([von, bis]) => `Zahlenstrahl von ${de(von!)} bis ${de(bis!)} mit einer markierten Stelle`,
  },
  saeulen: {
    label: 'Säulendiagramm',
    usage: 'saeulen(w1; w2; …) – 1 bis 8 Säulen A, B, C …, Werte ab 0',
    min: 1,
    max: 8,
    check: (a) => a.forEach((w) => need(w >= 0 && w <= 1_000_000, `Säulenwerte müssen zwischen 0 und 1 000 000 liegen, nicht ${de(w)}`)),
    draw: (a) => {
      const max = Math.max(...a, 1);
      const step = niceStep(max);
      const top = Math.ceil(max / step) * step;
      const x0 = 40;
      const y0 = 130;
      const hgt = 115;
      const bw = 26;
      const gap = 12;
      const width = x0 + a.length * (bw + gap) + 8;
      let s = '';
      for (let v = 0; v <= top + 1e-9; v += step) {
        const y = y0 - (v / top) * hgt;
        s += line(x0, y, width - 4, y, 0.6, ' stroke-opacity="0.35"') + text(x0 - 5, y + 3.5, de(v), 9, 'end');
      }
      s += line(x0, y0, x0, y0 - hgt - 4, 1.5) + line(x0, y0, width - 4, y0, 1.5);
      a.forEach((w, i) => {
        const x = x0 + gap / 2 + i * (bw + gap);
        const h = (w / top) * hgt;
        s += rect(x, y0 - h, bw, h, ` fill="${ACCENT}" fill-opacity="0.85"`) + text(x + bw / 2, y0 + 13, String.fromCharCode(65 + i), 10);
      });
      return { w: width, h: 142, body: s };
    },
    alt: (a) => `Säulendiagramm: ${a.map((w, i) => `${String.fromCharCode(65 + i)} ${de(w)}`).join(', ')}`,
  },
  strichliste: {
    label: 'Strichliste',
    usage: 'strichliste(anzahl) – 0 bis 60 Striche in Fünferbündeln',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 0, 60, 'Anzahl'),
    draw: ([n]) => {
      let s = '';
      const groups = Math.ceil(n! / 5);
      const perRow = 6;
      for (let g = 0; g < groups; g++) {
        const x = 6 + (g % perRow) * 46;
        const y = 6 + Math.floor(g / perRow) * 40;
        const k = Math.min(5, n! - g * 5);
        for (let i = 0; i < Math.min(4, k); i++) s += line(x + i * 8, y, x + i * 8 + 1, y + 28, 2);
        if (k === 5) s += line(x - 5, y + 22, x + 30, y + 6, 2);
      }
      return { w: Math.max(40, 6 + Math.min(groups, perRow) * 46), h: 12 + Math.max(1, Math.ceil(groups / perRow)) * 40 - 8, body: s };
    },
    alt: ([n]) => `Strichliste mit ${n} Strichen`,
  },
  winkel: {
    label: 'Winkel',
    usage: 'winkel(grad) – Winkel von 1° bis 359° mit Bogen',
    min: 1,
    max: 1,
    check: ([g]) => need(g! > 0 && g! < 360, `Winkel muss zwischen 0° und 360° liegen, nicht ${de(g!)}`),
    draw: ([g]) => {
      const c = 80;
      const r = 70;
      const a = (g! * Math.PI) / 180;
      const ex = c + Math.cos(a) * r;
      const ey = c - Math.sin(a) * r;
      const ar = 22;
      const large = g! > 180 ? 1 : 0;
      let s = line(c, c, c + r, c, 2.2) + line(c, c, ex, ey, 2.2);
      s += `<path d="M${c + ar} ${c} A${ar} ${ar} 0 ${large} 0 ${fmt(c + Math.cos(a) * ar)} ${fmt(c - Math.sin(a) * ar)}" fill="none" stroke="${ACCENT}" stroke-width="2"/>`;
      s += `<circle cx="${c}" cy="${c}" r="2.5" fill="${INK}"/>`;
      return { w: 160, h: 160, body: s };
    },
    alt: () => 'Winkel zwischen zwei Schenkeln mit Bogen',
  },
  rechteck: {
    label: 'Rechteck mit Maßen',
    usage: 'rechteck(a; b) – Rechteck mit den Seitenlängen a (unten) und b (rechts), maßstäblich',
    min: 2,
    max: 2,
    check: ([a, b]) => need(a! > 0 && b! > 0 && a! / b! <= 12 && b! / a! <= 12, 'Seitenlängen müssen positiv sein und dürfen sich höchstens um das Zwölffache unterscheiden'),
    draw: ([a, b]) => {
      const scale = Math.min(200 / a!, 110 / b!);
      const w = a! * scale;
      const h = b! * scale;
      let s = rect(10, 10, w, h, ` fill="${ACCENT}" fill-opacity="0.15" stroke="${INK}" stroke-width="2"`);
      s += text(10 + w / 2, 10 + h + 16, de(a!), 12) + text(10 + w + 8, 10 + h / 2 + 4, de(b!), 12, 'start');
      return { w: w + 50, h: h + 32, body: s };
    },
    alt: ([a, b]) => `Rechteck, Seitenlängen ${de(a!)} und ${de(b!)}`,
  },
  bruchkreis: {
    label: 'Bruchkreis',
    usage: 'bruchkreis(zähler; nenner) – Kreis in nenner gleiche Teile, zähler davon gefärbt',
    min: 2,
    max: 2,
    check: ([z, n]) => {
      intIn(n!, 1, 24, 'Nenner');
      intIn(z!, 0, n!, 'Zähler');
    },
    draw: ([z, n]) => {
      const c = 55;
      const r = 50;
      let s = '';
      for (let i = 0; i < n!; i++) {
        const a1 = (i / n!) * 2 * Math.PI - Math.PI / 2;
        const a2 = ((i + 1) / n!) * 2 * Math.PI - Math.PI / 2;
        const fill = i < z! ? ` fill="${ACCENT}" fill-opacity="0.85"` : ' fill="none"';
        s +=
          n === 1
            ? `<circle cx="${c}" cy="${c}" r="${r}"${fill} stroke="${INK}" stroke-width="1.5"/>`
            : `<path d="M${c} ${c} L${fmt(c + Math.cos(a1) * r)} ${fmt(c + Math.sin(a1) * r)} A${r} ${r} 0 0 1 ${fmt(c + Math.cos(a2) * r)} ${fmt(c + Math.sin(a2) * r)} Z"${fill} stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
      }
      return { w: 110, h: 110, body: s };
    },
    alt: ([z, n]) => `Kreis in ${n} gleiche Teile geteilt, ${z} davon gefärbt`,
  },
  bruchstreifen: {
    label: 'Bruchstreifen',
    usage: 'bruchstreifen(zähler; nenner) – Streifen in nenner gleiche Teile, zähler davon gefärbt',
    min: 2,
    max: 2,
    check: ([z, n]) => {
      intIn(n!, 1, 24, 'Nenner');
      intIn(z!, 0, n!, 'Zähler');
    },
    draw: ([z, n]) => {
      const w = 240 / n!;
      let s = '';
      for (let i = 0; i < n!; i++) s += rect(5 + i * w, 5, w, 30, `${i < z! ? ` fill="${ACCENT}" fill-opacity="0.85"` : ' fill="none"'} stroke="${INK}" stroke-width="1.5"`);
      return { w: 250, h: 40, body: s };
    },
    alt: ([z, n]) => `Streifen in ${n} gleiche Teile geteilt, ${z} davon gefärbt`,
  },
  stellenwerttafel: {
    label: 'Stellenwerttafel mit Plättchen',
    usage: 'stellenwerttafel(zahl) – ganze Zahl bis 9 999 999, je Stelle so viele Plättchen wie die Ziffer',
    min: 1,
    max: 1,
    check: ([z]) => intIn(z!, 0, 9_999_999, 'Zahl'),
    draw: ([z]) => {
      const heads = ['M', 'HT', 'ZT', 'T', 'H', 'Z', 'E'];
      const digits = String(z).padStart(3, '0').split('').map(Number);
      const cols = heads.slice(heads.length - digits.length);
      const cw = 48;
      let s = '';
      cols.forEach((head, i) => {
        const x = 4 + i * cw;
        s += rect(x, 4, cw, 70, ` fill="none" stroke="${INK}" stroke-width="1.2"`) + text(x + cw / 2, 17, head, 10, 'middle', ' font-weight="700"');
        for (let k = 0; k < digits[i]!; k++) s += circle(x + 10 + (k % 3) * 14, 30 + Math.floor(k / 3) * 14, 5.5, true);
      });
      s += line(4, 22, 4 + cols.length * cw, 22, 1.2);
      return { w: 8 + cols.length * cw, h: 78, body: s };
    },
    alt: ([z]) => {
      const heads = ['Millionen', 'Hunderttausender', 'Zehntausender', 'Tausender', 'Hunderter', 'Zehner', 'Einer'];
      const digits = String(z).padStart(3, '0').split('').map(Number);
      const names = heads.slice(heads.length - digits.length);
      return `Stellenwerttafel mit Plättchen: ${digits.map((d, i) => `${names[i]} ${d}`).join(', ')}`;
    },
  },
  wuerfelbau: {
    label: 'Würfelgebäude',
    usage: 'wuerfelbau(spalten; h1; h2; …) – Bauplan zeilenweise von hinten nach vorn, je Feld die Anzahl der Würfel (0 bis 5)',
    min: 2,
    max: 17,
    check: ([cols, ...h]) => {
      intIn(cols!, 1, 4, 'Spalten');
      need(h.length % cols! === 0, 'Die Höhen müssen ein volles Rechteck aus Zeilen mit „spalten“ Feldern ergeben');
      h.forEach((x) => intIn(x, 0, 5, 'Höhe'));
    },
    draw: ([cols, ...h]) => {
      const rows = h.length / cols!;
      const e = 22;
      const dx = e * 0.5;
      const dy = e * 0.35;
      const top = Math.max(1, ...h);
      // Vordere Zeile unten links; jede Zeile weiter hinten rückt um (dx, −dy) nach rechts oben.
      const ox = 6;
      const oy = 6 + top * e + rows * dy;
      // Volle Flächen (keine Durchsicht), damit verdeckte Würfel verdeckt bleiben: Vorderseite, Deckel heller, rechte Seite dunkler.
      const cube = (x: number, y: number) =>
        `<path d="M${fmt(x)} ${fmt(y)} h${e} v${-e} h${-e} Z" fill="#f08a4b" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>` +
        `<path d="M${fmt(x)} ${fmt(y - e)} l${fmt(dx)} ${fmt(-dy)} h${e} l${fmt(-dx)} ${fmt(dy)} Z" fill="#f7c2a0" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>` +
        `<path d="M${fmt(x + e)} ${fmt(y)} v${-e} l${fmt(dx)} ${fmt(-dy)} v${e} Z" fill="#c24a0a" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`;
      let s = '';
      // Hinten zuerst, dann links nach rechts und unten nach oben: Vorderes verdeckt Hinteres.
      for (let r = 0; r < rows; r++) {
        const back = rows - 1 - r;
        for (let c = 0; c < cols!; c++) for (let k = 0; k < h[r * cols! + c]!; k++) s += cube(ox + c * e + back * dx, oy - back * dy - k * e);
      }
      return { w: ox + cols! * e + rows * dx + 6, h: oy + 6, body: s };
    },
    alt: ([cols, ...h]) => {
      const rows = h.length / cols!;
      const lines: string[] = [];
      for (let r = 0; r < rows; r++) lines.push(h.slice(r * cols!, (r + 1) * cols!).join(' '));
      return `Würfelgebäude, Bauplan von hinten nach vorn: ${lines.join(' / ')}`;
    },
  },
  quaderbau: {
    label: 'Quader aus Würfeln',
    usage: 'quaderbau(länge; breite; höhe) – lückenloser Quader aus kleinen Würfeln: Länge 1 bis 4 (nach rechts), Breite 1 bis 4 (nach hinten), Höhe 1 bis 5',
    min: 3,
    max: 3,
    check: ([l, b, h]) => {
      intIn(l!, 1, 4, 'Länge');
      intIn(b!, 1, 4, 'Breite');
      intIn(h!, 1, 5, 'Höhe');
    },
    // Wie `wuerfelbau` mit überall gleicher Höhe.
    draw: ([l, b, h]) => FIGURES.wuerfelbau!.draw([l!, ...Array<number>(l! * b!).fill(h!)]),
    alt: ([l, b, h]) => `Quader aus Würfeln: ${l} Würfel lang, ${b} breit und ${h} hoch`,
  },
  zweigruppen: {
    label: 'Zwei Gruppen von Punkten',
    usage: 'zweigruppen(a; b) – links a ausgefüllte Punkte, rechts b Punkte in anderer Farbe (je 0 bis 10), zum Zusammenfügen und Dazukommen',
    min: 2,
    max: 2,
    check: ([a, b]) => {
      intIn(a!, 0, 10, 'Anzahl links');
      intIn(b!, 0, 10, 'Anzahl rechts');
    },
    draw: ([a, b]) => {
      const group = (x0: number, n: number, color: string) => {
        let g = '';
        for (let i = 0; i < n; i++) g += `<circle cx="${fmt(x0 + 10 + (i % 5) * 20)}" cy="${fmt(15 + Math.floor(i / 5) * 20)}" r="7.5" fill="${color}"/>`;
        return g;
      };
      return { w: 230, h: 50, body: group(5, a!, ACCENT) + group(125, b!, '#1c7ed6') };
    },
    alt: ([a, b]) => `${a} orange Punkte links und ${b} blaue Punkte rechts`,
  },
  bauplan: {
    label: 'Bauplan',
    usage: 'bauplan(spalten; h1; h2; …) – Bauplan als Raster mit Zahlen, zeilenweise von hinten nach vorn',
    min: 2,
    max: 17,
    check: ([cols, ...h]) => {
      intIn(cols!, 1, 4, 'Spalten');
      need(h.length % cols! === 0, 'Die Zahlen müssen ein volles Rechteck aus Zeilen mit „spalten“ Feldern ergeben');
      h.forEach((x) => intIn(x, 0, 9, 'Zahl im Bauplan'));
    },
    draw: ([cols, ...h]) => {
      const rows = h.length / cols!;
      const c = 30;
      let s = '';
      h.forEach((n, i) => {
        const x = 5 + (i % cols!) * c;
        const y = 5 + Math.floor(i / cols!) * c;
        s += rect(x, y, c, c, ` fill="${n ? ACCENT : 'none'}" fill-opacity="0.15" stroke="${INK}" stroke-width="1.5"`) + (n ? text(x + c / 2, y + c / 2 + 5, String(n), 14, 'middle', ' font-weight="700"') : '');
      });
      return { w: 10 + cols! * c, h: 10 + rows * c, body: s };
    },
    alt: ([cols, ...h]) => {
      const rows = h.length / cols!;
      const lines: string[] = [];
      for (let r = 0; r < rows; r++) lines.push(h.slice(r * cols!, (r + 1) * cols!).join(' '));
      return `Bauplan, Zeilen von hinten nach vorn: ${lines.join(' / ')}`;
    },
  },
};

// ---------------------------------------------------------------- Geometrie und Daten (#1341)

const LETTER = (i: number) => String.fromCharCode(65 + i);
/** Farben für Kreis- und Streifendiagramm, gut unterscheidbar. */
const PALETTE = ['#e8590c', '#2a9d8f', '#457b9d', '#e9c46a', '#9b5de5', '#8d99ae'];
const RAD = Math.PI / 180;
/** Punkt auf einem Kreis um (cx, cy), Winkel in Grad gegen den Uhrzeigersinn (y nach unten). */
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos(deg * RAD), cy - r * Math.sin(deg * RAD)];
const poly = (pts: readonly (readonly [number, number])[], extra = '') => `<polygon points="${pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ')}"${extra}/>`;
const dashed = ' stroke-dasharray="5 4"';
const LIGHT = ` fill="${ACCENT}" fill-opacity="0.15" stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;

/** Winkelbogen von `a0` bis `a1` (Grad) mit Beschriftung auf der Winkelhalbierenden; `?` in Akzentfarbe. */
function angleMark(cx: number, cy: number, a0: number, a1: number, label: string): string {
  const size = a1 - a0;
  const r = size < 35 ? 26 : 18;
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  let s = `<path d="M${fmt(x0)} ${fmt(y0)} A${r} ${r} 0 ${size > 180 ? 1 : 0} 0 ${fmt(x1)} ${fmt(y1)}" fill="none" stroke="${ACCENT}" stroke-width="2"/>`;
  if (label) {
    const [tx, ty] = polar(cx, cy, r + (size < 35 ? 26 : 22) + label.length * 1.5, (a0 + a1) / 2);
    s += text(tx, ty + 4, label, 10, 'middle', label === '?' ? ` font-weight="700" fill="${ACCENT}"` : '');
  }
  return s;
}

/** Punkte so skalieren, dass sie in `w` × `h` passen (Rand `m`); y wächst nach oben. */
function fitPoints(pts: readonly [number, number][], w: number, h: number, m = 22): { at: (p: [number, number]) => [number, number]; width: number; height: number; scale: number } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(w / (maxX - minX || 1), h / (maxY - minY || 1));
  return { at: ([x, y]) => [m + (x - minX) * scale, m + (maxY - y) * scale], width: (maxX - minX) * scale + 2 * m, height: (maxY - minY) * scale + 2 * m, scale };
}

/** Beschriftung einer Seite, vom Schwerpunkt weg nach außen gerückt. */
function sideLabel(p: [number, number], q: [number, number], center: [number, number], label: string, gap = 13): string {
  const mx = (p[0] + q[0]) / 2;
  const my = (p[1] + q[1]) / 2;
  const dx = mx - center[0];
  const dy = my - center[1];
  const len = Math.hypot(dx, dy) || 1;
  // Breite Beschriftungen seitlich weiter wegrücken (Text steht mittig auf dem Punkt).
  const push = gap + Math.abs(dx / len) * label.length * 3;
  return text(mx + (dx / len) * push, my + (dy / len) * push + 4, label, 11);
}

/** Viereck mit Höhe (gestrichelt, mit rechtem Winkel) und Beschriftungen unten, oben und an der Höhe. */
function quadWithHeight(pts: [number, number][], bottom: string, top: string, h: string): { w: number; h: number; body: string } {
  const fit = fitPoints(pts, 240, 120, 26);
  const P = pts.map(fit.at);
  const [a, b, c, d] = P as [[number, number], [number, number], [number, number], [number, number]];
  const center: [number, number] = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
  let s = poly(P, LIGHT);
  // Höhe vom linken oberen Punkt senkrecht auf die Grundseite (deren Verlängerung gestrichelt, falls nötig).
  const foot: [number, number] = [d[0], a[1]];
  if (foot[0] < a[0]) s += line(foot[0], a[1], a[0], a[1], 1.2, dashed);
  if (foot[0] > b[0]) s += line(b[0], a[1], foot[0], a[1], 1.2, dashed);
  s += line(d[0], d[1], foot[0], foot[1], 1.4, ` stroke="${ACCENT}"${dashed}`);
  s += `<path d="M${fmt(foot[0] + 8)} ${fmt(foot[1])} v-8 h-8" fill="none" stroke="${INK}" stroke-width="1"/>`;
  s += sideLabel(a, b, center, bottom);
  if (top) s += sideLabel(d, c, center, top);
  s += text(foot[0] + 5, (d[1] + foot[1]) / 2 + 4, h, 11, 'start', ` fill="${ACCENT}"`);
  return { w: fit.width + 20, h: fit.height, body: s };
}

/** Die elf Würfelnetze und fünf Sechslinge, die keine sind (Felder als [Spalte, Zeile]). */
const CUBE_NETS: readonly (readonly [number, number][])[] = [
  // 1-4-1
  [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2]],
  [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]],
  [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2]],
  [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [3, 2]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2]],
  // 2-3-1
  [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [1, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2]],
  // 2-2-2 und 3-3
  [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]],
  [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [4, 1]],
  // keine Würfelnetze
  [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
  [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [3, 1]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [3, 2]],
];
/** Wie viele der Sechslinge in `CUBE_NETS` Würfelnetze sind (die ersten). */
export const CUBE_NET_COUNT = 11;
/** Nur für Tests: die Felder eines Sechslings. */
export const cubeNetCells = (nr: number): readonly [number, number][] | undefined => CUBE_NETS[nr - 1];

const MORE_FIGURES: Record<string, FigureDef> = {
  koordinaten: {
    label: 'Koordinatensystem',
    usage: 'koordinaten(xmin; xmax; ymin; ymax; x1; y1; x2; y2; …) – Gitter mit Achsen und bis zu 6 Punkten A, B, C …',
    min: 4,
    max: 16,
    check: ([x0, x1, y0, y1, ...p]) => {
      for (const v of [x0, x1, y0, y1]) intIn(v!, -20, 20, 'Achsengrenze');
      need(x1! - x0! >= 2 && x1! - x0! <= 20 && y1! - y0! >= 2 && y1! - y0! <= 20, 'Jede Achse muss 2 bis 20 Einheiten lang sein');
      need(p.length % 2 === 0, 'Zu jedem Punkt gehören zwei Werte, x und y');
      for (let i = 0; i < p.length; i += 2) need(p[i]! >= x0! && p[i]! <= x1! && p[i + 1]! >= y0! && p[i + 1]! <= y1! && int(p[i]! * 2) && int(p[i + 1]! * 2), `Punkt ${LETTER(i / 2)} muss im Gitter liegen (Werte in halben Schritten)`);
    },
    draw: ([x0, x1, y0, y1, ...p]) => {
      const c = Math.min(22, 280 / (x1! - x0!), 220 / (y1! - y0!));
      const m = 24;
      const X = (x: number) => m + (x - x0!) * c;
      const Y = (y: number) => m + (y1! - y) * c;
      let s = '';
      for (let x = x0!; x <= x1!; x++) s += line(X(x), Y(y1!), X(x), Y(y0!), 0.6, ' stroke-opacity="0.3"');
      for (let y = y0!; y <= y1!; y++) s += line(X(x0!), Y(y), X(x1!), Y(y), 0.6, ' stroke-opacity="0.3"');
      const ax = Math.min(Math.max(0, x0!), x1!);
      const ay = Math.min(Math.max(0, y0!), y1!);
      s += line(X(x0!) - 4, Y(ay), X(x1!) + 10, Y(ay), 1.6) + `<path d="M${fmt(X(x1!) + 15)} ${fmt(Y(ay))} l-8 -4 v8 z" fill="${INK}"/>` + text(X(x1!) + 12, Y(ay) - 8, 'x', 11, 'middle', ' font-style="italic"');
      s += line(X(ax), Y(y0!) + 4, X(ax), Y(y1!) - 10, 1.6) + `<path d="M${fmt(X(ax))} ${fmt(Y(y1!) - 15)} l-4 8 h8 z" fill="${INK}"/>` + text(X(ax) + 9, Y(y1!) - 9, 'y', 11, 'start', ' font-style="italic"');
      const ex = x1! - x0! > 12 ? 2 : 1;
      const ey = y1! - y0! > 12 ? 2 : 1;
      for (let x = x0!; x <= x1!; x++) {
        if (x % ex !== 0 || (x === 0 && ay === 0 && ax === 0)) continue;
        s += line(X(x), Y(ay) - 3, X(x), Y(ay) + 3, 1.2) + text(X(x), Y(ay) + 14, de(x), 9);
      }
      for (let y = y0!; y <= y1!; y++) {
        if (y % ey !== 0 || (y === 0 && ax === 0 && ay === 0)) continue;
        s += line(X(ax) - 3, Y(y), X(ax) + 3, Y(y), 1.2) + text(X(ax) - 6, Y(y) + 3.5, de(y), 9, 'end');
      }
      if (ax === 0 && ay === 0) s += text(X(0) - 6, Y(0) + 13, '0', 9, 'end');
      for (let i = 0; i < p.length; i += 2) {
        const [px, py] = [X(p[i]!), Y(p[i + 1]!)];
        s += `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="4" fill="${ACCENT}"/>` + text(px + 6, py - 6, LETTER(i / 2), 12, 'start', ` font-weight="700" fill="${ACCENT}"`);
      }
      return { w: X(x1!) + 26, h: Y(y0!) + 24, body: s };
    },
    alt: ([x0, x1, y0, y1, ...p]) => {
      const pts: string[] = [];
      for (let i = 0; i < p.length; i += 2) pts.push(`${LETTER(i / 2)}(${de(p[i]!)}|${de(p[i + 1]!)})`);
      return `Koordinatensystem, x von ${de(x0!)} bis ${de(x1!)}, y von ${de(y0!)} bis ${de(y1!)}${pts.length ? `, Punkte ${pts.join(', ')}` : ''}`;
    },
  },
  spiegeln: {
    label: 'Kästchenmuster mit Spiegelachse',
    usage: 'spiegeln(spalten; zeilen; achse; k1; k2; …) – Raster mit gefärbten Kästchen k (zeilenweise ab 1 gezählt, bis 40); achse 0 ohne, 1 senkrecht, 2 waagerecht, 3 beide, 4 Symmetriepunkt (jeweils in der Mitte)',
    min: 3,
    max: 43,
    check: ([cols, rows, axis, ...k]) => {
      intIn(cols!, 2, 14, 'Spalten');
      intIn(rows!, 2, 12, 'Zeilen');
      intIn(axis!, 0, 4, 'Achse');
      for (const v of k) intIn(v, 1, cols! * rows!, 'Kästchen');
    },
    draw: ([cols, rows, axis, ...k]) => {
      const c = Math.min(20, 280 / cols!, 220 / rows!);
      const o = 8;
      const on = new Set(k);
      let s = '';
      for (let r = 0; r < rows!; r++)
        for (let q = 0; q < cols!; q++) s += rect(o + q * c, o + r * c, c, c, ` fill="${on.has(r * cols! + q + 1) ? ACCENT : 'none'}" fill-opacity="0.85" stroke="${INK}" stroke-opacity="0.45" stroke-width="0.8"`);
      const mx = o + (cols! * c) / 2;
      const my = o + (rows! * c) / 2;
      const axisLine = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${INK}" stroke-width="2.5" stroke-dasharray="8 4"/>`;
      if (axis === 1 || axis === 3) s += axisLine(mx, o - 6, mx, o + rows! * c + 6);
      if (axis === 2 || axis === 3) s += axisLine(o - 6, my, o + cols! * c + 6, my);
      if (axis === 4) s += `<circle cx="${fmt(mx)}" cy="${fmt(my)}" r="4.5" fill="${INK}"/>`;
      return { w: 2 * o + cols! * c, h: 2 * o + rows! * c, body: s };
    },
    alt: ([cols, rows, axis, ...k]) =>
      `Kästchenraster ${cols} × ${rows} mit ${new Set(k).size} gefärbten Kästchen${['', ', senkrechte Spiegelachse in der Mitte', ', waagerechte Spiegelachse in der Mitte', ', senkrechte und waagerechte Spiegelachse in der Mitte', ', Symmetriepunkt in der Mitte'][axis!]}`,
  },
  dreieck: {
    label: 'Dreieck mit Seitenlängen',
    usage: 'dreieck(a; b; c) – Dreieck ABC mit den Seitenlängen a, b, c (die Summe zweier Seiten muss größer sein als die dritte), maßstäblich',
    min: 3,
    max: 3,
    check: ([a, b, c]) => {
      need(a! > 0 && b! > 0 && c! > 0, 'Seitenlängen müssen positiv sein');
      need(a! + b! > c! && a! + c! > b! && b! + c! > a!, 'Aus diesen Seitenlängen entsteht kein Dreieck (zwei Seiten zusammen müssen länger sein als die dritte)');
      need(Math.max(a!, b!, c!) / Math.min(a!, b!, c!) <= 10, 'Die Seitenlängen dürfen sich höchstens um das Zehnfache unterscheiden');
    },
    draw: ([a, b, c]) => {
      const cx = (b! * b! + c! * c! - a! * a!) / (2 * c!);
      const pts: [number, number][] = [[0, 0], [c!, 0], [cx, Math.sqrt(Math.max(0, b! * b! - cx * cx))]];
      const fit = fitPoints(pts, 240, 140, 28);
      const [A, B, C] = pts.map(fit.at) as [[number, number], [number, number], [number, number]];
      const center: [number, number] = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
      let s = poly([A, B, C], LIGHT);
      s += sideLabel(B, C, center, `a = ${de(a!)}`) + sideLabel(A, C, center, `b = ${de(b!)}`) + sideLabel(A, B, center, `c = ${de(c!)}`);
      s += sideLabel(A, A, center, 'A', 12).replace('font-size="11"', 'font-size="12" font-weight="700"');
      s += sideLabel(B, B, center, 'B', 12).replace('font-size="11"', 'font-size="12" font-weight="700"');
      s += sideLabel(C, C, center, 'C', 12).replace('font-size="11"', 'font-size="12" font-weight="700"');
      return { w: fit.width + 40, h: fit.height, body: s };
    },
    alt: ([a, b, c]) => `Dreieck ABC mit a = ${de(a!)}, b = ${de(b!)}, c = ${de(c!)}`,
  },
  dreieckwinkel: {
    label: 'Dreieck mit Winkeln',
    usage: 'dreieckwinkel(alpha; beta; frage) – Dreieck mit den Winkeln α und β (γ = 180° − α − β); frage 1, 2 oder 3 zeigt bei α, β oder γ ein „?“ (Vorgabe 3), 0 zeigt alle Werte',
    min: 2,
    max: 3,
    check: ([al, be, q = 3]) => {
      need(al! >= 5 && be! >= 5 && 180 - al! - be! >= 5, 'Jeder Winkel im Dreieck muss mindestens 5° groß sein, zusammen 180°');
      intIn(q, 0, 3, 'Frage');
    },
    draw: ([al, be, q = 3]) => {
      const ga = 180 - al! - be!;
      const b = Math.sin(be! * RAD) / Math.sin((al! + be!) * RAD);
      const pts: [number, number][] = [[0, 0], [1, 0], [b * Math.cos(al! * RAD), b * Math.sin(al! * RAD)]];
      const fit = fitPoints(pts, 250, 150, 30);
      const [A, B, C] = pts.map(fit.at) as [[number, number], [number, number], [number, number]];
      const center: [number, number] = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
      const label = (k: number, sym: string, v: number) => (q === k ? '?' : `${sym} = ${de(v)}°`);
      let s = poly([A, B, C], LIGHT);
      s += angleMark(A[0], A[1], 0, al!, label(1, 'α', al!));
      s += angleMark(B[0], B[1], 180 - be!, 180, label(2, 'β', be!));
      s += angleMark(C[0], C[1], 180 + al!, 360 - be!, label(3, 'γ', ga));
      for (const [P, n] of [[A, 'A'], [B, 'B'], [C, 'C']] as const) s += sideLabel(P, P, center, n, 12).replace('font-size="11"', 'font-size="12" font-weight="700"');
      return { w: fit.width + 30, h: fit.height, body: s };
    },
    alt: ([al, be, q = 3]) => {
      const vals = [`α = ${de(al!)}°`, `β = ${de(be!)}°`, `γ = ${de(180 - al! - be!)}°`];
      if (q) vals[q - 1] = `${['α', 'β', 'γ'][q - 1]} gesucht`;
      return `Dreieck ABC mit ${vals.join(', ')}`;
    },
  },
  parallelogramm: {
    label: 'Parallelogramm mit Höhe',
    usage: 'parallelogramm(g; h; versatz) – Grundseite g, Höhe h, die obere Seite um versatz nach rechts verschoben (Vorgabe g/3)',
    min: 2,
    max: 3,
    check: ([g, h, v]) => {
      need(g! > 0 && h! > 0 && g! / h! <= 10 && h! / g! <= 10, 'Grundseite und Höhe müssen positiv sein und dürfen sich höchstens um das Zehnfache unterscheiden');
      if (v !== undefined) need(Math.abs(v) <= 2 * g!, 'Der Versatz darf höchstens doppelt so groß sein wie die Grundseite');
    },
    draw: ([g, h, v]) => {
      const off = v ?? g! / 3;
      return quadWithHeight([[0, 0], [g!, 0], [g! + off, h!], [off, h!]], `g = ${de(g!)}`, '', `h = ${de(h!)}`);
    },
    alt: ([g, h]) => `Parallelogramm mit Grundseite g = ${de(g!)} und Höhe h = ${de(h!)}`,
  },
  trapez: {
    label: 'Trapez mit Höhe',
    usage: 'trapez(a; c; h; versatz) – parallele Seiten a (unten) und c (oben), Höhe h; Versatz der oberen Seite (Vorgabe: mittig)',
    min: 3,
    max: 4,
    check: ([a, c, h, v]) => {
      need(a! > 0 && c! > 0 && h! > 0, 'Seiten und Höhe müssen positiv sein');
      need(Math.max(a!, c!, h!) / Math.min(a!, c!, h!) <= 10, 'Seiten und Höhe dürfen sich höchstens um das Zehnfache unterscheiden');
      if (v !== undefined) need(Math.abs(v) <= 2 * Math.max(a!, c!), 'Der Versatz ist zu groß');
    },
    draw: ([a, c, h, v]) => {
      const off = v ?? (a! - c!) / 2;
      return quadWithHeight([[0, 0], [a!, 0], [off + c!, h!], [off, h!]], `a = ${de(a!)}`, `c = ${de(c!)}`, `h = ${de(h!)}`);
    },
    alt: ([a, c, h]) => `Trapez mit den parallelen Seiten a = ${de(a!)} und c = ${de(c!)} und der Höhe h = ${de(h!)}`,
  },
  kreis: {
    label: 'Kreis mit Radius oder Durchmesser',
    usage: 'kreis(wert; art) – Kreis mit Mittelpunkt M; art 0 zeigt den Radius r = wert (Vorgabe), art 1 den Durchmesser d = wert, art 2 den Radius als „?“',
    min: 1,
    max: 2,
    check: ([r, art = 0]) => {
      need(r! > 0 && r! < 100000, 'Der Wert muss positiv sein');
      intIn(art, 0, 2, 'Art');
    },
    draw: ([r, art = 0]) => {
      const c = 85;
      const R = 70;
      let s = `<circle cx="${c}" cy="${c}" r="${R}" fill="${ACCENT}" fill-opacity="0.12" stroke="${INK}" stroke-width="2"/>`;
      s += `<circle cx="${c}" cy="${c}" r="2.8" fill="${INK}"/>` + text(c - 4, c - 8, 'M', 11, 'end', ' font-weight="700"');
      if (art === 1) s += line(c - R, c, c + R, c, 1.8, ` stroke="${ACCENT}"`) + text(c + R / 2, c + 16, `d = ${de(r!)}`, 12);
      else {
        const [x, y] = polar(c, c, R, -30);
        s += line(c, c, x, y, 1.8, ` stroke="${ACCENT}"`) + text((c + x) / 2 + 2, (c + y) / 2 + 16, art === 2 ? 'r = ?' : `r = ${de(r!)}`, 12);
      }
      return { w: 2 * c, h: 2 * c, body: s };
    },
    alt: ([r, art = 0]) => (art === 1 ? `Kreis mit Durchmesser d = ${de(r!)}` : art === 2 ? 'Kreis mit eingezeichnetem Radius, Länge gesucht' : `Kreis mit Radius r = ${de(r!)}`),
  },
  geradenkreuzung: {
    label: 'Winkel an einer Geradenkreuzung',
    usage: 'geradenkreuzung(winkel; frage) – zwei Geraden schneiden sich, α = winkel ist markiert; frage 1 = Nebenwinkel links, 2 = Scheitelwinkel, 3 = Nebenwinkel unten mit „?“ (0: keiner)',
    min: 1,
    max: 2,
    check: ([w, q = 0]) => {
      need(w! >= 15 && w! <= 165, `Der Winkel muss zwischen 15° und 165° liegen, nicht ${de(w!)}°`);
      intIn(q, 0, 3, 'Frage');
    },
    draw: ([w, q = 0]) => {
      const cx = 120;
      const cy = 95;
      const L = 95;
      let s = line(...polar(cx, cy, L, 180), ...polar(cx, cy, L, 0), 2) + line(...polar(cx, cy, L, w! + 180), ...polar(cx, cy, L, w!), 2);
      s += angleMark(cx, cy, 0, w!, `α = ${de(w!)}°`);
      const spans: [number, number][] = [[w!, 180], [180, 180 + w!], [180 + w!, 360]];
      if (q) s += angleMark(cx, cy, spans[q - 1]![0], spans[q - 1]![1], '?');
      return { w: 2 * cx, h: 2 * cy, body: s };
    },
    alt: ([w, q = 0]) => `Zwei sich schneidende Geraden, markiert α = ${de(w!)}°${q ? `, gesucht ${['der Nebenwinkel links davon', 'der Scheitelwinkel', 'der Nebenwinkel darunter'][q - 1]}` : ''}`,
  },
  parallelen: {
    label: 'Winkel an geschnittenen Parallelen',
    usage: 'parallelen(winkel; frage) – zwei Parallelen, von einer Geraden geschnitten; α = winkel oben rechts an der oberen Kreuzung; frage 1–3 obere Kreuzung (oben links, unten links, unten rechts), 4–7 untere Kreuzung (oben rechts, oben links, unten links, unten rechts) mit „?“',
    min: 1,
    max: 2,
    check: ([w, q = 0]) => {
      need(w! >= 20 && w! <= 160, `Der Winkel muss zwischen 20° und 160° liegen, nicht ${de(w!)}°`);
      intIn(q, 0, 7, 'Frage');
    },
    draw: ([w, q = 0]) => {
      const y1 = 60;
      const y2 = 150;
      const run = (y2 - y1) / Math.tan(w! * RAD);
      const P1: [number, number] = [160 + run / 2, y1];
      const P2: [number, number] = [160 - run / 2, y2];
      let s = line(10, y1, 310, y1, 2) + line(10, y2, 310, y2, 2);
      // Parallelpfeile
      for (const y of [y1, y2]) s += `<path d="M36 ${y - 5} l7 5 l-7 5" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
      const ext = 55 / Math.sin(w! * RAD);
      s += line(...polar(P2[0], P2[1], ext, w! + 180), ...polar(P1[0], P1[1], ext, w!), 2);
      s += angleMark(P1[0], P1[1], 0, w!, `α = ${de(w!)}°`);
      const spans: [number, number][] = [[0, w!], [w!, 180], [180, 180 + w!], [180 + w!, 360]];
      if (q) {
        const P = q <= 3 ? P1 : P2;
        const span = spans[q <= 3 ? q : q - 4]!;
        s += angleMark(P[0], P[1], span[0], span[1], '?');
      }
      return { w: 320, h: 210, body: s };
    },
    alt: ([w, q = 0]) => {
      const where = ['oben rechts', 'oben links', 'unten links', 'unten rechts'];
      const asked = q ? `, gesucht der Winkel an der ${q <= 3 ? 'oberen' : 'unteren'} Kreuzung ${where[q <= 3 ? q : q - 4]}` : '';
      return `Zwei parallele Geraden, von einer dritten Geraden geschnitten; markiert α = ${de(w!)}° an der oberen Kreuzung oben rechts${asked}`;
    },
  },
  wuerfelnetz: {
    label: 'Würfelnetz',
    usage: `wuerfelnetz(nr) – Sechsling aus Quadraten: 1 bis ${CUBE_NET_COUNT} sind die elf Würfelnetze, ${CUBE_NET_COUNT + 1} bis ${CUBE_NETS.length} keine`,
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 1, CUBE_NETS.length, 'Nummer'),
    draw: ([n]) => {
      const cells = CUBE_NETS[n! - 1]!;
      const c = 32;
      const cols = Math.max(...cells.map((p) => p[0])) + 1;
      const rows = Math.max(...cells.map((p) => p[1])) + 1;
      const s = cells.map(([x, y]) => rect(6 + x * c, 6 + y * c, c, c, ` fill="${ACCENT}" fill-opacity="0.2" stroke="${INK}" stroke-width="1.8"`)).join('');
      return { w: 12 + cols * c, h: 12 + rows * c, body: s };
    },
    alt: () => 'Sechs zusammenhängende Quadrate, die vielleicht ein Würfelnetz sind',
  },
  quadernetz: {
    label: 'Quadernetz mit Maßen',
    usage: 'quadernetz(a; b; c) – Netz eines Quaders mit Länge a, Breite b und Höhe c',
    min: 3,
    max: 3,
    check: ([a, b, c]) => need(a! > 0 && b! > 0 && c! > 0 && Math.max(a!, b!, c!) / Math.min(a!, b!, c!) <= 8, 'Kanten müssen positiv sein und dürfen sich höchstens um das Achtfache unterscheiden'),
    draw: ([a, b, c]) => {
      // Mittlere Reihe: b, a, b, a (Höhe c); oben und unten am a-Feld je ein Feld a × b.
      const k = Math.min(300 / (2 * a! + 2 * b!), 200 / (c! + 2 * b!));
      const [A, B, C] = [a! * k, b! * k, c! * k];
      const o = 10;
      const st = ` fill="${ACCENT}" fill-opacity="0.15" stroke="${INK}" stroke-width="1.6"`;
      let s = rect(o, o + B, B, C, st) + rect(o + B, o + B, A, C, st) + rect(o + B + A, o + B, B, C, st) + rect(o + 2 * B + A, o + B, A, C, st);
      s += rect(o + B, o, A, B, st) + rect(o + B, o + B + C, A, B, st);
      s += text(o + B + A / 2, o + B + C + B + 14, `a = ${de(a!)}`, 11) + text(o + B + A + 5, o + B + C + B / 2 + 4, `b = ${de(b!)}`, 11, 'start') + text(o + 2 * B + 2 * A + 5, o + B + C / 2 + 4, `c = ${de(c!)}`, 11, 'start');
      return { w: 2 * o + 2 * A + 2 * B + 48, h: 2 * o + C + 2 * B + 10, body: s };
    },
    alt: ([a, b, c]) => `Netz eines Quaders mit Länge ${de(a!)}, Breite ${de(b!)} und Höhe ${de(c!)}`,
  },
  quader: {
    label: 'Quader im Schrägbild',
    usage: 'quader(a; b; c) – Schrägbild eines Quaders mit Länge a (vorn), Breite b (nach hinten, verkürzt) und Höhe c; verdeckte Kanten gestrichelt',
    min: 3,
    max: 3,
    check: ([a, b, c]) => need(a! > 0 && b! > 0 && c! > 0 && Math.max(a!, b!, c!) / Math.min(a!, b!, c!) <= 8, 'Kanten müssen positiv sein und dürfen sich höchstens um das Achtfache unterscheiden'),
    draw: ([a, b, c]) => {
      const k = Math.min(200 / (a! + b! * 0.35), 150 / (c! + b! * 0.35));
      const [A, D, C] = [a! * k, b! * k * 0.5 * Math.SQRT1_2, c! * k];
      const ox = 48;
      const oy = 12 + D + C;
      const p = (x: number, y: number): [number, number] => [x, y];
      const f = [p(ox, oy), p(ox + A, oy), p(ox + A, oy - C), p(ox, oy - C)];
      const back = f.map(([x, y]) => p(x + D, y - D));
      const st = ` stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
      let s = poly([f[3]!, f[2]!, back[2]!, back[3]!], ` fill="${ACCENT}" fill-opacity="0.25"${st}`) + poly([f[1]!, back[1]!, back[2]!, f[2]!], ` fill="${ACCENT}" fill-opacity="0.4"${st}`) + poly(f, ` fill="${ACCENT}" fill-opacity="0.12"${st}`);
      // Verdeckte Kanten: von der hinteren unteren linken Ecke aus.
      s += line(back[0]![0], back[0]![1], back[1]![0], back[1]![1], 1, dashed) + line(back[0]![0], back[0]![1], back[3]![0], back[3]![1], 1, dashed) + line(back[0]![0], back[0]![1], f[0]![0], f[0]![1], 1, dashed);
      s += text(ox + A / 2, oy + 15, `a = ${de(a!)}`, 11) + text(ox + A + D / 2 + 6, oy - D / 2 + 6, `b = ${de(b!)}`, 11, 'start') + text(ox - 5, oy - C / 2 + 4, `c = ${de(c!)}`, 11, 'end');
      return { w: ox + A + D + 60, h: oy + 22, body: s };
    },
    alt: ([a, b, c]) => `Quader im Schrägbild mit Länge ${de(a!)}, Breite ${de(b!)} und Höhe ${de(c!)}`,
  },
  kreisdiagramm: {
    label: 'Kreisdiagramm',
    usage: 'kreisdiagramm(w1; w2; …) – 1 bis 6 Anteile A, B, C …, als Werte ab 0 (das Diagramm rechnet die Anteile aus)',
    min: 1,
    max: 6,
    check: (a) => {
      for (const w of a) need(w >= 0 && w <= 1_000_000, `Werte müssen zwischen 0 und 1 000 000 liegen, nicht ${de(w)}`);
      need(a.some((w) => w > 0), 'Mindestens ein Wert muss größer als 0 sein');
    },
    draw: (a) => {
      const sum = a.reduce((x, y) => x + y, 0);
      const c = 80;
      const R = 70;
      let s = '';
      let start = 90;
      a.forEach((w, i) => {
        const deg = (w / sum) * 360;
        if (deg <= 0) return;
        const fill = ` fill="${PALETTE[i]}" stroke="#ffffff" stroke-width="1.5"`;
        if (deg >= 359.999) s += `<circle cx="${c}" cy="${c}" r="${R}"${fill}/>`;
        else {
          const [x0, y0] = polar(c, c, R, start);
          const [x1, y1] = polar(c, c, R, start - deg);
          s += `<path d="M${c} ${c} L${fmt(x0)} ${fmt(y0)} A${R} ${R} 0 ${deg > 180 ? 1 : 0} 1 ${fmt(x1)} ${fmt(y1)} Z"${fill}/>`;
        }
        const [tx, ty] = polar(c, c, R * 0.62, start - deg / 2);
        if (deg >= 14) s += `<text x="${fmt(tx)}" y="${fmt(ty + 5)}" font-size="13" font-weight="700" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif">${LETTER(i)}</text>`;
        start -= deg;
      });
      // Legende
      a.forEach((_, i) => {
        s += rect(2 * c + 14, 20 + i * 20, 12, 12, ` fill="${PALETTE[i]}"`) + text(2 * c + 32, 30 + i * 20, LETTER(i), 11, 'start');
      });
      return { w: 2 * c + 50, h: 2 * c, body: s };
    },
    alt: (a) => {
      const sum = a.reduce((x, y) => x + y, 0);
      return `Kreisdiagramm: ${a.map((w, i) => `${LETTER(i)} ${de(Math.round((w / sum) * 1000) / 10)} %`).join(', ')}`;
    },
  },
  streifendiagramm: {
    label: 'Streifendiagramm',
    usage: 'streifendiagramm(w1; w2; …) – ein Streifen aus 1 bis 6 Anteilen A, B, C … (Werte ab 0), mit Skala 0 bis 100 %',
    min: 1,
    max: 6,
    check: (a) => {
      for (const w of a) need(w >= 0 && w <= 1_000_000, `Werte müssen zwischen 0 und 1 000 000 liegen, nicht ${de(w)}`);
      need(a.some((w) => w > 0), 'Mindestens ein Wert muss größer als 0 sein');
    },
    draw: (a) => {
      const sum = a.reduce((x, y) => x + y, 0);
      const W = 300;
      const o = 10;
      let x = o;
      let s = '';
      a.forEach((w, i) => {
        const len = (w / sum) * W;
        if (len <= 0) return;
        s += rect(x, 12, len, 34, ` fill="${PALETTE[i]}" stroke="#ffffff" stroke-width="1.5"`);
        if (len >= 16) s += `<text x="${fmt(x + len / 2)}" y="34" font-size="13" font-weight="700" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif">${LETTER(i)}</text>`;
        x += len;
      });
      s += rect(o, 12, W, 34, ` fill="none" stroke="${INK}" stroke-width="1.5"`);
      for (let p = 0; p <= 100; p += 10) s += line(o + (p / 100) * W, 50, o + (p / 100) * W, p % 50 === 0 ? 58 : 55, 1) + (p % 50 === 0 ? text(o + (p / 100) * W, 70, `${p} %`, 9) : '');
      return { w: W + 2 * o, h: 76, body: s };
    },
    alt: (a) => {
      const sum = a.reduce((x, y) => x + y, 0);
      return `Streifendiagramm: ${a.map((w, i) => `${LETTER(i)} ${de(Math.round((w / sum) * 1000) / 10)} %`).join(', ')}`;
    },
  },
  liniendiagramm: {
    label: 'Liniendiagramm',
    usage: 'liniendiagramm(w1; w2; …) – 2 bis 12 Werte (ab 0) über den Zeitpunkten 1, 2, 3 …, verbunden',
    min: 2,
    max: 12,
    check: (a) => {
      for (const w of a) need(w >= 0 && w <= 1_000_000, `Werte müssen zwischen 0 und 1 000 000 liegen, nicht ${de(w)}`);
    },
    draw: (a) => {
      const max = Math.max(...a, 1);
      const step = niceStep(max);
      const top = Math.ceil(max / step) * step;
      const x0 = 40;
      const y0 = 130;
      const hgt = 115;
      const dx = Math.min(36, 260 / (a.length - 1));
      const width = x0 + (a.length - 1) * dx + 24;
      let s = '';
      for (let v = 0; v <= top + 1e-9; v += step) {
        const y = y0 - (v / top) * hgt;
        s += line(x0, y, width - 6, y, 0.6, ' stroke-opacity="0.35"') + text(x0 - 5, y + 3.5, de(v), 9, 'end');
      }
      s += line(x0, y0, x0, y0 - hgt - 4, 1.5) + line(x0, y0, width - 6, y0, 1.5);
      const pts = a.map((w, i) => [x0 + 10 + i * dx, y0 - (w / top) * hgt] as [number, number]);
      s += `<polyline points="${pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ')}" fill="none" stroke="${ACCENT}" stroke-width="2.2" stroke-linejoin="round"/>`;
      pts.forEach(([x, y], i) => {
        s += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="3.2" fill="${ACCENT}"/>` + text(x, y0 + 13, String(i + 1), 9);
      });
      return { w: width, h: 148, body: s };
    },
    alt: (a) => `Liniendiagramm: ${a.map((w, i) => `${i + 1}: ${de(w)}`).join(', ')}`,
  },
  baum: {
    label: 'Baumdiagramm',
    usage: 'baum(rot; blau; stufen; zurücklegen) – Ziehen aus einer Urne mit rot roten und blau blauen Kugeln, 1 bis 3 Stufen, zurücklegen 1 = ja (Vorgabe), 0 = nein; an den Ästen stehen die Wahrscheinlichkeiten',
    min: 3,
    max: 4,
    check: ([r, b, n, back = 1]) => {
      intIn(r!, 1, 20, 'Rote Kugeln');
      intIn(b!, 1, 20, 'Blaue Kugeln');
      intIn(n!, 1, 3, 'Stufen');
      intIn(back, 0, 1, 'Zurücklegen');
      if (!back) need(r! >= n! && b! >= n!, 'Ohne Zurücklegen braucht jede Farbe mindestens so viele Kugeln wie Stufen');
    },
    draw: ([r, b, n, back = 1]) => {
      const leaves = 2 ** n!;
      const gapY = n! === 3 ? 22 : 30;
      const dx = 100;
      const H = leaves * gapY + 10;
      let s = '';
      const frac = (z: number, m: number) => `${z}/${m}`;
      const node = (level: number, index: number, red: number, blue: number, path: string) => {
        const span = H / 2 ** level;
        const y = 5 + span * index + span / 2;
        const x = 14 + level * dx;
        if (level === n!) {
          s += text(x + 11, y + 4, path, 11, 'start', ' font-weight="700"');
          return;
        }
        const total = red + blue;
        for (const [k, color, count] of [[0, 'R', red], [1, 'B', blue]] as const) {
          const cy = 5 + (span / 2) * (2 * index + k) + span / 4;
          const cx = x + dx;
          s += line(x + 4, y, cx - 4, cy, 1.4) + text((x + cx) / 2, (y + cy) / 2 + (k ? 12 : -4), frac(count, total), 10, 'middle', ` fill="${ACCENT}"`);
          s += `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="7" fill="${color === 'R' ? '#d62828' : '#1d4e89'}"/>`;
          const nr = back ? red : red - (color === 'R' ? 1 : 0);
          const nb = back ? blue : blue - (color === 'B' ? 1 : 0);
          node(level + 1, 2 * index + k, nr, nb, path + color);
        }
      };
      s += `<circle cx="14" cy="${fmt(5 + H / 2)}" r="4" fill="${INK}"/>`;
      node(0, 0, r!, b!, '');
      return { w: 14 + n! * dx + 50, h: H + 10, body: s };
    },
    alt: ([r, b, n, back = 1]) => `Baumdiagramm: ${n}-mal ziehen ${back ? 'mit' : 'ohne'} Zurücklegen aus ${r} roten (R) und ${b} blauen (B) Kugeln, an den Ästen die Wahrscheinlichkeiten`,
  },
};
Object.assign(FIGURES, MORE_FIGURES);

// ---------------------------------------------------------------- Funktionen, Körper, Stochastik (#1727, #1730)

/** Punkte x = k · schritt im Bereich [lo, hi]. */
function tickValues(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k++) out.push(Math.round(k * step * 1e6) / 1e6);
  return out;
}
/** Schrittweite der Achsenbeschriftung: bei 10 Einheiten 1, bei 20 Einheiten 2, bei 4 Einheiten 0,5. */
const tickStep = (range: number): number => niceStep(range / 2);

interface Plane {
  X: (x: number) => number;
  Y: (y: number) => number;
  w: number;
  h: number;
  /** Gitter, Achsen und Beschriftung (außerhalb des Zeichenbereichs). */
  base: string;
  /** Öffnet bzw. schließt den Zeichenbereich (beschneidet Kurven am Rand). */
  open: string;
  close: string;
  /** Lage der Achsen. */
  ax: number;
  ay: number;
}

/** Koordinatensystem für Funktionsgraphen: Gitter, Achsen mit Pfeilen und Zahlen; `uniform` = gleiche Einheit auf beiden Achsen. */
function plane(x0: number, x1: number, y0: number, y1: number, opt: { uniform?: boolean; step?: number; header?: number } = {}): Plane {
  const xr = x1 - x0;
  const yr = y1 - y0;
  let pw = 250;
  let ph = 190;
  if (opt.uniform) {
    const c = Math.min(260 / xr, 210 / yr, 26);
    pw = c * xr;
    ph = c * yr;
  }
  const ml = 34;
  const mt = 20 + (opt.header ?? 0);
  const X = (x: number) => ml + ((x - x0) / xr) * pw;
  const Y = (y: number) => mt + ((y1 - y) / yr) * ph;
  const ax = Math.min(Math.max(0, x0), x1);
  const ay = Math.min(Math.max(0, y0), y1);
  const sx = opt.step ?? tickStep(xr);
  const sy = opt.step ?? tickStep(yr);
  let s = '';
  for (const v of tickValues(x0, x1, sx)) s += line(X(v), Y(y1), X(v), Y(y0), 0.6, ' stroke-opacity="0.3"');
  for (const v of tickValues(y0, y1, sy)) s += line(X(x0), Y(v), X(x1), Y(v), 0.6, ' stroke-opacity="0.3"');
  s += line(X(x0) - 4, Y(ay), X(x1) + 10, Y(ay), 1.6) + `<path d="M${fmt(X(x1) + 15)} ${fmt(Y(ay))} l-8 -4 v8 z" fill="${INK}"/>` + text(X(x1) + 12, Y(ay) - 8, 'x', 11, 'middle', ' font-style="italic"');
  s += line(X(ax), Y(y0) + 4, X(ax), Y(y1) - 10, 1.6) + `<path d="M${fmt(X(ax))} ${fmt(Y(y1) - 15)} l-4 8 h8 z" fill="${INK}"/>` + text(X(ax) + 9, Y(y1) - 9, 'y', 11, 'start', ' font-style="italic"');
  for (const v of tickValues(x0, x1, sx)) if (v !== 0) s += line(X(v), Y(ay) - 3, X(v), Y(ay) + 3, 1.2) + text(X(v), Y(ay) + 14, de(v), 9);
  for (const v of tickValues(y0, y1, sy)) if (v !== 0) s += line(X(ax) - 3, Y(v), X(ax) + 3, Y(v), 1.2) + text(X(ax) - 6, Y(v) + 3.5, de(v), 9, 'end');
  if (ax === 0 && ay === 0) s += text(X(0) - 6, Y(0) + 13, '0', 9, 'end');
  return { X, Y, w: ml + pw + 24, h: mt + ph + 24, base: s, open: `<svg x="${fmt(ml)}" y="${fmt(mt)}" width="${fmt(pw)}" height="${fmt(ph)}" viewBox="${fmt(ml)} ${fmt(mt)} ${fmt(pw)} ${fmt(ph)}">`, close: '</svg>', ax, ay };
}

/** Zeichenbereich prüfen: Grenzen in halben Schritten, jede Achse mindestens 1 lang. */
function checkWindow([x0, x1, y0, y1]: number[]): void {
  for (const v of [x0, x1, y0, y1]) need(Math.abs(v!) <= 1000 && int(v! * 2), 'Achsengrenzen müssen Vielfache von 0,5 zwischen −1000 und 1000 sein');
  need(x1! - x0! >= 1 && y1! - y0! >= 1, 'Jede Achse muss mindestens 1 Einheit lang sein');
}
const windowAlt = ([x0, x1, y0, y1]: number[]) => `x von ${de(x0!)} bis ${de(x1!)}, y von ${de(y0!)} bis ${de(y1!)}`;

const CURVE_NAMES = ['f', 'g', 'h'];
/** Funktionsarten: 1 Gerade a·x+b, 2 Parabel a·x²+b·x+c, 3 Potenz a·x^b+c, 4 Exponential a·b^x+c, 5 Sinus a·sin(b·x)+c, 6 Wurzel a·√(x−b)+c, 7 Betrag a·|x−b|+c, 8 Hyperbel a/(x−b)+c. */
function curveValue(t: number, a: number, b: number, c: number, x: number): number {
  switch (t) {
    case 1: return a * x + b;
    case 2: return a * x * x + b * x + c;
    case 3: return a * Math.pow(x, b) + c;
    case 4: return a * Math.pow(b, x) + c;
    case 5: return a * Math.sin(b * x) + c;
    case 6: return x < b ? NaN : a * Math.sqrt(x - b) + c;
    case 7: return a * Math.abs(x - b) + c;
    default: return x === b ? NaN : a / (x - b) + c;
  }
}
function checkCurve([t, a, b, c]: number[]): void {
  intIn(t!, 1, 8, 'Funktionsart');
  for (const v of [a!, b!, c!]) need(Math.abs(v) <= 1000, 'Parameter müssen zwischen −1000 und 1000 liegen');
  if (t! >= 3) need(a !== 0, 'Der Faktor a darf bei dieser Funktionsart nicht 0 sein');
  if (t === 3) {
    intIn(b!, -3, 5, 'Exponent');
    need(b !== 0, 'Der Exponent darf nicht 0 sein');
  }
  if (t === 4) need(b! > 0 && b !== 1, 'Die Basis muss positiv und nicht 1 sein');
  if (t === 5) need(b! > 0, 'Der Faktor b im Sinus muss positiv sein');
}
const CURVE_USAGE = 'typ; a; b; c (typ 1 Gerade a·x+b, 2 Parabel a·x²+b·x+c, 3 Potenz a·x^b+c mit ganzem b von −3 bis 5, 4 Exponential a·b^x+c, 5 Sinus a·sin(b·x)+c, 6 Wurzel a·√(x−b)+c, 7 Betrag a·|x−b|+c, 8 Hyperbel a/(x−b)+c)';

/** Summe aus Gliedern (Beiwert, Zeichen); Beiwert 0 entfällt, 1 steht nur vor Zeichen. */
function termSum(parts: [number, string][]): string {
  let out = '';
  for (const [c, sym] of parts) {
    if (c === 0) continue;
    const abs = Math.abs(c);
    const body = sym ? (abs === 1 ? sym : `${de(abs)}${/^[x√|]/.test(sym) ? '' : '·'}${sym}`) : de(abs);
    out += out === '' ? (c < 0 ? '−' : '') + body : `${c < 0 ? ' − ' : ' + '}${body}`;
  }
  return out || '0';
}
function termText(t: number, a: number, b: number, c: number): string {
  const off = b === 0 ? '' : b > 0 ? ` − ${de(b)}` : ` + ${de(-b)}`;
  switch (t) {
    case 1: return termSum([[a, 'x'], [b, '']]);
    case 2: return termSum([[a, 'x²'], [b, 'x'], [c, '']]);
    case 3: return termSum([[a, b === 1 ? 'x' : b === 2 ? 'x²' : b === 3 ? 'x³' : `x^(${de(b)})`], [c, '']]);
    case 4: return termSum([[a, `${de(b)}^x`], [c, '']]);
    case 5: return termSum([[a, `sin(${b === 1 ? '' : `${de(b)}·`}x)`], [c, '']]);
    case 6: return termSum([[a, `√(x${off})`], [c, '']]);
    case 7: return termSum([[a, `|x${off}|`], [c, '']]);
    default: return `${a < 0 ? '−' : ''}${Math.abs(a) === 1 ? '1' : de(Math.abs(a))}/${off ? `(x${off})` : 'x'}${c === 0 ? '' : c < 0 ? ` − ${de(-c)}` : ` + ${de(c)}`}`;
  }
}

/** Kurve als Linienzug; Definitionslücken, Polstellen und Sprünge unterbrechen den Zug, zu große Werte werden am Rand abgeschnitten. */
function curvePath(f: (x: number) => number, x0: number, x1: number, y0: number, y1: number, P: Plane, color: string): string {
  const range = y1 - y0;
  const n = 300;
  let d = '';
  let pen = false;
  let prev = 0;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = f(x);
    if (!Number.isFinite(y)) {
      pen = false;
      continue;
    }
    if (pen && Math.abs(y - prev) > 1.5 * range) pen = false;
    d += `${pen ? 'L' : 'M'}${fmt(P.X(x))} ${fmt(P.Y(Math.max(y0 - range, Math.min(y1 + range, y))))}`;
    pen = true;
    prev = y;
  }
  return d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` : '';
}
const curveFn = ([t, a, b, c]: number[]) => (x: number) => curveValue(t!, a!, b!, c!, x);
/** Der Punkt (x | f(x)) muss im Fenster liegen. */
function needPoint(f: (x: number) => number, x: number, win: number[], what: string): number {
  const y = f(x);
  need(x >= win[0]! && x <= win[1]! && Number.isFinite(y) && y >= win[2]! && y <= win[3]!, `${what} muss im Zeichenbereich liegen und zur Funktion gehören`);
  return y;
}
const marker = (px: number, py: number, color = ACCENT) => `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="4" fill="${color}" stroke="#ffffff" stroke-width="1"/>`;

/** Zeichnet Gitter, Kurven und Legende; `extra` bekommt die Ebene und liefert Zeichnungen im beschnittenen Bereich. */
function curveFigure(win: number[], curves: number[][], extra?: (P: Plane, f: (x: number) => number) => { inner?: string; outer?: string; under?: string }): { w: number; h: number; body: string } {
  const [x0, x1, y0, y1] = win as [number, number, number, number];
  const P = plane(x0, x1, y0, y1, { header: curves.length > 1 ? 14 : 0 });
  const e = extra?.(P, curveFn(curves[0]!)) ?? {};
  let s = P.base + P.open + (e.under ?? '');
  curves.forEach((c, i) => (s += curvePath(curveFn(c), x0, x1, y0, y1, P, PALETTE[i]!)));
  s += (e.inner ?? '') + P.close + (e.outer ?? '');
  if (curves.length > 1) curves.forEach((_, i) => (s += line(36 + i * 64, 12, 52 + i * 64, 12, 2.6, ` stroke="${PALETTE[i]}"`) + text(57 + i * 64, 15.5, `${CURVE_NAMES[i]}(x)`, 10.5, 'start')));
  return { w: P.w, h: P.h, body: s };
}
const curvesAlt = (curves: number[][]) => curves.map((c, i) => `${CURVE_NAMES[i]}(x) = ${termText(c[0]!, c[1]!, c[2]!, c[3]!)}`).join('; ');
const chunk4 = (a: number[]) => Array.from({ length: a.length / 4 }, (_, i) => a.slice(i * 4, i * 4 + 4));

// ---- Geometrie: Dreiecke, Strahlensatz, Streckung

const hypot = Math.hypot;
const round1 = (x: number) => Math.round(x * 10) / 10;
/** Beschriftung in Akzentfarbe (für Gesuchtes). */
const accentLabel = (s: string) => s.replace(` fill="${INK}"`, ` fill="${ACCENT}" font-weight="700"`);

// ---- Körper im Schrägbild

type V3 = [number, number, number];
/** Schrägbild wie beim Quader: die Tiefe geht nach hinten rechts oben, halb verkürzt. */
const OBL = 0.5 * Math.SQRT1_2;
const VIEW: V3 = [OBL, -1, OBL];

interface Solid {
  w: number;
  h: number;
  body: string;
  /** Bildschirmpunkt zu einem Raumpunkt. */
  P: (v: V3) => [number, number];
}

/** Flache Körper (Ecken und Flächen, jede Fläche gegen den Uhrzeigersinn oder im Uhrzeigersinn): sichtbare Flächen getönt, verdeckte Kanten gestrichelt. */
function solid(verts: V3[], faces: number[][], size: { w: number; h: number }, m = { l: 40, t: 16, r: 70, b: 28 }): Solid {
  const proj = (v: V3): [number, number] => [v[0] + OBL * v[1], v[2] + OBL * v[1]];
  const raw = verts.map(proj);
  const [minX, maxX] = [Math.min(...raw.map((p) => p[0])), Math.max(...raw.map((p) => p[0]))];
  const [minY, maxY] = [Math.min(...raw.map((p) => p[1])), Math.max(...raw.map((p) => p[1]))];
  const k = Math.min(size.w / (maxX - minX || 1), size.h / (maxY - minY || 1));
  const P = (v: V3): [number, number] => {
    const [x, y] = proj(v);
    return [m.l + (x - minX) * k, m.t + (maxY - y) * k];
  };
  const centroid = verts.reduce<V3>((s, v) => [s[0] + v[0] / verts.length, s[1] + v[1] / verts.length, s[2] + v[2] / verts.length], [0, 0, 0]);
  const visible = faces.map((f) => {
    const vs = f.map((i) => verts[i]!);
    let n: V3 = [0, 0, 0];
    for (let i = 0; i < vs.length; i++) {
      const [p, q] = [vs[i]!, vs[(i + 1) % vs.length]!];
      n = [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])];
    }
    const mid = vs.reduce<V3>((s, v) => [s[0] + v[0] / vs.length, s[1] + v[1] / vs.length, s[2] + v[2] / vs.length], [0, 0, 0]);
    if (n[0] * (mid[0] - centroid[0]) + n[1] * (mid[1] - centroid[1]) + n[2] * (mid[2] - centroid[2]) < 0) n = [-n[0], -n[1], -n[2]];
    const len = hypot(...n) || 1;
    const dot = (n[0] * VIEW[0] + n[1] * VIEW[1] + n[2] * VIEW[2]) / len;
    return { show: dot > 1e-9, tone: n[2] / len };
  });
  let s = '';
  faces.forEach((f, i) => {
    if (visible[i]!.show) s += poly(f.map((j) => P(verts[j]!)), ` fill="${ACCENT}" fill-opacity="${fmt(0.12 + 0.2 * Math.max(0, visible[i]!.tone))}"`);
  });
  const edges = new Map<string, boolean>();
  faces.forEach((f, i) =>
    f.forEach((a, j) => {
      const b = f[(j + 1) % f.length]!;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edges.set(key, (edges.get(key) ?? false) || visible[i]!.show);
    }),
  );
  let hidden = '';
  let front = '';
  for (const [key, show] of edges) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    const [p, q] = [P(verts[a]!), P(verts[b]!)];
    if (show) front += line(p[0], p[1], q[0], q[1], 2, ' stroke-linejoin="round"');
    else hidden += line(p[0], p[1], q[0], q[1], 1, dashed);
  }
  return { w: size.w + m.l + m.r, h: size.h + m.t + m.b, body: hidden + s + front, P };
}
const mid2 = (p: [number, number], q: [number, number]): [number, number] => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
/** Maßangabe `r = 3`; Gesuchtes nur als Buchstabe in Akzentfarbe. */
const dimText = (x: number, y: number, name: string, value: number, anchor: string, sought: boolean) =>
  text(x, y, sought ? name : `${name} = ${de(value)}`, 11, anchor, sought ? ` fill="${ACCENT}" font-weight="700"` : '');
/** Alle Maße positiv und nicht zu verschieden. */
function checkDims(v: number[], ratio: number): void {
  need(v.every((x) => x > 0 && x <= 1_000_000), 'Maße müssen positiv sein (höchstens 1 000 000)');
  need(Math.max(...v) / Math.min(...v) <= ratio, `Maße dürfen sich höchstens um das ${ratio}fache unterscheiden`);
}
const soughtAlt = (g: number, names: string[]) => (g ? `, gesucht ist ${names[g - 1]}` : '');

// ---- Stochastik

const binom = (n: number, k: number): number => {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return Math.round(c);
};

const PLUS_FIGURES: Record<string, FigureDef> = {
  graph: {
    label: 'Funktionsgraph',
    usage: `graph(xmin; xmax; ymin; ymax; ${CURVE_USAGE}; …) – Koordinatensystem (Grenzen in halben Schritten) mit 1 bis 3 Kurven f, g, h; weitere Kurven mit je vier Werten anhängen. Polstellen und Definitionslücken werden unterbrochen`,
    min: 8,
    max: 16,
    check: (a) => {
      need(a.length % 4 === 0, 'Jede Kurve braucht vier Werte: typ; a; b; c');
      checkWindow(a);
      chunk4(a.slice(4)).forEach(checkCurve);
    },
    draw: (a) => curveFigure(a, chunk4(a.slice(4))),
    alt: (a) => `Funktionsgraph, ${windowAlt(a)}: ${curvesAlt(chunk4(a.slice(4)))}`,
  },
  kurvenpunkte: {
    label: 'Funktionsgraph mit Punkten',
    usage: `kurvenpunkte(xmin; xmax; ymin; ymax; ${CURVE_USAGE}; x1; x2; …) – eine Kurve f mit bis zu 4 Punkten A, B, C, D bei x1, x2 … auf der Kurve, mit gestrichelten Linien zu den Achsen`,
    min: 9,
    max: 12,
    check: (a) => {
      checkWindow(a);
      checkCurve(a.slice(4, 8));
      const f = curveFn(a.slice(4, 8));
      a.slice(8).forEach((x, i) => needPoint(f, x, a, `Punkt ${LETTER(i)}`));
    },
    draw: (a) =>
      curveFigure(a, [a.slice(4, 8)], (P, f) => {
        let inner = '';
        a.slice(8).forEach((x, i) => {
          const [px, py] = [P.X(x), P.Y(f(x))];
          inner += line(px, py, px, P.Y(P.ay), 0.9, dashed) + line(px, py, P.X(P.ax), py, 0.9, dashed) + marker(px, py) + text(px + 6, py - 6, LETTER(i), 12, 'start', ` font-weight="700" fill="${ACCENT}"`);
        });
        return { inner };
      }),
    alt: (a) => `Funktionsgraph, ${windowAlt(a)}: ${curvesAlt([a.slice(4, 8)])}; Punkte ${a.slice(8).map((x, i) => `${LETTER(i)} bei x = ${de(x)}`).join(', ')}`,
  },
  tangente: {
    label: 'Funktionsgraph mit Tangente',
    usage: `tangente(xmin; xmax; ymin; ymax; ${CURVE_USAGE}; x0) – Kurve f mit Berührpunkt P bei x0 und ihrer Tangente`,
    min: 9,
    max: 9,
    check: (a) => {
      checkWindow(a);
      checkCurve(a.slice(4, 8));
      const f = curveFn(a.slice(4, 8));
      needPoint(f, a[8]!, a, 'Der Berührpunkt P');
      const m = (f(a[8]! + 1e-6) - f(a[8]! - 1e-6)) / 2e-6;
      need(Number.isFinite(m) && Math.abs(m) <= 1000, 'An dieser Stelle gibt es keine brauchbare Tangente');
    },
    draw: (a) =>
      curveFigure(a, [a.slice(4, 8)], (P, f) => {
        const x0 = a[8]!;
        const y0 = f(x0);
        const m = (f(x0 + 1e-6) - f(x0 - 1e-6)) / 2e-6;
        const [xa, xb] = [a[0]! - 1, a[1]! + 1];
        const [px, py] = [P.X(x0), P.Y(y0)];
        return { inner: line(P.X(xa), P.Y(y0 + m * (xa - x0)), P.X(xb), P.Y(y0 + m * (xb - x0)), 2, ` stroke="${PALETTE[1]}"`) + marker(px, py) + text(px + 6, py - 7, 'P', 12, 'start', ` font-weight="700" fill="${ACCENT}"`) };
      }),
    alt: (a) => `Funktionsgraph, ${windowAlt(a)}: ${curvesAlt([a.slice(4, 8)])}; im Punkt P bei x = ${de(a[8]!)} ist die Tangente eingezeichnet`,
  },
  flaeche: {
    label: 'Fläche unter einem Graphen',
    usage: `flaeche(xmin; xmax; ymin; ymax; ${CURVE_USAGE}; von; bis) – Kurve f mit schraffierter Fläche zwischen Kurve und x-Achse von x = von bis x = bis`,
    min: 10,
    max: 10,
    check: (a) => {
      checkWindow(a);
      checkCurve(a.slice(4, 8));
      const [lo, hi] = [a[8]!, a[9]!];
      need(lo < hi && lo >= a[0]! && hi <= a[1]!, 'Die Fläche muss zwischen von < bis innerhalb des Zeichenbereichs liegen');
      const f = curveFn(a.slice(4, 8));
      for (let i = 0; i <= 40; i++) need(Number.isFinite(f(lo + ((hi - lo) * i) / 40)), 'Die Funktion muss zwischen von und bis definiert sein');
    },
    draw: (a) =>
      curveFigure(a, [a.slice(4, 8)], (P, f) => {
        const [lo, hi] = [a[8]!, a[9]!];
        const range = a[3]! - a[2]!;
        const clamp = (y: number) => Math.max(a[2]! - range, Math.min(a[3]! + range, y));
        const pts: [number, number][] = [[P.X(lo), P.Y(0)]];
        for (let i = 0; i <= 120; i++) {
          const x = lo + ((hi - lo) * i) / 120;
          pts.push([P.X(x), P.Y(clamp(f(x)))]);
        }
        pts.push([P.X(hi), P.Y(0)]);
        const under = poly(pts, ` fill="${ACCENT}" fill-opacity="0.28"`) + line(P.X(lo), P.Y(0), P.X(lo), P.Y(clamp(f(lo))), 1.2, ` stroke="${ACCENT}"`) + line(P.X(hi), P.Y(0), P.X(hi), P.Y(clamp(f(hi))), 1.2, ` stroke="${ACCENT}"`);
        const lab = (x: number) => text(P.X(x), P.Y(P.ay) + 26, de(x), 10, 'middle', ` font-weight="700" fill="${ACCENT}"`);
        return { under, outer: lab(lo) + lab(hi) };
      }),
    alt: (a) => `Funktionsgraph, ${windowAlt(a)}: ${curvesAlt([a.slice(4, 8)])}; schraffiert ist die Fläche zwischen Kurve und x-Achse von x = ${de(a[8]!)} bis x = ${de(a[9]!)}`,
  },
  rechtwinklig: {
    label: 'Rechtwinkliges Dreieck',
    usage: 'rechtwinklig(a; b; zeigen; winkel) – Dreieck ABC mit rechtem Winkel bei C, Katheten a (unten) und b (links), Hypotenuse c, maßstäblich. zeigen (Vorgabe 7): Summe aus 1 = Wert von a, 2 = Wert von b, 4 = Wert von c; ohne Wert steht nur der Buchstabe (gesucht). winkel (Vorgabe 0): 0 keiner, 1 α mit Wert, 2 β mit Wert, 3 α als Zeichen, 4 β als Zeichen, 5 beide als Zeichen',
    min: 2,
    max: 4,
    check: ([a, b, z = 7, w = 0]) => {
      need(a! > 0 && b! > 0 && Math.max(a!, b!) / Math.min(a!, b!) <= 8, 'Die Katheten müssen positiv sein und dürfen sich höchstens um das Achtfache unterscheiden');
      intIn(z, 0, 7, 'Zeigen');
      intIn(w, 0, 5, 'Winkel');
    },
    draw: ([a, b, z = 7, w = 0]) => {
      const c = hypot(a!, b!);
      const fit = fitPoints([[0, 0], [a!, 0], [0, b!]], 220, 150, 34);
      const [C, B, A] = [[0, 0], [a!, 0], [0, b!]].map((p) => fit.at(p as [number, number])) as [[number, number], [number, number], [number, number]];
      const center: [number, number] = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
      let s = poly([A, B, C], LIGHT) + `<path d="M${fmt(C[0] + 10)} ${fmt(C[1])} v-10 h-10" fill="none" stroke="${INK}" stroke-width="1.2"/>`;
      const lab = (p: [number, number], q: [number, number], name: string, value: number, bit: number) => (z! & bit ? sideLabel(p, q, center, `${name} = ${de(value)}`) : accentLabel(sideLabel(p, q, center, name)));
      s += lab(B, C, 'a', a!, 1) + lab(A, C, 'b', b!, 2) + lab(A, B, 'c', c, 4);
      const vertex = (p: [number, number], name: string) => sideLabel(p, p, center, name, 12).replace('font-size="11"', 'font-size="12" font-weight="700"');
      s += vertex(A, 'A') + vertex(B, 'B') + vertex(C, 'C');
      const alpha = (Math.atan2(a!, b!) / RAD);
      const beta = 90 - alpha;
      if (w === 1) s += angleMark(A[0], A[1], -90, -90 + alpha, `${de(round1(alpha))}°`);
      if (w === 3 || w === 5) s += angleMark(A[0], A[1], -90, -90 + alpha, 'α');
      if (w === 2) s += angleMark(B[0], B[1], 180 - beta, 180, `${de(round1(beta))}°`);
      if (w === 4 || w === 5) s += angleMark(B[0], B[1], 180 - beta, 180, 'β');
      return { w: fit.width + 70, h: fit.height, body: `<g transform="translate(22 0)">${s}</g>` };
    },
    alt: ([a, b, z = 7, w = 0]) => {
      const c = hypot(a!, b!);
      const sides = [`a${z & 1 ? ` = ${de(a!)}` : ' (gesucht)'}`, `b${z & 2 ? ` = ${de(b!)}` : ' (gesucht)'}`, `c${z & 4 ? ` = ${de(Math.round(c * 1000) / 1000)}` : ' (gesucht)'}`];
      const alpha = Math.atan2(a!, b!) / RAD;
      const angles = ['', `Winkel α = ${de(round1(alpha))}°`, `Winkel β = ${de(round1(90 - alpha))}°`, 'Winkel α eingezeichnet', 'Winkel β eingezeichnet', 'Winkel α und β eingezeichnet'][w]!;
      return `Rechtwinkliges Dreieck ABC mit rechtem Winkel bei C, Katheten a (gegenüber A) und b, Hypotenuse c: ${sides.join(', ')}${angles ? `; ${angles}` : ''}`;
    },
  },
  strahlensatz: {
    label: 'Strahlensatzfigur',
    usage: 'strahlensatz(sa; ac; sb; bd; ab; cd; zeigen; gesucht) – zwei Strahlen von S, geschnitten von den Parallelen AB und CD (A, C auf dem linken, B, D auf dem rechten Strahl); Längen SA, AC, SB, BD, AB, CD müssen zum Strahlensatz passen (sa · bd = ac · sb und ab · (sa + ac) = cd · sa). zeigen (Vorgabe 63): Summe der Bits 1 SA, 2 AC, 4 SB, 8 BD, 16 AB, 32 CD, deren Wert dasteht; gesucht (Vorgabe 0): 1–6 in dieser Reihenfolge, steht als „x“',
    min: 6,
    max: 8,
    check: ([p, q, r, s, u, v, z = 63, g = 0]) => {
      need([p, q, r, s, u, v].every((x) => x! > 0 && x! <= 1_000_000), 'Alle Längen müssen positiv sein');
      need(Math.abs(p! * s! - q! * r!) <= 1e-5 * Math.max(1, p! * s!) && Math.abs(u! * (p! + q!) - v! * p!) <= 1e-5 * Math.max(1, u! * (p! + q!)), 'Die Längen passen nicht zum Strahlensatz (SA · BD = AC · SB und AB · SC = CD · SA)');
      need(Math.max(p! / (p! + q!), q! / (p! + q!)) <= 0.9 && p! / (p! + q!) >= 0.1, 'A darf nicht zu nah an S oder C liegen');
      intIn(z, 0, 63, 'Zeigen');
      intIn(g, 0, 6, 'Gesucht');
    },
    draw: ([p, q, r, s, u, v, z = 63, g = 0]) => {
      const spread = 28 * RAD;
      const [d1, d2]: [number, number][] = [[-Math.sin(spread), -Math.cos(spread)], [Math.sin(spread), -Math.cos(spread)]];
      const [l1, l2] = [p! + q!, r! + s!];
      const t = p! / (p! + q!);
      const S: [number, number] = [0, 0];
      const C: [number, number] = [d1[0] * l1, d1[1] * l1];
      const D: [number, number] = [d2[0] * l2, d2[1] * l2];
      const A: [number, number] = [C[0] * t, C[1] * t];
      const B: [number, number] = [D[0] * t, D[1] * t];
      const fit = fitPoints([S, C, D], 230, 170, 36);
      const [Ss, As, Bs, Cs, Ds] = [S, A, B, C, D].map(fit.at) as [[number, number], [number, number], [number, number], [number, number], [number, number]];
      const center: [number, number] = [(Ss[0] + Cs[0] + Ds[0]) / 3, (Ss[1] + Cs[1] + Ds[1]) / 3];
      const ext = (from: [number, number], to: [number, number]): [number, number] => {
        const l = hypot(to[0] - from[0], to[1] - from[1]) || 1;
        return [to[0] + ((to[0] - from[0]) / l) * 14, to[1] + ((to[1] - from[1]) / l) * 14];
      };
      let s2 = poly([Ss, Cs, Ds], ` fill="${ACCENT}" fill-opacity="0.1"`);
      const [E1, E2] = [ext(Ss, Cs), ext(Ss, Ds)];
      s2 += line(Ss[0], Ss[1], E1[0], E1[1], 2) + line(Ss[0], Ss[1], E2[0], E2[1], 2) + line(As[0], As[1], Bs[0], Bs[1], 2, ` stroke="${ACCENT}"`) + line(Cs[0], Cs[1], Ds[0], Ds[1], 2, ` stroke="${ACCENT}"`);
      const items: [[number, number], [number, number], number, number][] = [[Ss, As, p!, 1], [As, Cs, q!, 2], [Ss, Bs, r!, 4], [Bs, Ds, s!, 8], [As, Bs, u!, 16], [Cs, Ds, v!, 32]];
      items.forEach(([P1, P2, value, bit], i) => {
        if (g === i + 1) s2 += accentLabel(sideLabel(P1, P2, center, 'x'));
        else if (z! & bit) s2 += sideLabel(P1, P2, center, de(value));
      });
      const vertex = (p0: [number, number], name: string) => sideLabel(p0, p0, center, name, 11).replace('font-size="11"', 'font-size="12" font-weight="700"') + `<circle cx="${fmt(p0[0])}" cy="${fmt(p0[1])}" r="2.4" fill="${INK}"/>`;
      s2 += vertex(Ss, 'S') + vertex(As, 'A') + vertex(Bs, 'B') + vertex(Cs, 'C') + vertex(Ds, 'D');
      return { w: fit.width + 20, h: fit.height, body: s2 };
    },
    alt: ([p, q, r, s, u, v, z = 63, g = 0]) => {
      const names = ['SA', 'AC', 'SB', 'BD', 'AB', 'CD'];
      const vals = [p!, q!, r!, s!, u!, v!];
      const shown = names.flatMap((n, i) => (g === i + 1 ? [] : z & (1 << i) ? [`${n} = ${de(vals[i]!)}`] : []));
      return `Strahlensatzfigur: zwei Strahlen von S, geschnitten von den Parallelen AB und CD${shown.length ? `; ${shown.join(', ')}` : ''}${g ? `; gesucht ist ${names[g - 1]}` : ''}`;
    },
  },
  streckung: {
    label: 'Zentrische Streckung',
    usage: 'streckung(k; zx; zy; ax; ay; bx; by; cx; cy; bild) – Dreieck ABC mit Streckzentrum Z und Streckfaktor k (|k| von 0,25 bis 5, auch negativ); Koordinaten in halben Schritten von −12 bis 12. bild (Vorgabe 1): 1 zeichnet das Bild A′B′C′ mit den Strahlen, 0 nur Original und Zentrum',
    min: 9,
    max: 10,
    check: ([k, ...r]) => {
      need(Math.abs(k!) >= 0.25 && Math.abs(k!) <= 5, 'Der Streckfaktor muss zwischen 0,25 und 5 (oder −5 und −0,25) liegen');
      const pts = r.slice(0, 8);
      for (const v of pts) need(Math.abs(v) <= 12 && int(v * 2), 'Koordinaten müssen Vielfache von 0,5 zwischen −12 und 12 sein');
      intIn(r[8] ?? 1, 0, 1, 'Bild');
      const all = streckungPoints([k!, ...r]);
      for (const ax of [0, 1]) need(Math.max(...all.map((p) => p[ax]!)) - Math.min(...all.map((p) => p[ax]!)) <= 22, 'Das Bild ist zu groß für das Gitter');
    },
    draw: (args) => {
      const [k, zx, zy] = args as [number, number, number];
      const all = streckungPoints(args);
      const lo = (i: number) => Math.floor(Math.min(...all.map((p) => p[i]!)) - 1);
      const hi = (i: number) => Math.ceil(Math.max(...all.map((p) => p[i]!)) + 1);
      const P = plane(lo(0), hi(0), lo(1), hi(1), { uniform: true, step: hi(0) - lo(0) > 14 || hi(1) - lo(1) > 14 ? 2 : 1 });
      const orig = [0, 1, 2].map((i) => [args[3 + 2 * i]!, args[4 + 2 * i]!] as [number, number]);
      const img = orig.map(([x, y]): [number, number] => [zx + k * (x - zx), zy + k * (y - zy)]);
      const sc = (p: [number, number]): [number, number] => [P.X(p[0]), P.Y(p[1])];
      let s = P.base;
      const showImage = (args[9] ?? 1) === 1;
      if (showImage)
        orig.forEach((o, i) => {
          const [z, a, b] = [sc([zx, zy]), sc(o), sc(img[i]!)];
          s += line(z[0], z[1], a[0], a[1], 1, ` stroke-opacity="0.6"${dashed}`) + line(z[0], z[1], b[0], b[1], 1, ` stroke-opacity="0.6"${dashed}`);
        });
      const tri = (pts: [number, number][], color: string, names: string[]) => {
        const q = pts.map(sc);
        let t = poly(q, ` fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="2" stroke-linejoin="round"`);
        q.forEach(([x, y], i) => (t += marker(x, y, color) + text(x + 6, y - 6, names[i]!, 12, 'start', ` font-weight="700" fill="${color}"`)));
        return t;
      };
      s += tri(orig, ACCENT, ['A', 'B', 'C']);
      if (showImage) s += tri(img, PALETTE[2]!, ['A′', 'B′', 'C′']);
      const z = sc([zx, zy]);
      s += `<circle cx="${fmt(z[0])}" cy="${fmt(z[1])}" r="3.6" fill="${INK}"/>` + text(z[0] - 6, z[1] - 8, 'Z', 12, 'end', ' font-weight="700"');
      return { w: P.w, h: P.h, body: s };
    },
    alt: (args) => {
      const [, zx, zy] = args as [number, number, number];
      const p = (i: number) => `${LETTER(i)}(${de(args[3 + 2 * i]!)}|${de(args[4 + 2 * i]!)})`;
      return `Zentrische Streckung im Gitter: Streckzentrum Z(${de(zx)}|${de(zy)}), Dreieck ${p(0)}, ${p(1)}, ${p(2)}${(args[9] ?? 1) === 1 ? ', dazu das Bilddreieck A′B′C′ mit Strahlen vom Zentrum' : ''}`;
    },
  },
  prisma: {
    label: 'Dreiecksprisma',
    usage: 'prisma(a; b; h; gesucht) – gerades Prisma mit rechtwinkligem Dreieck als Grundfläche (Katheten a vorn und b nach hinten, rechter Winkel rechts unten) und Höhe h im Schrägbild; gesucht (Vorgabe 0): 1 = a, 2 = b, 3 = h steht nur als Buchstabe',
    min: 3,
    max: 4,
    check: ([a, b, h, g = 0]) => {
      checkDims([a!, b!, h!], 8);
      intIn(g, 0, 3, 'Gesucht');
    },
    draw: ([a, b, h, g = 0]) => {
      const m = Math.max(a!, b!, h!);
      const [A, B, H] = [(a! / m) * 150, (b! / m) * 150, (h! / m) * 150];
      const V: V3[] = [[0, 0, 0], [A, 0, 0], [A, B, 0], [0, 0, H], [A, 0, H], [A, B, H]];
      const sol = solid(V, [[0, 2, 1], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], { w: 150 + OBL * B, h: 150 * ((h! + OBL * b!) / m) });
      const [p0, p1, p2, p3] = [sol.P(V[0]!), sol.P(V[1]!), sol.P(V[2]!), sol.P(V[3]!)];
      const mb = mid2(p1, p2);
      const ma = mid2(p0, p1);
      const mh = mid2(p0, p3);
      return { w: sol.w, h: sol.h, body: sol.body + dimText(ma[0], ma[1] + 16, 'a', a!, 'middle', g === 1) + dimText(mb[0] + 8, mb[1] + 14, 'b', b!, 'start', g === 2) + dimText(mh[0] - 6, mh[1] + 4, 'h', h!, 'end', g === 3) };
    },
    alt: ([a, b, h, g = 0]) => `Dreiecksprisma im Schrägbild, Grundfläche rechtwinkliges Dreieck mit den Katheten a${g === 1 ? '' : ` = ${de(a!)}`} und b${g === 2 ? '' : ` = ${de(b!)}`}, Höhe h${g === 3 ? '' : ` = ${de(h!)}`}${soughtAlt(g, ['a', 'b', 'h'])}`,
  },
  pyramide: {
    label: 'Pyramide',
    usage: 'pyramide(a; b; h; gesucht) – gerade Pyramide mit rechteckiger Grundfläche a (vorn) mal b (nach hinten) und Höhe h (gestrichelt, Spitze über der Mitte) im Schrägbild; gesucht (Vorgabe 0): 1 = a, 2 = b, 3 = h steht nur als Buchstabe',
    min: 3,
    max: 4,
    check: ([a, b, h, g = 0]) => {
      checkDims([a!, b!, h!], 6);
      intIn(g, 0, 3, 'Gesucht');
    },
    draw: ([a, b, h, g = 0]) => {
      const m = Math.max(a!, b!, h!);
      const [A, B, H] = [(a! / m) * 150, (b! / m) * 150, (h! / m) * 150];
      const V: V3[] = [[0, 0, 0], [A, 0, 0], [A, B, 0], [0, B, 0], [A / 2, B / 2, H]];
      const sol = solid(V, [[0, 3, 2, 1], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], { w: 150 + OBL * B, h: 150 * ((h! + OBL * b!) / m) });
      const [p0, p1, p2, apex] = [sol.P(V[0]!), sol.P(V[1]!), sol.P(V[2]!), sol.P(V[4]!)];
      const base = sol.P([A / 2, B / 2, 0]);
      const ma = mid2(p0, p1);
      const mb = mid2(p1, p2);
      const mh = mid2(apex, base);
      const body = sol.body + line(apex[0], apex[1], base[0], base[1], 1.4, ` stroke="${ACCENT}"${dashed}`) + `<circle cx="${fmt(base[0])}" cy="${fmt(base[1])}" r="2" fill="${ACCENT}"/>`;
      return { w: sol.w, h: sol.h, body: body + dimText(ma[0], ma[1] + 16, 'a', a!, 'middle', g === 1) + dimText(mb[0] + 8, mb[1] + 14, 'b', b!, 'start', g === 2) + dimText(mh[0] + 6, mh[1] + 4, 'h', h!, 'start', g === 3) };
    },
    alt: ([a, b, h, g = 0]) => `Pyramide im Schrägbild mit rechteckiger Grundfläche a${g === 1 ? '' : ` = ${de(a!)}`} mal b${g === 2 ? '' : ` = ${de(b!)}`} und Höhe h${g === 3 ? '' : ` = ${de(h!)}`}${soughtAlt(g, ['a', 'b', 'h'])}`,
  },
  zylinder: {
    label: 'Zylinder',
    usage: 'zylinder(r; h; gesucht) – Zylinder im Schrägbild mit Radius r und Höhe h; gesucht (Vorgabe 0): 1 = r, 2 = h steht nur als Buchstabe',
    min: 2,
    max: 3,
    check: ([r, h, g = 0]) => {
      need(r! > 0 && h! > 0 && r! <= 1_000_000 && h! <= 1_000_000 && h! / r! >= 0.25 && h! / r! <= 8, 'Radius und Höhe müssen positiv sein; die Höhe darf höchstens das Achtfache und mindestens ein Viertel des Radius betragen');
      intIn(g, 0, 2, 'Gesucht');
    },
    draw: ([r, h, g = 0]) => {
      const k = Math.min(75 / r!, 150 / (h! + 0.7 * r!));
      const [rx, hk] = [r! * k, h! * k];
      const ry = rx * 0.35;
      const [cx, ct] = [36 + rx, 18 + ry];
      const cb = ct + hk;
      const st = ` stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
      let s = `<path d="M${fmt(cx - rx)} ${fmt(ct)} L${fmt(cx - rx)} ${fmt(cb)} A${fmt(rx)} ${fmt(ry)} 0 0 0 ${fmt(cx + rx)} ${fmt(cb)} L${fmt(cx + rx)} ${fmt(ct)}" fill="${ACCENT}" fill-opacity="0.12"${st}/>`;
      s += `<path d="M${fmt(cx - rx)} ${fmt(cb)} A${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(cx + rx)} ${fmt(cb)}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="5 4"/>`;
      s += `<ellipse cx="${fmt(cx)}" cy="${fmt(ct)}" rx="${fmt(rx)}" ry="${fmt(ry)}" fill="${ACCENT}" fill-opacity="0.3"${st}/>`;
      s += line(cx, ct, cx + rx, ct, 1.4, ` stroke="${ACCENT}"${dashed}`) + `<circle cx="${fmt(cx)}" cy="${fmt(ct)}" r="2" fill="${ACCENT}"/>`;
      s += dimText(cx + rx / 2, ct + 14, 'r', r!, 'middle', g === 1) + dimText(cx + rx + 8, (ct + cb) / 2 + 4, 'h', h!, 'start', g === 2);
      return { w: cx + rx + 70, h: cb + ry + 22, body: s };
    },
    alt: ([r, h, g = 0]) => `Zylinder im Schrägbild mit Radius r${g === 1 ? '' : ` = ${de(r!)}`} und Höhe h${g === 2 ? '' : ` = ${de(h!)}`}${soughtAlt(g, ['r', 'h'])}`,
  },
  kegel: {
    label: 'Kegel',
    usage: 'kegel(r; h; gesucht) – Kegel im Schrägbild mit Radius r und Höhe h (gestrichelt); gesucht (Vorgabe 0): 1 = r, 2 = h steht nur als Buchstabe',
    min: 2,
    max: 3,
    check: ([r, h, g = 0]) => {
      need(r! > 0 && h! > 0 && r! <= 1_000_000 && h! <= 1_000_000 && h! / r! >= 0.5 && h! / r! <= 8, 'Radius und Höhe müssen positiv sein; die Höhe darf höchstens das Achtfache und mindestens die Hälfte des Radius betragen');
      intIn(g, 0, 2, 'Gesucht');
    },
    draw: ([r, h, g = 0]) => {
      const k = Math.min(75 / r!, 160 / (h! + 0.35 * r!));
      const [rx, hk] = [r! * k, h! * k];
      const ry = rx * 0.35;
      const cx = 36 + rx;
      const apexY = 16;
      const cb = apexY + hk;
      // Berührpunkte der Mantellinien an der Grundellipse (Pol des Spitzenpunkts).
      const yt = cb - (ry * ry) / hk;
      const xt = rx * Math.sqrt(1 - (ry * ry) / (hk * hk));
      const st = ` stroke="${INK}" stroke-width="2" stroke-linejoin="round"`;
      let s = `<path d="M${fmt(cx)} ${fmt(apexY)} L${fmt(cx - xt)} ${fmt(yt)} A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + xt)} ${fmt(yt)} Z" fill="${ACCENT}" fill-opacity="0.15"${st}/>`;
      s += `<path d="M${fmt(cx - xt)} ${fmt(yt)} A${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(cx + xt)} ${fmt(yt)}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="5 4"/>`;
      s += line(cx, apexY, cx, cb, 1.4, ` stroke="${ACCENT}"${dashed}`) + line(cx, cb, cx + rx, cb, 1.4, ` stroke="${ACCENT}"${dashed}`) + `<circle cx="${fmt(cx)}" cy="${fmt(cb)}" r="2" fill="${ACCENT}"/>`;
      s += dimText(cx + rx / 2, cb + 14, 'r', r!, 'middle', g === 1) + dimText(cx + 6, (apexY + cb) / 2 + 4, 'h', h!, 'start', g === 2);
      return { w: cx + rx + 60, h: cb + ry + 24, body: s };
    },
    alt: ([r, h, g = 0]) => `Kegel im Schrägbild mit Radius r${g === 1 ? '' : ` = ${de(r!)}`} und Höhe h${g === 2 ? '' : ` = ${de(h!)}`}${soughtAlt(g, ['r', 'h'])}`,
  },
  kugel: {
    label: 'Kugel',
    usage: 'kugel(r; gesucht) – Kugel mit Äquator und Radius r; gesucht (Vorgabe 0): 1 steht r nur als Buchstabe',
    min: 1,
    max: 2,
    check: ([r, g = 0]) => {
      need(r! > 0 && r! <= 1_000_000, 'Der Radius muss positiv sein (höchstens 1 000 000)');
      intIn(g, 0, 1, 'Gesucht');
    },
    draw: ([r, g = 0]) => {
      const [R, cx, cy] = [62, 74, 74];
      const ry = R * 0.3;
      const st = ` stroke="${INK}" stroke-width="2"`;
      let s = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${ACCENT}" fill-opacity="0.15"${st}/>`;
      s += `<path d="M${cx - R} ${cy} A${R} ${fmt(ry)} 0 0 0 ${cx + R} ${cy}" fill="none" stroke="${INK}" stroke-width="1.4"/>`;
      s += `<path d="M${cx - R} ${cy} A${R} ${fmt(ry)} 0 0 1 ${cx + R} ${cy}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="5 4"/>`;
      s += line(cx, cy, cx + R, cy, 1.6, ` stroke="${ACCENT}"`) + `<circle cx="${cx}" cy="${cy}" r="2.6" fill="${ACCENT}"/>`;
      s += dimText(cx + R / 2, cy - 6, 'r', r!, 'middle', g === 1);
      return { w: 2 * R + 24, h: 2 * R + 24, body: s };
    },
    alt: ([r, g = 0]) => `Kugel mit Radius r${g === 1 ? ' (gesucht)' : ` = ${de(r!)}`}`,
  },
  zylindernetz: {
    label: 'Netz eines Zylinders',
    usage: 'zylindernetz(r; h; gesucht) – Netz aus Rechteck (Länge 2 · π · r, Höhe h) und zwei Kreisen mit Radius r; gesucht (Vorgabe 0): 1 = r, 2 = h steht nur als Buchstabe',
    min: 2,
    max: 3,
    check: ([r, h, g = 0]) => {
      need(r! > 0 && h! > 0 && r! <= 1_000_000 && h! <= 1_000_000 && h! / r! >= 0.25 && h! / r! <= 8, 'Radius und Höhe müssen positiv sein; die Höhe darf höchstens das Achtfache und mindestens ein Viertel des Radius betragen');
      intIn(g, 0, 2, 'Gesucht');
    },
    draw: ([r, h, g = 0]) => {
      const k = Math.min(200 / (2 * Math.PI * r!), 170 / (h! + 4 * r!));
      const [rr, W, H] = [r! * k, 2 * Math.PI * r! * k, h! * k];
      const [ox, oy] = [56, 10 + 2 * rr];
      const st = ` stroke="${INK}" stroke-width="2"`;
      let s = rect(ox, oy, W, H, ` fill="${ACCENT}" fill-opacity="0.15"${st} stroke-linejoin="round"`);
      for (const cy of [oy - rr, oy + H + rr]) {
        const cx = ox + rr + 0.5 * rr;
        s += `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(rr)}" fill="${ACCENT}" fill-opacity="0.3"${st}/>` + line(cx, cy, cx + rr, cy, 1.4, ` stroke="${ACCENT}"${dashed}`) + `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="2" fill="${ACCENT}"/>`;
      }
      s += dimText(ox + rr * 1.5 + rr / 2, oy - rr + 14, 'r', r!, 'middle', g === 1);
      s += dimText(ox - 6, oy + H / 2 + 4, 'h', h!, 'end', g === 2) + text(ox + W / 2, oy + H + 2 * rr + 16, '2 · π · r', 11);
      return { w: ox + W + 20, h: oy + H + 2 * rr + 24, body: s };
    },
    alt: ([r, h, g = 0]) => `Netz eines Zylinders: Rechteck mit Länge 2 · π · r und Höhe h${g === 2 ? '' : ` = ${de(h!)}`} mit zwei Kreisen vom Radius r${g === 1 ? '' : ` = ${de(r!)}`}${soughtAlt(g, ['r', 'h'])}`,
  },
  vierfeldertafel: {
    label: 'Vierfeldertafel',
    usage: 'vierfeldertafel(ab; anb; sa; nab; nanb; sna; sb; snb; ges) – Tafel zu den Ereignissen A und B (je Zeile: A∩B, A∩nicht B, Summe A; nicht A∩B, nicht A∩nicht B, Summe nicht A; Summe B, Summe nicht B, Gesamt), 9 Werte (Anzahlen oder Wahrscheinlichkeiten); −1 steht für eine Lücke („?“)',
    min: 9,
    max: 9,
    check: (v) => {
      for (const x of v) need(x === -1 || (x >= 0 && x <= 1_000_000_000), 'Werte der Vierfeldertafel sind nicht negativ; −1 steht für eine Lücke');
      const sum3 = (a: number, b: number, c: number) => (v[a]! < 0 || v[b]! < 0 || v[c]! < 0 ? true : Math.abs(v[a]! + v[b]! - v[c]!) <= 1e-5 * Math.max(1, v[c]!));
      need([[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8]].every(([a, b, c]) => sum3(a!, b!, c!)), 'Die Werte der Vierfeldertafel gehen nicht auf (Zeilen und Spalten müssen sich zur Summe addieren)');
    },
    draw: (v) => {
      const [hw, cw, rh] = [66, 64, 30];
      const [ox, oy] = [8, 8];
      let s = '';
      const heads = ['B', 'nicht B', 'Summe'];
      const rows = ['A', 'nicht A', 'Summe'];
      s += rect(ox + hw + 2 * cw, oy, cw, rh * 4, ` fill="${INK}" fill-opacity="0.06"`) + rect(ox, oy + 3 * rh, hw + 3 * cw, rh, ` fill="${INK}" fill-opacity="0.06"`);
      for (let c = 0; c < 3; c++) s += text(ox + hw + c * cw + cw / 2, oy + rh / 2 + 4, heads[c]!, 11, 'middle', ' font-weight="700"');
      for (let r = 0; r < 3; r++) s += text(ox + hw / 2, oy + (r + 1) * rh + rh / 2 + 4, rows[r]!, 11, 'middle', ' font-weight="700"');
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const x = v[r * 3 + c]!;
          s += text(ox + hw + c * cw + cw / 2, oy + (r + 1) * rh + rh / 2 + 4.5, x < 0 ? '?' : de(x), 13, 'middle', x < 0 ? ` font-weight="700" fill="${ACCENT}"` : '');
        }
      for (let i = 0; i <= 4; i++) s += line(ox, oy + i * rh, ox + hw + 3 * cw, oy + i * rh, i === 1 ? 1.6 : 0.8, ' stroke-opacity="0.7"');
      for (let i = 0; i <= 3; i++) s += line(ox + (i === 0 ? 0 : hw + (i - 1) * cw), oy, ox + (i === 0 ? 0 : hw + (i - 1) * cw), oy + 4 * rh, i === 1 ? 1.6 : 0.8, ' stroke-opacity="0.7"');
      s += line(ox + hw + 3 * cw, oy, ox + hw + 3 * cw, oy + 4 * rh, 0.8, ' stroke-opacity="0.7"');
      return { w: ox * 2 + hw + 3 * cw, h: oy * 2 + 4 * rh, body: s };
    },
    alt: (v) => {
      const names = ['A und B', 'A und nicht B', 'Summe A', 'nicht A und B', 'nicht A und nicht B', 'Summe nicht A', 'Summe B', 'Summe nicht B', 'Gesamt'];
      return `Vierfeldertafel: ${names.map((n, i) => `${n} ${v[i]! < 0 ? 'gesucht' : de(v[i]!)}`).join(', ')}`;
    },
  },
  histogramm: {
    label: 'Histogramm',
    usage: 'histogramm(start; breite; h1; h2; …) – 2 bis 10 aneinander grenzende Klassen gleicher Breite ab start mit den Häufigkeiten h1, h2 …; an den Klassengrenzen stehen Zahlen',
    min: 4,
    max: 12,
    check: ([start, w, ...h]) => {
      need(Math.abs(start!) <= 1_000_000 && w! > 0 && w! <= 1_000_000, 'Start und Klassenbreite müssen passen (Breite positiv)');
      need(h.every((x) => x >= 0 && x <= 1_000_000) && Math.max(...h) > 0, 'Häufigkeiten müssen zwischen 0 und 1 000 000 liegen, mindestens eine größer als 0');
    },
    draw: ([start, w, ...h]) => {
      const max = Math.max(...h);
      const step = niceStep(max);
      const top = Math.ceil(max / step) * step;
      const [x0, y0, hgt] = [40, 130, 110];
      const cw = Math.min(40, 260 / h.length);
      const width = x0 + h.length * cw + 22;
      let s = '';
      for (let t = 0; t <= top + 1e-9; t += step) {
        const y = y0 - (t / top) * hgt;
        s += line(x0, y, width - 12, y, 0.6, ' stroke-opacity="0.35"') + text(x0 - 5, y + 3.5, de(t), 9, 'end');
      }
      h.forEach((v, i) => {
        const bh = (v / top) * hgt;
        s += rect(x0 + i * cw, y0 - bh, cw, bh, ` fill="${ACCENT}" fill-opacity="0.55" stroke="${INK}" stroke-width="1.2"`);
      });
      for (let i = 0; i <= h.length; i++) s += line(x0 + i * cw, y0, x0 + i * cw, y0 + 4, 1.2) + text(x0 + i * cw, y0 + 15, de(start! + i * w!), 9);
      s += line(x0, y0, x0, y0 - hgt - 4, 1.5) + line(x0, y0, width - 12, y0, 1.5);
      return { w: width, h: 150, body: s };
    },
    alt: ([start, w, ...h]) => `Histogramm mit ${h.length} Klassen der Breite ${de(w!)} ab ${de(start!)}: ${h.map((v, i) => `${de(start! + i * w!)} bis ${de(start! + (i + 1) * w!)}: ${de(v)}`).join(', ')}`,
  },
  boxplot: {
    label: 'Boxplot',
    usage: 'boxplot(min; q1; median; q3; max; zahlen) – waagerechter Boxplot aus den fünf Kennwerten (aufsteigend) über einer Skala; zahlen (Vorgabe 0): 1 schreibt die fünf Werte dazu, sonst liest man sie an der Skala ab',
    min: 5,
    max: 6,
    check: ([lo, q1, m, q3, hi, z = 0]) => {
      need(lo! <= q1! && q1! <= m! && m! <= q3! && q3! <= hi!, 'Die fünf Werte müssen aufsteigend sein (min ≤ q1 ≤ median ≤ q3 ≤ max)');
      need(hi! > lo! && Math.abs(lo!) <= 1_000_000 && Math.abs(hi!) <= 1_000_000, 'Maximum und Minimum müssen verschieden und höchstens 1 000 000 groß sein');
      intIn(z, 0, 1, 'Zahlen');
    },
    draw: ([lo, q1, m, q3, hi, z = 0]) => {
      const step = niceStep(hi! - lo!);
      const [a, b] = [Math.floor(lo! / step - 1e-9) * step, Math.ceil(hi! / step + 1e-9) * step];
      const [x0, W, y0] = [20, 260, 70];
      const X = (v: number) => x0 + ((v - a) / (b - a)) * W;
      let s = line(x0, y0, x0 + W, y0, 1.6);
      for (const v of tickValues(a, b, step)) s += line(X(v), y0 - 3, X(v), y0 + 3, 1.2) + line(X(v), 12, X(v), y0, 0.6, ' stroke-opacity="0.25"') + text(X(v), y0 + 15, de(v), 9);
      s += line(X(lo!), 40, X(q1!), 40, 2) + line(X(q3!), 40, X(hi!), 40, 2) + line(X(lo!), 32, X(lo!), 48, 2) + line(X(hi!), 32, X(hi!), 48, 2);
      s += rect(X(q1!), 26, X(q3!) - X(q1!), 28, ` fill="${ACCENT}" fill-opacity="0.3" stroke="${INK}" stroke-width="2" stroke-linejoin="round"`) + line(X(m!), 26, X(m!), 54, 3, ` stroke="${ACCENT}"`);
      if (z === 1)
        [lo!, q1!, m!, q3!, hi!].forEach((v, i) => (s += text(X(v), i % 2 ? 20 : 12, de(v), 10, 'middle', ' font-weight="700"')));
      return { w: x0 + W + 24, h: y0 + 24, body: s };
    },
    alt: ([lo, q1, m, q3, hi, z = 0]) => (z === 1 ? `Boxplot: Minimum ${de(lo!)}, unteres Quartil ${de(q1!)}, Median ${de(m!)}, oberes Quartil ${de(q3!)}, Maximum ${de(hi!)}` : 'Boxplot mit Skala, die fünf Kennwerte sind an der Skala abzulesen'),
  },
  binomial: {
    label: 'Binomialverteilung',
    usage: 'binomial(n; p; von; bis) – Säulen der Wahrscheinlichkeiten P(X = k) für k = 0 bis n (n höchstens 30, 0 < p < 1) aus exakten Binomialkoeffizienten; von und bis (beide oder keines) färben die Säulen von k = von bis k = bis orange, die übrigen blau',
    min: 2,
    max: 4,
    check: ([n, p, lo, hi]) => {
      intIn(n!, 1, 30, 'n');
      need(p! > 0 && p! < 1, 'p muss zwischen 0 und 1 liegen');
      need((lo === undefined) === (hi === undefined), 'von und bis gehören zusammen');
      if (lo !== undefined) {
        intIn(lo, 0, n!, 'von');
        intIn(hi!, lo, n!, 'bis');
      }
    },
    draw: ([n, p, lo, hi]) => {
      const pm = Array.from({ length: n! + 1 }, (_, k) => binom(n!, k) * p! ** k * (1 - p!) ** (n! - k));
      const max = Math.max(...pm);
      const step = niceStep(max);
      const top = Math.ceil(max / step - 1e-9) * step;
      const [x0, y0, hgt] = [42, 130, 110];
      const cw = Math.min(30, 270 / (n! + 1));
      const width = x0 + (n! + 1) * cw + 20;
      let s = '';
      for (let t = 0; t <= top + 1e-9; t += step) {
        const y = y0 - (t / top) * hgt;
        s += line(x0, y, width - 10, y, 0.6, ' stroke-opacity="0.35"') + text(x0 - 5, y + 3.5, de(Math.round(t * 1e6) / 1e6), 9, 'end');
      }
      pm.forEach((v, k) => {
        const on = lo !== undefined && k >= lo && k <= hi!;
        const bh = (v / top) * hgt;
        s += rect(x0 + k * cw + cw * 0.1, y0 - bh, cw * 0.8, bh, ` fill="${on || lo === undefined ? ACCENT : PALETTE[2]}" fill-opacity="${on || lo === undefined ? 0.75 : 0.6}"`);
        if (n! <= 15 || k % 2 === 0) s += text(x0 + (k + 0.5) * cw, y0 + 13, String(k), 9);
      });
      s += line(x0, y0, x0, y0 - hgt - 4, 1.5) + line(x0, y0, width - 10, y0, 1.5) + text(width - 8, y0 + 13, 'k', 10, 'start', ' font-style="italic"');
      return { w: width + 6, h: 150, body: s };
    },
    alt: ([n, p, lo, hi]) => `Säulendiagramm der Binomialverteilung mit n = ${n} und p = ${de(p!)} für k = 0 bis ${n}${lo === undefined ? '' : `; die Säulen von k = ${lo} bis k = ${hi} sind hervorgehoben`}`,
  },
};
Object.assign(FIGURES, PLUS_FIGURES);
Object.assign(FIGURES, PHYSICS_FIGURES);
Object.assign(FIGURES, GEO_FIGURES);
Object.assign(FIGURES, ZONE_FIGURES);
Object.assign(FIGURES, MAP_FIGURES);
Object.assign(FIGURES, MUSIC_FIGURES);
Object.assign(FIGURES, CHEM_FIGURES);

/** Ecken von Original, Bild und Zentrum der Streckung. */
function streckungPoints([k, zx, zy, ...r]: number[]): [number, number][] {
  const orig = [0, 1, 2].map((i) => [r[2 * i]!, r[2 * i + 1]!] as [number, number]);
  return [[zx!, zy!], ...orig, ...((r[6] ?? 1) === 1 ? orig.map(([x, y]): [number, number] => [zx! + k! * (x - zx!), zy! + k! * (y - zy!)]) : [])];
}


/** Namen und Beschreibungen aller Zeichnungen (Hilfe im Hub, KI-Anleitung). */
export const FIGURE_HELP: readonly { name: string; label: string; usage: string }[] = Object.entries(FIGURES).map(([name, d]) => ({ name, label: d.label, usage: d.usage }));

const PREFIX = 'figur:';
const CODE = /^figur:([a-z]+)\(([^()]*)\)$/;

/** Ist dieser Bildwert eine erzeugte Zeichnung (`figur:…`)? */
export const isMathFigure = (image: string | undefined | null): image is string => !!image && image.startsWith(PREFIX);

/** Prüft Name, Anzahl und Werte; wirft `MathError` mit deutscher Meldung. */
export function checkFigure(fig: Figure): void {
  const def = Object.prototype.hasOwnProperty.call(FIGURES, fig.name) ? FIGURES[fig.name] : undefined;
  if (!def) throw new MathError(`Unbekanntes Bild „${fig.name}“ (bekannt: ${Object.keys(FIGURES).join(', ')})`);
  need(fig.args.length >= def.min && fig.args.length <= def.max, `${def.label} braucht ${def.min === def.max ? def.min : `${def.min} bis ${def.max}`} Werte: ${def.usage}`);
  need(fig.args.every((x) => Number.isFinite(x)), `${def.label}: Werte müssen Zahlen sein`);
  try {
    def.check(fig.args);
    // Probe bei Musikfiguren: Sie leiten aus ihren Werten weitere Töne ab (Terz, Quinte, nächste Stufe), die erst beim
    // Beschreiben außerhalb des Tonraums landen können.
    if (isMusicFigureName(fig.name)) def.alt(fig.args);
  } catch (e) {
    if (e instanceof MathError) throw e;
    throw new MathError(`${def.label}: Mit diesen Werten geht das nicht`);
  }
}

/** Name und Anzahl der Werte prüfen, bevor die Werte feststehen (beim Übersetzen einer Vorlage). */
export function checkFigureShape(name: string, count: number): void {
  const def = FIGURES[name];
  if (!def) throw new MathError(`Unbekanntes Bild „${name}“ (bekannt: ${Object.keys(FIGURES).join(', ')})`);
  need(count >= def.min && count <= def.max, `${def.label} braucht ${def.min === def.max ? def.min : `${def.min} bis ${def.max}`} Werte: ${def.usage}`);
}

/** Der Code im Bildfeld, z. B. `figur:uhr(3; 45)`. */
export function figureCode(fig: Figure): string {
  checkFigure(fig);
  const words = FIGURES[fig.name]!.words;
  if (words) return `${PREFIX}${fig.name}(${words.write(fig.args).join('; ')})`;
  return `${PREFIX}${fig.name}(${fig.args.map((x) => String(Math.round(x * 1e6) / 1e6)).join('; ')})`;
}

/** Liest einen Code; null, wenn er kein gültiges Bild beschreibt. */
export function parseFigure(code: string): Figure | null {
  const m = CODE.exec(flattenMusicCall(code.trim()));
  if (!m) return null;
  const raw = m[2]!.trim() ? m[2]!.split(';').map((s) => s.trim()) : [];
  const words = Object.prototype.hasOwnProperty.call(FIGURES, m[1]!) ? FIGURES[m[1]!]!.words : undefined;
  if (words) {
    try {
      const fig = { name: m[1]!, args: words.read(raw) };
      checkFigure(fig);
      return fig;
    } catch {
      return null;
    }
  }
  // Musikfiguren (#2006) nehmen auch Wörter: `noten(violin; c1)`.
  const parts = isMusicFigureName(m[1]!) ? musicArgs(m[1]!, raw) : raw;
  if (parts.some((p) => !/^-?\d+(?:\.\d+)?$/.test(p))) return null;
  const fig = { name: m[1]!, args: parts.map(Number) };
  // Jede Ausnahme heißt „kein gültiges Bild“: Der Code kommt auch aus getipptem Text und fremdem Lernstoff.
  try {
    checkFigure(fig);
    return fig;
  } catch {
    return null;
  }
}

/** Führt einen Schritt mit einem gelesenen Bild aus; scheitert er an Werten am Rand des Erlaubten, gilt das Bild als ungültig. */
function withFigure<T>(code: string, run: (fig: Figure, def: FigureDef) => T, invalid: T): T {
  const fig = parseFigure(code);
  if (!fig) return invalid;
  try {
    return run(fig, FIGURES[fig.name]!);
  } catch {
    return invalid;
  }
}

/** Lädt, was das Bild zum Zeichnen braucht (Karten); null, wenn `figureSvg` sofort zeichnen kann oder der Code ungültig ist. */
export function prepareFigure(code: string): Promise<void> | null {
  return withFigure<Promise<void> | null>(code, (fig, def) => def.prepare?.(fig.args) || null, null);
}

/**
 * Das Bild als vollständiges SVG (mit `role="img"` und Beschreibung); null bei ungültigem Code. `standalone`: als eigene Datei (Anki,
 * Karteikasten über `<img>`) – mit weißem Grund und fester Schriftfarbe, weil `currentColor` dort nicht von der Seite erbt.
 * Karten brauchen nachgeladene Daten: Bis `prepareFigure(code)` fertig ist, kommt auch für sie null.
 */
export function figureSvg(code: string, options: { standalone?: boolean } = {}): string | null {
  return withFigure<string | null>(
    code,
    (fig, def) => {
      if (def.prepare?.(fig.args)) return null;
      const { w, h, body } = def.draw(fig.args);
      const alt = def.alt(fig.args).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const ground = options.standalone ? `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(h)}" fill="#ffffff"/>` : '';
      const color = options.standalone ? ' color="#1f2328"' : '';
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(w)} ${fmt(h)}" width="${fmt(w * 2)}" height="${fmt(h * 2)}"${color} role="img" aria-label="${alt.replace(/"/g, '&quot;')}"><title>${alt}</title>${ground}${body}</svg>`;
    },
    null,
  );
}

/** Ein erzeugtes Bild als Mediendatei (`figur-….svg`); null, wenn der Name keines beschreibt. */
export function figureMediaSvg(fileName: string): string | null {
  const code = figureFromFileName(fileName);
  return code ? figureSvg(code, { standalone: true }) : null;
}

/** Der Inhalt einer Musikfigur als Klang (#2006); null bei allen anderen Bildern, ungültigem Code und Figuren ohne Ton. */
export function soundOf(code: string): SoundNote[] | null {
  return withFigure<SoundNote[] | null>(code, (fig) => musicSound(fig.name, fig.args), null);
}

/** Ist das eine Musikfigur (Notenbild oder Hörbeispiel, #2006)? Ohne sie ist die Frage nicht lösbar. */
export const isMusicFigure = (image: string | undefined | null): image is string => isMathFigure(image) && isMusicFigureName(/^figur:([a-z]+)/.exec(image)?.[1] ?? '');

/** Beschreibung für Bildschirmleser; leer bei ungültigem Code. */
export function figureAlt(code: string): string {
  return withFigure(code, (fig, def) => def.alt(fig.args), '');
}

/** Dateiname als Anki-Medium: `figur:uhr(3; 45)` → `figur-uhr-3-45.svg` (Minus als „m“, Komma als „p“). */
export function figureFileName(code: string): string | null {
  return withFigure<string | null>(
    code,
    (fig, def) => {
      const words = def.words;
      if (words) return `figur-${[fig.name, ...words.write(fig.args).map((p) => p.replace(/^-/, 'm').replace('.', 'p'))].join('-').toLowerCase()}.svg`;
      return `figur-${fig.name}${fig.args.map((x) => `-${String(Math.round(x * 1e6) / 1e6).replace('-', 'm').replace('.', 'p')}`).join('')}.svg`;
    },
    null,
  );
}

/** Umkehrung von `figureFileName`: der Code zu einem Mediennamen, sonst null. */
export function figureFromFileName(name: string): string | null {
  try {
    return codeFromFileName(name);
  } catch {
    // Ein Name, dessen Werte sich nicht zeichnen lassen, ist ein gewöhnlicher Dateiname.
    return null;
  }
}

function codeFromFileName(name: string): string | null {
  // Karten (#2006) tragen Kennungen im Dateinamen: `figur-karte-europa-fr-de.svg`.
  const words = /^figur-([a-z]+)((?:-[a-z0-9]+)*)\.svg$/i.exec(name);
  if (words && Object.prototype.hasOwnProperty.call(FIGURES, words[1]!) && FIGURES[words[1]!]!.words) {
    const fig = parseFigure(`${PREFIX}${words[1]}(${words[2]!.split('-').filter(Boolean).join('; ')})`);
    return fig && figureCode(fig);
  }
  // Musikfiguren (#2006) dürfen im Dateinamen Wörter tragen: `figur-noten-violin-c1-fis1.svg`.
  const music = /^figur-([a-z]+)((?:-[a-z0-9]+)*)\.svg$/.exec(name);
  if (music && isMusicFigureName(music[1]!)) {
    const values = music[2]!.split('-').filter(Boolean).map((p) => (/^m?\d+(?:p\d+)?$/.test(p) ? p.replace('m', '-').replace('p', '.') : p));
    const fig = parseFigure(`${PREFIX}${music[1]}(${values.join('; ')})`);
    return fig && figureCode(fig);
  }
  const m = /^figur-([a-z]+)((?:-m?\d+(?:p\d+)?)*)\.svg$/.exec(name);
  if (!m) return null;
  const args = m[2]!.split('-').filter(Boolean).map((p) => p.replace('m', '-').replace('p', '.'));
  const code = `${PREFIX}${m[1]}(${args.join('; ')})`;
  return parseFigure(code) ? code : null;
}

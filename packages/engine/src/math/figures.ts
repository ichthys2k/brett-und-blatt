/*
 * Erzeugte Bilder für Aufgabenvorlagen (#1190): Eine Vorlage nennt im Feld „Bild“ eine Zeichnung mit Ausdrücken, z. B. `uhr(h; m)` oder
 * `zehnerfeld(a)`. Beim Würfeln werden die Ausdrücke ausgerechnet; die Aufgabe trägt dann einen kurzen Code wie `figur:uhr(3; 45)` im
 * Bildfeld der Frage. Spiele reichen ihn wie jedes andere Bild weiter, `figureSvg` zeichnet daraus ein SVG (nur aus Zahlen, ohne fremden
 * Text, darum gefahrlos direkt einzusetzen), `figureAlt` beschreibt es für Bildschirmleser. Für Anki und den Karteikasten gibt es denselben
 * Inhalt als Mediendatei `figur-uhr-3-45.svg` (`figureFileName`, `figureFromFileName`).
 *
 * Farben: Linien und Schrift in `currentColor` (passt zu hell und dunkel), gefüllte Plättchen in einem festen Orange.
 */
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
const line = (x1: number, y1: number, x2: number, y2: number, width = 1.5, extra = '') => `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${INK}" stroke-width="${width}" stroke-linecap="round"${extra}/>`;
const text = (x: number, y: number, s: string, size = 10, anchor = 'middle', extra = '') => `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}" text-anchor="${anchor}" fill="${INK}" font-family="system-ui, sans-serif"${extra}>${s}</text>`;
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

/** Namen und Beschreibungen aller Zeichnungen (Hilfe im Hub, KI-Anleitung). */
export const FIGURE_HELP: readonly { name: string; label: string; usage: string }[] = Object.entries(FIGURES).map(([name, d]) => ({ name, label: d.label, usage: d.usage }));

const PREFIX = 'figur:';
const CODE = /^figur:([a-z]+)\(([^()]*)\)$/;

/** Ist dieser Bildwert eine erzeugte Zeichnung (`figur:…`)? */
export const isMathFigure = (image: string | undefined | null): image is string => !!image && image.startsWith(PREFIX);

/** Prüft Name, Anzahl und Werte; wirft `MathError` mit deutscher Meldung. */
export function checkFigure(fig: Figure): void {
  const def = FIGURES[fig.name];
  if (!def) throw new MathError(`Unbekanntes Bild „${fig.name}“ (bekannt: ${Object.keys(FIGURES).join(', ')})`);
  need(fig.args.length >= def.min && fig.args.length <= def.max, `${def.label} braucht ${def.min === def.max ? def.min : `${def.min} bis ${def.max}`} Werte: ${def.usage}`);
  need(fig.args.every((x) => Number.isFinite(x)), `${def.label}: Werte müssen Zahlen sein`);
  def.check(fig.args);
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
  return `${PREFIX}${fig.name}(${fig.args.map((x) => String(Math.round(x * 1e6) / 1e6)).join('; ')})`;
}

/** Liest einen Code; null, wenn er kein gültiges Bild beschreibt. */
export function parseFigure(code: string): Figure | null {
  const m = CODE.exec(code.trim());
  if (!m) return null;
  const parts = m[2]!.trim() ? m[2]!.split(';').map((s) => s.trim()) : [];
  if (parts.some((p) => !/^-?\d+(?:\.\d+)?$/.test(p))) return null;
  const fig = { name: m[1]!, args: parts.map(Number) };
  try {
    checkFigure(fig);
    return fig;
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

/**
 * Das Bild als vollständiges SVG (mit `role="img"` und Beschreibung); null bei ungültigem Code. `standalone`: als eigene Datei (Anki,
 * Karteikasten über `<img>`) – mit weißem Grund und fester Schriftfarbe, weil `currentColor` dort nicht von der Seite erbt.
 */
export function figureSvg(code: string, options: { standalone?: boolean } = {}): string | null {
  const fig = parseFigure(code);
  if (!fig) return null;
  const def = FIGURES[fig.name]!;
  const { w, h, body } = def.draw(fig.args);
  const alt = def.alt(fig.args).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const ground = options.standalone ? `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(h)}" fill="#ffffff"/>` : '';
  const color = options.standalone ? ' color="#1f2328"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(w)} ${fmt(h)}" width="${fmt(w * 2)}" height="${fmt(h * 2)}"${color} role="img" aria-label="${alt.replace(/"/g, '&quot;')}"><title>${alt}</title>${ground}${body}</svg>`;
}

/** Ein erzeugtes Bild als Mediendatei (`figur-….svg`); null, wenn der Name keines beschreibt. */
export function figureMediaSvg(fileName: string): string | null {
  const code = figureFromFileName(fileName);
  return code ? figureSvg(code, { standalone: true }) : null;
}

/** Beschreibung für Bildschirmleser; leer bei ungültigem Code. */
export function figureAlt(code: string): string {
  const fig = parseFigure(code);
  return fig ? FIGURES[fig.name]!.alt(fig.args) : '';
}

/** Dateiname als Anki-Medium: `figur:uhr(3; 45)` → `figur-uhr-3-45.svg` (Minus als „m“, Komma als „p“). */
export function figureFileName(code: string): string | null {
  const fig = parseFigure(code);
  if (!fig) return null;
  return `figur-${fig.name}${fig.args.map((x) => `-${String(Math.round(x * 1e6) / 1e6).replace('-', 'm').replace('.', 'p')}`).join('')}.svg`;
}

/** Umkehrung von `figureFileName`: der Code zu einem Mediennamen, sonst null. */
export function figureFromFileName(name: string): string | null {
  const m = /^figur-([a-z]+)((?:-m?\d+(?:p\d+)?)*)\.svg$/.exec(name);
  if (!m) return null;
  const args = m[2]!.split('-').filter(Boolean).map((p) => p.replace('m', '-').replace('p', '.'));
  const code = `${PREFIX}${m[1]}(${args.join('; ')})`;
  return parseFigure(code) ? code : null;
}

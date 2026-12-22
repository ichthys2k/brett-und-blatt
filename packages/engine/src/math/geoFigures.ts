/*
 * Bildfamilien für Erdkunde und Geschichte (Vorhaben #2006): Klimadiagramm, Alterspyramide, Gradnetz, Kompass, Maßstab, Höhen,
 * Schemata zur Erde (Schalen, Platten, Vulkane, Passat, Jahreszeiten, Wasser) sowie Zeitleiste und Ständepyramide. Sie hängen im
 * Katalog von `figures.ts` (`Object.assign(FIGURES, GEO_FIGURES)`) und folgen denselben Regeln: nur Zahlen als Argumente, kein freier
 * Text (Ausnahme: die Kennung einer Klimastation). Schemata tragen Nummern statt Wörter („Was zeigt Nummer 3?“); der Alternativtext verrät die Bedeutung der Nummern nicht.
 * Aufrufsyntax und Beispiele: `docs/spiele/werkzeuge-geofiguren.md`. Länderkarten gehören nicht hierher.
 */
import { climateStation, climateStationNumber, type ClimateStation } from '../geo/climateStations';
import type { PhysicsFigureDef } from './physicsFigures';
import { MathError } from './rational';

type FigureDef = PhysicsFigureDef & { words?: { read: (parts: readonly string[]) => number[]; write: (a: readonly number[]) => string[] } };

const ACCENT = '#e8590c';
const INK = 'currentColor';
const RED = '#e03131';
const BLUE = '#1c7ed6';
const GREEN = '#2b8a3e';
const BROWN = '#a9743b';
const RAD = Math.PI / 180;

const de = (x: number): string => {
  const r = Math.round(x * 100) / 100;
  return String(r).replace('-', '−').replace('.', ',');
};
/** Ganze Zahlen ab fünf Stellen in Dreiergruppen (schmales Leerzeichen). */
const grouped = (x: number): string => (Math.abs(x) >= 10000 && Number.isInteger(x) ? String(x).replace('-', '−').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') : de(x));
const fmt = (x: number): string => String(Math.round(x * 100) / 100);
const need = (ok: boolean, msg: string) => {
  if (!ok) throw new MathError(msg);
};
const numIn = (x: number, lo: number, hi: number, what: string) => need(x >= lo && x <= hi, `${what} muss zwischen ${de(lo)} und ${de(hi)} liegen, nicht ${de(x)}`);
const intIn = (x: number, lo: number, hi: number, what: string) => need(Number.isInteger(x) && x >= lo && x <= hi, `${what} muss eine ganze Zahl von ${lo} bis ${hi} sein, nicht ${de(x)}`);

const line = (x1: number, y1: number, x2: number, y2: number, width = 1.5, color = INK, extra = '') =>
  `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${extra}/>`;
const text = (x: number, y: number, s: string, size = 10, anchor = 'middle', color = INK, extra = '') =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}" text-anchor="${anchor}" fill="${color}" font-family="system-ui, sans-serif"${extra}>${s}</text>`;
const rect = (x: number, y: number, w: number, h: number, extra = '') => `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"${extra}/>`;
const circ = (cx: number, cy: number, r: number, extra = '') => `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}"${extra}/>`;
const path = (d: string, fill = 'none', stroke = INK, width = 1.5, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
type P = readonly [number, number];
const pts = (p: readonly P[]) => p.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ');
const poly = (p: readonly P[], fill: string, extra = '') => `<polygon points="${pts(p)}" fill="${fill}"${extra}/>`;
const polyline = (p: readonly P[], color: string, width = 2) => `<polyline points="${pts(p)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;

function arrow(x1: number, y1: number, x2: number, y2: number, color = INK, width = 1.8, head = 7): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const bx = x2 - ux * head;
  const by = y2 - uy * head;
  const hw = head * 0.45;
  return line(x1, y1, bx + ux, by + uy, width, color) + poly([[x2, y2], [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]], color);
}

/** Nummern-Marke: orange Scheibe mit weißer Zahl (in hell und dunkel lesbar), optional mit Hinweislinie zum Ziel. */
function badge(n: number, x: number, y: number, to?: P): string {
  return (to ? line(x, y, to[0], to[1], 1, INK) + circ(to[0], to[1], 1.8, ` fill="${INK}"`) : '') + circ(x, y, 8, ` fill="${ACCENT}" stroke="#ffffff" stroke-width="1"`) + text(x, y + 3.6, String(n), 10.5, 'middle', '#ffffff', ' font-weight="700"');
}
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1).join(', ');
/** Hervorgehobene Nummer (0 = keine) in Alternativtexten. */
const marked = (h: number) => (h ? `; Nummer ${h} ist farbig hervorgehoben` : '');
const checkMarked = (h: number, max: number) => intIn(h, 0, max, 'Hervorgehobene Nummer (0 = keine)');

// ---------------------------------------------------------------------------------------------------------------------------------
// Klimadiagramm (Walter/Lieth)

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Aufruf mit Station: Zahl der Station und Kopf (0 alles, 1 ohne Jahreswerte, 2 ohne Namen und Lage, 3 ohne beides). */
const isStationCall = (a: readonly number[]) => a.length <= 2;

function checkClimate(a: number[]): void {
  if (isStationCall(a)) {
    climateStation(a[0]!);
    intIn(a[1] ?? 0, 0, 3, 'Kopf (0 alles, 1 ohne Jahreswerte, 2 ohne Namen, 3 ohne beides)');
    return;
  }
  need(a.length === 24, 'Klimadiagramm braucht eine Station oder 12 Temperaturen und 12 Niederschläge');
  a.slice(0, 12).forEach((t) => numIn(t, -60, 45, 'Temperatur in °C'));
  a.slice(12).forEach((n) => numIn(n, 0, 1000, 'Niederschlag in mm'));
}

/** Achsenbereich in °C (Niederschlag immer das Doppelte) und Gitterschritt. */
function climateScale(a: number[]): { lo: number; hi: number; step: number } {
  const t = a.slice(0, 12);
  const top = Math.max(30, ...t, ...a.slice(12).map((n) => n / 2));
  const bottom = Math.min(0, ...t);
  const step = [10, 20, 50].find((s) => (Math.ceil(top / s) * s - Math.floor(bottom / s) * s) / s <= 12) ?? 100;
  return { lo: Math.floor(bottom / step) * step, hi: Math.ceil(top / step) * step, step };
}

function drawClimateValues(a: number[]): { w: number; h: number; body: string } {
  const { lo, hi, step } = climateScale(a);
  const L = 34;
  const T = 24;
  const col = 21;
  const PW = col * 12;
  const PH = Math.min(240, Math.max(160, ((hi - lo) / step) * 26));
  const Y = (t: number) => T + PH - ((t - lo) / (hi - lo)) * PH;
  let s = '';
  for (let v = lo; v <= hi; v += step) {
    s += line(L, Y(v), L + PW, Y(v), v === 0 ? 1.4 : 0.5, INK, v === 0 ? '' : ' stroke-opacity="0.3"');
    s += text(L - 5, Y(v) + 3.3, de(v), 9, 'end', RED);
    if (v >= 0) s += text(L + PW + 5, Y(v) + 3.3, de(v * 2), 9, 'start', BLUE);
  }
  a.slice(12).forEach((n, i) => {
    if (n > 0) s += rect(L + i * col + 3.5, Y(n / 2), col - 7, Y(0) - Y(n / 2), ` fill="${BLUE}" fill-opacity="0.75"`);
  });
  const curve: P[] = a.slice(0, 12).map((t, i) => [L + (i + 0.5) * col, Y(t)]);
  s += polyline(curve, RED, 2.4) + curve.map(([x, y]) => circ(x, y, 2.6, ` fill="${RED}"`)).join('');
  s += line(L, T, L, T + PH, 1.2) + line(L + PW, T, L + PW, T + PH, 1.2);
  MONTHS.forEach((m, i) => (s += text(L + (i + 0.5) * col, T + PH + 13, m, 9.5)));
  s += text(L - 5, T - 11, '°C', 10, 'end', RED, ' font-weight="700"') + text(L + PW + 5, T - 11, 'mm', 10, 'start', BLUE, ' font-weight="700"');
  return { w: L + PW + 34, h: T + PH + 20, body: s };
}

/** Breite und Länge wie im Kopf nach Walter/Lieth, z. B. „48,8° N, 9,2° O“. */
const placeText = (s: ClimateStation) => `${de(Math.abs(s.lat))}° ${s.lat < 0 ? 'S' : 'N'}, ${de(Math.abs(s.lon))}° ${s.lon < 0 ? 'W' : 'O'}`;
/** Eine Nachkommastelle, auch bei glatten Werten („6,0“). */
const oneDigit = (x: number) => x.toFixed(1).replace('-', '−').replace('.', ',');

/** Mit Station: Kopf mit Name, Höhe, Lage, Jahresmittel und Jahressumme, unten der vorgeschriebene Quellenhinweis. */
function drawClimate(a: number[]): { w: number; h: number; body: string } {
  if (!isStationCall(a)) return drawClimateValues(a);
  const s = climateStation(a[0]!);
  const head = a[1] ?? 0;
  const { w, h, body } = drawClimateValues([...s.t, ...s.n]);
  const top = 30;
  let out = head & 2 ? text(6, 13, 'Station ohne Namen', 12, 'start', INK, ' font-weight="700"') + text(6, 26, `${grouped(s.height)} m`, 9.5, 'start') : text(6, 13, s.name, 12, 'start', INK, ' font-weight="700"') + text(6, 26, `${s.country}, ${grouped(s.height)} m, ${placeText(s)}`, 9.5, 'start');
  if (!(head & 1)) out += text(w - 6, 13, `${oneDigit(s.meanT)} °C`, 11, 'end', RED, ' font-weight="700"') + text(w - 6, 26, `${grouped(s.sumN)} mm`, 11, 'end', BLUE, ' font-weight="700"');
  out += `<g transform="translate(0 ${top})">${body}</g>`;
  out += text(w / 2, top + h + 9, `Daten: Deutscher Wetterdienst, Mittel ${s.period}`, 8);
  return { w, h: top + h + 14, body: out };
}

function climateAlt(a: number[]): string {
  const months = (v: readonly number[]) => MONTH_NAMES.map((m, i) => `${m}: ${de(v[i]!)} °C, ${de(v[i + 12]!)} mm`).join('; ');
  if (!isStationCall(a)) return `Klimadiagramm mit Temperaturkurve und Niederschlagssäulen. ${months(a)}`;
  const s = climateStation(a[0]!);
  const head = a[1] ?? 0;
  const where = head & 2 ? `einer Station ohne Namen in ${grouped(s.height)} m Höhe` : `der Station ${s.name} (${s.country}, ${grouped(s.height)} m, ${placeText(s)})`;
  const year = head & 1 ? '' : ` Jahresmittel ${oneDigit(s.meanT)} °C, Jahresniederschlag ${grouped(s.sumN)} mm.`;
  return `Klimadiagramm ${where} mit Temperaturkurve und Niederschlagssäulen.${year} ${months([...s.t, ...s.n])}. Daten: Deutscher Wetterdienst, Mittel ${s.period}`;
}

/** Station als Kennung oder Zahl, sonst freie Werte; im Dateinamen steht „m“ für Minus und „p“ für das Komma. */
const climateWords: NonNullable<FigureDef['words']> = {
  read: (parts) =>
    parts.map((p, i) => {
      if (/^(?:-|m)?\d+(?:[.p]\d+)?$/.test(p)) return Number(p.replace('m', '-').replace('p', '.'));
      const nr = i === 0 && parts.length <= 2 ? climateStationNumber(p) : undefined;
      if (nr === undefined) throw new MathError(`Klimadiagramm: Station „${p}“ ist nicht bekannt`);
      return nr;
    }),
  write: (a) => (isStationCall(a) ? [climateStation(a[0]!).id, ...(a[1] ? [String(a[1])] : [])] : a.map((x) => String(Math.round(x * 1e6) / 1e6))),
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Alterspyramide

/** Formtypen: Anteil je Geschlecht und Altersgruppe in Prozent (Männer, Frauen), von 0–9 bis 80+. */
const SHAPES: readonly (readonly number[])[] = [
  [13.2, 10.6, 8.5, 6.7, 5, 3.5, 2.1, 1, 0.3, 12.8, 10.3, 8.3, 6.7, 5.1, 3.7, 2.3, 1.2, 0.5],
  [6.4, 6.6, 6.7, 6.8, 6.7, 6.3, 5, 3, 1, 6.1, 6.3, 6.5, 6.7, 6.7, 6.5, 5.4, 3.6, 1.7],
  [4.1, 4.4, 5.1, 6.1, 6.7, 7.5, 6.8, 5.2, 2.3, 3.9, 4.2, 4.9, 6, 6.7, 7.6, 7.3, 6.1, 4.1],
];
const AGES = ['0–9', '10–19', '20–29', '30–39', '40–49', '50–59', '60–69', '70–79', '80+'];
const pyramidValues = (a: number[]) => (a.length === 1 ? SHAPES[a[0]! - 1]! : a);

function drawPyramid(a: number[]): { w: number; h: number; body: string } {
  const v = pyramidValues(a);
  const max = Math.max(...v);
  const step = max <= 8 ? 2 : max <= 20 ? 4 : 10;
  const top = Math.ceil(max / step) * step;
  const half = 130;
  const gap = 38;
  const row = 18;
  const T = 22;
  const cx = 14 + half + gap / 2;
  const base = T + 9 * row;
  let s = '';
  for (const side of [-1, 1]) {
    const x0 = cx + (side * gap) / 2;
    for (let p = 0; p <= top; p += step) {
      const x = x0 + side * (p / top) * half;
      s += line(x, T, x, base, 0.5, INK, ' stroke-opacity="0.25"') + text(x, base + 12, de(p), 8.5);
    }
    for (let i = 0; i < 9; i++) {
      const w = (v[(side < 0 ? 0 : 9) + i]! / top) * half;
      s += rect(side < 0 ? x0 - w : x0, base - (i + 1) * row + 1.5, w, row - 3, ` fill="${side < 0 ? BLUE : ACCENT}" fill-opacity="0.75" stroke="${INK}" stroke-width="0.8"`);
    }
    s += line(x0, T, x0, base, 1.2);
  }
  AGES.forEach((label, i) => (s += text(cx, base - i * row - row / 2 + 3, label, 8.5)));
  s += text(cx - gap / 2 - 6, 12, 'Männer', 10, 'end', INK, ' font-weight="700"') + text(cx + gap / 2 + 6, 12, 'Frauen', 10, 'start', INK, ' font-weight="700"');
  s += text(cx, 12, 'Alter', 9) + text(cx, base + 25, 'Anteil an der Bevölkerung in %', 9);
  return { w: cx + gap / 2 + half + 14, h: base + 32, body: s };
}

const pyramidAlt = (a: number[]) => {
  const v = pyramidValues(a);
  return `Alterspyramide, Anteile in Prozent (Männer/Frauen) je Altersgruppe: ${AGES.map((g, i) => `${g} Jahre ${de(v[i]!)}/${de(v[i + 9]!)}`).join('; ')}`;
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Gradnetz, Globus, Kompass

const latText = (b: number) => (b === 0 ? '0°' : `${Math.abs(b)}° ${b > 0 ? 'N' : 'S'}`);
const lonText = (l: number) => (l === 0 || Math.abs(l) === 180 ? `${Math.abs(l)}°` : `${Math.abs(l)}° ${l > 0 ? 'O' : 'W'}`);

function drawGrid([b, l]: number[]): { w: number; h: number; body: string } {
  const L = 34;
  const T = 16;
  const X = (lon: number) => L + lon + 180;
  const Y = (lat: number) => T + 90 - lat;
  let s = rect(L, T, 360, 180, ` fill="${BLUE}" fill-opacity="0.07"`);
  for (let lon = -180; lon <= 180; lon += 10) s += line(X(lon), T, X(lon), T + 180, lon % 30 === 0 ? 0.9 : 0.4, INK, ` stroke-opacity="${lon % 30 === 0 ? 0.6 : 0.25}"`);
  for (let lat = -90; lat <= 90; lat += 10) s += line(L, Y(lat), L + 360, Y(lat), lat % 30 === 0 ? 0.9 : 0.4, INK, ` stroke-opacity="${lat % 30 === 0 ? 0.6 : 0.25}"`);
  s += line(L, Y(0), L + 360, Y(0), 2.2) + line(X(0), T, X(0), T + 180, 2.2);
  for (let lat = -90; lat <= 90; lat += 30) s += text(L - 4, Y(lat) + 3, latText(lat), 8, 'end');
  for (let lon = -180; lon <= 180; lon += 30) s += text(X(lon), T + 191, lonText(lon), 7);
  s += text(L + 3, Y(0) - 3, 'Äquator', 8, 'start') + text(X(0) + 3, T - 5, 'Nullmeridian', 8, 'start');
  s += circ(X(l!), Y(b!), 4.5, ` fill="${ACCENT}" stroke="#ffffff" stroke-width="1.2"`);
  return { w: L + 376, h: T + 198, body: s };
}

/** `globus(hervorgehoben)`: 1 Nordpol, 2 Äquator, 3 Nullmeridian, 4 Breitenkreis, 5 Längenhalbkreis, 6 Südpol. */
function drawGlobe([h = 0]: number[]): { w: number; h: number; body: string } {
  const cx = 130;
  const cy = 115;
  const R = 90;
  // n = 0 steht für Linien ohne Nummer; h = 0 heißt „nichts hervorheben“.
  const col = (n: number) => (n > 0 && h === n ? ACCENT : INK);
  const wid = (n: number) => (n > 0 && h === n ? 3.4 : 1.6);
  // Breitenkreis als flacher Bogen (vorn sichtbar), Längenhalbkreis als halbe Ellipse von Pol zu Pol.
  const parallel = (lat: number, n: number) => {
    const y = cy - R * Math.sin(lat * RAD);
    const rx = R * Math.cos(lat * RAD);
    return path(`M${fmt(cx - rx)} ${fmt(y)}A${fmt(rx)} ${fmt(rx * 0.22)} 0 0 0 ${fmt(cx + rx)} ${fmt(y)}`, 'none', col(n), wid(n));
  };
  let s = circ(cx, cy, R, ` fill="${BLUE}" fill-opacity="0.12" stroke="${INK}" stroke-width="1.8"`);
  s += parallel(0, 2) + parallel(40, 4) + parallel(-40, 0);
  s += line(cx, cy - R, cx, cy + R, wid(3), col(3));
  s += path(`M${cx} ${cy - R}A46 ${R} 0 0 1 ${cx} ${cy + R}`, 'none', col(5), wid(5));
  s += circ(cx, cy - R, h === 1 ? 5 : 3, ` fill="${col(1)}"`) + circ(cx, cy + R, h === 6 ? 5 : 3, ` fill="${col(6)}"`);
  s += badge(1, cx - 45, 14, [cx, cy - R]);
  s += badge(2, 14, cy + 30, [cx - 75, cy + 18 * Math.sqrt(1 - (75 / 90) ** 2)]);
  s += badge(3, cx - 30, cy + R + 20, [cx, cy + 62]);
  s += badge(4, 14, cy - 58, [cx - 54, cy - R * Math.sin(40 * RAD) + 9]);
  s += badge(5, 246, cy - 30, [cx + 44, cy - 24]);
  s += badge(6, cx + 45, cy + R + 20, [cx, cy + R]);
  return { w: 260, h: cy + R + 32, body: s };
}

const COMPASS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];

function drawCompass([deg, letters = 0]: number[]): { w: number; h: number; body: string } {
  const c = 80;
  const at = (r: number, a: number): P => [c + r * Math.sin(a * RAD), c - r * Math.cos(a * RAD)];
  let s = circ(c, c, 58, ` fill="none" stroke="${INK}" stroke-width="1.5"`);
  for (let i = 0; i < 8; i++) {
    const tip = at(i % 2 ? 36 : 56, i * 45);
    s += poly([tip, at(10, i * 45 + 90), [c, c]], INK, ' fill-opacity="0.45"') + poly([tip, at(10, i * 45 - 90), [c, c]], INK, ' fill-opacity="0.12"');
    s += line(...at(58, i * 45), ...at(63, i * 45), 2);
  }
  const labels = letters ? ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] : ['N'];
  labels.forEach((t, i) => {
    const [x, y] = at(72, i * 45);
    s += text(x, y + 4, t, i % 2 ? 9 : 12, 'middle', INK, ' font-weight="700"');
  });
  s += arrow(c, c, ...at(56, deg!), ACCENT, 4, 14) + circ(c, c, 4, ` fill="${INK}"`);
  return { w: 160, h: 160, body: s };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Maßstab

/** Länge in Metern als „250 m“ bzw. „2,5 km“. */
const meters = (m: number) => (m >= 1000 ? `${grouped(Math.round(m) / 1000)} km` : `${de(m)} m`);

function drawScale([n, cm, kind = 0]: number[]): { w: number; h: number; body: string } {
  const u = 30;
  const x0 = 24;
  const whole = Math.max(Math.ceil(cm!), 5);
  const X = (v: number) => x0 + v * u;
  const y = 44;
  let s = line(X(0), y, X(cm!), y, 3, ACCENT);
  for (const [v, t] of [[0, 'A'], [cm!, 'B']] as const) s += line(X(v), y - 7, X(v), y + 7, 2) + text(X(v), y - 11, t, 12, 'middle', INK, ' font-weight="700"');
  const ry = 62;
  if (kind === 0) {
    s += text(x0, 16, `Maßstab 1 : ${grouped(n!)}`, 12, 'start', INK, ' font-weight="700"');
    s += rect(x0 - 8, ry, whole * u + 16, 28, ` rx="3" fill="${INK}" fill-opacity="0.08" stroke="${INK}" stroke-width="1"`);
    for (let i = 0; i <= whole * 10; i++) s += line(X(i / 10), ry, X(i / 10), ry + (i % 10 === 0 ? 11 : i % 5 === 0 ? 8 : 4.5), i % 10 === 0 ? 1.2 : 0.6);
    for (let i = 0; i <= whole; i++) s += text(X(i), ry + 22, String(i), 9);
    s += text(X(whole) + 12, ry + 22, 'cm', 9, 'start');
  } else {
    // Maßstabsleiste: je Abschnitt 1 cm der Karte, beschriftet mit der Strecke in der Wirklichkeit.
    s += text(x0, 16, 'Maßstabsleiste', 12, 'start', INK, ' font-weight="700"');
    const km = (n! / 100) * whole >= 1000;
    for (let i = 0; i < whole; i++) s += rect(X(i), ry, u, 9, ` fill="${i % 2 ? 'none' : INK}" stroke="${INK}" stroke-width="1"`);
    const every = whole > 6 ? 2 : 1;
    for (let i = 0; i <= whole; i += every) s += text(X(i), ry + 22, grouped(Math.round(((i * n!) / 100 / (km ? 1000 : 1)) * 1000) / 1000), 9);
    s += text(X(whole) + 14, ry + 22, km ? 'km' : 'm', 9, 'start');
  }
  return { w: X(whole) + 36, h: 96, body: s };
}

const scaleAlt = ([n, cm, kind = 0]: number[]) =>
  kind === 0
    ? `Strecke AB von ${de(cm!)} cm auf einer Karte im Maßstab 1 : ${grouped(n!)}, darunter ein Lineal in Zentimetern`
    : `Strecke AB über einer Maßstabsleiste; die Strecke ist ${de(cm!)} Abschnitte lang, ein Abschnitt steht für ${meters(n! / 100)}`;

// ---------------------------------------------------------------------------------------------------------------------------------
// Höhenprofil und Höhenlinien

function drawProfile(a: number[]): { w: number; h: number; body: string } {
  const max = Math.max(...a);
  const min = Math.min(...a, 0);
  const step = [50, 100, 200, 500, 1000, 2000].find((s) => (max - min) / s <= 8) ?? 5000;
  const hi = Math.ceil(max / step) * step || step;
  const lo = Math.floor(min / step) * step;
  const L = 42;
  const T = 20;
  const PH = 130;
  const col = Math.min(48, 264 / (a.length - 1));
  const PW = col * (a.length - 1);
  const Y = (h: number) => T + PH - ((h - lo) / (hi - lo)) * PH;
  const p: P[] = a.map((h, i) => [L + i * col, Y(h)]);
  let s = poly([[L, Y(lo)], ...p, [L + PW, Y(lo)]], BROWN, ' fill-opacity="0.35"');
  for (let v = lo; v <= hi; v += step) s += line(L, Y(v), L + PW, Y(v), 0.5, INK, ' stroke-opacity="0.3"') + text(L - 4, Y(v) + 3, grouped(v), 9, 'end');
  s += polyline(p, BROWN, 2.4) + line(L, T, L, T + PH, 1.2) + line(L, T + PH, L + PW, T + PH, 1.2);
  a.forEach((_, i) => (s += line(L + i * col, T + PH, L + i * col, T + PH + 4, 1) + text(L + i * col, T + PH + 14, String(i), 9)));
  s += text(L - 4, T - 8, 'm', 10, 'end') + text(L + PW + 6, T + PH + 14, 'km', 9, 'start');
  return { w: L + PW + 26, h: T + PH + 22, body: s };
}

/** `hoehenlinien(unterste; abstand; linien; steil)`: Berg mit geschlossenen Höhenlinien, die auf der steilen Seite eng liegen. */
function drawContours([base, dist, count, steep]: number[]): { w: number; h: number; body: string } {
  const cx = 150;
  const cy = 120;
  const dirs: P[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const [dx, dy] = dirs[steep! - 1]!;
  const n = count!;
  // Ring i: außen i = 0. Die Mitte wandert zur steilen Seite, dadurch rücken dort die Linien zusammen.
  const ring = (i: number) => {
    const r = 100 - (i * 80) / (n - 1);
    const shift = (100 - r) * 0.72;
    return { r, x: cx + dx * shift, y: cy + dy * shift };
  };
  let s = '';
  for (let i = 0; i < n; i++) {
    const q = ring(i);
    s += `<ellipse cx="${fmt(q.x)}" cy="${fmt(q.y)}" rx="${fmt(q.r)}" ry="${fmt(q.r * 0.92)}" fill="${BROWN}" fill-opacity="0.09" stroke="${BROWN}" stroke-width="1.6"/>`;
  }
  // Beschriftung auf jeder zweiten Linie, auf der flachen Seite (Gegenrichtung).
  for (let i = 0; i < n; i += 2) {
    const q = ring(i);
    const x = q.x - dx * q.r;
    const y = q.y - dy * q.r * 0.92;
    const label = `${grouped(base! + i * dist!)} m`;
    s += rect(x - label.length * 2.6, y - 6, label.length * 5.2, 12, ` fill="#ffffff" fill-opacity="0.95"`) + text(x, y + 3.2, label, 9, 'middle', '#1f2328');
  }
  const top = ring(n - 1);
  s += poly([[top.x, top.y - 5], [top.x + 5, top.y + 4], [top.x - 5, top.y + 4]], INK);
  // Punkt 1 auf der zweiten Linie, Punkt 2 auf der vorletzten; beide seitlich (quer zur steilen Richtung).
  [1, n - 2].forEach((i, k) => {
    const q = ring(i);
    const side = k ? -1 : 1;
    const a = (side * 45 + Math.atan2(-dy, -dx) / RAD + (k ? 0 : 20)) * RAD;
    s += badge(k + 1, q.x + q.r * Math.cos(a), q.y + q.r * 0.92 * Math.sin(a));
  });
  s += arrow(284, 44, 284, 16, INK, 1.8) + text(284, 56, 'N', 11, 'middle', INK, ' font-weight="700"');
  return { w: 300, h: 240, body: s };
}

const contourAlt = ([base, dist, count]: number[]) =>
  `Höhenlinienbild eines Berges: ${count} geschlossene Linien im Abstand von ${de(dist!)} m, die äußerste bei ${grouped(base!)} m; jede zweite ist beschriftet. Punkt 1 liegt auf der zweiten Linie von außen, Punkt 2 auf der zweiten Linie von innen. Die Linien liegen nicht überall gleich dicht.`;

// ---------------------------------------------------------------------------------------------------------------------------------
// Erdschalen, Plattengrenzen, Vulkane

/** 1 Erdkruste, 2 oberer Mantel, 3 unterer Mantel, 4 äußerer Kern, 5 innerer Kern. */
const SHELL_R = [150, 140, 108, 75, 34];
const SHELL_FILL = ['#8a5a2b', '#d9480f', '#f08c00', '#f5b700', '#ffe066'];

function drawShells([h = 0]: number[]): { w: number; h: number; body: string } {
  const cx = 14;
  const cy = 168;
  const end = (r: number, a: number): P => [cx + r * Math.cos(a * RAD), cy - r * Math.sin(a * RAD)];
  let s = '';
  SHELL_R.forEach((r, i) => {
    const [x, y] = end(r, 0);
    const [x2, y2] = end(r, 90);
    const fade = h && h !== i + 1 ? ' fill-opacity="0.22"' : '';
    s += path(`M${cx} ${cy}L${fmt(x)} ${fmt(y)}A${r} ${r} 0 0 0 ${fmt(x2)} ${fmt(y2)}Z`, SHELL_FILL[i]!, INK, 1.2, fade);
  });
  const mid = [145, 124, 91.5, 54.5, 17];
  const angle = [80, 66, 52, 38, 45];
  mid.forEach((r, i) => {
    const target = end(r, angle[i]!);
    s += badge(i + 1, 196, 26 + i * 33, target);
  });
  return { w: 214, h: 180, body: s };
}

/** Kruste als Block; ozeanisch dünn und dunkel, kontinental dick und hell. */
const OCEAN = '#5c6773';
const LAND = '#b08968';
const MANTLE = '#f08c00';

function drawPlates([kind, h = 0]: number[]): { w: number; h: number; body: string } {
  const edge = ` stroke="${INK}" stroke-width="1.2"`;
  const hi = (n: number) => (h === n ? ` stroke="${ACCENT}" stroke-width="3.5"` : edge);
  let s = '';
  if (kind === 1) {
    s += rect(10, 90, 300, 80, ` fill="${MANTLE}" fill-opacity="0.45"`);
    s += rect(10, 62, 300, 30, ` fill="${BLUE}" fill-opacity="0.35"`);
    s += poly([[10, 92], [120, 88], [150, 70], [158, 92], [158, 108], [10, 112]], OCEAN, hi(1));
    s += poly([[162, 92], [170, 70], [200, 88], [310, 92], [310, 112], [162, 108]], OCEAN, hi(2));
    s += poly([[145, 170], [156, 94], [164, 94], [175, 170]], RED, ` fill-opacity="0.8"${h === 3 ? hi(3) : ''}`);
    s += arrow(105, 100, 45, 100, '#ffffff', 4, 11) + arrow(215, 100, 275, 100, '#ffffff', 4, 11);
    s += arrow(135, 160, 70, 125, INK, 2) + arrow(185, 160, 250, 125, INK, 2);
    s += badge(1, 60, 36, [70, 92]) + badge(2, 260, 36, [250, 92]) + badge(3, 205, 148, [168, 140]) + badge(4, 160, 36, [160, 82]);
  } else if (kind === 2) {
    s += rect(10, 90, 300, 90, ` fill="${MANTLE}" fill-opacity="0.45"`);
    s += rect(10, 66, 175, 24, ` fill="${BLUE}" fill-opacity="0.35"`);
    s += poly([[10, 90], [160, 90], [185, 104], [280, 170], [255, 176], [172, 118], [155, 110], [10, 110]], OCEAN, hi(1));
    s += poly([[186, 102], [190, 84], [225, 72], [245, 36], [266, 74], [310, 76], [310, 128], [228, 132]], LAND, hi(2));
    s += path('M243 140C238 116 250 108 245 46', 'none', RED, 4);
    s += circ(244, 145, 9, ` fill="${RED}"`);
    s += arrow(40, 100, 110, 100, '#ffffff', 4, 11) + arrow(305, 104, 265, 104, '#ffffff', 4, 11);
    s += badge(1, 45, 40, [55, 92]) + badge(2, 296, 40, [288, 80]) + badge(3, 150, 40, [185, 100]) + badge(4, 207, 16, [242, 40]) + badge(5, 200, 170, [236, 148]);
  } else if (kind === 3) {
    // Blick von oben: zwei Platten gleiten aneinander vorbei, ein Fluss wird versetzt.
    s += rect(20, 20, 138, 140, ` fill="${LAND}" fill-opacity="0.55"${hi(1)}`) + rect(162, 20, 138, 140, ` fill="${LAND}" fill-opacity="0.8"${hi(2)}`);
    s += line(160, 14, 160, 166, h === 3 ? 6 : 3, h === 3 ? ACCENT : RED);
    s += path('M20 70C70 62 120 76 158 70', 'none', BLUE, 4) + path('M162 110C200 104 250 118 300 108', 'none', BLUE, 4);
    s += arrow(95, 90, 95, 145, INK, 4, 11) + arrow(230, 90, 230, 35, INK, 4, 11);
    s += badge(1, 55, 40) + badge(2, 265, 140) + badge(3, 186, 152, [161, 140]) + badge(4, 50, 100, [50, 68]);
  } else {
    s += rect(10, 100, 300, 70, ` fill="${MANTLE}" fill-opacity="0.45"`);
    s += poly([[10, 90], [105, 86], [132, 52], [146, 70], [160, 30], [160, 120], [146, 158], [130, 122], [10, 118]], LAND, hi(1));
    s += poly([[160, 30], [178, 66], [192, 54], [215, 86], [310, 90], [310, 118], [180, 122], [160, 120]], LAND, `${hi(2)} fill-opacity="0.75"`);
    s += arrow(30, 104, 95, 104, '#ffffff', 4, 11) + arrow(290, 104, 225, 104, '#ffffff', 4, 11);
    s += badge(1, 45, 45, [50, 90]) + badge(2, 275, 45, [262, 90]) + badge(3, 108, 25, [156, 34]) + badge(4, 215, 152, [152, 140]);
  }
  return { w: 320, h: kind === 3 ? 180 : kind === 2 ? 186 : 176, body: s };
}

const PLATE_COUNT = [4, 5, 4, 4];
const PLATE_ALT = [
  'Schnitt durch zwei Platten am Meeresboden, die sich voneinander entfernen; in der Lücke steigt Gesteinsschmelze auf',
  'Schnitt durch zwei Platten, die sich aufeinander zu bewegen; die eine taucht unter die andere ab, auf der anderen steht ein Vulkan',
  'Blick von oben auf zwei Platten, die in entgegengesetzter Richtung aneinander vorbeigleiten; ein Fluss ist versetzt',
  'Schnitt durch zwei dicke Platten, die sich aufeinander zu bewegen; an der Grenze türmt sich ein Gebirge auf',
];

/** 1 Magmakammer, 2 Schlot, 3 Krater, 4 Lavastrom, 5 Gesteinsschichten, 6 Aschewolke (nur Schichtvulkan). */
function drawVolcano([kind, h = 0]: number[]): { w: number; h: number; body: string } {
  const strato = kind === 1;
  const mark = (n: number) => (h === n ? ACCENT : INK);
  const wid = (n: number) => (h === n ? 3.5 : 1.3);
  let s = rect(10, 160, 300, 60, ` fill="${BROWN}" fill-opacity="0.3"`) + line(10, 160, 310, 160, 1.2);
  const left = strato ? 60 : 12;
  const right = 320 - left;
  const topY = strato ? 62 : 108;
  const rim = strato ? 14 : 22;
  const flank = (side: number, f: number): string => {
    // Flanke: f = 1 äußerste, kleiner = innere Schicht.
    const fx = 160 + side * (160 - left) * f;
    const tx = 160 + side * rim;
    const ty = 160 - (160 - topY) * f;
    const c = strato ? `Q${fmt(160 + side * 38 * f)} ${fmt(160 - 44 * f)}` : `Q${fmt(160 + side * 85 * f)} ${fmt(160 - 58 * f)}`;
    return `M${fmt(fx)} 160${c} ${fmt(tx)} ${fmt(ty)}`;
  };
  s += path(`M${left} 160${strato ? 'Q122 116' : 'Q75 102'} ${160 - rim} ${topY}L160 ${topY + 14}L${160 + rim} ${topY}${strato ? 'Q198 116' : 'Q245 102'} ${right} 160Z`, strato ? '#868e96' : '#495057', INK, 1.5, ' fill-opacity="0.65"');
  const layers = strato ? [0.78, 0.56, 0.34] : [0.72, 0.44];
  layers.forEach((f, i) => {
    for (const side of [-1, 1]) s += path(flank(side, f), 'none', h === 5 ? ACCENT : strato && i % 2 === 0 ? '#343a40' : '#adb5bd', h === 5 ? 3 : strato && i % 2 === 0 ? 3 : 1.8);
  });
  s += `<ellipse cx="160" cy="194" rx="62" ry="18" fill="${RED}" stroke="${mark(1)}" stroke-width="${wid(1)}"/>`;
  s += rect(155, topY + 12, 10, 178 - topY - 8, ` fill="${RED}" stroke="${mark(2)}" stroke-width="${h === 2 ? 3 : 0.6}"`);
  s += path(`M${160 - rim} ${topY}L160 ${topY + 14}L${160 + rim} ${topY}`, 'none', h === 3 ? ACCENT : INK, h === 3 ? 4 : 2);
  s += path(strato ? 'M170 68Q196 112 240 148' : 'M178 112Q230 122 300 154', 'none', RED, h === 4 ? 8 : 5);
  if (strato) {
    for (const [x, y, r] of [[160, 40, 13], [146, 28, 15], [172, 24, 17], [155, 16, 14]] as const) s += circ(x, y, r, ` fill="${h === 6 ? ACCENT : '#adb5bd'}" fill-opacity="0.8"`);
  }
  s += badge(1, 40, 196, [105, 196]) + badge(2, 120, 138, [155, 146]) + badge(3, 108, strato ? 46 : 80, [154, topY + 9]);
  s += badge(4, strato ? 268 : 270, strato ? 100 : 94, strato ? [214, 128] : [250, 135]) + badge(5, 40, strato ? 100 : 86, [strato ? 106 : 90, strato ? 135 : 139]);
  if (strato) s += badge(6, 232, 26, [188, 26]);
  return { w: 320, h: 222, body: s };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Passatkreislauf, Jahreszeiten, Wasserkreislauf

const cloud = (x: number, y: number, color = '#adb5bd') =>
  [[-14, 3, 9], [-3, -4, 12], [10, -1, 10], [18, 5, 7], [2, 5, 10]].map(([dx, dy, r]) => circ(x + dx!, y + dy!, r!, ` fill="${color}"`)).join('');
const rain = (x: number, y: number, len: number) => [-12, -3, 6, 15].map((dx) => line(x + dx, y, x + dx - 6, y + len, 1.6, BLUE, ' stroke-dasharray="4 4"')).join('');

/** 1 aufsteigende Luft mit Regen, 2 Höhenströmung, 3 absinkende Luft, 4 Passat am Boden. */
function drawTradeWinds([h = 0]: number[]): { w: number; h: number; body: string } {
  const col = (n: number) => (h === n ? ACCENT : INK);
  const wid = (n: number) => (h === n ? 5 : 2.6);
  let s = rect(10, 176, 340, 10, ` fill="${BROWN}" fill-opacity="0.6"`);
  s += cloud(180, 42) + rain(180, 56, 40);
  s += arrow(168, 162, 168, 66, col(1), wid(1), 10) + arrow(192, 162, 192, 66, col(1), wid(1), 10);
  s += arrow(150, 28, 56, 28, col(2), wid(2), 10) + arrow(210, 28, 304, 28, col(2), wid(2), 10);
  s += arrow(40, 46, 40, 158, col(3), wid(3), 10) + arrow(320, 46, 320, 158, col(3), wid(3), 10);
  s += arrow(58, 164, 152, 164, col(4), wid(4), 10) + arrow(302, 164, 208, 164, col(4), wid(4), 10);
  s += badge(1, 180, 118) + badge(2, 105, 45) + badge(3, 62, 100) + badge(4, 105, 147);
  s += badge(2, 255, 45) + badge(3, 298, 100) + badge(4, 255, 147);
  s += text(40, 200, '30° S', 10) + text(180, 200, '0°', 10) + text(320, 200, '30° N', 10);
  return { w: 360, h: 206, body: s };
}

/** Erdbahn mit vier Stellungen; die Achse zeigt immer in dieselbe Richtung. 1 links (Juni), 2 unten (September), 3 rechts (Dezember), 4 oben (März). */
function drawSeasons([h = 0]: number[]): { w: number; h: number; body: string } {
  const cx = 180;
  const cy = 120;
  const rx = 128;
  const ry = 76;
  let s = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
  s += circ(cx, cy, 24, ` fill="#fab005"`);
  for (let i = 0; i < 12; i++) s += line(cx + 28 * Math.cos(i * 30 * RAD), cy + 28 * Math.sin(i * 30 * RAD), cx + 36 * Math.cos(i * 30 * RAD), cy + 36 * Math.sin(i * 30 * RAD), 2, '#fab005');
  // Umlaufrichtung (von Norden gesehen gegen den Uhrzeigersinn): Pfeilspitzen auf der Bahn.
  for (const t of [135, 225, 315, 45]) {
    const at = (d: number): P => [cx + rx * Math.cos(d * RAD), cy - ry * Math.sin(d * RAD)];
    s += arrow(...at(t - 5), ...at(t + 5), INK, 1.8, 9);
  }
  const r = 17;
  const places: P[] = [[cx - rx, cy], [cx, cy + ry], [cx + rx, cy], [cx, cy - ry]];
  places.forEach(([x, y], i) => {
    const d = Math.hypot(cx - x, cy - y);
    // Nachtseite: der Halbkreis, der von der Sonne abgewandt ist.
    const px = (-(cy - y) / d) * r;
    const py = ((cx - x) / d) * r;
    s += circ(x, y, r, ` fill="#74c0fc"`);
    s += path(`M${fmt(x + px)} ${fmt(y + py)}A${r} ${r} 0 0 1 ${fmt(x - px)} ${fmt(y - py)}Z`, '#1c3a5e', 'none', 0);
    s += circ(x, y, r, ` fill="none" stroke="${h === i + 1 ? ACCENT : INK}" stroke-width="${h === i + 1 ? 4 : 1}"`);
    const ax = Math.sin(23.4 * RAD);
    const ay = Math.cos(23.4 * RAD);
    s += line(x - ax * 27, y + ay * 27, x + ax * 27, y - ay * 27, 2);
    s += line(x - ay * r, y - ax * r, x + ay * r, y + ax * r, 1.2, RED);
    s += text(x + ax * 34, y - ay * 29, 'N', 9);
  });
  const tags: P[] = [[cx - rx - 28, cy + 26], [cx - 30, cy + ry + 18], [cx + rx + 28, cy + 26], [cx - 30, cy - ry - 16]];
  tags.forEach(([x, y], i) => (s += badge(i + 1, x, y)));
  return { w: 360, h: 236, body: s };
}

/** 1 Verdunstung, 2 Wolkenbildung, 3 Transport durch den Wind, 4 Niederschlag, 5 Abfluss im Fluss, 6 Versickerung und Grundwasser. */
function drawWaterCycle([h = 0]: number[]): { w: number; h: number; body: string } {
  const col = (n: number, normal = INK) => (h === n ? ACCENT : normal);
  const wid = (n: number) => (h === n ? 5 : 2.4);
  let s = poly([[150, 180], [210, 140], [262, 60], [290, 98], [308, 82], [350, 130], [350, 220], [150, 220]], BROWN, ' fill-opacity="0.45"');
  s += path('M10 180L150 180Q160 210 120 220L10 220Z', BLUE, 'none', 0, ' fill-opacity="0.6"');
  s += circ(34, 34, 18, ` fill="#fab005"`);
  s += cloud(92, 48) + cloud(248, 36, '#868e96');
  s += [70, 95, 120].map((x) => arrow(x, 172, x, 92, col(1, BLUE), wid(1), 9)).join('');
  s += arrow(130, 42, 205, 34, col(3), wid(3), 10);
  s += h === 4 ? [236, 248, 260].map((x) => line(x, 52, x - 8, 92, 3.5, ACCENT)).join('') : rain(248, 52, 40);
  if (h === 2) s += circ(92, 48, 28, ` fill="none" stroke="${ACCENT}" stroke-width="4"`);
  s += path('M256 76Q232 120 205 144Q186 170 150 181', 'none', col(5, BLUE), h === 5 ? 6 : 3.5);
  s += arrow(285, 104, 280, 180, col(6, BLUE), wid(6), 9) + arrow(280, 196, 140, 205, col(6, BLUE), wid(6), 9);
  s += badge(1, 48, 130) + badge(2, 92, 16, [92, 36]) + badge(3, 168, 20) + badge(4, 218, 82) + badge(5, 176, 134, [193, 161]) + badge(6, 314, 180);
  return { w: 360, h: 224, body: s };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Zeitleiste und Ständepyramide

const YEAR_MIN = -5_000_000;
const YEAR_MAX = 2100;
/** Jahreszahl; `era` hängt auch nach Christus den Zusatz an (wenn die Leiste die Zeitenwende überschreitet). */
const yearText = (y: number, era: boolean) => (y < 0 ? `${grouped(-y)} v.\u00a0Chr.` : y === 0 ? 'Chr. Geburt' : era ? `${y} n.\u00a0Chr.` : String(y));

function checkRange(von: number, bis: number): void {
  intIn(von, YEAR_MIN, YEAR_MAX, 'Anfangsjahr');
  intIn(bis, YEAR_MIN, YEAR_MAX, 'Endjahr');
  need(bis > von, 'Zeitleiste: „bis“ muss nach „von“ liegen');
}

const axisStep = (span: number): number => {
  const raw = span / 5;
  const p = 10 ** Math.floor(Math.log10(raw));
  return Math.max(1, ([1, 2, 5, 10].find((f) => f * p >= raw) ?? 10) * p);
};

const TL = 46;
const TW = 388;

/** Achse mit beschrifteten Strichen auf Höhe `y`. */
function yearAxis(von: number, bis: number, y: number): string {
  const step = axisStep(bis - von);
  const X = (v: number) => TL + ((v - von) / (bis - von)) * TW;
  let s = arrow(TL - 14, y, TL + TW + 24, y, INK, 2, 9);
  for (let v = Math.ceil(von / step) * step; v <= bis; v += step) {
    s += line(X(v), y - 5, X(v), y + 5, 1.4);
    s += text(X(v), y + 16, yearText(v === 0 ? 0 : v, von < 0), 8.5);
  }
  return s;
}

/** Beschriftungen ohne Überlappung auf Zeilen verteilen; liefert je Eintrag (Reihenfolge wie Eingabe) Mitte und Zeile. */
function lanes(xs: number[], widths: number[], total: number): { x: number; lane: number }[] {
  const ends: number[] = [];
  const out: { x: number; lane: number }[] = [];
  for (const i of xs.map((_, i) => i).sort((a, b) => xs[a]! - xs[b]!)) {
    const half = widths[i]! / 2;
    const x = Math.min(total - half - 1, Math.max(half + 1, xs[i]!));
    let lane = ends.findIndex((e) => e <= x - half - 3);
    if (lane < 0) lane = ends.length;
    ends[lane] = x + half;
    out[i] = { x, lane };
  }
  return out;
}

/** `zeitleiste` (mit Jahreszahl an jeder Marke) und `zeitmarken` (nur Nummern, Jahr an der Achse ablesen). */
function drawTimeline([von, bis, ...marks]: number[], labelled: boolean): { w: number; h: number; body: string } {
  const w = TL + TW + 50;
  const xs = marks.map((m) => TL + ((m - von!) / (bis! - von!)) * TW);
  const labels = marks.map((m) => (labelled ? yearText(m, von! < 0) : ''));
  const placed = lanes(xs, labels.map((l) => Math.max(18, l.length * 5.2 + 6)), w);
  const rows = placed.length ? Math.max(...placed.map((p) => p.lane)) + 1 : 0;
  const row = labelled ? 32 : 20;
  const y = 14 + rows * row + 6;
  let s = '';
  placed.forEach((p, i) => {
    const by = y - 6 - p.lane * row - (labelled ? 22 : 10);
    s += line(p.x, by + 6, xs[i]!, y, 0.9) + circ(xs[i]!, y, 3.4, ` fill="${ACCENT}"`);
  });
  s += yearAxis(von!, bis!, y);
  placed.forEach((p, i) => {
    const by = y - 6 - p.lane * row - (labelled ? 22 : 10);
    s += badge(i + 1, p.x, by);
    if (labelled) s += text(p.x, by + 18, labels[i]!, 9.5, 'middle', INK, ' font-weight="700"');
  });
  return { w, h: y + 24, body: s };
}

function checkTimeline([von, bis, ...marks]: number[], minMarks: number): void {
  checkRange(von!, bis!);
  need(marks.length >= minMarks, 'Zeitleiste: mindestens eine Marke angeben');
  for (const m of marks) {
    intIn(m, von!, bis!, 'Jahr einer Marke (innerhalb der Leiste)');
    need(m !== 0, 'Ein Jahr 0 gibt es nicht');
  }
}

const rangeAlt = (von: number, bis: number) => `von ${yearText(von, von < 0)} bis ${yearText(bis, von < 0)}`;

/** `zeitbalken(von; bis; a1; e1; …)`: Zeiträume als nummerierte Balken. */
function drawSpans([von, bis, ...v]: number[]): { w: number; h: number; body: string } {
  const X = (y: number) => TL + ((y - von!) / (bis! - von!)) * TW;
  const n = v.length / 2;
  const y = 14 + n * 22;
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = X(v[2 * i]!);
    const b = X(v[2 * i + 1]!);
    const by = 8 + i * 22;
    s += rect(a, by, Math.max(2, b - a), 16, ` fill="${[BLUE, GREEN, BROWN, '#7048e8', RED, '#0c8599'][i % 6]}" fill-opacity="0.65"`);
    s += line(a, by + 16, a, y, 0.6, INK, ' stroke-dasharray="3 3" stroke-opacity="0.6"') + line(b, by + 16, b, y, 0.6, INK, ' stroke-dasharray="3 3" stroke-opacity="0.6"');
    s += badge(i + 1, (a + b) / 2, by + 8);
  }
  return { w: TL + TW + 50, h: y + 24, body: s + yearAxis(von!, bis!, y) };
}

function checkSpans([von, bis, ...v]: number[]): void {
  checkRange(von!, bis!);
  need(v.length >= 2 && v.length % 2 === 0, 'Zeitbalken: je Zeitraum Anfang und Ende angeben');
  for (let i = 0; i < v.length; i += 2) {
    intIn(v[i]!, von!, bis!, 'Anfang eines Zeitraums');
    intIn(v[i + 1]!, von!, bis!, 'Ende eines Zeitraums');
    need(v[i + 1]! > v[i]!, 'Zeitbalken: das Ende muss nach dem Anfang liegen');
  }
}

function drawEstates([n, h = 0]: number[]): { w: number; h: number; body: string } {
  const row = 34;
  const H = n! * row;
  const cx = 130;
  let s = '';
  for (let i = 0; i < n!; i++) {
    const top = 8 + i * row;
    const half = (y: number) => 14 + (y / H) * 106;
    const a = half(i * row);
    const b = half((i + 1) * row);
    s += poly([[cx - a, top], [cx + a, top], [cx + b, top + row], [cx - b, top + row]], h === i + 1 ? ACCENT : BLUE, ` fill-opacity="${h === i + 1 ? 0.75 : 0.12 + (0.3 * (i % 2))}" stroke="${INK}" stroke-width="1.5"`);
    s += badge(i + 1, cx, top + row / 2);
  }
  return { w: 260, h: H + 16, body: s };
}

export const GEO_FIGURES: Record<string, FigureDef> = {
  klimadiagramm: {
    label: 'Klimadiagramm',
    usage: 'klimadiagramm(station; kopf) – echte Station, z. B. klimadiagramm(stuttgart); kopf: 1 ohne Jahreswerte, 2 ohne Namen, 3 ohne beides; oder klimadiagramm(t1; …; t12; n1; …; n12) – 12 Monatstemperaturen in °C, dann 12 Niederschläge in mm (Januar bis Dezember); 10 °C ≙ 20 mm',
    min: 1,
    max: 24,
    check: checkClimate,
    draw: drawClimate,
    alt: climateAlt,
    words: climateWords,
  },
  alterspyramide: {
    label: 'Alterspyramide',
    usage: 'alterspyramide(form) – 1 Pyramide, 2 Glocke, 3 Urne; oder alterspyramide(m1; …; m9; w1; …; w9) – Prozent je Altersgruppe (0–9 bis 80+), erst Männer, dann Frauen',
    min: 1,
    max: 18,
    check: (a) => {
      if (a.length === 1) return intIn(a[0]!, 1, 3, 'Form (1 Pyramide, 2 Glocke, 3 Urne)');
      need(a.length === 18, 'Alterspyramide braucht 1 Wert (Form) oder 18 Werte (9 für Männer, 9 für Frauen)');
      a.forEach((x) => numIn(x, 0, 40, 'Anteil in Prozent'));
      need(a.some((x) => x > 0), 'Alterspyramide: mindestens ein Anteil muss größer als 0 sein');
    },
    draw: drawPyramid,
    alt: pyramidAlt,
  },
  gradnetz: {
    label: 'Gradnetz',
    usage: 'gradnetz(breite; laenge) – Punkt im Gradnetz; Breite −90 bis 90 (Süden negativ), Länge −180 bis 180 (Westen negativ), beide in Zehnerschritten',
    min: 2,
    max: 2,
    check: ([b, l]) => {
      intIn(b!, -90, 90, 'Breite');
      intIn(l!, -180, 180, 'Länge');
      need(b! % 10 === 0 && l! % 10 === 0, 'Gradnetz: Breite und Länge in Zehnerschritten angeben');
    },
    draw: drawGrid,
    alt: ([b, l]) => `Gradnetz mit Äquator und Nullmeridian, Linien alle 10°, beschriftet alle 30°; ein Punkt bei ${Math.abs(b!)}° ${b! < 0 ? 'unterhalb' : 'oberhalb'} des Äquators und ${Math.abs(l!)}° ${l! < 0 ? 'links' : 'rechts'} des Nullmeridians`,
  },
  globus: {
    label: 'Globus mit Linien',
    usage: 'globus() oder globus(n) – Erdkugel mit den Nummern 1 bis 6; n hebt eine hervor',
    min: 0,
    max: 1,
    check: ([h = 0]) => checkMarked(h, 6),
    draw: drawGlobe,
    alt: ([h = 0]) => `Erdkugel mit Punkten und Linien, nummeriert ${numbers(6)}${marked(h)}`,
  },
  kompass: {
    label: 'Kompassrose',
    usage: 'kompass(grad) oder kompass(grad; 1) – Pfeil, im Uhrzeigersinn von Norden gemessen (0 bis 315 in 45er-Schritten); mit 1 sind alle acht Richtungen beschriftet, sonst nur N',
    min: 1,
    max: 2,
    check: ([d, b = 0]) => {
      intIn(d!, 0, 315, 'Winkel');
      need(d! % 45 === 0, 'Kompass: Winkel in 45er-Schritten');
      intIn(b, 0, 1, 'Beschriftung (0 nur N, 1 alle)');
    },
    draw: drawCompass,
    alt: ([d, b = 0]) => (b ? `Kompassrose mit allen acht Richtungen; der Pfeil zeigt nach ${COMPASS[d! / 45]}` : `Kompassrose, Norden ist oben; der Pfeil ist im Uhrzeigersinn um ${d}° gegen Norden gedreht`),
  },
  massstab: {
    label: 'Maßstab',
    usage: 'massstab(nenner; cm) – Strecke AB mit Lineal im Maßstab 1 : nenner; massstab(nenner; cm; 1) – Strecke über einer Maßstabsleiste (cm 0,5 bis 10)',
    min: 2,
    max: 3,
    check: ([n, cm, kind = 0]) => {
      intIn(n!, 100, 100_000_000, 'Maßstabszahl');
      numIn(cm!, 0.5, 10, 'Länge in cm');
      need(Math.abs(cm! * 10 - Math.round(cm! * 10)) < 1e-9, 'Länge in cm höchstens mit einer Nachkommastelle');
      intIn(kind, 0, 1, 'Art (0 Lineal, 1 Maßstabsleiste)');
    },
    draw: drawScale,
    alt: scaleAlt,
  },
  hoehenprofil: {
    label: 'Höhenprofil',
    usage: 'hoehenprofil(h1; h2; …) – 3 bis 12 Höhen in Metern (−500 bis 9000), je Kilometer ein Wert',
    min: 3,
    max: 12,
    check: (a) => a.forEach((h) => numIn(h, -500, 9000, 'Höhe in m')),
    draw: drawProfile,
    alt: (a) => `Höhenprofil: ${a.map((h, i) => `bei ${i} km ${grouped(h)} m`).join(', ')}`,
  },
  hoehenlinien: {
    label: 'Höhenlinien',
    usage: 'hoehenlinien(unterste; abstand; linien; steil) – Berg mit 3 bis 6 Höhenlinien; steil: 1 Norden, 2 Osten, 3 Süden, 4 Westen; Punkte 1 und 2 zum Ablesen',
    min: 4,
    max: 4,
    check: ([base, dist, n, steep]) => {
      intIn(base!, 0, 8000, 'Höhe der untersten Linie');
      intIn(dist!, 1, 500, 'Abstand der Linien');
      intIn(n!, 3, 6, 'Zahl der Linien');
      intIn(steep!, 1, 4, 'Steile Seite (1 N, 2 O, 3 S, 4 W)');
    },
    draw: drawContours,
    alt: contourAlt,
  },
  erdschalen: {
    label: 'Schalenbau der Erde',
    usage: 'erdschalen() oder erdschalen(n) – Schnitt mit den Zonen 1 (außen) bis 5 (Mitte); n hebt eine hervor',
    min: 0,
    max: 1,
    check: ([h = 0]) => checkMarked(h, 5),
    draw: drawShells,
    alt: ([h = 0]) => `Ausschnitt aus der Erde mit fünf Schalen, von außen nach innen nummeriert ${numbers(5)}${marked(h)}`,
  },
  plattengrenze: {
    label: 'Plattengrenze',
    usage: 'plattengrenze(typ) oder plattengrenze(typ; n) – 1 auseinander (divergent), 2 Abtauchen (Subduktion), 3 Seitenverschiebung (Transform), 4 Zusammenstoß zweier Kontinente',
    min: 1,
    max: 2,
    check: ([t, h = 0]) => {
      intIn(t!, 1, 4, 'Typ');
      checkMarked(h, t === 3 ? 3 : t === 1 ? 3 : 2);
    },
    draw: drawPlates,
    alt: ([t, h = 0]) => `${PLATE_ALT[t! - 1]}. Nummern ${numbers(PLATE_COUNT[t! - 1]!)}${marked(h)}`,
  },
  vulkan: {
    label: 'Vulkan',
    usage: 'vulkan(typ) oder vulkan(typ; n) – 1 Schichtvulkan (Nummern 1 bis 6), 2 Schildvulkan (1 bis 5)',
    min: 1,
    max: 2,
    check: ([t, h = 0]) => {
      intIn(t!, 1, 2, 'Typ (1 Schichtvulkan, 2 Schildvulkan)');
      checkMarked(h, t === 1 ? 6 : 5);
    },
    draw: drawVolcano,
    alt: ([t, h = 0]) => `Schnitt durch einen ${t === 1 ? 'steilen, kegelförmigen Vulkan mit Wolke' : 'sehr flachen, breiten Vulkan'}, Teile nummeriert ${numbers(t === 1 ? 6 : 5)}${marked(h)}`,
  },
  passatkreislauf: {
    label: 'Passatkreislauf',
    usage: 'passatkreislauf() oder passatkreislauf(n) – Schnitt von 30° S bis 30° N mit den Nummern 1 bis 4',
    min: 0,
    max: 1,
    check: ([h = 0]) => checkMarked(h, 4),
    draw: drawTradeWinds,
    alt: ([h = 0]) => `Luftkreislauf zwischen 30° Süd und 30° Nord mit Pfeilen: in der Mitte aufwärts unter einer Regenwolke, oben nach außen, außen abwärts, am Boden zur Mitte; Nummern ${numbers(4)}${marked(h)}`,
  },
  jahreszeiten: {
    label: 'Erdbahn und Jahreszeiten',
    usage: 'jahreszeiten() oder jahreszeiten(n) – Erdbahn mit geneigter Achse, vier Stellungen 1 (links, 21. Juni), 2 (unten, September), 3 (rechts, Dezember), 4 (oben, März)',
    min: 0,
    max: 1,
    check: ([h = 0]) => checkMarked(h, 4),
    draw: drawSeasons,
    alt: ([h = 0]) => `Erdbahn um die Sonne mit vier Stellungen: 1 links, 2 unten, 3 rechts, 4 oben; die Erdachse ist überall mit dem Nordende nach rechts geneigt${marked(h)}`,
  },
  wasserkreislauf: {
    label: 'Wasserkreislauf',
    usage: 'wasserkreislauf() oder wasserkreislauf(n) – Meer, Wolken, Gebirge und Fluss mit den Nummern 1 bis 6',
    min: 0,
    max: 1,
    check: ([h = 0]) => checkMarked(h, 6),
    draw: drawWaterCycle,
    alt: ([h = 0]) => `Kreislauf des Wassers zwischen Meer und Gebirge mit Pfeilen, Stationen nummeriert ${numbers(6)}${marked(h)}`,
  },
  zeitleiste: {
    label: 'Zeitleiste',
    usage: 'zeitleiste(von; bis; jahr1; …) – bis zu 8 nummerierte Marken mit Jahreszahl; Jahre v. Chr. negativ',
    min: 3,
    max: 10,
    check: (a) => checkTimeline(a, 1),
    draw: (a) => drawTimeline(a, true),
    alt: ([von, bis, ...m]) => `Zeitleiste ${rangeAlt(von!, bis!)} mit Marken: ${m.map((y, i) => `${i + 1} bei ${yearText(y, von! < 0)}`).join(', ')}`,
  },
  zeitmarken: {
    label: 'Zeitleiste ohne Jahreszahlen',
    usage: 'zeitmarken(von; bis; jahr1; …) – wie zeitleiste, aber die Marken tragen nur Nummern (Jahr an der Achse ablesen oder Reihenfolge erfragen)',
    min: 3,
    max: 10,
    check: (a) => checkTimeline(a, 1),
    draw: (a) => drawTimeline(a, false),
    alt: ([von, bis, ...m]) => {
      // Lage in Prozent der Leiste statt Jahreszahl, damit die Beschreibung die Antwort nicht vorsagt.
      return `Zeitleiste ${rangeAlt(von!, bis!)} mit nummerierten Marken: ${m.map((y, i) => `${i + 1} bei ${Math.round(((y - von!) / (bis! - von!)) * 100)} Prozent der Strecke`).join(', ')}`;
    },
  },
  zeitbalken: {
    label: 'Zeiträume auf der Zeitleiste',
    usage: 'zeitbalken(von; bis; anfang1; ende1; …) – 1 bis 6 Zeiträume als nummerierte Balken',
    min: 4,
    max: 14,
    check: checkSpans,
    draw: drawSpans,
    alt: ([von, bis, ...v]) => `Zeitleiste ${rangeAlt(von!, bis!)} mit Balken: ${Array.from({ length: v.length / 2 }, (_, i) => `${i + 1} von ${yearText(v[2 * i]!, von! < 0)} bis ${yearText(v[2 * i + 1]!, von! < 0)}`).join(', ')}`,
  },
  staendepyramide: {
    label: 'Ständepyramide',
    usage: 'staendepyramide(stufen) oder staendepyramide(stufen; n) – 3 bis 6 Stufen, von oben nummeriert; n hebt eine hervor',
    min: 1,
    max: 2,
    check: ([n, h = 0]) => {
      intIn(n!, 3, 6, 'Zahl der Stufen');
      checkMarked(h, n!);
    },
    draw: drawEstates,
    alt: ([n, h = 0]) => `Pyramide mit ${n} Stufen, von oben (schmal) nach unten (breit) nummeriert ${numbers(n!)}${marked(h)}`,
  },
};

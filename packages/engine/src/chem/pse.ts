/*
 * Periodensystem (#2006): Lage der Elemente im Raster, die Zeichnungen `pse`, `pseluecke`, `hauptgruppen` und `elementkachel` und die drei
 * Bildtafeln der Lernart „Bild-Hotspot“ (`psekurz`, `psemetalle`, `psegruppen`). Die Tafeln tragen im Grundkörper keine Schrift.
 */
import type { ZoneBoard } from '../math/zoneBoards';
import { ACCENT, BLUE, BOLD, fmt, INK, line, path, rect, text } from './draw';
import { ELEMENTS, needElement, romanGroup, type ChemElement } from './elements';

type Drawing = { w: number; h: number; body: string };

/** Spalte (0–17) und Zeile (0–6, Lanthanoide 7,5 und Actinoide 8,5) im langen Periodensystem. */
export function longPlace(e: ChemElement): [number, number] {
  if (e.group !== null) return [e.group - 1, e.period - 1];
  return [e.z - (e.period === 6 ? 58 : 90) + 3, e.period + 1.5];
}

const tint = (e: ChemElement): string => (e.kind === 'nichtmetall' ? `fill="${BLUE}" fill-opacity="0.22"` : e.kind === 'halbmetall' ? `fill="${INK}" fill-opacity="0.16"` : 'fill="none"');
const cell = (x: number, y: number, s: number, e: ChemElement, marked: boolean): string =>
  `<rect x="${fmt(x)}" y="${fmt(y)}" width="${s}" height="${s}" ${marked ? `fill="${ACCENT}" fill-opacity="0.45"` : tint(e)} stroke="${INK}" stroke-width="0.8"/>`;
const frame = (x: number, y: number, s: number): string => rect(x, y, s, s, 'none', 1, 3, ACCENT, 2);

function legend(x: number, y: number): string {
  const items: [string, string][] = [['Metall', 'fill="none"'], ['Halbmetall', `fill="${INK}" fill-opacity="0.16"`], ['Nichtmetall', `fill="${BLUE}" fill-opacity="0.22"`]];
  return items.map(([label, fill], i) => `<rect x="${fmt(x + i * 88)}" y="${fmt(y)}" width="12" height="12" ${fill} stroke="${INK}" stroke-width="0.8"/>` + text(x + i * 88 + 17, y + 10, label, 11, '', 'start')).join('');
}

/** Das ganze Periodensystem; `gap`: markierte Felder zeigen „?“ statt des Symbols. */
export function drawPeriodicTable(marked: readonly number[], gap: boolean): Drawing {
  const [s, ox, oy] = [31, 18, 20];
  let body = '';
  let frames = '';
  for (let g = 0; g < 18; g++) body += text(ox + (g + 0.5) * s, oy - 6, String(g + 1), 9);
  for (let p = 0; p < 7; p++) body += text(ox - 8, oy + (p + 0.6) * s, String(p + 1), 10);
  for (const e of ELEMENTS) {
    const [c, r] = longPlace(e);
    const [x, y] = [ox + c * s, oy + r * s];
    const on = marked.includes(e.z);
    body += cell(x, y, s, e, on);
    body += on && gap ? text(x + s / 2, y + 22, '?', 18, BOLD) : text(x + 3, y + 9, String(e.z), 7, '', 'start') + text(x + s / 2, y + 23, e.symbol, 13, e.kind === null ? ' opacity="0.55"' : BOLD);
    if (on) frames += frame(x, y, s);
  }
  // Blasse Symbole ab Element 109: Zu ihnen gibt es kaum Messwerte.
  body += legend(ox + 3 * s, oy + 0.7 * s);
  return { w: ox + 18 * s + 6, h: oy + 9.5 * s + 6, body: body + frames };
}

/** Hauptgruppen der Perioden 1 bis 6 mit Ordnungszahl, Symbol und Atommasse. */
export function drawMainGroups(marked: readonly number[]): Drawing {
  const [s, ox, oy] = [42, 20, 22];
  let body = '';
  let frames = '';
  for (let g = 0; g < 8; g++) body += text(ox + (g + 0.5) * s, oy - 7, romanGroup(g + 1), 11, BOLD);
  for (let p = 0; p < 6; p++) body += text(ox - 9, oy + (p + 0.6) * s, String(p + 1), 11, BOLD);
  for (const e of ELEMENTS) {
    if (e.mainGroup === null || e.period > 6) continue;
    const [x, y] = [ox + (e.mainGroup - 1) * s, oy + (e.period - 1) * s];
    const on = marked.includes(e.z);
    body += cell(x, y, s, e, on) + text(x + 3, y + 10, String(e.z), 8, '', 'start') + text(x + s / 2, y + 26, e.symbol, 16, BOLD) + text(x + s / 2, y + 38, massText(e), 8.5);
    if (on) frames += frame(x, y, s);
  }
  // Lücke zwischen Hauptgruppe II und III: dort stehen in der langen Form die Nebengruppen
  body += line(ox + 2 * s, oy + 3 * s, ox + 2 * s, oy + 6 * s, 3);
  return { w: ox + 8 * s + 6, h: oy + 6 * s + 6, body: body + frames };
}

/** Atommasse wie im Periodensystem: „23,0“, bei radioaktiven Elementen „[209]“. */
export const massText = (e: ChemElement): string => (e.radioactive ? `[${e.mass}]` : e.mass.toFixed(1).replace('.', ','));

/** Ein einzelnes Feld groß: Ordnungszahl, Atommasse, Symbol, Name. `hidden` 1 verdeckt den Namen, 2 Symbol und Name, 3 die Ordnungszahl, 4 die Atommasse. */
export function drawElementTile(z: number, hidden: number): Drawing {
  const e = needElement(z);
  const name = hidden === 1 || hidden === 2 ? '?' : e.name;
  return {
    w: 134,
    h: 144,
    body:
      `<rect x="7" y="7" width="120" height="130" rx="6" ${tint(e)} stroke="${INK}" stroke-width="2.5"/>` +
      text(17, 29, hidden === 3 ? '?' : String(e.z), 16, BOLD, 'start') +
      text(117, 29, hidden === 4 ? '?' : massText(e), 14, '', 'end') +
      text(67, 88, hidden === 2 ? '?' : e.symbol, 46, BOLD) +
      text(67, 121, name, name.length > 13 ? 12 : 14),
  };
}

export const elementListText = (zs: readonly number[]): string => zs.map((z) => needElement(z).name).join(', ');

// ---------------------------------------------------------------- Bildtafeln (Lernart „Bild-Hotspot“)

const share = (x: number): string => String(Math.round(x * 10000) / 10000).replace(/^(-?)0\./, '$1.');
const occlusionOf = (w: number, h: number, rects: readonly (readonly [number, number, number, number])[]): string =>
  rects.map(([x, y, rw, rh], i) => `{{c${i + 1}::image-occlusion:rect:left=${share(x / w)}:top=${share(y / h)}:width=${share(rw / w)}:height=${share(rh / h)}:oi=1}}`).join('<br>');

/** Römische Gruppennummer aus Strichen gezeichnet: Die Tafel bleibt ohne Schrift, die Spalten sind trotzdem abzählbar. */
function strokes(x: number, y: number, roman: string): string {
  const width: Record<string, number> = { I: 4, V: 8, X: 8 };
  let at = x - ([...roman].reduce((s, c) => s + width[c]!, 0) - 1) / 2;
  let d = '';
  for (const c of roman) {
    d += c === 'I' ? `M${fmt(at + 1)} ${y} v9 ` : c === 'V' ? `M${fmt(at)} ${y} l3 9 l3 -9 ` : `M${fmt(at)} ${y} l6 9 m0 -9 l-6 9 `;
    at += width[c]!;
  }
  return path(d.trim(), 'none', 1, 1.4);
}

/** Zonen der kurzen Tafel: alle Hauptgruppenelemente der Perioden 1 bis 4, nach Ordnungszahl. */
export const SHORT_BOARD_ELEMENTS: readonly ChemElement[] = ELEMENTS.filter((e) => e.mainGroup !== null && e.period <= 4);
/** Zonen der Metalltafel: schulwichtige Nebengruppenmetalle, nach Ordnungszahl. */
export const METAL_BOARD_ELEMENTS: readonly ChemElement[] = ['Ti', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ag', 'W', 'Pt', 'Au', 'Hg'].map((s) => ELEMENTS.find((e) => e.symbol === s)!);
/** Zonen der Gruppentafel mit ihren Beschriftungen. */
export const GROUP_BOARD_LABELS: readonly string[] = ['Alkalimetalle', 'Erdalkalimetalle', 'Übergangsmetalle (Nebengruppen)', 'Borgruppe', 'Kohlenstoffgruppe', 'Stickstoffgruppe', 'Chalkogene (Sauerstoffgruppe)', 'Halogene', 'Edelgase'];

const ELEMENT_ASK = { what: 'Welches Element ist markiert?', where: (label: string) => `Wo steht ${label}?` };

function shortBoard(): ZoneBoard {
  const [s, ox, oy] = [38, 6, 20];
  const [w, h] = [ox * 2 + 8 * s, oy + 4 * s + 6];
  let body = '';
  for (let g = 1; g <= 8; g++) body += strokes(ox + (g - 0.5) * s, 6, romanGroup(g));
  const at = (e: ChemElement): [number, number] => [ox + (e.mainGroup! - 1) * s, oy + (e.period - 1) * s];
  for (const e of SHORT_BOARD_ELEMENTS) body += cell(...at(e), s, e, false);
  body += line(ox + 2 * s, oy + 3 * s, ox + 2 * s, oy + 4 * s, 3);
  return { label: 'Periodensystem (Hauptgruppen, Perioden 1 bis 4)', w, h, body, occlusion: occlusionOf(w, h, SHORT_BOARD_ELEMENTS.map((e) => [...at(e), s, s] as const)), dense: true, ask: ELEMENT_ASK };
}

function metalBoard(): ZoneBoard {
  // Die Nebengruppen sind breiter gezeichnet als die Hauptgruppen, damit sich ihre Felder auch am Handy treffen lassen.
  const [narrow, wide, tall, ox, oy] = [9, 28, 28, 4, 5];
  const left = (c: number) => ox + (c <= 2 ? c * narrow : c <= 12 ? 2 * narrow + (c - 2) * wide : 2 * narrow + 10 * wide + (c - 12) * narrow);
  const [w, h] = [left(18) + ox, oy + 7 * tall + 5];
  const box = (e: ChemElement): [number, number, number, number] => {
    const [c, r] = longPlace(e);
    return [left(c), oy + r * tall, left(c + 1) - left(c), tall];
  };
  const body = ELEMENTS.filter((e) => e.group !== null)
    .map((e) => {
      const [x, y, cw, ch] = box(e);
      return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cw)}" height="${fmt(ch)}" ${tint(e)} stroke="${INK}" stroke-width="0.8"/>`;
    })
    .join('');
  return { label: 'Periodensystem (Nebengruppen)', w, h, body, occlusion: occlusionOf(w, h, METAL_BOARD_ELEMENTS.map(box)), dense: true, ask: ELEMENT_ASK };
}

function groupBoard(): ZoneBoard {
  const [s, sub, ox, oy] = [36, 50, 6, 30];
  const left = (g: number) => ox + (g <= 2 ? (g - 1) * s : (g - 1) * s + sub);
  const [w, h] = [ox * 2 + 8 * s + sub, oy + 7 * 26 + 30];
  const tall = 26;
  let body = '';
  for (const e of ELEMENTS) if (e.mainGroup !== null) body += `<rect x="${left(e.mainGroup)}" y="${oy + (e.period - 1) * tall}" width="${s}" height="${tall}" ${tint(e)} stroke="${INK}" stroke-width="0.8"/>`;
  for (let r = 3; r < 7; r++) for (let c = 0; c < 10; c++) body += `<rect x="${ox + 2 * s + c * (sub / 10)}" y="${oy + r * tall}" width="${sub / 10}" height="${tall}" fill="none" stroke="${INK}" stroke-width="0.5"/>`;
  const column = (g: number, from: number): readonly [number, number, number, number] => [left(g), oy + from * tall, s, (7 - from) * tall];
  const zones = [column(1, 1), column(2, 1), [ox + 2 * s, oy + 3 * tall, sub, 4 * tall] as const, column(3, 1), column(4, 1), column(5, 1), column(6, 1), column(7, 1), column(8, 0)];
  // Anker abwechselnd hoch und tief, damit die Plaketten weit genug auseinanderliegen
  const anchors = Object.fromEntries(zones.map(([x, , zw], i) => [i + 1, [Math.round(((x + zw / 2) / w) * 10000) / 10000, Math.round(((oy + (i % 2 ? 5.6 : i === 2 ? 3.7 : 2.6) * tall) / h) * 10000) / 10000] as [number, number]]));
  return { label: 'Periodensystem (Gruppen)', w, h, body, occlusion: occlusionOf(w, h, zones), anchors, ask: { what: 'Welche Elementgruppe ist markiert?', where: (label) => `Wo stehen die Elemente der Gruppe „${label}“?` } };
}

export const PSE_BOARDS: Readonly<Record<string, ZoneBoard>> = { psekurz: shortBoard(), psemetalle: metalBoard(), psegruppen: groupBoard() };

/*
 * Chemie-Figuren für den Katalog von `figures.ts` (#2006). Regeln wie bei Mathe und Physik: Das Bild entsteht nur aus Zahlen. Zusätzlich darf
 * ein Wert als Wort dastehen (`lewis(H2O)`, `pse(Na; Cl)`, `laborgeraet(trichter)`, `energiediagramm(exo)`); `word` macht daraus die feste
 * Nummer. Der Alternativtext nennt nie, was meist gefragt ist (Name des Stoffs, Geräts oder Elements).
 */
import type { PhysicsFigureDef } from '../math/physicsFigures';
import { MathError } from '../math/rational';
import { ACCENT, arrow, BLUE, BOLD, circle, de, fmt, INK, intIn, line, need, path, rect, text } from './draw';
import { elementByName, elementOf, needElement } from './elements';
import { bondsOf, freeAngles, lonePairs, MOLECULES, partialCharges, type Molecule } from './molecules';
import { GHS, ghsBody, LAB_DEVICES } from './labware';
import { drawElementTile, drawMainGroups, drawPeriodicTable, elementListText } from './pse';
import { needSubstance, SUBSTANCES, substanceOf } from './substances';

export interface ChemFigureDef extends PhysicsFigureDef {
  /** Übersetzt ein Wort an Stelle `index` in seine Zahl; undefined, wenn es keines ist. */
  word?: (word: string, index: number) => number | undefined;
  /** Von `figures.ts` genutzt; entsteht unten aus `word`. */
  words?: { read: (parts: readonly string[]) => number[]; write: (a: readonly number[]) => string[] };
}

type Drawing = { w: number; h: number; body: string };

const umlauts = (s: string): string => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const wordList =
  (...lists: readonly (readonly string[])[]) =>
  (word: string, index: number): number | undefined => {
    const at = lists[index]?.indexOf(umlauts(word)) ?? -1;
    return at < 0 ? undefined : at + 1;
  };
// Kleingeschrieben („na“) nur ganz klein, wie in Dateinamen: „CO“ bleibt Kohlenstoffmonooxid und wird nie Cobalt.
const elementWord = (word: string): number | undefined => (elementOf(word) ?? elementByName(word) ?? (word === word.toLowerCase() ? elementOf(word[0]!.toUpperCase() + word.slice(1)) : undefined))?.z;
const SUBSTANCE_WORDS = new Map(SUBSTANCES.map((s) => [umlauts(s.name).replace(/-ion$/, ''), s.nr]));
const substanceWord = (word: string): number | undefined => substanceOf(word)?.nr ?? SUBSTANCE_WORDS.get(umlauts(word));

// ---------------------------------------------------------------- Atome

const SHELL_NAMES = ['K', 'L', 'M', 'N'];

function shellCounts(electrons: number): number[] {
  const out: number[] = [];
  for (const max of [2, 8, 8, 2]) {
    if (electrons <= 0) break;
    out.push(Math.min(max, electrons));
    electrons -= max;
  }
  return out;
}

function drawShells(z: number, charge: number, label: number): Drawing {
  const counts = shellCounts(z - charge);
  const R = 24 + 19 * Math.max(1, counts.length);
  const c = R + 14;
  let body = '';
  counts.forEach((n, i) => {
    const r = 24 + 19 * (i + 1);
    body += circle(c, c, r, 'none', 1, 1.3);
    // Elektronen paarweise auf vier Seiten, wie im Unterricht üblich
    const sides = n <= 4 ? Array.from({ length: n }, (_, k) => -90 + (n === 2 ? 180 : 90) * k) : Array.from({ length: n }, (_, k) => -90 + 90 * (k % 4) + (k + 4 < n || k >= 4 ? (k < 4 ? -1 : 1) * (150 / r) * 1.6 : 0));
    for (const a of sides) body += circle(c + r * Math.cos((a * Math.PI) / 180), c + r * Math.sin((a * Math.PI) / 180), 4.2, BLUE, 1, 0);
  });
  body += circle(c, c, 21, ACCENT, 0.35, 2) + text(c, c + 5, label === 0 ? '?' : label === 2 ? needElement(z).symbol : `${z}+`, 14, BOLD);
  return { w: 2 * c, h: 2 * c, body };
}

/** Lewis-Schreibweise eines Atoms: Symbol mit Außenelektronen (Punkte), Paare als Strich. */
function drawLewisAtom(z: number, charge: number): Drawing {
  const e = needElement(z);
  const n = Math.max(0, z <= 2 && charge === 0 ? e.valence! : e.valence! - charge);
  const c = 45;
  let body = text(c, c + 10, e.symbol, 28, BOLD);
  const sides: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const half = 13 + (e.symbol.length > 1 ? 7 : 0);
  // Helium: beide Elektronen bilden ein Paar
  const per = z === 2 ? [2, 0, 0, 0] : sides.map((_, i) => (i < n ? 1 : 0) + (i + 4 < n ? 1 : 0));
  sides.forEach(([dx, dy], i) => {
    const [x, y] = [c + dx * (half + 7), c + dy * 22];
    if (per[i] === 2) body += dx ? line(x, y - 8, x, y + 8, 2.8) : line(x - 8, y, x + 8, y, 2.8);
    else if (per[i] === 1) body += circle(x, y, 3.2, INK, 1, 0);
  });
  if (charge) body += text(c + half + 14, c - 14, `${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '−'}`, 15, BOLD, 'start');
  return { w: 104, h: 90, body };
}

// ---------------------------------------------------------------- Moleküle

/** `view` 0 nur Bindungen, 1 mit freien Elektronenpaaren, 2 mit Partialladungen. */
function drawMolecule(m: Molecule, view: number): Drawing {
  const u = 42;
  const xs = m.atoms.map((a) => a[1] * u);
  const ys = m.atoms.map((a) => a[2] * u);
  const pad = 26;
  const [x0, y0] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  const at = (i: number): [number, number] => [xs[i]! - x0, ys[i]! - y0];
  let [w, h] = [Math.max(...xs) - x0 + pad, Math.max(...ys) - y0 + pad];
  let body = '';
  for (const [a, b, order] of m.bonds) {
    const [[ax, ay], [bx, by]] = [at(a), at(b)];
    const len = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
    const free = (i: number) => (m.atoms[i]![0].length > 1 && Math.abs(ux) > 0.5 ? 14 : 10.5);
    for (const off of order === 1 ? [0] : order === 2 ? [-2.7, 2.7] : [-4.6, 0, 4.6]) body += line(ax + ux * free(a) - uy * off, ay + uy * free(a) + ux * off, bx - ux * free(b) - uy * off, by - uy * free(b) + ux * off, 2);
  }
  const partial = view === 2 ? partialCharges(m) : [];
  m.atoms.forEach(([symbol], i) => {
    const [x, y] = at(i);
    body += text(x, y + 6, symbol, 17, BOLD);
    if (view === 1)
      for (const angle of freeAngles(m, i, lonePairs(m, i))) {
        const t = (angle * Math.PI) / 180;
        const r = symbol.length > 1 && Math.abs(Math.cos(t)) > 0.6 ? 17 : 13.5;
        const [px, py] = [x + r * Math.cos(t), y + r * Math.sin(t)];
        body += line(px - 6.5 * Math.sin(t), py + 6.5 * Math.cos(t), px + 6.5 * Math.sin(t), py - 6.5 * Math.cos(t), 2.4, BLUE);
      }
    if (partial[i]) {
      const t = (freeAngles(m, i, 1)[0]! * Math.PI) / 180;
      body += text(x + 18 * Math.cos(t), y + 18 * Math.sin(t) + 4, partial[i]! > 0 ? 'δ+' : 'δ−', 12, BOLD, 'middle', partial[i]! > 0 ? ACCENT : BLUE);
    }
  });
  if (m.charge) {
    body = `<g transform="translate(8 6)">${body}</g>` + path(`M12 6 H6 V${fmt(h + 6)} H12 M${fmt(w + 4)} 6 H${fmt(w + 10)} V${fmt(h + 6)} H${fmt(w + 4)}`) + text(w + 15, 16, m.charge[1] > 0 ? '+' : '−', 17, BOLD, 'start');
    [w, h] = [w + 30, h + 12];
  }
  return { w, h, body };
}

const moleculeOf = (nr: number): Molecule | undefined => MOLECULES[SUBSTANCES[nr - 1]?.key ?? ''];
const MOLECULE_KEYS = Object.keys(MOLECULES).join(', ');
function checkMolecule(nr: number): void {
  const s = needSubstance(nr);
  need(moleculeOf(nr) !== undefined, `Für ${s.name} gibt es keine Strukturformel (vorhanden: ${MOLECULE_KEYS})`);
}
function moleculeAlt(m: Molecule): string {
  const counts = new Map<string, number>();
  for (const [symbol] of m.atoms) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  const atoms = [...counts].map(([s, n]) => `${n} ${s}-${n === 1 ? 'Atom' : 'Atomen'}`).join(', ');
  const orders = ['', 'Einfachbindung', 'Doppelbindung', 'Dreifachbindung'];
  const bonds = [1, 2, 3].map((o) => ({ o, n: m.bonds.filter((b) => b[2] === o).length })).filter((b) => b.n > 0).map(({ o, n }) => `${n} ${orders[o]}${n === 1 ? '' : 'en'}`).join(', ');
  return `${atoms}; ${bonds}${m.charge ? `; ${m.charge[1] > 0 ? 'einfach positiv' : 'einfach negativ'} geladen` : ''}`;
}

// ---------------------------------------------------------------- Teilchen

/** Feste, unregelmäßige Lagen (kein Zufall): gleiche Zeichnung bei jedem Aufruf. */
const wobble = (i: number, k: number): number => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1);

function drawParticles(state: number): Drawing {
  const [w, h, r] = [150, 130, 8];
  let body = path('M10 12 V120 H140 V12', 'none', 1, 3);
  const ball = (x: number, y: number) => circle(x, y, r, ACCENT, 0.7, 1.5);
  if (state === 1) for (let row = 0; row < 4; row++) for (let c = 0; c < 7; c++) body += ball(27 + c * 16, 110.5 - row * 16);
  else if (state === 2) {
    const rows = [[20, 37, 55, 72, 91, 108, 127], [28, 46, 65, 82, 101, 119], [21, 39, 57, 75, 95, 113, 130], [30, 52, 71, 89, 108, 125]];
    rows.forEach((xs, row) => xs.forEach((x, i) => (body += ball(x, 109.5 - row * 16.5 + 1.8 * wobble(i + 1, row)))));
  } else {
    for (const [x, y, dx, dy] of [[30, 30, 12, 8], [78, 24, -13, 6], [118, 44, 6, -13], [48, 68, 13, -7], [94, 84, 11, -11], [30, 102, 8, -12], [122, 104, -13, -6]] as const) body += arrow(x + dx * 0.8, y + dy * 0.8, x + dx * 1.9, y + dy * 1.9, 1.6) + ball(x, y);
    body += line(10, 12, 140, 12, 3);
  }
  return { w, h, body };
}

const MIXTURES = ['loesung', 'legierung', 'suspension', 'emulsion', 'rauch', 'nebel'];

function drawMixture(kind: number): Drawing {
  const [w, h] = [150, 130];
  const box = path('M10 12 V120 H140 V12', 'none', 1, 3);
  let body = '';
  if (kind === 2) {
    for (let row = 0; row < 5; row++) for (let c = 0; c < 7; c++) body += circle(27 + c * 16, 110 - row * 16, 7.6, (row * 3 + c * 2) % 7 === 3 ? BLUE : ACCENT, 0.75, 1.3);
    return { w, h, body: box + body };
  }
  const gas = kind >= 5;
  // Umgebung: Flüssigkeit dicht, Gas weit auseinander
  const spots: [number, number][] = [];
  if (gas) for (let i = 0; i < 16; i++) spots.push([24 + (i % 4) * 34 + 8 * wobble(i, 1), 24 + Math.floor(i / 4) * 26 + 7 * wobble(i, 2)]);
  else for (let row = 0; row < 8; row++) for (let c = 0; c < 11; c++) spots.push([19 + c * 11.2, 113 - row * 11.5]);
  const lumps: [number, number][] = kind === 1 ? [] : [[42, 48], [104, 40], [70, 82], [116, 92], [30, 98]];
  const inside = (x: number, y: number) => lumps.some(([lx, ly]) => Math.hypot(lx - x, ly - y) < 17);
  spots.forEach(([x, y], i) => {
    if (!inside(x, y)) body += kind === 1 && i % 8 === 3 ? circle(x, y, 5, ACCENT, 0.9, 1) : circle(x, y, 4.6, BLUE, 0.45, 0.8);
  });
  for (const [x, y] of lumps) {
    if (kind === 3 || kind === 5) for (const [dx, dy] of [[-7, -7], [0, -7], [7, -7], [-7, 0], [0, 0], [7, 0], [-7, 7], [0, 7], [7, 7]]) body += rect(x + dx! - 3.5, y + dy! - 3.5, 7, 7, ACCENT, 0.85, 0.8);
    else body += circle(x, y, 12, ACCENT, 0.7, 1.5);
  }
  return { w, h, body: box + (gas ? line(10, 12, 140, 12, 3) : '') + body };
}

function drawLattice(): Drawing {
  let body = '';
  const [s, d] = [34, 13];
  for (let z = 2; z >= 0; z--)
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) {
        const [px, py] = [28 + x * s + z * d * 1.2, 52 + y * s - z * d];
        if (x < 2) body += line(px, py, px + s, py, 1, INK, ' stroke-opacity="0.5"');
        if (y < 2) body += line(px, py, px, py + s, 1, INK, ' stroke-opacity="0.5"');
        if (z > 0) body += line(px, py, px - d * 1.2, py + d, 1, INK, ' stroke-opacity="0.5"');
      }
  for (let z = 2; z >= 0; z--)
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) {
        const [px, py] = [28 + x * s + z * d * 1.2, 52 + y * s - z * d];
        const plus = (x + y + z) % 2 === 0;
        body += circle(px, py, plus ? 6.5 : 10.5, plus ? '#f4a57c' : '#9dbdd4', 1, 1.2, '#1f2328') + text(px, py + 4, plus ? '+' : '−', 12, BOLD, 'middle', '#1f2328');
      }
  return { w: 150, h: 140, body };
}

function drawElectronGas(): Drawing {
  let body = rect(6, 6, 158, 108, INK, 0.05, 2);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) body += circle(28 + x * 38, 26 + y * 34, 12, ACCENT, 0.45, 1.5) + text(28 + x * 38, 31 + y * 34, '+', 15, BOLD);
  for (const [x, y] of [[47, 20], [84, 33], [123, 18], [47, 46], [66, 44], [103, 42], [142, 45], [14, 44], [47, 70], [84, 62], [123, 66], [28, 78], [104, 79], [66, 78], [142, 79], [47, 104], [85, 100], [123, 104], [154, 62], [14, 100]]) body += circle(x!, y!, 3.4, BLUE, 1, 0);
  return { w: 170, h: 120, body };
}

// ---------------------------------------------------------------- Diagramme

function drawEnergy(kind: number, activation: number, catalyst: number): Drawing {
  const [L, B] = [34, 150];
  const [start, end] = kind === 1 ? [88, 128] : [122, 78];
  const base = Math.min(start, end);
  const peak = base - 46;
  const low = base - 22;
  const curve = (top: number) => `M44 ${start} H84 C104 ${start} 108 ${top} 128 ${top} S152 ${end} 172 ${end} H218`;
  let body = arrow(L, B, L, 8) + arrow(L, B, 232, B) + text(L + 6, 16, 'Energie', 11, '', 'start') + text(232, B + 15, 'Reaktionsverlauf', 11, '', 'end');
  if (activation) body += path(curve(peak), 'none', 1, 3, ACCENT);
  else body += path(`M44 ${start} H100`, 'none', 1, 3, ACCENT) + path(`M156 ${end} H218`, 'none', 1, 3, ACCENT);
  if (catalyst) body += `<path d="${curve(low)}" fill="none" stroke="${BLUE}" stroke-width="2.6" stroke-dasharray="6 4"/>`;
  body += text(64, start + 15, 'Edukte', 11) + text(kind === 1 ? 196 : 186, end + (kind === 1 ? 15 : -7), 'Produkte', 11);
  const dash = ' stroke-dasharray="3 3"';
  body += line(84, start, 206, start, 1, INK, dash);
  body += arrow(200, start, 200, end + (kind === 1 ? -2 : 2), 1.8) + text(206, (start + end) / 2 + 4, 'ΔE', 11, BOLD, 'start');
  if (activation) body += line(84, peak, 128, peak, 1, INK, dash) + arrow(92, start, 92, peak, 1.8) + text(87, (start + peak) / 2 + 3, 'E<tspan dy="3" font-size="8">A</tspan>', 11, BOLD, 'end');
  return { w: 240, h: 172, body };
}

const PH_COLORS = ['#c9252b', '#dc4a2c', '#e8702e', '#ef9433', '#f3b63b', '#efd44a', '#c9d64f', '#7fbf5a', '#4fae7a', '#3b9d9a', '#3b86b5', '#3f6cb3', '#4a54a8', '#5a449c', '#65368c'];

function drawPh(value: number | undefined): Drawing {
  const [ox, s, y] = [12, 19, 40];
  let body = '';
  PH_COLORS.forEach((c, i) => (body += rect(ox + i * s, y, s, 24, c, 1, 0.6) + text(ox + (i + 0.5) * s, y + 39, String(i), 11)));
  body += text(ox, y + 58, 'sauer', 12, BOLD, 'start') + text(ox + 7.5 * s, y + 58, 'neutral', 12, BOLD) + text(ox + 15 * s, y + 58, 'alkalisch', 12, BOLD, 'end');
  if (value !== undefined) {
    const x = ox + (value + 0.5) * s;
    body += path(`M${fmt(x)} ${y - 2} l-8 -14 h16 Z`, INK, 1, 0) + line(x, y - 14, x, y - 28, 3);
  }
  return { w: ox * 2 + 15 * s, h: y + 66, body };
}

function drawFireTriangle(missing: number): Drawing {
  const side = (n: number, x: number, y: number, s: string) => text(x, y, missing === n ? '?' : s, missing === n ? 18 : 12, BOLD);
  return {
    w: 190,
    h: 160,
    body: path('M95 12 L178 140 H12 Z', ACCENT, 0.15, 5, ACCENT) + path('M95 116 C74 110 78 92 88 80 C89 90 95 90 95 84 C94 74 98 68 104 62 C102 76 116 84 114 98 C113 108 106 114 95 116 Z', ACCENT, 0.8, 1.5) + `<g transform="rotate(-57 45 70)">${side(1, 45, 70, 'Brennstoff')}</g><g transform="rotate(57 145 70)">${side(2, 145, 70, 'Sauerstoff')}</g>` + side(3, 95, 156, 'Zündtemperatur'),
  };
}

// ---------------------------------------------------------------- Katalog

const checkElements = (zs: number[]): void => zs.forEach((z) => void needElement(z));
const optionalFlag = (x: number | undefined, hi: number, what: string): void => {
  if (x !== undefined) intIn(x, 0, hi, what);
};

export const CHEM_FIGURES: Record<string, ChemFigureDef> = {
  pse: {
    label: 'Periodensystem',
    usage: 'pse(Z; …) – ganzes Periodensystem mit allen Symbolen; angegebene Elemente (Ordnungszahl oder Symbol, bis zu 32) sind hervorgehoben, z. B. pse(Na; Cl); pse() ohne Markierung',
    min: 0,
    max: 32,
    word: elementWord,
    check: checkElements,
    draw: (a) => drawPeriodicTable(a, false),
    alt: (a) => `Periodensystem der Elemente${a.length ? `, hervorgehoben: ${elementListText(a)}` : ''}`,
  },
  pseluecke: {
    label: 'Periodensystem mit Lücken',
    usage: 'pseluecke(Z; …) – ganzes Periodensystem, die angegebenen Elemente (1 bis 32) zeigen nur „?“, z. B. pseluecke(Mg)',
    min: 1,
    max: 32,
    word: elementWord,
    check: checkElements,
    draw: (a) => drawPeriodicTable(a, true),
    alt: (a) => `Periodensystem der Elemente mit ${a.length === 1 ? 'einem Fragezeichen' : `${a.length} Fragezeichen`}: ${a.map((z) => { const e = needElement(z); return e.group ? `Periode ${e.period}, Gruppe ${e.group}` : `Periode ${e.period}, unter der Tafel`; }).join('; ')}`,
  },
  hauptgruppen: {
    label: 'Periodensystem der Hauptgruppen',
    usage: 'hauptgruppen(Z; …) – Kurzform: Hauptgruppen I bis VIII, Perioden 1 bis 6, mit Ordnungszahl, Symbol und Atommasse; angegebene Elemente sind hervorgehoben, z. B. hauptgruppen(F; Cl; Br; I)',
    min: 0,
    max: 32,
    word: elementWord,
    check: (a) => {
      checkElements(a);
      for (const z of a) need(needElement(z).mainGroup !== null && needElement(z).period <= 6, `${needElement(z).name} steht nicht in den Hauptgruppen der Perioden 1 bis 6; nimm pse(…)`);
    },
    draw: (a) => drawMainGroups(a),
    alt: (a) => `Hauptgruppen des Periodensystems mit Atommassen${a.length ? `, hervorgehoben: ${elementListText(a)}` : ''}`,
  },
  elementkachel: {
    label: 'Feld aus dem Periodensystem',
    usage: 'elementkachel(Z; verdeckt) – ein Feld groß mit Ordnungszahl, Atommasse, Symbol und Name; verdeckt (Vorgabe 0): 1 Name, 2 Symbol und Name, 3 Ordnungszahl, 4 Atommasse als „?“',
    min: 1,
    max: 2,
    word: (w, i) => (i === 0 ? elementWord(w) : undefined),
    check: ([z, h]) => {
      needElement(z!);
      optionalFlag(h, 4, 'Verdeckt');
    },
    draw: ([z, h = 0]) => drawElementTile(z!, h),
    alt: ([z, h = 0]) => {
      const e = needElement(z!);
      return `Feld aus dem Periodensystem: ${[h === 3 ? 'Ordnungszahl gesucht' : `Ordnungszahl ${e.z}`, h === 4 ? 'Atommasse gesucht' : `Atommasse ${de(e.mass)}`, h === 2 ? 'Symbol gesucht' : `Symbol ${e.symbol}`, h === 1 || h === 2 ? 'Name gesucht' : e.name].join(', ')}`;
    },
  },
  schalenmodell: {
    label: 'Schalenmodell',
    usage: 'schalenmodell(Z; ladung; kern) – Atom bis Z = 20 mit Elektronen auf Schalen; ladung (Vorgabe 0) für Ionen von −3 bis 3, z. B. schalenmodell(Na; 1); kern (Vorgabe 1): 0 „?“, 1 Kernladung „11+“, 2 Symbol',
    min: 1,
    max: 3,
    word: (w, i) => (i === 0 ? elementWord(w) : undefined),
    check: ([z, q = 0, k]) => {
      intIn(z!, 1, 20, 'Ordnungszahl');
      intIn(q, -3, 3, 'Ladung');
      need(z! - q >= 0 && z! - q <= 20, 'Zahl der Elektronen muss zwischen 0 und 20 liegen');
      optionalFlag(k, 2, 'Kern');
    },
    draw: ([z, q = 0, k = 1]) => drawShells(z!, q, k),
    alt: ([z, q = 0, k = 1]) => {
      const counts = shellCounts(z! - q);
      return `Schalenmodell: ${k === 0 ? 'Atomkern' : k === 2 ? `Atomkern ${needElement(z!).symbol}` : `Atomkern mit ${z} positiven Ladungen`}, ${counts.length ? counts.map((n, i) => `${n} ${n === 1 ? 'Elektron' : 'Elektronen'} auf der ${SHELL_NAMES[i]}-Schale`).join(', ') : 'keine Elektronen'}`;
    },
  },
  lewisatom: {
    label: 'Lewis-Schreibweise eines Atoms',
    usage: 'lewisatom(Z; ladung) – Symbol eines Hauptgruppenelements mit Außenelektronen (Punkt = ein Elektron, Strich = Paar); ladung für Ionen, z. B. lewisatom(Cl; -1)',
    min: 1,
    max: 2,
    word: (w, i) => (i === 0 ? elementWord(w) : undefined),
    check: ([z, q = 0]) => {
      const e = needElement(z!);
      need(e.valence !== null, `${e.name} ist kein Hauptgruppenelement`);
      intIn(q, -3, 3, 'Ladung');
      need(e.valence! - q >= 0 && e.valence! - q <= (z! <= 2 ? 2 : 8), 'Diese Ladung passt nicht zu den Außenelektronen');
    },
    draw: ([z, q = 0]) => drawLewisAtom(z!, q),
    alt: ([z, q = 0]) => `Symbol ${needElement(z!).symbol} mit ${needElement(z!).valence! - q} Außenelektronen${q ? `, Ladung ${de(q)}` : ''}`,
  },
  lewis: {
    label: 'Lewis-Formel',
    usage: `lewis(stoff) – Strukturformel mit allen freien Elektronenpaaren (blaue Striche), z. B. lewis(H2O); Stoffe: ${MOLECULE_KEYS}`,
    min: 1,
    max: 1,
    word: substanceWord,
    check: ([nr]) => checkMolecule(nr!),
    draw: ([nr]) => drawMolecule(moleculeOf(nr!)!, 1),
    alt: ([nr]) => {
      const m = moleculeOf(nr!)!;
      const pairs = m.atoms.reduce((s, _, i) => s + lonePairs(m, i), 0);
      return `Lewis-Formel: ${moleculeAlt(m)}; ${pairs === 0 ? 'keine freien Elektronenpaare' : `${pairs} ${pairs === 1 ? 'freies Elektronenpaar' : 'freie Elektronenpaare'}`}`;
    },
  },
  strukturformel: {
    label: 'Strukturformel',
    usage: `strukturformel(stoff; ansicht) – Atome und Bindungen ohne freie Elektronenpaare, z. B. strukturformel(Ethanol); ansicht (Vorgabe 0): 1 mit freien Elektronenpaaren, 2 mit Partialladungen δ+ und δ−; Stoffe wie bei lewis`,
    min: 1,
    max: 2,
    word: (w, i) => (i === 0 ? substanceWord(w) : undefined),
    check: ([nr, v]) => {
      checkMolecule(nr!);
      optionalFlag(v, 2, 'Ansicht');
    },
    draw: ([nr, v = 0]) => drawMolecule(moleculeOf(nr!)!, v),
    alt: ([nr, v = 0]) => {
      const m = moleculeOf(nr!)!;
      const polar = partialCharges(m);
      const list = m.atoms.flatMap(([s], i) => (polar[i] ? [`${s} δ${polar[i]! > 0 ? '+' : '−'}`] : []));
      return `Strukturformel: ${moleculeAlt(m)}${v === 2 ? `; Partialladungen: ${list.length ? list.join(', ') : 'keine'}` : ''}`;
    },
  },
  teilchenmodell: {
    label: 'Teilchenmodell',
    usage: 'teilchenmodell(zustand) – 1 oder fest, 2 oder fluessig, 3 oder gasfoermig',
    min: 1,
    max: 1,
    word: wordList(['fest', 'fluessig', 'gasfoermig']),
    check: ([s]) => intIn(s!, 1, 3, 'Zustand'),
    draw: ([s]) => drawParticles(s!),
    alt: ([s]) => `Gefäß mit Teilchen als Kugeln: ${['dicht und regelmäßig angeordnet', 'dicht, aber ungeordnet', 'weit voneinander entfernt und in Bewegung'][s! - 1]}`,
  },
  gemisch: {
    label: 'Gemisch im Teilchenbild',
    usage: 'gemisch(art) – 1 loesung, 2 legierung, 3 suspension, 4 emulsion, 5 rauch, 6 nebel (Wort oder Nummer)',
    min: 1,
    max: 1,
    word: wordList(MIXTURES),
    check: ([k]) => intIn(k!, 1, 6, 'Art'),
    draw: ([k]) => drawMixture(k!),
    alt: ([k]) =>
      ['Einzelne Teilchen gleichmäßig zwischen den Teilchen einer Flüssigkeit', 'Zwei Teilchensorten gemeinsam in einem festen Gitter', 'Eckige feste Körnchen in einer Flüssigkeit', 'Runde Tröpfchen in einer Flüssigkeit', 'Eckige feste Körnchen in einem Gas', 'Runde Tröpfchen in einem Gas'][k! - 1]!,
  },
  ionengitter: { label: 'Ionengitter', usage: 'ionengitter() – Ausschnitt aus einem Gitter aus kleinen positiven und großen negativen Ionen', min: 0, max: 0, check: () => {}, draw: drawLattice, alt: () => 'Räumliches Gitter, in dem sich kleine positive und große negative Kugeln abwechseln' },
  elektronengas: { label: 'Elektronengas', usage: 'elektronengas() – Metallgitter aus positiven Atomrümpfen mit frei beweglichen Elektronen', min: 0, max: 0, check: () => {}, draw: drawElectronGas, alt: () => 'Regelmäßig angeordnete positive Kugeln, dazwischen verteilt viele kleine Teilchen' },
  ghs: {
    label: 'Gefahrenpiktogramm',
    usage: `ghs(nr) – GHS-Piktogramm 1 bis 9: ${GHS.map((g, i) => `${i + 1} ${g.name}`).join(', ')}`,
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 1, 9, 'Nummer'),
    draw: ([n]) => ({ w: 140, h: 140, body: ghsBody(n!) }),
    alt: ([n]) => `Rot umrandete Raute, darin ${GHS[n! - 1]!.shape}`,
  },
  laborgeraet: {
    label: 'Laborgerät',
    usage: `laborgeraet(name) – ${LAB_DEVICES.map((d, i) => `${i + 1} ${d.key}`).join(', ')} (Wort oder Nummer)`,
    min: 1,
    max: 1,
    word: (w) => (umlauts(w) === 'bunsenbrenner' ? 5 : umlauts(w) === 'porzellanschale' ? 14 : wordList(LAB_DEVICES.map((d) => d.key))(w, 0)),
    check: ([n]) => intIn(n!, 1, LAB_DEVICES.length, 'Gerät'),
    draw: ([n]) => ({ w: 140, h: 146, body: LAB_DEVICES[n! - 1]!.body }),
    alt: ([n]) => `Laborgerät: ${LAB_DEVICES[n! - 1]!.shape}`,
  },
  energiediagramm: {
    label: 'Energiediagramm',
    usage: 'energiediagramm(art; aktivierung; katalysator) – art exo (1) oder endo (2); aktivierung (Vorgabe 1): 0 nur die Energiestufen; katalysator (Vorgabe 0): 1 zweite, gestrichelte Kurve mit niedrigerer Aktivierungsenergie',
    min: 1,
    max: 3,
    word: (w, i) => (i > 0 ? undefined : wordList(['exo', 'endo'])(w, 0) ?? wordList(['exotherm', 'endotherm'])(w, 0)),
    check: ([k, a = 1, c = 0]) => {
      intIn(k!, 1, 2, 'Art');
      intIn(a, 0, 1, 'Aktivierung');
      intIn(c, 0, 1, 'Katalysator');
      need(!c || a === 1, 'Mit Katalysator muss die Aktivierung 1 sein');
    },
    draw: ([k, a = 1, c = 0]) => drawEnergy(k!, a, c),
    alt: ([k, a = 1, c = 0]) => `Energiediagramm: Die Produkte liegen ${k === 1 ? 'tiefer' : 'höher'} als die Edukte${a ? ', dazwischen ein Energieberg' : ''}${c ? '; eine gestrichelte Kurve hat einen niedrigeren Berg' : ''}`,
  },
  phskala: {
    label: 'pH-Skala',
    usage: 'phskala(wert) – farbige Skala von 0 bis 14 mit Pfeil beim Wert (auch Dezimalzahl, z. B. phskala(5.5)); phskala() ohne Pfeil',
    min: 0,
    max: 1,
    check: ([v]) => need(v === undefined || (v >= 0 && v <= 14), `Der pH-Wert muss zwischen 0 und 14 liegen${v === undefined ? '' : `, nicht ${de(v)}`}`),
    draw: ([v]) => drawPh(v),
    alt: ([v]) => `pH-Skala von 0 (sauer) über 7 (neutral) bis 14 (alkalisch)${v === undefined ? '' : `, der Pfeil steht bei ${de(v)}`}`,
  },
  branddreieck: {
    label: 'Verbrennungsdreieck',
    usage: 'branddreieck(luecke) – Brennstoff, Sauerstoff, Zündtemperatur; luecke (Vorgabe 0): 1, 2 oder 3 ersetzt diese Seite durch „?“',
    min: 0,
    max: 1,
    check: ([n]) => optionalFlag(n, 3, 'Lücke'),
    draw: ([n = 0]) => drawFireTriangle(n),
    alt: ([n = 0]) => `Verbrennungsdreieck mit den Seiten ${['Brennstoff', 'Sauerstoff', 'Zündtemperatur'].map((s, i) => (n === i + 1 ? 'Fragezeichen' : s)).join(', ')}`,
  },
};

const WORD = /^[A-Za-zÄÖÜäöüß][A-Za-z0-9ÄÖÜäöüß]*$/;

/** Wort eines Bildwerts als Zahl (für `figures.ts` und Vorlagen); undefined, wenn die Figur es nicht kennt. */
export const chemFigureWord = (figure: string, word: string, index: number): number | undefined =>
  Object.prototype.hasOwnProperty.call(CHEM_FIGURES, figure) && WORD.test(word) ? CHEM_FIGURES[figure]!.word?.(word, index) : undefined;

// Im Aufruf und im Dateinamen gehen Zahl und Wort (`figur-lewis-H2O.svg`, `figur-schalenmodell-Na-m1.svg`); geschrieben wird immer die Zahl.
for (const [name, def] of Object.entries(CHEM_FIGURES))
  if (def.word)
    def.words = {
      read: (parts) =>
        parts.map((part, i) => {
          if (/^(?:-|m)?\d+$/.test(part)) return Number(part.replace('m', '-'));
          const n = chemFigureWord(name, part, i);
          if (n === undefined) throw new MathError(`Bild ${name}: „${part}“ ist nicht bekannt`);
          return n;
        }),
      write: (a) => a.map((x) => String(x).replace('-', 'm')),
    };

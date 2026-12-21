/*
 * Chemische Formeln (#2006): lesen, zählen, wiegen, schreiben und vergleichen.
 *
 * Gelesen werden alle üblichen Schreibweisen: `H2O`, `H₂O`, `H_2O`, `Ca(OH)2`, `CuSO4·5H2O`, Ionen als `Ca²⁺`, `Ca^2+`, `Ca2+`, `SO₄²⁻`,
 * `SO4^2-`, `SO42-`, dazu HTML (`H<sub>2</sub>O`) und LaTeX (`\(\mathrm{H_2O}\)`). Groß- und Kleinschreibung zählt (Co ist Cobalt, CO ist
 * Kohlenstoffmonooxid). Unlesbares wirft `MathError` mit deutscher Meldung.
 */
import { add, MathError, mul, rat, type Rational } from '../math/rational';
import { atomicMass, elementOf } from './elements';

/** Ein Baustein: Element oder Klammer mit Index. */
type Part = { symbol: string; n: number } | { group: Part[]; n: number };

export interface ChemFormula {
  /** Bausteine in der Reihenfolge der Formel; mehrere Blöcke nur bei Hydraten (`CuSO₄ · 5 H₂O`). */
  blocks: { times: number; parts: Part[] }[];
  /** Zahl der Atome je Element. */
  atoms: Readonly<Record<string, number>>;
  /** Ladung, z. B. +2 oder −1; 0 ohne Ladung. */
  charge: number;
  /** Einheitliche Schreibweise zum Vergleichen, z. B. `SO4^2-`. */
  key: string;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const MAX_LENGTH = 80;
const MAX_INDEX = 999;

/** Alle Schreibweisen auf eine: Indizes als Ziffern, Hochgestelltes hinter `^`, ohne Leerzeichen. */
function plainText(text: string): string {
  return text
    .replace(/<sub>\s*([^<]*?)\s*<\/sub>/gi, '$1')
    .replace(/<sup>\s*([^<]*?)\s*<\/sup>/gi, '^$1')
    .replace(/\\[()[\]]/g, '')
    .replace(/\\(?:mathrm|text|ce|rm)\b/g, '')
    .replace(/\\cdot/g, '·')
    .replace(/\\[,;! ]/g, '')
    .replace(/[₀-₉]/g, (c) => String(SUB.indexOf(c)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (s) => `^${[...s].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : String(SUP.indexOf(c)))).join('')}`)
    .replace(/[−–‑]/g, '-')
    .replace(/[{}_\s\u00a0\u202f]/g, '')
    .replace(/[*•∙⋅.]/g, '·');
}

/** Trennt die Ladung ab. Ohne `^` gilt die übliche Lesart: `Ca2+` ist Ca²⁺, `NH4+` ist NH₄⁺, `SO42-` ist SO₄²⁻. */
function splitCharge(text: string): { body: string; charge: number } {
  const sign = (s: string) => (s[0] === '+' ? 1 : -1);
  let m = /^([^^]*)\^(\d*)(\++|-+)$/.exec(text) ?? null;
  if (m) return { body: m[1]!, charge: sign(m[3]!) * (m[2] ? Number(m[2]) : m[3]!.length) };
  m = /^([^^]*)\^([+-])(\d+)$/.exec(text);
  if (m) return { body: m[1]!, charge: sign(m[2]!) * Number(m[3]) };
  m = /^(.*?)(\d*)([+-])$/.exec(text);
  if (!m) return { body: text, charge: 0 };
  const [, body, digits, s] = m as unknown as [string, string, string, string];
  if (!digits) return { body, charge: sign(s) };
  if (digits.length > 1) return { body: body + digits.slice(0, -1), charge: sign(s) * Number(digits.slice(-1)) };
  return /^[A-Z][a-z]?$/.test(body) ? { body, charge: sign(s) * Number(digits) } : { body: body + digits, charge: sign(s) };
}

function parseParts(text: string, whole: string): Part[] {
  let i = 0;
  const index = (): number => {
    const m = /^\d+/.exec(text.slice(i));
    if (!m) return 1;
    i += m[0].length;
    const n = Number(m[0]);
    if (m[0].startsWith('0') || n < 2 || n > MAX_INDEX) throw new MathError(`Formel „${whole}“: Der Index ${m[0]} steht nicht in Formeln`);
    return n;
  };
  const list = (close: string | null): Part[] => {
    const parts: Part[] = [];
    while (i < text.length) {
      const c = text[i]!;
      if (close && c === close) {
        i++;
        if (!parts.length) throw new MathError(`Formel „${whole}“: leere Klammer`);
        return parts;
      }
      if (c === '(' || c === '[') {
        i++;
        const group = list(c === '(' ? ')' : ']');
        parts.push({ group, n: index() });
        continue;
      }
      const m = /^[A-Z][a-z]?/.exec(text.slice(i));
      if (!m) throw new MathError(`Formel „${whole}“: „${c}“ steht an falscher Stelle`);
      if (!elementOf(m[0])) throw new MathError(`Formel „${whole}“: Das Element „${m[0]}“ gibt es nicht (Groß- und Kleinschreibung zählt)`);
      i += m[0].length;
      parts.push({ symbol: m[0], n: index() });
    }
    if (close) throw new MathError(`Formel „${whole}“: Klammer nicht geschlossen`);
    return parts;
  };
  const parts = list(null);
  if (!parts.length) throw new MathError('Formel fehlt');
  return parts;
}

function countAtoms(parts: readonly Part[], times: number, out: Record<string, number>): void {
  for (const p of parts) {
    if ('symbol' in p) out[p.symbol] = (out[p.symbol] ?? 0) + p.n * times;
    else countAtoms(p.group, p.n * times, out);
  }
}

const partsKey = (parts: readonly Part[]): string => parts.map((p) => ('symbol' in p ? p.symbol : `(${partsKey(p.group)})`) + (p.n > 1 ? p.n : '')).join('');
const chargeKey = (charge: number): string => (charge === 0 ? '' : `^${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '-'}`);

/** Liest eine Formel; `e⁻` ist das Elektron (keine Atome, Ladung −1). Wirft `MathError`, wenn sie nicht lesbar ist. */
export function parseChemFormula(source: string): ChemFormula {
  if (source.length > MAX_LENGTH * 4) throw new MathError('Formel zu lang');
  const text = plainText(source);
  if (!text) throw new MathError('Formel fehlt');
  if (text.length > MAX_LENGTH) throw new MathError('Formel zu lang');
  if (/^e\^?-$/.test(text)) return { blocks: [], atoms: {}, charge: -1, key: 'e^-' };
  const { body, charge } = splitCharge(text);
  const blocks = body.split('·').map((block, i) => {
    const m = i > 0 ? /^(\d*)(.*)$/.exec(block)! : (['', '', block] as const);
    const times = m[1] ? Number(m[1]) : 1;
    if (times < 1 || times > MAX_INDEX) throw new MathError(`Formel „${source.trim()}“: Zahl vor „${m[2]}“ passt nicht`);
    return { times, parts: parseParts(m[2]!, source.trim()) };
  });
  const atoms: Record<string, number> = {};
  for (const b of blocks) countAtoms(b.parts, b.times, atoms);
  const key = blocks.map((b, i) => (i > 0 ? `·${b.times > 1 ? b.times : ''}` : '') + partsKey(b.parts)).join('') + chargeKey(charge);
  return { blocks, atoms, charge, key };
}

/** Wie `parseChemFormula`, aber null statt eines Fehlers. */
export function tryChemFormula(source: string): ChemFormula | null {
  try {
    return parseChemFormula(source);
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

const formulaOf = (f: ChemFormula | string): ChemFormula => (typeof f === 'string' ? parseChemFormula(f) : f);

/** Molare Masse in g/mol, exakt aus den gerundeten Atommassen des Schul-Periodensystems (H₂O: 18). */
export function molarMass(formula: ChemFormula | string): Rational {
  return Object.entries(formulaOf(formula).atoms).reduce((sum, [symbol, n]) => add(sum, mul(atomicMass(elementOf(symbol)!), rat(n))), rat(0));
}

/** Zahl aller Atome einer Formeleinheit (H₂SO₄: 7). */
export const atomCount = (formula: ChemFormula | string): number => Object.values(formulaOf(formula).atoms).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- Schreiben

const digitsTo = (table: string, n: number | string): string => String(n).replace(/\d/g, (d) => table[Number(d)]!);

function write(f: ChemFormula, style: { index: (n: number) => string; charge: (abs: number, sign: 1 | -1) => string; dot: string; electron: string }): string {
  const parts = (list: readonly Part[]): string => list.map((p) => ('symbol' in p ? p.symbol : `(${parts(p.group)})`) + (p.n > 1 ? style.index(p.n) : '')).join('');
  const body = f.blocks.length ? f.blocks.map((b, i) => (i > 0 ? style.dot + (b.times > 1 ? b.times : '') : '') + parts(b.parts)).join('') : style.electron;
  return body + (f.charge ? style.charge(Math.abs(f.charge), f.charge > 0 ? 1 : -1) : '');
}

/** Mit Unicode-Indizes: `H₂O`, `SO₄²⁻`, `CuSO₄·5H₂O`. */
export const formulaText = (formula: ChemFormula | string): string =>
  write(formulaOf(formula), { index: (n) => digitsTo(SUB, n), charge: (n, s) => (n > 1 ? digitsTo(SUP, n) : '') + (s > 0 ? '⁺' : '⁻'), dot: '·', electron: 'e' });

/** Mit HTML: `H<sub>2</sub>O`, `SO<sub>4</sub><sup>2−</sup>`. */
export const formulaHtml = (formula: ChemFormula | string): string =>
  write(formulaOf(formula), { index: (n) => `<sub>${n}</sub>`, charge: (n, s) => `<sup>${n > 1 ? n : ''}${s > 0 ? '+' : '−'}</sup>`, dot: '·', electron: 'e' });

/** Als LaTeX ohne Begrenzer: `\mathrm{H_{2}O}`. */
export const formulaTex = (formula: ChemFormula | string): string =>
  `\\mathrm{${write(formulaOf(formula), { index: (n) => `_{${n}}`, charge: (n, s) => `^{${n > 1 ? n : ''}${s > 0 ? '+' : '-'}}`, dot: ' \\cdot ', electron: 'e' })}}`;

const CHARGE_WORDS = ['', 'einfach', 'zweifach', 'dreifach', 'vierfach'];
/** Zum Vorlesen: „H 2 O“, „S O 4, zweifach negativ geladen“. */
export function formulaSpeech(formula: ChemFormula | string): string {
  const f = formulaOf(formula);
  if (!f.blocks.length) return 'Elektron';
  const parts = (list: readonly Part[]): string => list.map((p) => ('symbol' in p ? [...p.symbol].join(' ').toUpperCase() : `Klammer auf ${parts(p.group)} Klammer zu`) + (p.n > 1 ? ` ${p.n}` : '')).join(' ');
  const body = f.blocks.map((b, i) => (i > 0 ? ` mal ${b.times > 1 ? `${b.times} ` : ''}` : '') + parts(b.parts)).join('');
  return f.charge ? `${body}, ${CHARGE_WORDS[Math.abs(f.charge)] ?? `${Math.abs(f.charge)}-fach`} ${f.charge > 0 ? 'positiv' : 'negativ'} geladen` : body;
}

// ---------------------------------------------------------------- Vergleichen

/**
 * Ist die getippte Formel die gesuchte? Gleich gelten `H2O`, `H₂O`, `H_2O` und Leerzeichen; Groß- und Kleinschreibung, Reihenfolge und Zahlen
 * müssen stimmen (Co ≠ CO, C2H5OH ≠ C2H6O). null, wenn die Lösung selbst keine Formel ist.
 */
export function checkFormulaAnswer(input: string, correct: string): boolean | null {
  const want = tryChemFormula(correct);
  if (!want) return null;
  return tryChemFormula(input)?.key === want.key;
}

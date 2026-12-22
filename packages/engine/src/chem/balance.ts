/*
 * Reaktionsgleichungen (#2006): lesen, Atombilanz, ausgleichen (kleinste ganze Koeffizienten über exakte Brüche), schreiben und getippte
 * Gleichungen prüfen. Bilanziert werden alle Elemente und die Ladung, deshalb gehen auch Ionen- und Elektronengleichungen auf.
 */
import { div, gcd, lcm, MathError, mul, rat, sub, ZERO, type Rational } from '../math/rational';
import { formulaSpeech, formulaText, parseChemFormula, type ChemFormula } from './formula';

export interface ReactionSpecies {
  /** Einheitliche Schreibweise der Formel (`ChemFormula.key`). */
  key: string;
  formula: ChemFormula;
}

export interface Reaction {
  left: ReactionSpecies[];
  right: ReactionSpecies[];
}

export interface WrittenReaction extends Reaction {
  /** Koeffizienten in der Reihenfolge links, rechts (ohne Zahl davor: 1). */
  coefficients: number[];
}

const ARROW = /\s*(?:→|⟶|⇌|⇄|<=>|<->|--?>|=>|=)\s*/;
const MAX_SPECIES = 8;

/** Teilt an „+“ zwischen zwei Stoffen; das „+“ einer Ladung (`Na+ + Cl-`) bleibt beim Stoff. */
function splitSide(side: string): string[] {
  return side
    .replace(/<sup>\s*(.*?)\s*<\/sup>/gi, '^$1')
    .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])/g, (_, d: string, sign: string) => `^${[...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}${sign === '⁺' ? '+' : '-'}`)
    .replace(/\s+/g, '')
    .split(/\+(?=[\dA-Z([e])/);
}

function readSide(side: string): { species: ReactionSpecies; n: number }[] {
  return splitSide(side).map((part) => {
    const m = /^(\d{0,3})[·*]?(.+)$/.exec(part);
    if (!m) throw new MathError('Reaktionsgleichung: Es fehlt ein Stoff neben dem Plus');
    // Zustandsangaben am Ende zählen nicht: (s), (l), (g), (aq)
    const formula = parseChemFormula(m[2]!.replace(/\((?:s|l|g|aq)\)$/, ''));
    const n = m[1] ? Number(m[1]) : 1;
    if (n < 1) throw new MathError('Reaktionsgleichung: Koeffizienten sind ganze Zahlen ab 1');
    return { species: { key: formula.key, formula }, n };
  });
}

/** Liest „2 H₂ + O₂ → 2 H₂O“ (auch `->`, `=>`, `=`, ohne Leerzeichen); wirft `MathError` bei Fehlern. */
export function parseReaction(source: string): WrittenReaction {
  if (source.length > 300) throw new MathError('Reaktionsgleichung zu lang');
  const sides = source.replace(/\\\(|\\\)/g, '').split(ARROW);
  if (sides.length !== 2 || !sides[0]!.trim() || !sides[1]!.trim()) throw new MathError('Reaktionsgleichung: erwartet Ausgangsstoffe → Produkte, z. B. H2 + O2 → H2O');
  const [l, r] = [readSide(sides[0]!), readSide(sides[1]!)];
  if (l.length + r.length > MAX_SPECIES) throw new MathError(`Reaktionsgleichung: höchstens ${MAX_SPECIES} Stoffe`);
  return { left: l.map((x) => x.species), right: r.map((x) => x.species), coefficients: [...l, ...r].map((x) => x.n) };
}

/** Atome (und Ladung) je Seite: `[Name, links, rechts]`; die Ladung heißt „Ladung“ und steht nur da, wenn Ionen vorkommen. */
export function atomBalance(reaction: Reaction, coefficients: readonly number[]): { name: string; left: number; right: number }[] {
  const all = [...reaction.left, ...reaction.right];
  const symbols = [...new Set(all.flatMap((s) => Object.keys(s.formula.atoms)))];
  const sum = (value: (f: ChemFormula) => number): { left: number; right: number } => {
    const out = { left: 0, right: 0 };
    all.forEach((s, i) => (out[i < reaction.left.length ? 'left' : 'right'] += value(s.formula) * (coefficients[i] ?? 0)));
    return out;
  };
  const rows = symbols.map((symbol) => ({ name: symbol, ...sum((f) => f.atoms[symbol] ?? 0) }));
  if (all.some((s) => s.formula.charge !== 0)) rows.push({ name: 'Ladung', ...sum((f) => f.charge) });
  return rows;
}

export const isBalanced = (reaction: Reaction, coefficients: readonly number[]): boolean => atomBalance(reaction, coefficients).every((r) => r.left === r.right);

/** Kleinste ganze Koeffizienten (links, dann rechts); wirft `MathError`, wenn die Gleichung nicht oder nicht eindeutig aufgeht. */
export function balance(reaction: Reaction): number[] {
  const all = [...reaction.left, ...reaction.right];
  const k = all.length;
  const symbols = [...new Set(all.flatMap((s) => Object.keys(s.formula.atoms)))];
  const side = (i: number) => (i < reaction.left.length ? 1 : -1);
  const rows: Rational[][] = [...symbols.map((symbol) => all.map((s, i) => rat(side(i) * (s.formula.atoms[symbol] ?? 0)))), all.map((s, i) => rat(side(i) * s.formula.charge))];
  // Gauß-Jordan: reduzierte Zeilenstufenform
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < k && row < rows.length; col++) {
    const at = rows.findIndex((r, i) => i >= row && r[col]!.n !== 0);
    if (at < 0) continue;
    [rows[row], rows[at]] = [rows[at]!, rows[row]!];
    const head = rows[row]![col]!;
    rows[row] = rows[row]!.map((x) => div(x, head));
    rows.forEach((r, i) => {
      if (i === row || r[col]!.n === 0) return;
      const factor = r[col]!;
      rows[i] = r.map((x, j) => sub(x, mul(factor, rows[row]![j]!)));
    });
    pivots.push(col);
    row++;
  }
  const free = Array.from({ length: k }, (_, i) => i).filter((i) => !pivots.includes(i));
  if (free.length === 0) throw new MathError('Die Gleichung lässt sich nicht ausgleichen');
  if (free.length > 1) throw new MathError('Die Gleichung ist nicht eindeutig (mehrere Reaktionen auf einmal)');
  const solution: Rational[] = Array.from({ length: k }, () => ZERO);
  solution[free[0]!] = rat(1);
  pivots.forEach((col, i) => (solution[col] = sub(ZERO, rows[i]![free[0]!]!)));
  if (solution.some((x) => x.n <= 0)) throw new MathError('Die Gleichung lässt sich nicht ausgleichen');
  const common = solution.reduce((d, x) => lcm(d, x.d), 1);
  const whole = solution.map((x) => (x.n * common) / x.d);
  const divisor = whole.reduce((a, b) => gcd(a, b));
  return whole.map((x) => x / divisor);
}

// ---------------------------------------------------------------- Schreiben

/** „2 H₂ + O₂ → 2 H₂O“; eine 1 steht nicht da. */
export function reactionText(reaction: Reaction, coefficients: readonly number[]): string {
  const term = (s: ReactionSpecies, i: number) => `${coefficients[i] === 1 ? '' : `${coefficients[i]} `}${formulaText(s.formula)}`;
  return `${reaction.left.map((s, i) => term(s, i)).join(' + ')} → ${reaction.right.map((s, i) => term(s, i + reaction.left.length)).join(' + ')}`;
}

/** Zum Ausgleichen: „□ H₂ + □ O₂ → □ H₂O“. */
export const reactionGapText = (reaction: Reaction): string => [reaction.left, reaction.right].map((side) => side.map((s) => `□ ${formulaText(s.formula)}`).join(' + ')).join(' → ');

/** Zum Vorlesen: „2 H 2 plus O 2 reagiert zu 2 H 2 O“; ohne Koeffizienten nur die Stoffe. */
export function reactionSpeech(reaction: Reaction, coefficients?: readonly number[]): string {
  const term = (s: ReactionSpecies, i: number) => `${!coefficients || coefficients[i] === 1 ? '' : `${coefficients[i]} `}${formulaSpeech(s.formula)}`;
  return `${reaction.left.map((s, i) => term(s, i)).join(' plus ')} reagiert zu ${reaction.right.map((s, i) => term(s, i + reaction.left.length)).join(' plus ')}`;
}

// ---------------------------------------------------------------- Prüfen

/**
 * Stimmt die getippte Gleichung? Verlangt dieselben Stoffe je Seite (Reihenfolge egal) und genau die Koeffizienten der Lösung; statt der ganzen
 * Gleichung zählen auch nur die Koeffizienten der Reihe nach („2; 1; 2“, „2 1 2“). null, wenn die Lösung keine Reaktionsgleichung ist.
 */
export function checkReactionAnswer(input: string, correct: string): boolean | null {
  if (!/→|⟶|⇌|->|=>/.test(correct)) return null;
  let want: WrittenReaction;
  try {
    want = parseReaction(correct);
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
  const numbers = input.trim();
  if (/^\d+(?:\s*[;,:|]\s*\d+|\s+\d+)*$/.test(numbers)) {
    const given = numbers.split(/[\s;,:|]+/).map(Number);
    return given.length === want.coefficients.length && given.every((n, i) => n === want.coefficients[i]);
  }
  let got: WrittenReaction;
  try {
    got = parseReaction(input);
  } catch (e) {
    if (e instanceof MathError) return false;
    throw e;
  }
  const sideKey = (r: WrittenReaction, right: boolean) =>
    (right ? r.right : r.left)
      .map((s, i) => `${r.coefficients[right ? i + r.left.length : i]} ${s.key}`)
      .sort()
      .join(' + ');
  return sideKey(got, false) === sideKey(want, false) && sideKey(got, true) === sideKey(want, true);
}

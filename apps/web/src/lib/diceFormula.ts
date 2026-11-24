/**
 * Würfelformeln für den Würfel-Helfer (#810), wie sie im Rollenspiel angesagt werden:
 * `2W6+3`, `1W20+5`, `d8-1`, `2W20h1` (Vorteil), `2W20n1` (Nachteil), `4W6h3` (niedrigster fällt weg),
 * `W100` bzw. `W%`, gemischte Würfel `1W20+1W8+2W6`, explodierende Würfel `3W6!` und Erfolge zählen `6W10>=7`.
 *
 * `W` und `d` sind gleichwertig; „behalten“ geht mit `h`/`kh` (höchste) bzw. `n`/`kl` (niedrigste).
 * Der Zufall kommt aus `randomInt` (crypto), in Tests aus einem eigenen `rng`.
 */
import { randomInt } from './helpers';

/** Höchstwerte, damit ein Tippfehler wie `1000W1000` nicht die Seite einfriert. */
export const FORMULA_LIMITS = { dice: 30, sides: 1000, modifier: 999, terms: 8, explosions: 10 } as const;

export interface DiceTerm {
  kind: 'dice';
  /** Vorzeichen des Terms in der Summe. */
  sign: 1 | -1;
  count: number;
  sides: number;
  /** Nur die höchsten bzw. niedrigsten `count` Würfel zählen. */
  keep: { mode: 'high' | 'low'; count: number } | null;
  /** Würfel mit Höchstwert wird noch einmal geworfen und dazugezählt. */
  explode: boolean;
  /** Statt der Summe zählt, wie viele Würfel mindestens diesen Wert zeigen. */
  successAt: number | null;
}

export interface ConstTerm {
  kind: 'const';
  sign: 1 | -1;
  value: number;
}

export type FormulaTerm = DiceTerm | ConstTerm;

export interface DiceFormula {
  terms: FormulaTerm[];
  /** Einheitliche Schreibweise, z. B. `2W20h1+5`. */
  text: string;
}

export type ParseResult = { ok: true; formula: DiceFormula } | { ok: false; error: string };

export interface RolledDie {
  sides: number;
  value: number;
  /** Zählt mit (fällt nicht durch „behalten“ weg). */
  kept: boolean;
  /** Entstand durch einen explodierenden Würfel. */
  bonus: boolean;
  /** Bei „Erfolge zählen“: dieser Würfel ist ein Erfolg. */
  success?: boolean;
}

export interface RolledTerm {
  term: FormulaTerm;
  dice: RolledDie[];
  /** Beitrag zur Summe (mit Vorzeichen). Bei „Erfolge zählen“ die Anzahl der Erfolge. */
  value: number;
}

export interface FormulaRoll {
  formula: DiceFormula;
  terms: RolledTerm[];
  total: number;
  /** Ein einzelner W20 (auch mit Vorteil/Nachteil) zeigt 20 bzw. 1: kritischer Treffer oder Patzer. */
  critical: 'hit' | 'miss' | null;
}

const TERM_RE = /^(\d*)(?:w|d)(\d+|%)((?:kh|kl|h|n|l)\d+)?(!)?(?:(>=|≥)(\d+))?$/;

/** Text eines Terms ohne Vorzeichen in der einheitlichen Schreibweise. */
export function termText(term: FormulaTerm): string {
  if (term.kind === 'const') return String(term.value);
  const keep = term.keep ? `${term.keep.mode === 'high' ? 'h' : 'n'}${term.keep.count}` : '';
  const success = term.successAt !== null ? `>=${term.successAt}` : '';
  return `${term.count}W${term.sides}${keep}${term.explode ? '!' : ''}${success}`;
}

export function formulaText(terms: readonly FormulaTerm[]): string {
  return terms.map((term, idx) => `${term.sign < 0 ? '-' : idx === 0 ? '' : '+'}${termText(term)}`).join('');
}

/** Liest eine Würfelformel. Fehler kommen als kurzer deutscher Satz zurück. */
export function parseDiceFormula(raw: string): ParseResult {
  const src = raw.toLowerCase().replace(/\s+/g, '').replace(/−/g, '-');
  if (!src) return { ok: false, error: 'Bitte eine Formel eingeben, z. B. 2W6+3.' };
  const parts = src.match(/[+-]?[^+-]+/g);
  if (!parts || parts.join('') !== src) return { ok: false, error: 'Die Formel ist unvollständig.' };
  if (parts.length > FORMULA_LIMITS.terms) return { ok: false, error: `Höchstens ${FORMULA_LIMITS.terms} Teile.` };
  const terms: FormulaTerm[] = [];
  let diceTotal = 0;
  for (const part of parts) {
    const sign: 1 | -1 = part.startsWith('-') ? -1 : 1;
    const body = part.replace(/^[+-]/, '');
    if (/^\d+$/.test(body)) {
      const value = Number(body);
      if (value > FORMULA_LIMITS.modifier) return { ok: false, error: `Zuschläge höchstens ${FORMULA_LIMITS.modifier}.` };
      terms.push({ kind: 'const', sign, value });
      continue;
    }
    const m = TERM_RE.exec(body);
    if (!m) return { ok: false, error: `„${body}“ verstehe ich nicht. Beispiel: 2W6+3.` };
    const count = m[1] ? Number(m[1]) : 1;
    const sides = m[2] === '%' ? 100 : Number(m[2]);
    if (count < 1) return { ok: false, error: 'Mindestens ein Würfel.' };
    if (sides < 2 || sides > FORMULA_LIMITS.sides) return { ok: false, error: `Würfel mit 2 bis ${FORMULA_LIMITS.sides} Seiten.` };
    diceTotal += count;
    if (diceTotal > FORMULA_LIMITS.dice) return { ok: false, error: `Höchstens ${FORMULA_LIMITS.dice} Würfel auf einmal.` };
    let keep: DiceTerm['keep'] = null;
    if (m[3]) {
      const mode = m[3].startsWith('kh') || m[3].startsWith('h') ? 'high' : 'low';
      const keepCount = Number(m[3].replace(/^\D+/, ''));
      if (keepCount < 1 || keepCount > count) return { ok: false, error: `Behalten geht nur mit 1 bis ${count} Würfeln.` };
      keep = keepCount === count ? null : { mode, count: keepCount };
    }
    const successAt = m[6] ? Number(m[6]) : null;
    if (successAt !== null && (successAt < 1 || successAt > sides)) return { ok: false, error: `Erfolg ab 1 bis ${sides}.` };
    terms.push({ kind: 'dice', sign, count, sides, keep, explode: m[4] === '!', successAt });
  }
  if (!terms.some((t) => t.kind === 'dice')) return { ok: false, error: 'Mindestens ein Würfel, z. B. W20+5.' };
  return { ok: true, formula: { terms, text: formulaText(terms) } };
}

function rollTerm(term: FormulaTerm, rng?: () => number): RolledTerm {
  if (term.kind === 'const') return { term, dice: [], value: term.sign * term.value };
  const dice: RolledDie[] = [];
  for (let i = 0; i < term.count; i++) {
    let value = randomInt(1, term.sides, rng);
    dice.push({ sides: term.sides, value, kept: true, bonus: false });
    // Explodieren: bei Höchstwert noch einmal, höchstens `explosions`-mal je Würfel.
    for (let n = 0; term.explode && value === term.sides && n < FORMULA_LIMITS.explosions; n++) {
      value = randomInt(1, term.sides, rng);
      dice.push({ sides: term.sides, value, kept: true, bonus: true });
    }
  }
  if (term.keep) {
    const order = dice.map((d, idx) => idx).sort((a, b) => (term.keep!.mode === 'high' ? dice[b]!.value - dice[a]!.value : dice[a]!.value - dice[b]!.value) || a - b);
    const keepSet = new Set(order.slice(0, term.keep.count));
    dice.forEach((d, idx) => (d.kept = keepSet.has(idx)));
  }
  if (term.successAt !== null) {
    let hits = 0;
    for (const d of dice) {
      d.success = d.kept && d.value >= term.successAt;
      if (d.success) hits++;
    }
    return { term, dice, value: term.sign * hits };
  }
  const sum = dice.reduce((acc, d) => acc + (d.kept ? d.value : 0), 0);
  return { term, dice, value: term.sign * sum };
}

/** Würfelt eine gelesene Formel. */
export function rollFormula(formula: DiceFormula, rng?: () => number): FormulaRoll {
  const terms = formula.terms.map((t) => rollTerm(t, rng));
  const total = terms.reduce((acc, t) => acc + t.value, 0);
  const diceTerms = terms.filter((t) => t.term.kind === 'dice');
  let critical: FormulaRoll['critical'] = null;
  const only = diceTerms.length === 1 ? diceTerms[0]! : null;
  if (only && only.term.kind === 'dice' && only.term.sides === 20 && only.term.successAt === null && (only.term.count === 1 || (only.term.keep?.count === 1))) {
    const kept = only.dice.find((d) => d.kept && !d.bonus);
    if (kept?.value === 20) critical = 'hit';
    else if (kept?.value === 1) critical = 'miss';
  }
  return { formula, terms, total, critical };
}

/** Kurzer Text eines Wurfs für Verlauf und Vorlesen, z. B. `2W20h1+5: [17, 4̶] + 5 = 22`. */
export function describeRoll(roll: FormulaRoll): string {
  const parts = roll.terms.map((t, idx) => {
    const sign = t.term.sign < 0 ? '− ' : idx === 0 ? '' : '+ ';
    if (t.term.kind === 'const') return `${sign}${t.term.value}`;
    const values = t.dice.map((d) => (d.kept ? String(d.value) : `(${d.value})`)).join(', ');
    return `${sign}[${values}]`;
  });
  const successes = roll.formula.terms.some((t) => t.kind === 'dice' && t.successAt !== null);
  return `${parts.join(' ')} = ${roll.total}${successes ? ' Erfolge' : ''}`;
}

/** Bausteine für Formeln ohne Tastatur (Anzahl, Würfelart, Behalten, Zuschlag). */
export interface FormulaParts {
  count: number;
  sides: number;
  keep: 'all' | 'high' | 'low';
  keepCount: number;
  modifier: number;
}

export function buildFormula(p: FormulaParts): string {
  const count = Math.max(1, Math.min(FORMULA_LIMITS.dice, Math.round(p.count)));
  const keepCount = Math.max(1, Math.min(count, Math.round(p.keepCount)));
  const keep = p.keep === 'all' || keepCount === count ? '' : `${p.keep === 'high' ? 'h' : 'n'}${keepCount}`;
  const mod = Math.round(p.modifier);
  const modText = mod === 0 ? '' : mod > 0 ? `+${mod}` : String(mod);
  return `${count}W${p.sides}${keep}${modText}`;
}

/** Fertige Würfe zum Antippen. */
export const FORMULA_PRESETS: readonly { id: string; name: string; formula: string; hint: string }[] = [
  { id: 'w20', name: 'W20', formula: '1W20', hint: 'Probe' },
  { id: 'vorteil', name: 'Vorteil', formula: '2W20h1', hint: 'zwei W20, der höhere zählt' },
  { id: 'nachteil', name: 'Nachteil', formula: '2W20n1', hint: 'zwei W20, der niedrigere zählt' },
  { id: 'wert', name: 'Charakterwert', formula: '4W6h3', hint: '4W6, der niedrigste fällt weg' },
  { id: 'prozent', name: 'Prozent', formula: '1W100', hint: 'W100 (zwei W10)' },
  { id: 'feuerball', name: 'Feuerball', formula: '8W6', hint: '8W6 Schaden' },
];

export interface SavedRoll {
  id: string;
  name: string;
  formula: string;
}

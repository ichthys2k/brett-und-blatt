/*
 * Formeldatenbank und Einheitenprobe (#1858, Physik-Lernpakete): Eine Formel steht in der Inhaltsdatei als Notiz des Typs „Brett & Blatt:
 * Formel“ (`content/physik/formeln.txt`, Felder siehe `BUB_FORMULA_FIELDS` in `anki/gameNotetypes.ts`). Dieses Modul
 *
 *  - liest die Felder (`parseFormula`): die Gleichung als Ausdruck im Stil von `expr.ts` (`v = ds / dt`, `1/R = 1/R1 + 1/R2`) und die
 *    Größen mit Kennung, Zeichen, Name, Einheit und Wertebereich bzw. fester Konstante;
 *  - prüft die Einheiten (`formulaDimensionCheck`): rechts und links muss dieselbe Einheit herauskommen (Dimension *und* Umrechnungsfaktor),
 *    Summanden müssen dieselbe Einheit haben;
 *  - stellt die Gleichung nach jeder Größe um (`isolate`), wenn die Größe genau einmal vorkommt;
 *  - leitet daraus Umstell-Aufgaben als Aufgabenvorlagen ab (`formulaTaskSources`) und Merkkarten als Paare (`formulaCards`).
 *
 * Aufgaben: Zu jeder Größe T (außer Konstanten) entsteht eine Vorlage „gesucht ist T“. Alle anderen Größen werden zufällig aus ihrem
 * Wertebereich gewählt; die Größe auf der linken Seite (der „Anker“) wird, wenn sie nicht gesucht ist, aus der Gleichung berechnet. So sind
 * alle Zahlen glatt (Bedingung `endlich`: höchstens drei Nachkommastellen). Die typischen Umstellfehler (Kehrwert, Rechenart nicht
 * umgekehrt, Konstante vergessen) liefern die Falschantworten. Das Ergebnis hat das Format `groesse:<Einheit>` bzw. `prozent` bei Größen ohne
 * Einheit („1“). Ortsfaktor und andere Konstanten stehen mit ihrem Wert im Aufgabentext.
 */
import { exprVariables, parseExpr, type Expr } from './expr';
import { div, formatDecimal, MathError, mul, ONE, parseRational, type Rational } from './rational';
import type { TaskTemplateSource } from './template';
import { parseUnit, unitText, type Dim } from './units';

// ---------------------------------------------------------------- Lesen

export interface FormulaQuantity {
  /** ASCII-Kennung wie im Ausdruck (`ds`, `FG`, `Rges`). */
  id: string;
  /** Zeichen zur Anzeige („Δs“, „F_G“). */
  symbol: string;
  name: string;
  /** Einheit als Text („m/s“; „1“ ohne Einheit). */
  unit: string;
  /** Wertebereich für erzeugte Aufgaben in `unit` (Schreibweise der Aufgabenvorlagen: `1..20`, `10|20|50`); fehlt bei Konstanten und der linken Seite. */
  range?: string;
  /** Wert einer Konstante (`= 9,81`). */
  constant?: Rational;
  /** Wert einer Konstante, so geschrieben, wie er in der Datei steht. */
  constantText?: string;
}

/** Die Felder eines Formel-Notizen als Text ohne HTML. */
export interface FormulaFields {
  key: string;
  name: string;
  symbol: string;
  unit: string;
  formula: string;
  quantities: string;
  validity?: string;
  grade?: string;
  levels?: string;
  note?: string;
}

export interface ParsedFormula {
  fields: FormulaFields;
  lhs: Expr;
  rhs: Expr;
  quantities: FormulaQuantity[];
}

const ID = /^[A-Za-z][A-Za-z0-9_]*$/;
const KEY = /^[a-z][a-z0-9-]*$/;

/** Teilt „a = b“ an genau einem „=“ (nicht „≤“, „==“ o. Ä.). */
function splitEquation(text: string): [string, string] {
  const parts = text.split('=');
  if (parts.length !== 2 || !parts[0]!.trim() || !parts[1]!.trim()) throw new MathError(`Formel „${text}“: genau ein „=“ mit Ausdrücken auf beiden Seiten erwartet`);
  return [parts[0]!, parts[1]!];
}

function parseQuantities(text: string, where: string): FormulaQuantity[] {
  const out: FormulaQuantity[] = [];
  for (const raw of text.split(/\n/).map((l) => l.trim()).filter(Boolean)) {
    const cells = raw.split(';').map((c) => c.trim());
    if (cells.length < 4 || cells.length > 5) throw new MathError(`${where}: Größe „${raw}“ braucht „Kennung ; Zeichen ; Name ; Einheit [; Bereich]“`);
    const [id, symbol, name, unit, tail = ''] = cells as [string, string, string, string, string?];
    if (!ID.test(id)) throw new MathError(`${where}: Kennung „${id}“ ist ungültig (Buchstaben, Ziffern, Unterstrich)`);
    if (out.some((q) => q.id === id)) throw new MathError(`${where}: Größe „${id}“ doppelt`);
    if (!symbol || !name || !unit) throw new MathError(`${where}: Größe „${id}“ braucht Zeichen, Name und Einheit`);
    if (unit !== '1') parseUnit(unit);
    const q: FormulaQuantity = { id, symbol, name, unit };
    if (tail.startsWith('=')) {
      const constant = parseRational(tail.slice(1).trim());
      if (!constant) throw new MathError(`${where}: Konstante „${id}“: „${tail}“ ist keine Zahl`);
      q.constant = constant;
      q.constantText = tail.slice(1).trim();
    } else if (tail) q.range = tail;
    out.push(q);
  }
  return out;
}

/** Liest eine Formel; wirft `MathError` mit deutscher Meldung. */
export function parseFormula(fields: FormulaFields): ParsedFormula {
  const where = `Formel ${fields.key || fields.name}`;
  if (!KEY.test(fields.key)) throw new MathError(`${where}: Kennung „${fields.key}“ ist ungültig`);
  const [l, r] = splitEquation(fields.formula);
  const lhs = parseExpr(l);
  const rhs = parseExpr(r);
  const quantities = parseQuantities(fields.quantities, where);
  const used = new Set([...exprVariables(lhs), ...exprVariables(rhs)]);
  for (const id of used) if (!quantities.some((q) => q.id === id)) throw new MathError(`${where}: Größe „${id}“ kommt in der Formel vor, ist aber nicht beschrieben`);
  for (const q of quantities) if (!used.has(q.id)) throw new MathError(`${where}: Größe „${q.id}“ kommt in der Formel nicht vor`);
  return { fields, lhs, rhs, quantities };
}

// ---------------------------------------------------------------- Schreiben von Ausdrücken

const PRECEDENCE = { '+': 1, '-': 1, '*': 2, '/': 3, '^': 4 } as const;

interface PrintStyle {
  name: (id: string) => string;
  times: string;
  over: string;
}

const numberText = (v: Rational, style: PrintStyle): string => (v.d === 1 ? String(v.n) : style === TASK_STYLE ? `(${v.n}/${v.d})` : formatDecimal(v, 3).replace(/^≈ /, ''));

function print(e: Expr, style: PrintStyle, min = 0): string {
  switch (e.k) {
    case 'num':
      return numberText(e.v, style);
    case 'var':
      return style.name(e.name);
    case 'neg':
      return min > 2 ? `(-${print(e.a, style, 4)})` : `-${print(e.a, style, 4)}`;
    case 'call':
      return `${e.fn}(${e.args.map((a) => print(a, style)).join('; ')})`;
    case 'bin': {
      const p = PRECEDENCE[e.op];
      const leftMin = e.op === '/' ? 3 : e.op === '^' ? 5 : p;
      const rightMin = e.op === '/' ? 4 : e.op === '^' ? 5 : e.op === '-' ? 2 : p;
      const op = e.op === '*' ? style.times : e.op === '/' ? style.over : ` ${e.op} `;
      const text = `${print(e.a, style, leftMin)}${e.op === '^' ? '^' : op}${print(e.b, style, rightMin)}`;
      return p < min ? `(${text})` : text;
    }
  }
}

/** Ausdruck mit den Kennungen, so dass `parseExpr` ihn wieder liest (für Aufgabenvorlagen). */
const TASK_STYLE: PrintStyle = { name: (id) => id, times: ' * ', over: ' / ' };
export const exprToTaskText = (e: Expr): string => print(e, TASK_STYLE);

/** Ausdruck mit den Zeichen der Größen, wie er im Aufgabentext und auf Merkkarten steht („Δs / Δt“, „m · g“). */
export function exprToDisplay(e: Expr, quantities: readonly FormulaQuantity[]): string {
  const symbolOf = new Map(quantities.map((q) => [q.id, q.symbol]));
  return print(e, { name: (id) => symbolOf.get(id) ?? id, times: ' · ', over: ' / ' });
}

/** Die Gleichung mit Zeichen als Text („v = Δs / Δt“). */
export const formulaDisplay = (f: ParsedFormula): string => `${exprToDisplay(f.lhs, f.quantities)} = ${exprToDisplay(f.rhs, f.quantities)}`;

// ---------------------------------------------------------------- Einheitenprobe

interface Dimensioned {
  dim: Dim;
  factor: Rational;
}

const NO_DIM: Dim = [0, 0, 0, 0, 0, 0, 0];
const dimPlus = (a: Dim, b: Dim, sign = 1): Dim => a.map((x, i) => x + sign * b[i]!) as unknown as Dim;
const dimTimes = (a: Dim, n: number): Dim => a.map((x) => x * n || 0) as unknown as Dim;
const dimEqual = (a: Dim, b: Dim): boolean => a.every((x, i) => x === b[i]);
const BASE_NAMES = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'];

/** Dimension als Text in SI-Basiseinheiten, z. B. „kg·m²·s⁻²“ (für Meldungen). */
export function dimText(d: Dim): string {
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sup = (n: number): string => (n === 1 ? '' : `${n < 0 ? '⁻' : ''}${[...String(Math.abs(n))].map((c) => SUP[Number(c)]).join('')}`);
  const parts = d.map((n, i) => (n ? `${BASE_NAMES[i]}${sup(n)}` : '')).filter(Boolean);
  return parts.length ? parts.join('·') : '1';
}

function unitDimension(unit: string): Dimensioned {
  if (unit === '1') return { dim: NO_DIM, factor: ONE };
  const u = parseUnit(unit);
  return { dim: u.dim, factor: u.factor };
}

function dimensioned(e: Expr, quantities: ReadonlyMap<string, Dimensioned>): Dimensioned {
  switch (e.k) {
    case 'num':
      return { dim: NO_DIM, factor: ONE };
    case 'var': {
      const q = quantities.get(e.name);
      if (!q) throw new MathError(`Größe „${e.name}“ ist nicht beschrieben`);
      return q;
    }
    case 'neg':
      return dimensioned(e.a, quantities);
    case 'call':
      throw new MathError(`Funktion „${e.fn}“ in einer Formel wird von der Einheitenprobe nicht unterstützt`);
    case 'bin': {
      const a = dimensioned(e.a, quantities);
      if (e.op === '^') {
        if (e.b.k !== 'num' || e.b.v.d !== 1) throw new MathError('Hochzahl in einer Formel muss eine ganze Zahl sein');
        return { dim: dimTimes(a.dim, e.b.v.n), factor: powInt(a.factor, e.b.v.n) };
      }
      const b = dimensioned(e.b, quantities);
      if (e.op === '*') return { dim: dimPlus(a.dim, b.dim), factor: mul(a.factor, b.factor) };
      if (e.op === '/') return { dim: dimPlus(a.dim, b.dim, -1), factor: div(a.factor, b.factor) };
      if (!dimEqual(a.dim, b.dim)) throw new MathError(`Summanden mit verschiedenen Einheiten (${dimText(a.dim)} und ${dimText(b.dim)})`);
      if (a.factor.n * b.factor.d !== b.factor.n * a.factor.d) throw new MathError('Summanden in verschiedenen Einheiten desselben Typs (z. B. m und cm)');
      return a;
    }
  }
}

function powInt(a: Rational, n: number): Rational {
  let out = ONE;
  for (let i = 0; i < Math.abs(n); i++) out = mul(out, a);
  return n < 0 ? div(ONE, out) : out;
}

export interface FormulaDimensionResult {
  ok: boolean;
  /** Meldung, wenn `ok` falsch ist. */
  problem?: string;
  /** Dimensionen links und rechts in SI-Basiseinheiten (Text). */
  lhs?: string;
  rhs?: string;
}

/**
 * Einheitenprobe: Setzt die Einheiten der Größen in beide Seiten der Gleichung ein und prüft, dass links und rechts dieselbe Einheit
 * herauskommt (gleiche Dimension und gleicher Umrechnungsfaktor zur SI-Basis, also z. B. kein „kg·km“ gegen „kg·m“) und dass nur Größen
 * derselben Einheit addiert oder subtrahiert werden. Eine Größe mit Einheit „1“ ist dimensionslos.
 */
export function formulaDimensionCheck(formula: ParsedFormula): FormulaDimensionResult {
  try {
    const table = new Map(formula.quantities.map((q) => [q.id, unitDimension(q.unit)]));
    const left = dimensioned(formula.lhs, table);
    const right = dimensioned(formula.rhs, table);
    const base = { lhs: dimText(left.dim), rhs: dimText(right.dim) };
    if (!dimEqual(left.dim, right.dim)) return { ok: false, problem: `Einheiten passen nicht: links ${base.lhs}, rechts ${base.rhs}`, ...base };
    if (left.factor.n * right.factor.d !== right.factor.n * left.factor.d) return { ok: false, problem: 'Gleiche Dimension, aber die Einheiten haben verschiedene Vorsätze (Umrechnungsfaktor ≠ 1)', ...base };
    for (const q of formula.quantities) if (q.id === singleVariable(formula.lhs) && q.unit !== formula.fields.unit) return { ok: false, problem: `Einheit der linken Größe (${q.unit}) weicht vom Feld „Einheit“ (${formula.fields.unit}) ab`, ...base };
    return { ok: true, ...base };
  } catch (e) {
    if (e instanceof MathError) return { ok: false, problem: e.message };
    throw e;
  }
}

/** Die einzige Größe eines Ausdrucks (`R`, `1/R`), sonst null. */
function singleVariable(e: Expr): string | null {
  const vars = exprVariables(e);
  return vars.size === 1 ? [...vars][0]! : null;
}

// ---------------------------------------------------------------- Umstellen

const count = (e: Expr, name: string): number => {
  if (e.k === 'var') return e.name === name ? 1 : 0;
  if (e.k === 'num') return 0;
  if (e.k === 'neg') return count(e.a, name);
  if (e.k === 'call') return e.args.reduce((s, a) => s + count(a, name), 0);
  return count(e.a, name) + count(e.b, name);
};

const bin = (op: '+' | '-' | '*' | '/', a: Expr, b: Expr): Expr => ({ k: 'bin', op, a, b });

/**
 * Stellt die Gleichung `lhs = rhs` nach `target` um und gibt den Ausdruck zurück, der allein auf der anderen Seite steht. Die Größe darf nur
 * einmal vorkommen und nur unter +, −, ·, / und Negation; sonst wirft die Funktion `MathError`.
 */
export function isolate(lhs: Expr, rhs: Expr, target: string): Expr {
  const inLeft = count(lhs, target);
  const inRight = count(rhs, target);
  if (inLeft + inRight !== 1) throw new MathError(`Die Größe „${target}“ muss in der Gleichung genau einmal vorkommen (kommt ${inLeft + inRight}-mal vor)`);
  let side = inLeft ? lhs : rhs;
  let other = inLeft ? rhs : lhs;
  while (!(side.k === 'var' && side.name === target)) {
    if (side.k === 'neg') {
      other = { k: 'neg', a: other };
      side = side.a;
    } else if (side.k === 'bin' && side.op !== '^') {
      const targetLeft = count(side.a, target) > 0;
      const x = side.a;
      const y = side.b;
      switch (side.op) {
        case '+':
          other = targetLeft ? bin('-', other, y) : bin('-', other, x);
          break;
        case '-':
          other = targetLeft ? bin('+', other, y) : bin('-', x, other);
          break;
        case '*': {
          const factor = targetLeft ? y : x;
          // (a / b) / c als a / (b · c) schreiben: lesbarer („ΔE / (c · m)“ statt „ΔE / c / m“).
          other = other.k === 'bin' && other.op === '/' ? bin('/', other.a, bin('*', other.b, factor)) : bin('/', other, factor);
          break;
        }
        case '/':
          other = targetLeft ? bin('*', other, y) : bin('/', x, other);
          break;
      }
      side = targetLeft ? x : y;
    } else throw new MathError(`Die Gleichung lässt sich nicht nach „${target}“ umstellen (Potenz oder Funktion im Weg)`);
  }
  return other;
}

// ---------------------------------------------------------------- Aufgaben aus der Formel

/** Eine Umstell-Aufgabe: die Vorlage und die gesuchte Größe. */
export interface FormulaTask {
  /** Kennung der gesuchten Größe. */
  target: string;
  source: TaskTemplateSource & { info: string };
}

const isDimensionless = (q: FormulaQuantity): boolean => q.unit === '1';
const displayUnit = (q: FormulaQuantity): string => (isDimensionless(q) ? '' : unitText(parseUnit(q.unit)));

/** Falschantworten: dieselbe Lösung mit typischem Umstellfehler (Fehlerregeln der Vorlage). */
function errorRules(solution: Expr, constants: readonly string[]): string[] {
  const rules: string[] = [];
  if (solution.k === 'bin' && solution.op === '/') {
    // „falsch herum umgestellt“: Zähler und Nenner vertauscht
    rules.push(`umstellen-kehrwert = ${exprToTaskText({ ...solution, a: solution.b, b: solution.a })}`);
  }
  if (solution.k === 'bin' && solution.op !== '^') {
    const flipped = { '+': '-', '-': '+', '*': '/', '/': '*' } as const;
    rules.push(`umstellen-rechenart = ${exprToTaskText({ ...solution, op: flipped[solution.op] })}`);
    if (solution.op === '-') rules.push(`umstellen-seite-vertauscht = ${exprToTaskText({ ...solution, a: solution.b, b: solution.a })}`);
  }
  const forgotten = constants.find((c) => count(solution, c) > 0);
  if (forgotten) rules.push(`formel-konstante-vergessen = ${exprToTaskText(replaceVariable(solution, forgotten, { k: 'num', v: ONE }))}`);
  return rules;
}

function replaceVariable(e: Expr, name: string, by: Expr): Expr {
  if (e.k === 'var') return e.name === name ? by : e;
  if (e.k === 'neg') return { k: 'neg', a: replaceVariable(e.a, name, by) };
  if (e.k === 'bin') return { ...e, a: replaceVariable(e.a, name, by), b: replaceVariable(e.b, name, by) };
  if (e.k === 'call') return { ...e, args: e.args.map((a) => replaceVariable(a, name, by)) };
  return e;
}

/**
 * Leitet aus der Formel Umstell-Aufgaben ab: eine Vorlage je gesuchter Größe (ohne Konstanten). Die Vorlagen sind gewöhnliche
 * Aufgabenvorlagen (`TaskTemplateSource`) und laufen über `compileTemplate`/`instantiate`. Größen, die sich nicht umstellen lassen
 * oder keinen Wertebereich haben, fallen weg.
 */
export function formulaTasks(formula: ParsedFormula): FormulaTask[] {
  const constants = formula.quantities.filter((q) => q.constant !== undefined);
  const free = formula.quantities.filter((q) => q.constant === undefined);
  const leftId = singleVariable(formula.lhs);
  const display = formulaDisplay(formula);
  const tasks: FormulaTask[] = [];
  for (const target of free) {
    let solution: Expr;
    try {
      solution = isolate(formula.lhs, formula.rhs, target.id);
    } catch (e) {
      if (e instanceof MathError) continue;
      throw e;
    }
    // Der Anker (linke Seite) wird berechnet, sofern er nicht gesucht ist; alle anderen freien Größen sind zufällig.
    const anchor = leftId && leftId !== target.id && free.some((q) => q.id === leftId) ? leftId : null;
    // Ohne Anker wird die gesuchte Größe selbst nicht gewürfelt (sie ist die Lösung).
    const random = free.filter((q) => q.id !== anchor && (anchor || q.id !== target.id));
    if (random.some((q) => !q.range)) continue;
    const variables: string[] = constants.map((c) => `${c.id} = ${c.constantText}`);
    for (const q of random) variables.push(`${q.id}: ${q.range}`);
    if (anchor) variables.push(`${anchor} = ${exprToTaskText(isolate(formula.lhs, formula.rhs, anchor))}`);
    const conditions = [...(anchor ? [`endlich(${anchor}) = 1`] : []), `endlich(${exprToTaskText(solution)}) = 1`];
    const given = free.filter((q) => q.id !== target.id);
    const placeholder = (q: FormulaQuantity): string => `{${q.id}:${isDimensionless(q) ? 'prozent' : `groesse:${q.unit}`}}`;
    const parts = [...given.map((q) => `${q.name} ${q.symbol} = ${placeholder(q)}`), ...constants.map((c) => `${c.name} ${c.symbol} = ${placeholder(c)}`)];
    const prompt = `Es gilt ${display}. Gegeben: ${parts.join('; ')}. Gesucht: ${target.name} ${target.symbol}${isDimensionless(target) ? ' in Prozent' : ` in ${displayUnit(target)}`}.`;
    const umgestellt = `Umgestellt: ${target.symbol} = ${exprToDisplay(solution, formula.quantities)}.`;
    const extra = [formula.fields.validity ? `Gilt: ${formula.fields.validity}.` : '', formula.fields.note ?? ''].filter(Boolean);
    tasks.push({
      target: target.id,
      source: {
        prompt,
        variables: variables.join('\n'),
        solution: exprToTaskText(solution),
        format: isDimensionless(target) ? 'prozent' : `groesse:${target.unit}`,
        conditions: conditions.join('\n'),
        errors: errorRules(solution, constants.map((c) => c.id)).join('\n'),
        info: [umgestellt, ...extra].join(' ').trim(),
      },
    });
  }
  return tasks;
}

// ---------------------------------------------------------------- Merkkarten

export interface FormulaCard {
  /** Zusatz für die Kennung der Karte (`formel`, `groesse-<id>`). */
  key: string;
  a: string;
  b: string;
}

/**
 * Merkkarten als Paare: die Formel ↔ die Größe mit Einheit (Karte „formel“) und je Größe Zeichen ↔ Name und Einheit
 * („Wofür steht Δs in v = Δs / Δt?“ – „Strecke, Einheit m“).
 */
export function formulaCards(formula: ParsedFormula): FormulaCard[] {
  const display = formulaDisplay(formula);
  const f = formula.fields;
  const left = formula.quantities.find((q) => q.id === singleVariable(formula.lhs));
  const unitOf = (q: FormulaQuantity): string => (isDimensionless(q) ? 'ohne Einheit' : `Einheit ${displayUnit(q)}`);
  const cards: FormulaCard[] = [{ key: 'formel', a: `Formel für ${f.name}${f.symbol ? ` (${f.symbol})` : ''}`, b: `${display} (${left ? unitOf(left) : `Einheit ${f.unit}`})` }];
  for (const q of formula.quantities) cards.push({ key: `groesse-${q.id}`, a: `Wofür steht ${q.symbol} in ${display}?`, b: `${q.name}, ${unitOf(q)}${q.constant !== undefined ? ` (Konstante: ${q.constantText})` : ''}` });
  return cards;
}

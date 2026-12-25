/*
 * Aufgabenvorlagen (#1127): Aus einer Vorlage entstehen mit dem Seed-Zufall beliebig viele Aufgaben mit neuen Zahlen.
 *
 * Felder (Notiztyp „Brett & Blatt: Aufgabenvorlage“):
 * - Vorlage: Text mit Platzhaltern `{Ausdruck}` bzw. `{Ausdruck:Format}`, z. B. „{a}/{n} + {b}/{n}“ oder „{p} % von {g}“.
 * - Variablen: je Zeile (oder durch „;“ getrennt) `a: 1..9`, `x: -5..5`, `d: 0,1..0,9 schritt 0,1`, `p: 10|20|25|50` (Auswahl) oder
 *   `s = a + b` (berechnet, darf frühere Variablen nutzen).
 * - Lösung: Ausdruck, z. B. `(a+b)/n`.
 * - Format: bruch, gemischt, dezimal, prozent, geld, gegliedert, zeichen oder leer (ganze Zahl bzw. gekürzter Bruch); mit „!“ (z. B.
 *   „bruch!“) müssen getippte Antworten genau so geschrieben sein, sonst zählt jede gleichwertige Schreibweise (#1129). Dieselben
 *   Formate gelten für Platzhalter `{ausdruck:format}`. Neu seit #1387:
 *   - `geld`: genau zwei Nachkommastellen mit Komma („40,30“, „5,00“, „−2,50“), ab 10 000 in Dreiergruppen; was nicht in Cent aufgeht,
 *     wird kaufmännisch gerundet. Getippt zählen „40,3“, „40,30“, „40.30“ und „40,30 €“, mit „geld!“ nur „40,30“ (Komma, zwei Stellen).
 *   - `gegliedert`: ganze Zahlen ab fünf Stellen in Dreiergruppen mit schmalem Leerzeichen („12 500“, „1 250 000“; „2024“ bleibt);
 *     Brüche wie `bruch`. Leer bzw. `auto` gliedert nicht, damit bestehende Vorlagen und ihre Beispiele gleich bleiben. Getippt zählen
 *     Zahlen mit und ohne Gliederung („1250000“, „1 250 000“, „1.250.000“).
 *   - `zeichen`: Vergleichszeichen nach dem Vorzeichen der Lösung, negativ „<“, null „=“, positiv „>“; Lösung meist `vergleich(a; b)`.
 *     Falschantworten sind die beiden anderen Zeichen (auch ohne Fehlerregeln). Getippt zählen die Zeichen und Wörter („kleiner“,
 *     „größer“, „gleich“), mit „zeichen!“ nur die Zeichen; „≤“ und „≥“ zählen nie.
 *   - `rest` (#1776): Division mit Rest. Die Lösung hat zwei Ausdrücke, „Quotient; Rest“ (z. B. `q; r` mit `a = q*b + r` als berechneter
 *     Variable), beide ganz und ab 0. Die Antwort heißt „105 R 4“, ohne Rest („r = 0“) nur „105“. Getippt zählen „105 R 4“, „105 R4“,
 *     „105 Rest 4“ und „105 r 4“. Typische Fehler (Fehlerregeln) ersetzen den Quotienten, der Rest bleibt.
 *   - `groesse:<Einheit>[~<Toleranz>]` (#1857): Größe = Zahl + Einheit, z. B. `groesse:m/s`, `groesse:kJ`, `groesse:J/(kg·K)`. Der Lösungsausdruck
 *     ist die Zahl in dieser Einheit; die Antwort heißt „12 m/s“ (Dezimalkomma, Leerzeichen, ab 10 000 000 und unter 0,001 in
 *     Normdarstellung „3·10⁸ m/s“). Getippt zählt jede umrechenbare gleichwertige Einheit („43,2 km/h“ für 12 m/s), ohne Einheit oder
 *     mit anderer Dimension nicht; mit „!“ (`groesse:m/s!`) nur genau diese Einheit. `~2%` (relativ) bzw. `~0,5` (absolut, in der
 *     Einheit) erlaubt bei Messwerten eine Abweichung, Standard exakt. Als Platzhalter `{v:groesse:m/s}` setzt die Vorlage „12 m/s“ ein.
 *     Falschantworten aus den Fehlerregeln (z. B. `einheit-faktor-3-6-vertauscht = v*3,6`) tragen dieselbe Einheit; die Regel
 *     `einheit-fehlt` zeigt die Zahl ohne Einheit. Einheiten und Umrechnung: `units.ts`.
 * - Bedingungen: je Zeile ein Vergleich, z. B. `a + b < n` oder `ggT(a; n) = 1`.
 * - Fehler (#1128): je Zeile `kennung = Ausdruck`, z. B. `nenner-addiert = (a+b)/(2*n)` (Katalog in `errors.ts`).
 * - Bild (#1190): eine Zeichnung mit Ausdrücken, z. B. `uhr(h; m)` oder `zehnerfeld(a)` (Katalog in `figures.ts`); die Aufgabe trägt dann
 *   `figure` = `figur:uhr(3; 45)`.
 * - Werkzeug (#1775): ein Antwort-Werkzeug statt des Eingabefelds, z. B. `schriftlich(minus; a; b)` (siehe `tools.ts`); die Aufgabe trägt dann
 *   `tool` = `schriftlich(minus; 532; 278)`. Fehlt es, bleibt es beim Eingabefeld.
 *   - `musik:<art>` (#2006): Tonname, Intervall, Tonart, Notenwert … als Wort („fis“, „kleine Terz“), siehe `music/formats.ts` und
 *     `docs/spiele/werkzeuge-musik.md`; im Feld „Bild“ gehen dort auch Wörter (`noten(violin; t)`), dazu die Funktionen aus `music/functions.ts`.
 *   - `chemie:<art>` (#2006): Formel, Stoffname, Elementsymbol, Reaktionsgleichung …; die Variable dazu heißt `s: stoff(H2O|CO2)`,
 *     `z: element(1-20)` oder `g: gleichung(leicht)`, siehe `chem/formats.ts` und `docs/spiele/werkzeuge-chemie.md`.
 * Funktionen in Ausdrücken: ggT, kgV, min, max, abs, ganz, rund, sgn (Vorzeichen −1, 0, 1), vergleich(a; b) (−1, 0, 1; #1387)
 * Seit #2006 auch summe, mittel, maxstelle, minstelle (Stelle ab 1) und aridmonate(t1; …; t12; n1; …; n12), dazu Werte echter
 * Klimastationen wie klimasumme(s) (`geo/climateStations.ts`).
 * (Werte mit „;“ oder „, “ trennen).
 */
import type { Rng } from '../random';
import { parseErrorRules, type CompiledErrorRule } from './errors';
import { checkFigureShape, figureCode } from './figures';
import { answerToolCode, answerToolError, checkToolShape, SIGNED_TOOLS, splitToolCall } from './tools';
import type { AnswerToolName } from './tools';
import { checkCondition, evalExpr, evalSurd, exprVariables, parseCondition, parseExpr, type Condition, type Expr } from './expr';
import { approxRational, formatSurd, surd, surdEq, surdToNumber, surdToTex, type Surd } from './surd';
import { add, cmp, COMPARISON_SIGNS, formatDecimal, formatRational, GROUP_SEPARATOR, MathError, mul, NUMBER_FORMATS, numberTextToTex, parseRational, fractionToTex, rat, sub, toNumber as ratToNumber, type NumberFormat, type Rational } from './rational';
import { splitMath } from '../anki/math';
import { flattenMusicCall, isMusicFigureName, musicArgs } from '../music/figures';
import { chemFigureWord } from '../chem/chemFigures';
import { climateStationNumber } from '../geo/climateStations';
import { chemNearby, chemTex, chemTraps, chemVariable, isChemFormat } from '../chem/formats';
import { isMusicFormat, musicNearby } from '../music/formats';
import { formatQuantity, formatQuantityTex, parseTolerance, parseUnit, unitText, type Unit } from './units';

export interface TaskTemplateSource {
  prompt: string;
  variables: string;
  solution: string;
  format?: string;
  conditions?: string;
  errors?: string;
  /** Bild (#1190), z. B. `uhr(h; m)`. */
  figure?: string;
  /** Antwort-Werkzeug (#1775), z. B. `schriftlich(minus; a; b)`. */
  tool?: string;
}

type VarSpec =
  | { name: string; kind: 'range'; from: Rational; to: Rational; step: Rational; count: number }
  | { name: string; kind: 'list'; values: Rational[] }
  | { name: string; kind: 'calc'; expr: Expr };

interface Placeholder {
  start: number;
  end: number;
  expr: Expr;
  format: NumberFormat;
  /** Steht in einer Formel `\(…\)` der Vorlage: Wert als LaTeX ohne Begrenzer (#1181). */
  inMath: boolean;
  /** Format `groesse` (#1857): die Einheit, in der der Wert steht und geschrieben wird. */
  unit?: Unit;
}

export interface CompiledTemplate {
  source: TaskTemplateSource;
  vars: VarSpec[];
  solution: Expr;
  /** Bei Format `rest` der Ausdruck für den Rest (zweiter Teil der Lösung, #1776). */
  remainder?: Expr;
  format: NumberFormat;
  /** Format mit „!“ (z. B. „bruch!“): getippte Antworten müssen so geschrieben sein (#1129). */
  strict: boolean;
  /** Bei Format `groesse` die Einheit der Lösung (#1857) und die Toleranz („2%“, „0,5“) für getippte Antworten. */
  unit?: Unit;
  tolerance?: string;
  conditions: Condition[];
  placeholders: Placeholder[];
  /** Fehlerregeln (#1128): typische Fehler als Ausdrücke. */
  errors: CompiledErrorRule[];
  /** Bild (#1190): Name der Zeichnung und ihre Werte als Ausdrücke. */
  figure?: { name: string; args: Expr[] };
  /** Antwort-Werkzeug (#1775): Name, Rechenart bzw. Art (Wort) und die Zahlen als Ausdrücke. */
  tool?: { name: AnswerToolName; word: string; args: Expr[] };
}

export interface TaskInstance {
  /** Die Aufgabe als Text, z. B. „3/7 + 2/7“. */
  prompt: string;
  /** Exakte Lösung. */
  value: Rational;
  /** Die Lösung im Format der Vorlage, z. B. „5/7“, „0,75“, „75 %“. */
  answer: string;
  format: NumberFormat;
  strict: boolean;
  /** Bei Format `groesse` die Einheit als Text („m/s“, #1857) und die Toleranz („2%“) für `checkTypedAnswer`. */
  unit?: string;
  tolerance?: string;
  /** Bei Format `rest` der Rest (`value` ist der Quotient, #1776). */
  remainder?: Rational;
  /** Bei Format `wurzel` die exakte Lösung a·√b (`value` ist dann ihre Dezimalnäherung, #1728). */
  surd?: Surd;
  /** Belegung der Variablen (für Fehlerregeln, #1128). */
  scope: Record<string, Rational>;
  /** Erzeugtes Bild (#1190) als Code, z. B. `figur:uhr(3; 45)`. */
  figure?: string;
  /** Antwort-Werkzeug (#1775) mit eingesetzten Zahlen, z. B. `schriftlich(minus; 532; 278)`. */
  tool?: string;
}

/** Antwort einer Division mit Rest (#1776): „105 R 4“, ohne Rest nur „105“. */
export function restAnswerText(quotient: Rational, remainder: Rational): string {
  const q = formatRational(quotient);
  return remainder.n === 0 ? q : `${q} R ${formatRational(remainder)}`;
}

/** Zeilen bzw. durch „;“ getrennte Teile, außer „;“ in Klammern (Funktionswerte). */
export function splitStatements(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of text.replace(/<br\s*\/?>/gi, '\n')) {
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    if ((c === '\n' || c === ';') && depth === 0) {
      parts.push(current);
      current = '';
    } else current += c;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

const NAME = /^[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_]*$/;
const MAX_RANGE = 100_000;

function number(text: string, where: string): Rational {
  const r = parseRational(text.trim());
  if (!r) throw new MathError(`${where}: „${text.trim()}“ ist keine Zahl`);
  return r;
}

function parseVariable(line: string): VarSpec {
  const calc = /^([^:=]+)=(.+)$/.exec(line);
  const choice = /^([^:=]+):(.+)$/.exec(line);
  const m = choice ?? calc;
  if (!m) throw new MathError(`Variable ohne „:“ oder „=“: ${line}`);
  const name = m[1]!.trim();
  if (!NAME.test(name) || name === '__proto__') throw new MathError(`Ungültiger Variablenname „${name}“`);
  if (!choice) return { name, kind: 'calc', expr: parseExpr(m[2]!) };
  const body = m[2]!.trim();
  const chem = chemVariable(body);
  if (chem) return { name, kind: 'list', values: chem.map((v) => rat(v)) };
  if (body.includes('|')) return { name, kind: 'list', values: body.split('|').map((v) => number(v, name)) };
  const range = /^(.+?)\s*\.\.\s*(.+?)(?:\s+(?:schritt|step)\s+(.+))?$/i.exec(body);
  if (!range) return { name, kind: 'list', values: [number(body, name)] };
  const from = number(range[1]!, name);
  const to = number(range[2]!, name);
  const step = range[3] ? number(range[3], name) : rat(1);
  if (cmp(step, rat(0)) <= 0) throw new MathError(`${name}: Schritt muss positiv sein`);
  if (cmp(from, to) > 0) throw new MathError(`${name}: Bereich ${range[1]}..${range[2]} ist leer`);
  const span = mul(sub(to, from), { n: step.d, d: step.n });
  const count = Math.floor(span.n / span.d) + 1;
  if (count > MAX_RANGE) throw new MathError(`${name}: Bereich zu groß`);
  return { name, kind: 'range', from, to, step, count };
}

const PLACEHOLDER = /\{([^{}]+)\}/g;

interface FormatSpec {
  format: NumberFormat;
  unit?: Unit;
  tolerance?: string;
}

/** Format samt Einheit und Toleranz: `groesse:m/s~2%` (#1857); alle anderen Formate wie bisher. */
function parseFormatSpec(text: string | undefined, where: string): FormatSpec {
  const t = (text ?? '').trim();
  const m = /^(?:groesse|größe)\s*(?::\s*([\s\S]*))?$/i.exec(t);
  if (!m) return { format: parseFormat(text, where) };
  const [unitPart = '', tolerancePart] = (m[1] ?? '').split('~');
  if (!unitPart.trim()) throw new MathError(`${where}: Format groesse braucht eine Einheit, z. B. groesse:m/s`);
  let unit: Unit;
  try {
    unit = parseUnit(unitPart);
  } catch (e) {
    if (e instanceof MathError) throw new MathError(`${where}: ${e.message}`);
    throw e;
  }
  if (tolerancePart !== undefined && !parseTolerance(tolerancePart)) throw new MathError(`${where}: Toleranz „${tolerancePart.trim()}“ erwartet z. B. ~2% oder ~0,5`);
  return { format: 'groesse', unit, ...(tolerancePart !== undefined ? { tolerance: tolerancePart.trim() } : {}) };
}

function parseFormat(text: string | undefined, where: string): NumberFormat {
  const f = (text ?? '').trim().toLowerCase();
  if (f === 'groesse' || f === 'größe') throw new MathError(`${where}: Format groesse braucht eine Einheit, z. B. groesse:m/s`);
  if (!f || f === 'zahl') return 'auto';
  if ((NUMBER_FORMATS as readonly string[]).includes(f)) return f as NumberFormat;
  throw new MathError(`${where}: unbekanntes Format „${text}“ (${NUMBER_FORMATS.filter((n) => n !== 'auto').join(', ')})`);
}

/** Prüft und übersetzt eine Vorlage; wirft `MathError` mit einer deutschen Meldung, die die Lehrkraft versteht. */
export function compileTemplate(source: TaskTemplateSource): CompiledTemplate {
  const vars = splitStatements(source.variables).map(parseVariable);
  const names = new Set<string>();
  for (const v of vars) {
    if (names.has(v.name)) throw new MathError(`Variable „${v.name}“ doppelt`);
    if (v.kind === 'calc') for (const used of exprVariables(v.expr)) if (!names.has(used)) throw new MathError(`„${v.name}“ nutzt „${used}“, das vorher nicht festgelegt ist`);
    names.add(v.name);
  }
  const known = (e: Expr, where: string) => {
    for (const used of exprVariables(e)) if (!names.has(used)) throw new MathError(`${where}: unbekannte Variable „${used}“`);
    return e;
  };
  if (!source.solution.trim()) throw new MathError('Lösung fehlt');
  const formatSpec = parseFormatSpec((source.format ?? '').trim().replace(/!$/, ''), 'Format');
  const format = formatSpec.format;
  let solutionText = source.solution;
  let remainder: Expr | undefined;
  if (format === 'rest') {
    const parts = splitStatements(source.solution);
    if (parts.length !== 2) throw new MathError('Format rest: Lösung als „Quotient; Rest“ erwartet (zwei Ausdrücke)');
    solutionText = parts[0]!;
    remainder = known(parseExpr(parts[1]!), 'Rest');
  }
  const solution = known(parseExpr(solutionText), 'Lösung');
  const conditions = splitStatements(source.conditions ?? '').map((c) => {
    const cond = parseCondition(c);
    known(cond.a, 'Bedingung');
    known(cond.b, 'Bedingung');
    return cond;
  });
  const placeholders: Placeholder[] = [];
  const mathRanges = [...source.prompt.matchAll(/\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g)].map((m) => [m.index, m.index + m[0].length] as const);
  for (const m of source.prompt.matchAll(PLACEHOLDER)) {
    const colon = m[1]!.indexOf(':');
    const expr = colon < 0 ? m[1]! : m[1]!.slice(0, colon);
    const fmt = colon < 0 ? undefined : m[1]!.slice(colon + 1);
    const inMath = mathRanges.some(([a, b]) => m.index > a && m.index < b);
    if (inMath) {
      // In einer Formel sind geschweifte Klammern meist LaTeX (\text{ min}); Platzhalter ist nur, was als Ausdruck aufgeht.
      try {
        const spec = parseFormatSpec(fmt, 'Vorlage');
        placeholders.push({ start: m.index, end: m.index + m[0].length, expr: known(parseExpr(expr), 'Vorlage'), format: spec.format, inMath, ...(spec.unit ? { unit: spec.unit } : {}) });
      } catch (e) {
        if (!(e instanceof MathError)) throw e;
      }
      continue;
    }
    const spec = parseFormatSpec(fmt, 'Vorlage');
    placeholders.push({ start: m.index, end: m.index + m[0].length, expr: known(parseExpr(expr), 'Vorlage'), format: spec.format, inMath, ...(spec.unit ? { unit: spec.unit } : {}) });
  }
  if (!source.prompt.trim()) throw new MathError('Vorlage fehlt');
  const errors = parseErrorRules(splitStatements(source.errors ?? ''));
  for (const rule of errors) known(rule.expr, `Fehlerregel ${rule.id}`);
  const formatText = (source.format ?? '').trim();
  // Musik-Formate sind immer genau: „cis-Moll“ ist kein Tippfehler von „fis-Moll“ (#2006).
  const strict = formatText.endsWith('!') || isMusicFormat(format) || isChemFormat(format);
  const figure = parseFigureField(source.figure ?? '', names);
  if (figure) for (const arg of figure.args) known(arg, 'Bild');
  const tool = parseToolField(source.tool ?? '');
  if (tool) for (const arg of tool.args) known(arg, 'Werkzeug');
  return { source, vars, solution, ...(remainder ? { remainder } : {}), format, strict, ...(formatSpec.unit ? { unit: formatSpec.unit } : {}), ...(formatSpec.tolerance !== undefined ? { tolerance: formatSpec.tolerance } : {}), conditions, placeholders, errors, ...(figure ? { figure } : {}), ...(tool ? { tool } : {}) };
}

/** Feld „Bild“: `name(ausdruck; ausdruck …)`; leer ergibt null. */
function parseFigureField(text: string, names: ReadonlySet<string>): { name: string; args: Expr[] } | null {
  const t = flattenMusicCall(text.replace(/<br\s*\/?>/gi, ' ').trim());
  if (!t) return null;
  const m = /^([a-zäöü]+)\s*\(([\s\S]*)\)$/i.exec(t);
  if (!m) throw new MathError(`Bild „${t}“: erwartet z. B. uhr(h; m) oder zehnerfeld(a)`);
  const name = m[1]!.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
  const parts = splitStatements(m[2]!);
  // Musikfiguren (#2006) nehmen auch Wörter (`violin`, `fis1`); Variablen der Vorlage gehen vor.
  // Ebenso Chemie-Figuren (`lewis(H2O)`, `energiediagramm(exo)`) und Klimastationen (`klimadiagramm(stuttgart)`).
  const args = (isMusicFigureName(name) ? musicArgs(name, parts, names) : parts.map((p, i) => (names.has(p) ? p : String(chemFigureWord(name, p, i) ?? (name === 'klimadiagramm' ? climateStationNumber(p) : undefined) ?? p)))).map((a) => parseExpr(a));
  checkFigureShape(name, args.length);
  return { name, args };
}

/** Feld „Werkzeug“ (#1775): `name(rechenart; ausdruck; …)`; leer ergibt null. */
function parseToolField(text: string): { name: AnswerToolName; word: string; args: Expr[] } | null {
  const t = text.replace(/<br\s*\/?>/gi, ' ').trim();
  if (!t) return null;
  const call = splitToolCall(t);
  if (!call) throw new MathError(`Werkzeug „${t}“: erwartet z. B. schriftlich(minus; a; b), stellenwert(legen; n), malkreuz(a; b), waage(a; b; c; d), gerade(m; b), kasse(preis; bezahlt), kacheln(zusammenfassen; a; b; c; d; 1) oder umformen(gleichung; a; b; c; d)`);
  const shape = checkToolShape(call.name, call.args);
  return { name: shape.name, word: shape.word, args: shape.numbers.map((a) => parseExpr(a)) };
}

function sampleVar(v: VarSpec, rng: Rng, scope: Record<string, Rational>): Rational {
  if (v.kind === 'calc') return evalExpr(v.expr, scope);
  if (v.kind === 'list') return v.values[rng.int(v.values.length)]!;
  return add(v.from, mul(v.step, rat(rng.int(v.count))));
}

/**
 * Text einer Zahl in der Vorlage: negative Zahlen nach einem Rechenzeichen in Klammern („5 − (−3)“). Am Bruchstrich („{z}/{n}“) bleibt die
 * Zahl ungegliedert, sonst läse man „12 345/7“ als gemischte Zahl (#1387); in einer Formel werden Gruppen zu `\,`.
 */
function placeholderText(value: Rational, format: NumberFormat, before: string, after: string, inMath: boolean, root?: Surd, unit?: Unit): string {
  if (inMath && isChemFormat(format)) return `{${chemTex(ratToNumber(value), format)}}`;
  let plain = root ? formatSurd(root) : unit ? formatQuantity(value, unit) : formatRational(value, format);
  if (/\/\s*$/.test(before) || /^\s*\//.test(after)) plain = plain.split(GROUP_SEPARATOR).join('');
  const text = inMath ? (root ? surdToTex(root) : unit ? formatQuantityTex(value, unit) : numberTextToTex(plain)) : plain;
  const needsParens = (root ? root.a.n < 0 : value.n < 0) && /[+\-−·:*/×]\s*$/.test(before.replace(/\\(?:cdot|times|div)\s*$/, '·'));
  // In einer Formel bleibt die Klammer als LaTeX-Gruppe stehen, damit z. B. `\\frac{a}{b}` auch mit zweistelligen Zahlen stimmt.
  if (inMath) return needsParens ? `{\\left(${text}\\right)}` : `{${text}}`;
  return needsParens ? `(${text})` : text;
}

/** Wert eines Platzhalters: bei Format `wurzel` exakt als a·√b, sonst als Bruch. */
function placeholderValue(p: Placeholder, scope: Record<string, Rational>): { value: Rational; root?: Surd } {
  if (p.format !== 'wurzel') return { value: evalExpr(p.expr, scope) };
  const root = evalSurd(p.expr, scope);
  return { value: approxRational(surdToNumber(root)), root };
}

/**
 * Brüche im fertigen Aufgabentext als Formel setzen (#1181): „3/4 + 1/6“ → `\(\frac{3}{4}\) + \(\frac{1}{6}\)`, „2 1/3“ als gemischte Zahl.
 * Formeln, die schon in der Vorlage stehen, bleiben unberührt.
 */
export function texifyFractions(text: string): string {
  return splitMath(text)
    .map((part) =>
      'tex' in part
        ? part.display
          ? `\\[${part.tex}\\]`
          : `\\(${part.tex}\\)`
        : part.text
            .replace(/(?<![\d/,.\u202f])(\d+) (\d+)\/(\d+)(?![\d/,.])/g, (_, w: string, n: string, d: string) => `\\(${w}\\frac{${n}}{${d}}\\)`)
            .replace(/(?<![\d/,.\u202f])(\d+)\/(\d+)(?![\d/,.])/g, (_, n: string, d: string) => `\\(\\frac{${n}}{${d}}\\)`),
    )
    .join('');
}

/** Eine Aufgabe aus der Vorlage; null, wenn in `tries` Versuchen keine Belegung alle Bedingungen erfüllt. */
export function instantiate(template: CompiledTemplate, rng: Rng, tries = 200, used?: { attempts: number }): TaskInstance | null {
  for (let attempt = 0; attempt < tries; attempt++) {
    if (used) used.attempts++;
    const scope: Record<string, Rational> = {};
    try {
      for (const v of template.vars) scope[v.name] = sampleVar(v, rng, scope);
      if (!template.conditions.every((c) => checkCondition(c, scope))) continue;
      const root = template.format === 'wurzel' ? evalSurd(template.solution, scope) : undefined;
      const value = root ? approxRational(surdToNumber(root)) : evalExpr(template.solution, scope);
      const remainder = template.remainder ? evalExpr(template.remainder, scope) : undefined;
      if (remainder && (value.d !== 1 || value.n < 0 || remainder.d !== 1 || remainder.n < 0)) throw new MathError('Division mit Rest: Quotient und Rest müssen ganze Zahlen ab 0 sein');
      let prompt = '';
      let last = 0;
      for (const p of template.placeholders) {
        prompt += template.source.prompt.slice(last, p.start);
        const shown = placeholderValue(p, scope);
        prompt += placeholderText(shown.value, p.format, prompt, template.source.prompt.slice(p.end), p.inMath, shown.root, p.unit);
        last = p.end;
      }
      prompt += template.source.prompt.slice(last);
      const figure = template.figure ? figureCode({ name: template.figure.name, args: template.figure.args.map((a) => ratToNumber(evalExpr(a, scope))) }) : undefined;
      let tool: string | undefined;
      if (template.tool) {
        const numbers = template.tool.args.map((a): number | string => {
          const v = evalExpr(a, scope);
          // Schriftliches Rechnen (#1780) nimmt auch endliche Dezimalzahlen (mit Komma), alle anderen Werkzeuge nur ganze Zahlen.
          if (template.tool!.name === 'schriftlich' && v.d !== 1 && v.n >= 0) {
            const text = formatDecimal(v);
            if (text.startsWith('≈')) throw new MathError('Werkzeug: nur endliche Dezimalzahlen');
            return text;
          }
          // Klaviertaste (#2006): Töne mit Vorzeichen sind Zehntel (fis' = 3,1).
          if (template.tool!.name === 'taste') return String(ratToNumber(v));
          // Gerade (#1811): die Steigung darf ein Bruch sein, geschrieben „z/n“.
          if (template.tool!.name === 'gerade' && v.d !== 1 && template.tool!.args[0] === a) return `${v.n}/${v.d}`;
          if (v.d !== 1 || (v.n < 0 && !SIGNED_TOOLS.includes(template.tool!.name))) throw new MathError(`Werkzeug: nur ganze Zahlen ${SIGNED_TOOLS.includes(template.tool!.name) ? '' : 'ab 0'}`.trim());
          return v.n;
        });
        tool = answerToolCode(template.tool.name, template.tool.word, numbers);
        // Zahlen, mit denen das Werkzeug nicht arbeiten kann (z. B. Minuend kleiner als Subtrahend), verwirft diese Belegung.
        const problem = answerToolError(tool);
        if (problem) throw new MathError(problem);
      }
      return { prompt: texifyFractions(prompt.trim()), value, answer: root ? formatSurd(root) : remainder ? restAnswerText(value, remainder) : template.unit ? formatQuantity(value, template.unit) : formatRational(value, template.format), format: template.format, strict: template.strict, ...(template.unit ? { unit: unitText(template.unit) } : {}), ...(template.tolerance !== undefined ? { tolerance: template.tolerance } : {}), scope, ...(remainder ? { remainder } : {}), ...(root ? { surd: root } : {}), ...(figure ? { figure } : {}), ...(tool ? { tool } : {}) };
    } catch (e) {
      if (!(e instanceof MathError)) throw e;
    }
  }
  return null;
}

/** Ein sprechbarer Teil einer Aufgabe (#1505): fester Text der Vorlage oder eingesetzter Wert. */
export interface TaskSpeechPart {
  kind: 'fixed' | 'value';
  /** Der Teil als Aufgabentext; die App spricht ihn über `mathToSpeech`. */
  text: string;
}

/**
 * Zerlegt eine instanzierte Aufgabe an den Platzhaltern in sprechbare Teile (#1505).
 *
 * Formeln `\(…\)`/`\[…\]` bleiben als **ein** Teil zusammen – sonst zerfielen `\frac{3}{4}` oder
 * `\text{ min}` in unsprechbare Bruchstücke. Gibt `null` zurück, wenn die Teile den Aufgabentext
 * nicht exakt ergeben (z. B. wenn erst `texifyFractions` aus „3/7“ einen Bruch macht, der über eine
 * Teilgrenze läuft); dann lieber die ganze Aufgabe am Stück sprechen.
 */
export function speechParts(template: CompiledTemplate, task: TaskInstance): TaskSpeechPart[] | null {
  const src = template.source.prompt;
  const mathRanges = [...src.matchAll(/\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g)].map((m) => [m.index!, m.index! + m[0].length] as const);
  const bounds = new Set<number>([0, src.length]);
  for (const p of template.placeholders) {
    bounds.add(p.start);
    bounds.add(p.end);
  }
  for (const [a, b] of mathRanges) {
    bounds.add(a);
    bounds.add(b);
  }
  const points = [...bounds].sort((a, b) => a - b);

  interface Piece {
    kind: 'fixed' | 'value';
    start: number;
    end: number;
    /** Index der Formel, in der das Stück liegt, sonst −1. */
    math: number;
  }
  const pieces: Piece[] = [];
  let built = '';
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (a === b) continue;
    const p = template.placeholders.find((x) => x.start === a && x.end === b);
    const start = built.length;
    if (p) {
      const shown = placeholderValue(p, task.scope);
      built += placeholderText(shown.value, p.format, built, src.slice(p.end), p.inMath, shown.root, p.unit);
    } else built += src.slice(a, b);
    pieces.push({ kind: p ? 'value' : 'fixed', start, end: built.length, math: mathRanges.findIndex(([x, y]) => x <= a && b <= y) });
  }

  const parts: TaskSpeechPart[] = [];
  for (let i = 0; i < pieces.length; ) {
    const piece = pieces[i]!;
    if (piece.math >= 0) {
      let j = i;
      while (j + 1 < pieces.length && pieces[j + 1]!.math === piece.math) j++;
      const text = texifyFractions(built.slice(piece.start, pieces[j]!.end));
      const kind = pieces.slice(i, j + 1).some((x) => x.kind === 'value') ? 'value' : 'fixed';
      if (text) parts.push({ kind, text });
      i = j + 1;
    } else {
      const text = texifyFractions(built.slice(piece.start, piece.end));
      if (text) parts.push({ kind: piece.kind, text });
      i++;
    }
  }

  if (parts.map((p) => p.text).join('').trim() !== texifyFractions(built).trim()) return null;
  return parts;
}

/** Bei Musikbildern (#2006) steckt die Aufgabe im Bild („Wie heißt diese Note?“): gleicher Text mit anderem Bild ist eine neue Aufgabe. */
const isMusicTask = (task: TaskInstance): boolean => isMusicFigureName(/^figur:([a-z]+)/.exec(task.figure ?? '')?.[1] ?? '');

/** Bis zu `count` verschiedene Aufgaben (verschiedene Texte) aus einer Vorlage. */
export function instantiateMany(template: CompiledTemplate, rng: Rng, count: number): TaskInstance[] {
  const out: TaskInstance[] = [];
  for (let i = 0; i < count * 4 && out.length < count; i++) {
    const task = instantiate(template, rng);
    if (!task) break;
    if (!out.some((t) => t.prompt === task.prompt && (t.figure === task.figure || !isMusicTask(task)))) out.push(task);
  }
  return out;
}

/**
 * Gemeinsames Rechenbudget, wenn viele mitgeschickte Vorlagen auf einmal geprüft werden (Option `lern`): `work` ist, was alle Vorlagen
 * zusammen noch rechnen dürfen, gezählt in Versuchen mal Textlänge der Vorlage (lange Vorlagen rechnen je Versuch mehr). Jede Vorlage
 * bekommt mindestens `TEMPLATE_CHECK_MIN_TRIES` und höchstens die üblichen `TEMPLATE_CHECK_TRIES` Versuche; brauchbare Vorlagen finden
 * ihre Belegung in wenigen Versuchen und zehren das Budget kaum an. Das Budget zählt nur Rechenschritte, keine Uhrzeit: Dieselbe
 * Eingabe wird auf jedem Gerät gleich beurteilt.
 */
export interface TemplateBudget {
  work: number;
}
export const TEMPLATE_CHECK_TRIES = 500;
export const TEMPLATE_CHECK_MIN_TRIES = 10;
/** Budget für einen ganzen Stapel mitgeschickter Vorlagen. */
export const templateBudget = (): TemplateBudget => ({ work: 250_000 });

const sourceSize = (source: TaskTemplateSource): number => Math.max(40, [source.prompt, source.variables, source.solution, source.conditions, source.errors, source.figure, source.tool].reduce((sum, field) => sum + (field?.length ?? 0), 0));

/** Prüft eine Vorlage: null, wenn sie Aufgaben liefert, sonst die Meldung. Mit `budget` zählt die Prüfung gegen ein gemeinsames Budget. */
export function templateProblem(source: TaskTemplateSource, rng: Rng, budget?: TemplateBudget): string | null {
  try {
    const compiled = compileTemplate(source);
    const used = { attempts: 0 };
    const size = sourceSize(source);
    const tries = budget ? Math.max(TEMPLATE_CHECK_MIN_TRIES, Math.min(TEMPLATE_CHECK_TRIES, Math.floor(budget.work / size))) : TEMPLATE_CHECK_TRIES;
    const task = instantiate(compiled, rng, tries, used);
    if (budget) budget.work = Math.max(0, budget.work - used.attempts * size);
    return task ? null : 'Keine Belegung erfüllt alle Bedingungen.';
  } catch (e) {
    if (e instanceof MathError) return e.message;
    throw e;
  }
}

/** Ein festes Beispiel (immer dasselbe für denselben `seed`) für die Felder „Beispiel“ und „Beispiel-Lösung“; null bei Fehlern. */
export function templateExample(source: TaskTemplateSource, rng: Rng): { prompt: string; answer: string; figure?: string; tool?: string } | null {
  try {
    const task = instantiate(compileTemplate(source), rng, 500);
    return task ? { prompt: task.prompt, answer: fractionToTex(task.answer), ...(task.figure ? { figure: task.figure } : {}), ...(task.tool ? { tool: task.tool } : {}) } : null;
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

// ---------------------------------------------------------------- Falschantworten aus Fehlerregeln (#1128)

export interface TrapAnswer {
  text: string;
  /** Kennung der Fehlerregel, z. B. `nenner-addiert`. */
  rule: string;
}

/**
 * Falschantworten aus den Fehlerregeln einer Aufgabe, im Format der Lösung: nie gleich der Lösung (auch nicht gleichwertig), keine
 * Dubletten; Regeln, die hier nicht rechnen lassen (z. B. Division durch null), fallen weg.
 */
export function trapAnswers(template: CompiledTemplate, task: TaskInstance): TrapAnswer[] {
  const seen = new Set([task.answer]);
  const out: TrapAnswer[] = [];
  for (const rule of template.errors) {
    try {
      // Bei Format `wurzel` rechnet die Regel exakt mit Wurzeln; „√a + √b“ (verschiedene Wurzeln) fällt als Dezimalnäherung an.
      let text: string;
      if (task.surd) {
        let root: Surd;
        try {
          root = evalSurd(rule.expr, task.scope);
        } catch (e) {
          if (!(e instanceof MathError)) throw e;
          continue;
        }
        if (surdEq(root, task.surd)) continue;
        text = formatSurd(root);
      } else {
        const value = evalExpr(rule.expr, task.scope);
        // Einheit vergessen (#1857): die richtige Zahl ohne Einheit ist eine Falschantwort
        const unitless = !!task.unit && rule.id === 'einheit-fehlt';
        if (cmp(value, task.value) === 0 && !unitless) continue;
        if (task.unit) text = unitless ? formatRational(value, 'groesse') : formatQuantity(value, parseUnit(task.unit));
        else text = task.remainder ? (value.d === 1 && value.n >= 0 ? restAnswerText(value, task.remainder) : '') : formatRational(value, task.format);
        if (!text) continue;
      }
      if (seen.has(text)) continue;
      seen.add(text);
      out.push({ text, rule: rule.id });
    } catch (e) {
      if (!(e instanceof MathError)) throw e;
    }
  }
  // Formeln und Reaktionsgleichungen (#2006) bringen ihre typischen Fehler mit, z. B. Indizes statt Koeffizienten verändert.
  if (isChemFormat(task.format)) for (const t of chemTraps(ratToNumber(task.value), task.format)) if (!seen.has(t.text) && seen.add(t.text)) out.push(t);
  return out;
}

// ---------------------------------------------------------------- Falschantworten in der Nähe

/** Falschantworten zu `a·√b` (#1728): Beiwert oder Radikand verschoben, nicht vereinfacht, Vorzeichen. */
function nearbySurds(root: Surd, rng: Rng, count: number): string[] {
  const out: string[] = [];
  const correct = formatSurd(root);
  const add = (s: string) => {
    if (s !== correct && !out.includes(s)) out.push(s);
  };
  const tryAdd = (f: () => Surd) => {
    try {
      add(formatSurd(f()));
    } catch (e) {
      if (!(e instanceof MathError)) throw e;
    }
  };
  const { a, b } = root;
  const candidates: (() => Surd)[] = [
    () => surd(rat(a.n + a.d, a.d), b),
    () => surd(rat(a.n - a.d, a.d), b),
    () => surd(a, b + 1),
    () => surd(a, b > 1 ? b - 1 : b + 2),
    () => surd(a, b * 2),
    () => surd(rat(-a.n, a.d), b),
    () => surd(rat(a.n * 2, a.d), b),
    () => surd(rat(a.n, a.d * 2), b),
  ];
  for (const f of rng.shuffle(candidates)) tryAdd(f);
  return out.slice(0, count);
}

/** Falschantworten zu „q R r“ (#1776): Quotient oder Rest verschoben, Rest vergessen oder Rest und Quotient vertauscht. */
function nearbyRests(q: number, r: number, rng: Rng, count: number): string[] {
  const correct = restAnswerText(rat(q), rat(r));
  const out: string[] = [];
  const add = (cq: number, cr: number) => {
    if (cq < 0 || cr < 0) return;
    const text = restAnswerText(rat(cq), rat(cr));
    if (text !== correct && !out.includes(text)) out.push(text);
  };
  const first: [number, number][] = [[q + 1, r], [q - 1, r], [q, r + 1], [q, r - 1], [q, 0], [q + 1, r + 1], [q - 1, r + 1], [q * 10, r]];
  for (const [a, b] of rng.shuffle(first)) add(a, b);
  for (let k = 2; out.length < count && k <= 12; k++) {
    add(q + k, r);
    add(q - k, r);
  }
  return out.slice(0, count);
}

/**
 * Glaubwürdige Falschantworten zu einer Lösung, im selben Format: bei ganzen Zahlen Nachbarn, bei Brüchen veränderte Zähler und
 * Nenner bzw. der Kehrwert, bei Dezimalzahlen eine verschobene Kommastelle, bei Geld ± 0,10 €, ± 1,00 € und das verschobene Komma
 * (danach ± 0,01 €, ± 0,50 €, ± 10,00 €), bei Vergleichszeichen die beiden anderen Zeichen (#1387). Nie die Lösung selbst, keine Dubletten.
 * Typische Fehler aus Fehlerregeln (`trapAnswers`) gehen vor; diese füllen auf. Bei Größen (`unit`, #1857) tragen alle die Einheit.
 */
/** So viele Abstände je Seite prüft `nearbyAnswers` bei ganzen Zahlen höchstens. */
export const NEARBY_STEPS = 24;

export function nearbyAnswers(value: Rational, format: NumberFormat, rng: Rng, count: number, root?: Surd, remainder?: Rational, unit?: string): string[] {
  if (root && root.b > 1) return nearbySurds(root, rng, count);
  if (remainder && value.d === 1) return nearbyRests(value.n, remainder.n, rng, count);
  const candidates: Rational[] = [];
  const push = (r: Rational) => candidates.push(r);
  const tryPush = (f: () => Rational) => {
    try {
      push(f());
    } catch {
      // Division durch null o. Ä.: Kandidat fällt weg
    }
  };
  const correct = formatRational(value, format);
  if (isChemFormat(format)) return chemNearby(ratToNumber(value), format, rng, count);
  if (isMusicFormat(format)) {
    const texts = musicNearby(ratToNumber(value), format).flatMap((v) => {
      try {
        return [formatRational(rat(Math.round(v * 1200), 1200), format)];
      } catch {
        return [];
      }
    });
    return rng.shuffle([...new Set(texts)].filter((t) => t !== correct).slice(0, Math.max(count, 5))).slice(0, count);
  }
  // Vergleichszeichen: Es gibt genau zwei falsche (#1387).
  if (format === 'zeichen') return rng.shuffle(COMPARISON_SIGNS.filter((s) => s !== correct)).slice(0, count);
  /** Kandidaten zweiter Wahl: nur, wenn die ersten nicht reichen. */
  const fallback: Rational[] = [];
  if (format === 'geld') {
    const cents = (c: number) => rat(c, 100);
    for (const c of [10, -10, 100, -100]) push(add(value, cents(c)));
    tryPush(() => mul(value, rat(10)));
    tryPush(() => mul(value, rat(1, 10)));
    for (const c of [1, -1, 50, -50, 1000, -1000]) fallback.push(add(value, cents(c)));
  } else if (value.d === 1 && format !== 'prozent' && format !== 'dezimal') {
    const n = value.n;
    const spread = Math.max(2, Math.round(Math.abs(n) * 0.15));
    // Höchstens NEARBY_STEPS Abstände je Seite: Bei großen Zahlen (Milliarden) wären es sonst Millionen Kandidaten – das fror die Seite
    // „Stoffe“ ein und sprengte den Speicher (#1358). Große Spannen werden gleichmäßig abgetastet, kleine bleiben vollständig.
    const steps = spread + 3;
    const offsets = new Set<number>();
    if (steps <= NEARBY_STEPS) for (let k = 1; k <= steps; k++) offsets.add(k);
    else for (let i = 1; i <= NEARBY_STEPS; i++) offsets.add(Math.round((steps * i) / NEARBY_STEPS));
    for (const k of offsets) {
      push(rat(n + k));
      push(rat(n - k));
    }
    push(rat(n * 10));
    if (n % 10 === 0 && n !== 0) push(rat(n / 10));
    if (n !== 0) push(rat(-n));
  } else {
    tryPush(() => rat(value.n + 1, value.d));
    tryPush(() => rat(value.n - 1, value.d));
    tryPush(() => rat(value.n, value.d + 1));
    if (value.d > 2) tryPush(() => rat(value.n, value.d - 1));
    if (value.n !== 0) tryPush(() => rat(value.d, value.n));
    tryPush(() => mul(value, rat(10)));
    tryPush(() => mul(value, rat(1, 10)));
    tryPush(() => add(value, rat(1, 10)));
    tryPush(() => sub(value, rat(1, 10)));
    tryPush(() => rat(value.n * 2, value.d));
  }
  const seen = new Set([correct]);
  const out: string[] = [];
  const ordered = fallback.length ? [...rng.shuffle(candidates), ...rng.shuffle(fallback)] : rng.shuffle(candidates);
  for (const c of ordered) {
    if (format !== 'prozent' && value.n >= 0 && c.n < 0 && ordered.some((x) => x.n >= 0)) continue;
    let text: string;
    try {
      text = formatRational(c, format);
    } catch (e) {
      // Ein Nachbarwert jenseits der exakt darstellbaren Zahlen (große Geldbeträge) fällt weg.
      if (e instanceof MathError) continue;
      throw e;
    }
    if (seen.has(text)) continue;
    seen.add(text);
    // Größen (#1857): jede Falschantwort trägt die verlangte Einheit
    out.push(unit ? `${text} ${unit}` : text);
    if (out.length >= count) break;
  }
  return out;
}

/*
 * Termumformen Schritt für Schritt (#1972): das Antwort-Werkzeug `umformen(…)`. Das Kind schreibt Zeile für Zeile Umformungen auf; jede Zeile
 * wird gegen die letzte richtige Zeile geprüft (gleichwertig? bei Gleichungen: dieselbe Lösung, und passt die angegebene Umformung „| −3“
 * auf beiden Seiten?). Ein falscher Schritt bleibt markiert mit einem Hinweis stehen, ohne die Lösung zu verraten. Die letzte richtige Zeile in
 * Endform ist die Antwort. Diese Datei liest die Aufgaben, prüft die Zeilen (mit `term.ts`, ohne `eval`) und rechnet die Abgabe; die
 * Oberfläche liegt in `packages/ui/src/answerTools/umformen`.
 *
 *   umformen(zusammenfassen; a; b; c; d; was)   Start a·x + b + c·x + d; Endform k·x + t; `was` 1 = k abgeben, 0 = t.
 *   umformen(klammer; a; b; c; d; was)          Start a(b·x + c) + d; Endform k·x + t mit k = a·b, t = a·c + d.
 *   umformen(gleichung; a; b; c; d)             Start a·x + b = c·x + d; Endform x = Zahl; abgegeben wird die Zahl (ganz oder Bruch).
 */
import { add, eq, formatRational, MathError, mul, rat, ZERO, type Rational } from './rational';
import { equationsEqual, parseTerm, termsEqual, toPoly, type Poly } from './term';

export const REWRITE_WORDS = ['zusammenfassen', 'klammer', 'gleichung'] as const;
export type RewriteMode = (typeof REWRITE_WORDS)[number];
export const REWRITE_ARITY: Readonly<Record<RewriteMode, number>> = { zusammenfassen: 5, klammer: 5, gleichung: 4 };
/** Höchstens so viele Zeilen (auch falsche) stehen auf dem Blatt. */
export const MAX_REWRITE_LINES = 14;

export interface RewriteTask {
  mode: RewriteMode;
  a: number;
  b: number;
  c: number;
  d: number;
  ask: number;
}

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildRewrite(word: string, numbers: readonly number[]): RewriteTask | string {
  if (!(REWRITE_WORDS as readonly string[]).includes(word)) return `Werkzeug umformen: erwartet ${REWRITE_WORDS.join(', ')}, nicht „${word}“.`;
  const mode = word as RewriteMode;
  if (numbers.length !== REWRITE_ARITY[mode]) return `Werkzeug umformen(${mode}; …): genau ${REWRITE_ARITY[mode]} Zahlen erwartet.`;
  if (!numbers.every((n) => Number.isInteger(n))) return 'Werkzeug umformen: nur ganze Zahlen.';
  const [a = 0, b = 0, c = 0, d = 0, ask = 0] = numbers;
  if (mode === 'gleichung') {
    if ([a, b, c, d].some((n) => Math.abs(n) > 30)) return 'Werkzeug umformen(gleichung): Zahlen höchstens 30 (betragsmäßig).';
    if (a === c) return 'Werkzeug umformen(gleichung): Die Zahlen vor x müssen verschieden sein.';
    if (a === 1 && b === 0 && c === 0) return 'Werkzeug umformen(gleichung): Die Gleichung steht schon gelöst da.';
    return { mode, a, b, c, d, ask: 0 };
  }
  if (ask !== 0 && ask !== 1) return `Werkzeug umformen(${mode}): Die letzte Zahl ist 1 (Zahl vor x) oder 0 (Zahl ohne x).`;
  if ([a, b, c, d].some((n) => Math.abs(n) > 30)) return `Werkzeug umformen(${mode}): Zahlen höchstens 30 (betragsmäßig).`;
  if (mode === 'zusammenfassen' && (!a || !c)) return 'Werkzeug umformen(zusammenfassen): Die Zahlen vor x sind ungleich 0.';
  if (mode === 'klammer' && (Math.abs(a) < 2 || !b)) return 'Werkzeug umformen(klammer): a hat mindestens den Betrag 2 und b ist ungleich 0.';
  return { mode, a, b, c, d, ask };
}

const sign = (n: number): string => (n < 0 ? '−' : '+');
const x = (k: number): string => (k === 1 ? 'x' : k === -1 ? '−x' : `${k}x`);
/** Ein Glied nach dem ersten: „ + 3“, „ − x“. */
const next = (n: number, withX: boolean): string => (n === 0 ? '' : ` ${sign(n)} ${withX ? x(Math.abs(n)) : Math.abs(n)}`);

const linear = (k: number, t: number): string => `${x(k)}${next(t, false)}`;

/** Die erste Zeile (Aufgabe) als Text. */
export function rewriteStart(task: RewriteTask): string {
  const { a, b, c, d } = task;
  if (task.mode === 'zusammenfassen') return `${x(a)}${next(b, false)}${next(c, true)}${next(d, false)}`;
  if (task.mode === 'klammer') return `${a}(${linear(b, c)})${next(d, false)}`;
  return `${linear(a, b)} = ${linear(c, d)}`;
}

/** Die Endform k·x + t eines Term-Aufgabe. */
const coefficients = (task: RewriteTask): { k: number; t: number } =>
  task.mode === 'zusammenfassen' ? { k: task.a + task.c, t: task.b + task.d } : { k: task.a * task.b, t: task.a * task.c + task.d };

/** Die Antwort, die das Werkzeug am Ende abgibt. */
export function rewriteResult(task: RewriteTask): string {
  if (task.mode === 'gleichung') return formatRational(rat(task.d - task.b, task.a - task.c));
  const { k, t } = coefficients(task);
  return formatRational(rat(task.ask === 1 ? k : t));
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Zeilen lesen

const prep = (s: string): string => s.replace(/[−–]/g, '-').trim();

function polyOf(text: string): Poly | null {
  try {
    return toPoly(parseTerm(text));
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

/** Nur das Zeichen x als Variable erlaubt. */
const onlyX = (text: string): boolean => !/[A-WYZa-wyz]/.test(text.replace(/sqrt|abs|ln/gi, ''));

const evalPoly = (p: Poly, v: number): number => {
  let sum = 0;
  for (const [key, c] of p) {
    const e = Number(/x(\d+)/.exec(key)?.[1] ?? 0);
    sum += (c.n / c.d) * v ** e;
  }
  return sum;
};

const shown = (n: number): string => String(Math.round(n * 1000) / 1000).replace('.', ',').replace('-', '−');

/** Teilt an Plus und Minus außerhalb von Klammern in Glieder (ohne leere). */
function topTerms(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  const t = prep(text).replace(/\s+/g, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (c === '(') depth++;
    if (c === ')') depth--;
    if ((c === '+' || c === '-') && depth === 0 && cur !== '' && !/[·*×^:/]$/.test(cur)) {
      out.push(cur);
      cur = c === '-' ? '-' : '';
    } else cur += c;
  }
  if (cur) out.push(cur);
  return out.map((s) => s.replace(/^[+-]/, '')).filter(Boolean);
}

const MONOMIAL = /^(?:\d+(?:[.,]\d+)?[·*×]?)?x(?:\^\d+|[²³])?$|^\d+(?:[.,]\d+)?$/;

/** Steht der Term in Endform: keine Klammern, jedes Glied ein einzelnes Monom, keine gleichartigen Glieder doppelt? */
export function isSimplifiedTerm(text: string): boolean {
  const p = polyOf(prep(text));
  if (!p || /[()=]/.test(text)) return false;
  const parts = topTerms(text);
  return parts.length === p.size + (p.size === 0 ? 1 : 0) && parts.every((s) => MONOMIAL.test(s));
}

/** Ist es eine Gleichung `x = Zahl` (oder `Zahl = x`)? Gibt die Zahl zurück. */
export function solvedValue(text: string): Rational | null {
  const sides = prep(text).split('=');
  if (sides.length !== 2) return null;
  const pair = (l: string, r: string): Rational | null => {
    if (l.replace(/\s/g, '') !== 'x') return null;
    const p = polyOf(r);
    if (!p || p.size > 1 || (p.size === 1 && !p.has(''))) return null;
    if (/[()]/.test(r) || !/^[-\d,.\s/]+$/.test(r)) return null;
    return p.get('') ?? ZERO;
  };
  return pair(sides[0]!, sides[1]!) ?? pair(sides[1]!, sides[0]!);
}

/** Die Zeile ist die Endform der Aufgabe? */
export const isRewriteFinal = (task: RewriteTask, text: string): boolean => (task.mode === 'gleichung' ? solvedValue(text) !== null : isSimplifiedTerm(text) && !text.includes('='));

/** Die Zahl, die abgegeben wird, aus der letzten richtigen Zeile (nur wenn `isRewriteFinal`). */
export function rewriteSubmitText(task: RewriteTask, text: string): string {
  if (task.mode === 'gleichung') return formatRational(solvedValue(text) ?? ZERO);
  const p = polyOf(prep(text)) ?? new Map();
  const c = p.get(task.ask === 1 ? 'x1' : '') ?? ZERO;
  return formatRational(c);
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Umformung „| −3“

export interface RewriteOp {
  kind: 'add' | 'mul' | 'div';
  /** Der Operand als Term (bei „− 3“ schon mit Vorzeichen: `-3`). */
  operand: string;
}

/** Liest „−3“, „+2x“, „·2“, „:4“ (auch mit „|“ davor); null, wenn es nicht lesbar ist. */
export function parseRewriteOp(text: string): RewriteOp | null {
  const t = prep(text.replace(/^\s*\|/, ''));
  let m = /^([+-])\s*(.+)$/.exec(t);
  if (m) return polyOf(m[2]!) && onlyX(m[2]!) ? { kind: 'add', operand: `${m[1]}(${m[2]})` } : null;
  m = /^[·*×]\s*(.+)$/.exec(t);
  if (m) return polyOf(m[1]!) ? { kind: 'mul', operand: m[1]! } : null;
  m = /^[:÷/]\s*(.+)$/.exec(t);
  if (m) return polyOf(m[1]!) ? { kind: 'div', operand: m[1]! } : null;
  return null;
}

/** Wendet die Umformung auf eine Seite an (als Text für `termsEqual`). */
function applyOp(side: string, op: RewriteOp): string {
  const s = `(${prep(side)})`;
  return op.kind === 'add' ? `${s}${op.operand}` : op.kind === 'mul' ? `${s}*(${op.operand})` : `${s}/(${op.operand})`;
}

export type StepCheck = { ok: true } | { ok: false; hint: string };

const compact = (s: string): string => prep(s).replace(/\s+/g, '').replace(/[·*×]/g, '*');

/** Prüft eine neue Zeile gegen die letzte richtige Zeile (und die angegebene Umformung bei Gleichungen). */
export function checkRewriteStep(task: RewriteTask, prev: string, line: string, opText = ''): StepCheck {
  const equation = task.mode === 'gleichung';
  const text = prep(line);
  if (!text) return { ok: false, hint: 'Schreibe zuerst eine Zeile.' };
  if (!onlyX(text)) return { ok: false, hint: 'Nutze nur x als Buchstaben.' };
  if (equation) {
    const sides = text.split('=');
    if (sides.length !== 2 || !sides[0]!.trim() || !sides[1]!.trim()) return { ok: false, hint: 'Hier fehlt eine Gleichung mit einem Gleichheitszeichen, z. B. 3x = 6.' };
    const l = polyOf(sides[0]!);
    const r = polyOf(sides[1]!);
    if (!l || !r) return { ok: false, hint: 'Diese Zeile kann ich nicht lesen. Schreibe z. B. 3x + 1 = 7.' };
    if (compact(text) === compact(prev)) return { ok: false, hint: 'Das ist dieselbe Zeile wie davor. Forme sie um.' };
    if (!equationsEqual(prev, text)) return { ok: false, hint: 'Diese Gleichung hat eine andere Lösung als die Zeile davor. Prüfe, ob du links und rechts dasselbe gemacht hast.' };
    if (opText.trim()) {
      const op = parseRewriteOp(opText);
      if (!op) return { ok: false, hint: 'Die Umformung kann ich nicht lesen. Schreibe z. B. −3, +2x, ·2 oder :4.' };
      const [pl, pr] = prep(prev).split('=') as [string, string];
      if (!termsEqual(sides[0]!, applyOp(pl, op)) || !termsEqual(sides[1]!, applyOp(pr, op))) return { ok: false, hint: `Die Umformung „${opText.trim().replace(/^\|\s*/, '')}“ passt nicht zu dieser Zeile. Rechne sie links und rechts nach.` };
    }
    return { ok: true };
  }
  if (text.includes('=')) return { ok: false, hint: 'Hier steht ein Term, keine Gleichung. Lass das Gleichheitszeichen weg.' };
  if (!polyOf(text)) return { ok: false, hint: 'Diese Zeile kann ich nicht lesen. Schreibe z. B. 3x + 4.' };
  if (compact(text) === compact(prev)) return { ok: false, hint: 'Das ist dieselbe Zeile wie davor. Forme sie um.' };
  if (!termsEqual(prev, text)) {
    const p = polyOf(prep(prev));
    const q = polyOf(text);
    for (const v of [2, 3, 5, -1]) {
      const left = p ? evalPoly(p, v) : NaN;
      const right = q ? evalPoly(q, v) : NaN;
      if (Math.abs(left - right) > 1e-9) return { ok: false, hint: `Das stimmt nicht: Für x = ${shown(v)} ergibt die Zeile davor ${shown(left)}, diese Zeile aber ${shown(right)}.` };
    }
    return { ok: false, hint: 'Diese Zeile ist nicht gleichwertig zur Zeile davor.' };
  }
  return { ok: true };
}

/** Ein Hinweis, was noch fehlt, wenn die letzte richtige Zeile noch nicht die Endform ist. */
export function rewriteProgressHint(task: RewriteTask, last: string): string {
  if (task.mode === 'gleichung') return 'Forme weiter um, bis links nur x steht und rechts eine Zahl.';
  if (/[()]/.test(last)) return 'Löse zuerst die Klammer auf (jedes Glied mit dem Faktor malnehmen).';
  return 'Fasse gleichartige Glieder zusammen, bis nur noch ein x-Glied und eine Zahl dastehen.';
}

/** Der Wert eines Terms bei x = v als Bruch (für Tests und Proben). */
export function termValue(text: string, v: number): Rational | null {
  const p = polyOf(prep(text));
  if (!p) return null;
  let sum = ZERO;
  for (const [key, c] of p) {
    const e = Number(/x(\d+)/.exec(key)?.[1] ?? 0);
    sum = add(sum, mul(c, rat(v ** e)));
  }
  return eq(sum, ZERO) ? ZERO : sum;
}

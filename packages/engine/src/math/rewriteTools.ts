/*
 * Termumformen Schritt für Schritt (#1972): das Antwort-Werkzeug `umformen(…)`. Das Kind schreibt Zeile für Zeile Umformungen auf; jede Zeile
 * wird gegen die letzte richtige Zeile geprüft (gleichwertig? bei Gleichungen: dieselbe Lösung, und passt die angegebene Umformung „| −3“
 * auf beiden Seiten?). Ein falscher Schritt bleibt markiert mit einem Hinweis stehen, ohne die Lösung zu verraten. Die letzte richtige Zeile in
 * Endform ist die Antwort. Diese Datei liest die Aufgaben, prüft die Zeilen (mit `term.ts`, ohne `eval`) und rechnet die Abgabe; die
 * Oberfläche liegt in `packages/ui/src/answerTools/umformen`.
 *
 *   umformen(zusammenfassen; a; b; c; d; was)   Start a·x + b + c·x + d; Endform k·x + t; `was` 1 = k abgeben, 0 = t.
 *   umformen(klammer; a; b; c; d; was)          Start a(b·x + c) + d; Endform k·x + t mit k = a·b, t = a·c + d.
 *                                              a darf auch −1 sein („−(x + 3)“), sonst |a| ≥ 2.
 *   umformen(klammerpaar; a; b; c; d; e; f; was) Start a(b·x + c) + d(e·x + f), a und d wie bei `klammer`; Endform k·x + t mit
 *                                              k = a·b + d·e, t = a·c + d·f; `was` 1 = k, 0 = t.
 *   umformen(binom; a; b; was)                 Start (a·x + b)² (a von 1 bis 4, b ≠ 0, auch negativ: zweite binomische Formel); Endform
 *                                              a²·x² + 2ab·x + b²; `was` ist die Hochzahl von x (2, 1 oder 0), deren Zahl abgegeben wird.
 *   umformen(dritte; a; b; was)                Start (a·x + b)(a·x − b), b > 0; Endform a²·x² − b²; `was` ist 2 oder 0.
 *   umformen(gleichung; a; b; c; d)             Start a·x + b = c·x + d; Endform x = Zahl; abgegeben wird die Zahl (ganz oder Bruch).
 * Brüche als Koeffizienten gehen hier nicht (Aufrufe tragen nur ganze Zahlen); die Zeilenprüfung selbst rechnet schon mit Brüchen.
 */
import { add, eq, formatRational, MathError, mul, rat, ZERO, type Rational } from './rational';
import { equationsEqual, parseTerm, termsEqual, toPoly, type Poly } from './term';

export const REWRITE_WORDS = ['zusammenfassen', 'klammer', 'gleichung', 'klammerpaar', 'binom', 'dritte'] as const;
export type RewriteMode = (typeof REWRITE_WORDS)[number];
export const REWRITE_ARITY: Readonly<Record<RewriteMode, number>> = { zusammenfassen: 5, klammer: 5, gleichung: 4, klammerpaar: 7, binom: 3, dritte: 3 };
/** Höchstens so viele Zeilen (auch falsche) stehen auf dem Blatt. */
export const MAX_REWRITE_LINES = 14;

export interface RewriteTask {
  mode: RewriteMode;
  a: number;
  b: number;
  c: number;
  d: number;
  ask: number;
  /** Nur Klammerpaar: das zweite Klammerglied e·x + f. */
  e?: number;
  f?: number;
}

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildRewrite(word: string, numbers: readonly number[]): RewriteTask | string {
  if (!(REWRITE_WORDS as readonly string[]).includes(word)) return `Werkzeug umformen: erwartet ${REWRITE_WORDS.join(', ')}, nicht „${word}“.`;
  const mode = word as RewriteMode;
  if (numbers.length !== REWRITE_ARITY[mode]) return `Werkzeug umformen(${mode}; …): genau ${REWRITE_ARITY[mode]} Zahlen erwartet.`;
  if (!numbers.every((n) => Number.isInteger(n))) return 'Werkzeug umformen: nur ganze Zahlen.';
  if (mode === 'binom' || mode === 'dritte') {
    const [a = 0, b = 0, ask = 0] = numbers;
    if (a < 1 || a > 4) return `Werkzeug umformen(${mode}): a (die Zahl vor x) ist 1 bis 4.`;
    if (!b || Math.abs(b) > 12) return `Werkzeug umformen(${mode}): b ist ungleich 0 und höchstens 12 (betragsmäßig).`;
    if (mode === 'dritte' && b < 0) return 'Werkzeug umformen(dritte): b ist positiv (die Faktoren sind a·x + b und a·x − b).';
    if (mode === 'dritte' ? ask !== 0 && ask !== 2 : ask < 0 || ask > 2) return mode === 'dritte' ? 'Werkzeug umformen(dritte): Die letzte Zahl ist die Hochzahl 2 oder 0 (das Mittelglied fällt weg).' : 'Werkzeug umformen(binom): Die letzte Zahl ist die Hochzahl 2, 1 oder 0.';
    return { mode, a, b, c: 0, d: 0, ask };
  }
  if (mode === 'klammerpaar') {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, ask = 0] = numbers;
    if ([a, b, c, d, e, f].some((n) => Math.abs(n) > 30)) return 'Werkzeug umformen(klammerpaar): Zahlen höchstens 30 (betragsmäßig).';
    if (ask !== 0 && ask !== 1) return 'Werkzeug umformen(klammerpaar): Die letzte Zahl ist 1 (Zahl vor x) oder 0 (Zahl ohne x).';
    if ((a === 0 || a === 1) || (d === 0 || d === 1) || !b || !e) return 'Werkzeug umformen(klammerpaar): Die Faktoren vor den Klammern sind weder 0 noch 1, die Zahlen vor x ungleich 0.';
    return { mode, a, b, c, d, e, f, ask };
  }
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
  if (mode === 'klammer' && ((Math.abs(a) < 2 && a !== -1) || !b)) return 'Werkzeug umformen(klammer): a hat mindestens den Betrag 2 (oder ist −1) und b ist ungleich 0.';
  return { mode, a, b, c, d, ask };
}

const sign = (n: number): string => (n < 0 ? '−' : '+');
const x = (k: number): string => (k === 1 ? 'x' : k === -1 ? '−x' : `${k}x`);
/** Ein Glied nach dem ersten: „ + 3“, „ − x“. */
const next = (n: number, withX: boolean): string => (n === 0 ? '' : ` ${sign(n)} ${withX ? x(Math.abs(n)) : Math.abs(n)}`);

const linear = (k: number, t: number): string => `${x(k)}${next(t, false)}`;
/** Der Faktor vor einer Klammer: „3“, bei −1 nur das Minuszeichen. */
const factor = (a: number): string => (a === -1 ? '−' : String(a));

/** Die erste Zeile (Aufgabe) als Text. */
export function rewriteStart(task: RewriteTask): string {
  const { a, b, c, d } = task;
  if (task.mode === 'zusammenfassen') return `${x(a)}${next(b, false)}${next(c, true)}${next(d, false)}`;
  if (task.mode === 'klammer') return `${factor(a)}(${linear(b, c)})${next(d, false)}`;
  if (task.mode === 'klammerpaar') return `${factor(a)}(${linear(b, c)}) ${sign(d)} ${Math.abs(d) === 1 ? '' : Math.abs(d)}(${linear(task.e!, task.f!)})`;
  if (task.mode === 'binom') return `(${linear(a, b)})²`;
  if (task.mode === 'dritte') return `(${linear(a, b)})(${linear(a, -b)})`;
  return `${linear(a, b)} = ${linear(c, d)}`;
}

/** Die Endform k·x + t eines Term-Aufgabe. */
const coefficients = (task: RewriteTask): { k: number; t: number } =>
  task.mode === 'zusammenfassen' ? { k: task.a + task.c, t: task.b + task.d } : task.mode === 'klammerpaar' ? { k: task.a * task.b + task.d * task.e!, t: task.a * task.c + task.d * task.f! } : { k: task.a * task.b, t: task.a * task.c + task.d };

/** Die Zahl vor x^e der Endform von Binom und dritter Formel. */
const squareCoefficient = (task: RewriteTask, e: number): number => {
  const { a, b } = task;
  if (task.mode === 'binom') return e === 2 ? a * a : e === 1 ? 2 * a * b : b * b;
  return e === 2 ? a * a : e === 1 ? 0 : -b * b;
};

/** Die Antwort, die das Werkzeug am Ende abgibt. */
export function rewriteResult(task: RewriteTask): string {
  if (task.mode === 'gleichung') return formatRational(rat(task.d - task.b, task.a - task.c));
  if (task.mode === 'binom' || task.mode === 'dritte') return formatRational(rat(squareCoefficient(task, task.ask)));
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
  const c = p.get(task.ask === 2 ? 'x2' : task.ask === 1 ? 'x1' : '') ?? ZERO;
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
  if (task.mode === 'binom' || task.mode === 'dritte') return /[()]/.test(last) ? 'Löse die Klammern auf: Jedes Glied der ersten Klammer wird mit jedem Glied der zweiten malgenommen. Die binomische Formel führt schneller ans Ziel.' : 'Fasse gleichartige Glieder zusammen, bis jede Potenz von x nur einmal vorkommt.';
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

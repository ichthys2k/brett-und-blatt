/*
 * Algebra-Werkzeuge (#1779): `waage(a; b; c; d)` und `gerade(m; b)`. Diese Datei liest und prüft die Aufgaben, führt die Umformschritte der Waage
 * aus, rechnet das Ergebnis und schreibt die Hinweise; die Oberflächen liegen in `packages/ui/src/answerTools/waage` und `…/gerade`.
 *
 *   waage(a; b; c; d)   Die Gleichung a·x + b = c·x + d wird durch Umformen auf beiden Seiten gelöst („auf beiden Seiten − 3“, „: 2“ …), bis
 *                       x = Zahl dasteht. a, b, c, d sind ganze Zahlen von −99 bis 99 (auch negativ), a ≠ c, die Gleichung steht noch nicht
 *                       gelöst da. Die Antwort ist die Lösung x (ganz oder Bruch, z. B. „3/2“).
 *   waage(klammer; a; b; c)       Klammer-Gleichung a(x + b) = c (a mit |a| ≥ 2): Das Kind multipliziert zuerst die Klammer aus (eigener Schritt), dann wie oben.
 *   waage(klammer; a; b; c; d)    a(x + b) = c(x + d), a ≠ c, |a|, |c| ≥ 2; beide Klammern löst ein Schritt „Klammer ausmultiplizieren“ auf.
 *   gerade(m; b)       Das Kind setzt zwei Punkte auf die Gerade y = m·x + b im Koordinatengitter (Ganzzahl-Punkte von −5 bis 5 auf beiden
 *                       Achsen). m und b sind ganze Zahlen von −5 bis 5, und mindestens zwei Gitterpunkte der Geraden liegen im Fenster.
 *                       Die Steigung darf ein Bruch sein (`gerade(1/2; 1)`, Gitterpunkte nur dort, wo y ganz ist). Die Antwort, die der Aufruf erwartet, ist die Steigung m: Liegen beide Punkte auf der Geraden, gibt das Werkzeug „m“ ab,
 *                       sonst die Gleichung der gezeichneten Geraden (z. B. „y = 2x + 3“, bei senkrechten „x = 4“) – die gilt nie als richtig.
 */
import { add, div, eq, gcd, formatRational, MathError, mul, neg, rat, sub, ZERO, ONE, type Rational } from './rational';

export const MAX_SCALE_NUMBER = 99;
export const MAX_SCALE_STEPS = 16;
/** Das Koordinatengitter reicht von −LINE_RANGE bis LINE_RANGE auf beiden Achsen. */
export const LINE_RANGE = 5;

// ---------------------------------------------------------------------------------------------------------------------------------------
// Waage

export interface ScaleTask {
  a: number;
  b: number;
  c: number;
  d: number;
  /**
   * Gleichung mit Klammern: `links` = a(x + b) = c, `beide` = a(x + b) = c(x + d). Ohne Angabe gilt a·x + b = c·x + d.
   * Bei `links` ist d ohne Bedeutung (0).
   */
  paren?: 'links' | 'beide';
}

/** Eine Seite: `x`·x + `k` (ausmultipliziert). `paren`: Die Seite steht noch als f(x + k) da; x und k sind schon der ausmultiplizierte Wert. */
export interface ScaleSide {
  x: Rational;
  k: Rational;
  paren?: { f: Rational; k: Rational };
}

export interface ScaleState {
  left: ScaleSide;
  right: ScaleSide;
}

export type ScaleOpKind = 'add' | 'sub' | 'addx' | 'subx' | 'mul' | 'div' | 'neg' | 'swap' | 'expand';
export interface ScaleOp {
  kind: ScaleOpKind;
  /** Die Zahl (bei `neg` und `swap` ohne Bedeutung). */
  n: number;
}

export const SCALE_OP_KINDS: readonly ScaleOpKind[] = ['add', 'sub', 'mul', 'div', 'addx', 'subx', 'neg', 'swap', 'expand'];

/** Das Wort `klammer` im Aufruf: Gleichungen mit Klammern. */
export const SCALE_PAREN_WORD = 'klammer';
const MAX_PAREN_FACTOR = 12;
const MAX_PAREN_INNER = 20;

/** Baut die Aufgabe aus den Zahlen des Aufrufs (`word` = `klammer` bei Klammer-Gleichungen); eine Meldung, wenn sie nicht taugt. */
export function buildScale(numbers: readonly number[], word = ''): ScaleTask | string {
  if (word === SCALE_PAREN_WORD) return buildParenScale(numbers);
  const [a = 0, b = 0, c = 0, d = 0] = numbers;
  if (![a, b, c, d].every((n) => Number.isInteger(n) && Math.abs(n) <= MAX_SCALE_NUMBER)) return `Werkzeug waage: vier ganze Zahlen von −${MAX_SCALE_NUMBER} bis ${MAX_SCALE_NUMBER} erwartet.`;
  if (a === c) return 'Werkzeug waage: Die x-Zahlen a und c müssen verschieden sein (sonst gibt es keine einzelne Lösung).';
  const task = { a, b, c, d };
  if (isSolvedScale(scaleStart(task))) return 'Werkzeug waage: Die Gleichung steht schon gelöst da.';
  return task;
}

function buildParenScale(numbers: readonly number[]): ScaleTask | string {
  if (numbers.length !== 3 && numbers.length !== 4) return 'Werkzeug waage(klammer; …): a, b, c (a(x + b) = c) oder a, b, c, d (a(x + b) = c(x + d)) erwartet.';
  const both = numbers.length === 4;
  const [a = 0, b = 0, c = 0, d = 0] = numbers;
  const factorOk = (n: number) => Number.isInteger(n) && Math.abs(n) >= 2 && Math.abs(n) <= MAX_PAREN_FACTOR;
  const innerOk = (n: number) => Number.isInteger(n) && Math.abs(n) <= MAX_PAREN_INNER;
  if (!factorOk(a) || !innerOk(b)) return `Werkzeug waage(klammer; …): Die Zahl vor der Klammer ist ganz mit Betrag 2 bis ${MAX_PAREN_FACTOR}, die Zahl in der Klammer ganz bis ${MAX_PAREN_INNER}.`;
  if (both) {
    if (!factorOk(c) || !innerOk(d)) return `Werkzeug waage(klammer; …): Auch die zweite Klammer hat einen Faktor mit Betrag 2 bis ${MAX_PAREN_FACTOR} und eine ganze Zahl bis ${MAX_PAREN_INNER}.`;
    if (a === c) return 'Werkzeug waage: Die Faktoren vor den Klammern müssen verschieden sein (sonst gibt es keine einzelne Lösung).';
  } else if (!Number.isInteger(c) || Math.abs(c) > MAX_SCALE_NUMBER) return `Werkzeug waage(klammer; …): Die Zahl rechts ist ganz von −${MAX_SCALE_NUMBER} bis ${MAX_SCALE_NUMBER}.`;
  return both ? { a, b, c, d, paren: 'beide' } : { a, b, c, d: 0, paren: 'links' };
}

const parenSide = (f: number, k: number): ScaleSide => ({ x: rat(f), k: rat(f * k), paren: { f: rat(f), k: rat(k) } });

export function scaleStart(task: ScaleTask): ScaleState {
  if (task.paren === 'links') return { left: parenSide(task.a, task.b), right: { x: ZERO, k: rat(task.c) } };
  if (task.paren === 'beide') return { left: parenSide(task.a, task.b), right: parenSide(task.c, task.d) };
  return { left: { x: rat(task.a), k: rat(task.b) }, right: { x: rat(task.c), k: rat(task.d) } };
}

/** Die Lösung als Bruch. */
export function scaleSolution(task: ScaleTask): Rational {
  const { left, right } = scaleStart(task);
  return div(sub(right.k, left.k), sub(left.x, right.x));
}

/** Die Antwort: die Lösung, ganz oder als Bruch („3/2“, „−4“). */
export const scaleResult = (task: ScaleTask): string => formatRational(scaleSolution(task));

/** Wendet einen Schritt auf beide Seiten an; wirft `MathError`, wenn er nicht geht (Zahlen zu groß, Teilen durch 0). */
export function applyScaleOp(state: ScaleState, op: ScaleOp): ScaleState {
  const open = Boolean(state.left.paren || state.right.paren);
  if (op.kind === 'expand') {
    if (!open) throw new MathError('Hier gibt es keine Klammer');
    const plain = (s: ScaleSide): ScaleSide => ({ x: s.x, k: s.k });
    return { left: plain(state.left), right: plain(state.right) };
  }
  if (open && op.kind !== 'swap') throw new MathError('Löse zuerst die Klammer auf');
  const n = rat(op.n);
  const both = (f: (s: ScaleSide) => ScaleSide): ScaleState => ({ left: f(state.left), right: f(state.right) });
  switch (op.kind) {
    case 'add': return both((s) => ({ x: s.x, k: add(s.k, n) }));
    case 'sub': return both((s) => ({ x: s.x, k: sub(s.k, n) }));
    case 'addx': return both((s) => ({ x: add(s.x, n), k: s.k }));
    case 'subx': return both((s) => ({ x: sub(s.x, n), k: s.k }));
    case 'mul': return both((s) => ({ x: mul(s.x, n), k: mul(s.k, n) }));
    case 'div':
      if (op.n === 0) throw new MathError('Durch 0 kann man nicht teilen');
      return both((s) => ({ x: div(s.x, n), k: div(s.k, n) }));
    case 'neg': return both((s) => ({ x: neg(s.x), k: neg(s.k) }));
    case 'swap': return { left: state.right, right: state.left };
  }
}

/** Steht x = Zahl (oder Zahl = x) da? */
export function isSolvedScale(state: ScaleState): boolean {
  const lone = (s: ScaleSide) => eq(s.x, ONE) && eq(s.k, ZERO);
  const plain = (s: ScaleSide) => eq(s.x, ZERO);
  return (lone(state.left) && plain(state.right)) || (lone(state.right) && plain(state.left));
}

/** Der Wert auf der Zahlenseite einer gelösten Gleichung. */
export const solvedScaleValue = (state: ScaleState): Rational => (eq(state.left.x, ZERO) ? state.left.k : state.right.k);

const text = (r: Rational): string => formatRational(r);
const pos = (r: Rational): string => text({ n: Math.abs(r.n), d: r.d });
const wrap = (r: Rational): string => (r.d === 1 ? pos(r) : `(${pos(r)})`);

/** Eine Seite als Text: „2x + 3“, „−x“, „(3/2)x − 4“, „0“. */
export function formatScaleSide(s: ScaleSide): string {
  if (s.paren) {
    const { f, k } = s.paren;
    const factor = eq(f, rat(-1)) ? '−' : `${f.n < 0 ? '−' : ''}${wrap({ n: Math.abs(f.n), d: f.d })}`;
    return `${factor}(x ${k.n < 0 ? '−' : '+'} ${pos(k)})`;
  }
  const parts: string[] = [];
  if (!eq(s.x, ZERO)) {
    const mag = eq({ n: Math.abs(s.x.n), d: s.x.d }, ONE) ? '' : wrap(s.x);
    parts.push(`${s.x.n < 0 ? '−' : ''}${mag}x`);
  }
  if (!eq(s.k, ZERO) || parts.length === 0) {
    const k = text(s.k);
    parts.push(parts.length === 0 ? k : s.k.n < 0 ? `− ${pos(s.k)}` : `+ ${k}`);
  }
  return parts.join(' ');
}

export const formatScale = (state: ScaleState): string => `${formatScaleSide(state.left)} = ${formatScaleSide(state.right)}`;

/** Kurzschrift eines Schritts für die Zeile daneben: „− 3“, „+ 2x“, „: 2“, „· (−1)“, „Seiten tauschen“. */
export function scaleOpLabel(op: ScaleOp): string {
  switch (op.kind) {
    case 'add': return `+ ${op.n}`;
    case 'sub': return `− ${op.n}`;
    case 'addx': return `+ ${op.n === 1 ? '' : op.n}x`;
    case 'subx': return `− ${op.n === 1 ? '' : op.n}x`;
    case 'mul': return `· ${op.n}`;
    case 'div': return `: ${op.n}`;
    case 'neg': return '· (−1)';
    case 'swap': return 'Seiten tauschen';
    case 'expand': return 'Klammer ausmultiplizieren';
  }
}

/** Der Schritt als Satz (für Screenreader): „Auf beiden Seiten 3 abziehen“. */
export function scaleOpSentence(op: ScaleOp): string {
  const x = op.n === 1 ? 'x' : `${op.n}x`;
  switch (op.kind) {
    case 'add': return `Auf beiden Seiten ${op.n} addieren`;
    case 'sub': return `Auf beiden Seiten ${op.n} abziehen`;
    case 'addx': return `Auf beiden Seiten ${x} addieren`;
    case 'subx': return `Auf beiden Seiten ${x} abziehen`;
    case 'mul': return `Beide Seiten mit ${op.n} malnehmen`;
    case 'div': return `Beide Seiten durch ${op.n} teilen`;
    case 'neg': return 'Beide Seiten mit minus 1 malnehmen';
    case 'swap': return 'Linke und rechte Seite tauschen';
    case 'expand': return 'Die Klammern ausmultiplizieren';
  }
}

/** Ein Hinweis zum Stand: was als Nächstes sinnvoll ist (ohne die Zahl zu verraten). */
export function scaleHint(state: ScaleState): string {
  if (isSolvedScale(state)) return `Fertig: ${formatScale(state)}. Gib die Lösung ab.`;
  if (state.left.paren || state.right.paren) return 'Löse zuerst die Klammer auf: Multipliziere die Zahl vor der Klammer mit x und mit der Zahl in der Klammer („Klammer ausmultiplizieren“).';
  const { left: l, right: r } = state;
  const hasX = (s: ScaleSide) => !eq(s.x, ZERO);
  if (hasX(l) && hasX(r)) return 'Auf beiden Seiten steht x. Bringe die x auf eine Seite: Ziehe auf beiden Seiten ein x-Vielfaches ab.';
  const [xs, ns] = hasX(l) ? [l, r] : [r, l];
  if (!eq(xs.k, ZERO)) return `Neben dem x steht noch ${xs.k.n < 0 ? '−' : '+'} ${pos(xs.k)}. Mache das auf beiden Seiten rückgängig.`;
  if (!eq(xs.x, ONE)) return `Vor dem x steht noch ${text(xs.x)}. Teile beide Seiten durch diese Zahl (bei −1: mal −1 nehmen).`;
  return `Fast: ${formatScale({ left: xs, right: ns })}. Gib die Lösung ab, wenn x allein steht.`;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Gerade

export interface LineTask {
  /** Zähler der Steigung (bei ganzer Steigung die Steigung selbst). */
  m: number;
  b: number;
  /** Nenner der Steigung, nur bei gebrochener Steigung (m/n gekürzt, n ≥ 2). */
  n?: number;
}

/** Der Nenner der Steigung (1 bei ganzer Steigung). */
export const lineDenominator = (task: LineTask): number => task.n ?? 1;
/** Die Steigung als Bruch. */
export const lineSlope = (task: LineTask): Rational => rat(task.m, lineDenominator(task));

export interface GridPoint {
  x: number;
  y: number;
}

/** Gitterpunkte der Geraden im Fenster, von links nach rechts. */
export function linePoints(task: LineTask): GridPoint[] {
  const out: GridPoint[] = [];
  const n = lineDenominator(task);
  for (let x = -LINE_RANGE; x <= LINE_RANGE; x++) {
    if ((task.m * x) % n !== 0) continue; // y ist hier nicht ganz, also kein Gitterpunkt
    const y = (task.m * x) / n + task.b;
    if (Math.abs(y) <= LINE_RANGE) out.push({ x, y });
  }
  return out;
}

/** Höchster Zähler und Nenner einer gebrochenen Steigung. */
const MAX_SLOPE_PART = 9;

/**
 * Baut die Aufgabe aus den Zahlen des Aufrufs (`slopeDenominator` > 1 bei gebrochener Steigung `m/n`); eine Meldung, wenn sie nicht taugt.
 * Eine gebrochene Steigung wird gekürzt; ergibt sich eine ganze Zahl, ist es eine gewöhnliche Aufgabe.
 */
export function buildLine(numbers: readonly number[], slopeDenominator = 1): LineTask | string {
  const [m0 = 0, b = 0] = numbers;
  if (![m0, b, slopeDenominator].every(Number.isInteger) || slopeDenominator < 1) return `Werkzeug gerade: Steigung und Achsenabschnitt sind ganze Zahlen (die Steigung auch ein Bruch).`;
  if (Math.abs(b) > LINE_RANGE) return `Werkzeug gerade: Der Achsenabschnitt ist eine ganze Zahl von −${LINE_RANGE} bis ${LINE_RANGE}.`;
  const g = gcd(m0, slopeDenominator) || 1;
  const m = m0 / g;
  const n = slopeDenominator / g;
  if (n === 1 ? Math.abs(m) > LINE_RANGE : Math.abs(m) > MAX_SLOPE_PART || n > MAX_SLOPE_PART) return n === 1 ? `Werkzeug gerade: Die Steigung ist eine ganze Zahl von −${LINE_RANGE} bis ${LINE_RANGE} oder ein Bruch mit Zähler und Nenner bis ${MAX_SLOPE_PART}.` : `Werkzeug gerade: Zähler und Nenner der Steigung sind höchstens ${MAX_SLOPE_PART}.`;
  const task: LineTask = n === 1 ? { m, b } : { m, b, n };
  if (linePoints(task).length < 2) return 'Werkzeug gerade: Im Gitter liegen weniger als zwei Punkte der Geraden.';
  return task;
}

/** Die Antwort des Aufrufs: die Steigung. */
export const lineResult = (task: LineTask): string => formatRational(lineSlope(task));

export const onLine = (task: LineTask, p: GridPoint): boolean => p.y * lineDenominator(task) === task.m * p.x + task.b * lineDenominator(task);

/** Die Geradengleichung als Text, z. B. „y = 2x + 3“, „y = −x“, „y = 4“. */
export function lineEquationText(m: Rational, b: Rational): string {
  const parts: string[] = [];
  if (!eq(m, ZERO)) {
    const mag = eq({ n: Math.abs(m.n), d: m.d }, ONE) ? '' : wrap(m);
    parts.push(`${m.n < 0 ? '−' : ''}${mag}x`);
  }
  if (!eq(b, ZERO) || parts.length === 0) parts.push(parts.length === 0 ? text(b) : b.n < 0 ? `− ${pos(b)}` : `+ ${text(b)}`);
  return `y = ${parts.join(' ')}`;
}

/** Die Gerade durch zwei verschiedene Punkte als Text; senkrechte als „x = 4“. */
export function lineThrough(p: GridPoint, q: GridPoint): string {
  if (p.x === q.x) return `x = ${text(rat(p.x))}`;
  const m = div(rat(q.y - p.y), rat(q.x - p.x));
  return lineEquationText(m, sub(rat(p.y), mul(m, rat(p.x))));
}

/** Der Text, den das Werkzeug abgibt: die Steigung, wenn beide Punkte auf der Geraden liegen (und verschieden sind), sonst die gezeichnete Gerade. */
export function lineSubmitText(task: LineTask, p: GridPoint, q: GridPoint): string | null {
  if (p.x === q.x && p.y === q.y) return null;
  return onLine(task, p) && onLine(task, q) ? lineResult(task) : lineThrough(p, q);
}

export const lineEquation = (task: LineTask): string => lineEquationText(lineSlope(task), rat(task.b));

const pointText = (p: GridPoint): string => `(${text(rat(p.x))}|${text(rat(p.y))})`;
export { pointText as gridPointText };

/** Hinweis zu einem gesetzten Punkt. */
export function pointHint(task: LineTask, p: GridPoint): string {
  if (onLine(task, p)) return `Der Punkt ${pointText(p)} liegt auf der Geraden.`;
  return `Der Punkt ${pointText(p)} liegt nicht auf der Geraden: Setze x = ${text(rat(p.x))} in ${lineEquation(task)} ein und rechne y aus.`;
}

/** Hinweis zum Stand mit null, einem oder zwei Punkten. */
export function lineHint(task: LineTask, points: readonly GridPoint[]): string {
  if (points.length === 0) return `Setze einen ersten Punkt, der auf der Geraden ${lineEquation(task)} liegt. Der Achsenabschnitt ${task.b === 0 ? 'ist 0: die Gerade geht durch den Ursprung' : `${text(rat(task.b))} ist der Schnittpunkt mit der y-Achse`}.`;
  if (points.length === 1) return `${pointHint(task, points[0]!)} Setze nun den zweiten Punkt.`;
  const [p, q] = points as [GridPoint, GridPoint];
  if (p.x === q.x && p.y === q.y) return 'Die beiden Punkte sind gleich. Wähle einen anderen zweiten Punkt.';
  if (onLine(task, p) && onLine(task, q)) return 'Beide Punkte liegen auf der Geraden. Gib die Antwort ab.';
  return `${!onLine(task, p) ? pointHint(task, p) : pointHint(task, q)} Verschiebe den Punkt oder gib trotzdem ab.`;
}

/** Verschiebt einen Punkt im Fenster um einen Schritt (Steuerkreuz), begrenzt auf das Gitter. */
export function movePoint(p: GridPoint, dx: number, dy: number): GridPoint {
  const clamp = (v: number) => Math.min(LINE_RANGE, Math.max(-LINE_RANGE, v));
  return { x: clamp(p.x + dx), y: clamp(p.y + dy) };
}

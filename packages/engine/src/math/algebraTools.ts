/*
 * Algebra-Werkzeuge (#1779): `waage(a; b; c; d)` und `gerade(m; b)`. Diese Datei liest und prüft die Aufgaben, führt die Umformschritte der Waage
 * aus, rechnet das Ergebnis und schreibt die Hinweise; die Oberflächen liegen in `packages/ui/src/answerTools/waage` und `…/gerade`.
 *
 *   waage(a; b; c; d)   Die Gleichung a·x + b = c·x + d wird durch Umformen auf beiden Seiten gelöst („auf beiden Seiten − 3“, „: 2“ …), bis
 *                       x = Zahl dasteht. a, b, c, d sind ganze Zahlen von −99 bis 99 (auch negativ), a ≠ c, die Gleichung steht noch nicht
 *                       gelöst da. Die Antwort ist die Lösung x (ganz oder Bruch, z. B. „3/2“).
 *   gerade(m; b)       Das Kind setzt zwei Punkte auf die Gerade y = m·x + b im Koordinatengitter (Ganzzahl-Punkte von −5 bis 5 auf beiden
 *                       Achsen). m und b sind ganze Zahlen von −5 bis 5, und mindestens zwei Gitterpunkte der Geraden liegen im Fenster.
 *                       Die Antwort, die der Aufruf erwartet, ist die Steigung m: Liegen beide Punkte auf der Geraden, gibt das Werkzeug „m“ ab,
 *                       sonst die Gleichung der gezeichneten Geraden (z. B. „y = 2x + 3“, bei senkrechten „x = 4“) – die gilt nie als richtig.
 */
import { add, div, eq, formatRational, MathError, mul, neg, rat, sub, ZERO, ONE, type Rational } from './rational';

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
}

/** Eine Seite: `x`·x + `k`. */
export interface ScaleSide {
  x: Rational;
  k: Rational;
}

export interface ScaleState {
  left: ScaleSide;
  right: ScaleSide;
}

export type ScaleOpKind = 'add' | 'sub' | 'addx' | 'subx' | 'mul' | 'div' | 'neg' | 'swap';
export interface ScaleOp {
  kind: ScaleOpKind;
  /** Die Zahl (bei `neg` und `swap` ohne Bedeutung). */
  n: number;
}

export const SCALE_OP_KINDS: readonly ScaleOpKind[] = ['add', 'sub', 'mul', 'div', 'addx', 'subx', 'neg', 'swap'];

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildScale(numbers: readonly number[]): ScaleTask | string {
  const [a = 0, b = 0, c = 0, d = 0] = numbers;
  if (![a, b, c, d].every((n) => Number.isInteger(n) && Math.abs(n) <= MAX_SCALE_NUMBER)) return `Werkzeug waage: vier ganze Zahlen von −${MAX_SCALE_NUMBER} bis ${MAX_SCALE_NUMBER} erwartet.`;
  if (a === c) return 'Werkzeug waage: Die x-Zahlen a und c müssen verschieden sein (sonst gibt es keine einzelne Lösung).';
  const task = { a, b, c, d };
  if (isSolvedScale(scaleStart(task))) return 'Werkzeug waage: Die Gleichung steht schon gelöst da.';
  return task;
}

export const scaleStart = (task: ScaleTask): ScaleState => ({ left: { x: rat(task.a), k: rat(task.b) }, right: { x: rat(task.c), k: rat(task.d) } });

/** Die Lösung als Bruch. */
export const scaleSolution = (task: ScaleTask): Rational => div(sub(rat(task.d), rat(task.b)), sub(rat(task.a), rat(task.c)));

/** Die Antwort: die Lösung, ganz oder als Bruch („3/2“, „−4“). */
export const scaleResult = (task: ScaleTask): string => formatRational(scaleSolution(task));

/** Wendet einen Schritt auf beide Seiten an; wirft `MathError`, wenn er nicht geht (Zahlen zu groß, Teilen durch 0). */
export function applyScaleOp(state: ScaleState, op: ScaleOp): ScaleState {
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
  }
}

/** Ein Hinweis zum Stand: was als Nächstes sinnvoll ist (ohne die Zahl zu verraten). */
export function scaleHint(state: ScaleState): string {
  if (isSolvedScale(state)) return `Fertig: ${formatScale(state)}. Gib die Lösung ab.`;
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
  m: number;
  b: number;
}

export interface GridPoint {
  x: number;
  y: number;
}

/** Gitterpunkte der Geraden im Fenster, von links nach rechts. */
export function linePoints(task: LineTask): GridPoint[] {
  const out: GridPoint[] = [];
  for (let x = -LINE_RANGE; x <= LINE_RANGE; x++) {
    const y = task.m * x + task.b;
    if (Math.abs(y) <= LINE_RANGE) out.push({ x, y });
  }
  return out;
}

/** Baut die Aufgabe aus den Zahlen des Aufrufs; eine Meldung, wenn sie nicht taugt. */
export function buildLine(numbers: readonly number[]): LineTask | string {
  const [m = 0, b = 0] = numbers;
  if (![m, b].every((n) => Number.isInteger(n) && Math.abs(n) <= LINE_RANGE)) return `Werkzeug gerade: Steigung und Achsenabschnitt sind ganze Zahlen von −${LINE_RANGE} bis ${LINE_RANGE}.`;
  const task = { m, b };
  if (linePoints(task).length < 2) return 'Werkzeug gerade: Im Gitter liegen weniger als zwei Punkte der Geraden.';
  return task;
}

/** Die Antwort des Aufrufs: die Steigung. */
export const lineResult = (task: LineTask): string => formatRational(rat(task.m));

export const onLine = (task: LineTask, p: GridPoint): boolean => p.y === task.m * p.x + task.b;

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

export const lineEquation = (task: LineTask): string => lineEquationText(rat(task.m), rat(task.b));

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

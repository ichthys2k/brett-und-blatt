/*
 * Parabel zeichnen (#1902, E3): `parabel(a; d; e)` – das Kind setzt Scheitel und einen weiteren Punkt auf die Parabel y = a·(x − d)² + e
 * im Koordinatengitter (−5 bis 5). Die Antwort des Aufrufs ist der Formfaktor a; setzt das Kind andere Punkte, gibt das Werkzeug die
 * Gleichung der gezeichneten Parabel ab (gleicher Weg wie beim Geradenwerkzeug). Nur ganze Zahlen: a von −3 bis 3 ohne 0, Scheitel (d|e) im Gitter.
 */
import { formatRational, rat, type Rational } from './rational';
import { LINE_RANGE, type GridPoint } from './algebraTools';

export interface ParabolaTask {
  a: number;
  d: number;
  e: number;
}

const MAX_A = 3;
const minus = (n: number): string => (n < 0 ? '−' : '');

/** Die Gleichung als Text, z. B. „y = 2(x − 1)² + 3“, „y = −x²“, „y = (x + 2)²“. */
export function parabolaEquationText(a: Rational, d: number, e: number): string {
  const coef = a.n === a.d ? '' : a.n === -a.d ? '−' : a.d === 1 ? formatRational(a) : `(${formatRational(a)})`;
  const base = d === 0 ? 'x²' : `(x ${d > 0 ? '−' : '+'} ${Math.abs(d)})²`;
  const tail = e === 0 ? '' : ` ${e > 0 ? '+' : '−'} ${Math.abs(e)}`;
  return `y = ${coef}${base}${tail}`;
}

export const parabolaEquation = (t: ParabolaTask): string => parabolaEquationText(rat(t.a), t.d, t.e);

/** y-Wert der Parabel an der Stelle x. */
export const parabolaAt = (t: ParabolaTask, x: number): number => t.a * (x - t.d) ** 2 + t.e;

/** Gitterpunkte der Parabel im Fenster (ohne den Scheitel), von links nach rechts. */
export function parabolaPoints(t: ParabolaTask): GridPoint[] {
  const out: GridPoint[] = [];
  for (let x = -LINE_RANGE; x <= LINE_RANGE; x++) {
    const y = parabolaAt(t, x);
    if (Math.abs(y) <= LINE_RANGE && x !== t.d) out.push({ x, y });
  }
  return out;
}

export function buildParabola(numbers: readonly number[]): ParabolaTask | string {
  const [a = 0, d = 0, e = 0] = numbers;
  if (![a, d, e].every(Number.isInteger)) return 'Werkzeug parabel: a, d und e sind ganze Zahlen.';
  if (a === 0 || Math.abs(a) > MAX_A) return `Werkzeug parabel: a ist eine ganze Zahl von −${MAX_A} bis ${MAX_A}, aber nicht 0.`;
  if (Math.abs(d) > LINE_RANGE || Math.abs(e) > LINE_RANGE) return `Werkzeug parabel: Der Scheitel (d|e) liegt im Gitter von −${LINE_RANGE} bis ${LINE_RANGE}.`;
  const task: ParabolaTask = { a, d, e };
  if (parabolaPoints(task).length < 1) return 'Werkzeug parabel: Im Gitter liegt außer dem Scheitel kein Punkt der Parabel.';
  return task;
}

/** Die Antwort des Aufrufs: der Formfaktor a. */
export const parabolaResult = (t: ParabolaTask): string => formatRational(rat(t.a));

export const onParabola = (t: ParabolaTask, p: GridPoint): boolean => p.y === parabolaAt(t, p.x);
export const isVertex = (t: ParabolaTask, p: GridPoint): boolean => p.x === t.d && p.y === t.e;

/** Die Parabel mit Scheitel `s` durch den Punkt `p` als Text; senkrecht übereinander gibt es keine, dann „x = …“. */
export function parabolaThrough(s: GridPoint, p: GridPoint): string {
  if (s.x === p.x) return `x = ${s.x < 0 ? '−' : ''}${Math.abs(s.x)}`;
  return parabolaEquationText(rat(p.y - s.y, (p.x - s.x) ** 2), s.x, s.y);
}

/** Der Text, den das Werkzeug abgibt: a, wenn Scheitel und Punkt stimmen (und verschieden sind), sonst die gezeichnete Parabel. Der erste Punkt ist der Scheitel. */
export function parabolaSubmitText(t: ParabolaTask, vertex: GridPoint, p: GridPoint): string | null {
  if (vertex.x === p.x && vertex.y === p.y) return null;
  return isVertex(t, vertex) && onParabola(t, p) && p.x !== vertex.x ? parabolaResult(t) : parabolaThrough(vertex, p);
}

const at = (p: GridPoint): string => `(${minus(p.x)}${Math.abs(p.x)}|${minus(p.y)}${Math.abs(p.y)})`;

/** Hinweis zum Stand mit null, einem oder zwei Punkten (A = Scheitel, B = Punkt). */
export function parabolaHint(t: ParabolaTask, points: readonly GridPoint[]): string {
  if (points.length === 0) return `Setze zuerst den Scheitel A der Parabel ${parabolaEquation(t)}. Er steht in der Klammer und am Ende: (d|e).`;
  const [v, p] = points as [GridPoint, GridPoint | undefined];
  if (!isVertex(t, v)) return `Der Scheitel ${at(v)} stimmt noch nicht. In y = a(x − d)² + e liegt er bei x = d und y = e.`;
  if (!p) return `Der Scheitel ${at(v)} stimmt. Setze nun einen zweiten Punkt B der Parabel: Setze x in ${parabolaEquation(t)} ein und rechne y aus.`;
  if (v.x === p.x && v.y === p.y) return 'Die beiden Punkte sind gleich. Wähle einen anderen zweiten Punkt.';
  if (onParabola(t, p) && p.x !== v.x) return 'Scheitel und Punkt liegen auf der Parabel. Gib die Antwort ab.';
  return `Der Punkt ${at(p)} liegt nicht auf der Parabel: Setze x = ${minus(p.x)}${Math.abs(p.x)} in ${parabolaEquation(t)} ein und rechne y aus.`;
}

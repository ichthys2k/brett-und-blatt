/*
 * Kurven mit Scheitel zeichnen (#1902, E3): `parabel(a; d; e)`, `betrag(a; d; e)` und `wurzel(a; d; e)` – das Kind setzt den Scheitel (bei der
 * Betragsfunktion die Spitze, bei der Wurzelfunktion den Anfangspunkt) und einen weiteren Punkt auf die Kurve y = a·(x − d)² + e,
 * y = a·|x − d| + e bzw. y = a·√(x − d) + e im Koordinatengitter (−5 bis 5). Die Antwort des Aufrufs ist der Formfaktor a; setzt das Kind
 * andere Punkte, gibt das Werkzeug die Gleichung der gezeichneten Kurve ab (gleicher Weg wie beim Geradenwerkzeug). Nur ganze Zahlen:
 * a von −3 bis 3 ohne 0, Scheitel (d|e) im Gitter.
 */
import { formatRational, rat, type Rational } from './rational';
import { LINE_RANGE, type GridPoint } from './algebraTools';

export type CurveShape = 'parabel' | 'betrag' | 'wurzel';

export interface ParabolaTask {
  a: number;
  d: number;
  e: number;
  /** Art der Kurve; fehlt sie, ist es die Parabel. */
  shape?: CurveShape;
}

const shapeOf = (t: { shape?: CurveShape }): CurveShape => t.shape ?? 'parabel';

/** Wörter je Kurvenart für Gleichung und Hinweise. */
const WORDING: Record<CurveShape, { name: string; vertex: string; term: string }> = {
  parabel: { name: 'Parabel', vertex: 'Scheitel', term: 'y = a(x − d)² + e' },
  betrag: { name: 'Betragsfunktion', vertex: 'Spitze', term: 'y = a|x − d| + e' },
  wurzel: { name: 'Wurzelfunktion', vertex: 'Anfangspunkt', term: 'y = a√(x − d) + e' },
};
export const curveWording = (shape: CurveShape | undefined) => WORDING[shape ?? 'parabel'];

const MAX_A = 3;
const minus = (n: number): string => (n < 0 ? '−' : '');

/** Die Gleichung als Text, z. B. „y = 2(x − 1)² + 3“, „y = −x²“, „y = (x + 2)²“. */
export function parabolaEquationText(a: Rational, d: number, e: number, shape: CurveShape = 'parabel'): string {
  const coef = a.n === a.d ? '' : a.n === -a.d ? '−' : a.d === 1 ? formatRational(a) : `(${formatRational(a)})`;
  const inner = d === 0 ? 'x' : `x ${d > 0 ? '−' : '+'} ${Math.abs(d)}`;
  const base = shape === 'betrag' ? `|${inner}|` : shape === 'wurzel' ? `√${d === 0 ? 'x' : `(${inner})`}` : d === 0 ? 'x²' : `(${inner})²`;
  const tail = e === 0 ? '' : ` ${e > 0 ? '+' : '−'} ${Math.abs(e)}`;
  return `y = ${coef}${base}${tail}`;
}

export const parabolaEquation = (t: ParabolaTask): string => parabolaEquationText(rat(t.a), t.d, t.e, shapeOf(t));

/** y-Wert der Kurve an der Stelle x (NaN, wo die Wurzelfunktion nicht erklärt ist). */
export function parabolaAt(t: ParabolaTask, x: number): number {
  const shape = shapeOf(t);
  if (shape === 'betrag') return t.a * Math.abs(x - t.d) + t.e;
  if (shape === 'wurzel') return x < t.d ? NaN : t.a * Math.sqrt(x - t.d) + t.e;
  return t.a * (x - t.d) ** 2 + t.e;
}

/** Gitterpunkte der Parabel im Fenster (ohne den Scheitel), von links nach rechts. */
export function parabolaPoints(t: ParabolaTask): GridPoint[] {
  const out: GridPoint[] = [];
  for (let x = -LINE_RANGE; x <= LINE_RANGE; x++) {
    const y = parabolaAt(t, x);
    if (Number.isInteger(y) && Math.abs(y) <= LINE_RANGE && x !== t.d) out.push({ x, y });
  }
  return out;
}

export function buildParabola(numbers: readonly number[], shape: CurveShape = 'parabel'): ParabolaTask | string {
  const [a = 0, d = 0, e = 0] = numbers;
  if (![a, d, e].every(Number.isInteger)) return `Werkzeug ${shape}: a, d und e sind ganze Zahlen.`;
  if (a === 0 || Math.abs(a) > MAX_A) return `Werkzeug ${shape}: a ist eine ganze Zahl von −${MAX_A} bis ${MAX_A}, aber nicht 0.`;
  if (Math.abs(d) > LINE_RANGE || Math.abs(e) > LINE_RANGE) return `Werkzeug ${shape}: Der ${WORDING[shape].vertex} (d|e) liegt im Gitter von −${LINE_RANGE} bis ${LINE_RANGE}.`;
  const task: ParabolaTask = { a, d, e, ...(shape === 'parabel' ? {} : { shape }) };
  if (parabolaPoints(task).length < 1) return `Werkzeug ${shape}: Im Gitter liegt außer dem ${WORDING[shape].vertex} kein Punkt der Kurve.`;
  return task;
}

/** Die Antwort des Aufrufs: der Formfaktor a. */
export const parabolaResult = (t: ParabolaTask): string => formatRational(rat(t.a));

export const onParabola = (t: ParabolaTask, p: GridPoint): boolean => p.y === parabolaAt(t, p.x);
export const isVertex = (t: ParabolaTask, p: GridPoint): boolean => p.x === t.d && p.y === t.e;

/** Die Kurve mit Scheitel `s` durch den Punkt `p` als Text; senkrecht übereinander gibt es keine, dann „x = …“. */
export function parabolaThrough(s: GridPoint, p: GridPoint, shape: CurveShape = 'parabel'): string {
  if (s.x === p.x) return `x = ${s.x < 0 ? '−' : ''}${Math.abs(s.x)}`;
  const dx = p.x - s.x;
  if (shape === 'betrag') return parabolaEquationText(rat(p.y - s.y, Math.abs(dx)), s.x, s.y, 'betrag');
  if (shape === 'wurzel') {
    if (dx < 0) return 'keine Wurzelfunktion: Der Punkt liegt links vom Anfangspunkt';
    const root = Math.round(Math.sqrt(dx));
    return root * root === dx ? parabolaEquationText(rat(p.y - s.y, root), s.x, s.y, 'wurzel') : `Wurzelfunktion mit a = ${p.y - s.y}/√${dx}`;
  }
  return parabolaEquationText(rat(p.y - s.y, dx ** 2), s.x, s.y);
}

/** Der Text, den das Werkzeug abgibt: a, wenn Scheitel und Punkt stimmen (und verschieden sind), sonst die gezeichnete Parabel. Der erste Punkt ist der Scheitel. */
export function parabolaSubmitText(t: ParabolaTask, vertex: GridPoint, p: GridPoint): string | null {
  if (vertex.x === p.x && vertex.y === p.y) return null;
  return isVertex(t, vertex) && onParabola(t, p) && p.x !== vertex.x ? parabolaResult(t) : parabolaThrough(vertex, p, shapeOf(t));
}

const at = (p: GridPoint): string => `(${minus(p.x)}${Math.abs(p.x)}|${minus(p.y)}${Math.abs(p.y)})`;

/** Hinweis zum Stand mit null, einem oder zwei Punkten (A = Scheitel, B = Punkt). */
export function parabolaHint(t: ParabolaTask, points: readonly GridPoint[]): string {
  const w = WORDING[shapeOf(t)];
  if (points.length === 0) return `Setze zuerst den ${w.vertex} A der ${w.name} ${parabolaEquation(t)}. Er steht in der Klammer und am Ende: (d|e).`;
  const [v, p] = points as [GridPoint, GridPoint | undefined];
  if (!isVertex(t, v)) return `Der ${w.vertex} ${at(v)} stimmt noch nicht. In ${w.term} liegt er bei x = d und y = e.`;
  if (!p) return `Der ${w.vertex} ${at(v)} stimmt. Setze nun einen zweiten Punkt B der ${w.name}: Setze x in ${parabolaEquation(t)} ein und rechne y aus.`;
  if (v.x === p.x && v.y === p.y) return 'Die beiden Punkte sind gleich. Wähle einen anderen zweiten Punkt.';
  if (onParabola(t, p) && p.x !== v.x) return `${w.vertex} und Punkt liegen auf der ${w.name}. Gib die Antwort ab.`;
  return `Der Punkt ${at(p)} liegt nicht auf der ${w.name}: Setze x = ${minus(p.x)}${Math.abs(p.x)} in ${parabolaEquation(t)} ein und rechne y aus.`;
}

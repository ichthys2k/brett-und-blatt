/*
 * Schrägbild auf Karopapier: 1 cm sind zwei Kästchen; nach hinten geht es je Zentimeter eine Kästchendiagonale
 * nach rechts oben. Linien werden in kleinste Gitterstücke zerlegt, damit eine Kante auch in zwei Zügen gezeichnet
 * werden darf. Rein, ohne DOM. y wächst nach unten.
 */
import type { Rng } from '@brett-und-blatt/engine';
import type { Level } from './faltAufgaben';

export type Point = readonly [number, number];
export interface Line {
  from: Point;
  to: Point;
  dashed: boolean;
}
export type Dims = readonly [number, number, number];

/** Größe des Zeichenfelds in Kästchen. */
export const SHEET = { cols: 16, rows: 12 } as const;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Kleinste Gitterstücke einer Linie als Kennungen. */
export function unitsOf({ from, to }: Line): string[] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const steps = gcd(Math.abs(dx), Math.abs(dy));
  return Array.from({ length: steps }, (_, i) => {
    const p = `${from[0] + (dx / steps) * i},${from[1] + (dy / steps) * i}`;
    const q = `${from[0] + (dx / steps) * (i + 1)},${from[1] + (dy / steps) * (i + 1)}`;
    return p < q ? `${p}|${q}` : `${q}|${p}`;
  });
}

/** Die zwölf Kanten eines Quaders; `back` ist der Versatz der hinteren Fläche in Kästchen. Gestrichelt ist, was an der verdeckten Ecke hängt. */
export function boxLines(width: number, height: number, back: Point, origin: Point = [0, 0]): Line[] {
  const front: Point[] = [
    [0, 0],
    [width, 0],
    [width, -height],
    [0, -height],
  ];
  const at = (p: Point, deep: boolean): Point => [origin[0] + p[0] + (deep ? back[0] : 0), origin[1] + p[1] + (deep ? back[1] : 0)];
  // Verdeckt ist die hintere Ecke, die innerhalb der Vorderfläche liegt: unten auf der Seite, von der man nicht schaut.
  const hidden = back[0] >= 0 ? 0 : 1;
  return [0, 1, 2, 3].flatMap((i) => {
    const j = (i + 1) % 4;
    return [
      { from: at(front[i]!, false), to: at(front[j]!, false), dashed: false },
      { from: at(front[i]!, true), to: at(front[j]!, true), dashed: i === hidden || j === hidden },
      { from: at(front[i]!, false), to: at(front[i]!, true), dashed: i === hidden },
    ];
  });
}

/** Schrägbild eines Quaders mit a (Breite), b (Höhe) und c (Tiefe) in cm, links oben auf dem Blatt ausgerichtet. */
export function cuboidLines([a, b, c]: Dims): Line[] {
  return boxLines(2 * a, 2 * b, [c, -c], [0, 2 * b + c]);
}

/** Gitterstücke mit ihrer Art; sichtbar gewinnt, wenn sich zwei Linien decken. */
export function pieces(lines: readonly Line[]): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const line of lines) for (const unit of unitsOf(line)) map.set(unit, (map.get(unit) ?? true) && line.dashed);
  return map;
}

/** Schiebt Linien so, dass links oben (0, 0) ist. */
export function normalizeLines(lines: readonly Line[]): Line[] {
  if (!lines.length) return [];
  const xs = lines.flatMap((l) => [l.from[0], l.to[0]]);
  const ys = lines.flatMap((l) => [l.from[1], l.to[1]]);
  const mx = Math.min(...xs);
  const my = Math.min(...ys);
  const move = (p: Point): Point => [p[0] - mx, p[1] - my];
  return lines.map((l) => ({ from: move(l.from), to: move(l.to), dashed: l.dashed }));
}

export interface DrawingCheck {
  missing: number;
  extra: number;
  /** Stücke mit falscher Art (durchgezogen statt gestrichelt oder umgekehrt). */
  style: number;
  ok: boolean;
}

/** Vergleicht eine Zeichnung mit dem Soll; `anywhere`: Die Lage auf dem Blatt ist egal. */
export function checkDrawing(drawn: readonly Line[], wanted: readonly Line[], anywhere = false): DrawingCheck {
  const have = pieces(anywhere ? normalizeLines(drawn) : drawn);
  const want = pieces(anywhere ? normalizeLines(wanted) : wanted);
  let missing = 0;
  let style = 0;
  for (const [unit, dashed] of want) {
    if (!have.has(unit)) missing++;
    else if (have.get(unit) !== dashed) style++;
  }
  const extra = [...have.keys()].filter((unit) => !want.has(unit)).length;
  return { missing, extra, style, ok: missing === 0 && extra === 0 && style === 0 };
}

/** Maße, die aufs Blatt passen und bei denen sich keine Kanten überdecken. */
export function sketchDims(rng: Rng, level: Level): Dims {
  const all: Dims[] = [];
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 4; b++)
      for (let c = 2; c <= 5; c++) {
        if (2 * a + c > SHEET.cols || 2 * b + c > SHEET.rows) continue;
        if (level === 'leicht' && (c % 2 !== 0 || a > 4 || b > 3)) continue;
        const lines = cuboidLines([a, b, c]);
        if (pieces(lines).size !== lines.reduce((sum, l) => sum + unitsOf(l).length, 0)) continue;
        all.push([a, b, c]);
      }
  return rng.pick(all);
}

/** Vorgegebene Kanten zum Ergänzen: leicht die Vorderfläche und eine Tiefenkante, schwer nur die drei Kanten einer Ecke. */
export function givenLines(dims: Dims, level: Level): Line[] {
  const all = cuboidLines(dims);
  if (level === 'schwer') return [all[0]!, all[2]!, all[9]!];
  return [all[0]!, all[2]!, all[3]!, all[6]!, all[9]!];
}

export type Rule = 'ok' | 'dashed' | 'half' | 'direction' | 'angle';
export const RULES: readonly { id: Exclude<Rule, 'ok'>; label: string }[] = [
  { id: 'half', label: 'Die hinteren Kanten sind nicht verkürzt' },
  { id: 'direction', label: 'Sie laufen nicht nach rechts oben' },
  { id: 'angle', label: 'Sie laufen nicht im Winkel von 45°' },
  { id: 'dashed', label: 'Verdeckte Kanten sind nicht gestrichelt' },
];

/** Ein Würfel mit 3 cm Kante, bei dem genau eine Regel verletzt ist (`ok`: keine). */
export function ruleDrawing(rule: Rule): Line[] {
  const back: Point = rule === 'half' ? [6, -6] : rule === 'direction' ? [-3, -3] : rule === 'angle' ? [4, -2] : [3, -3];
  const lines = boxLines(6, 6, back, [0, 0]);
  return normalizeLines(rule === 'dashed' ? lines.map((l) => ({ ...l, dashed: false })) : lines);
}

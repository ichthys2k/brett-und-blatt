/*
 * Lernmodule zu Körpern (`#/module`): der angemalte Würfel und die n-Eck-Tabelle. Nur Rechnen und Geometrie.
 */
import type { Rng } from '@brett-und-blatt/engine';

/* ---------- Angemalter Würfel ---------- */

/** So viele Flächen eines kleinen Würfels können bemalt sein (bei Kantenlänge ab 2). */
export type PaintKind = 3 | 2 | 1 | 0;
export const PAINT_KINDS: readonly PaintKind[] = [3, 2, 1, 0];

export function paintedFaces(n: number, x: number, y: number, z: number): PaintKind {
  return [x, y, z].filter((v) => v === 0 || v === n - 1).length as PaintKind;
}

export function paintedCount(n: number, kind: PaintKind): number {
  const inner = n - 2;
  return kind === 3 ? 8 : kind === 2 ? 12 * inner : kind === 1 ? 6 * inner ** 2 : inner ** 3;
}

export const PAINT_RULES: Record<PaintKind, string> = { 3: '8', 2: '12 · (n − 2)', 1: '6 · (n − 2)²', 0: '(n − 2)³' };
export const PAINT_RULE_OPTIONS: readonly string[] = [...PAINT_KINDS.map((k) => PAINT_RULES[k]), '12 · n', '6 · n²'];

/** Richtige Zahl und vier Zahlen aus typischen Denkfehlern, aufsteigend. */
export function paintOptions(rng: Rng, n: number, kind: PaintKind): number[] {
  const right = paintedCount(n, kind);
  const inner = n - 2;
  const wrong = [...new Set([4, 6, 8, 12, 12 * inner, 12 * n, 6 * inner, 6 * inner ** 2, 6 * n * n, inner ** 2, inner ** 3, n ** 3])].filter((v) => v !== right);
  return [right, ...rng.shuffle(wrong).slice(0, 4)].sort((a, b) => a - b);
}

export function paintHint(n: number, kind: PaintKind, chosen: number): string {
  if (chosen === 6 * n * n) return 'Das ist die Zahl aller bemalten Quadrate. Gefragt ist die Zahl der kleinen Würfel.';
  if (chosen === n ** 3 && kind !== 0) return 'So viele kleine Würfel sind es insgesamt. Gefragt ist nur eine Sorte.';
  if (kind === 2 && chosen === 12 * n) return 'Zähle an einer Kante nach: Die beiden Würfel an den Enden sind Eckwürfel.';
  return {
    3: 'Drei bemalte Flächen haben nur Würfel, die an einer Ecke sitzen. Wie viele Ecken hat ein Würfel?',
    2: 'Diese Würfel liegen auf den Kanten, aber nicht an den Ecken. Wie viele sind es an einer Kante, und wie viele Kanten gibt es?',
    1: 'Diese Würfel liegen mitten auf einer Seitenfläche. Zähle erst eine Fläche ohne ihren Rand, dann alle sechs.',
    0: 'Diese Würfel stecken innen. Nimm rundherum eine Schicht weg: Wie groß ist der Würfel, der übrig bleibt?',
  }[kind];
}

/* ---------- n-Eck-Tabelle ---------- */

export type BodyShape = 'Prisma' | 'Pyramide';
export type Column = 'Ecken' | 'Kanten' | 'Flächen';
export const COLUMNS: readonly Column[] = ['Ecken', 'Kanten', 'Flächen'];
export const ROWS: readonly number[] = [3, 4, 5, 6, 10, 20];
export const RULE_OPTIONS: readonly string[] = ['n', 'n + 1', 'n + 2', '2 · n', '3 · n'];

const RULES: Record<BodyShape, Record<Column, string>> = {
  Prisma: { Ecken: '2 · n', Kanten: '3 · n', Flächen: 'n + 2' },
  Pyramide: { Ecken: 'n + 1', Kanten: '2 · n', Flächen: 'n + 1' },
};

export const ruleOf = (shape: BodyShape, column: Column) => RULES[shape][column];

export function applyRule(rule: string, n: number): number {
  return { n, 'n + 1': n + 1, 'n + 2': n + 2, '2 · n': 2 * n, '3 · n': 3 * n }[rule]!;
}

export const countOf = (shape: BodyShape, column: Column, n: number) => applyRule(ruleOf(shape, column), n);

/** Richtige Zahl und die Werte der anderen Regeln, aufsteigend. */
export function countOptions(n: number): number[] {
  return RULE_OPTIONS.map((r) => applyRule(r, n));
}

export function countHint(shape: BodyShape, column: Column): string {
  const prisma = shape === 'Prisma';
  return {
    Ecken: prisma ? 'Ein Prisma hat unten und oben ein n-Eck. Zähle die Ecken beider Flächen.' : 'Zähle die Ecken der Grundfläche und vergiss die Spitze nicht.',
    Kanten: prisma ? 'Zähle nacheinander: Kanten unten, Kanten oben und die Kanten dazwischen.' : 'Zähle die Kanten der Grundfläche und die Kanten, die zur Spitze laufen.',
    Flächen: prisma ? 'Zähle die Seitenflächen und dann Grundfläche und Deckfläche.' : 'Zähle die Dreiecke an der Seite und dann die Grundfläche.',
  }[column];
}

export interface Line {
  from: readonly [number, number];
  to: readonly [number, number];
  hidden: boolean;
}

/** Schrägbild: Grundfläche als regelmäßiges n-Eck, von vorne und etwas von oben gesehen. */
export function bodyDrawing(shape: BodyShape, n: number): { lines: Line[]; corners: { at: [number, number]; hidden: boolean }[] } {
  const height = 1.6;
  const tilt = 0.4;
  const step = (2 * Math.PI) / n;
  const at = (i: number, y: number): [number, number] => {
    const a = (i + 0.3) * step;
    return [Math.cos(a), tilt * Math.sin(a) - y];
  };
  // Seitenfläche i liegt zwischen den Ecken i und i + 1.
  const front = Array.from({ length: n }, (_, i) => {
    const facing = Math.sin((i + 0.8) * step);
    return shape === 'Prisma' ? facing > 0 : height * facing + tilt * Math.cos(step / 2) > 0;
  });
  const apex: [number, number] = [0, -height];
  const lines: Line[] = [];
  const corners: { at: [number, number]; hidden: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const side = front[i]! || front[(i + n - 1) % n]!;
    lines.push({ from: at(i, 0), to: at(i + 1, 0), hidden: !front[i] });
    corners.push({ at: at(i, 0), hidden: !side });
    if (shape === 'Prisma') {
      lines.push({ from: at(i, height), to: at(i + 1, height), hidden: false });
      lines.push({ from: at(i, 0), to: at(i, height), hidden: !side });
      corners.push({ at: at(i, height), hidden: false });
    } else lines.push({ from: at(i, 0), to: apex, hidden: !side });
  }
  if (shape === 'Pyramide') corners.push({ at: apex, hidden: false });
  return { lines, corners };
}

/*
 * Funktionsplotter fürs Vorführen (#2247): liest einen Term wie „a·x² + b·x + c“ mit dem Ausdrucksleser der Aufgabenvorlagen und rechnet
 * ihn mit Gleitkommazahlen (zum Zeichnen reicht das; die exakte Bruchrechnung von `evalExpr` wäre dafür zu eng). Dazu kommen sin, cos,
 * tan, exp und ln sowie die Schreibweisen aus dem Unterricht: „y = …“, „2x“, „ax²“, „π“. Reine Logik ohne Browser, kein `eval`.
 */
import { parseExpr, type Expr } from './expr';
import { MathError } from './rational';

export const PLOT_PARAMS = ['a', 'b', 'c'] as const;
export type PlotParams = Readonly<Record<(typeof PLOT_PARAMS)[number], number>>;

export interface PlotFunction {
  value: (x: number, params: PlotParams) => number;
  /** Parameter, die der Term benutzt. */
  params: readonly (typeof PLOT_PARAMS)[number][];
}

const UNARY: Readonly<Record<string, (x: number) => number>> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, sqrt: Math.sqrt, wurzel: Math.sqrt, abs: Math.abs, sgn: Math.sign };
const EXTRA = { sin: 1, cos: 1, tan: 1, exp: 1, ln: 1 };

/** „f(x) = 2x² - 3“ → „2*x^(2) - 3“. */
export function normalizePlotTerm(source: string): string {
  return (
    source
      .trim()
      .replace(/^(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*/i, '')
      .replace(/π/g, ' pi ')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      // „ax“, „abx“: Buchstabenfolgen nur aus Variablen sind Produkte.
      .replace(/(?<![A-Za-z])[abcx]{2,}(?![A-Za-z])/g, (word) => word.split('').join('*'))
      // „2x“, „2(x+1)“, „2 sin(x)“, „)x“, „)(“, „x(“.
      .replace(/(\d|\))\s*(?=[A-Za-z(√π])/g, '$1*')
      .replace(/(?<![A-Za-z])(x|a|b|c|pi)\s*(?=\()/g, '$1*')
      .replace(/(?<![A-Za-z])(x|a|b|c|pi)\s+(?=[A-Za-z√])/g, '$1*')
  );
}

function evaluate(e: Expr, x: number, params: PlotParams): number {
  switch (e.k) {
    case 'num':
      return e.v.n / e.v.d;
    case 'var':
      return e.name === 'x' ? x : e.name === 'pi' ? Math.PI : params[e.name as keyof PlotParams];
    case 'neg':
      return -evaluate(e.a, x, params);
    case 'bin': {
      const a = evaluate(e.a, x, params);
      const b = evaluate(e.b, x, params);
      if (e.op === '+') return a + b;
      if (e.op === '-') return a - b;
      if (e.op === '*') return a * b;
      if (e.op === '/') return b === 0 ? NaN : a / b;
      return a ** b;
    }
    case 'call': {
      const args = e.args.map((arg) => evaluate(arg, x, params));
      if (e.fn === 'pot') return args[0]! ** args[1]!;
      if (e.fn === 'log') return Math.log(args[1]!) / Math.log(args[0]!);
      if (e.fn === 'min') return Math.min(...args);
      if (e.fn === 'max') return Math.max(...args);
      return UNARY[e.fn]!(args[0]!);
    }
  }
}

function check(e: Expr, used: Set<string>): void {
  if (e.k === 'var') {
    if (e.name !== 'x' && e.name !== 'pi' && !(PLOT_PARAMS as readonly string[]).includes(e.name)) throw new MathError(`Nur x, a, b, c und π, nicht „${e.name}“`);
    used.add(e.name);
  } else if (e.k === 'neg') check(e.a, used);
  else if (e.k === 'bin') {
    check(e.a, used);
    check(e.b, used);
  } else if (e.k === 'call') {
    if (!Object.hasOwn(UNARY, e.fn) && !['pot', 'log', 'min', 'max'].includes(e.fn)) throw new MathError(`„${e.fn}“ lässt sich nicht zeichnen`);
    for (const arg of e.args) check(arg, used);
  }
}

/** Liest einen Term; wirft `MathError` mit deutscher Meldung. */
export function compilePlot(source: string): PlotFunction {
  const expr = parseExpr(normalizePlotTerm(source), EXTRA);
  const used = new Set<string>();
  check(expr, used);
  return { value: (x, params) => evaluate(expr, x, params), params: PLOT_PARAMS.filter((p) => used.has(p)) };
}

export interface PlotWindow {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

/**
 * Der Graph als SVG-Pfad in den Koordinaten `width` × `height`. Lücken entstehen bei nicht definierten Stellen und an Polstellen (Sprung
 * über mehr als die Fensterhöhe mit Vorzeichenwechsel zur Mitte).
 */
export function plotPath(f: PlotFunction, params: PlotParams, view: PlotWindow, width: number, height: number, samples = 600): string {
  const span = view.yMax - view.yMin;
  const sx = (x: number) => ((x - view.xMin) / (view.xMax - view.xMin)) * width;
  const sy = (y: number) => ((view.yMax - y) / span) * height;
  const mid = (view.yMin + view.yMax) / 2;
  let path = '';
  let last: number | null = null;
  for (let i = 0; i <= samples; i++) {
    const x = view.xMin + ((view.xMax - view.xMin) * i) / samples;
    const y = f.value(x, params);
    if (!Number.isFinite(y)) {
      last = null;
      continue;
    }
    // Weit außerhalb abschneiden, damit die Zahlen im SVG klein bleiben.
    const clipped = Math.max(view.yMin - span, Math.min(view.yMax + span, y));
    const jump: boolean = last !== null && Math.abs(y - last) > span && (y - mid) * (last - mid) < 0;
    path += `${last === null || jump ? 'M' : 'L'}${sx(x).toFixed(2)} ${sy(clipped).toFixed(2)}`;
    last = y;
  }
  return path;
}

/** Schöne Schrittweite (1, 2, 5, 10 …) für etwa `ticks` Striche über `span`. */
export function niceStep(span: number, ticks = 10): number {
  const raw = span / ticks;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  for (const f of [1, 2, 5]) if (f * p >= raw) return f * p;
  return 10 * p;
}

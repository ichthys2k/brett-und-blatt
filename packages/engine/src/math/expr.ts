/*
 * Kleiner Ausdrucksleser für Aufgabenvorlagen (#1127): Zahlen (auch mit Dezimalkomma), Variablen, + − · : * / ^ („/“ ist der
 * Bruchstrich und bindet stärker als „·“ und „:“), Klammern und die
 * Funktionen ggT, kgV, min, max, abs, ganz, rund, sgn, vergleich und endlich; seit #1728 auch Wurzeln und Logarithmen: `sqrt(x)`/`√x`,
 * `pot(a; b)` (= `a^b`, auch mit Bruch als Hochzahl) und `log(basis; wert)`. Exakt ist, was rational (bzw. mit `evalSurd` als a·√b)
 * aufgeht, sonst liefert `evalExpr` eine Dezimalnäherung mit sechs Stellen. Kein `eval`: Vorlagen kommen aus fremden Anki-Paketen und laufen auch auf dem Server.
 * Bedingungen vergleichen zwei Ausdrücke mit = ≠ < > ≤ ≥ (auch != <= >=).
 */
import { abs, add, cmp, div, fromDecimal, gcd, isInt, lcm, MathError, mul, neg, ONE, pow, rat, sub, ZERO, type Rational } from './rational';
import { logRational, powRational, sqrtRational, surdAdd, surdDiv, surdMul, surdNeg, surdOf, surdPowInt, surdSqrt, surdSub, powExact, type Surd } from './surd';
import { CHEM_FUNCTIONS } from '../chem/formats';
import { MUSIC_FUNCTIONS } from '../music/functions';
import { CLIMATE_FUNCTIONS } from '../geo/climateStations';

type Token = { t: 'num'; v: string } | { t: 'id'; v: string } | { t: 'op'; v: string };

const OPS = ['<=', '>=', '!=', '≤', '≥', '≠', '+', '-', '−', '–', '*', '·', '⋅', '×', '/', ':', '^', '√', '(', ')', ',', ';', '<', '>', '='];

function tokenize(source: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^\d+(?:[.,]\d+)?/.exec(source.slice(i));
    // „2,5“ ist eine Zahl, „ggT(4, 6)“ trennt mit Komma und Leerzeichen.
    if (num) {
      out.push({ t: 'num', v: num[0] });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_]*/.exec(source.slice(i));
    if (id) {
      out.push({ t: 'id', v: id[0] });
      i += id[0].length;
      continue;
    }
    const op = OPS.find((o) => source.startsWith(o, i));
    if (!op) throw new MathError(`Unbekanntes Zeichen „${c}“`);
    out.push({ t: 'op', v: op });
    i += op.length;
  }
  return out;
}

export type Expr =
  | { k: 'num'; v: Rational }
  | { k: 'var'; name: string }
  | { k: 'neg'; a: Expr }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Expr; b: Expr }
  | { k: 'call'; fn: string; args: Expr[] };

const FUNCTIONS: Record<string, { min: number; max: number; run: (args: Rational[]) => Rational }> = {
  ggt: { min: 2, max: 8, run: (args) => rat(args.map(intOf).reduce((x, y) => gcd(x, y))) },
  kgv: { min: 2, max: 8, run: (args) => rat(args.map(intOf).reduce((x, y) => lcm(x, y))) },
  min: { min: 1, max: 24, run: (args) => args.reduce((x, y) => (cmp(x, y) <= 0 ? x : y)) },
  max: { min: 1, max: 24, run: (args) => args.reduce((x, y) => (cmp(x, y) >= 0 ? x : y)) },
  /** Summe und Mittelwert, z. B. Jahresniederschlag und Jahresmitteltemperatur (#2006). */
  summe: { min: 1, max: 24, run: (args) => args.reduce((x, y) => add(x, y)) },
  mittel: { min: 1, max: 24, run: (args) => div(args.reduce((x, y) => add(x, y)), rat(args.length)) },
  /** Stelle (ab 1) des größten bzw. kleinsten Werts, bei Gleichstand die erste – z. B. der wärmste Monat (#2006). */
  maxstelle: { min: 1, max: 24, run: (args) => rat(1 + args.reduce((best, v, i) => (cmp(v, args[best]!) > 0 ? i : best), 0)) },
  minstelle: { min: 1, max: 24, run: (args) => rat(1 + args.reduce((best, v, i) => (cmp(v, args[best]!) < 0 ? i : best), 0)) },
  /** Zahl der trockenen (ariden) Monate aus 12 Temperaturen und 12 Niederschlägen: Niederschlag < 2 · Temperatur (#2006). */
  aridmonate: { min: 24, max: 24, run: (args) => rat(args.slice(0, 12).filter((t, i) => cmp(args[i + 12]!, mul(t, rat(2))) < 0).length) },
  abs: { min: 1, max: 1, run: ([x]) => abs(x!) },
  /** 1, wenn ganz, sonst 0 – für Bedingungen wie „ganz(a/n) = 1“. */
  ganz: { min: 1, max: 1, run: ([x]) => (isInt(x!) ? ONE : ZERO) },
  /** Runden auf `stellen` Nachkommastellen (ab 5 auf), z. B. „rund(x; 1)“ (#1132). */
  rund: { min: 1, max: 2, run: ([x, digits]) => roundTo(x!, digits ? intOf(digits) : 0) },
  /** Vorzeichen: −1, 0 oder 1 (#1387). */
  sgn: { min: 1, max: 1, run: ([x]) => rat(Math.sign(x!.n)) },
  /** −1, wenn a < b, 0 bei Gleichheit, 1, wenn a > b – mit Format `zeichen` als „<“, „=“, „>“ (#1387). */
  vergleich: { min: 2, max: 2, run: ([a, b]) => rat(cmp(a!, b!)) },
  /** 1, wenn x als Dezimalzahl mit höchstens drei Nachkommastellen aufgeht (Nenner teilt 1000), sonst 0 – für glatte Physik-Aufgaben (#1858). */
  endlich: { min: 1, max: 1, run: ([x]) => (1000 % x!.d === 0 ? ONE : ZERO) },
  /** Quadratwurzel: exakt bei Quadratzahlen (auch Brüchen), sonst Näherung (#1728). */
  sqrt: { min: 1, max: 1, run: ([x]) => sqrtRational(x!) },
  wurzel: { min: 1, max: 1, run: ([x]) => sqrtRational(x!) },
  /** Potenz mit ganzer oder gebrochener Hochzahl, z. B. `pot(8; 1/3)` = 2 (#1728). */
  pot: { min: 2, max: 2, run: ([a, b]) => power(a!, b!) },
  /** Logarithmus `log(basis; wert)`: exakt bei einfachen Ergebnissen, sonst Näherung (#1728). */
  log: { min: 2, max: 2, run: ([b, x]) => logRational(b!, x!) },
};

// Musik (#2006): Töne, Intervalle und Notenwerte als Zahlen, `music/functions.ts`.
for (const [name, fn] of Object.entries(MUSIC_FUNCTIONS))
  FUNCTIONS[name] = {
    min: fn.min,
    max: fn.max,
    run: (args) => {
      let r: [number, number] | null;
      try {
        r = fn.run(args.map((x) => x.n / x.d));
      } catch {
        // Werte außerhalb des Tonraums: wie „geht hier nicht“, die Vorlage würfelt neu.
        r = null;
      }
      if (!r) throw new MathError(`${name}: Mit diesen Werten geht das nicht`);
      return rat(r[0], r[1]);
    },
  };

// Chemie (#2006): molmasse(s), hauptgruppe(z), koeffizient(g; i) …, `chem/formats.ts`.
Object.assign(FUNCTIONS, CHEM_FUNCTIONS);

// Klimastationen (#2006): klimatemp(s; monat), klimasumme(s) …, `geo/climateStations.ts`.
Object.assign(FUNCTIONS, CLIMATE_FUNCTIONS);

/** `a^b`: ganze Hochzahlen wie bisher (bis 12), Brüche über die exakte Potenz bzw. Näherung. */
const power = (a: Rational, b: Rational): Rational => (isInt(b) ? pow(a, b) : powRational(a, b));

function roundTo(x: Rational, digits: number): Rational {
  if (digits < 0 || digits > 6) throw new MathError('Runden nur auf 0 bis 6 Stellen');
  const f = 10 ** digits;
  const scaled = mul(abs(x), rat(f));
  const down = Math.floor(scaled.n / scaled.d);
  const up = cmp(sub(scaled, rat(down)), rat(1, 2)) >= 0 ? down + 1 : down;
  return rat(x.n < 0 ? -up : up, f);
}

function intOf(x: Rational): number {
  if (!isInt(x)) throw new MathError('ggT und kgV nur für ganze Zahlen');
  return x.n;
}

/** Grenzen gegen bösartig tiefe Ausdrücke (RangeError statt MathError, PKG-5). */
const MAX_TOKENS = 2000;
const MAX_DEPTH = 400;

class Parser {
  private i = 0;
  private depth = 0;
  constructor(
    private readonly tokens: Token[],
    private readonly extra: Readonly<Record<string, number>> = {},
  ) {}

  peek(): Token | undefined {
    return this.tokens[this.i];
  }
  atOp(...ops: string[]): string | null {
    const t = this.peek();
    return t?.t === 'op' && ops.includes(t.v) ? t.v : null;
  }
  take(): Token {
    const t = this.tokens[this.i++];
    if (!t) throw new MathError('Ausdruck endet zu früh');
    return t;
  }
  expect(op: string) {
    if (!this.atOp(op)) throw new MathError(`„${op}“ erwartet`);
    this.i++;
  }
  done(): boolean {
    return this.i >= this.tokens.length;
  }

  expr(): Expr {
    let a = this.term();
    for (let op = this.atOp('+', '-', '−', '–'); op; op = this.atOp('+', '-', '−', '–')) {
      this.i++;
      a = { k: 'bin', op: op === '+' ? '+' : '-', a, b: this.term() };
    }
    return a;
  }
  term(): Expr {
    let a = this.fraction();
    for (let op = this.atOp('*', '·', '⋅', '×', ':'); op; op = this.atOp('*', '·', '⋅', '×', ':')) {
      this.i++;
      a = { k: 'bin', op: op === ':' ? '/' : '*', a, b: this.fraction() };
    }
    return a;
  }
  /** „/“ ist der Bruchstrich und bindet stärker als „·“ und „:“: „3/4 : 3/8“ teilt zwei Brüche. */
  fraction(): Expr {
    let a = this.unary();
    while (this.atOp('/')) {
      this.i++;
      a = { k: 'bin', op: '/', a, b: this.unary() };
    }
    return a;
  }
  private nested<T>(run: () => T): T {
    if (++this.depth > MAX_DEPTH) throw new MathError('Ausdruck zu tief verschachtelt');
    try {
      return run();
    } finally {
      this.depth--;
    }
  }
  unary(): Expr {
    return this.nested(() => this.unaryInner());
  }
  private unaryInner(): Expr {
    if (this.atOp('-', '−', '–')) {
      this.i++;
      return { k: 'neg', a: this.unary() };
    }
    if (this.atOp('+')) {
      this.i++;
      return this.unary();
    }
    return this.power();
  }
  power(): Expr {
    const a = this.atom();
    if (this.atOp('^')) {
      this.i++;
      return { k: 'bin', op: '^', a, b: this.unary() };
    }
    return a;
  }
  atom(): Expr {
    return this.nested(() => this.atomInner());
  }
  private atomInner(): Expr {
    const t = this.take();
    if (t.t === 'num') return { k: 'num', v: fromDecimal(t.v) };
    // „√2“, „√(x + 1)“: die Wurzel gilt für die nächste Zahl bzw. Klammer.
    if (t.t === 'op' && t.v === '√') return { k: 'call', fn: 'sqrt', args: [this.atom()] };
    if (t.t === 'id') {
      if (this.atOp('(')) {
        const fn = t.v.toLowerCase();
        const spec = Object.hasOwn(FUNCTIONS, fn) ? FUNCTIONS[fn] : Object.hasOwn(this.extra, fn) ? { min: this.extra[fn]!, max: this.extra[fn]! } : undefined;
        if (!spec) throw new MathError(`Unbekannte Funktion „${t.v}“`);
        this.i++;
        const args: Expr[] = [this.expr()];
        while (this.atOp(',', ';')) {
          this.i++;
          args.push(this.expr());
        }
        this.expect(')');
        if (args.length < spec.min || args.length > spec.max) throw new MathError(`Falsche Zahl von Werten für ${t.v}`);
        return { k: 'call', fn, args };
      }
      return { k: 'var', name: t.v };
    }
    if (t.v === '(') {
      const e = this.expr();
      this.expect(')');
      return e;
    }
    throw new MathError(`„${t.v}“ steht an falscher Stelle`);
  }
}

/**
 * Liest einen Ausdruck; wirft `MathError` mit deutscher Meldung, wenn er fehlerhaft ist. `extra` erlaubt weitere Funktionsnamen (mit
 * Stellenzahl) für eigene Auswerter wie den Funktionsplotter; `evalExpr` kennt sie nicht.
 */
export function parseExpr(source: string, extra: Readonly<Record<string, number>> = {}): Expr {
  if (source.length > MAX_TOKENS * 8) throw new MathError('Ausdruck zu lang');
  const tokens = tokenize(source);
  if (tokens.length > MAX_TOKENS) throw new MathError('Ausdruck zu lang');
  const p = new Parser(tokens, extra);
  const e = p.expr();
  if (!p.done()) throw new MathError(`Unerwartetes „${p.peek()!.v}“`);
  return e;
}

export type Scope = Readonly<Record<string, Rational>>;

export function evalExpr(e: Expr, scope: Scope): Rational {
  switch (e.k) {
    case 'num':
      return e.v;
    case 'var': {
      // Nur eigene Einträge: Namen aus dem Objekt-Prototyp („toString“) sind keine Variablen.
      const v = Object.prototype.hasOwnProperty.call(scope, e.name) ? scope[e.name] : undefined;
      if (!v) throw new MathError(`Unbekannte Variable „${e.name}“`);
      return v;
    }
    case 'neg':
      return neg(evalExpr(e.a, scope));
    case 'bin': {
      const a = evalExpr(e.a, scope);
      const b = evalExpr(e.b, scope);
      if (e.op === '+') return add(a, b);
      if (e.op === '-') return sub(a, b);
      if (e.op === '*') return mul(a, b);
      if (e.op === '/') return div(a, b);
      return power(a, b);
    }
    case 'call':
      return FUNCTIONS[e.fn]!.run(e.args.map((x) => evalExpr(x, scope)));
  }
}

/**
 * Wertet einen Ausdruck exakt als `a·√b` aus (#1728): `+ − · /` und ganze Hochzahlen rechnen mit Wurzelzahlen, `sqrt` zieht Wurzeln
 * aus Brüchen, `pot` mit Bruch-Hochzahl und `^` aus rationalen Basen. Geht etwas nicht exakt auf (√2 + √3, ³√2), wirft sie `MathError`.
 * Alle anderen Funktionen liefern ihr rationales Ergebnis.
 */
export function evalSurd(e: Expr, scope: Scope): Surd {
  switch (e.k) {
    case 'num':
    case 'var':
      return surdOf(evalExpr(e, scope));
    case 'neg':
      return surdNeg(evalSurd(e.a, scope));
    case 'bin': {
      if (e.op === '^') return surdPower(evalSurd(e.a, scope), evalExpr(e.b, scope));
      const a = evalSurd(e.a, scope);
      const b = evalSurd(e.b, scope);
      if (e.op === '+') return surdAdd(a, b);
      if (e.op === '-') return surdSub(a, b);
      if (e.op === '*') return surdMul(a, b);
      return surdDiv(a, b);
    }
    case 'call': {
      if (e.fn === 'sqrt' || e.fn === 'wurzel') return surdSqrt(evalSurd(e.args[0]!, scope));
      if (e.fn === 'pot') return surdPower(evalSurd(e.args[0]!, scope), evalExpr(e.args[1]!, scope));
      return surdOf(evalExpr(e, scope));
    }
  }
}

function surdPower(base: Surd, exponent: Rational): Surd {
  if (isInt(exponent)) return surdPowInt(base, exponent.n);
  if (base.b !== 1) throw new MathError('Gebrochene Hochzahl nur bei rationaler Basis exakt');
  return powExact(base.a, exponent);
}

/** Variablen, die ein Ausdruck benutzt. */
export function exprVariables(e: Expr, out = new Set<string>()): Set<string> {
  if (e.k === 'var') out.add(e.name);
  else if (e.k === 'neg') exprVariables(e.a, out);
  else if (e.k === 'bin') [e.a, e.b].forEach((x) => exprVariables(x, out));
  else if (e.k === 'call') e.args.forEach((x) => exprVariables(x, out));
  return out;
}

export const evaluate = (source: string, scope: Scope = {}): Rational => evalExpr(parseExpr(source), scope);

// ---------------------------------------------------------------- Bedingungen

const COMPARATORS = ['<=', '>=', '!=', '≤', '≥', '≠', '<', '>', '='] as const;

export interface Condition {
  a: Expr;
  op: '<' | '>' | '<=' | '>=' | '=' | '!=';
  b: Expr;
  source: string;
}

/** Eine Bedingung „Ausdruck Vergleich Ausdruck“, z. B. „a + b < n“ oder „ggT(a, n) = 1“. */
export function parseCondition(source: string): Condition {
  if (source.length > MAX_TOKENS * 8) throw new MathError('Bedingung zu lang');
  const tokens = tokenize(source);
  if (tokens.length > MAX_TOKENS) throw new MathError('Bedingung zu lang');
  let depth = 0;
  let at = -1;
  tokens.forEach((t, i) => {
    if (t.t !== 'op') return;
    if (t.v === '(') depth++;
    else if (t.v === ')') depth--;
    else if (depth === 0 && (COMPARATORS as readonly string[]).includes(t.v)) {
      if (at >= 0) throw new MathError(`Nur ein Vergleich je Bedingung: ${source}`);
      at = i;
    }
  });
  if (at < 0) throw new MathError(`Bedingung ohne Vergleich: ${source}`);
  const raw = (tokens[at] as { v: string }).v;
  const op = ({ '≤': '<=', '≥': '>=', '≠': '!=' } as Record<string, Condition['op']>)[raw] ?? (raw as Condition['op']);
  const side = (part: Token[]) => {
    const p = new Parser(part);
    const e = p.expr();
    if (!p.done()) throw new MathError(`Fehler in der Bedingung: ${source}`);
    return e;
  };
  return { a: side(tokens.slice(0, at)), op, b: side(tokens.slice(at + 1)), source };
}

export function checkCondition(c: Condition, scope: Scope): boolean {
  const r = cmp(evalExpr(c.a, scope), evalExpr(c.b, scope));
  switch (c.op) {
    case '<':
      return r < 0;
    case '>':
      return r > 0;
    case '<=':
      return r <= 0;
    case '>=':
      return r >= 0;
    case '=':
      return r === 0;
    case '!=':
      return r !== 0;
  }
}

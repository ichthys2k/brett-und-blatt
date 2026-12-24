/*
 * Formeln in Anki-Karten (#101, L8): `\(…\)` (im Text) und `\[…\]` (abgesetzt) stehen im Feld als Text. Hier wird nur gefunden und ersetzt;
 * gesetzt wird in der Web-App mit KaTeX aus dem eigenen Paket (kein Fremdhost). `[latex]…[/latex]`, `[$]…[/$]` und `[$$]…[/$$]` bleiben unverändert stehen
 * und gehen unverändert zurück nach Anki.
 */

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const decode = (text: string): string => text.replace(/&(?:lt|gt|amp|quot|#39|nbsp);/g, (e) => ENTITIES[e] ?? e);

export const hasMath = (html: string): boolean => /\\\(|\\\[/.test(html);

/**
 * Ersetzt jede Formel im HTML durch das Ergebnis von `render(tex, abgesetzt)`. Nur Text zwischen Tags wird durchsucht (Formeln in Attributen
 * bleiben, wie sie sind); eine Formel, die über ein Tag hinausreicht, wird nicht erkannt. Liefert `render` `null`, bleibt die Formel als Text.
 */
export function replaceMath(html: string, render: (tex: string, display: boolean) => string | null): string {
  if (!hasMath(html)) return html;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith('<') || !hasMath(part)) return part;
      let out = '';
      let last = 0;
      for (const span of mathSpans(part)) {
        const tex = decode(part.slice(span.start + 2, span.end - 2)).trim();
        const rendered = tex ? render(tex, span.display) : null;
        if (rendered === null) continue;
        out += part.slice(last, span.start) + rendered;
        last = span.end;
      }
      return out + part.slice(last);
    })
    .join('');
}

/**
 * Die Formeln eines Textes als Abschnitte (`start` am `\(` bzw. `\[`, `end` hinter dem Ende), von links nach rechts und ohne Überlappung.
 * Von Hand abgesucht statt mit einer Regex je Startposition: Ein Anfang ohne Ende macht die Suche sonst quadratisch. Fehlt für eine
 * Art von Anfang das Ende, fehlt es auch für jeden späteren Anfang derselben Art.
 */
function mathSpans(text: string): { start: number; end: number; display: boolean }[] {
  const spans: { start: number; end: number; display: boolean }[] = [];
  let at = 0;
  const open = { paren: true, bracket: true };
  for (;;) {
    const p = open.paren ? text.indexOf('\\(', at) : -1;
    const b = open.bracket ? text.indexOf('\\[', at) : -1;
    if (p < 0) open.paren = false;
    if (b < 0) open.bracket = false;
    if (p < 0 && b < 0) break;
    const display = p < 0 || (b >= 0 && b < p);
    const start = display ? b : p;
    const end = text.indexOf(display ? '\\]' : '\\)', start + 3);
    if (end < 0) {
      if (display) open.bracket = false;
      else open.paren = false;
      continue;
    }
    at = end + 2;
    spans.push({ start, end: at, display });
  }
  return spans;
}

/** Ein Stück Text: entweder gewöhnlicher Text oder eine Formel (ohne `\(`/`\)` bzw. `\[`/`\]`). */
export type MathPart = { text: string } | { tex: string; display: boolean };

/**
 * Zerlegt Klartext (kein HTML) in Text und Formeln (#1181). Lernstoff aus Anki-Paketen ist nach `fieldText` Klartext; `\(…\)` steht im Text,
 * `\[…\]` abgesetzt. Ein unvollständiges `\(` ohne Ende bleibt Text.
 */
export function splitMath(text: string): MathPart[] {
  if (!hasMath(text)) return text ? [{ text }] : [];
  const parts: MathPart[] = [];
  let last = 0;
  for (const { start, end, display } of mathSpans(text)) {
    const tex = text.slice(start + 2, end - 2).trim();
    if (!tex) continue;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ tex, display });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

const SYMBOLS: Record<string, string> = {
  cdot: '·', times: '×', div: ':', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', pi: 'π',
  infty: '∞', degree: '°', circ: '°', prime: '′', setminus: '∖', varphi: 'φ', phi: 'φ', mu: 'μ', sigma: 'σ', theta: 'θ', lambda: 'λ', omega: 'ω', epsilon: 'ε', varepsilon: 'ε', rho: 'ρ', to: '→', rightarrow: '→', Rightarrow: '⇒', implies: '⇒', leftarrow: '←', square: '□', Box: '□',
  euro: '€', percent: '%', lt: '<', gt: '>', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', varnothing: '∅', emptyset: '∅',
  mid: '∣', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', angle: '∠', perp: '⊥', parallel: '∥', triangle: '△', ldots: '…', dots: '…', cdots: '⋯',
};
const SUPERSCRIPT: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺', n: 'ⁿ' };
const SUBSCRIPT: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };

/** Inhalt einer Gruppe `{…}` ab `start` (Index der öffnenden Klammer); liefert Inhalt und Index nach der schließenden Klammer. */
function group(tex: string, start: number): { inner: string; end: number } {
  if (tex[start] !== '{') {
    // Einzelnes Zeichen oder Befehl als Argument (\frac12, \frac\pi2)
    const m = /^\s*(\\[a-zA-Z]+|.)/.exec(tex.slice(start));
    return m ? { inner: m[1]!, end: start + m[0].length } : { inner: '', end: start };
  }
  let depth = 0;
  for (let i = start; i < tex.length; i++) {
    if (tex[i] === '{' && tex[i - 1] !== '\\') depth++;
    else if (tex[i] === '}' && tex[i - 1] !== '\\' && --depth === 0) return { inner: tex.slice(start + 1, i), end: i + 1 };
  }
  return { inner: tex.slice(start + 1), end: tex.length };
}

/** Klammert einen Zähler oder Nenner, wenn er mehr als eine Zahl bzw. ein Zeichen ist (`(3·4)/12`). */
const operand = (s: string): string => (/^[\w.,]+$|^\(.*\)$/u.test(s) ? s : `(${s})`);

/** Abweichende Ausgabe einzelner Befehle (für den Sprechtext, #1432); ohne Haken gilt die Klartext-Form. */
export interface TexHooks {
  /** Bruch aus bereits umgesetztem Zähler und Nenner; `mixed`, wenn direkt davor eine Ziffer steht (gemischte Zahl). */
  frac?: (num: string, den: string, mixed: boolean) => string;
  /** Überstrich (`\overline`) mit umgesetztem Inhalt; `before` ist der Text davor. */
  overline?: (inner: string, before: string) => string;
  /** Vektorpfeil (`\vec{AB}`) mit umgesetztem Inhalt. */
  vec?: (inner: string) => string;
  /** Spaltenvektor (Matrix mit einer Spalte) aus bereits umgesetzten Einträgen. */
  vector?: (cells: string[]) => string;
}

const BLACKBOARD: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' };
const MATRIX_ENVS = new Set(['pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix', 'matrix', 'smallmatrix']);

/** Eine Formel als lesbarer Text: `\frac{3}{4}` → `3/4`, `2\frac{1}{3}` → `2 1/3`, `\cdot` → `·`, `x^2` → `x²`. */
export function texToPlain(tex: string, hooks: TexHooks = {}): string {
  return tex.length > MAX_TEX_LENGTH ? tex : plainOf(tex, hooks, 0);
}

/** Grenzen der Umsetzung: Längere Formeln und tiefer verschachtelte Gruppen bleiben, wie sie getippt sind (kein Stapelüberlauf). */
const MAX_TEX_LENGTH = 20_000;
const MAX_TEX_DEPTH = 40;

function plainOf(tex: string, hooks: TexHooks, depth: number): string {
  if (depth > MAX_TEX_DEPTH) return tex;
  const sub = (inner: string): string => plainOf(inner, hooks, depth + 1);
  let out = '';
  let i = 0;
  while (i < tex.length) {
    const ch = tex[i]!;
    if (ch === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i))!;
      const name = m[1]!;
      i += m[0].length;
      if (name === 'frac' || name === 'tfrac' || name === 'dfrac' || name === 'cfrac') {
        const a = group(tex, skipSpace(tex, i));
        const b = group(tex, skipSpace(tex, a.end));
        i = b.end;
        const num = sub(a.inner);
        const den = sub(b.inner);
        const mixed = /\d$/.test(out);
        if (hooks.frac) out += hooks.frac(num, den, mixed);
        else {
          // Gemischte Zahl: Ziffer direkt davor → Leerzeichen
          if (mixed) out += ' ';
          out += `${operand(num)}/${operand(den)}`;
        }
      } else if (name === 'sqrt') {
        const a = group(tex, skipSpace(tex, i));
        i = a.end;
        out += `√${operand(sub(a.inner))}`;
      } else if (name === 'text' || name === 'mathrm' || name === 'textrm' || name === 'mathbf' || name === 'textbf' || name === 'operatorname' || name === 'mbox' || name === 'mathit' || name === 'boldsymbol') {
        const a = group(tex, skipSpace(tex, i));
        i = a.end;
        out += name.startsWith('text') || name === 'mbox' ? a.inner : sub(a.inner);
      } else if (name === 'begin' || name === 'end') {
        const a = group(tex, skipSpace(tex, i));
        i = a.end;
        const env = a.inner.trim();
        if (name === 'begin' && MATRIX_ENVS.has(env)) {
          const close = tex.indexOf(`\\end{${env}}`, i);
          const body = close < 0 ? tex.slice(i) : tex.slice(i, close);
          i = close < 0 ? tex.length : close;
          const rows = body
            .split('\\\\')
            .map((r) => r.split('&').map((c) => sub(c)))
            .filter((r) => r.some((c) => c));
          if (rows.length && rows.every((r) => r.length === 1)) {
            const cells = rows.map((r) => r[0]!);
            out += hooks.vector ? hooks.vector(cells) : `(${cells.join(' | ')})`;
          } else out += `(${rows.map((r) => r.join(', ')).join(' | ')})`;
        }
      } else if (name === 'left' || name === 'right' || name === 'big' || name === 'Big' || name === 'bigl' || name === 'bigr' || name === 'displaystyle' || name === 'limits') {
        // nur Größe: weglassen, die Klammer selbst folgt
      } else if (name === 'mathbb') {
        const a = group(tex, skipSpace(tex, i));
        i = a.end;
        const inner = sub(a.inner);
        out += own(BLACKBOARD, inner) ?? inner;
      } else if (name === 'overline' || name === 'underline' || name === 'vec' || name === 'overrightarrow' || name === 'hat' || name === 'bar') {
        const a = group(tex, skipSpace(tex, i));
        i = a.end;
        const inner = sub(a.inner);
        if (name === 'overline' && hooks.overline) out += hooks.overline(inner, out);
        else if ((name === 'vec' || name === 'overrightarrow') && hooks.vec) out += hooks.vec(inner);
        else out += inner;
      } else if (name === ',' || name === ';' || name === ':' || name === ' ' || name === 'quad' || name === 'qquad' || name === '!') {
        out += name === '!' ? '' : ' ';
      } else if (name === '{' || name === '}' || name === '%' || name === '$' || name === '&' || name === '#' || name === '_') {
        out += name;
      } else if (name === '\\') {
        out += ' ';
      } else {
        out += own(SYMBOLS, name) ?? name;
      }
    } else if (ch === '^' || ch === '_') {
      const a = group(tex, i + 1);
      i = a.end;
      const plain = sub(a.inner);
      const map = ch === '^' ? SUPERSCRIPT : SUBSCRIPT;
      const mapped = [...plain].every((c) => map[c]) ? [...plain].map((c) => map[c]).join('') : null;
      out += mapped ?? (ch === '^' ? `^${operand(plain)}` : `_${operand(plain)}`);
    } else if (ch === '{' || ch === '}') {
      i++;
    } else if (ch === '~') {
      out += ' ';
      i++;
    } else {
      out += ch;
      i++;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Nur eigene Einträge einer Tabelle (keine Namen aus dem Objekt-Prototyp). */
const own = (table: Record<string, string>, key: string): string | undefined => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

const skipSpace = (tex: string, i: number): number => {
  while (tex[i] === ' ') i++;
  return i;
};

/** Hervorgehobene Stellen `【…】` (Satz-Aufgaben, #2006) werden zu »…«. Klartext mit Formeln als lesbarer Text (für Zugtexte, Bildschirmleser, Text-Client und VR-Tafel; #1181). */
export const mathToPlain = (text: string): string =>
  hasMath(text) ? splitMath(text).map((p) => ('tex' in p ? texToPlain(p.tex) : p.text)).join('') : text.includes('【') ? text.replace(/【/g, '»').replace(/】/g, '«') : text;

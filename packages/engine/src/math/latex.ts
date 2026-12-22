/*
 * Formeleditor → Antworttext (#1893): Der Formeleditor liefert LaTeX (`\frac{1}{2}x^{2}`); die Prüfung (`checkTypedAnswer`) liest die
 * Schreibweise, die man auch ins Eingabefeld tippt (`1/2x^2`). Diese Umwandlung ist rein und läuft nur im Browser des Kindes; die
 * Prüfung auf dem Server bekommt weiter nur den Text. Was die Prüfung nicht versteht (Integrale, Summen, höhere Wurzeln), meldet
 * `latexToAnswer` als `null` – dann bleibt der Knopf „Antworten“ aus und die Oberfläche sagt, was fehlt.
 */

import { mathToPlain } from '../anki/math';

const SPACES = /\\[,;:! ]|\\quad|\\qquad|~/g;
const SIMPLE = /^[0-9]+(?:[.,][0-9]+)?$|^[A-Za-zÄÖÜäöü]$/;

/** Ein Teil des Ausdrucks: `{…}`-Gruppe oder einzelnes Zeichen bzw. Befehl; null, wenn nichts mehr da ist. */
function takeGroup(src: string, at: number): { text: string; end: number } | null {
  let i = at;
  while (src[i] === ' ') i++;
  if (i >= src.length) return null;
  if (src[i] === '{') {
    let depth = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') {
        depth--;
        if (depth === 0) return { text: src.slice(i + 1, j), end: j + 1 };
      }
    }
    return null;
  }
  if (src[i] === '\\') {
    const m = /^\\[A-Za-z]+/.exec(src.slice(i));
    const len = m ? m[0].length : 2;
    return { text: src.slice(i, i + len), end: i + len };
  }
  return { text: src[i]!, end: i + 1 };
}

/** Klammert einen Teil, wenn er mehr als eine Zahl oder ein Buchstabe ist. */
const wrap = (s: string): string => (SIMPLE.test(s) ? s : `(${s})`);

function convert(src: string): string | null {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (c === '\\') {
      const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i));
      const name = m![1]!;
      i += m![0].length;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        const a = takeGroup(src, i);
        const b = a && takeGroup(src, a.end);
        if (!a || !b) return null;
        const num = convert(a.text);
        const den = convert(b.text);
        if (num === null || den === null || !num.trim() || !den.trim()) return null;
        // Ganze Zahl vor dem Bruch: „1 \frac{1}{2}“ bleibt gemischte Zahl, nicht Produkt
        out += `${wrap(num)}/${wrap(den)}`;
        i = b.end;
      } else if (name === 'sqrt') {
        if (src[i] === '[') return null; // höhere Wurzeln versteht die Prüfung nicht
        const a = takeGroup(src, i);
        if (!a) return null;
        const inner = convert(a.text);
        if (inner === null || !inner.trim()) return null;
        out += `sqrt(${inner})`;
        i = a.end;
      } else if (name === 'left' || name === 'right') {
        const d = src[i];
        if (d === undefined) return null;
        i++;
        if (d === '|') out += name === 'left' ? 'abs(' : ')';
        else if (d === '.') continue;
        else out += d;
      } else if (name === 'cdot' || name === 'times') out += '*';
      else if (name === 'div') out += '/';
      else if (name === 'pm') return null;
      else if (name === 'pi') out += 'pi';
      else if (name === '%') out += '%';
      else if (name === 'ln') out += 'ln';
      else if (name === '{' || name === '}') out += name;
      else if (name === 'text' || name === 'mathrm') {
        const a = takeGroup(src, i);
        if (!a) return null;
        out += a.text;
        i = a.end;
      } else return null;
      continue;
    }
    if (c === '^') {
      const a = takeGroup(src, i + 1);
      if (!a) return null;
      const inner = a.text.startsWith('\\') || src[i + 1] === '{' ? convert(a.text) : a.text;
      if (inner === null || !inner.trim()) return null;
      out += `^${wrap(inner)}`;
      i = a.end;
      continue;
    }
    if (c === '_') return null; // Indizes sind keine Rechenwerte
    if (c === '{') {
      const a = takeGroup(src, i);
      if (!a) return null;
      const inner = a.text === ',' ? ',' : convert(a.text);
      if (inner === null) return null;
      out += inner;
      i = a.end;
      continue;
    }
    if (c === '}') return null;
    if (c === ' ') {
      out += ' ';
      i++;
      continue;
    }
    out += c === '−' || c === '–' ? '-' : c === '·' || c === '×' ? '*' : c === ':' || c === '÷' ? '/' : c;
    i++;
  }
  return out;
}

/**
 * LaTeX aus dem Formeleditor als Antworttext, wie ihn `checkTypedAnswer` liest; null, wenn etwas darin die Prüfung nicht versteht
 * (oder der Editor noch leere Felder `\placeholder{}` enthält).
 */
export function latexToAnswer(latex: string): string | null {
  if (typeof latex !== 'string' || latex.length > 400 || /\\placeholder|\\Box|\\square/.test(latex)) return null;
  const cleaned = latex.replace(SPACES, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  const text = convert(cleaned);
  if (text === null) return null;
  const result = text.replace(/\s+/g, ' ').replace(/ ?\* ?/g, '*').trim();
  return result ? result : null;
}

const FUNCTION_NAMES = /sqrt|wurzel|abs|ln|pi/gi;

/**
 * Passt für diese Lösung der Formeleditor besser als das einfache Feld (#1893)? Ja bei Termen und Gleichungen mit Buchstaben und bei
 * Wurzeln und Hochzahlen; nein bei Wörtern, reinen Zahlen und Größen („5 cm“). Nur aus der Lösung entschieden, die Oberfläche bekommt
 * das Ergebnis als Werkzeug `formel()`.
 */
export function suggestsFormula(answer: string): boolean {
  const plain = mathToPlain(String(answer ?? '')).trim();
  if (!plain || plain.length > 80) return false;
  if (/[₀-₉→⇌⁺⁻]/.test(plain)) return false; // chemische Formel oder Reaktionsgleichung (#2006)
  if (/^[-−]?[\d.,]+\s+[A-Za-zµ°%²³/]+$/.test(plain)) return false; // Zahl mit Einheit
  const rest = plain.replace(FUNCTION_NAMES, '');
  if (/[A-Za-zÄÖÜäöüß]{3,}/.test(rest)) return false; // ein Wort
  if (/sqrt|wurzel|√|\^|[²³]/i.test(plain)) return true;
  return /[A-Za-z]/.test(rest) && /[\d+\-−*·/()=]/.test(rest);
}

/** Das Werkzeug `formel()` für eine Lösung, die den Editor braucht; sonst undefined. */
export const formulaToolFor = (answer: string): string | undefined => (suggestsFormula(answer) ? 'formel()' : undefined);

/** Feld `tool` einer Frage: das Werkzeug der Aufgabe, sonst der Formeleditor, wenn die Lösung ihn braucht. */
export const toolField = (tool: string | undefined, correct: string): { tool?: string } => {
  const t = tool ?? formulaToolFor(correct);
  return t ? { tool: t } : {};
};

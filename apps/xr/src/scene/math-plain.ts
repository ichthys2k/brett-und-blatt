/**
 * Formeln als Klartext für die VR-Tafel (Lernen/Mathe, #1129 mit Blick auf #1181): Auf den Schildern der VR-App
 * läuft kein KaTeX, deshalb wird `\(\frac{3}{4}\)` zu `3/4`. Reine Hilfsfunktionen ohne three.js, damit Tests sie prüfen.
 * Die Engine bekommt mit #1181 ein eigenes `mathToPlain`; dann kann diese Datei darauf verweisen.
 */
import { replaceMath } from '@brett-und-blatt/engine';

const SUPER: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
const SYMBOLS: Record<string, string> = {
  cdot: '·', times: '×', div: ':', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ',
  degree: '°', circ: '°', infty: '∞', cdots: '…', ldots: '…', dots: '…', rightarrow: '→', to: '→', Rightarrow: '⇒', in: '∈', sqrt: '√', angle: '∠', triangle: '△', parallel: '∥', perp: '⊥',
};

/** Der Inhalt der geschweiften Klammer, die bei `from` beginnt, samt Index hinter der schließenden Klammer. */
function group(tex: string, from: number): { body: string; end: number } | null {
  if (tex[from] !== '{') return null;
  let depth = 0;
  for (let i = from; i < tex.length; i++) {
    if (tex[i] === '{') depth++;
    else if (tex[i] === '}' && --depth === 0) return { body: tex.slice(from + 1, i), end: i + 1 };
  }
  return null;
}

const atomic = (s: string): boolean => /^[\p{L}\p{N},.°²³]+$/u.test(s);
const wrap = (s: string): string => (atomic(s) ? s : `(${s})`);

function script(raw: string, table: Record<string, string>, marker: string): string {
  const body = raw.replace(/\s/g, '');
  const mapped = [...body].map((c) => table[c]);
  return mapped.every((c) => c !== undefined) ? mapped.join('') : `${marker}${wrap(body)}`;
}

/** Eine TeX-Formel als lesbarer Text: Brüche mit „/“, Potenzen hochgestellt, Wurzeln mit „√“. */
export function texToPlain(tex: string): string {
  let out = '';
  let i = 0;
  while (i < tex.length) {
    const c = tex[i]!;
    if (c === '\\') {
      const m = /^\\([A-Za-z]+|.)/.exec(tex.slice(i));
      const name = m?.[1] ?? '';
      i += (m?.[0] ?? '\\').length;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        const a = group(tex, i);
        const b = a ? group(tex, a.end) : null;
        if (a && b) {
          out += `${wrap(texToPlain(a.body))}/${wrap(texToPlain(b.body))}`;
          i = b.end;
        }
      } else if (name === 'sqrt') {
        const a = group(tex, i);
        if (a) {
          out += `√${wrap(texToPlain(a.body))}`;
          i = a.end;
        } else out += '√';
      } else if (name === 'text' || name === 'mathrm' || name === 'textbf' || name === 'mathbf') {
        const a = group(tex, i);
        if (a) {
          out += texToPlain(a.body);
          i = a.end;
        }
      } else if (name === 'left' || name === 'right' || name === ',' || name === ';' || name === '!' || name === ':') out += name === ',' || name === ';' || name === ':' ? ' ' : '';
      else if (name === '%') out += '%';
      else if (name === '{' || name === '}') out += name;
      else out += SYMBOLS[name] ?? '';
    } else if (c === '^' || c === '_') {
      const g = group(tex, i + 1);
      const raw = g ? g.body : (tex[i + 1] ?? '');
      i = g ? g.end : i + 2;
      out += c === '^' ? script(texToPlain(raw), SUPER, '^') : script(texToPlain(raw), SUB, '_');
    } else if (c === '{' || c === '}') i++;
    else {
      out += c;
      i++;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Text einer Karte für VR-Schilder: Formeln `\(…\)` und `\[…\]` als Klartext, HTML-Tags entfernt. */
export function plainMath(text: string): string {
  const replaced = replaceMath(text, (tex) => texToPlain(tex));
  return replaced.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

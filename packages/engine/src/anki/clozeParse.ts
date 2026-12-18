/** Eine Lücke `{{cN::Antwort::Hinweis}}` im Text (Antwort darf ausgeglichene `{…}` enthalten, z. B. `\frac{1}{a}`). */
export interface ClozeMatch {
  start: number;
  end: number;
  n: number;
  answer: string;
  hint?: string;
}

/** Findet alle Lücken. Anders als ein einfacher Treffer bis zum ersten `}}` zählt es geschweifte Klammern in der Antwort mit. */
export function findClozes(text: string): ClozeMatch[] {
  const out: ClozeMatch[] = [];
  const open = /\{\{c(\d+)::/g;
  let m: RegExpExecArray | null;
  while ((m = open.exec(text))) {
    let depth = 0;
    let i = open.lastIndex;
    let sep = -1;
    let end = -1;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '{') depth++;
      else if (c === '}') {
        if (depth === 0 && text[i + 1] === '}') {
          end = i;
          break;
        }
        if (depth > 0) depth--;
      } else if (c === ':' && depth === 0 && text[i + 1] === ':' && sep < 0) sep = i;
    }
    if (end < 0) continue;
    const bodyStart = open.lastIndex;
    const answer = sep >= 0 ? text.slice(bodyStart, sep) : text.slice(bodyStart, end);
    const hint = sep >= 0 ? text.slice(sep + 2, end) : undefined;
    out.push({ start: m.index, end: end + 2, n: Number(m[1]), answer, ...(hint !== undefined ? { hint } : {}) });
    open.lastIndex = end + 2;
  }
  return out;
}

/** Ersetzt jede Lücke durch das Ergebnis von `fn`. */
export function replaceClozes(text: string, fn: (c: ClozeMatch) => string): string {
  let out = '';
  let pos = 0;
  for (const c of findClozes(text)) {
    out += text.slice(pos, c.start) + fn(c);
    pos = c.end;
  }
  return out + text.slice(pos);
}

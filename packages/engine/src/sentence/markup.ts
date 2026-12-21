/*
 * Auszeichnung eines Satzes (Notiztyp „Brett & Blatt: Satz“):
 *   [Der alte Hund]{S} [bellt]{P}      Spanne mit Kennung
 *   [Der [alte]{Attr} Hund]{S}         Spannen dürfen ineinander stehen, aber sich nicht überkreuzen
 *   [hat]{P} laut [gebellt]{P+}        `+`: gehört zur vorigen Spanne derselben Kennung (geteiltes Prädikat)
 *   [ins Kino]                         Spanne ohne Kennung: ein Baustein beim Ordnen
 *   Ich weiß{,} dass du kommst.        Komma nötig; `{,?}` Komma freiwillig; `{-}` hier steht keins (Ablenker)
 *   Ich weiß{,:Nebensatz mit „dass“}   Erklärung der Stelle hinter dem Doppelpunkt
 * Ein Wort ist, was zwischen Leerzeichen steht; Satzzeichen am Rand gehören nicht dazu. Eine Klammer mitten im Wort trennt es ohne
 * Leerzeichen (`[l’]{Art}[amour]{N}`). Reine Logik ohne Fremdcode, geteilt von Browser und Server.
 */

export interface SentenceToken {
  /** Text mit anhängenden Satzzeichen. */
  text: string;
  /** Steht vor dem Wort ein Leerzeichen? (Beim ersten: nein.) */
  space: boolean;
}

export type Range = readonly [from: number, to: number];

export interface SentenceSpan {
  /** Kennung; null bei einem Baustein. */
  code: string | null;
  /** Wortbereiche (beide Grenzen eingeschlossen); mehrere bei `+`. */
  ranges: Range[];
}

export interface SentenceGap {
  /** Nach dem Wort mit dieser Nummer (ab 0). */
  after: number;
  kind: 'comma' | 'optional' | 'none';
  note?: string;
}

export interface ParsedSentence {
  tokens: SentenceToken[];
  spans: SentenceSpan[];
  gaps: SentenceGap[];
}

/** Fehler in der Auszeichnung, mit deutscher Meldung. */
export class SentenceError extends Error {}

/** So lang darf ein Satz ohne Auszeichnung sein (Antworten der Option `lern` fassen 200 Zeichen). */
export const SENTENCE_MAX = 180;

const HAS_WORD = /[\p{L}\p{N}]/u;

/** Liest die Auszeichnung; wirft `SentenceError`. */
export function parseSentence(source: string): ParsedSentence {
  const text = source.replace(/\s+/g, ' ').trim();
  let plain = '';
  const open: { start: number; order: number }[] = [];
  const raw: { start: number; end: number; code: string | null; joined: boolean; order: number }[] = [];
  const marks: { at: number; kind: SentenceGap['kind']; note?: string }[] = [];
  let order = 0;
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (c === '[') {
      open.push({ start: plain.length, order: order++ });
      i++;
    } else if (c === ']') {
      const start = open.pop();
      if (!start) throw new SentenceError('„]“ ohne „[“ davor');
      i++;
      // `[…]{Kennung}`; folgt eine Kommastelle, ist es ein Baustein.
      const m = /^\{([^{}]*)\}/.exec(text.slice(i));
      let code: string | null = null;
      let joined = false;
      if (m && !/^(?:,|-)/.test(m[1]!)) {
        code = m[1]!.trim();
        if (code.endsWith('+')) {
          joined = true;
          code = code.slice(0, -1).trim();
        }
        if (!code) throw new SentenceError('leere Kennung „{}“');
        i += m[0].length;
      }
      raw.push({ start: start.start, end: plain.length, code, joined, order: start.order });
    } else if (c === '{') {
      const m = /^\{(,\?|,|-)(?::([^{}]*))?\}/.exec(text.slice(i));
      if (!m) throw new SentenceError(`„${text.slice(i, i + 12)}“ verstehe ich nicht: Eine Kennung steht direkt hinter „]“, eine Kommastelle ist {,} {,?} oder {-}`);
      marks.push({ at: plain.length, kind: m[1] === ',' ? 'comma' : m[1] === ',?' ? 'optional' : 'none', ...(m[2]?.trim() ? { note: m[2].trim() } : {}) });
      i += m[0].length;
    } else if (c === '}') throw new SentenceError('„}“ ohne „{“ davor');
    else if ('|¦【】⟨⟩'.includes(c)) throw new SentenceError(`Das Zeichen „${c}“ ist im Satz nicht erlaubt`);
    else {
      plain += c;
      i++;
    }
  }
  if (open.length) throw new SentenceError('„[“ ohne „]“');
  if (!HAS_WORD.test(plain)) throw new SentenceError('Der Satz ist leer');
  if (plain.length > SENTENCE_MAX) throw new SentenceError(`Der Satz ist zu lang (${plain.length} Zeichen, höchstens ${SENTENCE_MAX})`);

  // Wörter: an Leerzeichen, dazu an Klammern mitten im Wort, wenn auf beiden Seiten Buchstaben stehen.
  const cuts = new Set(raw.flatMap((s) => [s.start, s.end]));
  const pieces: { start: number; end: number; space: boolean }[] = [];
  for (const m of plain.matchAll(/\S+/g)) {
    let start = m.index;
    const end = start + m[0].length;
    let first = true;
    for (let at = start + 1; at < end; at++) {
      if (!cuts.has(at) || !HAS_WORD.test(plain.slice(start, at)) || !HAS_WORD.test(plain.slice(at, end))) continue;
      pieces.push({ start, end: at, space: first && pieces.length > 0 });
      start = at;
      first = false;
    }
    pieces.push({ start, end, space: first && pieces.length > 0 });
  }
  const tokens = pieces.map((p): SentenceToken => ({ text: plain.slice(p.start, p.end), space: p.space }));

  const spans: SentenceSpan[] = [];
  for (const s of [...raw].sort((a, b) => a.order - b.order)) {
    const inside = pieces.flatMap((p, i) => (p.end > s.start && p.start < s.end && HAS_WORD.test(plain.slice(Math.max(p.start, s.start), Math.min(p.end, s.end))) ? [i] : []));
    if (!inside.length) throw new SentenceError('Eine Klammer „[ ]“ enthält kein Wort');
    const range: Range = [inside[0]!, inside[inside.length - 1]!];
    if (s.joined) {
      const before = [...spans].reverse().find((x) => x.code === s.code);
      if (!before) throw new SentenceError(`„{${s.code}+}“ braucht davor eine Spanne mit {${s.code}}`);
      before.ranges.push(range);
    } else spans.push({ code: s.code, ranges: [range] });
  }

  const gaps = marks.map((g): SentenceGap => {
    const after = pieces.findIndex((p) => p.end === g.at);
    if (after < 0 || after === pieces.length - 1 || !tokens[after + 1]!.space) throw new SentenceError('Eine Kommastelle steht direkt hinter einem Wort und vor einem Leerzeichen, nicht am Satzende');
    if (/,$/.test(tokens[after]!.text)) throw new SentenceError('Vor einer Kommastelle steht schon ein Komma');
    return { after, kind: g.kind, ...(g.note ? { note: g.note } : {}) };
  });
  if (new Set(gaps.map((g) => g.after)).size !== gaps.length) throw new SentenceError('Zwei Kommastellen an derselben Stelle');
  return { tokens, spans, gaps };
}

/** Ist das ein Wort (nicht nur ein Satzzeichen wie „–“)? */
export const isWord = (token: SentenceToken): boolean => HAS_WORD.test(token.text);

/** Text ohne Satzzeichen am Rand: „„Hund,“ → „Hund“; Auslassungszeichen am Ende bleiben („l’“). */
export function coreText(text: string): string {
  const cut = text.replace(/^[^\p{L}\p{N}'’]+/u, '').replace(/[^\p{L}\p{N}\p{M}'’]+$/u, '');
  return /^['’].*['’]$/.test(cut) ? cut.slice(1, -1) : cut;
}

/** Der Satz als Text; `marks` setzt je Wortnummer etwas dahinter (`,` oder `(,)`). */
export function joinTokens(tokens: readonly SentenceToken[], marks: ReadonlyMap<number, string> = new Map()): string {
  return tokens.map((t, i) => `${t.space && i > 0 ? ' ' : ''}${t.text}${marks.get(i) ?? ''}`).join('');
}

/** Text eines Wortbereichs ohne Satzzeichen am Rand. */
export const rangeText = (tokens: readonly SentenceToken[], [from, to]: Range): string => coreText(joinTokens(tokens.slice(from, to + 1)));

const same = (a: string, b: string): boolean => a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de');

/**
 * Eindeutiger Name eines Wortbereichs als Antwort: sein Text, und wenn er im Satz mehrfach vorkommt, mit der Nummer davor
 * (`2. „die“`). Oberfläche und Prüfung bilden Antworten nur hiermit.
 */
export function rangeLabel(tokens: readonly SentenceToken[], range: Range): string {
  const text = rangeText(tokens, range);
  const length = range[1] - range[0];
  let count = 0;
  let mine = 0;
  for (let i = 0; i + length < tokens.length; i++) {
    if (!isWord(tokens[i]!) || !isWord(tokens[i + length]!) || !same(rangeText(tokens, [i, i + length]), text)) continue;
    count++;
    if (i === range[0]) mine = count;
  }
  return count > 1 ? `${mine}. „${text}“` : text;
}

/** Name einer Kommastelle: `nach „weiß“`, bei mehrfachen Wörtern `nach dem 2. „die“`. */
export function gapLabel(tokens: readonly SentenceToken[], after: number): string {
  const label = rangeLabel(tokens, [after, after]);
  return /^\d+\. „/.test(label) ? `nach dem ${label}` : `nach „${label}“`;
}

/** Zeichen um eine hervorgehobene Stelle: `MathText` macht daraus eine Markierung, `mathToPlain` »…«, der Vorleser nennt sie am Ende. */
export const MARK_OPEN = '【';
export const MARK_CLOSE = '】';

/** Der Satz mit hervorgehobenen Bereichen; Satzzeichen am Rand bleiben außerhalb. */
export function markSentence(tokens: readonly SentenceToken[], ranges: readonly Range[]): string {
  const starts = new Set(ranges.map((r) => r[0]));
  const ends = new Set(ranges.map((r) => r[1]));
  return joinTokens(
    tokens.map((t, i) => {
      const at = t.text.indexOf(coreText(t.text));
      const end = at + coreText(t.text).length;
      return { ...t, text: `${t.text.slice(0, at)}${starts.has(i) ? MARK_OPEN : ''}${t.text.slice(at, end)}${ends.has(i) ? MARK_CLOSE : ''}${t.text.slice(end)}` };
    }),
  );
}

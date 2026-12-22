import { coreText, gapLabel, isWord, joinTokens, rangeLabel, type Range, type SentenceToken } from './markup';

/*
 * Antwort-Werkzeug `satz(<modus>; <zusatz>; <Wörter>)`: im Satz antippen statt tippen. Es entsteht nur aus Satz-Notizen (`questions.ts`),
 * nie aus Aufgabenvorlagen. Wörter trennt „|“, ohne Leerzeichen dazwischen „¦“.
 *   satz(wort; -; Der|alte|Hund|bellt.)           ein Wort
 *   satz(woerter; -; …)                           mehrere Wörter
 *   satz(spanne; -; …)                            zusammenhängende Wörter von–bis
 *   satz(komma; 3,5; …)                           alle fehlenden Kommas; die Zahlen sind Stellen, an denen ein Komma freiwillig ist
 *   satz(stelle; -; …)                            die eine Stelle, an der ein Komma fehlt
 *   satz(ordnen; . <Prüfsummen>; ins Kino|ich|…)  Bausteine ordnen; Schlusszeichen, dazu Prüfsummen weiterer richtiger Reihenfolgen
 *
 * Die Lösung steht nicht im Aufruf. Getippte Antworten sind in den Spielen auf 40 Zeichen begrenzt und werden mit Tippfehler-Toleranz geprüft;
 * beides passt nicht zu ganzen Sätzen. Deshalb gibt das Werkzeug den Anfang des Antworttextes und eine Prüfsumme des ganzen ab
 * (`Ich weiß, dass du kommst. ⟨1a2b3c4d⟩`), `checkTypedAnswer` vergleicht dann nur die Prüfsumme (`sentenceCodeMatches`).
 */

export const SENTENCE_MODES = ['wort', 'woerter', 'spanne', 'komma', 'stelle', 'ordnen'] as const;
export type SentenceMode = (typeof SENTENCE_MODES)[number];

export interface SentenceTask {
  mode: SentenceMode;
  /** Die Wörter; beim Ordnen die gemischten Bausteine. */
  tokens: SentenceToken[];
  /** Nur `komma`: Stellen mit freiwilligem Komma. */
  optional: number[];
  /** Nur `ordnen`: Schlusszeichen des Satzes. */
  end: string;
  /** Nur `ordnen`: Prüfsumme der Lösung und der weiteren richtigen Reihenfolgen (leer, wenn es keine weiteren gibt). */
  orders: string[];
}

export const SENTENCE_TOOL_MAX = 600;

/** Prüfsumme (FNV-1a, 32 Bit) als acht Hex-Ziffern. */
export function sentenceDigest(text: string): string {
  let h = 0x811c9dc5;
  for (const c of new TextEncoderLite(text.replace(/\s+/g, ' ').trim().normalize('NFC'))) {
    h ^= c;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
/** Zeichen als Zahlenfolge (UTF-16, je zwei Bytes); ohne `TextEncoder`, den manche Umgebungen nicht haben. */
class TextEncoderLite implements Iterable<number> {
  constructor(private readonly text: string) {}
  *[Symbol.iterator](): Iterator<number> {
    for (let i = 0; i < this.text.length; i++) {
      const c = this.text.charCodeAt(i);
      yield c & 0xff;
      yield c >> 8;
    }
  }
}

const CODE = /⟨([0-9a-f]{8})⟩$/;
const SHOWN = 28;

/** Abgabe des Werkzeugs: lesbarer Anfang und Prüfsumme, höchstens 40 Zeichen. */
export function sentenceCode(answer: string): string {
  const shown = answer.length > SHOWN ? `${answer.slice(0, SHOWN - 1).trimEnd()}…` : answer;
  return `${shown} ⟨${sentenceDigest(answer)}⟩`;
}

/** Vergleicht eine Abgabe des Werkzeugs mit einer Antwort; null, wenn der Text keine solche Abgabe ist. */
export function sentenceCodeMatches(input: string, answer: string): boolean | null {
  const m = CODE.exec(input.trim());
  return m ? m[1] === sentenceDigest(answer) : null;
}

export function sentenceToolCode(task: SentenceTask): string {
  const words = task.tokens.map((t, i) => `${i === 0 ? '' : t.space ? '|' : '¦'}${t.text}`).join('');
  const extra = task.mode === 'komma' ? task.optional.join(',') : task.mode === 'ordnen' ? [task.end.replace(/^\s+/, '_'), ...task.orders].join(' ').trim() : '';
  return `satz(${task.mode}; ${extra || '-'}; ${words})`;
}

/** Liest einen Aufruf `satz(…)`; eine deutsche Meldung, wenn er nicht taugt. */
export function buildSentenceTask(spec: string): SentenceTask | string {
  const m = /^satz\(\s*([a-z]+)\s*;\s*([^;]*?)\s*;\s*([\s\S]+)\)$/.exec(spec.trim());
  if (!m || spec.length > SENTENCE_TOOL_MAX) return 'Werkzeug satz: erwartet z. B. satz(wort; -; Der|Hund|bellt.).';
  const mode = m[1] as SentenceMode;
  if (!SENTENCE_MODES.includes(mode)) return `Werkzeug satz: Den Modus „${m[1]}“ gibt es nicht (${SENTENCE_MODES.join(', ')}).`;
  const tokens: SentenceToken[] = [];
  for (const part of m[3]!.matchAll(/([|¦]?)([^|¦]+)/g)) tokens.push({ text: part[2]!, space: part[1] === '|' });
  if (tokens.length < 2 || tokens.length > 60) return 'Werkzeug satz: 2 bis 60 Wörter erwartet.';
  const extra = m[2] === '-' ? '' : m[2]!;
  const optional = mode === 'komma' && extra ? extra.split(',').map(Number) : [];
  if (optional.some((n) => !Number.isInteger(n) || n < 0 || n >= tokens.length - 1)) return 'Werkzeug satz: unbekannte Stelle.';
  let end = '';
  let orders: string[] = [];
  if (mode === 'ordnen') {
    const parts = extra.split(/\s+/).filter(Boolean);
    orders = parts.filter((p) => /^[0-9a-f]{8}$/.test(p));
    // „_“ steht für das Leerzeichen vor dem Schlusszeichen (Französisch: „Où vas-tu ?“).
    end = (parts.find((p) => !/[\p{L}\p{N}]/u.test(p)) ?? '').replace(/^_/, ' ');
  }
  return { mode, tokens, optional, end, orders };
}

// ---------------------------------------------------------------- Antworttext aus der Auswahl

/** Wörter zum Antippen bzw. (Kommas) Stellen zwischen zwei Wörtern. */
export function sentenceTargets(task: Pick<SentenceTask, 'mode' | 'tokens'>): number[] {
  if (task.mode === 'komma' || task.mode === 'stelle') return task.tokens.flatMap((t, i) => (i < task.tokens.length - 1 && task.tokens[i + 1]!.space && isWord(t) && !/(?:,|\(,\))$/.test(t.text) ? [i] : []));
  return task.tokens.flatMap((t, i) => (isWord(t) ? [i] : []));
}

export const setLabel = (tokens: readonly SentenceToken[], words: readonly number[]): string => [...words].sort((a, b) => a - b).map((i) => rangeLabel(tokens, [i, i])).join(', ');

/** Der Satz mit gesetzten Kommas; freiwillige Stellen stehen immer als „(,)“, gleich ob gesetzt. */
export function commaText(tokens: readonly SentenceToken[], commas: readonly number[], optional: readonly number[]): string {
  const marks = new Map<number, string>(commas.map((i) => [i, ',']));
  for (const i of optional) marks.set(i, '(,)');
  return joinTokens(tokens, marks);
}

/** Ein Satz aus geordneten Bausteinen: großer Anfang, Schlusszeichen. */
export function orderText(chunks: readonly string[], end: string): string {
  const text = chunks.join(' ');
  return text.charAt(0).toLocaleUpperCase('de') + text.slice(1) + end;
}
/** Vergleichsform einer Reihenfolge: Groß-/Kleinschreibung und Schlusszeichen zählen nicht. */
export const orderKey = (text: string): string => coreText(text).toLocaleLowerCase('de');

/**
 * Antworttext zu einer Auswahl: Wortnummern (`wort`, `woerter`; bei `spanne` erstes und letztes), Kommastellen oder die gewählten Bausteine
 * in ihrer Reihenfolge. Derselbe Text steht als `correct` in der Auswahlfrage.
 */
export function sentenceAnswer(task: SentenceTask, chosen: readonly number[]): string {
  const { tokens, mode } = task;
  if (mode === 'komma') return commaText(tokens, chosen, task.optional);
  if (mode === 'ordnen') return orderText(chosen.map((i) => tokens[i]!.text), task.end);
  if (chosen.length === 0) return '';
  if (mode === 'stelle') return gapLabel(tokens, chosen[0]!);
  if (mode === 'spanne') return rangeLabel(tokens, [Math.min(...chosen), Math.max(...chosen)]);
  return setLabel(tokens, chosen);
}

/** Beim Ordnen: der bisher gelegte Satz zum Anzeigen; das Schlusszeichen erst, wenn alle Bausteine liegen. */
export const orderSentence = (task: SentenceTask, chosen: readonly number[]): string => orderText(chosen.map((i) => task.tokens[i]!.text), chosen.length === task.tokens.length ? task.end : '');

/** Was das Werkzeug abgibt; eine weitere richtige Reihenfolge gilt als die Lösung. */
export function sentenceSubmit(task: SentenceTask, chosen: readonly number[]): string {
  const answer = sentenceAnswer(task, chosen);
  const code = sentenceCode(answer);
  if (task.mode !== 'ordnen' || task.orders.length < 2 || !task.orders.slice(1).includes(sentenceDigest(orderKey(answer)))) return code;
  return code.replace(CODE, `⟨${task.orders[0]}⟩`);
}

// ---------------------------------------------------------------- Rückmeldung je Stelle

/** Stand einer Stelle nach der Antwort: richtig gewählt, falsch gewählt, übersehen. */
export type PlaceState = 'right' | 'wrong' | 'missed';

/** Die Auswahl, die zur Lösung `correct` gehört (Umkehrung von `sentenceAnswer`); null, wenn keine passt. */
export function sentenceSolution(task: SentenceTask, correct: string): number[] | null {
  const targets = sentenceTargets(task);
  const { tokens } = task;
  switch (task.mode) {
    case 'wort':
    case 'woerter': {
      const words = correct.split(', ');
      const found = targets.filter((i) => words.includes(rangeLabel(tokens, [i, i])));
      return found.length === words.length ? found : null;
    }
    case 'spanne':
      for (const from of targets) for (const to of targets) if (to >= from && rangeLabel(tokens, [from, to]) === correct) return range([from, to]);
      return null;
    case 'stelle': {
      const at = targets.find((i) => gapLabel(tokens, i) === correct);
      return at === undefined ? null : [at];
    }
    case 'komma': {
      // Wort für Wort am Lösungssatz entlang: Steht dahinter ein Komma?
      let pos = 0;
      const out: number[] = [];
      for (let i = 0; i < tokens.length; i++) {
        const t = `${i > 0 && tokens[i]!.space ? ' ' : ''}${tokens[i]!.text}`;
        if (!correct.startsWith(t, pos)) return null;
        pos += t.length;
        if (correct.startsWith('(,)', pos)) pos += 3;
        else if (correct[pos] === ',') {
          pos++;
          out.push(i);
        }
      }
      return out;
    }
    case 'ordnen': {
      const used: number[] = [];
      let rest = orderKey(correct);
      while (rest) {
        const next = tokens.findIndex((t, i) => !used.includes(i) && (rest === t.text.toLocaleLowerCase('de') || rest.startsWith(`${t.text.toLocaleLowerCase('de')} `)));
        if (next < 0) return null;
        used.push(next);
        rest = rest.slice(tokens[next]!.text.length).trimStart();
      }
      return used;
    }
  }
}

const range = ([from, to]: Range): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Je Stelle, ob sie richtig, falsch oder übersehen ist (freiwillige Kommas zählen nie als falsch). Beim Ordnen je Platz in der Reihe. */
export function reviewSentence(task: SentenceTask, correct: string, chosen: readonly number[] | null): Map<number, PlaceState> {
  const solution = sentenceSolution(task, correct);
  const out = new Map<number, PlaceState>();
  if (!solution) return out;
  if (task.mode === 'ordnen') {
    // Gleiche Bausteine sind austauschbar: verglichen wird ihr Text.
    chosen?.forEach((c, at) => out.set(at, solution[at] !== undefined && task.tokens[solution[at]!]!.text === task.tokens[c]!.text ? 'right' : 'wrong'));
    return out;
  }
  const picked = chosen === null ? null : task.mode === 'spanne' && chosen.length ? range([Math.min(...chosen), Math.max(...chosen)]) : chosen;
  for (const i of solution) out.set(i, picked === null || picked.includes(i) ? 'right' : 'missed');
  for (const i of picked ?? []) if (!solution.includes(i) && !task.optional.includes(i)) out.set(i, 'wrong');
  return out;
}

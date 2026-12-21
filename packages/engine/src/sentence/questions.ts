import type { Rng } from '../random';
import { FREE_GROUP, LABEL_CODE, labelsOverlap, SENTENCE_GROUPS, SENTENCE_TASKS, withZu, type SentenceGroup, type SentenceLabel } from './labels';
import { gapLabel, isWord, joinTokens, markSentence, parseSentence, rangeLabel, rangeText, SENTENCE_MAX, SentenceError, type ParsedSentence, type Range, type SentenceGap, type SentenceSpan, type SentenceToken } from './markup';
import { commaText, orderKey, orderText, sentenceDigest, sentenceToolCode, setLabel, type SentenceTask } from './tool';

/*
 * Aus einer Satz-Notiz werden gewöhnliche Auswahlfragen (`sentenceQuestions`), damit jedes Lernspiel mit Auswahlfragen sie nehmen kann. Beim
 * Tippen zeigt die Oberfläche statt des Eingabefelds das Werkzeug `satz(…)` (`tool.ts`); beide Wege haben dieselbe richtige Antwort.
 * Wer eine Kennung vergibt, muss sie an allen zutreffenden Stellen des Satzes vergeben: Alles Übrige gilt als falsch.
 */

/** Felder einer Satz-Notiz als Text. */
export interface SentenceSource {
  /** Satz mit Auszeichnung. */
  text: string;
  /** Wert des Feldes „Aufgabe“. */
  task: string;
  /** Feld „Kennungen“: `Kürzel=Name` (eigene) oder nur `Kürzel` (Auswahl der Antworten begrenzen). */
  names?: readonly string[];
  /** Feld „Weitere“: weitere richtige Reihenfolgen, `- Baustein` (Ablenker), `! falscher Satz`. */
  more?: readonly string[];
  /** Vorgabe, z. B. die Übersetzung. */
  given?: string;
  info?: string;
}

export interface SentenceQuestion {
  /** Teil der Kennung hinter der guid, z. B. `was-2`, `finde-Adj`, `komma`, `stelle-1`, `ordnen`. */
  key: string;
  question: string;
  correct: string;
  wrong: string[];
  tool?: string;
  info?: string;
}

/** Höchstens so viele Fragen entstehen je Satz und Ableitung (sonst füllt ein langer Satz die ganze Partie). */
export const QUESTIONS_PER_SENTENCE = 6;
const TEXT_MAX = 590;
/** So lang darf eine Falschantwort in der Option `lern` sein. */
const ANSWER_MAX = 200;

const clip = (text: string, max = TEXT_MAX): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const quote = (text: string): string => `„${text}“`;

interface Compiled {
  parsed: ParsedSentence;
  kind: 'label' | 'komma' | 'ordnen';
  group: SentenceGroup;
  labels: Map<string, SentenceLabel>;
  /** Kennungen, die als Falschantwort in Frage kommen (Feld „Kennungen“ ohne `=`); leer: alle der Gruppe. */
  allowed: string[];
  given?: string;
  orders: string[];
  extras: string[];
  bad: string[];
}

function compile(source: SentenceSource): Compiled {
  const [head, ...tail] = source.task.split(':');
  const task = head!.trim().toLowerCase();
  if (!SENTENCE_TASKS.includes(task)) throw new SentenceError(`Aufgabe „${source.task}“ gibt es nicht (${SENTENCE_TASKS.join(', ')})`);
  const ask = tail.join(':').trim();
  if (ask && task !== 'frei') throw new SentenceError('Nur „frei“ darf eine eigene Frage hinter dem Doppelpunkt haben');
  const parsed = parseSentence(source.text);
  const given = source.given?.trim();
  if (given && given.length > SENTENCE_MAX) throw new SentenceError(`Die Vorgabe ist zu lang (höchstens ${SENTENCE_MAX} Zeichen)`);
  const base = { parsed, labels: new Map<string, SentenceLabel>(), allowed: [] as string[], ...(given ? { given } : {}), orders: [] as string[], extras: [] as string[], bad: [] as string[] };
  const more = (source.more ?? []).map((l) => l.trim()).filter(Boolean);

  if (task === 'komma') {
    if (!parsed.gaps.length) throw new SentenceError('Aufgabe komma: Der Satz hat keine Kommastelle ({,}, {,?} oder {-})');
    if (more.length) throw new SentenceError('Das Feld „Weitere“ gibt es nur bei der Aufgabe ordnen');
    return { ...base, kind: 'komma', group: FREE_GROUP };
  }
  if (parsed.gaps.some((g) => g.kind !== 'comma')) throw new SentenceError('{,?} und {-} gibt es nur bei der Aufgabe komma');
  // Sonst ist {,} ein gewöhnliches Komma.
  const tokens = parsed.tokens.map((t, i) => (parsed.gaps.some((g) => g.after === i) ? { ...t, text: `${t.text},` } : t));
  base.parsed = { ...parsed, tokens, gaps: [] };

  if (task === 'ordnen') {
    for (const line of more) {
      if (line.startsWith('-')) base.extras.push(line.slice(1).trim());
      else if (line.startsWith('!')) base.bad.push(line.slice(1).trim());
      else base.orders.push(line.replace(/^=\s*/, ''));
    }
    if ([...base.orders, ...base.extras, ...base.bad].some((l) => !l || l.length > SENTENCE_MAX || /[|¦;]/.test(l) && base.extras.includes(l))) throw new SentenceError('Feld „Weitere“: leere, zu lange oder unerlaubte Zeile');
    const { chunks, end } = chunksOf(base.parsed);
    if (chunks.length < 3) throw new SentenceError('Aufgabe ordnen: mindestens drei Bausteine');
    const main = orderKey(orderText(chunks, end));
    if (base.bad.some((b) => [main, ...base.orders.map(orderKey)].includes(orderKey(b)))) throw new SentenceError('Feld „Weitere“: Ein Satz mit „!“ ist zugleich als richtig angegeben');
    return { ...base, kind: 'ordnen', group: FREE_GROUP };
  }

  if (more.length) throw new SentenceError('Das Feld „Weitere“ gibt es nur bei der Aufgabe ordnen');
  const group = SENTENCE_GROUPS[task] ?? { ...FREE_GROUP, ...(ask ? { what: ask } : {}) };
  for (const l of group.labels) base.labels.set(l.code, l);
  for (const line of source.names ?? []) {
    const at = line.indexOf('=');
    const code = (at < 0 ? line : line.slice(0, at)).trim();
    if (!LABEL_CODE.test(code)) throw new SentenceError(`Kennung „${code}“: nur Buchstaben, Ziffern, Punkt und Bindestrich, höchstens 16 Zeichen`);
    if (at < 0) {
      if (!base.labels.has(code)) throw new SentenceError(`Kennung „${code}“ gibt es bei der Aufgabe ${task} nicht; eigene schreibt man als „${code}=Name“`);
      base.allowed.push(code);
    } else {
      const name = line.slice(at + 1).trim();
      if (!name || name.length > 80) throw new SentenceError(`Kennung „${code}“: Name fehlt oder ist zu lang`);
      base.labels.set(code, { code, name });
      base.allowed.push(code);
    }
  }
  // Eigene Kennungen ergänzen die Gruppe; begrenzt wird nur, wenn auch eingebaute genannt sind (oder es keine gibt).
  if (group.labels.length && !(source.names ?? []).some((l) => !l.includes('='))) base.allowed = [];
  const labelled = parsed.spans.filter((s) => s.code !== null);
  for (const s of labelled) {
    if (base.labels.has(s.code!)) continue;
    const other = Object.entries(SENTENCE_GROUPS).find(([, g]) => g.labels.some((l) => l.code === s.code))?.[0];
    throw new SentenceError(other ? `Kennung „${s.code}“ gehört zur Aufgabe ${other}, nicht zu ${task}` : `Kennung „${s.code}“ ist nicht bekannt; eigene stehen im Feld „Kennungen“ als „${s.code}=Name“`);
  }
  if (!labelled.length) throw new SentenceError(`Aufgabe ${task}: Im Satz ist nichts mit einer Kennung markiert`);
  if (base.labels.size < 2) throw new SentenceError('Es braucht mindestens zwei Kennungen, damit es falsche Antworten gibt');
  return { ...base, kind: 'label', group, labels: base.labels };
}

/** Deutsche Meldung, warum eine Satz-Notiz nicht taugt; null, wenn sie Fragen liefert. */
export function sentenceProblem(source: SentenceSource): string | null {
  try {
    compile(source);
    return null;
  } catch (e) {
    if (e instanceof SentenceError) return e.message;
    throw e;
  }
}

/** Die Fragen eines Satzes, höchstens `QUESTIONS_PER_SENTENCE`; leer bei fehlerhafter Auszeichnung. Gleicher Seed, gleiche Fragen. */
export function sentenceQuestions(source: SentenceSource, rng: Rng, wrongCount = 3): SentenceQuestion[] {
  let c: Compiled;
  try {
    c = compile(source);
  } catch (e) {
    if (e instanceof SentenceError) return [];
    throw e;
  }
  const all = (c.kind === 'komma' ? commaQuestions(c, rng, wrongCount) : c.kind === 'ordnen' ? orderQuestions(c, rng, wrongCount) : labelQuestions(c, rng, wrongCount)).filter((q) => q.wrong.length > 0);
  const keep = new Set(rng.shuffle(all.map((_, i) => i)).slice(0, QUESTIONS_PER_SENTENCE));
  const info = clip([source.info?.trim(), legend(c)].filter(Boolean).join(' '));
  return all.filter((_, i) => keep.has(i)).map((q) => ({ ...q, question: clip(q.question), ...(info ? { info } : {}) }));
}

/** Rückmeldung je Stelle: welche Stelle was ist bzw. warum dort ein Komma steht. */
function legend(c: Compiled): string {
  const { tokens, spans, gaps } = c.parsed;
  if (c.kind === 'komma')
    return gaps
      .filter((g) => g.kind !== 'none' || g.note)
      .map((g) => `${upper(gapLabel(tokens, g.after))}: ${g.kind === 'comma' ? 'Komma' : g.kind === 'optional' ? 'Komma freiwillig' : 'kein Komma'}${g.note ? ` (${g.note})` : ''}.`)
      .join(' ');
  if (c.kind === 'ordnen') return c.orders.length ? `Auch richtig: ${c.orders.map(quote).join(', ')}.` : '';
  const parts = spans.filter((s) => s.code).map((s) => `${quote(s.ranges.map((r) => rangeText(tokens, r)).join(' … '))} = ${c.labels.get(s.code!)!.name}`);
  return parts.length ? `${parts.join('; ')}.` : '';
}
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

// ---------------------------------------------------------------- Kennungen

const rangesEqual = (a: SentenceSpan, b: SentenceSpan): boolean => JSON.stringify(a.ranges) === JSON.stringify(b.ranges);
const inRanges = (i: number, ranges: readonly Range[]): boolean => ranges.some(([from, to]) => i >= from && i <= to);

function labelQuestions(c: Compiled, rng: Rng, wrongCount: number): SentenceQuestion[] {
  const { tokens, spans } = c.parsed;
  const { group } = c;
  const suffix = c.given ? ` (Übersetzung: ${quote(c.given)})` : '';
  const out: SentenceQuestion[] = [];
  const labelled = spans.filter((s): s is SentenceSpan & { code: string } => s.code !== null);
  const present = [...new Set(labelled.map((s) => s.code))];

  // „Was ist markiert?“ je Spanne
  spans.forEach((s, n) => {
    if (!s.code) return;
    const label = c.labels.get(s.code)!;
    const here = labelled.filter((o) => rangesEqual(o, s)).map((o) => c.labels.get(o.code)!);
    const fits = (l: SentenceLabel): boolean => !here.some((h) => labelsOverlap(h, l)) && l.name !== label.name;
    const pool = [...c.labels.values()].filter((l) => fits(l) && (!c.allowed.length || c.allowed.includes(l.code)));
    // Erst höchstens zwei Kennungen aus demselben Satz, dann die üblichen, zuletzt die seltenen.
    const near = rng.shuffle(pool.filter((l) => present.includes(l.code))).slice(0, 2);
    const rest = pool.filter((l) => !near.includes(l));
    const wrong = [...near, ...rng.shuffle(rest.filter((l) => !l.rare)), ...rng.shuffle(rest.filter((l) => l.rare))].map((l) => l.name);
    out.push({ key: `was-${n + 1}`, question: `${group.what} ${quote(markSentence(tokens, s.ranges))}${suffix}`, correct: label.name, wrong: [...new Set(wrong)].slice(0, wrongCount) });
  });

  // „Welches Wort ist …?“ je Kennung
  for (const code of present) {
    const label = c.labels.get(code)!;
    // Steht ein Oberbegriff im Satz, könnten dessen Wörter auch dazugehören: dann nicht fragen.
    if (label.parent && present.includes(label.parent)) continue;
    const mine = labelled.filter((s) => s.code === code || c.labels.get(s.code)!.parent === code);
    const fill = (text: string): string => text.replace('{one}', label.one ?? label.name).replace('{many}', label.many ?? label.name).replace('{zu}', label.one ? withZu(label.one) : `hierzu: ${label.name}`).replace('{name}', label.name);
    const whole = mine.length === 1 && mine[0]!.ranges.length === 1 ? mine[0]!.ranges[0]! : null;
    const ask = (question: string): string => `${fill(question)} ${quote(joinTokens(tokens))}${suffix}`;
    if (whole && (group.unit === 'span' || whole[0] !== whole[1])) {
      const correct = rangeLabel(tokens, whole);
      out.push({ key: `finde-${code}`, question: ask(group.findOne), correct, wrong: wrongRanges(tokens, whole, labelled.filter((s) => !mine.includes(s)), rng, wrongCount), tool: sentenceToolCode(taskOf('spanne', tokens)) });
      continue;
    }
    const words = tokens.flatMap((t, i) => (isWord(t) && mine.some((s) => inRanges(i, s.ranges)) ? [i] : []));
    const others = tokens.flatMap((t, i) => (isWord(t) && !words.includes(i) ? [i] : []));
    const marked = others.filter((i) => labelled.some((s) => inRanges(i, s.ranges)));
    const pool = [...rng.shuffle(marked), ...rng.shuffle(others.filter((i) => !marked.includes(i)))];
    if (words.length === 1) {
      out.push({ key: `finde-${code}`, question: ask(group.findOne), correct: setLabel(tokens, words), wrong: pool.slice(0, wrongCount).map((i) => setLabel(tokens, [i])), tool: sentenceToolCode(taskOf('wort', tokens)) });
      continue;
    }
    const sets: number[][] = [];
    const drop = rng.pick(words);
    const without = words.filter((i) => i !== drop);
    if (pool[0] !== undefined) sets.push([...without, pool[0]]);
    sets.push(without);
    if (pool.length) sets.push([...words, pool[1] ?? pool[0]!]);
    for (const other of rng.shuffle(words).filter((i) => i !== drop)) sets.push(words.filter((i) => i !== other));
    const correct = setLabel(tokens, words);
    if (correct.length > ANSWER_MAX) continue;
    out.push({ key: `finde-${code}`, question: ask(mine.length === 1 ? group.findParts : group.findMany), correct, wrong: distinct(sets.map((s) => setLabel(tokens, s)), [correct], wrongCount), tool: sentenceToolCode(taskOf('woerter', tokens)) });
  }
  return out;
}

const taskOf = (mode: SentenceTask['mode'], tokens: readonly SentenceToken[], rest: Partial<SentenceTask> = {}): SentenceTask => ({ mode, tokens: [...tokens], optional: [], end: '', orders: [], ...rest });

const distinct = (texts: readonly string[], not: readonly string[], count: number): string[] => [...new Set(texts)].filter((t) => t && t.length <= ANSWER_MAX && !not.includes(t)).slice(0, count);

/** Falsche Teile: andere markierte Teile, dann der gesuchte Teil mit einem Wort zu wenig oder zu viel, dann einzelne Wörter. */
function wrongRanges(tokens: readonly SentenceToken[], right: Range, others: readonly SentenceSpan[], rng: Rng, count: number): string[] {
  const label = (r: Range): string => rangeLabel(tokens, r);
  const marked = rng.shuffle(others.flatMap((s) => s.ranges)).map(label);
  const near: Range[] = [];
  const [from, to] = right;
  const step = (i: number, by: 1 | -1): number => {
    let at = i + by;
    while (tokens[at] && !isWord(tokens[at]!)) at += by;
    return at;
  };
  if (from < to) near.push([step(from, 1), to], [from, step(to, -1)]);
  if (tokens[step(to, 1)]) near.push([from, step(to, 1)]);
  if (tokens[step(from, -1)]) near.push([step(from, -1), to]);
  const single = rng.shuffle(tokens.flatMap((t, i): Range[] => (isWord(t) && (i < from || i > to) ? [[i, i]] : [])));
  return distinct([...marked, ...rng.shuffle(near).map(label), ...single.map(label)], [label(right)], count);
}

// ---------------------------------------------------------------- Kommas

function commaQuestions(c: Compiled, rng: Rng, wrongCount: number): SentenceQuestion[] {
  const { tokens, gaps } = c.parsed;
  const of = (kind: SentenceGap['kind']): number[] => gaps.filter((g) => g.kind === kind).map((g) => g.after);
  const right = of('comma');
  const optional = of('optional');
  const suffix = `${c.given ? ` (Übersetzung: ${quote(c.given)})` : ''}`;
  const hint = optional.length ? ' (,) heißt: Dieses Komma ist freiwillig.' : '';
  const text = (commas: readonly number[]): string => commaText(tokens, commas, optional);
  // Ablenker: angegebene Stellen, dann übrige Lücken – zuerst die neben einem richtigen Komma.
  const free = tokens.flatMap((t, i) => (i < tokens.length - 1 && tokens[i + 1]!.space && isWord(t) && !/,$/.test(t.text) && !gaps.some((g) => g.after === i) ? [i] : []));
  const beside = free.filter((i) => right.includes(i - 1) || right.includes(i + 1));
  const decoys = [...rng.shuffle(of('none')), ...rng.shuffle(beside), ...rng.shuffle(free.filter((i) => !beside.includes(i)))];

  const sets: number[][] = [];
  if (right.length) {
    const drop = rng.pick(right);
    const without = right.filter((i) => i !== drop);
    sets.push(without);
    if (decoys[0] !== undefined) sets.push([...without, decoys[0]], [...right, decoys[1] ?? decoys[0]]);
    for (const other of rng.shuffle(right)) sets.push(right.filter((i) => i !== other));
    sets.push([]);
  }
  for (const d of decoys) sets.push([...right, d]);
  if (decoys.length > 1) sets.push([...right, decoys[0]!, decoys[1]!]);
  const correct = text(right);
  const out: SentenceQuestion[] = [
    {
      key: 'komma',
      question: `Wo gehören Kommas hin? Vielleicht fehlt auch keines. ${quote(joinTokens(tokens))}${suffix}${hint}`,
      correct,
      wrong: distinct(sets.map(text), [correct], wrongCount),
      tool: sentenceToolCode(taskOf('komma', tokens, { optional })),
    },
  ];
  // „Wo fehlt ein Komma?“ je Komma, die übrigen stehen schon da.
  right.forEach((at, n) => {
    const marks = new Set(right.filter((i) => i !== at));
    const shown = tokens.map((t, i) => (marks.has(i) ? { ...t, text: `${t.text},` } : optional.includes(i) ? { ...t, text: `${t.text}(,)` } : t));
    out.push({
      key: `stelle-${n + 1}`,
      question: `Wo fehlt ein Komma? ${quote(joinTokens(shown))}${suffix}${hint}`,
      correct: gapLabel(shown, at),
      wrong: distinct(decoys.map((i) => gapLabel(shown, i)), [gapLabel(shown, at)], wrongCount),
      tool: sentenceToolCode(taskOf('stelle', shown)),
    });
  });
  return out;
}

// ---------------------------------------------------------------- Ordnen

/** Bausteine: Klammern ohne Kennung (oder mit, sie zählt nicht), sonst jedes Wort; dazu das Schlusszeichen. */
function chunksOf(parsed: ParsedSentence): { chunks: string[]; end: string } {
  const { tokens } = parsed;
  // Nur äußere Klammern: Ein Baustein beginnt beim ersten Wort einer Klammer und reicht bis zu ihrem letzten.
  const chunks: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    let to = i;
    for (const s of parsed.spans) for (const [a, b] of s.ranges) if (a === i) to = Math.max(to, b);
    // Zusammengeschriebenes und alleinstehende Satzzeichen („Où vas-tu ?“) bleiben beim Wort davor.
    while (to + 1 < tokens.length && (!tokens[to + 1]!.space || !isWord(tokens[to + 1]!))) to++;
    chunks.push(joinTokens(tokens.slice(i, to + 1)));
    i = to + 1;
  }
  const last = chunks.length - 1;
  const end = /\s*[.!?…]+[“”"»]*$/.exec(chunks[last]!)?.[0] ?? '';
  chunks[last] = chunks[last]!.slice(0, chunks[last]!.length - end.length);
  return { chunks, end };
}

function orderQuestions(c: Compiled, rng: Rng, wrongCount: number): SentenceQuestion[] {
  const { chunks, end } = chunksOf(c.parsed);
  const correct = orderText(chunks, end);
  const valid = new Set([correct, ...c.orders].map(orderKey));
  const pool = [...chunks, ...c.extras];
  let mixed = rng.shuffle(pool);
  for (let i = 0; i < 5 && valid.has(orderKey(mixed.join(' '))); i++) mixed = rng.shuffle(pool);
  // Falsche Reihenfolgen: angegebene, dann vertauschte Nachbarn – zuerst ohne den Satzanfang, dessen Großschreibung verriete den Fehler.
  const swaps = chunks.slice(1).map((_, i) => i);
  const swap = (i: number): string => {
    const next = [...chunks];
    [next[i], next[i + 1]] = [next[i + 1]!, next[i]!];
    return orderText(next, end);
  };
  const moved = chunks.slice(3).map((_, i) => {
    // Ein Baustein wandert ans Ende
    const next = [...chunks];
    next.push(next.splice(i + 1, 1)[0]!);
    return orderText(next, end);
  });
  const wrong = distinct([...rng.shuffle(c.bad), ...rng.shuffle(swaps.slice(1)).map(swap), ...rng.shuffle(moved), swap(0), orderText([...chunks].reverse(), end)].filter((t) => !valid.has(orderKey(t))), [correct], wrongCount);
  const digests = c.orders.length ? [sentenceDigest(correct), ...new Set(c.orders.map((o) => sentenceDigest(orderKey(o))))] : [];
  const extra = c.extras.length ? ` Nicht alle Bausteine passen.` : '';
  return [
    {
      key: 'ordnen',
      question: `Bringe die Bausteine in die richtige Reihenfolge${c.given ? ` (${quote(c.given)})` : ''}: ${mixed.join(' / ')}.${extra}`,
      correct,
      wrong,
      tool: sentenceToolCode(taskOf('ordnen', mixed.map((text, i) => ({ text, space: i > 0 })), { end, orders: digests })),
    },
  ];
}

// ---------------------------------------------------------------- Karteikarte für Anki

/** Vorder- und Rückseite der Karte für Anki (HTML-frei): Anki kennt die Auszeichnung nicht. null bei fehlerhafter Notiz. */
export function sentenceCard(source: SentenceSource): { front: string; back: string } | null {
  let c: Compiled;
  try {
    c = compile(source);
  } catch (e) {
    if (e instanceof SentenceError) return null;
    throw e;
  }
  const { tokens, gaps } = c.parsed;
  const given = c.given ? `\n(${c.given})` : '';
  if (c.kind === 'ordnen') {
    const { chunks, end } = chunksOf(c.parsed);
    const sorted = [...chunks, ...c.extras].sort((a, b) => (a.toLocaleLowerCase('de') < b.toLocaleLowerCase('de') ? -1 : 1));
    return { front: `Bilde einen Satz: ${sorted.join(' / ')}${given}`, back: orderText(chunks, end) };
  }
  if (c.kind === 'komma') {
    const at = (kind: SentenceGap['kind']): number[] => gaps.filter((g) => g.kind === kind).map((g) => g.after);
    return { front: `Setze die fehlenden Kommas (vielleicht fehlt keines): ${joinTokens(tokens)}${given}`, back: `${commaText(tokens, at('comma'), at('optional'))}\n${legend(c)}`.trim() };
  }
  const names = [...new Set(c.parsed.spans.flatMap((s) => (s.code ? [c.labels.get(s.code)!.name] : [])))].sort();
  return { front: `Finde im Satz: ${names.join(', ')}.\n${joinTokens(tokens)}${given}`, back: legend(c) };
}

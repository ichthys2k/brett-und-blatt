// Geschichten (Questreihen, #2452): ein Kapitel ist reine Daten, ein Graph aus Schritten mit Dialog und Aufgaben. Plan: docs/spiele/quests.md.
// Gemerkt wird nur ein flacher Faktenspeicher je Pass, der ausschließlich wächst. Kein Zufall, kein Verfall, keine Fehlversuche-Zähler.
// Bewusst getrennt vom Quest-Stand (`QuestState`): ältere Fassungen der App verwerfen unbekannte Felder und dürfen daran nichts kürzen.

import { PRESSURE_WORDS } from './contract';

export type StoryStepKind = 'talk' | 'explore' | 'task' | 'deed' | 'finale' | 'revisit';

/** Bedingung auf eine getroffene Wahl, z. B. `{ choice: 'weg', is: 'schaufeln' }`. */
export interface StoryWhen {
  choice: string;
  is: string;
}

export interface StoryLine {
  speaker: string;
  /** Text, Formeln als `\(…\)`. */
  text: string;
  /** Die Zeile gehört nur zu dieser Wahl. */
  when?: StoryWhen;
}

export interface StoryChoice {
  /** Eindeutig im Kapitel. */
  id: string;
  question: string;
  options: { value: string; label: string; reply: string }[];
}

export interface StoryTask {
  /** Eindeutig im Schritt. */
  id: string;
  prompt: string;
  answer: string;
  /** Freundlicher Hinweis bei einer anderen Antwort. */
  hint: string;
  /** Eigene Hinweise zu typischen Fehlern: getippte Antwort → Hinweis. */
  wrong?: Record<string, string>;
  /** Antwort-Werkzeug der Engine, z. B. `zahlenstrahl(einordnen; 0; 100; 25; 75; 5)`; sonst wird getippt. */
  tool?: string;
  /** Auswahlantworten zum Antippen (Leseaufgaben); `answer` und die Schlüssel von `wrong` sind dann `value`s. */
  options?: readonly { value: string; label: string }[];
}

/** Kleine Datentabelle eines Schritts (Zählungen, Messwerte). Sie steht über der Aufgabe und bleibt beim Antworten sichtbar. */
export interface StoryTable {
  caption: string;
  /** Spaltenköpfe; die erste Spalte benennt die Zeilen. */
  head: readonly string[];
  rows: readonly (readonly string[])[];
  /** Zahlenspalten zusätzlich als Balken zeigen (gemeinsamer Maßstab). */
  bars?: boolean;
}

/**
 * Eine Tat in der Welt (suchen, tragen, ablegen): Der Schritt ist erst geschafft, wenn jedes Teil erledigt ist. Ansehen oder
 * Ansprechen zählt nicht, im Quest-Buch gibt es kein „Weiter“. Je erledigtem Teil kommt ein Fakt dazu; daraus ergibt sich
 * der Zähler („3 von 5“). Wie die Tat geht, weiß allein die Welt.
 */
export interface StoryDeed {
  /** Kennungen der Teile, je eindeutig im Schritt. */
  parts: string[];
  /** Was gezählt wird, z. B. „Kisten“. */
  unit: string;
  /** Wo und wie man es in der Welt tut. */
  where: string;
}

export interface StoryStep {
  id: string;
  kind: StoryStepKind;
  /** Kurzer Titel, auch als Knopf, wenn mehrere Schritte zugleich offen sind. */
  title: string;
  /** Alle diese Schritte müssen geschafft sein. */
  after?: string[];
  /** Mindestens einer dieser Schritte muss geschafft sein (Zusammenführen nach einer Verzweigung). */
  afterAny?: string[];
  /** Der Schritt gehört zu einem Zweig: Er zählt nur bei dieser Wahl. */
  when?: StoryWhen;
  /** Erst so viele Tage nach den Vorgängern (nur `revisit`); danach bleibt er für immer da. */
  daysAfter?: number;
  /** Was zu sehen ist, solange `daysAfter` noch nicht erreicht ist (ohne Zählwerk). */
  waiting?: string;
  lines: StoryLine[];
  table?: StoryTable;
  choice?: StoryChoice;
  tasks?: StoryTask[];
  /** Tat in der Welt (nur `kind: 'deed'`). */
  deed?: StoryDeed;
  /** Nach der letzten Aufgabe bzw. nach der Tat. */
  outro?: StoryLine[];
  /** Name eines Welt-Ereignisses, das den Schritt ebenfalls abschließt (Etappe 2, nur ohne Aufgaben und ohne Wahl). */
  world?: string;
}

/** Schwierigkeit der Aufgaben. `normal` ist das Kapitel, wie es geschrieben steht; sie ist eine Wahl je Gerät, nie Teil der Fakten. */
export const STORY_LEVELS = ['leicht', 'normal', 'knifflig'] as const;
export type StoryLevel = (typeof STORY_LEVELS)[number];

/**
 * Was eine Stufe an einem Schritt anders macht. Kennungen, Reihenfolge, Verzweigungen und damit alle Fakten bleiben: Ein
 * Wechsel der Stufe verliert nichts und sperrt nichts wieder. Eine ersetzte Aufgabe gilt ganz (ohne Erbe von `tool`,
 * `options` oder `wrong`).
 */
export interface StoryStepVariant {
  lines?: StoryLine[];
  outro?: StoryLine[];
  /** Aufgaben-Kennung → Aufgabe dieser Stufe. */
  tasks?: Readonly<Record<string, Omit<StoryTask, 'id'>>>;
}

export interface StoryChapter {
  /** Muster `/^[a-z0-9-]{1,24}$/`. */
  id: string;
  /** `errand`: ein kurzer Auftrag in der Stadt; er steht im Quest-Buch getrennt von den langen Geschichten. */
  kind?: 'errand';
  /** Noch im Test: erscheint im Quest-Buch erst, wenn man sie in der Welt begonnen hat, und hat bis dahin keinen Sticker. */
  testOnly?: boolean;
  title: string;
  text: string;
  giver: string;
  /** Was dabei geübt wird. */
  learning: string;
  /** Fester Stempel zum Abschluss (reine Anzeige, abgeleitet). */
  stamp: string;
  steps: StoryStep[];
  /** Weitere Stufen neben `normal`: Schritt-Kennung → was dort anders ist. */
  levels?: Readonly<Partial<Record<Exclude<StoryLevel, 'normal'>, Readonly<Record<string, StoryStepVariant>>>>>;
}

/** Die Stufen, die ein Kapitel anbietet (mindestens `normal`). */
export function chapterLevels(chapter: StoryChapter): StoryLevel[] {
  return STORY_LEVELS.filter((level) => level === 'normal' || chapter.levels?.[level] !== undefined);
}

/** Das Kapitel in einer Stufe. Ohne eigene Fassung dieser Stufe bleibt es, wie es ist. */
export function chapterAtLevel(chapter: StoryChapter, level: StoryLevel): StoryChapter {
  const variants = level === 'normal' ? undefined : chapter.levels?.[level];
  if (!variants) return chapter;
  return {
    ...chapter,
    steps: chapter.steps.map((step) => {
      const variant = variants[step.id];
      if (!variant) return step;
      return {
        ...step,
        ...(variant.lines ? { lines: variant.lines } : {}),
        ...(variant.outro ? { outro: variant.outro } : {}),
        ...(step.tasks && variant.tasks ? { tasks: step.tasks.map((t) => (variant.tasks![t.id] ? { id: t.id, ...variant.tasks![t.id]! } : t)) } : {}),
      };
    }),
  };
}

/** Faktenspeicher eines Passes: Fakt → frühester Zeitpunkt. Wächst nur. */
export interface StoryFacts {
  version: 1;
  facts: Record<string, number>;
}

/** `skipped`: der andere Zweig; `waiting`: kommt später von selbst (`daysAfter`). */
export type StoryStatus = 'locked' | 'open' | 'done' | 'skipped' | 'waiting';

const DAY = 86_400_000;
const FACT_PATTERN = /^[a-z0-9:=-]{1,100}$/;
const MAX_FACTS = 5000;
const MAX_TIME = 8.64e15;

export const emptyStoryFacts = (): StoryFacts => ({ version: 1, facts: {} });

export const stepFact = (chapter: string, step: string): string => `${chapter}:schritt:${step}`;
export const taskFact = (chapter: string, step: string, task: string): string => `${chapter}:aufgabe:${step}:${task}`;
export const choiceFact = (chapter: string, choice: string, value: string): string => `${chapter}:wahl:${choice}=${value}`;
export const deedFact = (chapter: string, step: string, part: string): string => `${chapter}:tat:${step}:${part}`;

/** Die schon erledigten Teile einer Tat. */
export function deedDone(chapter: StoryChapter, state: StoryFacts, step: StoryStep): string[] {
  return (step.deed?.parts ?? []).filter((part) => state.facts[deedFact(chapter.id, step.id, part)] !== undefined);
}

const deedMissing = (chapter: StoryChapter, state: StoryFacts, step: StoryStep): boolean => deedDone(chapter, state, step).length < (step.deed?.parts.length ?? 0);

/** Gültiger Speicher aus beliebigen Daten. Gültig geformte Fakten bleiben auch dann, wenn diese Fassung sie nicht kennt. */
export function sanitizeStoryFacts(raw: unknown): StoryFacts {
  const out = emptyStoryFacts();
  const facts = (raw as { facts?: unknown } | null)?.facts;
  if (typeof facts !== 'object' || facts === null || Array.isArray(facts)) return out;
  for (const [key, at] of Object.entries(facts).slice(0, MAX_FACTS)) {
    if (FACT_PATTERN.test(key) && typeof at === 'number' && Number.isFinite(at) && at >= 0 && at <= MAX_TIME) out.facts[key] = Math.floor(at);
  }
  return out;
}

/** Vereinigung; je Fakt gilt der früheste Zeitpunkt (so wird nichts Erreichtes wieder später). Kommutativ und idempotent. */
export function mergeStoryFacts(a: StoryFacts, b: StoryFacts): StoryFacts {
  const facts = { ...a.facts };
  for (const [key, at] of Object.entries(b.facts)) facts[key] = Math.min(facts[key] ?? at, at);
  return { version: 1, facts };
}

export function sameStoryFacts(a: StoryFacts, b: StoryFacts): boolean {
  const keys = Object.keys(a.facts);
  return keys.length === Object.keys(b.facts).length && keys.every((k) => a.facts[k] === b.facts[k]);
}

function add(state: StoryFacts, key: string, at: number): StoryFacts {
  return state.facts[key] === undefined ? { version: 1, facts: { ...state.facts, [key]: at } } : state;
}

function stepOf(chapter: StoryChapter, id: string): StoryStep | undefined {
  return chapter.steps.find((s) => s.id === id);
}

/** Die getroffene Wahl. Haben zwei Geräte verschieden gewählt, gilt die frühere (bei Gleichstand die erste Option). */
export function chosenOption(chapter: StoryChapter, state: StoryFacts, choiceId: string): string | null {
  const choice = chapter.steps.find((s) => s.choice?.id === choiceId)?.choice;
  let best: { value: string; at: number } | null = null;
  for (const option of choice?.options ?? []) {
    const at = state.facts[choiceFact(chapter.id, choiceId, option.value)];
    if (at !== undefined && (!best || at < best.at)) best = { value: option.value, at };
  }
  return best?.value ?? null;
}

const matchesWhen = (chapter: StoryChapter, state: StoryFacts, when: StoryWhen | undefined): boolean => !when || chosenOption(chapter, state, when.choice) === when.is;

/** Zeilen, die zu den getroffenen Entscheidungen passen. */
export function visibleLines(chapter: StoryChapter, state: StoryFacts, lines: readonly StoryLine[] = []): StoryLine[] {
  return lines.filter((l) => matchesWhen(chapter, state, l.when));
}

export function stepStatus(chapter: StoryChapter, state: StoryFacts, step: StoryStep, now: number): StoryStatus {
  if (state.facts[stepFact(chapter.id, step.id)] !== undefined) return 'done';
  if (step.when) {
    const chosen = chosenOption(chapter, state, step.when.choice);
    if (chosen !== null && chosen !== step.when.is) return 'skipped';
    if (chosen === null) return 'locked';
  }
  const doneAt = (id: string) => state.facts[stepFact(chapter.id, id)];
  if ((step.after ?? []).some((id) => doneAt(id) === undefined)) return 'locked';
  if (step.afterAny && !step.afterAny.some((id) => doneAt(id) !== undefined)) return 'locked';
  if (step.daysAfter) {
    const last = Math.max(0, ...[...(step.after ?? []), ...(step.afterAny ?? [])].map((id) => doneAt(id) ?? 0));
    if (now < last + step.daysAfter * DAY) return 'waiting';
  }
  return 'open';
}

/** Alle jetzt offenen Schritte (bei parallelen Zweigen mehrere). */
export function openSteps(chapter: StoryChapter, state: StoryFacts, now: number): StoryStep[] {
  return chapter.steps.filter((s) => stepStatus(chapter, state, s, now) === 'open');
}

/** Das Kapitel ist geschafft, sobald das Finale geschafft ist; der spätere Besuch ist eine Zugabe. */
export function chapterDone(chapter: StoryChapter, state: StoryFacts): boolean {
  return chapter.steps.some((s) => s.kind === 'finale' && state.facts[stepFact(chapter.id, s.id)] !== undefined);
}

export function chapterStarted(chapter: StoryChapter, state: StoryFacts): boolean {
  return Object.keys(state.facts).some((k) => k.startsWith(`${chapter.id}:`));
}

export function chapterProgress(chapter: StoryChapter, state: StoryFacts): { done: number; total: number } {
  const counted = chapter.steps.filter((s) => s.kind !== 'revisit' && (!s.when || chosenOption(chapter, state, s.when.choice) === null || matchesWhen(chapter, state, s.when)));
  // Solange nicht gewählt ist, zählt von den Zweigen nur einer.
  const branches = new Set<string>();
  const steps = counted.filter((s) => !s.when || (!branches.has(s.when.choice) && branches.add(s.when.choice)));
  return { done: steps.filter((s) => state.facts[stepFact(chapter.id, s.id)] !== undefined).length, total: steps.length };
}

/** Die nächste ungelöste Aufgabe eines Schritts. */
export function nextTask(chapter: StoryChapter, state: StoryFacts, step: StoryStep): StoryTask | null {
  return step.tasks?.find((t) => state.facts[taskFact(chapter.id, step.id, t.id)] === undefined) ?? null;
}

/**
 * Einen offenen Schritt ohne Aufgaben abschließen („Weiter“). Mit Wahl ist `option` nötig, eine Tat muss getan sein. Passt
 * etwas nicht, bleibt der Stand, wie er ist.
 */
export function completeStep(chapter: StoryChapter, state: StoryFacts, stepId: string, now: number, option?: string): StoryFacts {
  const step = stepOf(chapter, stepId);
  if (!step || stepStatus(chapter, state, step, now) !== 'open' || nextTask(chapter, state, step) || deedMissing(chapter, state, step)) return state;
  let next = state;
  if (step.choice && chosenOption(chapter, state, step.choice.id) === null) {
    if (!step.choice.options.some((o) => o.value === option)) return state;
    next = add(next, choiceFact(chapter.id, step.choice.id, option!), now);
  }
  return add(next, stepFact(chapter.id, stepId), now);
}

/** Einheit am Ende der Eingabe weglassen („1/4 m“ → „1/4“). */
export const stripUnit = (input: string): string => input.trim().replace(/\s*(cm|m|l|liter|meter|bretter|brett|säcke|sack|eier|schaufeln|zähne|zähnen|kg|g|ct|cent|euro|€|flaschen|flasche)\.?$/i, '').trim();

const normalized = (text: string): string => text.replace(/\s+/g, '').toLowerCase();
export type StoryMatch = (input: string, answer: string) => boolean;
const sameText: StoryMatch = (input, answer) => normalized(input) === normalized(answer);

/**
 * Eine Aufgabe prüfen. Richtig: Fakt merken, nach der letzten Aufgabe ist der Schritt geschafft. Sonst kommt ein Hinweis und
 * nichts ändert sich. `match` prüft wie überall im Lernen (`checkTypedAnswer` der Engine).
 */
export function solveStoryTask(chapter: StoryChapter, state: StoryFacts, stepId: string, taskId: string, input: string, now: number, match: StoryMatch = sameText): { correct: boolean; state: StoryFacts; hint?: string } {
  const step = stepOf(chapter, stepId);
  const task = step?.tasks?.find((t) => t.id === taskId);
  if (!step || !task || stepStatus(chapter, state, step, now) !== 'open') return { correct: false, state };
  // Eine Auswahl wird genau verglichen; nur Getipptes geht durch die Antwortprüfung.
  const given = task.options ? input : stripUnit(input);
  const equals: StoryMatch = task.options ? (a, b) => a === b : match;
  if (!equals(given, task.answer)) {
    const own = Object.entries(task.wrong ?? {}).find(([value]) => equals(given, value));
    return { correct: false, state, hint: own ? own[1] : task.hint };
  }
  let next = add(state, taskFact(chapter.id, stepId, taskId), now);
  if (!nextTask(chapter, next, step)) next = completeStep(chapter, next, stepId, now);
  return { correct: true, state: next };
}

/** Ein Teil einer Tat ist getan. Zählt nur, solange der Schritt offen ist; mit dem letzten Teil ist er geschafft. */
export function doStoryDeed(chapter: StoryChapter, state: StoryFacts, stepId: string, part: string, now: number): StoryFacts {
  const step = stepOf(chapter, stepId);
  if (!step?.deed?.parts.includes(part) || stepStatus(chapter, state, step, now) !== 'open') return state;
  const next = add(state, deedFact(chapter.id, stepId, part), now);
  return completeStep(chapter, next, stepId, now);
}

/** Ein Welt-Ereignis (Etappe 2) schließt die offenen Schritte ab, die darauf warten. */
export function applyStoryWorldEvent(chapters: readonly StoryChapter[], state: StoryFacts, event: string, now: number): StoryFacts {
  let next = state;
  for (const chapter of chapters) {
    for (const step of openSteps(chapter, next, now)) if (step.world === event) next = completeStep(chapter, next, step.id, now);
  }
  return next;
}

// ---------------------------------------------------------------------------------------------------- Vertragsprüfungen

const CHAPTER_ID = /^[a-z0-9-]{1,24}$/;
const PART_ID = /^[a-z0-9-]{1,24}$/;

function fail(message: string): never {
  throw new Error(message);
}

/** Jede Kombination der Wahlmöglichkeiten. */
function choicePaths(chapter: StoryChapter): Record<string, string>[] {
  return chapter.steps.reduce<Record<string, string>[]>(
    (paths, step) => (step.choice ? paths.flatMap((p) => step.choice!.options.map((o) => ({ ...p, [step.choice!.id]: o.value }))) : paths),
    [{}],
  );
}

/** Spielt das Kapitel auf einem Wahlweg durch, ohne eine Aufgabe auszulassen. */
export function playStory(chapter: StoryChapter, path: Readonly<Record<string, string>>, start = 0, match: StoryMatch = sameText): StoryFacts {
  let state = emptyStoryFacts();
  let now = start;
  for (let round = 0; round <= chapter.steps.length * 2; round++) {
    let step = openSteps(chapter, state, now)[0];
    if (!step) {
      // Nur ein späterer Besuch darf noch warten.
      if (!chapter.steps.some((s) => stepStatus(chapter, state, s, now) === 'waiting')) break;
      now += 400 * DAY;
      step = openSteps(chapter, state, now)[0];
      if (!step) break;
    }
    for (const task of step.tasks ?? []) state = solveStoryTask(chapter, state, step.id, task.id, task.answer, now, match).state;
    for (const part of step.deed?.parts ?? []) state = doStoryDeed(chapter, state, step.id, part, now);
    if (!step.tasks?.length && !step.deed) state = completeStep(chapter, state, step.id, now, step.choice ? path[step.choice.id] : undefined);
    if (state.facts[stepFact(chapter.id, step.id)] === undefined) break;
  }
  return state;
}

function storyTexts(chapter: StoryChapter): string[] {
  return [
    chapter.title,
    chapter.text,
    chapter.learning,
    chapter.stamp,
    ...chapter.steps.flatMap((s) => [
      s.title,
      s.waiting ?? '',
      s.deed?.unit ?? '',
      s.deed?.where ?? '',
      ...(s.table ? [s.table.caption, ...s.table.head, ...s.table.rows.flat()] : []),
      ...[...s.lines, ...(s.outro ?? [])].map((l) => l.text),
      ...(s.choice ? [s.choice.question, ...s.choice.options.flatMap((o) => [o.label, o.reply])] : []),
      ...(s.tasks ?? []).flatMap((t) => [t.prompt, t.hint, ...Object.values(t.wrong ?? {}), ...(t.options ?? []).map((o) => o.label)]),
    ]),
  ];
}

/**
 * Vertragsprüfungen für Geschichten: jeder Schritt erreichbar, auf jedem Wahlweg abschließbar, keine Sackgasse, kein Druck, nichts
 * verfällt, Belohnung nur ein fester Stempel. `match` und `toolResult` kommen von der Engine.
 * Ausführen mit `for (const check of storyContractChecks(chapters, deps)) it(check.name, check.run)`.
 */
export function storyContractChecks(chapters: readonly StoryChapter[], deps: { match?: StoryMatch; toolResult?: (tool: string) => string | null } = {}): { name: string; run: () => void }[] {
  // Jede Prüfung läuft für jede Stufe eines Kapitels; die Meldung nennt die Stufe.
  const each = (name: string, check: (chapter: StoryChapter) => void) => ({
    name,
    run: () => {
      for (const chapter of chapters) {
        for (const level of chapterLevels(chapter)) {
          try {
            check(chapterAtLevel(chapter, level));
          } catch (error) {
            throw level === 'normal' ? error : new Error(`Stufe ${level}: ${(error as Error).message}`);
          }
        }
      }
    },
  });
  return [
    {
      name: 'Stufen nennen nur vorhandene Schritte und Aufgaben',
      run: () => {
        for (const c of chapters) {
          for (const [level, variants] of Object.entries(c.levels ?? {})) {
            if (!(STORY_LEVELS as readonly string[]).includes(level) || level === 'normal') fail(`${c.id}: unbekannte Stufe „${level}“`);
            for (const [stepId, variant] of Object.entries(variants)) {
              const step = stepOf(c, stepId);
              if (!step) fail(`${c.id} (${level}): unbekannter Schritt „${stepId}“`);
              const unknown = Object.keys(variant.tasks ?? {}).find((id) => !step.tasks?.some((t) => t.id === id));
              if (unknown) fail(`${c.id}/${stepId} (${level}): unbekannte Aufgabe „${unknown}“`);
            }
          }
        }
      },
    },
    each('Kennungen sind gültig und eindeutig, Verweise stimmen', (c) => {
      if (!CHAPTER_ID.test(c.id) || chapters.filter((x) => x.id === c.id).length > 1) fail(`Kapitel „${c.id}“: Kennung ungültig oder doppelt`);
      const ids = new Set(c.steps.map((s) => s.id));
      if (ids.size !== c.steps.length) fail(`${c.id}: doppelte Schritt-Kennung`);
      const choices = c.steps.flatMap((s) => (s.choice ? [s.choice] : []));
      if (new Set(choices.map((x) => x.id)).size !== choices.length) fail(`${c.id}: doppelte Wahl`);
      for (const s of c.steps) {
        const parts = [s.id, ...(s.tasks ?? []).map((t) => t.id), ...(s.choice ? [s.choice.id, ...s.choice.options.map((o) => o.value)] : [])];
        if (parts.some((p) => !PART_ID.test(p))) fail(`${c.id}/${s.id}: ungültige Kennung`);
        for (const ref of [...(s.after ?? []), ...(s.afterAny ?? [])]) if (!ids.has(ref) || ref === s.id) fail(`${c.id}/${s.id}: unbekannter Vorgänger „${ref}“`);
        for (const w of [s.when, ...[...s.lines, ...(s.outro ?? [])].map((l) => l.when)]) {
          if (w && !choices.some((x) => x.id === w.choice && x.options.some((o) => o.value === w.is))) fail(`${c.id}/${s.id}: unbekannte Wahl „${w.choice}=${w.is}“`);
        }
      }
    }),
    each('Kein Schritt ist eine Sackgasse', (c) => {
      for (const s of c.steps) {
        const where = `${c.id}/${s.id}`;
        if (s.lines.length === 0) fail(`${where}: ohne Dialog`);
        if (s.table && (s.table.head.length < 2 || s.table.rows.length === 0 || s.table.rows.some((r) => r.length !== s.table!.head.length))) fail(`${where}: Tabelle passt nicht zu ihren Spalten`);
        if (s.choice && (s.choice.options.length < 2 || s.tasks?.length)) fail(`${where}: Wahl braucht zwei Antworten und keine Aufgabe`);
        if ((s.kind === 'task' || s.kind === 'finale' || s.kind === 'revisit') && !s.tasks?.length) fail(`${where}: ohne Aufgabe`);
        if ((s.kind === 'deed') !== (s.deed !== undefined)) fail(`${where}: Tat und Schrittart passen nicht zusammen`);
        if (s.deed) {
          const { parts, unit, where: place } = s.deed;
          if (s.tasks?.length || s.choice || s.world !== undefined) fail(`${where}: Tat nur ohne Aufgabe, Wahl und Welt-Ereignis`);
          if (parts.length === 0 || new Set(parts).size !== parts.length || parts.some((p) => !PART_ID.test(p))) fail(`${where}: Teile der Tat fehlen, sind doppelt oder ungültig`);
          if (!unit.trim() || !place.trim()) fail(`${where}: Tat ohne Zähleinheit oder Ort`);
        }
        if (s.world !== undefined && (s.tasks?.length || s.choice)) fail(`${where}: Welt-Ereignis nur ohne Aufgabe und Wahl`);
        if (s.daysAfter !== undefined && (s.kind !== 'revisit' || s.daysAfter < 1 || !s.waiting)) fail(`${where}: Wartezeit nur beim Besuch, mit Text`);
        for (const t of s.tasks ?? []) {
          if (!t.hint.trim()) fail(`${where}/${t.id}: ohne Hinweis`);
          if (t.options) {
            const values = t.options.map((o) => o.value);
            if (values.length < 2 || new Set(values).size !== values.length || values.some((v) => !PART_ID.test(v))) fail(`${where}/${t.id}: Auswahl braucht mindestens zwei eigene Kennungen`);
            if (new Set(t.options.map((o) => o.label)).size !== values.length || t.options.some((o) => !o.label.trim())) fail(`${where}/${t.id}: Auswahltexte leer oder doppelt`);
            if (!values.includes(t.answer) || Object.keys(t.wrong ?? {}).some((w) => !values.includes(w))) fail(`${where}/${t.id}: Lösung oder Fehler nicht in der Auswahl`);
            if (t.tool !== undefined) fail(`${where}/${t.id}: Auswahl und Werkzeug zugleich`);
          }
          const match = t.options ? sameText : (deps.match ?? sameText);
          if (!match(t.answer, t.answer)) fail(`${where}/${t.id}: die Lösung besteht die Prüfung nicht`);
          for (const wrong of Object.keys(t.wrong ?? {})) if (match(wrong, t.answer)) fail(`${where}/${t.id}: „${wrong}“ ist richtig und steht bei den Fehlern`);
          if (t.tool !== undefined && deps.toolResult && deps.toolResult(t.tool) !== t.answer) fail(`${where}/${t.id}: Werkzeug ergibt nicht die Lösung`);
        }
      }
    }),
    each('Jeder Schritt ist erreichbar, das Kapitel auf jedem Wahlweg abschließbar', (c) => {
      if (c.steps.filter((s) => s.kind === 'finale').length !== 1) fail(`${c.id}: genau ein Finale`);
      const reached = new Set<string>();
      for (const path of choicePaths(c)) {
        const state = playStory(c, path, 0, deps.match ?? sameText);
        const open = c.steps.filter((s) => !['done', 'skipped'].includes(stepStatus(c, state, s, Number.MAX_SAFE_INTEGER)));
        if (open.length > 0) fail(`${c.id} (${JSON.stringify(path)}): „${open[0]!.id}“ bleibt liegen`);
        if (!chapterDone(c, state)) fail(`${c.id}: Finale nicht erreichbar`);
        for (const s of c.steps) if (state.facts[stepFact(c.id, s.id)] !== undefined) reached.add(s.id);
      }
      const missing = c.steps.find((s) => !reached.has(s.id));
      if (missing) fail(`${c.id}: „${missing.id}“ ist nie erreichbar`);
    }),
    each('Texte machen keinen Druck, der Stempel ist fest', (c) => {
      if (!c.stamp.trim() || c.stamp.length > 40) fail(`${c.id}: Stempelname leer oder zu lang`);
      for (const text of storyTexts(c)) {
        const hit = PRESSURE_WORDS.find((w) => text.toLowerCase().includes(w));
        if (hit) fail(`${c.id}: Druckwort „${hit}“ in „${text}“`);
      }
    }),
  ];
}

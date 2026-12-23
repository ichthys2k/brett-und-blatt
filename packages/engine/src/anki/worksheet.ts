import { Rng } from '../random';
import { fractionToTex } from '../math/rational';
import { nearbyAnswers, trapAnswers } from '../math/template';
import { findClozes, replaceClozes } from './clozeParse';
import { clozeGaps, deriveItems, fitToDisplay, isTextImage, taskInstances, type ChoiceItem, type ClozeItem, type EstimateItem, type LearnItem, type PairItem, type TaskItem, type TermItem } from './learnItems';

/*
 * Arbeitsblätter aus Lernstoff (Lehrerwerkstatt, #2247; Plan `docs/spiele/lehrerwerkstatt.md`). Ein Blatt ist reines JSON (`Worksheet`) aus
 * Bausteinen. Jede Änderung läuft als serialisierbarer Befehl durch `applyWorksheetCommand` – dieselbe Schnittstelle soll später eine KI
 * benutzen. Aufgaben-Bausteine halten eine Kopie ihrer Lerneinträge, damit das Blatt auch ohne das Paket funktioniert. `renderWorksheet`
 * macht daraus das Druckmodell mit Lösungen, allein aus dem Startwert des Blatts (Fassung B: andere Zahlen, anders gemischt).
 * Reine Logik ohne Browser.
 */

export type ExerciseForm = 'task' | 'choice' | 'cloze' | 'match' | 'estimate' | 'term';
export const EXERCISE_FORMS: readonly ExerciseForm[] = ['task', 'choice', 'cloze', 'match', 'estimate', 'term'];

export const EXERCISE_FORM_LABELS: Readonly<Record<ExerciseForm, string>> = {
  task: 'Rechenaufgaben',
  choice: 'Auswahl (ankreuzen)',
  cloze: 'Lückentext',
  match: 'Zuordnen',
  estimate: 'Schätzen',
  term: 'Offene Fragen',
};

export const EXERCISE_DEFAULT_PROMPTS: Readonly<Record<ExerciseForm, string>> = {
  task: 'Rechne aus.',
  choice: 'Kreuze die richtige Antwort an.',
  cloze: 'Fülle die Lücken aus.',
  match: 'Ordne zu: Schreibe den passenden Buchstaben in das Kästchen.',
  estimate: 'Schätze und schreibe deine Antwort auf.',
  term: 'Erkläre mit eigenen Worten.',
};

/** Vorgabe für den Platz je Teilaufgabe in mm. */
export const EXERCISE_DEFAULT_SPACE: Readonly<Record<ExerciseForm, number>> = { task: 10, choice: 0, cloze: 0, match: 0, estimate: 8, term: 18 };

export type SpaceStyle = 'lines' | 'grid' | 'primary';
export const SPACE_STYLE_LABELS: Readonly<Record<SpaceStyle, string>> = { lines: 'Linien', grid: 'Karo', primary: 'Schreiblinien (Häuschen)' };

export type WorksheetBlock =
  | { id: string; type: 'heading'; text: string }
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'note'; title: string; text: string }
  | { id: string; type: 'space'; style: SpaceStyle; height: number }
  | { id: string; type: 'break' }
  | {
      id: string;
      type: 'exercise';
      form: ExerciseForm;
      /** Arbeitsauftrag. */
      prompt: string;
      /** Kopie der gewählten Lerneinträge. */
      items: LearnItem[];
      /** Aufgaben je Vorlage (nur Aufgabenvorlagen). */
      perItem: number;
      /** Punkte je Teilaufgabe (0 = ohne Punkte). */
      points: number;
      /** Platz zum Schreiben je Teilaufgabe in mm. */
      space: number;
      columns: 1 | 2;
    };

export type ExerciseBlock = Extract<WorksheetBlock, { type: 'exercise' }>;

export interface Worksheet {
  v: 1;
  id: string;
  title: string;
  /** Fach und Klasse für den Kopf. */
  subject: string;
  grade: string;
  /** Unterrichtsreihe zum Ordnen der Blätter; fehlt, wenn keine angegeben ist. */
  series?: string;
  /** Hinweis unter dem Kopf („Du hast 20 Minuten.“). */
  intro: string;
  nameLine: boolean;
  dateLine: boolean;
  versions: 1 | 2;
  seed: string;
  blocks: WorksheetBlock[];
  updatedAt: number;
  /** Löschmarke: Das Blatt ist gelöscht, der Vermerk verhindert, dass ein anderes Gerät es zurückbringt. */
  deletedAt?: number;
}

export const WORKSHEET_LIMITS = {
  title: 120,
  short: 60,
  text: 2000,
  blocks: 40,
  items: 30,
  perItem: 10,
  points: 20,
  space: 200,
  /** Größe eines Blatts als JSON in Bytes; so passt jedes einzelne Blatt in den Geräte-Abgleich. */
  bytes: 40_000,
  sheets: 100,
  tombstones: 100,
} as const;

// ---------------------------------------------------------------- Prüfen fremder Daten

const str = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');
const int = (value: unknown, lo: number, hi: number, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(hi, Math.max(lo, Math.round(value))) : fallback);
const list = (value: unknown, max = 20, length = 200): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, max).map((v) => v.slice(0, length)) : []);
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const ID = /^[\w-]{1,40}$/;
const FIELD = 600;

/** Nur erzeugte Bilder (`figur:…`) und Emoji: Bilddateien eines Pakets hätte das Blatt nicht. */
const cleanImage = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || value.length === 0 || value.length > FIELD) return undefined;
  return value.startsWith('figur:') || (value.length <= 24 && isTextImage(value)) ? value : undefined;
};

const optional = <K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> => (value ? ({ [key]: value } as Record<K, string>) : {});

/** Ein Lerneintrag aus fremden Daten, nur mit den Feldern, die das Blatt braucht; sonst null. */
export function sanitizeWorksheetItem(value: unknown): LearnItem | null {
  const v = record(value);
  if (!v) return null;
  const id = str(v.id, 120);
  if (!id) return null;
  const base = { id, ...(typeof v.level === 'number' ? { level: int(v.level, 1, 5, 1) } : {}) };
  const info = optional('info', str(v.info, FIELD));
  switch (v.kind) {
    case 'task': {
      const prompt = str(v.prompt, FIELD);
      const solution = str(v.solution, FIELD);
      if (!prompt || !solution) return null;
      return {
        ...base,
        ...info,
        kind: 'task',
        prompt,
        variables: str(v.variables, FIELD),
        solution,
        ...optional('format', str(v.format, 60)),
        ...optional('conditions', str(v.conditions, FIELD)),
        ...optional('errors', str(v.errors, FIELD)),
        ...optional('figure', str(v.figure, FIELD)),
        ...optional('tool', str(v.tool, 200)),
      };
    }
    case 'choice': {
      const question = str(v.question, FIELD);
      const correct = str(v.correct, FIELD);
      const image = cleanImage(v.image);
      // Ohne richtige Antwort nur, wenn sie ausdrücklich leer ist (aus einem Dokument ohne Lösung): Dann stehen alle Möglichkeiten in `wrong`.
      const open = v.correct === '';
      const wrong = list(v.wrong, open ? 6 : 5, FIELD);
      if ((open ? wrong.length < 2 : !correct) || (!question && !image)) return null;
      return { ...base, ...info, kind: 'choice', question, correct, wrong, ...optional('image', image) };
    }
    case 'cloze': {
      const text = str(v.text, WORKSHEET_LIMITS.text);
      const gaps = clozeGaps(text);
      return gaps.length ? { ...base, ...info, kind: 'cloze', text, gaps, ...optional('title', str(v.title, 200)) } : null;
    }
    case 'pair': {
      const a = str(v.a, FIELD);
      const b = str(v.b, FIELD);
      return a && b ? { ...base, kind: 'pair', a, b } : null;
    }
    case 'estimate': {
      const question = str(v.question, FIELD);
      return question && typeof v.value === 'number' && Number.isFinite(v.value) ? { ...base, ...info, kind: 'estimate', question, value: v.value, unit: str(v.unit, 30) } : null;
    }
    case 'term': {
      const term = str(v.term, FIELD);
      return term ? { ...base, kind: 'term', term, ...optional('explanation', str(v.explanation, FIELD)), hints: list(v.hints, 3), taboo: [] } : null;
    }
    default:
      return null;
  }
}

const FORM_KINDS: Readonly<Record<ExerciseForm, readonly LearnItem['kind'][]>> = {
  task: ['task'],
  choice: ['task', 'choice'],
  cloze: ['cloze'],
  match: ['task', 'pair'],
  estimate: ['estimate'],
  term: ['term', 'pair'],
};

export function sanitizeWorksheetBlock(value: unknown): WorksheetBlock | null {
  const v = record(value);
  if (!v || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const id = v.id;
  switch (v.type) {
    case 'heading':
      return { id, type: 'heading', text: str(v.text, WORKSHEET_LIMITS.title) };
    case 'text':
      return { id, type: 'text', text: str(v.text, WORKSHEET_LIMITS.text) };
    case 'note':
      return { id, type: 'note', title: str(v.title, WORKSHEET_LIMITS.title), text: str(v.text, WORKSHEET_LIMITS.text) };
    case 'space':
      return { id, type: 'space', style: v.style === 'grid' || v.style === 'primary' ? v.style : 'lines', height: int(v.height, 5, WORKSHEET_LIMITS.space, 40) };
    case 'break':
      return { id, type: 'break' };
    case 'exercise': {
      const form = EXERCISE_FORMS.find((f) => f === v.form);
      if (!form) return null;
      const items = (Array.isArray(v.items) ? v.items.slice(0, WORKSHEET_LIMITS.items) : [])
        .map(sanitizeWorksheetItem)
        .filter((i): i is LearnItem => i !== null && FORM_KINDS[form].includes(i.kind));
      return {
        id,
        type: 'exercise',
        form,
        prompt: str(v.prompt, 500),
        items,
        perItem: int(v.perItem, 1, WORKSHEET_LIMITS.perItem, 1),
        points: int(v.points, 0, WORKSHEET_LIMITS.points, 1),
        space: int(v.space, 0, WORKSHEET_LIMITS.space, EXERCISE_DEFAULT_SPACE[form]),
        columns: v.columns === 2 ? 2 : 1,
      };
    }
    default:
      return null;
  }
}

export function sanitizeWorksheet(value: unknown): Worksheet | null {
  const v = record(value);
  if (!v || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const updatedAt = int(v.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0);
  const deletedAt = typeof v.deletedAt === 'number' && Number.isFinite(v.deletedAt) && v.deletedAt > 0 ? Math.round(v.deletedAt) : undefined;
  const seen = new Set<string>();
  const blocks: WorksheetBlock[] = [];
  for (const raw of deletedAt === undefined && Array.isArray(v.blocks) ? v.blocks.slice(0, WORKSHEET_LIMITS.blocks) : []) {
    const block = sanitizeWorksheetBlock(raw);
    if (block && !seen.has(block.id)) {
      seen.add(block.id);
      blocks.push(block);
    }
  }
  const sheet: Worksheet = {
    v: 1,
    id: v.id,
    title: deletedAt === undefined ? str(v.title, WORKSHEET_LIMITS.title) : '',
    subject: str(v.subject, WORKSHEET_LIMITS.short),
    grade: str(v.grade, WORKSHEET_LIMITS.short),
    ...(deletedAt === undefined && str(v.series, WORKSHEET_LIMITS.short) ? { series: str(v.series, WORKSHEET_LIMITS.short) } : {}),
    intro: str(v.intro, 500),
    nameLine: v.nameLine !== false,
    dateLine: v.dateLine !== false,
    versions: v.versions === 2 ? 2 : 1,
    seed: str(v.seed, 60) || v.id,
    blocks,
    updatedAt,
    ...(deletedAt !== undefined ? { deletedAt } : {}),
  };
  // Zu große Blätter fallen hinten ab, statt den Speicher zu sprengen.
  while (sheet.blocks.length && worksheetBytes(sheet) > WORKSHEET_LIMITS.bytes) sheet.blocks.pop();
  return sheet;
}

/** Größe als JSON in UTF-8-Bytes. */
export const worksheetBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

export function createWorksheet(id: string, now: number, meta: Partial<Pick<Worksheet, 'title' | 'subject' | 'grade' | 'seed'>> = {}): Worksheet {
  return sanitizeWorksheet({ v: 1, id, title: meta.title ?? 'Arbeitsblatt', subject: meta.subject, grade: meta.grade, seed: meta.seed ?? id, blocks: [], updatedAt: now })!;
}

// ---------------------------------------------------------------- Befehle

export type WorksheetMeta = Partial<Pick<Worksheet, 'title' | 'subject' | 'grade' | 'series' | 'intro' | 'nameLine' | 'dateLine' | 'versions' | 'seed'>>;

export type WorksheetCommand =
  | { type: 'addBlock'; block: WorksheetBlock; index?: number }
  | { type: 'updateBlock'; id: string; patch: Record<string, unknown> }
  | { type: 'moveBlock'; id: string; to: number }
  | { type: 'removeBlock'; id: string }
  | { type: 'setMeta'; patch: WorksheetMeta };

const META_KEYS = ['title', 'subject', 'grade', 'series', 'intro', 'nameLine', 'dateLine', 'versions', 'seed'] as const;

/**
 * Wendet einen Befehl an. Unbekannte oder unmögliche Befehle (fehlender Baustein, voll, zu groß) geben dasselbe Objekt zurück, sonst
 * ein neues, geprüftes Blatt mit jüngerem `updatedAt`.
 */
export function applyWorksheetCommand(sheet: Worksheet, command: WorksheetCommand, now: number = Date.now()): Worksheet {
  if (sheet.deletedAt !== undefined) return sheet;
  const blocks = [...sheet.blocks];
  const at = 'id' in command ? blocks.findIndex((b) => b.id === command.id) : -1;
  let meta: WorksheetMeta = {};
  switch (command.type) {
    case 'addBlock': {
      const block = sanitizeWorksheetBlock(command.block);
      if (!block || blocks.length >= WORKSHEET_LIMITS.blocks || blocks.some((b) => b.id === block.id)) return sheet;
      blocks.splice(int(command.index, 0, blocks.length, blocks.length), 0, block);
      break;
    }
    case 'updateBlock': {
      if (at < 0) return sheet;
      const old = blocks[at]!;
      const block = sanitizeWorksheetBlock({ ...old, ...command.patch, id: old.id, type: old.type });
      if (!block) return sheet;
      blocks[at] = block;
      break;
    }
    case 'moveBlock': {
      const to = int(command.to, 0, blocks.length - 1, at);
      if (at < 0 || to === at) return sheet;
      const [block] = blocks.splice(at, 1);
      blocks.splice(to, 0, block!);
      break;
    }
    case 'removeBlock':
      if (at < 0) return sheet;
      blocks.splice(at, 1);
      break;
    case 'setMeta':
      for (const key of META_KEYS) if (command.patch[key] !== undefined) meta = { ...meta, [key]: command.patch[key] };
      break;
    default:
      return sheet;
  }
  const next = { ...sheet, ...meta, blocks, updatedAt: Math.max(now, sheet.updatedAt + 1) };
  if (worksheetBytes(next) > WORKSHEET_LIMITS.bytes) return sheet;
  return sanitizeWorksheet(next) ?? sheet;
}

// ---------------------------------------------------------------- Listen (Speicher und Geräte-Abgleich)

/** Neueste zuerst, bei gleicher Zeit nach Kennung – auf allen Geräten gleich. */
const newestFirst = (a: Worksheet, b: Worksheet) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function sanitizeWorksheets(value: unknown): Worksheet[] {
  if (!Array.isArray(value)) return [];
  return mergeWorksheets(
    value.map(sanitizeWorksheet).filter((s): s is Worksheet => s !== null),
    [],
  );
}

/** Je Kennung gilt die jüngere Fassung; bei Gleichstand die Löschmarke, sonst die im Text größere (auf allen Geräten dieselbe). */
export function mergeWorksheets(a: readonly Worksheet[], b: readonly Worksheet[]): Worksheet[] {
  const byId = new Map<string, Worksheet>();
  const wins = (x: Worksheet, y: Worksheet) =>
    x.updatedAt !== y.updatedAt ? x.updatedAt > y.updatedAt : (x.deletedAt !== undefined) !== (y.deletedAt !== undefined) ? x.deletedAt !== undefined : JSON.stringify(x) > JSON.stringify(y);
  for (const sheet of [...a, ...b]) {
    const old = byId.get(sheet.id);
    if (!old || wins(sheet, old)) byId.set(sheet.id, sheet);
  }
  const all = [...byId.values()].sort(newestFirst);
  const live = all.filter((s) => s.deletedAt === undefined).slice(0, WORKSHEET_LIMITS.sheets);
  const gone = all.filter((s) => s.deletedAt !== undefined).slice(0, WORKSHEET_LIMITS.tombstones);
  return [...live, ...gone].sort(newestFirst);
}

/** Die neuesten Blätter (samt Löschmarken), die zusammen als JSON in `maxBytes` passen. */
export function fitWorksheets(sheets: readonly Worksheet[], maxBytes: number): Worksheet[] {
  const out: Worksheet[] = [];
  let size = 2;
  for (const sheet of [...sheets].sort(newestFirst)) {
    const bytes = worksheetBytes(sheet) + 1;
    if (size + bytes > maxBytes) continue;
    size += bytes;
    out.push(sheet);
  }
  return out;
}

export function deletedWorksheet(sheet: Worksheet, now: number): Worksheet {
  const at = Math.max(now, sheet.updatedAt + 1);
  return { ...createWorksheet(sheet.id, at), title: '', updatedAt: at, deletedAt: at };
}

// ---------------------------------------------------------------- Aufgaben aus einem Thema

/** Die Einträge eines Themas, die sich in einer Übungsform drucken lassen (als Kopien für den Baustein). */
export function exerciseCandidates(form: ExerciseForm, topicItems: readonly LearnItem[], seed: string): LearnItem[] {
  // Bilddateien (nicht `figur:`) und Töne kann das Blatt nicht mitnehmen.
  const items = fitToDisplay(topicItems, { images: true });
  const tasks = items.filter((i): i is TaskItem => i.kind === 'task');
  const rest = items.filter((i) => i.kind !== 'task');
  const rng = Rng.fromSeed(seed, `auswahl-${form}`);
  let out: LearnItem[];
  switch (form) {
    case 'task':
      out = tasks;
      break;
    case 'choice':
      // Falschantworten jetzt aus dem ganzen Thema auffüllen: Später kennt das Blatt nur die gewählten Einträge.
      out = [...tasks, ...deriveItems(rest, 'choice', rng).filter((c: ChoiceItem) => c.wrong.length > 0)];
      break;
    case 'cloze':
      out = rest.filter((i): i is ClozeItem => i.kind === 'cloze');
      break;
    case 'match':
      out = [...tasks, ...deriveItems(rest.filter((i) => i.kind !== 'cloze'), 'pair', rng).filter((p: PairItem) => p.a !== p.b)];
      break;
    case 'estimate':
      out = deriveItems(rest, 'estimate', rng) as EstimateItem[];
      break;
    case 'term':
      out = rest.filter((i): i is TermItem | PairItem => (i.kind === 'term' && !!(i.explanation ?? i.hints[0])) || i.kind === 'pair');
      break;
  }
  return out.map(sanitizeWorksheetItem).filter((i): i is LearnItem => i !== null);
}

/** Die Übungsformen, für die das Thema Stoff hat (Zuordnen ab zwei Einträgen oder mit Vorlagen). */
export function exerciseForms(topicItems: readonly LearnItem[]): ExerciseForm[] {
  return EXERCISE_FORMS.filter((form) => {
    const found = exerciseCandidates(form, topicItems, 'formen');
    return form === 'match' ? found.length >= 2 || found.some((i) => i.kind === 'task') : found.length > 0;
  });
}

/** Kennung eines Lerneintrags ohne den Zusatz abgeleiteter Fassungen (`#…`): So findet man ihn auf Blättern wieder. */
export const worksheetItemBase = (id: string): string => id.split('#')[0]!;

/** Die Übungsformen, in denen sich genau ein Eintrag eines Themas drucken lässt, jeweils mit der fertigen Kopie für das Blatt. */
export function singleItemForms(item: LearnItem, topicItems: readonly LearnItem[], seed: string): { form: ExerciseForm; item: LearnItem }[] {
  const out: { form: ExerciseForm; item: LearnItem }[] = [];
  for (const form of EXERCISE_FORMS) {
    // Falschantworten brauchen das ganze Thema, deshalb erst danach auf den Eintrag einschränken.
    const found = exerciseCandidates(form, topicItems, seed);
    const own = found.find((c) => c.id === item.id) ?? found.find((c) => worksheetItemBase(c.id) === worksheetItemBase(item.id));
    // Ein einzelnes Paar lässt sich nicht zuordnen.
    if (own && (form !== 'match' || own.kind === 'task')) out.push({ form, item: own });
  }
  return out;
}

/**
 * Befehl, der einen Eintrag aufs Blatt legt: in den letzten Aufgaben-Baustein gleicher Übungsform mit Platz, sonst als neuen Baustein.
 * `null`, wenn der Eintrag in dieser Form schon auf dem Blatt steht.
 */
export function addItemCommand(sheet: Worksheet, form: ExerciseForm, item: LearnItem, blockId: string): WorksheetCommand | null {
  const same = sheet.blocks.filter((b): b is ExerciseBlock => b.type === 'exercise' && b.form === form);
  if (same.some((b) => b.items.some((i) => i.id === item.id))) return null;
  const last = same.at(-1);
  if (last && last.items.length < WORKSHEET_LIMITS.items) return { type: 'updateBlock', id: last.id, patch: { items: [...last.items, item] } };
  return {
    type: 'addBlock',
    block: { id: blockId, type: 'exercise', form, prompt: EXERCISE_DEFAULT_PROMPTS[form], items: [item], perItem: form === 'task' ? 2 : 1, points: 1, space: EXERCISE_DEFAULT_SPACE[form], columns: form === 'task' ? 2 : 1 },
  };
}

// ---------------------------------------------------------------- Blatt als Datei

export const WORKSHEET_FILE_EXTENSION = '.bubblatt';
const WORKSHEET_FILE_FORMAT = 'brett-und-blatt/arbeitsblatt';
/** Größere Dateien werden gar nicht erst gelesen (ein Blatt hat höchstens 40 KB, eingerückt etwas mehr). */
export const WORKSHEET_FILE_MAX_BYTES = 200_000;

export const worksheetFileText = (sheet: Worksheet): string => `${JSON.stringify({ format: WORKSHEET_FILE_FORMAT, sheet }, null, 1)}\n`;

/**
 * Liest eine Blatt-Datei als neues Blatt mit eigener Kennung (überschreibt nie ein vorhandenes). Die Datei ist fremde Daten: nur was
 * `sanitizeWorksheet` durchlässt, kommt an. `null`, wenn es keine Blatt-Datei ist; `dropped` zählt nicht übernommene Bausteine und Einträge.
 */
export function readWorksheetFile(text: string, id: string, now: number): { sheet: Worksheet; dropped: number } | null {
  if (text.length > WORKSHEET_FILE_MAX_BYTES) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const file = record(data);
  const raw = file?.format === WORKSHEET_FILE_FORMAT ? record(file.sheet) : null;
  if (!raw || raw.deletedAt !== undefined || !Array.isArray(raw.blocks)) return null;
  const sheet = sanitizeWorksheet({ ...raw, id, updatedAt: now });
  if (!sheet) return null;
  const count = (blocks: readonly unknown[]): number =>
    blocks.reduce<number>((sum, b) => {
      const items = record(b)?.items;
      return sum + 1 + (Array.isArray(items) ? items.length : 0);
    }, 0);
  return { sheet, dropped: count(raw.blocks) - count(sheet.blocks) };
}

// ---------------------------------------------------------------- Druckmodell

export interface RenderedQuestion {
  /** Laufende Nummer in der Aufgabe, ab 1. */
  no: number;
  prompt: string;
  /** `figur:…` oder Emoji. */
  figure?: string;
  /** Lösung als Text (Formeln in `\(…\)`). */
  answer: string;
  /** Nur Auswahl: die Möglichkeiten und die Stelle der richtigen. */
  options?: string[];
  correct?: number;
  points: number;
  /** Nur zum Lösen am Gerät: Lücken einzeln, Regeln der Vorlage für die getippte Antwort und ihr Antwort-Werkzeug. */
  gaps?: string[];
  strict?: boolean;
  tolerance?: string;
  tool?: string;
}

export interface RenderedMatch {
  left: { text: string; figure?: string }[];
  /** Gemischte rechte Seite; auf dem Blatt mit A, B, C … beschriftet. */
  right: string[];
  /** Je linkem Eintrag die Stelle in `right`. */
  solution: number[];
}

export type RenderedBlock =
  | Exclude<WorksheetBlock, ExerciseBlock>
  | {
      id: string;
      type: 'exercise';
      /** Aufgabennummer im Blatt, ab 1. */
      no: number;
      form: ExerciseForm;
      prompt: string;
      space: number;
      columns: 1 | 2;
      questions: RenderedQuestion[];
      match?: RenderedMatch;
      points: number;
    };

export type RenderedExercise = Extract<RenderedBlock, { type: 'exercise' }>;

export interface RenderedVersion {
  label: 'A' | 'B';
  blocks: RenderedBlock[];
  total: number;
}

export interface RenderedWorksheet {
  versions: RenderedVersion[];
}

export const matchLetter = (index: number): string => String.fromCharCode(65 + (index % 26));

/** Lücken als Striche; in einer Formel als Unterstrich in LaTeX. */
function blankCloze(text: string): { blanked: string; filled: string; answers: string[] } {
  const inMath = findClozes(text).map((c) => {
    const before = text.slice(0, c.start);
    return before.split(/\\\(|\\\[/).length > before.split(/\\\)|\\\]/).length;
  });
  let i = 0;
  const answers: string[] = [];
  const blanked = replaceClozes(text, (c) => {
    answers.push(c.answer);
    const hint = c.hint?.trim();
    return inMath[i++] ? '\\underline{\\qquad}' : `__________${hint ? ` (${hint})` : ''}`;
  });
  return { blanked, filled: replaceClozes(text, (c) => c.answer), answers };
}

type Instance = { prompt: string; figure?: string; answer: string; strict?: boolean; tolerance?: string; tool?: string; source: ReturnType<typeof taskInstances>[number] };

/** `count` Aufgaben einer Vorlage; Fassung B weicht, wenn die Vorlage es zulässt, von A ab. */
function instancesFor(item: TaskItem, seed: string, count: number, avoid: ReadonlySet<string> = new Set()): Instance[] {
  const out: Instance[] = [];
  const seen = new Set<string>();
  const spare: Instance[] = [];
  for (let round = 0; round < 6 && out.length < count; round++) {
    for (const source of taskInstances(item, Rng.fromSeed(seed, `runde-${round}`), count)) {
      const { task } = source;
      const rules = { ...(task.strict ? { strict: true } : {}), ...(task.tolerance !== undefined ? { tolerance: task.tolerance } : {}), ...(task.tool ? { tool: task.tool } : {}) };
      const instance = { prompt: task.prompt, ...(task.figure ? { figure: task.figure } : {}), answer: fractionToTex(task.answer), ...rules, source };
      const key = `${task.prompt}|${task.figure ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (avoid.has(key)) spare.push(instance);
      else if (out.length < count) out.push(instance);
    }
  }
  return [...out, ...spare.slice(0, count - out.length)];
}

const keyOf = (i: Instance) => `${i.prompt}|${i.figure ?? ''}`;

/** Mischt `n` Stellen; die Reihenfolge `not` (Fassung A) und möglichst auch die ursprüngliche werden vermieden. */
function mixedOrder(n: number, rng: Rng, not?: readonly number[]): number[] {
  const identity = Array.from({ length: n }, (_, i) => i);
  let order = rng.shuffle(identity);
  const same = (a: readonly number[], b: readonly number[]) => a.every((v, i) => v === b[i]);
  const bad = () => (not ? same(order, not) : same(order, identity));
  for (let i = 0; n > 1 && i < n && bad(); i++) order = [...order.slice(1), order[0]!];
  return order;
}

/** Die Lücke einer Vorlage („3 km = _ m“) wird auf Papier so breit, dass man hineinschreiben kann. */
export const paperBlanks = (text: string): string => text.replace(/(^|\s)_(?=\s|[.,;:!?]|$)/g, '$1________');

function renderExercise(sheet: Worksheet, block: ExerciseBlock, label: 'A' | 'B', no: number): RenderedExercise {
  const questions: RenderedQuestion[] = [];
  const pairs: { left: string; figure?: string; right: string }[] = [];
  const stream = (item: LearnItem, part: string) => `${sheet.seed}/${block.id}/${item.id}/${part}`;
  for (const item of block.items) {
    const add = (q: Omit<RenderedQuestion, 'no' | 'points'>, points = block.points) => questions.push({ no: questions.length + 1, points, ...q, prompt: paperBlanks(q.prompt) });
    switch (item.kind) {
      case 'task': {
        const a = instancesFor(item, stream(item, 'A'), block.perItem);
        const instances = label === 'A' ? a : instancesFor(item, stream(item, 'B'), block.perItem, new Set(a.map(keyOf)));
        if (block.form === 'match') pairs.push(...instances.map((i) => ({ left: paperBlanks(i.prompt), ...(i.figure ? { figure: i.figure } : {}), right: i.answer })));
        else if (block.form === 'choice') {
          for (const instance of instances) {
            const { source: _source, ...task } = instance;
            const rng = Rng.fromSeed(stream(item, `${label}-falsch`), keyOf(instance));
            const options = [instance.answer, ...wrongAnswersFor(instance, rng)];
            const order = mixedOrder(options.length, rng);
            add({ ...task, options: order.map((i) => options[i]!), correct: order.indexOf(0) });
          }
        } else for (const { source: _source, ...task } of instances) add(task);
        break;
      }
      case 'choice': {
        const solved = item.correct !== '';
        const options = solved ? [item.correct, ...item.wrong] : item.wrong;
        // Ohne Lösung bleibt in Fassung A die Reihenfolge des Dokuments.
        const a = solved ? mixedOrder(options.length, Rng.fromSeed(stream(item, 'A'))) : options.map((_, i) => i);
        const order = label === 'A' ? a : mixedOrder(options.length, Rng.fromSeed(stream(item, 'B')), a);
        add({ prompt: item.question, ...(item.image ? { figure: item.image } : {}), answer: item.correct, options: order.map((i) => options[i]!), ...(solved ? { correct: order.indexOf(0) } : {}) });
        break;
      }
      case 'cloze': {
        const { blanked, filled, answers } = blankCloze(item.text);
        add({ prompt: item.title ? `${item.title}: ${blanked}` : blanked, answer: answers.join(', ') || filled, gaps: answers }, block.points * answers.length);
        break;
      }
      case 'pair':
        if (block.form === 'match') pairs.push({ left: item.a, right: item.b });
        else add({ prompt: item.a, answer: item.b });
        break;
      case 'estimate': {
        const value = String(item.value).replace('.', ',');
        add({ prompt: item.question, answer: item.unit ? `${value} ${item.unit}` : value });
        break;
      }
      case 'term':
        add({ prompt: item.term, answer: item.explanation ?? item.hints[0] ?? '' });
        break;
      default:
        break;
    }
  }
  // Gleiche Antworten (zweimal „500“) wären beim Zuordnen nicht eindeutig: Jede Seite kommt nur einmal vor.
  const lefts = new Set<string>();
  const rights = new Set<string>();
  const unique = pairs.filter((p) => {
    const left = `${p.left}|${p.figure ?? ''}`;
    if (lefts.has(left) || rights.has(p.right)) return false;
    lefts.add(left);
    rights.add(p.right);
    return true;
  });
  pairs.splice(0, pairs.length, ...unique);
  let match: RenderedMatch | undefined;
  if (pairs.length) {
    const a = mixedOrder(pairs.length, Rng.fromSeed(`${sheet.seed}/${block.id}/A`));
    const order = label === 'A' ? a : mixedOrder(pairs.length, Rng.fromSeed(`${sheet.seed}/${block.id}/B`), a);
    match = {
      left: pairs.map((p) => ({ text: p.left, ...(p.figure ? { figure: p.figure } : {}) })),
      right: order.map((i) => pairs[i]!.right),
      solution: pairs.map((_, i) => order.indexOf(i)),
    };
  }
  const points = questions.reduce((sum, q) => sum + q.points, 0) + (match ? match.left.length * block.points : 0);
  return { id: block.id, type: 'exercise', no, form: block.form, prompt: block.prompt, space: block.space, columns: block.columns, questions, ...(match ? { match } : {}), points };
}

/** Drei Falschantworten zu genau dieser Aufgabe, wie beim Ableiten von Auswahlfragen: typische Fehler der Vorlage, dann Zahlen aus der Nähe. */
function wrongAnswersFor({ source }: Instance, rng: Rng): string[] {
  const { task, compiled } = source;
  const traps = rng.shuffle(trapAnswers(compiled, task)).slice(0, 3);
  const near = nearbyAnswers(task.value, task.format, rng, 3 + traps.length, task.surd, task.remainder, task.unit).filter((w) => !traps.some((t) => t.text === w));
  return [...traps.map((t) => t.text), ...near].slice(0, 3).map(fractionToTex);
}

export function renderWorksheet(sheet: Worksheet): RenderedWorksheet {
  const labels = sheet.versions === 2 ? (['A', 'B'] as const) : (['A'] as const);
  return {
    versions: labels.map((label) => {
      let no = 0;
      const blocks = sheet.blocks.map((block): RenderedBlock => (block.type === 'exercise' ? renderExercise(sheet, block, label, ++no) : block));
      return { label, blocks, total: blocks.reduce((sum, b) => sum + (b.type === 'exercise' ? b.points : 0), 0) };
    }),
  };
}

/*
 * Unterrichtsstunden der Lehrerwerkstatt (Etappe 5, #2247; Plan `docs/spiele/lehrerwerkstatt.md`). Eine Stunde ist reines JSON (`LessonPlan`)
 * aus Phasen mit Minuten, jede Phase aus Bausteinen (eigenes Arbeitsblatt, Werkzeug, Spiel, Text). Blätter und Spiele werden nur über ihre
 * Kennung genannt; fehlen sie, sagt die Oberfläche das. Jede Änderung läuft wie beim Arbeitsblatt als serialisierbarer Befehl durch
 * `applyPlanCommand` (später auch für eine KI). Reine Logik ohne Browser.
 */

export const PLAN_TOOLS = ['plot', 'schriftlich', 'malkreuz', 'waage', 'stellenwert', 'zahlenstrahl'] as const;
export type PlanTool = (typeof PLAN_TOOLS)[number];

/** Vorbereitete Eingaben eines Werkzeugs, so wie sie getippt wurden. Fehlende Felder nehmen die Vorgabe der Oberfläche. */
export interface PlanToolInput {
  op?: string;
  method?: string;
  first?: string;
  second?: string;
  cross1?: string;
  cross2?: string;
  scale?: string[];
  place?: string;
  from?: string;
  to?: string;
  step?: string;
  number?: string;
  /** Funktionsplotter: bis zu drei Terme und der Ausschnitt. */
  terms?: string[];
  range?: string;
}

export type PlanPart =
  /** `title`: Name beim Einfügen, für den Hinweis, wenn das Blatt fehlt. */
  | { id: string; type: 'sheet'; sheetId: string; title: string }
  | { id: string; type: 'tool'; tool: PlanTool; input: PlanToolInput }
  | { id: string; type: 'game'; gameId: string; title: string }
  | { id: string; type: 'text'; text: string };

export interface PlanPhase {
  id: string;
  name: string;
  /** Geplante Dauer; 0 = ohne Zeitschalter. */
  minutes: number;
  parts: PlanPart[];
}

export interface LessonPlan {
  v: 1;
  id: string;
  title: string;
  subject: string;
  grade: string;
  phases: PlanPhase[];
  updatedAt: number;
  /** Löschmarke wie beim Arbeitsblatt. */
  deletedAt?: number;
}

export const PLAN_LIMITS = {
  title: 120,
  short: 60,
  text: 2000,
  term: 120,
  number: 12,
  minutes: 180,
  phases: 12,
  parts: 8,
  /** Größe einer Stunde als JSON in Bytes; so passt jede einzelne in den Geräte-Abgleich. */
  bytes: 20_000,
  lessons: 100,
  tombstones: 100,
} as const;

/** Vorschlag beim Anlegen. */
export const PLAN_DEFAULT_PHASES: readonly { name: string; minutes: number }[] = [
  { name: 'Einstieg', minutes: 5 },
  { name: 'Erarbeitung', minutes: 20 },
  { name: 'Übung', minutes: 15 },
  { name: 'Sicherung', minutes: 5 },
];

// ---------------------------------------------------------------- Prüfen fremder Daten

const str = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');
const int = (value: unknown, lo: number, hi: number, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(hi, Math.max(lo, Math.round(value))) : fallback);
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const ID = /^[\w-]{1,40}$/;

const NUMBER_FIELDS = ['first', 'second', 'cross1', 'cross2', 'place', 'from', 'to', 'step', 'number'] as const;
const CHOICE_FIELDS = ['op', 'method', 'range'] as const;

function sanitizeInput(value: unknown): PlanToolInput {
  const v = record(value) ?? {};
  const out: PlanToolInput = {};
  for (const key of NUMBER_FIELDS) if (typeof v[key] === 'string') out[key] = str(v[key], PLAN_LIMITS.number);
  for (const key of CHOICE_FIELDS) if (typeof v[key] === 'string') out[key] = str(v[key], 40);
  if (Array.isArray(v.scale)) out.scale = v.scale.slice(0, 4).map((s) => str(s, PLAN_LIMITS.number));
  if (Array.isArray(v.terms)) out.terms = v.terms.slice(0, 3).map((s) => str(s, PLAN_LIMITS.term));
  return out;
}

export function sanitizePlanPart(value: unknown): PlanPart | null {
  const v = record(value);
  if (!v || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const id = v.id;
  switch (v.type) {
    case 'sheet':
      return typeof v.sheetId === 'string' && ID.test(v.sheetId) ? { id, type: 'sheet', sheetId: v.sheetId, title: str(v.title, PLAN_LIMITS.title) } : null;
    case 'tool': {
      const tool = PLAN_TOOLS.find((t) => t === v.tool);
      return tool ? { id, type: 'tool', tool, input: sanitizeInput(v.input) } : null;
    }
    case 'game':
      // Auch unbekannte Spiele bleiben stehen: Eine neuere App-Fassung kann sie kennen.
      return typeof v.gameId === 'string' && ID.test(v.gameId) ? { id, type: 'game', gameId: v.gameId, title: str(v.title, PLAN_LIMITS.title) } : null;
    case 'text':
      return { id, type: 'text', text: str(v.text, PLAN_LIMITS.text) };
    default:
      return null;
  }
}

/** Liste mit eindeutigen Kennungen, höchstens `max` Einträge. */
function unique<T extends { id: string }>(value: unknown, max: number, clean: (raw: unknown) => T | null): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const raw of Array.isArray(value) ? value.slice(0, max) : []) {
    const item = clean(raw);
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function sanitizePlanPhase(value: unknown): PlanPhase | null {
  const v = record(value);
  if (!v || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  return { id: v.id, name: str(v.name, PLAN_LIMITS.short), minutes: int(v.minutes, 0, PLAN_LIMITS.minutes, 0), parts: unique(v.parts, PLAN_LIMITS.parts, sanitizePlanPart) };
}

/** Größe als JSON in UTF-8-Bytes. */
export const planBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

export function sanitizeLessonPlan(value: unknown): LessonPlan | null {
  const v = record(value);
  if (!v || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const deletedAt = typeof v.deletedAt === 'number' && Number.isFinite(v.deletedAt) && v.deletedAt > 0 ? Math.round(v.deletedAt) : undefined;
  const lesson: LessonPlan = {
    v: 1,
    id: v.id,
    title: deletedAt === undefined ? str(v.title, PLAN_LIMITS.title) : '',
    subject: deletedAt === undefined ? str(v.subject, PLAN_LIMITS.short) : '',
    grade: deletedAt === undefined ? str(v.grade, PLAN_LIMITS.short) : '',
    phases: deletedAt === undefined ? unique(v.phases, PLAN_LIMITS.phases, sanitizePlanPhase) : [],
    updatedAt: int(v.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0),
    ...(deletedAt !== undefined ? { deletedAt } : {}),
  };
  // Zu große Stunden verlieren hinten Bausteine, statt den Speicher zu sprengen.
  while (planBytes(lesson) > PLAN_LIMITS.bytes) {
    const last = [...lesson.phases].reverse().find((p) => p.parts.length > 0);
    if (!last) break;
    last.parts.pop();
  }
  return lesson;
}

export function createLessonPlan(id: string, now: number): LessonPlan {
  return sanitizeLessonPlan({ v: 1, id, title: 'Unterrichtsstunde', phases: PLAN_DEFAULT_PHASES.map((p, i) => ({ ...p, id: `p${i + 1}`, parts: [] })), updatedAt: now })!;
}

/** Geplante Minuten aller Phasen. */
export const planMinutes = (lesson: LessonPlan): number => lesson.phases.reduce((sum, p) => sum + p.minutes, 0);

// ---------------------------------------------------------------- Befehle

export type PlanCommand =
  | { type: 'setMeta'; patch: Partial<Pick<LessonPlan, 'title' | 'subject' | 'grade'>> }
  | { type: 'addPhase'; phase: PlanPhase; index?: number }
  | { type: 'updatePhase'; id: string; patch: Partial<Pick<PlanPhase, 'name' | 'minutes'>> }
  | { type: 'movePhase'; id: string; to: number }
  | { type: 'removePhase'; id: string }
  | { type: 'addPart'; phase: string; part: PlanPart; index?: number }
  | { type: 'updatePart'; phase: string; id: string; patch: Record<string, unknown> }
  | { type: 'movePart'; phase: string; id: string; to: number }
  | { type: 'removePart'; phase: string; id: string };

/** Verschiebt den Eintrag mit `id`; `null`, wenn sich nichts ändert. */
function moved<T extends { id: string }>(list: readonly T[], id: string, to: unknown): T[] | null {
  const at = list.findIndex((x) => x.id === id);
  if (at < 0) return null;
  const target = int(to, 0, list.length - 1, at);
  if (target === at) return null;
  const out = [...list];
  const [item] = out.splice(at, 1);
  out.splice(target, 0, item!);
  return out;
}

/** Phasen nach dem Befehl; `null`, wenn er nicht geht. */
function changedPhases(phases: readonly PlanPhase[], command: Exclude<PlanCommand, { type: 'setMeta' }>): PlanPhase[] | null {
  switch (command.type) {
    case 'addPhase': {
      const phase = sanitizePlanPhase(command.phase);
      if (!phase || phases.length >= PLAN_LIMITS.phases || phases.some((p) => p.id === phase.id)) return null;
      const out = [...phases];
      out.splice(int(command.index, 0, out.length, out.length), 0, phase);
      return out;
    }
    case 'updatePhase': {
      const old = phases.find((p) => p.id === command.id);
      const phase = old && sanitizePlanPhase({ ...old, ...command.patch, id: old.id, parts: old.parts });
      return phase ? phases.map((p) => (p === old ? phase : p)) : null;
    }
    case 'movePhase':
      return moved(phases, command.id, command.to);
    case 'removePhase':
      return phases.some((p) => p.id === command.id) ? phases.filter((p) => p.id !== command.id) : null;
    case 'addPart':
    case 'updatePart':
    case 'movePart':
    case 'removePart': {
      const phase = phases.find((p) => p.id === command.phase);
      if (!phase) return null;
      let parts: PlanPart[] | null = null;
      if (command.type === 'addPart') {
        const part = sanitizePlanPart(command.part);
        if (part && phase.parts.length < PLAN_LIMITS.parts && !phase.parts.some((p) => p.id === part.id)) {
          parts = [...phase.parts];
          parts.splice(int(command.index, 0, parts.length, parts.length), 0, part);
        }
      } else if (command.type === 'updatePart') {
        const old = phase.parts.find((p) => p.id === command.id);
        const part = old && sanitizePlanPart({ ...old, ...command.patch, id: old.id, type: old.type });
        if (part) parts = phase.parts.map((p) => (p === old ? part : p));
      } else if (command.type === 'movePart') parts = moved(phase.parts, command.id, command.to);
      else if (phase.parts.some((p) => p.id === command.id)) parts = phase.parts.filter((p) => p.id !== command.id);
      return parts && phases.map((p) => (p === phase ? { ...phase, parts } : p));
    }
    default:
      return null;
  }
}

/** Unbekannte oder unmögliche Befehle geben dasselbe Objekt zurück, sonst eine neue, geprüfte Stunde mit jüngerem `updatedAt`. */
export function applyPlanCommand(lesson: LessonPlan, command: PlanCommand, now: number = Date.now()): LessonPlan {
  if (lesson.deletedAt !== undefined) return lesson;
  let next: LessonPlan;
  if (command.type === 'setMeta') {
    const { title = lesson.title, subject = lesson.subject, grade = lesson.grade } = command.patch;
    next = { ...lesson, title, subject, grade };
  } else {
    const phases = changedPhases(lesson.phases, command);
    if (!phases) return lesson;
    next = { ...lesson, phases };
  }
  next.updatedAt = Math.max(now, lesson.updatedAt + 1);
  if (planBytes(next) > PLAN_LIMITS.bytes) return lesson;
  return sanitizeLessonPlan(next) ?? lesson;
}

// ---------------------------------------------------------------- Listen (Speicher und Geräte-Abgleich)

/** Neueste zuerst, bei gleicher Zeit nach Kennung – auf allen Geräten gleich. */
const newestFirst = (a: LessonPlan, b: LessonPlan) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Je Kennung gilt die jüngere Fassung; bei Gleichstand die Löschmarke, sonst die im Text größere. */
export function mergeLessonPlans(a: readonly LessonPlan[], b: readonly LessonPlan[]): LessonPlan[] {
  const byId = new Map<string, LessonPlan>();
  const wins = (x: LessonPlan, y: LessonPlan) =>
    x.updatedAt !== y.updatedAt ? x.updatedAt > y.updatedAt : (x.deletedAt !== undefined) !== (y.deletedAt !== undefined) ? x.deletedAt !== undefined : JSON.stringify(x) > JSON.stringify(y);
  for (const lesson of [...a, ...b]) {
    const old = byId.get(lesson.id);
    if (!old || wins(lesson, old)) byId.set(lesson.id, lesson);
  }
  const all = [...byId.values()].sort(newestFirst);
  const live = all.filter((l) => l.deletedAt === undefined).slice(0, PLAN_LIMITS.lessons);
  const gone = all.filter((l) => l.deletedAt !== undefined).slice(0, PLAN_LIMITS.tombstones);
  return [...live, ...gone].sort(newestFirst);
}

export function sanitizeLessonPlans(value: unknown): LessonPlan[] {
  if (!Array.isArray(value)) return [];
  return mergeLessonPlans(
    value.map(sanitizeLessonPlan).filter((l): l is LessonPlan => l !== null),
    [],
  );
}

/** Die neuesten Stunden (samt Löschmarken), die zusammen als JSON in `maxBytes` passen. */
export function fitLessonPlans(lessons: readonly LessonPlan[], maxBytes: number): LessonPlan[] {
  const out: LessonPlan[] = [];
  let size = 2;
  for (const lesson of [...lessons].sort(newestFirst)) {
    const bytes = planBytes(lesson) + 1;
    if (size + bytes > maxBytes) continue;
    size += bytes;
    out.push(lesson);
  }
  return out;
}

export function deletedLessonPlan(lesson: LessonPlan, now: number): LessonPlan {
  const at = Math.max(now, lesson.updatedAt + 1);
  return { ...createLessonPlan(lesson.id, at), title: '', phases: [], updatedAt: at, deletedAt: at };
}

import { checksum, customProblem, customQuestDef, decodeCustomQuest, type CustomQuest, type QuestDef } from '@brett-und-blatt/quests';
import type { ClassCoopView } from '@brett-und-blatt/online';
import { useSyncExternalStore } from 'react';
import { gameInfos } from './modules';
import { registerQuestSource } from './questCatalog';

/*
 * Eigene Quests auf diesem Gerät (Q6, #1658): selbst angelegte und von Bekannten geöffnete (Link, QR). Beides liegt nur im Browser
 * dieses Geräts (`brett-und-blatt:eigene-quests`), nicht im Pass und nicht auf dem Server; der Stand je Pass steht wie bei allen
 * Quests im Quest-Stand. Gemeinsame Quests einer Klasse kommen über die Ansicht der Klasse (`setClassCoops`) und werden als letzter
 * Stand gemerkt, damit Fertiges im Buch bleibt (auch, wenn die Leitung die Quest wegnimmt). Die Quest-Quelle liefert daraus die Definitionen.
 */

/** Die Quest-Definition mit den Spielnamen der App. */
export const customDef = (quest: CustomQuest, idPrefix?: string): QuestDef => customQuestDef(quest, idPrefix, { game: (id) => gameInfos.find((g) => g.id === id)?.name ?? id });

const KEY = 'brett-und-blatt:eigene-quests';
const CLASS_KEY = 'brett-und-blatt:klassen-koop';
const ARCHIVE_KEY = 'brett-und-blatt:klassen-koop-alt';
const MAX_ARCHIVE = 30;
export const MAX_CUSTOM = 20;

export interface StoredCustom {
  quest: CustomQuest;
  /** Hier angelegt (bearbeitbar) oder von anderen geöffnet. */
  own: boolean;
  at: number;
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

let listeners = new Set<() => void>();
let version = 0;
const notify = () => {
  version++;
  for (const l of listeners) l();
};

let customCache: StoredCustom[] | null = null;

/** Die eigenen und geöffneten Quests dieses Geräts (neueste zuerst); Ungültiges wird verworfen. */
export function loadCustom(): StoredCustom[] {
  if (customCache) return customCache;
  const raw = read(KEY);
  const seen = new Set<string>();
  customCache = (Array.isArray(raw) ? raw : [])
    .flatMap((item): StoredCustom[] => {
      const quest = (item as StoredCustom | null)?.quest;
      if (!quest || typeof quest !== 'object' || customProblem(quest) !== null || seen.has(quest.id)) return [];
      seen.add(quest.id);
      return [{ quest, own: (item as StoredCustom).own === true, at: typeof (item as StoredCustom).at === 'number' ? (item as StoredCustom).at : 0 }];
    })
    .slice(0, MAX_CUSTOM);
  return customCache;
}

/** Speichert oder ersetzt eine Quest; `false`, wenn sie ungültig ist oder das Gerät voll ist. */
export function saveCustom(quest: CustomQuest, own: boolean, at = Date.now()): boolean {
  if (customProblem(quest) !== null) return false;
  const rest = loadCustom().filter((c) => c.quest.id !== quest.id);
  if (rest.length >= MAX_CUSTOM) return false;
  customCache = [{ quest, own, at }, ...rest];
  write(KEY, customCache);
  notify();
  return true;
}

export function deleteCustom(id: string): void {
  customCache = loadCustom().filter((c) => c.quest.id !== id);
  write(KEY, customCache);
  notify();
}

/** Das Ergebnis, eine Quest aus einem Text zu lesen. */
export type CustomImport = { ok: true; quest: CustomQuest; known: boolean } | { ok: false; reason: 'bad' | 'class' };

/**
 * Liest eine geteilte Quest, ohne sie zu speichern (die Oberfläche zeigt erst die Vorschau). Gemeinsame Quests der Klasse kommen
 * über die Klasse, nie über einen Link.
 */
export function readCustom(code: string): CustomImport {
  const quest = decodeCustomQuest(code.trim());
  if (!quest) return { ok: false, reason: 'bad' };
  if (quest.coop === 'class') return { ok: false, reason: 'class' };
  return { ok: true, quest, known: loadCustom().some((c) => c.quest.id === quest.id) };
}

/** Der Quest-Text aus einem eingefügten Link oder dem Text selbst. */
export function customCodeFrom(text: string): string | null {
  const raw = text.trim();
  const m = /[?&]quest=([^&\s]+)/.exec(raw);
  let code = raw;
  if (m) {
    try {
      code = decodeURIComponent(m[1]!);
    } catch {
      return null;
    }
  }
  return /^[12]q~/.test(code) ? code : null;
}

// ------------------------------------------------------------------ Gemeinsame Quests der Klassen

const sums = new Map<string, number>();
const classCoops = new Map<string, ClassCoopView[]>();
let classLoaded = false;
/** Gemeinsame Quests, die die Leitung weggenommen hat: Sie bleiben nur im Buch, wo sie schon geschafft sind. */
let archive: { code: string; coop: ClassCoopView }[] = [];

const validCoop = (c: unknown): c is ClassCoopView => {
  const v = c as ClassCoopView | null;
  return typeof v?.id === 'string' && typeof v.spec === 'string' && Number.isInteger(v.target) && Number.isFinite(v.sum);
};

function loadClassCoops(): void {
  if (classLoaded) return;
  classLoaded = true;
  const old = read(ARCHIVE_KEY);
  archive = (Array.isArray(old) ? old : []).filter((a) => typeof a?.code === 'string' && validCoop(a.coop)).slice(0, MAX_ARCHIVE);
  const raw = read(CLASS_KEY);
  if (typeof raw !== 'object' || raw === null) return;
  for (const [code, list] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(list)) classCoops.set(code, list.filter(validCoop).slice(0, 5));
  }
}

/** Merkt die gemeinsamen Quests einer Klasse aus ihrer Ansicht (nur Mitglieder ohne Leitung bekommen sie); `null` vergisst sie. */
export function setClassCoops(code: string, list: readonly ClassCoopView[] | null): void {
  loadClassCoops();
  const previous = classCoops.get(code) ?? [];
  const before = JSON.stringify(previous);
  if (list && list.length > 0) classCoops.set(code, list.map((c) => ({ ...c })));
  else classCoops.delete(code);
  if (JSON.stringify(classCoops.get(code) ?? []) === before) return;
  // Was weggenommen wurde, merkt sich das Gerät nur fürs Buch (Fertiges bleibt dort).
  const kept = new Set((classCoops.get(code) ?? []).map((c) => c.id));
  const gone = previous.filter((c) => !kept.has(c.id));
  if (gone.length > 0) {
    archive = [...gone.map((coop) => ({ code, coop })), ...archive.filter((a) => !(a.code === code && gone.some((g) => g.id === a.coop.id)))].slice(0, MAX_ARCHIVE);
    write(ARCHIVE_KEY, archive);
  }
  write(CLASS_KEY, Object.fromEntries(classCoops));
  classCoopQuests(); // übernimmt die neuen Summen
  notify();
}

/** Ein Teil der Kennung, der den (Emoji-)Klassencode in Quest-IDs ersetzt. */
export const classCoopKey = (code: string): string => checksum(code, 'koop');

export interface ClassCoopQuest {
  code: string;
  def: QuestDef;
  coop: ClassCoopView;
}

function coopQuest(code: string, coop: ClassCoopView): ClassCoopQuest | null {
  const quest = decodeCustomQuest(coop.spec);
  if (!quest || quest.id !== coop.id || quest.coop !== 'class' || quest.by !== 'teacher' || quest.n !== coop.target) return null;
  const def = customDef(quest, `koop:${classCoopKey(code)}`);
  // Die zuletzt bekannte Summe der Klasse gilt gleich beim Öffnen, ohne dass die Klasse erst neu geladen sein muss.
  if (coop.sum > (sums.get(def.id) ?? -1)) sums.set(def.id, Math.floor(coop.sum));
  return { code, def, coop };
}

/** Die gemeinsamen Quests der Klassen als Definitionen; nur Quests, die zur Klasse passen (Lehrkraft, Klasse, Soll gleich). */
export function classCoopQuests(): ClassCoopQuest[] {
  loadClassCoops();
  return [...classCoops].flatMap(([code, list]) => list.flatMap((coop) => coopQuest(code, coop) ?? []));
}

/** Weggenommene gemeinsame Quests, die in diesem Pass schon geschafft sind (`done`): Sie bleiben im Buch. */
function archivedCoopQuests(done: Readonly<Record<string, number>>): ClassCoopQuest[] {
  loadClassCoops();
  return archive.flatMap((a) => {
    const found = coopQuest(a.code, a.coop);
    return found && done[found.def.id] !== undefined ? [found] : [];
  });
}

// ------------------------------------------------------------------ Summen der Gruppen (nur im Speicher)

/** Setzt die bekannte Summe der Gruppe für eine gemeinsame Quest (wächst nur). */
export function setGroupSum(questId: string, sum: number): void {
  if (!Number.isFinite(sum) || sum <= (sums.get(questId) ?? -1)) return;
  sums.set(questId, Math.floor(sum));
  notify();
}

/** Die bekannte Summe der Gruppe; `undefined`, solange sie unbekannt ist. */
export const groupSumOf = (questId: string): number | undefined => sums.get(questId);

/** Nur für Tests. */
export function resetCustomForTests(): void {
  customCache = null;
  classCoops.clear();
  classLoaded = false;
  archive = [];
  sums.clear();
  listeners = new Set();
}

export function onCustomChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Hat dieses Gerät eine gemeinsame Quest (Klasse oder Familie)? Dann lohnt sich das Abgleichen nach dem Zählen. */
export function hasCoopQuests(): boolean {
  return loadCustom().some((c) => c.quest.coop === 'family') || classCoopQuests().length > 0;
}

/** Hook: ändert sich, wenn eigene Quests oder gemeinsame Summen sich ändern. */
export function useCustomVersion(): number {
  return useSyncExternalStore(onCustomChange, () => version, () => version);
}

// ------------------------------------------------------------------ Quelle

/** Die Definitionen: eigene und geöffnete Quests (die Vorlagen für die Klasse zählen hier nicht), gemeinsame Quests der Klassen und weggenommene, die schon geschafft sind. */
export function customQuestDefs(done: Readonly<Record<string, number>> = {}): QuestDef[] {
  return [...loadCustom().filter((c) => c.quest.coop !== 'class').map((c) => customDef(c.quest)), ...classCoopQuests().map((c) => c.def), ...archivedCoopQuests(done).map((c) => c.def)];
}

registerQuestSource((_now, ctx) => customQuestDefs(ctx?.done));

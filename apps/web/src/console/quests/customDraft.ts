import { CUSTOM_BACKZEIT_CHOICES, CUSTOM_DEEDS, CUSTOM_GAMES_MAX, CUSTOM_STAMPS, CUSTOM_TASKS_MAX, customBounds, customProblem, customTasks, customTemplate, emptyQuestState, encodeCustomQuest, type CustomAuthor, type CustomQuest, type CustomReward, type CustomTask } from '@brett-und-blatt/quests';
import { customDef } from '../../lib/questCustom';
import { paths } from '../../lib/router';
import { ownEntry, type QuestEntry } from '../../lib/questSources';

/*
 * Reine Hilfen des Quest-Editors (Q6, #1658): Entwurf anlegen, Vorlage, Absender und Belohnung ändern, Vorschau und Link bauen.
 * Gespeichert wird erst, wenn `customProblem` nichts mehr findet.
 */

/** Eine neue Kennung für eine eigene Quest (`q-` und sechs Zeichen). */
export function newCustomId(random: () => number = Math.random): string {
  let s = 'q-';
  while (s.length < 8) s += Math.floor(random() * 36).toString(36);
  return s;
}

export function emptyCustom(by: CustomAuthor = 'family', id: string = newCustomId()): CustomQuest {
  const tpl = customTemplate('partien')!;
  return { v: 1, id, tpl: tpl.id, n: tpl.suggest, title: tpl.title, by };
}

/** Dieselbe Aufgabe mit anderer Vorlage: Soll folgt, Beschränkungen bleiben nur, wo die neue Vorlage sie kennt. */
function retemplate(task: CustomTask, id: string): CustomTask {
  const next = customTemplate(id);
  if (!next) return task;
  const deed = next.id === 'welt' ? (task.deed ?? CUSTOM_DEEDS[0]!.id) : undefined;
  const games = task.games && next.games ? task.games.slice(0, next.games === 'many' ? CUSTOM_GAMES_MAX : 1) : undefined;
  const base: CustomTask = { tpl: id, n: 0, ...(deed ? { deed } : {}), ...(games ? { games } : {}), ...(task.topic && next.topic ? { topic: task.topic } : {}) };
  const { min, max, suggest } = customBounds(base);
  return { ...base, n: Math.min(max, Math.max(min, task.n === customBounds(task).suggest ? suggest : task.n)) };
}

/** Ersetzt die Aufgabe `index` (0 ist die erste); alle übrigen Angaben der Quest bleiben. */
export function setTask(q: CustomQuest, index: number, task: CustomTask): CustomQuest {
  const { tpl, n, games, deed, topic } = task;
  const clean: CustomTask = { tpl, n, ...(games?.length ? { games } : {}), ...(deed ? { deed } : {}), ...(topic ? { topic } : {}) };
  if (index === 0) {
    const { tpl: _tpl, n: _n, games: _games, deed: _deed, topic: _topic, ...rest } = q;
    return { ...rest, ...clean };
  }
  return { ...q, more: (q.more ?? []).map((old, i) => (i === index - 1 ? clean : old)) };
}

/** Wechselt die Vorlage einer Aufgabe; bei der ersten folgt auch der (noch unveränderte) Titel. */
export function setTemplate(q: CustomQuest, id: string, index = 0): CustomQuest {
  const task = customTasks(q)[index];
  const next = customTemplate(id);
  if (!task || !next) return q;
  const title = index === 0 && (q.title === '' || q.title === customTemplate(q.tpl)?.title) ? next.title : q.title;
  return { ...setTask(q, index, retemplate(task, id)), title };
}

/** Darf noch eine Aufgabe dazu? Gemeinsame Ziele haben nur eine. */
export const canAddTask = (q: CustomQuest): boolean => q.coop === undefined && customTasks(q).length < CUSTOM_TASKS_MAX;

export function addTask(q: CustomQuest): CustomQuest {
  if (!canAddTask(q)) return q;
  const tpl = customTemplate('partien')!;
  return { ...q, more: [...(q.more ?? []), { tpl: tpl.id, n: tpl.suggest }] };
}

/** Entfernt eine weitere Aufgabe (`index` ab 1; die erste bleibt). */
export function removeTask(q: CustomQuest, index: number): CustomQuest {
  const { more, ...rest } = q;
  const left = (more ?? []).filter((_, i) => i !== index - 1);
  return left.length > 0 ? { ...rest, more: left } : rest;
}

/** Wechselt den Absender: Belohnung und Gruppe, die zum neuen nicht passen, fallen weg (Kinder: nur Stempel, keine Gruppe). */
export function setAuthor(q: CustomQuest, by: CustomAuthor): CustomQuest {
  const { coop: _coop, reward, ...rest } = q;
  const keepReward = reward && !(by === 'child' && reward.kind === 'backzeit');
  return { ...rest, by, ...(keepReward ? { reward } : {}) };
}

/** Setzt die Belohnung (Art und Wert); `none` entfernt sie. */
export function setReward(q: CustomQuest, kind: 'none' | 'stamp' | 'backzeit'): CustomQuest {
  const { reward: _reward, ...rest } = q;
  if (kind === 'stamp') return { ...rest, reward: { kind: 'stamp', name: q.reward?.kind === 'stamp' ? q.reward.name : CUSTOM_STAMPS[0]! } };
  if (kind === 'backzeit' && q.by !== 'child') return { ...rest, reward: { kind: 'backzeit', minutes: q.reward?.kind === 'backzeit' ? q.reward.minutes : CUSTOM_BACKZEIT_CHOICES[0]! } };
  return rest;
}

export function withReward(q: CustomQuest, reward: CustomReward): CustomQuest {
  return { ...q, reward };
}

/** Die Gruppe, die dieser Absender wählen darf (Lehrkraft: Klasse, Eltern: Familie, Kinder keine). */
export const coopFor = (by: CustomAuthor): 'class' | 'family' | null => (by === 'teacher' ? 'class' : by === 'family' ? 'family' : null);

export function setCoop(q: CustomQuest, on: boolean): CustomQuest {
  const { coop: _coop, ...rest } = q;
  const scope = coopFor(q.by);
  return on && scope && q.more === undefined ? { ...rest, coop: scope } : rest;
}

/** Kann der Entwurf gespeichert werden? `null` heißt ja, sonst der Hinweis. */
export const draftProblem = (q: CustomQuest): string | null => customProblem(q);

/** So sieht die Quest im Buch aus (noch ohne Fortschritt). */
export function previewEntry(q: CustomQuest, now = Date.now()): QuestEntry {
  return ownEntry(customDef(q), emptyQuestState(), now);
}

/** Der Link zu einer geteilten Quest; `null`, wenn sie nicht teilbar ist (ungültig, zu lang oder für die Klasse bestimmt). */
export function customLink(q: CustomQuest): string | null {
  const code = encodeCustomQuest(q);
  return code ? `${window.location.origin}${window.location.pathname}${paths.customQuest(code)}` : null;
}

import { CUSTOM_BACKZEIT_CHOICES, CUSTOM_STAMPS, customProblem, customQuestDef, customTemplate, emptyQuestState, encodeCustomQuest, type CustomAuthor, type CustomQuest, type CustomReward } from '@brett-und-blatt/quests';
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

/** Wechselt die Vorlage: Soll und (noch unveränderter) Titel folgen der neuen Vorlage. */
export function setTemplate(q: CustomQuest, id: string): CustomQuest {
  const next = customTemplate(id);
  if (!next) return q;
  const old = customTemplate(q.tpl);
  const n = Math.min(next.max, Math.max(next.min, q.n === old?.suggest ? next.suggest : q.n));
  const title = q.title === '' || q.title === old?.title ? next.title : q.title;
  return { ...q, tpl: id, n, title };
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
  return on && scope ? { ...rest, coop: scope } : rest;
}

/** Kann der Entwurf gespeichert werden? `null` heißt ja, sonst der Hinweis. */
export const draftProblem = (q: CustomQuest): string | null => customProblem(q);

/** So sieht die Quest im Buch aus (noch ohne Fortschritt). */
export function previewEntry(q: CustomQuest, now = Date.now()): QuestEntry {
  return ownEntry(customQuestDef(q), emptyQuestState(), now);
}

/** Der Link zu einer geteilten Quest; `null`, wenn sie nicht teilbar ist (ungültig, zu lang oder für die Klasse bestimmt). */
export function customLink(q: CustomQuest): string | null {
  const code = encodeCustomQuest(q);
  return code ? `${window.location.origin}${window.location.pathname}${paths.customQuest(code)}` : null;
}

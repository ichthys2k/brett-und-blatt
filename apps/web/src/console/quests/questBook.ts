import { figureLabel } from '@brett-und-blatt/engine';
import type { QuestDef, QuestReward } from '@brett-und-blatt/quests';
import type { QuestEntry } from '../../lib/questSources';
import { paths } from '../../lib/router';

/*
 * Reine Hilfen für das Quest-Buch (#1652): Aufteilung in „Offen“ und „Geschafft“ und Texte der Belohnungen.
 * Nichts davon verändert den Quest-Stand.
 */

export const QUEST_PAGES = ['open', 'raetsel', 'stand', 'stamps', 'done'] as const;
export type QuestPage = (typeof QUEST_PAGES)[number];

/** Die Seite aus der Adresse (`?seite=…`); unbekannt oder fehlend: Offen. */
export function parseQuestPage(raw: string | undefined): QuestPage {
  return QUEST_PAGES.find((id) => id === raw) ?? 'open';
}

/** Offene (und noch gesperrte) Quests; ein Angebot, das vorbei ist, erscheint nirgends (nichts geht verloren, es ist nur weg). */
export function openEntries(entries: readonly QuestEntry[]): QuestEntry[] {
  return entries.filter((e) => e.view.status === 'open' || e.view.status === 'locked');
}

/** Geschaffte Quests: die mit Datum zuerst (jüngste oben), danach die ohne Datum in ihrer Reihenfolge. */
export function doneEntries(entries: readonly QuestEntry[], done: Readonly<Record<string, number>>): QuestEntry[] {
  return entries
    .filter((e) => e.view.status === 'done')
    .map((entry, i) => ({ entry, i, at: done[entry.def.id] ?? 0 }))
    .sort((a, b) => b.at - a.at || a.i - b.i)
    .map(({ entry }) => entry);
}

/** Kurzer Text einer Belohnung. */
export function rewardLabel(reward: QuestReward): string {
  switch (reward.kind) {
    case 'backzeit':
      return `🥨 ${reward.minutes} Min. Backzeit`;
    case 'figurePart': {
      const [slot = '', form = ''] = reward.part.split(':');
      return `🧍 ${figureLabel(slot, form)}`;
    }
    case 'stamp':
      return `🔖 ${reward.name}`;
  }
}

/** Belohnung bzw. Auswahl einer Quest als Text; `null` ohne Belohnung. Bei `choice` wählt das Kind eine davon. */
export function rewardsText(def: Pick<QuestDef, 'rewards' | 'rewardChoice'>): { choice: boolean; text: string } | null {
  if (!def.rewards || def.rewards.length === 0) return null;
  return { choice: def.rewardChoice === true, text: def.rewards.map(rewardLabel).join(def.rewardChoice ? ' · ' : ', ') };
}

/** Die gewählte Belohnung einer Quest als Text; `null`, wenn nichts gewählt oder der Index nicht (mehr) passt. */
export function chosenText(def: Pick<QuestDef, 'rewards'>, index: number | undefined): string | null {
  const reward = index === undefined ? undefined : def.rewards?.[index];
  return reward ? rewardLabel(reward) : null;
}

/** Fertige Quests mit Auswahl, bei denen noch nichts gewählt wurde. */
export function choosableEntries(entries: readonly QuestEntry[], claimed: Readonly<Record<string, number>>): QuestEntry[] {
  return entries.filter((e) => e.view.status === 'done' && e.def.rewardChoice === true && (e.def.rewards?.length ?? 0) > 0 && claimed[e.def.id] === undefined);
}

/** Fertige eingebaute Quests mit einer festen Belohnung (ohne Auswahl), die das Kind noch nicht abgeholt hat (Q2.3). */
export function collectableEntries(entries: readonly QuestEntry[], claimed: Readonly<Record<string, number>>): QuestEntry[] {
  return entries.filter((e) => e.view.status === 'done' && e.def.source === 'builtin' && e.def.rewardChoice !== true && e.def.rewards?.length === 1 && claimed[e.def.id] === undefined);
}

/**
 * Ruhige Meldung nach dem Abholen einer Backzeit-Belohnung, ohne Verlustsprache. `minutes` ist der Betrag der Belohnung,
 * `payout` das Ergebnis: gebucht (`booked`), heute nicht in der Tagesration, die Belohnung wartet abholbar (`waiting`,
 * Q2.4) oder nicht gebucht, z. B. Brezelbach aus (`off`).
 */
export function backzeitNote(minutes: number, payout: { backzeit?: { seconds: number }; waiting?: true } | undefined): { key: 'booked' | 'waiting' | 'off'; minutes: string } {
  if (payout?.waiting) return { key: 'waiting', minutes: `${minutes} Min.` };
  if (!payout?.backzeit) return { key: 'off', minutes: `${minutes} Min.` };
  return { key: 'booked', minutes: `${Math.round(payout.backzeit.seconds / 60)} Min.` };
}

/** Die Welt einer Quest: die Id aus dem ersten Ziel, das ein Welt-Ereignis in einer bestimmten Welt zählt; sonst `null`. Keine zweite Pflege der Id. */
export function questWorldId(def: Pick<QuestDef, 'goals'>): string | null {
  for (const goal of def.goals) {
    if (goal.match.kind === 'worldEvent' && goal.match.worldId) return goal.match.worldId;
  }
  return null;
}

/** Adresse „Zur Welt“: nur bei offenen Quests mit Welt-Ziel (nicht gesperrt, nicht fertig); sonst `null`. */
export function questWorldHref(entry: Pick<QuestEntry, 'def' | 'view'>): string | null {
  if (entry.view.status !== 'open') return null;
  const worldId = questWorldId(entry.def);
  return worldId ? paths.world(worldId) : null;
}

/** Die Rätselkette einer Quest: die Kennung aus dem ersten Ziel mit `lockOpened` (#1770); sonst `null`. */
export function questChainId(def: Pick<QuestDef, 'goals'>): string | null {
  for (const goal of def.goals) if (goal.match.kind === 'lockOpened') return goal.match.chainId;
  return null;
}

/** Adresse „Zu den Schlössern“: nur bei offenen Quests mit Rätselkette; sonst `null`. */
export function questLockHref(entry: Pick<QuestEntry, 'def' | 'view'>): string | null {
  if (entry.view.status !== 'open') return null;
  const id = questChainId(entry.def);
  return id ? paths.riddle(id) : null;
}

/** Adresse „Zur Wiese“: nur bei offenen Quests, die Tiere der Stillarbeits-Wiese zählen (#1771); sonst `null`. */
export function questMeadowHref(entry: Pick<QuestEntry, 'def' | 'view'>): string | null {
  if (entry.view.status !== 'open') return null;
  return entry.def.goals.some((g) => g.match.kind === 'animalCame') ? paths.stillarbeit : null;
}

/** Adresse „Zum Stand“: nur bei offenen Quests, die Kundschaft am Brezelstand zählen (#1769); sonst `null`. */
export function questStandHref(entry: Pick<QuestEntry, 'def' | 'view'>): string | null {
  if (entry.view.status !== 'open') return null;
  return entry.def.goals.some((g) => g.match.kind === 'customerServed') ? paths.stand : null;
}

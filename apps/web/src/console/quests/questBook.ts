import { figureLabel } from '@brett-und-blatt/engine';
import type { QuestDef, QuestReward } from '@brett-und-blatt/quests';
import type { QuestEntry } from '../../lib/questSources';

/*
 * Reine Hilfen für das Quest-Buch (#1652): Aufteilung in „Offen“ und „Geschafft“ und Texte der Belohnungen.
 * Nichts davon verändert den Quest-Stand.
 */

export const QUEST_PAGES = ['open', 'stamps', 'done'] as const;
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

import { Rng } from '@brett-und-blatt/engine';
import { QUEST_SEASONS, QUEST_TEMPLATES, TIMED_PREFIX, seasonQuestFromId, seasonQuests, templateQuestFromId, timedOffers, type QuestDef, type RngFactory } from '@brett-und-blatt/quests';
import { passBook } from './passes';
import { registerQuestSource, type QuestContext } from './questCatalog';

/*
 * Tages-, Wochen- und Festquests (Q7, #1659). Die Quelle liefert für den Pass (Seed = Pass-Kennung) die Quest des Tages und der
 * Woche aus den Vorlagen, die Quests der Festzeiten, die gerade laufen, und die Fertigen aus früheren Tagen und Jahren, damit sie im
 * Buch bleiben. Nichts verfällt, nichts wird abgezogen; eine versäumte Quest ist einfach weg. Belohnungen: fester Stempel oder
 * wenig Backzeit (`questContractChecks`).
 */

/** Der Zufall kommt vom Seed-Rng der Engine (nie `Math.random`). */
export const questRng: RngFactory = (seed) => Rng.fromSeed(seed, 'quests');

const GUEST_SEED = 'gast';

/** Alle zeitgebundenen Quests für diesen Pass zum Zeitpunkt `now`: heutige Angebote, laufende Feste und Fertiges von früher. */
export function timedQuestDefs(now: number, passId: string | null, done: Readonly<Record<string, number>>): QuestDef[] {
  const seed = passId ?? GUEST_SEED;
  const out: QuestDef[] = [];
  out.push(...timedOffers(QUEST_TEMPLATES, 'day', seed, now, questRng, done));
  out.push(...timedOffers(QUEST_TEMPLATES, 'week', seed, now, questRng, done));
  out.push(...seasonQuests(now, QUEST_SEASONS));
  // Fertige aus früheren Tagen, Wochen und Jahren bleiben im Buch (nur mit ihrem eigenen Seed lassen sie sich genau so wieder aufbauen).
  const known = new Set(out.map((def) => def.id));
  for (const id of Object.keys(done)) {
    if (known.has(id)) continue;
    const prefix = id.split(':')[0];
    const def = prefix === TIMED_PREFIX.season ? seasonQuestFromId(id, QUEST_SEASONS) : prefix === TIMED_PREFIX.day || prefix === TIMED_PREFIX.week ? templateQuestFromId(id, QUEST_TEMPLATES, seed, questRng) : null;
    if (def) out.push(def);
  }
  return out;
}

registerQuestSource((now, ctx?: QuestContext) => {
  // Ohne Kontext gilt der aktive Pass ohne Fertiges; alle, die mehr brauchen (Quest-Buch, Auszahlung), reichen den Kontext mit.
  return timedQuestDefs(now, ctx ? ctx.passId : passBook.activeId(), ctx ? ctx.done : {});
});

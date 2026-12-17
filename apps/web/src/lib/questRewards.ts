import { claimQuestReward, type QuestDef, type QuestReward, type QuestState } from '@brett-und-blatt/quests';
import { applyQuestBackzeit, grantShop, questBackzeitBooked, shopOwned } from '@brett-und-blatt/brezelbach';
import { shopTier } from '@brett-und-blatt/engine';
import { deviceCounterId } from './deviceCounter';
import { loadBrezelbach, updateBrezelbach } from './brezelbachStore';
import { brezelbachAllowed } from './classFlags';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';
import { loadQuests, updateQuestsFor } from './questStore';
import { activeQuestDefs } from './questCatalog';

/*
 * Auszahlung der Quest-Belohnungen (Q2.2, #1665). Ein Figurenteil gehört danach dem Pass wie ein gekauftes: es steht
 * im Brezelbach-Kassenbuch (`shop`, je Gerät, beim Abgleich vereinigt). Die Wahl steht in `claimed` des Quest-Stands.
 * Backzeit (Q2.3, #1666) bucht `applyQuestBackzeit` gegen die Tagesration; die Marke `quest:<id>` im Kassenbuch und `paid` im Quest-Stand sorgen für genau eine Buchung je Quest und Pass.
 * Reihenfolge: erst `claimed`, dann das Teil, und `payClaimed` holt Versäumtes nach (Absturz dazwischen, Abgleich mit
 * einem Gerät, das nur `claimed` kennt). So geht nie ein gewähltes Teil verloren; doppelt bekommen kann man nichts.
 */

/** Teil-Schlüssel (`slot:form`) einer Figurenteil-Belohnung, wenn der Laden das Teil kennt. */
export function rewardPartKey(reward: QuestReward): string | null {
  if (reward.kind !== 'figurePart') return null;
  const [slot = '', form = ''] = reward.part.split(':');
  return shopTier(slot, form) ? `${slot}:${form}` : null;
}

function grantPart(key: string): void {
  const device = deviceCounterId();
  updateBrezelbach((state) => grantShop(state, device, key));
  passSyncSoon(2000);
}

/** Was die Auszahlung einer Belohnung gebracht hat; Backzeit nur, wenn sie diesmal gebucht wurde. */
export interface QuestPayout {
  reward: QuestReward;
  /** Gebuchte Backzeit in Sekunden (0, wenn die Tagesration voll war) und ob die Ration den Betrag gekürzt hat. */
  backzeit?: { seconds: number; capped: boolean };
}

/** Backzeit einer Quest in Minuten, wenn der Stand sie als gewählt oder abgeholt führt. */
function claimedBackzeit(def: QuestDef, state: QuestState): number | null {
  const index = state.claimed[def.id];
  const reward = index === undefined ? undefined : def.rewards?.[index];
  return reward?.kind === 'backzeit' ? reward.minutes : null;
}

/**
 * Bucht die Backzeit einer Quest im Dorf des aktiven Passes, höchstens bis zur Tagesration, und vermerkt es im
 * Quest-Stand (`paid`). Doppelt gebucht wird nie: Das Kassenbuch des Dorfes (`credited`) und die Marke `paid` reisen beide mit dem
 * Abgleich, und jede allein genügt. Ohne Brezelbach (Klasse hat es abgeschaltet) und für Gäste wird nichts gebucht; es
 * bleibt gewählt und kommt später, sobald es geht. `null`: heute nichts zu buchen.
 */
function payBackzeit(questId: string, minutes: number, now: number): { seconds: number; capped: boolean } | null {
  if (passBook.activeIsGuest() || !brezelbachAllowed()) return null;
  let booked: { seconds: number; capped: boolean } | null = null;
  updateBrezelbach((state) => {
    const result = applyQuestBackzeit(state, deviceCounterId(), questId, minutes, now);
    if (!result.reward.duplicate) booked = { seconds: result.reward.seconds, capped: result.reward.capped };
    return result.state;
  });
  updateQuestsFor(null, (state) => (state.paid?.[questId] !== undefined ? state : { ...state, paid: { ...state.paid, [questId]: now } }));
  passSyncSoon(2000);
  return booked as { seconds: number; capped: boolean } | null;
}

/**
 * Wählt bei einer fertigen Quest die Belohnung `index` (bei fester Belohnung einer eingebauten Quest: 0, „abholen“) und
 * zahlt sie aus: Figurenteil über den Laden, Backzeit gegen die Tagesration. `null`, wenn die Wahl nicht gilt.
 */
export function claimQuest(def: QuestDef, index: number, passId: string | null = null, now = Date.now()): QuestPayout | null {
  let reward: QuestReward | null = null;
  updateQuestsFor(passId, (state) => {
    const result = claimQuestReward(state, def, index);
    if (!result) return state;
    reward = result.reward;
    return result.state;
  });
  const claimed = reward as QuestReward | null;
  if (!claimed) return null;
  const key = rewardPartKey(claimed);
  if (key) grantPart(key);
  const payout: QuestPayout = { reward: claimed };
  // Backzeit gehört dem aktiven Pass; für einen anderen Pass holt `payClaimed` sie nach, sobald er aktiv ist.
  if (claimed.kind === 'backzeit' && (passId === null || passId === passBook.activeId())) {
    const booked = payBackzeit(def.id, claimed.minutes, now);
    if (booked) payout.backzeit = booked;
  }
  return payout;
}

/** Wie `claimQuest`, nur ob die Wahl jetzt gilt. */
export function chooseQuestReward(def: QuestDef, index: number, passId: string | null = null): boolean {
  return claimQuest(def, index, passId) !== null;
}

/**
 * Holt Versäumtes nach, deren Wahl im Quest-Stand steht: Teile, die noch nicht im Besitz sind, und Backzeit, die weder
 * im Kassenbuch noch als `paid` vermerkt ist. Liefert die nachgeholten Schlüssel (Teile) bzw. `backzeit:<Quest>`.
 */
export function payClaimed(state: QuestState = loadQuests(), defs: readonly QuestDef[] = activeQuestDefs(Date.now()), now = Date.now()): string[] {
  const owned = shopOwned(updateBrezelbach((s) => s));
  const missing: string[] = [];
  for (const def of defs) {
    const index = state.claimed[def.id];
    const reward = index === undefined ? undefined : def.rewards?.[index];
    const key = reward ? rewardPartKey(reward) : null;
    if (key && !owned.has(key) && !missing.includes(key)) missing.push(key);
  }
  for (const key of missing) grantPart(key);
  for (const def of defs) {
    const minutes = claimedBackzeit(def, state);
    if (minutes === null) continue;
    if (state.paid?.[def.id] !== undefined || questBackzeitBooked(loadBrezelbach(), def.id)) {
      // Schon gebucht (Kassenbuch) und nur die Marke fehlt: Marke nachtragen, nichts buchen.
      if (state.paid?.[def.id] === undefined) updateQuestsFor(null, (s) => (s.paid?.[def.id] !== undefined ? s : { ...s, paid: { ...s.paid, [def.id]: now } }));
      continue;
    }
    if (payBackzeit(def.id, minutes, now)) missing.push(`backzeit:${def.id}`);
  }
  return missing;
}

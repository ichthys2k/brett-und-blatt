import { claimQuestReward, type QuestDef, type QuestReward, type QuestState } from '@brett-und-blatt/quests';
import { grantShop, shopOwned } from '@brett-und-blatt/brezelbach';
import { shopTier } from '@brett-und-blatt/engine';
import { deviceCounterId } from './deviceCounter';
import { updateBrezelbach } from './brezelbachStore';
import { passSyncSoon } from './playerPass';
import { loadQuests, updateQuestsFor } from './questStore';
import { activeQuestDefs } from './questCatalog';

/*
 * Auszahlung der Quest-Belohnungen (Q2.2, #1665). Ein Figurenteil gehört danach dem Pass wie ein gekauftes: es steht
 * im Brezelbach-Kassenbuch (`shop`, je Gerät, beim Abgleich vereinigt). Die Wahl steht in `claimed` des Quest-Stands.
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

/** Wählt bei einer fertigen Quest die Belohnung `index`; `true`, wenn die Wahl jetzt gilt und das Teil dem Pass gehört. */
export function chooseQuestReward(def: QuestDef, index: number, passId: string | null = null): boolean {
  let reward: QuestReward | null = null;
  updateQuestsFor(passId, (state) => {
    const result = claimQuestReward(state, def, index);
    if (!result) return state;
    reward = result.reward;
    return result.state;
  });
  if (!reward) return false;
  const key = rewardPartKey(reward);
  if (key) grantPart(key);
  return true;
}

/** Holt Teile nach, deren Wahl im Quest-Stand steht, die aber noch nicht im Besitz sind; liefert die nachgeholten Schlüssel. */
export function payClaimed(state: QuestState = loadQuests(), defs: readonly QuestDef[] = activeQuestDefs(Date.now())): string[] {
  const owned = shopOwned(updateBrezelbach((s) => s));
  const missing: string[] = [];
  for (const def of defs) {
    const index = state.claimed[def.id];
    const reward = index === undefined ? undefined : def.rewards?.[index];
    const key = reward ? rewardPartKey(reward) : null;
    if (key && !owned.has(key) && !missing.includes(key)) missing.push(key);
  }
  for (const key of missing) grantPart(key);
  return missing;
}


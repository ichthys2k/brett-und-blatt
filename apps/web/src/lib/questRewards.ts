import { claimQuestReward, type QuestDef, type QuestReward, type QuestState } from '@brett-und-blatt/quests';
import { applyQuestBackzeit, grantShop, questBackzeitBooked, questBackzeitFits, shopOwned } from '@brett-und-blatt/brezelbach';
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
 * Backzeit (Q2.3, #1666) bucht `applyQuestBackzeit` gegen die Tagesration, und zwar ganz oder gar nicht: Passt sie heute nicht mehr hinein, wartet sie (Q2.4, #1699) –
 * nichts wird gewählt, gebucht oder markiert, bis Platz ist, wie bei den Hausauftrags-Gutscheinen. Die Marke `quest:<id>` im Kassenbuch und `paid` im Quest-Stand sorgen für genau eine Buchung je Quest und Pass.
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
  /** Gebuchte Backzeit in Sekunden; nur gesetzt, wenn sie diesmal wirklich gebucht wurde. */
  backzeit?: { seconds: number };
  /** Die Backzeit passt heute nicht ganz in die Tagesration: nichts ist gewählt oder gebucht, sie wartet abholbar. */
  waiting?: true;
}

/**
 * Wartet die Backzeit dieser Quest heute? Ja, wenn sie hier gebucht würde (kein Gast, Brezelbach an), noch nicht gebucht
 * ist und nicht ganz in die Tagesration passt. Rein; für den Hinweis im Quest-Buch.
 */
export function backzeitWaits(minutes: number, questId: string, now = Date.now()): boolean {
  if (passBook.activeIsGuest() || !brezelbachAllowed()) return false;
  const state = loadBrezelbach();
  return !questBackzeitBooked(state, questId) && !questBackzeitFits(state, minutes, now);
}

/** Backzeit einer Quest in Minuten, wenn der Stand sie als gewählt oder abgeholt führt. */
function claimedBackzeit(def: QuestDef, state: QuestState): number | null {
  const index = state.claimed[def.id];
  const reward = index === undefined ? undefined : def.rewards?.[index];
  return reward?.kind === 'backzeit' ? reward.minutes : null;
}

/**
 * Bucht die Backzeit einer Quest im Dorf des aktiven Passes, ganz und höchstens bis zur Tagesration, und vermerkt es im
 * Quest-Stand (`paid`). Doppelt gebucht wird nie: Das Kassenbuch des Dorfes (`credited`) und die Marke `paid` reisen beide mit dem
 * Abgleich, und jede allein genügt. Ohne Brezelbach (Klasse hat es abgeschaltet) und für Gäste wird nichts gebucht; es
 * bleibt gewählt und kommt später, sobald es geht. Passt sie heute nicht ganz in die Ration, bucht und markiert sie nichts
 * (`'waiting'`; später erneut versuchen). `null`: nichts gebucht (Gast, Brezelbach aus oder schon gebucht).
 */
function payBackzeit(questId: string, minutes: number, now: number): { seconds: number } | 'waiting' | null {
  if (passBook.activeIsGuest() || !brezelbachAllowed()) return null;
  let booked: { seconds: number } | 'waiting' | null = null;
  updateBrezelbach((state) => {
    const result = applyQuestBackzeit(state, deviceCounterId(), questId, minutes, now);
    if (result.reward.capped) booked = 'waiting';
    else if (!result.reward.duplicate) booked = { seconds: result.reward.seconds };
    return result.state;
  });
  if (booked === 'waiting') return 'waiting';
  updateQuestsFor(null, (state) => (state.paid?.[questId] !== undefined ? state : { ...state, paid: { ...state.paid, [questId]: now } }));
  passSyncSoon(2000);
  return booked as { seconds: number } | null;
}

/**
 * Wählt bei einer fertigen Quest die Belohnung `index` (bei fester Belohnung einer eingebauten Quest: 0, „abholen“) und
 * zahlt sie aus: Figurenteil über den Laden, Backzeit gegen die Tagesration. `null`, wenn die Wahl nicht gilt.
 */
export function claimQuest(def: QuestDef, index: number, passId: string | null = null, now = Date.now()): QuestPayout | null {
  const planned = def.rewards?.[index];
  // Backzeit, die hier gebucht würde, aber heute nicht ganz in die Ration passt, wartet: nichts wählen, nichts markieren.
  if (planned?.kind === 'backzeit' && (passId === null || passId === passBook.activeId()) && backzeitWaits(planned.minutes, def.id, now)) {
    let valid = false;
    updateQuestsFor(passId, (state) => {
      valid = claimQuestReward(state, def, index) !== null;
      return state;
    });
    return valid ? { reward: planned, waiting: true } : null;
  }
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
    if (booked === 'waiting') payout.waiting = true;
    else if (booked) payout.backzeit = booked;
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
    const booked = payBackzeit(def.id, minutes, now);
    if (booked && booked !== 'waiting') missing.push(`backzeit:${def.id}`);
  }
  return missing;
}

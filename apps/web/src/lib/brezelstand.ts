import { countQuestEvent } from './questStore';
import { passBook } from './passes';

/*
 * Der Brezelstand (#1769): Stand der Kundschaft auf diesem Gerät. `round` ist der „Tag“ (nach fünf Kundinnen und Kunden endet er; ein neuer Tag
 * ist freiwillig), `served` zählt die richtig Bedienten dieses Tages. Beides liegt nur im Browser (`brett-und-blatt:brezelstand`), nicht im
 * Pass: Die Quest zählt über `customerServed` selbst weiter. Nichts verfällt, nichts wird bestraft.
 */

const KEY = 'brett-und-blatt:brezelstand';
/** Kennung des Stands in Ereignissen und Quests. */
export const STAND_ID = 'brezelstand';
/** So viele Kundinnen und Kunden hat ein Tag am Stand. */
export const CUSTOMERS_PER_DAY = 5;

export interface StandState {
  round: number;
  served: number;
}

export function loadStand(): StandState {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<StandState> | null;
    const round = Number.isInteger(raw?.round) && raw!.round! >= 0 ? raw!.round! : 0;
    const served = Number.isInteger(raw?.served) ? Math.max(0, Math.min(CUSTOMERS_PER_DAY, raw!.served!)) : 0;
    return { round: Math.min(round, 1_000_000), served };
  } catch {
    return { round: 0, served: 0 };
  }
}

export function saveStand(state: StandState): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Ohne Speicher gilt es nur bis zum Neuladen.
  }
}

/** Eine richtig bediente Kundin bzw. ein richtig bedienter Kunde: Stand fortschreiben und den Quests melden (nur Pass, kein Gast). */
export function serveCustomer(state: StandState, at = Date.now()): StandState {
  const next = { ...state, served: Math.min(CUSTOMERS_PER_DAY, state.served + 1) };
  saveStand(next);
  if (!passBook.activeIsGuest()) {
    try {
      countQuestEvent(null, { kind: 'customerServed', at, stand: STAND_ID });
    } catch {
      // Quests sind Zugabe und dürfen den Stand nie stören.
    }
  }
  return next;
}

/** Einen neuen Tag am Stand beginnen (freiwillig, auch nach dem Feierabend): andere Kundschaft, wieder von vorn. */
export function newStandDay(state: StandState): StandState {
  const next = { round: state.round + 1, served: 0 };
  saveStand(next);
  return next;
}

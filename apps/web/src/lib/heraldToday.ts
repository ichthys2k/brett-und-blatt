import { dayKey, heraldDone, orderOfDay, orderProgress, unlockedFeatures, type BrezelbachState, type HeraldOrder, type OrderProgress, type SeasonEvent } from '@brett-und-blatt/brezelbach';
import { guildForGame } from './brezelbachGuilds';

/*
 * Der Ausrufer außerhalb der Brezelstube (#1430): Tagesauftrag als Karte auf dem Startbildschirm und einmal am Tag
 * als Fenster. Die Regeln bleiben in `packages/brezelbach/src/herald.ts`; hier nur, was die Startseite braucht.
 */

export interface HeraldToday {
  day: string;
  order: HeraldOrder;
  progress: OrderProgress;
  /** Festbrezel schon gutgeschrieben (geschieht nach der Partie von selbst, `brezelbachReward.ts`). */
  paid: boolean;
}

/** Tagesauftrag für die Startseite, oder `null`, solange der Ausrufer in Brezelbach noch nicht freigeschaltet ist (#1029). */
export function heraldToday(state: BrezelbachState, now: number, event: SeasonEvent | null): HeraldToday | null {
  if (!unlockedFeatures(state).has('herald')) return null;
  const day = dayKey(now);
  const order = orderOfDay(day, event === 'weihnacht' ? 'weihnacht' : null);
  return { day, order, progress: orderProgress(state, order, day, guildForGame), paid: heraldDone(state, day) };
}

const SEEN_KEY = 'bub.brezelbach.heraldSeen';

/** Soll das Fenster heute noch erscheinen? Einmal am Tag, und nicht mehr, wenn der Auftrag schon erledigt ist. */
export function heraldPopupDue(today: HeraldToday, seenDay: string | null): boolean {
  return seenDay !== today.day && !today.paid && !today.progress.complete;
}

export function loadHeraldSeen(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function saveHeraldSeen(day: string): void {
  try {
    window.localStorage.setItem(SEEN_KEY, day);
  } catch {
    // Ohne Speicher erscheint das Fenster eben beim nächsten Start wieder.
  }
}

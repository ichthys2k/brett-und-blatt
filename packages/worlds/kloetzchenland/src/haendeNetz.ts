import { isGearKey, isToolKey } from './werkzeug';
import type { HandKey } from './hand';

/*
 * Was die anderen in der Hand halten: reine Logik ohne three, React und DOM. Übers Netz geht nur die feste Kennung des
 * Gegenstands (nie Text), beim Wechsel und an Neue; das Posenpaket bleibt unverändert, ältere Stände übergehen die Meldung.
 * Gezeichnet wird in `ui/WorldMitspielerHaende.tsx`.
 */

/** Meldung `{type:'hand', i, by}`: Kennung wie `axt-stein`, leer = nichts zu zeigen. */
export interface HandNetEvent {
  type: 'hand';
  i: string;
  by: string;
}

export const HAENDE_SWITCH = 'haende';
/** Kürzester Abstand zweier Meldungen: Beim Graben wechselt das passende Werkzeug schnell hin und her. */
export const HAND_MIN_MS = 500;
/** So oft wird ein gehaltenes Werkzeug wiederholt, falls eine Meldung verloren ging (Verbindungsabbruch, Ratengrenze). */
export const HAND_REPEAT_MS = 30_000;
/** Kommen mehr Neue zugleich, ist eine Meldung an alle billiger als einzelne. */
const DIRECT_MAX = 2;
const PATTERN = /^[a-z]{1,16}-[a-z]{1,8}$/;

/** Nur die Form: Eine unbekannte Kennung (neuerer Stand) ist gültig und zeigt eine leere Hand. */
export const isValidHandEvent = (ev: Record<string, unknown>): boolean => typeof ev.i === 'string' && (ev.i === '' || PATTERN.test(ev.i));

/** Hände der anderen und die eigene Meldung; lebt außerhalb von React. */
export class HaendeNetz {
  /** Was die anderen halten (ohne leere Hände). */
  readonly hands = new Map<string, HandKey>();
  private readonly fresh = new Set<string>();
  private sent: HandKey | null = null;
  private at = -Infinity;

  receive(from: string, i: string): void {
    if (isToolKey(i) || isGearKey(i)) this.hands.set(from, i);
    else this.hands.delete(from);
  }

  joined(id: string): void {
    this.fresh.add(id);
  }

  left(id: string): void {
    this.fresh.delete(id);
    this.hands.delete(id);
  }

  /** Was jetzt zu melden ist: an alle (`to: null`) oder gezielt an Neue; meistens nichts. */
  tick(hand: HandKey | null, now: number): { to: string | null; i: string }[] {
    if (now - this.at < HAND_MIN_MS) return [];
    const i = hand ?? '';
    const news = [...this.fresh];
    const all = hand !== this.sent || (hand !== null && (news.length > DIRECT_MAX || now - this.at >= HAND_REPEAT_MS));
    this.fresh.clear();
    // Neue gehen ohnehin von einer leeren Hand aus.
    if (!all && (hand === null || news.length === 0)) return [];
    this.at = now;
    this.sent = hand;
    return all ? [{ to: null, i }] : news.map((to) => ({ to, i }));
  }

  /** Neue Verbindung: alles von vorn. */
  reset(): void {
    this.hands.clear();
    this.fresh.clear();
    this.sent = null;
    this.at = -Infinity;
  }
}

/**
 * Öffentliche Taverne (VR-Taverne T9, #916; Vorgaben aus T8 #915): ein öffentlicher Raum, in dem
 * sich Fremde mit Avatar begegnen. Kindgerecht voreingestellt: keine Sprache (wie jeder öffentliche
 * Raum), gewählte Namen, keine Leitungsrechte über andere, Melden mit Folgen,
 * höchstens 16 Personen je Taverne. Posen laufen nur über den Umweg-Server (TURN), das setzt der
 * Client um (`RoomMessage.tavern`).
 */
import { AVATAR_SOUNDS, type Avatar } from './avatars';
import { ROOM_EMOJIS } from './codes';

/** Höchstzahl je öffentlicher Taverne; ist sie voll, öffnet die nächste. */
export const TAVERN_CAPACITY = 16;
/** So viele öffentliche Tavernen gibt es höchstens. */
export const TAVERN_COUNT = 9;
/** Nach so vielen verschiedenen Meldenden ist man für alle ausgeblendet … */
export const TAVERN_REPORTS_TO_HIDE = 2;
/** Meldende zählen erst, wenn sie so lange (ms) im Raum sind – frische Zufallskennungen reichen nicht (Audit SRV-B-12). */
export const TAVERN_REPORTER_MIN_MS = 2 * 60_000;
/** … und zwar so lange (ms). */
export const TAVERN_HIDE_MS = 10 * 60_000;

/**
 * Reservierte Raumcodes der öffentlichen Tavernen: vier gleiche Emojis („🐶🐶🐶🐶“ = Taverne 1).
 * Zufällige Raumcodes meiden sie (`isTavernCode`).
 */
export const TAVERN_CODES: readonly string[] = ROOM_EMOJIS.slice(0, TAVERN_COUNT).map((e) => e.repeat(4));

export const isTavernCode = (code: string): boolean => TAVERN_CODES.includes(code);

/** Nummer der Taverne (1 …) zu einem Code, sonst null. */
export function tavernNumber(code: string): number | null {
  const i = TAVERN_CODES.indexOf(code);
  return i < 0 ? null : i + 1;
}

/**
 * Fantasiename aus Bild und laufender Nummer des Mitglieds („Fuchs 17“). Kein eigener Name, damit
 * Fremde keine echten Vornamen sehen.
 */
export function tavernName(avatar: string, memberId: string): string {
  const label = AVATAR_SOUNDS[avatar as Avatar]?.label ?? 'Gast';
  const n = Number(/\d+/.exec(memberId)?.[0] ?? '0');
  return `${label} ${(n % 89) + 11}`;
}

/** Meldungen in einer Taverne: wer wen gemeldet hat und wer gerade ausgeblendet ist. */
export class TavernReports {
  private reports = new Map<string, Set<string>>();
  private hidden = new Map<string, number>();

  /** `reporter` meldet `target`. Gibt true zurück, wenn `target` dadurch ausgeblendet wird. */
  report(reporter: string, target: string, now: number): boolean {
    if (reporter === target) return false;
    const set = this.reports.get(target) ?? new Set<string>();
    set.add(reporter);
    this.reports.set(target, set);
    if (set.size < TAVERN_REPORTS_TO_HIDE) return false;
    this.reports.delete(target);
    this.hidden.set(target, now + TAVERN_HIDE_MS);
    return true;
  }

  /** Sperre setzen (etwa für eine neue Kennung vom gesperrten Anschluss, Audit SRV-B-12). */
  hide(target: string, until: number): void {
    this.hidden.set(target, Math.max(until, this.hidden.get(target) ?? 0));
  }

  /** Bis wann jemand ausgeblendet ist (oder null). */
  hiddenUntil(target: string, now: number): number | null {
    const until = this.hidden.get(target);
    if (until === undefined) return null;
    if (until <= now) {
      this.hidden.delete(target);
      return null;
    }
    return until;
  }

  /** Laufende Sperren (abgelaufene fallen weg) für den Raum-Schnappschuss. */
  snapshot(now: number): [string, number][] {
    return [...this.hidden].filter(([, until]) => until > now);
  }

  restoreHidden(entries: [string, number][]): void {
    for (const [id, until] of entries) this.hidden.set(id, until);
  }

  forget(target: string): void {
    this.reports.delete(target);
    for (const set of this.reports.values()) set.delete(target);
  }
}

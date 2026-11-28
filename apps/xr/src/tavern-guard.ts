/**
 * Schutz in der öffentlichen Taverne (T9a, #916; Vorgaben aus T8 #915): Wer gemeldet ist oder wen man
 * selbst ausgeblendet hat, ist nicht zu sehen und bekommt keine Verbindung. Fremde Avatare näher als
 * 60 cm verschwinden (Schutzblase), damit niemand einem anderen „auf die Pelle rücken“ kann.
 */
import type { MemberInfo } from '@brett-und-blatt/online';

/** Halbmesser der Schutzblase in Metern (waagerecht gemessen). */
export const BUBBLE_RADIUS = 0.6;

/** Liegt ein fremder Kopf in der eigenen Schutzblase? */
export function insideBubble(self: readonly [number, number, number], other: readonly [number, number, number], radius = BUBBLE_RADIUS): boolean {
  return Math.hypot(self[0] - other[0], self[2] - other[2]) < radius;
}

/** Ist jemand gerade ausgeblendet (vom Raum nach Meldungen oder von einem selbst)? */
export function isHidden(member: Pick<MemberInfo, 'id' | 'hiddenUntil'>, blocked: ReadonlySet<string>, now: number): boolean {
  return blocked.has(member.id) || (member.hiddenUntil !== undefined && member.hiddenUntil > now);
}

/** Mitglieder ohne die Ausgeblendeten (für Verbindungen, Figuren und Stimmen). */
export function visibleMembers<M extends Pick<MemberInfo, 'id' | 'hiddenUntil'>>(members: readonly M[], blocked: ReadonlySet<string>, now: number, you: string | null): M[] {
  return members.filter((m) => m.id === you || !isHidden(m, blocked, now));
}

/**
 * Einladung in die Party über die Figur (Entscheidung Cornelius: „Ja, nur privat“; `docs/jugendschutz.md`): Nur in privaten
 * Räumen der Stadt Mutschelbach, nie öffentlich und nie in Räumen einer Klasse. Die Einladung hat keinen Text; sie trägt nur
 * die Mitgliedsnummer der einladenden Person und den Party-Code und geht nur an die angetippte Person. Ablehnen und
 * Liegenlassen bleiben still: Es gibt keine Antwort an die einladende Person.
 */

/** Kennung der Stadt (`hub` des Raums), in der es die Einladung gibt. */
export const PARTY_INVITE_HUB = 'mutschelbach';
/** So lange gilt eine Einladung; derselben Person lädt man in dieser Zeit nicht noch einmal ein. */
export const PARTY_INVITE_TTL_MS = 3 * 60_000;
/** Mindestabstand zwischen zwei Einladungen derselben Person. */
export const PARTY_INVITE_GAP_MS = 10_000;
/** Höchstzahl der Einladungen je Person im Fenster `PARTY_INVITE_WINDOW_MS`. */
export const PARTY_INVITE_MAX = 5;
export const PARTY_INVITE_WINDOW_MS = 10 * 60_000;

/** Die Merkmale eines Raums, die darüber entscheiden (nur der Server kennt alle; Clients lesen `RoomMessage.partyInvites`). */
export interface PartyInviteRoom {
  lobby: { isPublic: boolean };
  hub?: string;
  world?: boolean;
  dorf?: boolean;
  tavern?: boolean;
  klassendorf?: object;
  klassenstadt?: object;
  classTable?: boolean;
}

/** Gibt es in diesem Raum Einladungen in die Party? */
export function partyInviteRoom(room: PartyInviteRoom): boolean {
  return !room.lobby.isPublic && room.world === true && room.hub === PARTY_INVITE_HUB && !room.dorf && !room.tavern && !room.klassendorf && !room.klassenstadt && !room.classTable;
}

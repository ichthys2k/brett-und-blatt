/**
 * Einladung in die Party über die Figur, Seite der Web-App: Wann eine eingehende Einladung gezeigt wird und wie man
 * eine verschickt. Die Regeln setzt der Server durch (`packages/online/src/partyInvite.ts`, `Room`); Ausblenden und
 * Ruhemodus kennt nur dieses Gerät und werden deshalb hier geprüft.
 */
import { PARTY_INVITE_TTL_MS, PARTY_MAX_MEMBERS, type RoomMessage } from '@brett-und-blatt/online';
import type { PartyState } from './party';

/** Eine offene Einladung beim Empfänger. */
export interface PartyInvitation {
  from: string;
  name: string;
  party: string;
  until: number;
}

export interface IncomingContext {
  room: RoomMessage | null | undefined;
  /** Für mich ausgeblendete bzw. gemeldete Mitglieder. */
  hidden: ReadonlySet<string>;
  /** Ruhemodus dieses Geräts. */
  calm: boolean;
  /** Code der Party, in der man schon ist. */
  currentParty: string | null;
  now: number;
}

/** Soll die Einladung gezeigt werden? `null`: still verwerfen. */
export function incomingInvitation(message: { from: string; party: string; ttlMs: number }, context: IncomingContext): PartyInvitation | null {
  const { room, hidden, calm, currentParty, now } = context;
  if (!room?.partyInvites || calm || hidden.has(message.from) || currentParty === message.party) return null;
  const sender = room.members.find((m) => m.id === message.from);
  if (!sender) return null;
  return { from: sender.id, name: sender.name, party: message.party, until: now + Math.min(message.ttlMs, PARTY_INVITE_TTL_MS) };
}

/** Was der Versand von der Party braucht (`lib/party.ts`); als Schnittstelle, damit er sich prüfen lässt. */
export interface InviteParty {
  getState(): PartyState;
  subscribe(listener: () => void): () => void;
  create(): Promise<string>;
}

export type InviteResult = 'sent' | 'full' | 'failed';

/**
 * Verschickt eine Einladung. Ohne eigene Party wird zuerst eine angelegt; gesendet wird erst, wenn man selbst drin ist,
 * damit die eingeladene Person nicht als Erste die Leitung bekommt. Das Mikrofon bleibt dabei aus.
 */
export async function sendPartyInvite(partyService: InviteParty, send: (party: string) => void, timeoutMs = 8000): Promise<InviteResult> {
  const state = partyService.getState();
  if (state.status !== 'open') {
    if (state.code === null || state.status === 'gone' || state.status === 'full' || state.status === 'kicked') {
      try {
        await partyService.create();
      } catch {
        return 'failed';
      }
    }
    if (!(await opened(partyService, timeoutMs))) return 'failed';
  }
  const { code, view } = partyService.getState();
  if (!code) return 'failed';
  if (view && view.members.length >= PARTY_MAX_MEMBERS) return 'full';
  send(code);
  return 'sent';
}

function opened(partyService: InviteParty, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (partyService.getState().status === 'open') return resolve(true);
    let stop: () => void = () => {};
    const timer = setTimeout(() => {
      stop();
      resolve(false);
    }, timeoutMs);
    stop = partyService.subscribe(() => {
      if (partyService.getState().status !== 'open') return;
      clearTimeout(timer);
      stop();
      resolve(true);
    });
  });
}

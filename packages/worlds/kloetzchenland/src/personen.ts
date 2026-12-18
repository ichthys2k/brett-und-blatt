/*
 * Personenkarte in Klötzchenland (Vorhaben #1865, L2 #1869): Ausblenden, Melden und Hilfe, rein lokal und ohne Freitext.
 * Reine Logik ohne three, React und DOM.
 */
import type { RoomMessage } from '@brett-und-blatt/online';

export interface HelpContact {
  name: string;
  phone: string;
  text: string;
}

/**
 * Anlaufstellen für Kinder und Jugendliche in Deutschland. Cornelius prüft Nummern und Texte vor dem Livegang
 * (`docs/jugendschutz.md`, `docs/spiele/lobby-sozial.md`).
 */
export const HELP_CONTACTS: readonly HelpContact[] = [
  { name: 'Nummer gegen Kummer', phone: '116 111', text: 'Kostenlos und anonym, für Kinder und Jugendliche.' },
  { name: 'TelefonSeelsorge', phone: '0800 111 0 111', text: 'Kostenlos, rund um die Uhr, auch per Chat.' },
];

/** Telefonnummer ohne Leerzeichen für einen `tel:`-Link. */
export const telHref = (phone: string): string => `tel:${phone.replace(/\s+/g, '')}`;

export interface PersonEntry {
  id: string;
  name: string;
  /** Bis wann der Server die Person für alle ausgeblendet hat (nach zwei Meldungen). */
  hiddenUntil: number | null;
}

/** Personen, die man in der Welt treffen kann: verbunden, in der Welt, nicht ich. */
export function worldPeople(room: RoomMessage | null, youId: string | null, now: number): PersonEntry[] {
  if (!room || !youId) return [];
  return room.members
    .filter((m) => m.id !== youId && m.connected && Boolean(m.world))
    .map((m) => ({ id: m.id, name: m.name, hiddenUntil: typeof m.hiddenUntil === 'number' && m.hiddenUntil > now ? m.hiddenUntil : null }));
}

/** Menge der lokal ausgeblendeten Personen: unveränderlich, damit React Änderungen sieht. */
export function toggleHidden(hidden: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(hidden);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Wer ist für mich weg: lokal ausgeblendet oder vom Server ausgeblendet. */
export function isHiddenFor(hidden: ReadonlySet<string>, entry: { id: string; hiddenUntil?: number | null }, now: number): boolean {
  return hidden.has(entry.id) || (typeof entry.hiddenUntil === 'number' && entry.hiddenUntil > now);
}

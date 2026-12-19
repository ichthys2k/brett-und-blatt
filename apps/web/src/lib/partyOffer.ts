/**
 * Angebot „Zusammenbleiben?“ (Brett → Party): Nach einem Treffer am Schwarzen Brett legt der Server eine leere Party für
 * die Gruppe an und schickt den Code mit. Hier liegt er, bis die Person Ja oder Nein sagt; nichts wird gespeichert,
 * und ohne Zusage entsteht keine Mitgliedschaft und keine Sprache.
 */
import { useSyncExternalStore } from 'react';

/** So lange gilt das Angebot, danach verfällt es (die leere Party läuft serverseitig ohnehin aus). */
export const PARTY_OFFER_MS = 10 * 60_000;

let offer: { code: string; until: number } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const partyOffer = {
  set(code: string, now = Date.now()): void {
    offer = { code, until: now + PARTY_OFFER_MS };
    emit();
  },
  clear(): void {
    if (!offer) return;
    offer = null;
    emit();
  },
  /** Der Code des offenen Angebots oder `null` (abgelaufen zählt als keins). */
  current(now = Date.now()): string | null {
    return offer && offer.until > now ? offer.code : null;
  },
};

export function usePartyOffer(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => partyOffer.current(),
  );
}

import { useSyncExternalStore } from 'react';

/**
 * Angebot „Mitkommen“ (Refs #2161, Paket D1): Geht die Party-Leitung aus der Stadt durch ein Portal oder an einen Tisch,
 * erscheint den Mitgliedern, die noch in der Stadt stehen, dieses Angebot statt eines stillen Seitenwechsels. Es liegt nur
 * im Speicher; ohne Antwort verfällt es.
 */

export const PARTY_FOLLOW_MS = 60_000;

export interface FollowOffer {
  /** Adresse (`#/…`), zu der die Party geht. */
  href: string;
  /** Ort der Stadt, an dem man danach wieder ankommt (oder `null`). */
  ankunft: string | null;
  /** Wohin es geht, für den Text („Klötzchenland“, „Schach“, „einen Tisch“). */
  ziel: string;
  until: number;
}

let offer: FollowOffer | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const partyFollow = {
  set(next: Omit<FollowOffer, 'until'>, now = Date.now()): void {
    offer = { ...next, until: now + PARTY_FOLLOW_MS };
    emit();
  },
  clear(): void {
    if (!offer) return;
    offer = null;
    emit();
  },
  current(now = Date.now()): FollowOffer | null {
    return offer && offer.until > now ? offer : null;
  },
};

export function usePartyFollow(): FollowOffer | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => partyFollow.current(),
  );
}

/** Ob eine Adresse in der Stadt steht (nur dort gibt es das Angebot, sonst folgt die Party wie bisher still). */
export function inDerStadt(hash: string, stadtId: string): boolean {
  return hash.startsWith(`#/welt/${stadtId}`);
}

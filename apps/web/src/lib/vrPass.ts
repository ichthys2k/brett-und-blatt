/*
 * Pass in die VR-Brille (#1123): Die Web-App zeigt einen Kurzcode (Kopplungsweg wie beim Pass-Übertragen, #732, mit
 * Prüfbild), die VR-App gibt ihn ein und bekommt eine **Lese-Kopie**: Name, Bild, ob die Anwesenheit eingeschaltet
 * ist, die Freunde (für Freundesliste und Anklopfen in der Taverne, #1120), die Pokale und die Brezelbach-Stempel
 * (für die eigene Stube), dazu die Verbindungsnummer für die Partien aus der Brille (`vrGames.ts`). Kein Passschlüssel,
 * keine Sicherungscodes, kein Gerätekennzeichen.
 */
import { stampOverview } from '@brett-und-blatt/brezelbach';
import { loadBrezelbach } from './brezelbachStore';
import { activeFriends, type Friend } from './friendsCore';
import { isPresenceOn, loadFriends } from './friends';
import { sendPairingPayload, startPairing, type PairingSession } from './pairing';
import { TROPHIES_KEY } from './passRecorder';
import { passBook } from './passes';
import { ensureVrLink } from './vrLink';
import { sanitizeTrophies } from './pokale';
import { findGame } from './registry';
import { storage } from './storage';

/** Gerätename des Vorgangs (statt eines echten Gerätenamens); die VR-App nimmt nur Codes mit diesem Namen an. */
export const VR_PASS_DEVICE = 'VR-Brille';
/** So viele Pokale und Stempel reisen mit (die neuesten). */
export const VR_PASS_TROPHIES = 30;
export const VR_PASS_STAMPS = 40;

export interface VrTrophy {
  game: string;
  emoji: string;
  at: number;
  mode: string;
  cert?: string;
}

export interface VrPassPayload {
  kind: 'vr-pass';
  v: 1;
  name: string;
  avatar: string;
  presence: boolean;
  friends: Friend[];
  trophies: VrTrophy[];
  stamps: { icon: string; name: string }[];
  /** Verbindungsnummer dieses Passes für „Partien aus der Brille holen“; Gäste haben keine. */
  link?: string;
}

function loadTrophies() {
  try {
    return sanitizeTrophies(JSON.parse(window.localStorage.getItem(TROPHIES_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

/** Die Lese-Kopie aus dem aktiven Pass. */
export function buildVrPass(): VrPassPayload {
  const profile = storage.loadProfile();
  const trophies = [...loadTrophies()]
    .sort((a, b) => b.at - a.at)
    .slice(0, VR_PASS_TROPHIES)
    .map((t) => {
      const info = findGame(t.gameId);
      return { game: info?.name ?? t.gameId, emoji: info?.emoji ?? '🏆', at: t.at, mode: t.mode, ...(t.cert ? { cert: t.cert } : {}) };
    });
  let stamps: VrPassPayload['stamps'] = [];
  try {
    stamps = stampOverview(loadBrezelbach())
      .groups.flatMap((g) => g.earned)
      .slice(0, VR_PASS_STAMPS)
      .map((a) => ({ icon: a.icon, name: a.name }));
  } catch {
    stamps = [];
  }
  const link = passBook.activeIsGuest() ? null : ensureVrLink();
  return { kind: 'vr-pass', v: 1, name: profile?.name ?? 'Gast', avatar: profile?.avatar ?? '🙂', presence: isPresenceOn(), friends: activeFriends(loadFriends()), trophies, stamps, ...(link ? { link } : {}) };
}

export const startVrPass = (): Promise<PairingSession> => startPairing('give', VR_PASS_DEVICE);
export const sendVrPass = (session: PairingSession): Promise<void> => sendPairingPayload(session, buildVrPass());

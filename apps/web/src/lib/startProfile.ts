/*
 * Stiller Standardpass beim ersten Spielstart (#1081): Wer ohne Namen loslegt, bekommt einen freundlichen Tiernamen und
 * das passende Bild, damit der Pass erkennbar ist (Kopfleiste, Online, Partiebuch). Die Startseite fragt danach einmal
 * leise, ob es ein eigener Name sein soll, solange das Profil noch so heißt (`storage.loadStartName`). Ein Gast bekommt
 * nichts untergeschoben: ihm wird Name und Bild nur angeboten (`ConsoleStartNotices`).
 */
import { AVATARS, AVATAR_SOUNDS, type Avatar } from '@brett-und-blatt/online';
import { passBook } from './passes';
import { saveOwnProfile } from './playerPass';
import { storage, type Profile } from './storage';

/** Zufälliges Tier mit seinem deutschen Namen. */
export function suggestProfile(random: () => number = Math.random): Profile {
  const avatar = AVATARS[Math.min(AVATARS.length - 1, Math.floor(random() * AVATARS.length))] as Avatar;
  return { name: AVATAR_SOUNDS[avatar].label, avatar };
}

/** Legt bei Bedarf das Startprofil an; liefert, ob es das getan hat. Nie bei vorhandenem Profil und nie bei einem Gast. */
export function ensureStartProfile(): boolean {
  if (storage.loadProfile() || passBook.activeIsGuest()) return false;
  const profile = suggestProfile();
  saveOwnProfile(profile);
  storage.saveStartName(profile.name);
  return true;
}

/** Soll die Startseite den vorgeschlagenen Namen zur Wahl stellen? */
export const startNameOpen = (profile: Profile | null, startName: string | null): boolean => Boolean(profile && startName && profile.name === startName);

import { loadBookRecent } from './chronikStore';
import { passBook } from './passes';
import { storage } from './storage';

/**
 * Erster Besuch auf diesem Gerät: kein Name, kein Gast-Pass, keine laufende und noch keine gespielte Partie. Dann zeigt
 * der Start „Sofort losspielen“ und lässt weg, was erst später zählt (Neuigkeiten, Ausrufer, Party-Knopf).
 * Plan: `docs/spiele/einstieg-neue-besucher.md`.
 */
export const isNewcomer = (): boolean => !storage.loadProfile() && !passBook.activeIsGuest() && !storage.loadActive() && loadBookRecent().length === 0;

/** Die vier Spiele für den ersten Tipp: kurze Regeln, allein am Handy sofort spielbar. */
export const QUICK_START_GAMES = ['four-in-a-row', 'tic-tac-toe', 'mau-mau', 'solitaire'];

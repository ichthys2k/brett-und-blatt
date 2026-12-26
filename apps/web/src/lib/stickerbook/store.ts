import { passBook } from '../passes';
import { passSyncSoon } from '../playerPass';
import { emptyStickerState, sanitizeStickerState, sameStickerState, type StickerState } from './state';

/*
 * Speicher des Stickerbuch-Stands (`brett-und-blatt:stickerbuch`, in `SCOPED_KEYS`, reist als Pass-Block `stickerbuch`).
 * Ein Gast speichert nichts.
 */

export const STICKERS_KEY = 'brett-und-blatt:stickerbuch';

export function loadStickerState(): StickerState {
  try {
    const raw = window.localStorage.getItem(STICKERS_KEY);
    return raw ? sanitizeStickerState(JSON.parse(raw)) : emptyStickerState();
  } catch {
    return emptyStickerState();
  }
}

export function saveStickerState(state: StickerState, sync = true): void {
  if (passBook.activeIsGuest()) return;
  if (sameStickerState(state, loadStickerState())) return;
  try {
    window.localStorage.setItem(STICKERS_KEY, JSON.stringify(state));
  } catch {
    // Speicher gesperrt: dann wird beim nächsten Öffnen noch einmal eingeklebt.
  }
  if (sync) passSyncSoon();
}

import { useSyncExternalStore } from 'react';
import { boardDecor } from './boardDecor';

/**
 * Stil der flachen Spielbretter, passend zu den Papierfiguren: „bogen“ (Bastelbogen), „mix“ (Bastelbogen für die
 * Denkspiele, kleine Landschaft für die Laufspiele), „wood“ (Holz mit Aufklebern) oder „classic“ (wie früher).
 * Gilt für alle Brettspiele auf diesem Gerät; gezeichnet wird er in `boards.css` über `data-board-style` an <html>.
 */
export type BoardStyleId = 'mix' | 'bogen' | 'wood' | 'classic';

export const BOARD_STYLE_IDS: readonly BoardStyleId[] = ['mix', 'bogen', 'wood', 'classic'];

export const BOARD_STYLE_LABELS: Record<BoardStyleId, string> = {
  mix: 'Mischung',
  bogen: 'Bastelbogen',
  wood: 'Holz',
  classic: 'Wie früher',
};

export const DEFAULT_BOARD_STYLE: BoardStyleId = 'mix';

/** Spiele, deren flaches Brett die Stile kennt. */
export const BOARD_STYLE_GAMES: readonly string[] = [
  'chess', 'checkers', 'mill', 'reversi', 'go', 'gomoku', 'four-in-a-row', 'tic-tac-toe', 'ultimate-tic-tac-toe',
  'battleship', 'ludo', 'chinese-checkers',
];

const KEY = 'brett-und-blatt:brettstil';
const listeners = new Set<() => void>();

function load(): BoardStyleId | null {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(KEY);
    return (BOARD_STYLE_IDS as readonly (string | null)[]).includes(raw) ? (raw as BoardStyleId) : null;
  } catch {
    return null;
  }
}

let chosen = load();

/** Nur die ausdrücklich gewählte, sonst `null`. */
export const chosenBoardStyle = (): BoardStyleId | null => chosen;

/** Eigene Wahl vor allem; sonst bei erhöhtem Kontrast oder im Aussehen „Schlicht“ wie früher, sonst der Standard. */
export function resolveBoardStyle(): BoardStyleId {
  if (chosen) return chosen;
  if (typeof window !== 'undefined') {
    const contrast = window.matchMedia?.('(prefers-contrast: more)').matches;
    if (contrast || (typeof document !== 'undefined' && document.documentElement.dataset?.look === 'plain')) return 'classic';
  }
  return DEFAULT_BOARD_STYLE;
}

function apply(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const style = resolveBoardStyle();
  if (style === 'classic') root.removeAttribute('data-board-style');
  else if (root.dataset.boardStyle !== style) root.setAttribute('data-board-style', style);
}

function notify(): void {
  apply();
  for (const listener of listeners) listener();
}

export function setBoardStyle(style: BoardStyleId): void {
  chosen = style;
  try {
    window.localStorage.setItem(KEY, style);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  notify();
}

export function subscribeBoardStyle(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBoardStyle(): BoardStyleId {
  return useSyncExternalStore(subscribeBoardStyle, resolveBoardStyle);
}

/** Für Tests: gespeicherte Wahl neu einlesen. */
export function reloadBoardStyle(): void {
  chosen = load();
  notify();
}

if (typeof document !== 'undefined') {
  for (const [name, url] of Object.entries(boardDecor())) document.documentElement.style?.setProperty(name, url);
  apply();
  window.matchMedia?.('(prefers-contrast: more)').addEventListener?.('change', notify);
  if (typeof MutationObserver !== 'undefined') new MutationObserver(notify).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] });
}

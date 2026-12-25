import { useSyncExternalStore } from 'react';
import { BOARD_3D_DEFAULT_ON, setBoard3D } from './board3d';

/**
 * Figurensätze der Brettspiele (#325): „classic“ ist der Standardsatz (Zeichen bzw. Neo-SVG bei Schach),
 * „wood“, „metal“ und „fable“ sind gemalte Bilder,
 * „paper“ sind gezeichnete Aufkleber (`scripts/grafik/papierfiguren.mjs`, Pilot mit Schach, Dame und Ludo), „sticker“
 * die lebenden Aufkleber-Figuren des Schachs (auch in 3D). Die Wahl gilt je Spiel und Spielerpass.
 */
export type PieceSetId = 'classic' | 'wood' | 'metal' | 'fable' | 'paper' | 'sticker';

export const PIECE_SET_IDS: readonly PieceSetId[] = ['classic', 'wood', 'metal', 'fable', 'paper', 'sticker'];

export const PIECE_SET_LABELS: Record<PieceSetId, string> = {
  classic: 'Klassisch',
  wood: 'Holz',
  metal: 'Metall',
  fable: 'Märchen',
  paper: 'Papier',
  sticker: 'Sticker-Bande',
};

/**
 * Standardsatz je Spiel für alle, die selbst nichts gewählt haben: überall Papier (Wunsch von Cornelius, 23.12.2026; davor Holz).
 * Fehlt ein Spiel, gilt „classic“. Eine eigene Wahl, auch „Klassisch“, geht vor; bei erhöhtem Kontrast und im
 * Aussehen „Schlicht“ gilt „classic“.
 */
export const PIECE_SET_DEFAULTS: Readonly<Record<string, PieceSetId>> = {
  chess: 'paper',
  'four-player-chess': 'paper',
  checkers: 'paper',
  mill: 'paper',
  reversi: 'paper',
  go: 'paper',
  'four-in-a-row': 'paper',
  'tic-tac-toe': 'paper',
  ludo: 'paper',
  'chinese-checkers': 'paper',
  battleship: 'paper',
};

const KEY = 'brett-und-blatt:figuren';
const listeners = new Set<() => void>();

function load(): Record<string, PieceSetId> {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const out: Record<string, PieceSetId> = {};
    for (const [game, set] of Object.entries(parsed)) {
      if (set === 'bold') out[game] = 'classic';
      else if (typeof set === 'string' && (PIECE_SET_IDS as readonly string[]).includes(set)) out[game] = set as PieceSetId;
    }
    return out;
  } catch {
    return {};
  }
}

let chosen = load();
const applied = new Set<string>();
const appliedVars = new Map<string, string[]>();

/** Liefert die Bild-Adressen eines Satzes (Name der Figur → Adresse); die Web-App meldet sie an. */
let imageResolver: ((game: string, set: PieceSetId) => Record<string, string>) | null = null;

export function setPieceImageResolver(next: ((game: string, set: PieceSetId) => Record<string, string>) | null): void {
  imageResolver = next;
  applyAttributes();
}

/**
 * Spiele, die ihre Steine über CSS austauschen, lesen den Satz am Attribut `data-pieces-<spiel>` auf <html>
 * (nur gesetzt, solange nicht „classic“ gilt). Spiele mit Bildern im Markup (Schach) nutzen den Haken.
 */
function applyAttributes(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const games = new Set([...Object.keys(chosen), ...Object.keys(PIECE_SET_DEFAULTS), ...applied]);
  for (const game of games) {
    const set = resolvePieceSet(game);
    for (const name of appliedVars.get(game) ?? []) root.style.removeProperty(`--fig-${game}-${name}`);
    appliedVars.delete(game);
    if (set === 'classic') {
      root.removeAttribute(`data-pieces-${game}`);
      applied.delete(game);
    } else {
      root.setAttribute(`data-pieces-${game}`, set);
      applied.add(game);
      // Bilder als CSS-Variablen: Die Stile der Spiele nennen keine Dateien, sondern `var(--fig-<spiel>-<figur>)`.
      const urls = imageResolver?.(game, set) ?? {};
      for (const [name, url] of Object.entries(urls)) root.style.setProperty(`--fig-${game}-${name}`, `url("${url}")`);
      appliedVars.set(game, Object.keys(urls));
    }
  }
}

/** Was der Spieler selbst gewählt hat (`null`: nichts, es gilt der Standard). */
export function chosenPieceSet(gameId: string): PieceSetId | null {
  return chosen[gameId] ?? null;
}

/** Satz wählen; `null` nimmt die eigene Wahl zurück. */
export function setPieceSet(gameId: string, set: PieceSetId | null): void {
  const next = { ...chosen };
  if (set === null) delete next[gameId];
  else next[gameId] = set;
  chosen = next;
  // Die Papierfiguren liegen auf dem flachen Brett: Wer sie wählt, soll sie auch sehen (Schach und Dame starten sonst in 3D).
  if (set === 'paper' && BOARD_3D_DEFAULT_ON.includes(gameId)) setBoard3D(gameId, false);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  applyAttributes();
  for (const listener of listeners) listener();
}

/**
 * Der Satz, der gerade wirklich gilt: eigene Wahl vor allem; sonst bei erhöhtem Kontrast oder im Aussehen
 * „Schlicht“ der klassische Satz, sonst der Standard des Spiels.
 */
export function resolvePieceSet(gameId: string): PieceSetId {
  const own = chosen[gameId];
  if (own) return own;
  if (typeof window !== 'undefined') {
    const contrast = window.matchMedia?.('(prefers-contrast: more)').matches;
    const plain = document.documentElement.dataset.look === 'plain';
    if (contrast || plain) return 'classic';
  }
  return PIECE_SET_DEFAULTS[gameId] ?? 'classic';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Der geltende Figurensatz eines Spiels; wechselt sofort, auch mitten in der Partie. */
export function usePieceSet(gameId: string): PieceSetId {
  return useSyncExternalStore(subscribe, () => resolvePieceSet(gameId));
}

/** Für Tests: gespeicherte Wahl neu einlesen. */
export function reloadPieceSets(): void {
  chosen = load();
  applyAttributes();
  for (const listener of listeners) listener();
}

if (typeof window !== 'undefined') {
  applyAttributes();
  // Aussehen oder Kontrast ändern sich: Attribute neu setzen.
  window.matchMedia?.('(prefers-contrast: more)').addEventListener?.('change', applyAttributes);
  if (typeof MutationObserver !== 'undefined') new MutationObserver(applyAttributes).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] });
}

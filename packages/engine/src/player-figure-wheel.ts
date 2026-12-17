import { figureClipFor } from './player-figure-clips';

/*
 * Reaktionsrad der Spielfigur (#1585, Stufe A): Acht Plätze, auf die man Reaktionen aus einem Startpaket legt. Antippen
 * lässt die Figur (Kind und Begleittier) die Bewegung spielen. Alles Daten und reiner JSON-Zustand; welche Bewegung
 * dahintersteht, löst `figureClipFor` auf (noch nicht gebaute Bewegungen spielen automatisch ihren Ersatz).
 * Kinderregeln: nur freundliche Reaktionen, nichts fällt um oder tut weh.
 */

export interface FigureReaction {
  /** Feste Kennung, wird gespeichert. */
  id: string;
  /** Deutsche Beschriftung, auch zum Vorlesen. */
  label: string;
  /** Name der Bewegung im `FIGURE_CATALOG`. */
  clip: string;
  /** Passendes Emoji aus der Reaktionsliste des Online-Protokolls (Rückfall 👍, nur Emoji bei „Bewegung reduzieren“). */
  emoji: string;
}

/** Das Startpaket: Reaktionen, aus denen man das Rad belegt. */
export const FIGURE_REACTIONS: readonly FigureReaction[] = [
  { id: 'winken', label: 'Winken', clip: 'winken', emoji: '👋' },
  { id: 'jubeln', label: 'Jubeln', clip: 'jubeln', emoji: '🎉' },
  { id: 'klatschen', label: 'Klatschen', clip: 'klatschen', emoji: '👏' },
  { id: 'lachen', label: 'Lachen', clip: 'huepfen', emoji: '😂' },
  { id: 'staunen', label: 'Staunen', clip: 'staunen', emoji: '😮' },
  { id: 'daumen', label: 'Daumen hoch', clip: 'daumen_hoch', emoji: '👍' },
  { id: 'traurig', label: 'Traurig', clip: 'schade', emoji: '👍' },
  { id: 'nachdenken', label: 'Nachdenken', clip: 'nachdenken', emoji: '🤔' },
  { id: 'tanzen', label: 'Tanzen', clip: 'tanzen_1', emoji: '🎉' },
  { id: 'herz', label: 'Herz', clip: 'streicheln', emoji: '❤️' },
  { id: 'ok', label: 'Okay', clip: 'nicken', emoji: '👍' },
  { id: 'gute-nacht', label: 'Gute Nacht', clip: 'schlafen', emoji: '👍' },
];

/** Emoji für das Online-Signal einer Reaktion; unbekannte Kennungen geben 👍. */
export const reactionEmoji = (id: string): string => figureReaction(id)?.emoji ?? '👍';

/** Anzahl der Plätze im Rad. */
export const WHEEL_SLOTS = 8;

/** Standardbelegung: die ersten acht der Startreaktionen. */
export const DEFAULT_WHEEL: readonly string[] = FIGURE_REACTIONS.slice(0, WHEEL_SLOTS).map((reaction) => reaction.id);

export const figureReaction = (id: string): FigureReaction | undefined => FIGURE_REACTIONS.find((reaction) => reaction.id === id);

/** Katalogname der Bewegung zu einer Reaktion; nie leer, auch wenn die Bewegung unbekannt ist. */
export function reactionClip(id: string): string {
  const reaction = figureReaction(id);
  return reaction && figureClipFor(reaction.clip) ? reaction.clip : 'stehen';
}

/**
 * Macht aus beliebigem Eingang ein gültiges Rad: unbekannte Kennungen fallen weg, fehlende Plätze füllt die
 * Standardbelegung auf (nur mit Reaktionen, die noch nicht im Rad sind), mehr als acht werden abgeschnitten.
 * Doppelte Plätze bleiben, wenn man sie bewusst so legt.
 */
export function sanitizeWheel(input: unknown): string[] {
  const list = Array.isArray(input) ? input : [];
  const wheel: string[] = [];
  for (const entry of list) {
    if (wheel.length >= WHEEL_SLOTS) break;
    if (typeof entry === 'string' && figureReaction(entry)) wheel.push(entry);
  }
  const fill = [...DEFAULT_WHEEL, ...FIGURE_REACTIONS.map((reaction) => reaction.id)];
  for (const id of fill) {
    if (wheel.length >= WHEEL_SLOTS) break;
    if (!wheel.includes(id)) wheel.push(id);
  }
  return wheel;
}

/** Legt eine Reaktion auf einen Platz (gültiges Rad bleibt gültig). */
export function setWheelSlot(wheel: readonly string[], slot: number, id: string): string[] {
  const next = sanitizeWheel(wheel);
  if (slot >= 0 && slot < WHEEL_SLOTS && figureReaction(id)) next[slot] = id;
  return next;
}

/** Text zum Speichern (JSON-Liste). */
export const serializeWheel = (wheel: readonly string[]): string => JSON.stringify(sanitizeWheel(wheel));

/** Liest gespeicherten Text; kaputter oder fehlender Text ergibt die Standardbelegung. */
export function parseWheel(text: string | null | undefined): string[] {
  if (!text) return sanitizeWheel(null);
  try {
    return sanitizeWheel(JSON.parse(text));
  } catch {
    return sanitizeWheel(null);
  }
}

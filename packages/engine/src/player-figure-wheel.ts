import type { CrestProgress } from './player-crest';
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

/**
 * Freischaltwünsche (#1585): Reaktionen ohne Eintrag gehören zum Startpaket und sind immer frei. Die übrigen kommen durchs
 * Spielen, über dieselben Zähler wie das Zubehör (`CrestProgress`, nur wachsend, nichts geht verloren; kein Kauf).
 * Traurig bleibt frei: Mitgefühl soll nie von Siegen oder Niederlagen abhängen.
 */
const NEED: Readonly<Record<string, { stat: keyof CrestProgress; min: number; text: string; one: string } | undefined>> = {
  lachen: { stat: 'played', min: 5, text: 'Partien', one: 'Partie' },
  nachdenken: { stat: 'played', min: 10, text: 'Partien', one: 'Partie' },
  tanzen: { stat: 'wins', min: 3, text: 'Siege', one: 'Sieg' },
  'gute-nacht': { stat: 'played', min: 20, text: 'Partien', one: 'Partie' },
};

/** Die Freischaltbedingungen der Reaktionen als Daten. */
export function reactionNeeds(): readonly { id: string; stat: keyof CrestProgress; min: number; text: string }[] {
  return Object.entries(NEED).flatMap(([id, need]) => (need ? [{ id, stat: need.stat, min: need.min, text: need.text }] : []));
}

/**
 * Ist eine Reaktion frei? Gesperrt wird nur beim Benutzen und Senden, nie beim Speichern des Rads. `text` nennt, was noch
 * fehlt („Noch 3 Partien“); `missing` die Anzahl.
 */
export function reactionUnlock(id: string, progress: CrestProgress): { locked: boolean; text?: string; missing?: number } {
  const need = NEED[id];
  if (!need) return { locked: false };
  const missing = need.min - progress[need.stat];
  if (missing <= 0) return { locked: false };
  return { locked: true, missing, text: `Noch ${missing} ${missing === 1 ? need.one : need.text}` };
}

/** Die vier Tänze (Katalogkennungen) in der Reihenfolge, in der sie freigeschaltet werden. */
export const DANCE_CLIPS: readonly string[] = ['tanzen_1', 'tanzen_2', 'tanzen_3', 'tanzen_4'];

/** Freischaltwünsche der einzelnen Tänze (#1585): der erste ist von Anfang an frei, die übrigen kommen durchs Spielen. */
const DANCE_NEED: Readonly<Record<string, { stat: keyof CrestProgress; min: number; text: string; one: string } | undefined>> = {
  tanzen_2: { stat: 'played', min: 8, text: 'Partien', one: 'Partie' },
  tanzen_3: { stat: 'wins', min: 5, text: 'Siege', one: 'Sieg' },
  tanzen_4: { stat: 'played', min: 25, text: 'Partien', one: 'Partie' },
};

/** Ist ein einzelner Tanz frei? Unbekannte Kennungen gelten als frei (nichts Verstecktes); nur wachsende Zähler, daher nie wieder gesperrt. */
export function danceUnlock(clipId: string, progress: CrestProgress): { locked: boolean; text?: string; missing?: number } {
  const need = DANCE_NEED[clipId];
  if (!need) return { locked: false };
  const missing = need.min - progress[need.stat];
  if (missing <= 0) return { locked: false };
  return { locked: true, missing, text: `Noch ${missing} ${missing === 1 ? need.one : need.text}` };
}

/** Die freigeschalteten Tänze, in fester Reihenfolge (mindestens `tanzen_1`). */
export const unlockedDances = (progress: CrestProgress): string[] => DANCE_CLIPS.filter((id) => !danceUnlock(id, progress).locked);

/** Standardbelegung: acht Reaktionen des freien Startpakets. */
export const DEFAULT_WHEEL: readonly string[] = ['winken', 'jubeln', 'klatschen', 'daumen', 'staunen', 'herz', 'traurig', 'ok'];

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

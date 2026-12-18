/*
 * Eigene Figuren-Reaktion in 3D-Welten (#1585): Die Web-App reicht eine Reaktion des Reaktionsrads als `WorldReaction`
 * an die Bühne; die Bühne setzt daraus `pose.clip`. Weil die Welten den Clip der eigenen Figur ohnehin mitsenden
 * (`WorldNet`, `clip`), sehen alle anderen dieselbe Bewegung. Nur freundliche Bewegungen aus dem Katalog; die Prüfung
 * der Clip-Kennung macht `figureClipFor` (unbekannte Kennungen spielen nichts).
 */

/** Wie lange eine Reaktion höchstens läuft (ms). */
export const WORLD_REACTION_MS = 2800;

export interface WorldReaction {
  /** Katalogname der Bewegung (`FIGURE_CATALOG`). */
  clip: string;
  /** Zeitpunkt des Auslösens (`Date.now()`), zugleich die Kennung: eine neue Reaktion hat einen neuen Wert. */
  at: number;
}

/**
 * Ein Eintrag des Reaktionsrads für Welten mit eigenem HUD (H2 #1805): Die Web-App reicht die acht Reaktionen des Rads
 * samt Sperre herein, die Welt zeigt sie in ihrem Radialmenü und meldet die Wahl mit `onReactionPick(id)` zurück.
 */
export interface WorldReactionChoice {
  id: string;
  label: string;
  /** Noch gesperrt (Zähler wie im Pass) oder kurze Pause nach der letzten Reaktion. */
  locked: boolean;
  /** Warum gesperrt (für Vorleser und Anzeige). */
  note?: string;
}

/**
 * Der Clip, den die eigene Figur gerade als Reaktion spielt, sonst `null`. Läuft die Figur los, springt oder fällt sie,
 * endet die Reaktion sofort.
 */
export function ownReactionClip(
  reaction: WorldReaction | null | undefined,
  nowMs: number,
  state: { speedXZ: number; grounded: boolean },
): string | null {
  if (!reaction || !reaction.clip) return null;
  if (!Number.isFinite(reaction.at) || nowMs < reaction.at || nowMs - reaction.at > WORLD_REACTION_MS) return null;
  if (!state.grounded || state.speedXZ > 0.4) return null;
  return reaction.clip;
}

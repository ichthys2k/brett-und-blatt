/*
 * Klangsenke des HUDs. `packages/hud` kennt weder die App noch ihre Klangdateien; es meldet nur, was geschieht
 * (Beutel auf, Platz gewechselt, Gegenstand abgelegt …). Die App setzt einmal eine Senke (`setHudSoundSink`) und bildet
 * die Ereignisse auf ihre Klangnamen ab. Ohne Senke bleibt alles stumm (Tests, VR-App, Server).
 */

/** Ereignisse des HUDs, die einen Klang bekommen können. */
export type HudSound =
  /** Beutel bzw. Inventarfenster öffnet. */
  | 'bag-open'
  /** Beutel bzw. Fenster schließt. */
  | 'bag-close'
  /** Gewählter Platz der Leiste wechselt. */
  | 'slot'
  /** Gegenstand verschoben oder abgelegt (erfolgreicher Zugvorschlag). */
  | 'move'
  /** Stapel beim Ziehen angehoben. */
  | 'lift'
  /** Zugvorschlag abgelehnt (voll, gesperrt …). */
  | 'denied'
  /** Weltmenü öffnet (beim Schließen bewusst kein Klang). */
  | 'menu-open'
  /** Fokus wandert im Weltmenü (Controller/Tastatur). */
  | 'focus'
  /** Ziel erreicht (Ergebniskarte erscheint). */
  | 'goal'
  /** Ziel erreicht mit neuer eigener Bestzeit. */
  | 'best'
  /** Stern bzw. Zwischenziel erreicht. */
  | 'star';

export type HudSoundSink = (sound: HudSound) => void;

let sink: HudSoundSink | null = null;

/** Setzt die Senke (`null` löscht sie). Liefert eine Funktion, die sie nur entfernt, wenn sie noch dieselbe ist. */
export function setHudSoundSink(next: HudSoundSink | null): () => void {
  sink = next;
  return () => {
    if (sink === next) sink = null;
  };
}

/** Meldet ein Klangereignis; ohne Senke geschieht nichts, Fehler der Senke stören das HUD nie. */
export function playHudSound(sound: HudSound): void {
  try {
    sink?.(sound);
  } catch {
    // Ein Klangfehler darf nie eine Bedienung blockieren.
  }
}

/*
 * Die gezeichneten Figurstile (29.12.2026): ein gemeinsamer Bauplan, je Stil andere Maße, Kontur und Schattierung.
 * „Sticker“ ist seit Cornelius' Wahl der Standard der Web-App. Ohne three.js, damit auch die Auswahl die Namen kennt.
 */

export const DRAWN_STYLE_IDS = ['sticker', 'knuffig', 'anime'] as const;
export type DrawnStyleId = (typeof DRAWN_STYLE_IDS)[number];

export interface DrawnStyle {
  label: string;
  /** Halbmesser des Kopfes. */
  head: number;
  leg: number;
  torso: number;
  width: number;
  /** Dicke von Armen und Beinen. */
  limb: number;
  hand: number;
  /** Dicke der Tuschekontur. */
  ink: number;
  /** Weißer Sticker-Rand außen, 0 = keiner. */
  rim: number;
  /** Helligkeitsstufen der Schattierung. */
  toon: readonly number[];
  /** Dunklere Kleidung mit leuchtenden Rändern. */
  dusk: boolean;
}

const KNUFFIG: DrawnStyle = { label: 'Knuffig', head: 0.74, leg: 0.48, torso: 0.66, width: 0.76, limb: 0.25, hand: 0.2, ink: 0.028, rim: 0, toon: [140, 255], dusk: false };

export const DRAWN_STYLES: Readonly<Record<DrawnStyleId, DrawnStyle>> = {
  sticker: { ...KNUFFIG, label: 'Sticker', rim: 0.085 },
  knuffig: KNUFFIG,
  anime: { label: 'Anime-Dämmerung', head: 0.46, leg: 1.22, torso: 0.84, width: 0.56, limb: 0.18, hand: 0.11, ink: 0.022, rim: 0, toon: [120, 255], dusk: true },
};

export function isDrawnStyle(value: unknown): value is DrawnStyleId {
  return typeof value === 'string' && (DRAWN_STYLE_IDS as readonly string[]).includes(value);
}

/*
 * Die vorgeschlagenen Figurstile als Demo (29.12.2026): ein gemeinsamer Bauplan, je Stil andere Maße, Kontur und
 * Schattierung. Ohne three.js, damit auch die Auswahl im Menü die Namen kennt.
 */

export const DEMO_STYLE_IDS = ['knuffig', 'weich', 'sticker', 'comic', 'abenteuer', 'arena', 'anime'] as const;
export type DemoStyleId = (typeof DEMO_STYLE_IDS)[number];

export interface DemoStyle {
  label: string;
  /** Halbmesser des Kopfes. */
  head: number;
  leg: number;
  torso: number;
  width: number;
  /** Dicke von Armen und Beinen. */
  limb: number;
  hand: number;
  /** Kantige Flächen. */
  facet: boolean;
  /** Dicke der Tuschekontur, 0 = keine. */
  ink: number;
  /** Weißer Sticker-Rand außen. */
  rim: number;
  /** Helligkeitsstufen der Schattierung; `null` = weich. */
  toon: readonly number[] | null;
  /** Schulterpolster und große Handschuhe. */
  pads: boolean;
  /** Dunklere Kleidung mit leuchtenden Rändern. */
  dusk: boolean;
}

const BASE: DemoStyle = { label: '', head: 0.62, leg: 0.62, torso: 0.72, width: 0.72, limb: 0.25, hand: 0.17, facet: false, ink: 0.028, rim: 0, toon: [140, 255], pads: false, dusk: false };

export const DEMO_STYLES: Readonly<Record<DemoStyleId, DemoStyle>> = {
  knuffig: { ...BASE, label: 'Knuffig', head: 0.74, leg: 0.48, torso: 0.66, width: 0.76, hand: 0.2 },
  weich: { ...BASE, label: 'Weich (Spielzeug)', head: 0.74, leg: 0.48, torso: 0.66, width: 0.76, hand: 0.2, ink: 0, toon: null },
  sticker: { ...BASE, label: 'Sticker', head: 0.74, leg: 0.48, torso: 0.66, width: 0.76, hand: 0.2, rim: 0.085 },
  comic: { ...BASE, label: 'Comic', head: 0.52, leg: 1.0, torso: 0.84, width: 0.66, limb: 0.23, hand: 0.14 },
  abenteuer: { ...BASE, label: 'Abenteurer kantig', head: 0.46, leg: 1.12, torso: 0.86, width: 0.66, limb: 0.22, hand: 0.13, facet: true, ink: 0, toon: [110, 180, 255] },
  arena: { ...BASE, label: 'Arena-Held', head: 0.54, leg: 0.74, torso: 0.86, width: 0.94, limb: 0.32, hand: 0.3, ink: 0.042, pads: true },
  anime: { ...BASE, label: 'Anime-Dämmerung', head: 0.46, leg: 1.22, torso: 0.84, width: 0.56, limb: 0.18, hand: 0.11, ink: 0.022, toon: [120, 255], dusk: true },
};

export function isDemoStyle(value: unknown): value is DemoStyleId {
  return typeof value === 'string' && (DEMO_STYLE_IDS as readonly string[]).includes(value);
}

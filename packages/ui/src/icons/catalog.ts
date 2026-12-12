/*
 * Katalog der Symbole: Name → deutscher Name (für Vorlesegeräte) und die Emoji, die es ersetzt.
 * Die Emoji dienen nur der Übersetzung gespeicherter Altdaten (`iconForGlyph`), nie der Anzeige.
 */
import { SPRITE } from './sprite';

export interface IconEntry {
  /** Deutscher Name, auch Standard-`aria-label`. */
  label: string;
  /** Emoji, die dieses Symbol ersetzt (mit und ohne Variantenwähler). */
  glyphs: readonly string[];
}

export const ICONS = {
  pokal: { label: 'Pokal', glyphs: ['🏆'] },
  sanduhr: { label: 'Sanduhr', glyphs: ['⏳', '⌛'] },
  schluessel: { label: 'Schlüssel', glyphs: ['🔑'] },
  papierkorb: { label: 'Papierkorb', glyphs: ['🗑️'] },
  schloss: { label: 'Schloss', glyphs: ['🔒'] },
  glocke: { label: 'Glocke', glyphs: ['🔔'] },
  urkunde: { label: 'Urkunde', glyphs: ['📜'] },
  buch: { label: 'Buch', glyphs: ['📖'] },
  haken: { label: 'Haken', glyphs: ['✅'] },
  warnung: { label: 'Warnung', glyphs: ['⚠️'] },
  plus: { label: 'Plus', glyphs: ['➕'] },
  lautsprecher: { label: 'Lautsprecher', glyphs: ['🔊'] },
  wuerfel: { label: 'Würfel', glyphs: ['🎲'] },
  schild: { label: 'Schild', glyphs: ['🛡️'] },
  stern: { label: 'Stern', glyphs: ['⭐'] },
  flamme: { label: 'Flamme', glyphs: ['🔥'] },
  besen: { label: 'Besen', glyphs: ['🧹'] },
  stecknadel: { label: 'Stecknadel', glyphs: ['📌'] },
  kette: { label: 'Kette', glyphs: ['🔗'] },
  zahnrad: { label: 'Zahnrad', glyphs: ['⚙️'] },
} as const satisfies Record<string, IconEntry>;

export type IconName = keyof typeof ICONS;

/** Jedes Symbol im Katalog hat einen Sprite-Eintrag (prüft `icons.test.ts`). */
export const hasSprite = (name: string): boolean => name in SPRITE;

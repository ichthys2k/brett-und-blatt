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
  plus: { label: 'Plus', glyphs: ['➕', '✚'] },
  lautsprecher: { label: 'Lautsprecher', glyphs: ['🔊'] },
  wuerfel: { label: 'Würfel', glyphs: ['🎲'] },
  schild: { label: 'Schild', glyphs: ['🛡️'] },
  stern: { label: 'Stern', glyphs: ['⭐', '★'] },
  flamme: { label: 'Flamme', glyphs: ['🔥'] },
  besen: { label: 'Besen', glyphs: ['🧹'] },
  stecknadel: { label: 'Stecknadel', glyphs: ['📌'] },
  kette: { label: 'Kette', glyphs: ['🔗'] },
  zahnrad: { label: 'Zahnrad', glyphs: ['⚙️'] },
  'funkeln': { label: 'Funkeln', glyphs: ['✨'] },
  'blitz': { label: 'Blitz', glyphs: ['⚡'] },
  'pfeil-rechts': { label: 'Pfeil nach rechts', glyphs: ['➡'] },
  'hand': { label: 'Hand', glyphs: ['✋'] },
  'kreuz': { label: 'Kreuz', glyphs: ['❌', '❎', '✕', '✗'] },
  'fragezeichen': { label: 'Fragezeichen', glyphs: ['❓', '❔'] },
  'stift': { label: 'Stift', glyphs: ['✏'] },
  'schere': { label: 'Schere', glyphs: ['✂'] },
  'kasten-haken': { label: 'Kasten mit Haken', glyphs: ['☑'] },
  'kasten': { label: 'Leerer Kasten', glyphs: ['☐'] },
  'kreis': { label: 'Kreis', glyphs: ['⭕'] },
  'verboten': { label: 'Verboten', glyphs: ['⛔', '🚫'] },
  'lupe': { label: 'Lupe', glyphs: ['🔍'] },
  'mischen': { label: 'Mischen', glyphs: ['🔀'] },
  'wiederholen': { label: 'Wiederholen', glyphs: ['🔁'] },
  'neuladen': { label: 'Neu laden', glyphs: ['🔄', '↻'] },
  'klemmbrett': { label: 'Klemmbrett', glyphs: ['📋'] },
  'markierung': { label: 'Markierung', glyphs: ['📍'] },
  'notiz': { label: 'Notiz', glyphs: ['📝'] },
  'ablage-unten': { label: 'Ablage unten', glyphs: ['📥'] },
  'ablage-oben': { label: 'Ablage oben', glyphs: ['📤'] },
  'paket': { label: 'Paket', glyphs: ['📦'] },
  'diskette': { label: 'Diskette', glyphs: ['💾'] },
  'fernseher': { label: 'Fernseher', glyphs: ['📺'] },
  'mikrofon': { label: 'Mikrofon', glyphs: ['🎙'] },
  'sprechblase': { label: 'Sprechblase', glyphs: ['💬'] },
  'megafon': { label: 'Megafon', glyphs: ['📣'] },
  'stoppuhr': { label: 'Stoppuhr', glyphs: ['⏱'] },
  'wecker': { label: 'Wecker', glyphs: ['⏰'] },
  'buecher': { label: 'Bücher', glyphs: ['📚'] },
  'schwerter': { label: 'Schwerter', glyphs: ['⚔'] },
  'herz': { label: 'Herz', glyphs: ['❤', '♥'] },
  'gluehbirne': { label: 'Glühbirne', glyphs: ['💡'] },
  'puzzle': { label: 'Puzzleteil', glyphs: ['🧩'] },
  'karte': { label: 'Spielkarte', glyphs: ['🃏', '🎴'] },
  'daumen-hoch': { label: 'Daumen hoch', glyphs: ['👍'] },
  'applaus': { label: 'Applaus', glyphs: ['👏', '🙌'] },
  'winken': { label: 'Winken', glyphs: ['👋'] },
  'lachen': { label: 'Lächeln', glyphs: ['🙂', '😊', '😄', '😀', '😇'] },
  'roboter': { label: 'Roboter', glyphs: ['🤖'] },
  'lautsprecher-aus': { label: 'Lautsprecher aus', glyphs: ['🔇'] },
  'ausweis': { label: 'Ausweis', glyphs: ['🪪'] },
  'menue': { label: 'Menü', glyphs: ['☰'] },
  'loeschen': { label: 'Zurücklöschen', glyphs: ['⌫'] },
  'abspielen': { label: 'Abspielen', glyphs: ['▶', '▷'] },
  'zurueck': { label: 'Zurück', glyphs: ['◀', '◁'] },
  'punkt': { label: 'Punkt', glyphs: ['●'] },
  'haken-einfach': { label: 'Haken', glyphs: ['✓', '✔'] },
} as const satisfies Record<string, IconEntry>;

export type IconName = keyof typeof ICONS;

/** Jedes Symbol im Katalog hat einen Sprite-Eintrag (prüft `icons.test.ts`). */
export const hasSprite = (name: string): boolean => name in SPRITE;

/**
 * Kartenbilder für die Tischbeschreibung (Tisch-Baukasten S4, #967): Französisches, deutsches und
 * Turnierblatt aus Karten-Kennungen wie „S11.1“ (Farbe, Rang, Kopie). Bisher in der VR-App
 * (`apps/xr/src/scene/card-views.ts`), jetzt gemeinsam für alle Formate.
 */
import type { CardFace } from './types';

export const SUIT_SIGNS: Record<string, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };
const GERMAN_SUITS: Record<string, string> = { C: 'Eichel', D: 'Schellen', H: 'Herz', S: 'Grün' };
const RANKS: Record<number, string> = { 1: 'A', 11: 'B', 12: 'D', 13: 'K' };
const GERMAN_RANKS: Record<number, string> = { 1: 'Ass', 11: 'Unter', 12: 'Ober', 13: 'König' };
const PAPER = '#fbf5e6';

function suitColor(suit: string, deck: string): string {
  if (deck === 'french') return suit === 'H' || suit === 'D' ? '#b3261e' : '#1d1510';
  if (deck === 'simple') return { C: '#1f5fbf', D: '#c99a12', H: '#b3261e', S: '#2f7d32' }[suit] ?? '#1d1510';
  if (deck === 'german' || deck === 'bavarian') return { C: '#6b4728', D: '#c99a12', H: '#b3261e', S: '#2f7d32' }[suit] ?? '#1d1510';
  // Turnierblatt: Kreuz schwarz, Pik grün, Herz rot, Karo gelb
  return { C: '#1d1510', D: '#c99a12', H: '#b3261e', S: '#2f7d32' }[suit] ?? '#1d1510';
}

/** Bild einer Spielkarte („S11.1“, Joker „JK…“), sonst `null` (verdeckt oder unbekannt). */
export function frenchFace(card: string, deck = 'four-color'): CardFace | null {
  if (/^(JK|JOKER)/.test(card)) return { center: '🃏', corner: 'J', color: '#7b2fa8', background: PAPER };
  if (!/^[CDHS]\d+\./.test(card)) return null;
  const suit = card[0]!;
  const rank = Number(card.slice(1, card.indexOf('.')));
  const color = suitColor(suit, deck);
  if (deck === 'german' || deck === 'bavarian') {
    const r = GERMAN_RANKS[rank] ?? String(rank);
    return { center: GERMAN_SUITS[suit] ?? suit, corner: r, color, background: PAPER };
  }
  const r = RANKS[rank] ?? String(rank);
  return { center: `${r}${SUIT_SIGNS[suit]}`, corner: `${r}${SUIT_SIGNS[suit]}`, color, background: PAPER };
}

/** Name einer Farbe für Knöpfe (Wunschfarbe): Zeichen im französischen, Wort im deutschen Blatt. */
export function suitLabel(suit: string, deck = 'four-color'): string {
  return deck === 'german' || deck === 'bavarian' ? (GERMAN_SUITS[suit] ?? suit) : (SUIT_SIGNS[suit] ?? suit);
}

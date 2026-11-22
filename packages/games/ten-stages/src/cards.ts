/**
 * Das Blatt von Zehn Stufen: 108 Karten mit festen Nummern (ids), damit Spielstände kurz bleiben
 * und `sampleHidden` nur Nummern verteilen muss.
 *
 * - 0–95: Zahlenkarten 1–12 in vier Farben, jede zweimal (id = Satz · 48 + Farbe · 12 + Wert − 1)
 * - 96–103: acht Joker
 * - 104–107: vier Aussetzen
 */

export type Color = 0 | 1 | 2 | 3;

export type Card = { kind: 'num'; value: number; color: Color } | { kind: 'joker' } | { kind: 'skip' };

export const DECK_SIZE = 108;
export const JOKER_FIRST = 96;
export const SKIP_FIRST = 104;

export const COLOR_NAMES = ['Rot', 'Gelb', 'Grün', 'Blau'] as const;
/** Form je Farbe – die Karten bleiben ohne Farbsehen lesbar. */
export const COLOR_SYMBOLS = ['●', '▲', '■', '◆'] as const;

export function cardOf(id: number): Card {
  if (id >= SKIP_FIRST) return { kind: 'skip' };
  if (id >= JOKER_FIRST) return { kind: 'joker' };
  const inSet = id % 48;
  return { kind: 'num', value: (inSet % 12) + 1, color: Math.floor(inSet / 12) as Color };
}

export const isJoker = (id: number) => id >= JOKER_FIRST && id < SKIP_FIRST;
export const isSkip = (id: number) => id >= SKIP_FIRST;
export const isNatural = (id: number) => id < JOKER_FIRST;
export const valueOf = (id: number) => ((id % 48) % 12) + 1;
export const colorOf = (id: number) => Math.floor((id % 48) / 12) as Color;

export function allCardIds(): number[] {
  return Array.from({ length: DECK_SIZE }, (_, i) => i);
}

/** Strafpunkte einer Restkarte: 1–9 je 5, 10–12 je 10, Aussetzen 15, Joker 25. */
export function penaltyOf(id: number): number {
  if (isSkip(id)) return 15;
  if (isJoker(id)) return 25;
  return valueOf(id) >= 10 ? 10 : 5;
}

/** Gleiche Karten (Farbe und Wert, alle Joker, alle Aussetzen) haben denselben Schlüssel. */
export function cardKey(id: number): string {
  if (isSkip(id)) return 'S';
  if (isJoker(id)) return 'J';
  return `${colorOf(id)}-${valueOf(id)}`;
}

export function cardName(id: number): string {
  if (isSkip(id)) return 'Aussetzen';
  if (isJoker(id)) return 'Joker';
  return `${COLOR_NAMES[colorOf(id)]} ${valueOf(id)}`;
}

/** Sortierung für die Hand: nach Wert, dann Farbe; Joker und Aussetzen ans Ende. */
export function compareByValue(a: number, b: number): number {
  return sortRank(a, false) - sortRank(b, false);
}

/** Sortierung für die Hand: nach Farbe, dann Wert. */
export function compareByColor(a: number, b: number): number {
  return sortRank(a, true) - sortRank(b, true);
}

function sortRank(id: number, colorFirst: boolean): number {
  if (isJoker(id)) return 10_000 + id;
  if (isSkip(id)) return 20_000 + id;
  const v = valueOf(id);
  const c = colorOf(id);
  return (colorFirst ? c * 100 + v : v * 10 + c) * 200 + id;
}

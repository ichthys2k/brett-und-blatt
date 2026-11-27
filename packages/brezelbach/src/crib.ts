/*
 * Krippenfiguren (W6/W8, #891/#893, Plan `docs/spiele/brezelbach-weihnacht.md` 4.4): Figuren der Weihnachtsgeschichte
 * nach den Evangelien (Lukas 2, Matthäus 2). Der Stern von Bethlehem lässt sie nach und nach finden; die Sammlung bleibt
 * für immer. Gespeichert wird eine Bitmaske je Kassenbuch (nur wachsend, Abgleich per ODER).
 */

/** Jede gefundene Figur lässt alle Gebäude so viel Prozent mehr backen (W8). */
export const CRIB_PERCENT = 1;

export interface CribFigure {
  id: string;
  name: string;
  emoji: string;
  /** Bit in der Sammlung. */
  bit: number;
  /** Ein Satz aus der Weihnachtsgeschichte. */
  text: string;
}

export const CRIB_FIGURES: readonly CribFigure[] = [
  { id: 'maria', name: 'Maria', emoji: '🕊️', bit: 1 << 0, text: 'Maria wickelte ihr Kind in Windeln und legte es in eine Krippe.' },
  { id: 'josef', name: 'Josef', emoji: '🪵', bit: 1 << 1, text: 'Josef zog mit Maria nach Bethlehem und suchte eine Herberge.' },
  { id: 'jesuskind', name: 'Das Jesuskind', emoji: '⭐', bit: 1 << 2, text: 'Euch ist heute der Heiland geboren, in der Stadt Davids.' },
  { id: 'ochs', name: 'Der Ochs', emoji: '🐂', bit: 1 << 3, text: 'Ochs und Esel stehen im Stall, so erzählt es die Überlieferung.' },
  { id: 'esel', name: 'Der Esel', emoji: '🫏', bit: 1 << 4, text: 'Der Esel trug Maria den langen Weg nach Bethlehem.' },
  { id: 'hirte-floete', name: 'Hirte mit Flöte', emoji: '🪈', bit: 1 << 5, text: 'Die Hirten waren auf dem Feld und hüteten des Nachts ihre Herde.' },
  { id: 'hirte-lamm', name: 'Hirte mit Lamm', emoji: '🐑', bit: 1 << 6, text: 'Die Hirten eilten und fanden das Kind in der Krippe liegen.' },
  { id: 'hirte-stab', name: 'Hirte mit Stab', emoji: '🪢', bit: 1 << 7, text: 'Die Hirten erzählten, was ihnen von dem Kind gesagt war.' },
  { id: 'engel', name: 'Der Engel', emoji: '👼', bit: 1 << 8, text: 'Fürchtet euch nicht! Siehe, ich verkündige euch große Freude.' },
  { id: 'caspar', name: 'Caspar', emoji: '👑', bit: 1 << 9, text: 'Caspar bringt Weihrauch, wie die Überlieferung den ersten König nennt.' },
  { id: 'melchior', name: 'Melchior', emoji: '🪙', bit: 1 << 10, text: 'Melchior bringt Gold, wie die Überlieferung den zweiten König nennt.' },
  { id: 'balthasar', name: 'Balthasar', emoji: '🏺', bit: 1 << 11, text: 'Balthasar bringt Myrrhe, wie die Überlieferung den dritten König nennt.' },
  { id: 'stern', name: 'Der Stern von Bethlehem', emoji: '🌟', bit: 1 << 12, text: 'Der Stern ging vor ihnen her, bis er stehen blieb, wo das Kind war.' },
];

export const CRIB_BITS = CRIB_FIGURES.reduce((sum, f) => sum | f.bit, 0);

export const cribFigureById = (id: string): CribFigure | undefined => CRIB_FIGURES.find((f) => f.id === id);

/*
 * Seiten, auf denen etwas läuft: Partie, Raum, Tisch und Turnier (#175), dazu Welten, Bauen, Stillarbeit,
 * Lernrunden, Arbeitsblatt, Serie, Helfer (Uhren), Party und das Vorführen.
 */
const BUSY_PAGES = /^#\/?(partie|raum|tisch|turnier|serie|welt|schneeball|dorf|mutschelbach|rumpelpfad|spielwiese|bewegungslabor|minigolf|fabrik-messung|abbau-probe|graben|grosswerk|fabrik-gelaende|echazwerk|stillarbeit|blatt|helfer|party)(\/|\?|$)/;
const BUSY_LEARNING = /^#\/?(lernen\/[^?]|lernstoff\/rechnen(\?|$)|lernstoff\/blaetter\?(.*&)?(vorfuehren=1|ansicht=vorfuehren)(&|$))/;

/** Routen, in denen ein stilles Neuladen stören würde. */
export function isTableRoute(hash: string): boolean {
  return BUSY_PAGES.test(hash) || BUSY_LEARNING.test(hash);
}

/** Felder, deren Inhalt ein Neuladen verlieren würde (Texte, Zahlen, Antworten); Schalter und Regler zählen nicht. */
const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'number', 'password', 'date', 'time', 'datetime-local']);

/** Ist das Ziel eines `input`-Ereignisses eine Texteingabe (#1383)? Dann wartet die Aktualisierung bis zum Seitenwechsel. */
export function isTextEntry(target: { tagName?: string; type?: string; isContentEditable?: boolean } | null): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  return tag === 'INPUT' && TEXT_INPUT_TYPES.has((target.type ?? '').toLowerCase());
}

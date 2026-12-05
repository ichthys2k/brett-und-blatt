/** Routen, in denen eine Partie läuft und ein Neuladen stören würde (#175). */
export function isTableRoute(hash: string): boolean {
  return /^#\/?(partie|raum|tisch|turnier)(\/|\?|$)/.test(hash);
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

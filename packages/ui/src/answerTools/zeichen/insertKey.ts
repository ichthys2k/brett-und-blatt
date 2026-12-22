/** Wendet eine Taste auf einen Text mit Markierung an (`⌫` löscht); liefert den neuen Text und die Stelle des Cursors. */
export function insertKey(text: string, key: string, start: number, end: number, maxLength: number): { text: string; caret: number } {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));
  if (key === '⌫') {
    const cut = from === to ? Math.max(0, from - 1) : from;
    return { text: text.slice(0, cut) + text.slice(to), caret: cut };
  }
  const next = text.slice(0, from) + key + text.slice(to);
  return next.length > maxLength ? { text, caret: to } : { text: next, caret: from + key.length };
}

/** Wie `insertKey` für ein Eingabefeld: an seinem Cursor, sonst am Ende. */
export function keyIntoField(field: HTMLInputElement | null, text: string, key: string, maxLength: number): { text: string; caret: number } {
  return insertKey(text, key, field?.selectionStart ?? text.length, field?.selectionEnd ?? text.length, maxLength);
}

/*
 * Entwicklerwerte (G3 #1968): Bilder je Sekunde, Zeichenaufrufe, Dreiecke, Lichter, Messwerte und Warnungen zum Budget zeigt
 * keine Welt mehr von sich aus. Wer sie braucht, hängt `?technik=1` an die Adresse (vor oder nach dem `#`).
 */

/** `true`, wenn die Adresse `technik=1` enthält. */
export function technikOn(location: Pick<Location, 'search' | 'hash'> | undefined = typeof window === 'undefined' ? undefined : window.location): boolean {
  if (!location) return false;
  const fromSearch = new URLSearchParams(location.search ?? '').get('technik');
  const hash = location.hash ?? '';
  const fromHash = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '').get('technik');
  return fromSearch === '1' || fromHash === '1';
}

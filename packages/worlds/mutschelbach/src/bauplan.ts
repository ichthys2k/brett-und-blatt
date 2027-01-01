/* Baupläne als Generatoren: am Stück abarbeiten oder in Häppchen je Bild (`ui/spaeter.ts`). Rein, ohne three und DOM. */

/** Läuft ein Bauplan in einem Zug durch. */
export function ganz<T>(bau: Generator<void, T>): T {
  let schritt = bau.next();
  while (!schritt.done) schritt = bau.next();
  return schritt.value;
}

/** Läuft ihn höchstens `budget` Millisekunden weiter, mindestens aber einen Schritt. */
export function weiter<T>(bau: Generator<void, T>, budget: number, uhr: () => number = () => performance.now()): IteratorResult<void, T> {
  const bis = uhr() + budget;
  let schritt = bau.next();
  while (!schritt.done && uhr() < bis) schritt = bau.next();
  return schritt;
}

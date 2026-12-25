/*
 * Wer gerade etwas am Laufen hat, das ein Neuladen abreißen würde (ein eingeschaltetes Mikrofon), hält hier das stille
 * Aktualisieren der App an (`appUpdate.ts`). Der Hinweis „Neue Version“ bleibt sichtbar; der Knopf darin lädt trotzdem.
 */
const holds = new Set<string>();

export function setReloadHold(key: string, on: boolean): void {
  if (on) holds.add(key);
  else holds.delete(key);
}

export function reloadHeld(): boolean {
  return holds.size > 0;
}

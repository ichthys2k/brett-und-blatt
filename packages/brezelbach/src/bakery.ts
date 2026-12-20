/*
 * Die Backstube benennen (#942): Wie in Cookie Clicker darf man der eigenen Bäckerei einen Namen geben. Der Name steht
 * auf der Seite und auf einem Dorfschild im Dorfbild, bleibt im Pass und geht nicht an den Server.
 */

export const BAKERY_NAME_MAX = 30;

/** Der Name, der sich je Gerät mit Zeitpunkt der Änderung speichern lässt; leer = zurückgesetzt. */
export interface BakeryName {
  name: string;
  /** Zeitpunkt der Änderung (ms); beim Abgleich gewinnt die jüngste. */
  at: number;
}

const LINK = /(https?:|www\.|\.[a-z]{2,}\/)/i;

/**
 * Macht aus einer Eingabe einen gültigen Namen: Leerraum am Rand und in der Mitte zusammengezogen, keine Zeilenumbrüche,
 * höchstens `BAKERY_NAME_MAX` Zeichen (Emojis zählen als ein Zeichen), keine Links. `''` heißt „zurücksetzen“, `null`
 * heißt „ungültig“.
 */
export function cleanBakeryName(raw: string): string | null {
  const text = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text === '') return '';
  if (LINK.test(text)) return null;
  return [...text].slice(0, BAKERY_NAME_MAX).join('').trim();
}

/** Der Scherz des Ausrufers, wenn die Backstube so heißt wie das Dorf – sonst `null`. */
export function bakeryJoke(name: string): string | null {
  const key = name.trim().toLowerCase();
  if (['brezelbach', 'mutschelbach', 'mutschelland'].includes(key)) return 'Hört, hört! Die Backstube heißt wie das Dorf – wer da wohl wen benannt hat?';
  if (key.includes('nobel')) return 'Der König lässt ausrichten: Er fühle sich geschmeichelt und bestelle eine Mutschel.';
  return null;
}

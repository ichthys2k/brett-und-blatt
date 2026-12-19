/**
 * Schutz vor Formeln in CSV-Ausfuhren (Audit SRV-C-11): Tabellenprogramme deuten eine Zelle, die mit `=`, `+`, `-`, `@`,
 * Tabulator oder Wagenrücklauf beginnt, als Formel. Spitznamen und andere Freitexte bekommen dann ein `'` vorangestellt.
 * Reine Zahlen (auch mit Vorzeichen) und ein einzelnes Zeichen wie „-“ bleiben, wie sie sind – sie sind keine Formel.
 * Das Anführen und Verdoppeln von `"` macht weiter der jeweilige Erzeuger.
 */
export function csvSafe(value: string): string {
  if (!/^[=+\-@\t\r]/.test(value)) return value;
  if (/^[+-]?[\d.,]*$/.test(value)) return value;
  return `'${value}`;
}

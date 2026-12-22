/**
 * Ziffernblock zum Tippen von Mathe-Antworten in VR (#1129 für VR, Lernen/Mathe): Brüche, gemischte Zahlen, Dezimalzahlen,
 * negative Zahlen und Prozent wie bei `TypedAnswer` der Web-App. Reine Helfer; gezeichnet wird in `input.tsx`.
 * Ob eine Antwort gleichwertig ist (0,75 = 3/4), prüft allein die Spielleitung (`checkTypedAnswer`).
 */
export const MATH_PAD_ROWS: string[][] = [
  ['7', '8', '9', '/'],
  ['4', '5', '6', ','],
  ['1', '2', '3', '%'],
  ['−', '0', 'Leer', '⌫'],
];

/** Eigene Tasten für Vergleichsaufgaben (Format `zeichen`, #1392): Die Antwort ist immer genau eines der drei Zeichen. */
export const SIGN_PAD_ROW: string[] = ['<', '=', '>', '⌫'];

/** Satz- und Rechenzeichen unter den Buchstaben, für Antworten, die sonst ein Werkzeug baut (Punkte, Gleichungen, Formen). */
export const SYMBOL_PAD_ROW: string[] = [',', '.', ';', '-', '\'', '=', '+', '(', ')', '|', '^'];

/** Höchstlänge einer getippten Antwort (`QUIZ_TYPED_MAX` der Quiz-Hülle, Schatzleiter und Wissensrad). */
export const TYPED_MAX = 40;

/** Was eine Taste mit dem bisherigen Text macht; unbekannte Tasten und Überlänge ändern nichts. */
export function pressMathKey(text: string, key: string, max = TYPED_MAX): string {
  if (key === '⌫') return text.slice(0, -1);
  if (key === 'Leer') return text === '' || text.endsWith(' ') || text.length >= max ? text : `${text} `;
  if (!MATH_PAD_ROWS.some((row) => row.includes(key))) return text;
  return text.length >= max ? text : text + key;
}

/** Wie `pressMathKey`, aber für den Zeichen-Ziffernblock: ein Zeichen ersetzt die bisherige Eingabe statt sie zu verlängern. */
export function pressSignKey(text: string, key: string): string {
  if (key === '⌫') return text.slice(0, -1);
  return SIGN_PAD_ROW.includes(key) ? key : text;
}

/** Bricht einen langen Text an Wortgrenzen in Zeilen von höchstens `max` Zeichen (ein längeres Wort bleibt ganz). */
export function wrapText(text: string, max = 40): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line !== '' && [...line].length + 1 + [...word].length > max) {
      lines.push(line);
      line = word;
    } else line = line === '' ? word : `${line} ${word}`;
  }
  if (line !== '') lines.push(line);
  return lines.length > 0 ? lines : [''];
}

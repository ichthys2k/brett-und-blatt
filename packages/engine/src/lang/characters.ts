/*
 * Eingabe von Wörtern mit Sonderzeichen: `zeichen(fr)` ist wie `formel()` kein Antwort-Werkzeug mit eigenem Ergebnis, sondern eine
 * Eingabeform – ein Textfeld mit einer Leiste der Zeichen, die auf deutschen Tastaturen fehlen, und Buchstaben für Controller.
 * Kein Import, damit `math/tools.ts` es ohne Kreis lesen kann.
 */

/** Sonderzeichen je Sprache (Kleinbuchstaben; Großbuchstaben macht die Oberfläche). */
export const SPECIAL_CHARACTERS: Readonly<Record<string, readonly string[]>> = {
  fr: ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'œ', 'ù', 'û', '’'],
  de: ['ä', 'ö', 'ü', 'ß'],
  la: [],
  en: ['’'],
  es: ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'],
};

const CALL = /^zeichen\(\s*([a-z]{2})\s*\)$/i;

/** Sprache eines Aufrufs `zeichen(fr)`; null, wenn es keiner ist. */
export function characterToolLanguage(spec: string | undefined): string | null {
  const m = CALL.exec((spec ?? '').trim());
  const lang = m?.[1]!.toLowerCase();
  return lang && lang in SPECIAL_CHARACTERS ? lang : null;
}

/** Der Aufruf für eine Sprache; undefined für unbekannte Sprachen. */
export const characterTool = (lang: string): string | undefined => (lang in SPECIAL_CHARACTERS ? `zeichen(${lang})` : undefined);

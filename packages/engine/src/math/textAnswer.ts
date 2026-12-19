/*
 * Getippte Wörter und Text prüfen (#2010): Vokabeln, Begriffe, Namen.
 *  - Groß- und Kleinschreibung, Leerzeichen und Satzzeichen am Rand zählen nicht.
 *  - Akzente zählen nicht („cafe“ = „café“); „ae/oe/ue/ss“ gelten für „ä/ö/ü/ß“, aber „a“ ist nicht „ä“.
 *  - Mehrere richtige Antworten stehen in der Lösung getrennt mit „/“, „;“ oder „|“; Klammerteile sind freiwillig
 *    („(the) house“ = „house“ = „the house“).
 *  - Tippfehler (Levenshtein, dazu ein vertauschtes Buchstabenpaar): Stufe `normal` erlaubt einen Fehler ab fünf Buchstaben,
 *    `locker` einen ab vier und zwei ab neun; `streng` keinen. Wörter mit Ziffern und kurze Wörter müssen stimmen.
 */
import { editDistance } from '../words';

export type TextTolerance = 'streng' | 'normal' | 'locker';

export const TEXT_TOLERANCES: readonly TextTolerance[] = ['streng', 'normal', 'locker'];

export const DEFAULT_TEXT_TOLERANCE: TextTolerance = 'normal';

/** Liest eine Stufe; Unbekanntes ergibt die Standardstufe. */
export function textToleranceOf(value: unknown): TextTolerance {
  return TEXT_TOLERANCES.includes(value as TextTolerance) ? (value as TextTolerance) : DEFAULT_TEXT_TOLERANCE;
}

/** Die Option „Tippfehler“ (#2010), nur beim Tippen sichtbar. */
export const TEXT_TOLERANCE_OPTION = {
  id: 'tippfehler',
  label: 'Tippfehler',
  description: 'Beim Tippen von Wörtern: wie genau die Schreibweise sein muss. Akzente und Groß-/Kleinschreibung zählen nie.',
  choices: [
    { value: 'streng', label: 'Streng (genau)' },
    { value: 'normal', label: 'Normal (ein Fehler ab 5 Buchstaben)' },
    { value: 'locker', label: 'Locker (ein Fehler ab 4, zwei ab 9)' },
  ],
  default: 'normal',
} as const;

/** Faltet Schreibweisen zusammen: klein, ohne Akzente, ä→ae, ß→ss, einfache Leerzeichen, ohne Satzzeichen am Rand. */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/(?<=\p{L})(?:\s*,\s*|\s+[–—-]\s+|\s*[–—]\s*)(?=\p{L})/gu, ' - ')
    .replace(/^[\s.,;:!?¡¿"'„“”«»]+|[\s.,;:!?¡¿"'„“”«»]+$/g, '')
    .trim();
}

/** Alle gültigen Schreibweisen einer Lösung: Alternativen getrennt, Klammerteile mit und ohne. */
export function textAlternatives(correct: string): string[] {
  const out = new Set<string>();
  // Alternativen nur mit Leerzeichen um den Trenner („house / home“); „km/h“ und „and/or“ bleiben ganz.
  for (const alt of correct.split(/\s+[/|]\s+|\s*;\s+/)) {
    if (!alt.trim()) continue;
    // freiwillig sind nur Klammerteile nach einem Leerzeichen oder am Anfang („(the) house“), nicht „sin(x)“
    const without = alt.replace(/(^|\s)\([^)]{2,}\)/g, ' ');
    const withParts = alt.replace(/(^|\s)\(([^)]{2,})\)/g, ' $2 ');
    for (const v of [withParts, without]) {
      const f = foldText(v);
      if (f) out.add(f);
    }
  }
  return [...out];
}

function swapped(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i >= a.length - 1) return false;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/** Wie viele Fehler sind bei einem Wort dieser Länge erlaubt? */
export function allowedTypos(length: number, level: TextTolerance): number {
  if (level === 'streng') return 0;
  if (level === 'normal') return length >= 5 ? 1 : 0;
  return length >= 9 ? 2 : length >= 4 ? 1 : 0;
}

/** Sieht die Lösung nach Wörtern aus (Buchstaben, keine Ziffern)? Nur dann ist Tippfehler-Toleranz sinnvoll. */
export function looksLikeWords(correct: string): boolean {
  return /\p{L}{2}/u.test(correct) && !/\d/.test(correct) && !/[+−·=<>*^√]/.test(correct) && !/^\s*[-−]/.test(correct);
}

/** Wie viele Fehler sind bei dieser Wortgruppe erlaubt? Je Wort nach dessen Länge, insgesamt nach der Gesamtlänge. */
function groupDistance(got: string, alt: string, level: TextTolerance): number | null {
  const a = got.split(' ');
  const b = alt.split(' ');
  const total = allowedTypos(Math.min(got.length, alt.length), level);
  if (total === 0) return null;
  if (a.length !== b.length) return editDistance(got, alt, total) <= total ? editDistance(got, alt, total) : null;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const limit = allowedTypos(Math.min(a[i]!.length, b[i]!.length), level);
    let d = editDistance(a[i]!, b[i]!, limit);
    if (d > limit && swapped(a[i]!, b[i]!)) d = 1;
    if (d > limit) return null;
    sum += d;
  }
  return sum <= total ? sum : null;
}

/** Stimmt der getippte Text mit einer der gültigen Schreibweisen der Lösung überein? */
export function checkTextAnswer(input: string, correct: string, level: TextTolerance = DEFAULT_TEXT_TOLERANCE, rivals: readonly string[] = []): boolean {
  const got = foldText(input);
  if (!got) return false;
  const alts = textAlternatives(correct);
  if (alts.includes(got)) return true;
  // Eine Eingabe, die genau eine andere Antwortmöglichkeit trifft, ist deren Antwort, kein Tippfehler (write/wrote, quite/quiet).
  const rivalAlts = rivals.flatMap((r) => textAlternatives(r));
  if (rivalAlts.includes(got)) return false;
  let best: number | null = null;
  for (const alt of alts) {
    if (!looksLikeWords(alt)) continue;
    const d = groupDistance(got, alt, level);
    if (d !== null && (best === null || d < best)) best = d;
  }
  if (best === null) return false;
  // Näher an der Lösung als an jeder Falschantwort
  for (const alt of rivalAlts) {
    if (!looksLikeWords(alt)) continue;
    const d = groupDistance(got, alt, level);
    if (d !== null && d <= best) return false;
  }
  return true;
}

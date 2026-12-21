/*
 * Getippte Wörter und Text prüfen (#2010): Vokabeln, Begriffe, Namen.
 *  - Groß- und Kleinschreibung, Leerzeichen und Satzzeichen am Rand zählen nicht.
 *  - Akzente zählen nicht („cafe“ = „café“); „ae/oe/ue/ss“ gelten für „ä/ö/ü/ß“, aber „a“ ist nicht „ä“.
 *  - Mehrere richtige Antworten stehen in der Lösung getrennt mit „/“, „;“ oder „|“; Klammerteile sind freiwillig
 *    („(the) house“ = „house“ = „the house“).
 *  - Tippfehler (Levenshtein, dazu ein vertauschtes Buchstabenpaar): Stufe `normal` erlaubt einen Fehler ab fünf Buchstaben,
 *    `locker` einen ab vier und zwei ab neun; `streng` keinen. Wörter mit Ziffern und kurze Wörter müssen stimmen.
 */
import { checkReactionAnswer } from '../chem/balance';
import { checkFormulaAnswer } from '../chem/formula';
import { editDistance } from '../words';
import { isKeyName, musicAliases } from '../music/formats';

/**
 * Strenge Prüfung je Karte (Schlagwort `tippen::genau` bzw. `tippen::akzente` der Notiz, für Rechtschreibung, Fremdsprachen und chemische
 * Formeln); sie geht der Option „Tippfehler“ und der Mathe-Prüfung vor:
 *  - `genau`: zeichengenau bis auf Leerraum am Rand. Gleich gelten nur gerade und typografische Apostrophe und Anführungszeichen, geschützte
 *    Leerzeichen und tief- bzw. hochgestellte Ziffern und Vorzeichen („H2O“ = „H₂O“, „Ca2+“ = „Ca²⁺“).
 *  - `akzente`: Akzente und Groß-/Kleinschreibung zählen, Tippfehler nicht erlaubt; frei sind Satzzeichen am Rand und mehrfache Leerzeichen.
 *  - `formel` (`tippen::formel`): chemische Formeln und Reaktionsgleichungen. „H2O“ = „H₂O“, Leerzeichen und die Reihenfolge der Stoffe einer Seite
 *    sind frei, Groß- und Kleinschreibung zählt („Co“ ist nicht „CO“); ist die Lösung keine Formel, gilt `genau`.
 * Mehrere Lösungen („ / “, „ ; “, „ | “) und freie Klammerteile („(the) house“) gelten auch hier.
 */
export type TypingRule = 'genau' | 'akzente' | 'formel';

export const TYPING_RULES: readonly TypingRule[] = ['genau', 'akzente', 'formel'];

/** Vorsilbe des Schlagworts; `tippen::nachsichtig` ist die gewohnte Prüfung und dasselbe wie kein Schlagwort. */
export const TYPING_TAG_PREFIX = 'tippen::';

/** Die strenge Prüfung aus den Schlagwörtern einer Notiz; undefined: nachsichtig wie bisher. */
export function typingRuleOf(tags: readonly string[] | undefined): TypingRule | undefined {
  for (const tag of tags ?? []) {
    const t = tag.trim().toLowerCase();
    if (t.startsWith(TYPING_TAG_PREFIX)) return TYPING_RULES.find((r) => r === t.slice(TYPING_TAG_PREFIX.length));
  }
  return undefined;
}

/** Hinweis zur Antwortform (Hinweisstufe 1), damit niemand von der strengen Prüfung überrascht wird. */
export const TYPING_FORMS: Readonly<Record<TypingRule, string>> = {
  genau: 'in genauer Schreibweise; auch Groß- und Kleinschreibung zählt',
  akzente: 'mit allen Akzenten; auch Groß- und Kleinschreibung zählt',
  formel: 'als chemische Formel, z. B. H2O; Groß- und Kleinschreibung zählt',
};

export const isTypingRule = (value: unknown): value is TypingRule => TYPING_RULES.includes(value as TypingRule);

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
  description: 'Beim Tippen von Wörtern: wie genau die Schreibweise sein muss. Akzente und Groß-/Kleinschreibung zählen nur bei Karten, die es verlangen (z. B. Rechtschreibung).',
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

const SCRIPT_DIGITS: Readonly<Record<string, string>> = Object.fromEntries([...'₀₁₂₃₄₅₆₇₈₉₊₋'].map((c, i) => [c, '0123456789+-'[i]!]).concat([...'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻'].map((c, i) => [c, '0123456789+-'[i]!])));

/** Vergleichsform der strengen Prüfung: gleichgesetzt wird nur, was sich auf der Tastatur nicht unterscheiden lässt. */
function exactText(text: string, rule: TypingRule): string {
  const t = text
    .normalize('NFC')
    .replace(/[’‘`´ʼ]/g, "'")
    .replace(/[„“”«»]/g, '"')
    .replace(/[₀-₉₊₋⁰¹²³⁴-⁹⁺⁻]/g, (c) => SCRIPT_DIGITS[c] ?? c)
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    .trim();
  return rule === 'genau' ? t : t.replace(/\s+/g, ' ').replace(/^[\s.,;:!?¡¿"]+|[\s.,;:!?¡¿"]+$/g, '');
}

/** Chemische Formel oder Reaktionsgleichung getippt (#2006)? null, wenn die Lösung keine ist. */
export const checkChemAnswer = (input: string, correct: string): boolean | null => checkReactionAnswer(input, correct) ?? checkFormulaAnswer(input, correct);

/** Strenge Prüfung einer getippten Antwort (siehe `TypingRule`). */
export function checkExactText(input: string, correct: string, rule: TypingRule): boolean {
  if (rule === 'formel') return correct.split(/\s+[/|]\s+|\s*;\s+/).some((alt) => checkChemAnswer(input, alt) ?? checkExactText(input, alt, 'genau'));
  const got = exactText(input, rule);
  if (!got) return false;
  if (got === exactText(correct, rule)) return true;
  return correct.split(/\s+[/|]\s+|\s*;\s+/).some((alt) => {
    // Freiwillig sind nur ganze Klammerwörter, nicht Teile einer Formel wie „(NH4)2SO4“.
    const optional = /(^|\s)\(([^()]{2,})\)(?=\s|$)/g;
    return [alt, alt.replace(optional, '$1$2'), alt.replace(optional, ' ').replace(/ {2,}/g, ' ')].some((v) => exactText(v, rule) === got);
  });
}

/** Alle gültigen Schreibweisen einer Lösung: Alternativen getrennt, Klammerteile mit und ohne. */
export function textAlternatives(correct: string): string[] {
  const out = new Set<string>(musicAliases(correct).map(foldText));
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
  return !isKeyName(correct) && /\p{L}{2}/u.test(correct) && !/\d/.test(correct) && !/[+−·=<>*^√]/.test(correct) && !/^\s*[-−]/.test(correct);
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

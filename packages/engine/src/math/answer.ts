/*
 * Getippte Antworten prüfen (#1729): Zahlen und Text wie bisher (`checkNumberAnswer`), dazu die Antwortformen der Klassen 8–10:
 *  - Wurzeln: `3√2`, `3*sqrt(2)`, `√2/2`, `2^(1/2)`; gleichwertig ist, was als a·√b dasselbe ist. Mit `strict` muss die Wurzel
 *    vereinfacht sein (`√18` zählt nicht für `3√2`), ohne `strict` zählt auch eine Dezimalnäherung mit mindestens drei Nachkommastellen.
 *  - Punkte und Zahlenpaare: `(2|3)`, `(2; 3)`, `P(2|3)`, `2; 3` (Reihenfolge zählt).
 *  - Lösungsmengen: `L={2; -3}`, auch ohne `L=` und Klammern; Reihenfolge egal, jede Lösung genau einmal; leere Menge als `{}` oder `∅`.
 *    Trennen mit Semikolon (oder Komma mit Leerzeichen; „2,5“ ist eine Dezimalzahl).
 *  - Gleichungen und Geradengleichungen: `y=2x+3` ist gleich `y = 3 + 2·x` und (ohne `strict`) `2y=4x+6`; mit `strict` muss die linke
 *    Seite die der Lösung sein und nur die rechte Seite gleichwertig.
 *  - Division mit Rest (#1776): `105 R 4` ist gleich `105 R4`, `105 Rest 4`, `105 r 4`; ohne Rest zählt auch `105 R 0`.
 *  - Terme: `a²+2ab+b²` ist gleich `(a+b)^2`; mit `strict` darf keine Klammer stehen, wo die Lösung keine hat (ausmultiplizieren).
 *  - Größen mit Einheit (#1857): `12 m/s` ist gleich `43,2 km/h`, `12000 mm/s`, `1,2·10¹ m/s`; ohne Einheit oder mit anderer Dimension falsch.
 *    Mit `strict` muss es genau die Einheit der Lösung sein, mit `tolerance` (`2%`, `0,5`) darf der Wert abweichen (siehe `units.ts`).
 *  - Wörter und Text (#2010): Akzente, Alternativen mit „/“ und Tippfehler nach `textLevel` (siehe `textAnswer.ts`).
 * Jede neue Form kommt zur bisherigen Prüfung hinzu: Was früher zählte, zählt weiter.
 */
import { mathToPlain } from '../anki/math';
import { evalSurd, parseExpr } from './expr';
import { checkNumberAnswer, MathError, parseRational, toNumber, type Rational } from './rational';
import { hasUnsimplifiedRoot, surdEq, surdToNumber, type Surd } from './surd';
import { equationsEqual, looksLikeTerm, termsEqual } from './term';
import { checkChemAnswer, checkExactText, checkTextAnswer, isTypingRule, type TextTolerance, type TypingRule } from './textAnswer';
import { formatYear, parseEventYear } from '../anki/years';
import { checkQuantityAnswer } from './units';
import { sentenceCodeMatches } from '../sentence/tool';

const ROOT = /√|sqrt|wurzel/i;
/** Zahl mit Rest: „105 R 4“, „105 R4“, „105 Rest 4“, „105 r 4“. */
const REST = /^(\d+)\s*(?:rest|r)\.?\s*(\d+)$/i;

/** Liest eine Wurzelzahl, wie sie getippt wird („3√2“, „3*sqrt(2)“, „√2/2“, „8^(1/3)“); null, wenn nicht exakt als a·√b lesbar. */
export function parseSurdAnswer(text: string): Surd | null {
  const t = text
    .replace(/[−–]/g, '-')
    .replace(/(?:sqrt|wurzel)\s*(?=\()/gi, '√')
    .replace(/(\d|\))\s*(?=√)/g, '$1*')
    .replace(/^≈\s*/, '');
  try {
    return evalSurd(parseExpr(t), {});
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
}

/** Teilt an Trennzeichen außerhalb von Klammern. */
function splitTop(text: string, isSep: (rest: string) => number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if ('({['.includes(c)) depth++;
    else if (')}]'.includes(c)) depth = Math.max(0, depth - 1);
    const len = depth === 0 ? isSep(text.slice(i)) : 0;
    if (len > 0) {
      parts.push(current);
      current = '';
      i += len;
    } else {
      current += c;
      i++;
    }
  }
  parts.push(current);
  return parts.map((p) => p.trim());
}

const SET = /^(?:[A-Za-z]{1,2}\s*=\s*)?\{([\s\S]*)\}$/;
const EMPTY = /^(?:∅|ø|leer|keine(?: lösung)?|\{\s*\})$/i;

/** Elemente einer Lösungsmenge (`L={1; 2}`, `{1; 2}`, `1; 2`); null, wenn der Text keine Menge ist, `[]` bei der leeren Menge. */
function setElements(text: string, requireBraces: boolean): string[] | null {
  const t = text.trim();
  const m = SET.exec(t);
  if (!m && requireBraces) return null;
  const body = (m ? m[1]! : t).trim();
  if (!m && EMPTY.test(t)) return [];
  if (!body) return [];
  return splitTop(body, (rest) => (rest[0] === ';' ? 1 : /^,\s/.test(rest) ? 2 : 0))
    .filter((p) => p !== '')
    .map((p) => p.replace(/^[A-Za-z]\d?\s*=\s*/, ''));
}

/** So viele Elemente vergleicht die Prüfung einer Lösungsmenge höchstens; längere Mengen gelten als nicht zugeordnet. */
const SET_MAX = 60;

/**
 * Zugeordnet, wenn sich jedes Element von `want` einem eigenen Element von `got` zuordnen lässt (Reihenfolge egal). Jedes Paar wird
 * höchstens einmal verglichen; die Zuordnung sucht Schritt für Schritt einen freien Partner (erweiternde Wege), statt alle
 * Reihenfolgen zu probieren.
 */
function matchesAll(got: string[], want: string[], ok: (g: string, w: string) => boolean): boolean {
  if (got.length !== want.length || want.length > SET_MAX) return false;
  const fits = new Map<number, boolean>();
  const fit = (g: number, w: number): boolean => {
    const key = w * got.length + g;
    let known = fits.get(key);
    if (known === undefined) fits.set(key, (known = ok(got[g]!, want[w]!)));
    return known;
  };
  /** Zu jedem Element von `got` das zugeordnete von `want` (−1: frei). */
  const partner = new Array<number>(got.length).fill(-1);
  const place = (w: number, seen: boolean[]): boolean => {
    for (let g = 0; g < got.length; g++) {
      if (seen[g] || !fit(g, w)) continue;
      seen[g] = true;
      if (partner[g] === -1 || place(partner[g]!, seen)) {
        partner[g] = w;
        return true;
      }
    }
    return false;
  };
  for (let w = 0; w < want.length; w++) if (!place(w, new Array<boolean>(got.length).fill(false))) return false;
  return true;
}

const isValueText = (s: string): boolean => parseRational(s) !== null || (ROOT.test(s) && parseSurdAnswer(s) !== null) || looksLikeTerm(s);

/** Teile eines Punkts bzw. Zahlenpaars `(2|3)`, `P(2; 3)`, `2; 3`; null, wenn der Text keines ist. */
function tupleParts(text: string): string[] | null {
  let t = text.trim();
  const m = /^(?:[A-Za-z]{1,2}\s*)?\(([\s\S]*)\)$/.exec(t);
  if (m) t = m[1]!;
  let parts = splitTop(t, (rest) => (rest[0] === ';' || rest[0] === '|' ? 1 : 0));
  if (parts.length < 2) parts = splitTop(t, (rest) => (/^,\s/.test(rest) ? 2 : 0));
  return parts.length >= 2 && parts.every((p) => p !== '') ? parts : null;
}

/**
 * Stimmt eine getippte Antwort? Zahlen, Text, Wurzeln, Punkte, Lösungsmengen, Gleichungen und Terme (siehe Kopf der Datei);
 * `strict` verlangt die Schreibweise der Lösung (gekürzt, vereinfacht, ausmultipliziert, linke Seite gleich, bei Größen dieselbe Einheit);
 * `tolerance` erlaubt bei Größen eine Abweichung („2%“ relativ, „0,5“ absolut in der Einheit der Lösung);
 * `textLevel` ist die Stufe der Partie oder die strenge Regel der Karte (`genau`, `akzente`), die allein entscheidet.
 */
export function checkTypedAnswer(input: string, correctText: string, strict = false, tolerance?: string, textLevel?: TextTolerance | TypingRule, rivals?: readonly string[]): boolean {
  // Getippter Text kommt ungeprüft an (auch auf dem Server): Was sich nicht auswerten lässt, ist falsch – die Prüfung wirft nie.
  try {
    // Zusammengesetzte Zeichen angleichen: „ä“ als ein Zeichen und als „a“ mit Trema (manche Tastaturen, Einfügen) sind dieselbe Antwort.
    return checkTyped(input.normalize('NFC'), correctText.normalize('NFC'), strict, tolerance, textLevel, rivals?.map((r) => r.normalize('NFC')));
  } catch {
    return false;
  }
}

function checkTyped(input: string, correctText: string, strict: boolean, tolerance: string | undefined, textLevel: TextTolerance | TypingRule | undefined, rivals: readonly string[] | undefined): boolean {
  // Werkzeug „satz“ (#2006): Seine Abgabe trägt eine Prüfsumme des ganzen Antwortsatzes; Kommas und Endungen zählen genau.
  const sentence = sentenceCodeMatches(input, correctText);
  if (sentence !== null) return sentence;
  if (isTypingRule(textLevel)) return checkExactText(input, mathToPlain(correctText), textLevel);
  // Formeln mit tiefgestellten Ziffern und Reaktionsgleichungen (#2006) auch ohne Schlagwort: „H2O“ = „H₂O“, „Co“ ist nicht „CO“.
  const chem = /[₀-₉→⇌]|[⁺⁻]$/.test(correctText) ? checkChemAnswer(input, mathToPlain(correctText).trim()) : null;
  if (chem !== null) return chem;
  // Jahr vor Christus: „753 v. Chr.“ = „753 vor Christus“ = „-753“, nie bloß „753“.
  const year = /v\. Chr\.$/.test(correctText) ? parseEventYear(correctText) : null;
  if (year !== null && formatYear(year) === correctText) return parseEventYear(input) === year;
  if (checkMathAnswer(input, correctText, strict, tolerance, textLevel)) return true;
  // Wörter und Text (#2010): Groß-/Kleinschreibung, Akzente, Alternativen und Tippfehler; `strict` schaltet nur die Tippfehler ab.
  const correct = mathToPlain(correctText).trim();
  return checkTextAnswer(input, correct, strict ? 'streng' : textLevel, rivals?.map((r) => mathToPlain(r).trim()));
}

/** Was die Tipp-Prüfung von einer Auswahlfrage braucht; `aliases` sind die Alternativen aus dem Feld „Auch richtig“. */
export interface TypedChoice {
  options: readonly string[];
  correct: number;
  strict?: boolean;
  typing?: TypingRule;
  aliases?: readonly string[];
}

/**
 * Stimmt die getippte Antwort zu einer Auswahlfrage? Es zählen die Lösung und jede Alternative aus „Auch richtig“, alle nach derselben Regel
 * (`tippen::…` der Karte, sonst die Stufe der Partie); die übrigen Antworten sind die Gegenkandidaten der Tippfehler-Prüfung.
 */
export function checkTypedChoice(input: string, question: TypedChoice, textLevel?: TextTolerance): boolean {
  const rivals = question.options.filter((_, i) => i !== question.correct);
  return [question.options[question.correct] ?? '', ...(question.aliases ?? [])].some((answer) => checkTypedAnswer(input, answer, question.strict, undefined, question.typing ?? textLevel, rivals));
}

/** Ist die erwartete Antwort eine reine Zahl (auch Bruch, Prozent, Näherung)? Nur dann passt am Handy die Zifferntastatur. */
export const isNumberAnswer = (correctText: string): boolean => parseRational(mathToPlain(correctText).trim().replace(/^≈\s*/, '')) !== null;

function checkMathAnswer(input: string, correctText: string, strict: boolean, tolerance?: string, textLevel?: TextTolerance): boolean {
  if (!input.trim()) return false;
  const correct = mathToPlain(correctText).trim();

  // Division mit Rest (#1776): „105 R 4“; ohne Rest zählt auch „105 R 0“
  const wantRest = REST.exec(correct);
  const gotRest = REST.exec(input.trim());
  if (wantRest) return !!gotRest && Number(gotRest[1]) === Number(wantRest[1]) && Number(gotRest[2]) === Number(wantRest[2]);
  if (gotRest && Number(gotRest[2]) === 0 && /^\d+$/.test(correct)) return checkNumberAnswer(gotRest[1]!, correct, strict);
  const legacy = () => checkNumberAnswer(input, correctText, strict);

  // Größe mit Einheit (#1857): „12 m/s“ = „43,2 km/h“
  const quantity = checkQuantityAnswer(input, correct, strict, tolerance);
  if (quantity !== null) return quantity || legacy();

  // Lösungsmenge
  const wantSet = setElements(correct, true);
  if (wantSet) {
    const gotSet = setElements(input, false);
    return (!!gotSet && matchesAll(gotSet, wantSet, (g, w) => checkTypedAnswer(g, w, strict, undefined, textLevel))) || legacy();
  }

  // Punkt, Zahlenpaar
  const wantTuple = tupleParts(correct);
  if (wantTuple && wantTuple.every(isValueText)) {
    const gotTuple = tupleParts(input);
    return (!!gotTuple && gotTuple.length === wantTuple.length && wantTuple.every((w, i) => checkTypedAnswer(gotTuple[i]!, w, strict, undefined, textLevel))) || legacy();
  }

  // Gleichung (Geradengleichung `y=mx+c`)
  const sides = correct.split('=');
  if (sides.length === 2 && sides.every((x) => looksLikeTerm(x, false)) && sides.some((x) => looksLikeTerm(x))) return (input.split('=').length === 2 && equationsEqual(input, correct, strict)) || legacy();

  // Wurzelzahl
  if (ROOT.test(correct) && !/^≈/.test(correct)) {
    const want = parseSurdAnswer(correct);
    if (want) return surdAnswer(input, want, strict) || legacy();
  }

  if (legacy()) return true;

  // Zahl, die als Wurzel- oder Potenzausdruck getippt wurde („√9“, „2^3“) oder Näherung („≈ 1,414“ für √2)
  if (/√|sqrt|wurzel|\^/i.test(input)) {
    const got = parseSurdAnswer(input);
    if (got && !strict) {
      if (/^≈/.test(correct)) {
        const want = parseRational(correct.replace(/^≈\s*/, ''));
        const digits = (correct.split(/[.,]/)[1] ?? '').replace(/\D/g, '').length;
        return !!want && Math.round(surdToNumber(got) * 10 ** digits) === Math.round(toNumber(want) * 10 ** digits);
      }
      const want = parseSurdAnswer(correct);
      return !!want && surdEq(got, want);
    }
  }

  // Term mit Buchstaben
  if (looksLikeTerm(correct) && looksLikeTerm(input)) {
    if (strict && /[()]/.test(input) && !/[()]/.test(correct)) return false;
    return termsEqual(input, correct);
  }
  return false;
}

function surdAnswer(input: string, want: Surd, strict: boolean): boolean {
  const got = parseSurdAnswer(input);
  if (got && surdEq(got, want)) return !strict || !hasUnsimplifiedRoot(input);
  if (strict) return false;
  // Dezimalnäherung: mindestens drei Nachkommastellen, richtig gerundet
  const value: Rational | null = parseRational(input);
  const digits = (/[.,](\d+)\s*$/.exec(input.trim())?.[1] ?? '').length;
  if (!value || digits < 3) return false;
  return Math.round(toNumber(value) * 10 ** digits) === Math.round(surdToNumber(want) * 10 ** digits);
}

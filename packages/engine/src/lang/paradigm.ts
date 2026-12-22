/*
 * Wortformen (Werkzeug „Wortform-Tabelle“, #2006): gemeinsame Bausteine der Formengeneratoren für Latein, Französisch, Englisch und
 * Deutsch. Ein Generator macht aus Grundwort und Stammformen ein **Paradigma**: alle Formen des Worts als Zellen mit Merkmalen (Kasus,
 * Person, Tempus …). Reine Logik ohne Browser; Anleitung für Paket-Autoren: `docs/spiele/werkzeuge-wortformen.md`.
 */

/** Fehler in den Angaben zu einem Wort, mit deutscher Meldung für Paket-Autoren. */
export class WordFormError extends Error {}

/** Eine Zelle der Formentabelle. */
export interface FormCell {
  /** Kurze feste Kennung (dient der Kennung der Frage und damit dem Lernstand). */
  key: string;
  /** Vollständige Bestimmung in Worten, z. B. „1. Person Plural Perfekt Indikativ Aktiv“. */
  label: string;
  /** Lücke im Satz statt der Bestimmung, z. B. „nous …“ (Französisch, Deutsch, Englisch). */
  prompt?: string;
  /** Überschrift der Teiltabelle, z. B. „Perfekt Indikativ Aktiv“. */
  group: string;
  row: string;
  /** Spalte der Teiltabelle; leer bei Listen. */
  col: string;
  /** Merkmale je Dimension (`tempus: 'perfekt'`), nach denen das Feld „Reihen“ auswählt. */
  traits: Readonly<Record<string, string>>;
  /** Alle gültigen Formen, die angezeigt werden; die erste ist die übliche. */
  forms: readonly string[];
  /** Seltene, ebenfalls richtige Formen (z. B. „laudavere“): zählen beim Bestimmen und sind nie Falschantwort. */
  also?: readonly string[];
  /** Typische falsche Bildungen („goed“), als Falschantworten. */
  errors?: readonly string[];
  /** Zusatz zur Frage, z. B. „männlich“. */
  note?: string;
}

/** Eine Merkmalsdimension mit ihren Werten; ohne Angabe im Feld „Reihen“ gilt `fallback` (sonst alle Werte). */
export interface FormDimension {
  name: string;
  values: readonly string[];
  fallback?: readonly string[];
}

export interface Paradigm {
  lemma: string;
  lang: string;
  dims: readonly FormDimension[];
  cells: readonly FormCell[];
}

/** Angaben zu einem Wort, wie sie in der Notiz stehen. */
export interface WordSource {
  word: string;
  paradigm: string;
  /** Stammformen, mit Komma getrennt. */
  stems: readonly string[];
}

export interface LanguageForms {
  code: string;
  name: string;
  /** Kennungen des Felds „Paradigma“ mit kurzer Erklärung. */
  paradigms: Readonly<Record<string, string>>;
  /** Schreibweisen im Feld „Reihen“, die für ein Merkmal stehen (nach `plainKey`), längste zuerst. */
  aliases: readonly (readonly [RegExp, string])[];
  build(source: WordSource): Paradigm;
}

/** Vergleichsform für Kennungen: klein, ohne Akzente, ä → ae. */
export const plainKey = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ');

export const uniq = (list: readonly string[]): string[] => [...new Set(list)];

/** Zelle bauen; leere Formen fallen weg, Fehler und Nebenformen ohne Dubletten. */
export function cell(c: FormCell): FormCell {
  const forms = uniq(c.forms.filter(Boolean));
  const also = uniq((c.also ?? []).filter((f) => f && !forms.includes(f)));
  const errors = uniq((c.errors ?? []).filter((f) => f && !forms.includes(f) && !also.includes(f)));
  const { also: _a, errors: _e, ...rest } = c;
  return { ...rest, forms, ...(also.length ? { also } : {}), ...(errors.length ? { errors } : {}) };
}

/** Zellen mit mindestens einer Form. */
export const filled = (cells: readonly FormCell[]): FormCell[] => cells.filter((c) => c.forms.length > 0);

/** Zellen eines Selektors (`perfekt aktiv sg`): je Dimension genügt einer der genannten Werte, ungenannte folgen `fallback`. */
function cellsOfSelector(paradigm: Paradigm, selector: string, aliases: LanguageForms['aliases']): FormCell[] {
  let text = ` ${plainKey(selector).replace(/,/g, ' ')} `;
  for (const [pattern, value] of aliases) text = text.replace(pattern, ` ${value} `);
  const wanted = new Map<string, Set<string>>();
  for (const token of text.split(/\s+/).filter(Boolean)) {
    // „3sg“ = 3. Person Singular
    for (const word of /^[123](sg|pl)$/.test(token) ? [token[0]!, token.slice(1)] : [token]) {
      const dim = paradigm.dims.find((d) => d.values.includes(word));
      if (!dim) throw new WordFormError(`Reihen „${selector.trim()}“: „${word}“ ist hier kein Merkmal (möglich: ${paradigm.dims.map((d) => d.values.join(', ')).join('; ')})`);
      wanted.set(dim.name, (wanted.get(dim.name) ?? new Set()).add(word));
    }
  }
  const found = paradigm.cells.filter((c) =>
    paradigm.dims.every((d) => {
      const value = c.traits[d.name];
      const want = wanted.get(d.name);
      // Eine Zelle ohne dieses Merkmal (Deponens ohne Genus verbi, Infinitiv ohne Person) passt nur dann nicht, wenn Personen verlangt sind.
      if (value === undefined) return !want || d.name !== 'person';
      if (want) return want.has(value);
      return !d.fallback || d.fallback.includes(value);
    }),
  );
  if (found.length === 0) throw new WordFormError(`Reihen „${selector.trim()}“: „${paradigm.lemma}“ hat dazu keine Formen`);
  return found;
}

/** Die Zellen zum Feld „Reihen“ (Selektoren mit `;` oder Zeilenumbruch getrennt; leer = alle), in der Reihenfolge des Paradigmas. */
export function selectCells(paradigm: Paradigm, rows: string, aliases: LanguageForms['aliases'] = []): FormCell[] {
  const selectors = rows.split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
  if (selectors.length === 0) return [...paradigm.cells];
  const keep = new Set<FormCell>(selectors.flatMap((s) => cellsOfSelector(paradigm, s, aliases)));
  return paradigm.cells.filter((c) => keep.has(c));
}

/** Alle gültigen Bestimmungen einer Form (Zellen); `rare`: auch seltene Nebenformen berücksichtigen. */
export function analyzeForm(form: string, paradigm: Paradigm, rare = true): FormCell[] {
  const f = form.trim().normalize('NFC').replace(/[’‘`´]/g, "'").toLowerCase();
  const same = (x: string): boolean => x.replace(/[’‘`´]/g, "'").toLowerCase() === f;
  return paradigm.cells.filter((c) => c.forms.some(same) || (rare && (c.also ?? []).some(same)));
}

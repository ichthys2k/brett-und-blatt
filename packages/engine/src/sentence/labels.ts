/*
 * Kennungen für das Markieren im Satz (Vorhaben #2006, Werkzeug „Satz“): Wortarten, Satzglieder, Kasus, Zeitformen, Konstruktionen, Stilmittel,
 * Felder. Jede Kennung gehört zu genau einer Gruppe, die Gruppe ist zugleich der Wert des Feldes „Aufgabe“. Eigene Kennungen trägt eine Notiz
 * im Feld „Kennungen“ nach (`AcI=Akkusativ mit Infinitiv`). Alle Kennungen samt Beispielen stehen in `docs/spiele/werkzeuge-satz.md`;
 * `tests/satz-inhalte.test.ts` prüft, dass dort keine fehlt.
 */

export interface SentenceLabel {
  /** Kennung in der Auszeichnung, z. B. `Adj`. Über alle Gruppen eindeutig. */
  code: string;
  /** Deutscher Name, zugleich die Antwort der Frage „Was ist markiert?“. */
  name: string;
  /** Mit Artikel für „Welches Wort ist …?“, z. B. „ein Adjektiv“, „das Subjekt“. Fehlt bei eigenen Kennungen. */
  one?: string;
  /** Mehrzahl für „Welche Wörter sind …?“. */
  many?: string;
  /** Oberbegriff (Kennung): „Subjunktion“ ist auch eine Konjunktion. Beide stehen nie gegeneinander zur Wahl. */
  parent?: string;
  /** Kennungen, die sich mit dieser überschneiden und deshalb nie als Falschantwort erscheinen. */
  clash?: readonly string[];
  /** Seltene Kennung: als Falschantwort nur, wenn die üblichen nicht reichen. */
  rare?: boolean;
}

export interface SentenceGroup {
  /** Frage nach der Kennung einer markierten Stelle. */
  what: string;
  /** Was man sucht: einzelne Wörter oder zusammenhängende Teile. */
  unit: 'word' | 'span';
  /** Frage nach einer Stelle bzw. mehreren; `{one}`, `{many}`, `{name}`, `{zu}` werden eingesetzt. */
  findOne: string;
  findMany: string;
  /** Wenn die gesuchten Wörter zusammen einen Teil bilden, der nicht am Stück steht („hat … gebellt“). */
  findParts: string;
  labels: readonly SentenceLabel[];
}

const span = (labels: readonly SentenceLabel[], what: string): SentenceGroup => ({
  what,
  unit: 'span',
  findOne: 'Welcher Teil des Satzes ist {one}?',
  findMany: 'Welche Wörter gehören {zu}?',
  findParts: 'Welche Wörter gehören {zu}?',
  labels,
});

export const SENTENCE_GROUPS: Readonly<Record<string, SentenceGroup>> = {
  wortart: {
    what: 'Welche Wortart hat das markierte Wort?',
    unit: 'word',
    findOne: 'Welches Wort ist {one}?',
    findMany: 'Welche Wörter sind {many}?',
    findParts: 'Welche Wörter sind zusammen {one}?',
    labels: [
      { code: 'N', name: 'Nomen', one: 'ein Nomen', many: 'Nomen' },
      { code: 'V', name: 'Verb', one: 'ein Verb', many: 'Verben' },
      { code: 'Adj', name: 'Adjektiv', one: 'ein Adjektiv', many: 'Adjektive', clash: ['Adv'] },
      { code: 'Art', name: 'Artikel', one: 'ein Artikel', many: 'Artikel' },
      { code: 'Pron', name: 'Pronomen', one: 'ein Pronomen', many: 'Pronomen' },
      { code: 'Präp', name: 'Präposition', one: 'eine Präposition', many: 'Präpositionen' },
      { code: 'Konj', name: 'Konjunktion', one: 'eine Konjunktion', many: 'Konjunktionen' },
      { code: 'Adv', name: 'Adverb', one: 'ein Adverb', many: 'Adverbien', clash: ['Adj'] },
      { code: 'Num', name: 'Numerale', one: 'ein Numerale', many: 'Numeralien', clash: ['Adj', 'Pron', 'Art'], rare: true },
      { code: 'Interj', name: 'Interjektion', one: 'eine Interjektion', many: 'Interjektionen', rare: true },
      { code: 'Ptk', name: 'Partikel', one: 'eine Partikel', many: 'Partikeln', clash: ['Adv', 'Interj'], rare: true },
      { code: 'Subj', name: 'Subjunktion (unterordnende Konjunktion)', one: 'eine Subjunktion', many: 'Subjunktionen', parent: 'Konj', rare: true },
      { code: 'HV', name: 'Hilfsverb', one: 'ein Hilfsverb', many: 'Hilfsverben', parent: 'V', rare: true },
      { code: 'MV', name: 'Modalverb', one: 'ein Modalverb', many: 'Modalverben', parent: 'V', rare: true },
      { code: 'PersPron', name: 'Personalpronomen', one: 'ein Personalpronomen', many: 'Personalpronomen', parent: 'Pron', rare: true },
      { code: 'PossPron', name: 'Possessivpronomen', one: 'ein Possessivpronomen', many: 'Possessivpronomen', parent: 'Pron', clash: ['Art'], rare: true },
      { code: 'DemPron', name: 'Demonstrativpronomen', one: 'ein Demonstrativpronomen', many: 'Demonstrativpronomen', parent: 'Pron', clash: ['Art'], rare: true },
      { code: 'RelPron', name: 'Relativpronomen', one: 'ein Relativpronomen', many: 'Relativpronomen', parent: 'Pron', rare: true },
      { code: 'ReflPron', name: 'Reflexivpronomen', one: 'ein Reflexivpronomen', many: 'Reflexivpronomen', parent: 'Pron', rare: true },
      { code: 'IntPron', name: 'Interrogativpronomen', one: 'ein Interrogativpronomen', many: 'Interrogativpronomen', parent: 'Pron', rare: true },
      { code: 'IndefPron', name: 'Indefinitpronomen', one: 'ein Indefinitpronomen', many: 'Indefinitpronomen', parent: 'Pron', clash: ['Num'], rare: true },
    ],
  },
  satzglied: span(
    [
      { code: 'S', name: 'Subjekt', one: 'das Subjekt' },
      { code: 'P', name: 'Prädikat', one: 'das Prädikat' },
      { code: 'O', name: 'Objekt', one: 'das Objekt', rare: true },
      { code: 'AO', name: 'Akkusativobjekt', one: 'das Akkusativobjekt', parent: 'O' },
      { code: 'DO', name: 'Dativobjekt', one: 'das Dativobjekt', parent: 'O' },
      { code: 'GO', name: 'Genitivobjekt', one: 'das Genitivobjekt', parent: 'O' },
      { code: 'PO', name: 'Präpositionalobjekt', one: 'das Präpositionalobjekt', parent: 'O' },
      { code: 'Adverbiale', name: 'Adverbiale', one: 'das Adverbiale', rare: true },
      { code: 'AdvZ', name: 'Adverbiale der Zeit', one: 'das Adverbiale der Zeit', parent: 'Adverbiale' },
      { code: 'AdvO', name: 'Adverbiale des Ortes', one: 'das Adverbiale des Ortes', parent: 'Adverbiale' },
      { code: 'AdvA', name: 'Adverbiale der Art und Weise', one: 'das Adverbiale der Art und Weise', parent: 'Adverbiale' },
      { code: 'AdvG', name: 'Adverbiale des Grundes', one: 'das Adverbiale des Grundes', parent: 'Adverbiale' },
      { code: 'Attr', name: 'Attribut', one: 'ein Attribut' },
      { code: 'PN', name: 'Prädikativ (Prädikatsnomen)', one: 'das Prädikativ', clash: ['P'], rare: true },
      { code: 'Präd', name: 'Prädikativum', one: 'das Prädikativum', clash: ['AdvA', 'Attr', 'PN'], rare: true },
    ],
    'Was ist der markierte Teil im Satz?',
  ),
  kasus: {
    what: 'In welchem Kasus steht die markierte Stelle?',
    unit: 'word',
    findOne: 'Was steht im {name}?',
    findMany: 'Welche Wörter stehen im {name}?',
    findParts: 'Welche Wörter stehen im {name}?',
    labels: [
      { code: 'Nom', name: 'Nominativ' },
      { code: 'Gen', name: 'Genitiv' },
      { code: 'Dat', name: 'Dativ' },
      { code: 'Akk', name: 'Akkusativ' },
      { code: 'Abl', name: 'Ablativ', rare: true },
      { code: 'Vok', name: 'Vokativ', rare: true },
      { code: 'Lok', name: 'Lokativ', rare: true },
    ],
  },
  tempus: {
    what: 'In welchem Tempus steht die markierte Verbform?',
    unit: 'word',
    findOne: 'Welche Verbform steht im {name}?',
    findMany: 'Welche Verbformen stehen im {name}?',
    findParts: 'Welche Wörter bilden zusammen die Verbform im {name}?',
    labels: [
      { code: 'Präs', name: 'Präsens' },
      { code: 'Prät', name: 'Präteritum', clash: ['Impf'] },
      { code: 'Perf', name: 'Perfekt' },
      { code: 'Plusq', name: 'Plusquamperfekt' },
      { code: 'Fut1', name: 'Futur I' },
      { code: 'Fut2', name: 'Futur II' },
      { code: 'Impf', name: 'Imperfekt', clash: ['Prät'], rare: true },
    ],
  },
  tense: {
    what: 'In welcher englischen Zeitform steht die markierte Verbform?',
    unit: 'word',
    findOne: 'Welche Verbform steht im {name}?',
    findMany: 'Welche Verbformen stehen im {name}?',
    findParts: 'Welche Wörter bilden zusammen die Verbform im {name}?',
    labels: [
      { code: 'SPres', name: 'simple present' },
      { code: 'PresProg', name: 'present progressive' },
      { code: 'SPast', name: 'simple past' },
      { code: 'PastProg', name: 'past progressive' },
      { code: 'PresPerf', name: 'present perfect' },
      { code: 'PastPerf', name: 'past perfect' },
      { code: 'WillFut', name: 'will-future' },
      { code: 'GoingTo', name: 'going to-future' },
    ],
  },
  fonction: span(
    [
      { code: 'Suj', name: 'sujet (Subjekt)', one: 'das sujet' },
      { code: 'Vb', name: 'verbe (Prädikat)', one: 'das verbe' },
      { code: 'COD', name: 'complément d’objet direct (COD)', one: 'das complément d’objet direct (COD)' },
      { code: 'COI', name: 'complément d’objet indirect (COI)', one: 'das complément d’objet indirect (COI)' },
      { code: 'CCT', name: 'complément circonstanciel de temps', one: 'das complément circonstanciel de temps' },
      { code: 'CCL', name: 'complément circonstanciel de lieu', one: 'das complément circonstanciel de lieu' },
    ],
    'Welche Funktion hat der markierte Teil?',
  ),
  konstruktion: span(
    [
      { code: 'AcI', name: 'AcI', one: 'der AcI' },
      { code: 'NcI', name: 'NcI', one: 'der NcI', rare: true },
      { code: 'PC', name: 'Participium coniunctum', one: 'das Participium coniunctum' },
      { code: 'AblAbs', name: 'Ablativus absolutus', one: 'der Ablativus absolutus' },
      { code: 'nd', name: 'nd-Konstruktion (Gerundium oder Gerundivum)', one: 'die nd-Konstruktion' },
      { code: 'RelS', name: 'Relativsatz', one: 'der Relativsatz' },
      { code: 'KonjS', name: 'Konjunktionalsatz (Subjunktionalsatz)', one: 'der Konjunktionalsatz' },
    ],
    'Welche Konstruktion ist markiert?',
  ),
  satzart: span(
    [
      { code: 'HS', name: 'Hauptsatz', one: 'der Hauptsatz' },
      { code: 'NS', name: 'Nebensatz', one: 'der Nebensatz', rare: true },
      { code: 'RS', name: 'Relativsatz (Attributsatz)', one: 'der Relativsatz', parent: 'NS' },
      { code: 'SS', name: 'Subjektsatz', one: 'der Subjektsatz', parent: 'NS' },
      { code: 'OS', name: 'Objektsatz', one: 'der Objektsatz', parent: 'NS' },
      { code: 'AS', name: 'Adverbialsatz', one: 'der Adverbialsatz', parent: 'NS' },
      { code: 'InfG', name: 'Infinitivgruppe', one: 'die Infinitivgruppe', clash: ['SS', 'OS', 'AS', 'RS'], rare: true },
    ],
    'Welche Art von Satz oder Teilsatz ist markiert?',
  ),
  feld: span(
    [
      { code: 'VF', name: 'Vorfeld', one: 'das Vorfeld' },
      { code: 'LSK', name: 'linke Satzklammer', one: 'die linke Satzklammer' },
      { code: 'MF', name: 'Mittelfeld', one: 'das Mittelfeld' },
      { code: 'RSK', name: 'rechte Satzklammer', one: 'die rechte Satzklammer' },
      { code: 'NF', name: 'Nachfeld', one: 'das Nachfeld' },
    ],
    'Welches Feld des Satzes ist markiert?',
  ),
  stilmittel: {
    what: 'Welches Stilmittel ist markiert?',
    unit: 'span',
    findOne: 'An welcher Stelle steht das Stilmittel {name}?',
    findMany: 'Welche Wörter gehören zum Stilmittel {name}?',
    findParts: 'Welche Wörter gehören zum Stilmittel {name}?',
    labels: [
      { code: 'Allit', name: 'Alliteration' },
      { code: 'Anap', name: 'Anapher' },
      { code: 'Metaph', name: 'Metapher', clash: ['Pers'] },
      { code: 'Vergl', name: 'Vergleich' },
      { code: 'Pers', name: 'Personifikation', clash: ['Metaph'] },
      { code: 'Hyp', name: 'Hyperbel' },
      { code: 'Ellip', name: 'Ellipse' },
      { code: 'Antith', name: 'Antithese' },
      { code: 'Parall', name: 'Parallelismus', clash: ['Anap', 'Antith'] },
      { code: 'Chias', name: 'Chiasmus', clash: ['Antith'] },
      { code: 'Hyperb', name: 'Hyperbaton' },
      { code: 'Trik', name: 'Trikolon', clash: ['Parall', 'Klimax', 'Asyn', 'Anap'], rare: true },
      { code: 'Klimax', name: 'Klimax', clash: ['Trik', 'Asyn'], rare: true },
      { code: 'Asyn', name: 'Asyndeton', clash: ['Trik', 'Klimax', 'Ellip'], rare: true },
      { code: 'Polys', name: 'Polysyndeton', rare: true },
      { code: 'Oxym', name: 'Oxymoron', clash: ['Antith'], rare: true },
      { code: 'RhetF', name: 'rhetorische Frage', rare: true },
      { code: 'Euph', name: 'Euphemismus', rare: true },
      { code: 'Neol', name: 'Neologismus', rare: true },
      { code: 'Lit', name: 'Litotes', rare: true },
      { code: 'Onom', name: 'Onomatopoesie (Lautmalerei)', rare: true },
      { code: 'Symb', name: 'Symbol', clash: ['Metaph'], rare: true },
    ],
  },
};

/** Gruppe für Notizen mit eigenen Kennungen (`Aufgabe` = `frei` oder `frei: Eigene Frage?`). */
export const FREE_GROUP: SentenceGroup = {
  what: 'Was ist hier markiert?',
  unit: 'span',
  findOne: 'Welcher Teil des Satzes ist gesucht: {name}?',
  findMany: 'Welche Wörter sind gesucht: {name}?',
  findParts: 'Welche Wörter sind gesucht: {name}?',
  labels: [],
};

/** Aufgaben ohne Kennungen. */
export const PLACE_TASKS = ['komma', 'ordnen'] as const;
/** Alle Werte des Feldes „Aufgabe“ (`frei` auch mit eigener Frage nach einem Doppelpunkt). */
export const SENTENCE_TASKS: readonly string[] = [...Object.keys(SENTENCE_GROUPS), 'frei', ...PLACE_TASKS];

/** Kennung wie in der Auszeichnung, ohne Leerzeichen (wird Teil der Fragenkennung). */
export const LABEL_CODE = /^[\p{L}\p{N}][\p{L}\p{N}.-]{0,15}$/u;

/** „das Subjekt“ → „zum Subjekt“, „die Infinitivgruppe“ → „zur Infinitivgruppe“, „ein Attribut“ → „zu einem Attribut“. */
export function withZu(one: string): string {
  const m = /^(der|das|die|ein|eine)\s+(.*)$/.exec(one);
  if (!m) return `hierzu: ${one}`;
  const lead = { der: 'zum', das: 'zum', die: 'zur', ein: 'zu einem', eine: 'zu einer' }[m[1] as 'der'];
  // Die rechte/linke Satzklammer: Beiwort im Dativ
  return `${lead} ${m[2]!.replace(/^(linke|rechte) /, '$1n ')}`;
}

/** Sind zwei Kennungen verwandt (Ober- und Unterbegriff) oder überschneiden sie sich? Dann stehen sie nie gegeneinander zur Wahl. */
export function labelsOverlap(a: SentenceLabel, b: SentenceLabel): boolean {
  return a.code === b.code || a.parent === b.code || b.parent === a.code || !!a.clash?.includes(b.code) || !!b.clash?.includes(a.code);
}

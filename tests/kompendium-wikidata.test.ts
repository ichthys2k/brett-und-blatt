import { describe, expect, it } from 'vitest';
// @ts-expect-error JS-Modul ohne eigene .d.ts
import * as musterModule from '../scripts/kompendium/wikidata-muster.mjs';
// @ts-expect-error JS-Modul ohne eigene .d.ts
import * as wikidataModule from '../scripts/kompendium/wikidata.mjs';

/*
 * Offline-Unit-Tests für den Wikidata-Fragengenerator (#1089):
 * Jedes Muster aus `scripts/kompendium/wikidata-muster.mjs` wird mit einer
 * eingefrorenen Beispielantwort ohne Netzzugriff geprüft.
 */

interface SparqlBinding {
  [key: string]: { type: string; value: string } | undefined;
}

interface GeneratedQuestion {
  guid: string;
  patternId: string;
  category: string;
  question: string;
  options: string[];
  info: string;
  source: string;
  image: string;
  level: number;
  difficulty: number;
  tags: string[];
}

interface PatternDef {
  id: string;
  category: string;
  queryKey: string;
  limit: number;
  build: (rows: SparqlBinding[], ctx: { klexSet: Set<string> }) => GeneratedQuestion[];
}

const {
  countryDative,
  ofCountry,
  inCountry,
  difficultyFromLevel,
  normalizeQuestion,
  PATTERNS,
} = musterModule as {
  countryDative: (name: string) => string;
  ofCountry: (name: string) => string;
  inCountry: (name: string) => string;
  difficultyFromLevel: (level: number) => number;
  normalizeQuestion: (text: string) => string;
  PATTERNS: PatternDef[];
};

const { formatQuestionRow, mergeCompendiumFile } = wikidataModule as {
  formatQuestionRow: (q: GeneratedQuestion) => string;
  mergeCompendiumFile: (
    existingText: string,
    category: string,
    generated: GeneratedQuestion[],
    seenQuestions: Set<string>,
  ) => { text: string; keptCount: number; added: GeneratedQuestion[] };
};

const b = (value: string) => ({ type: 'literal', value });
const uri = (qid: string) => ({ type: 'uri', value: `http://www.wikidata.org/entity/${qid}` });

const patternById = (id: string): PatternDef => {
  const found = PATTERNS.find((p) => p.id === id);
  if (!found) throw new Error(`Muster fehlt: ${id}`);
  return found;
};

const COUNTRY_ROWS: SparqlBinding[] = [
  { item: uri('Q142'), itemLabel: b('Frankreich'), dewiki: b('Frankreich'), capital: uri('Q90'), capitalLabel: b('Paris'), capDewiki: b('Paris'), continent: uri('Q46'), continentLabel: b('Europa'), sitelinks: b('410') },
  { item: uri('Q38'), itemLabel: b('Italien'), dewiki: b('Italien'), capital: uri('Q220'), capitalLabel: b('Rom'), capDewiki: b('Rom'), continent: uri('Q46'), continentLabel: b('Europa'), sitelinks: b('395') },
  { item: uri('Q29'), itemLabel: b('Spanien'), dewiki: b('Spanien'), capital: uri('Q2807'), capitalLabel: b('Madrid'), capDewiki: b('Madrid'), continent: uri('Q46'), continentLabel: b('Europa'), sitelinks: b('380') },
  { item: uri('Q39'), itemLabel: b('Schweiz'), dewiki: b('Schweiz'), capital: uri('Q70'), capitalLabel: b('Bern'), capDewiki: b('Bern'), continent: uri('Q46'), continentLabel: b('Europa'), sitelinks: b('350') },
  { item: uri('Q17'), itemLabel: b('Japan'), dewiki: b('Japan'), capital: uri('Q1490'), capitalLabel: b('Tokio'), capDewiki: b('Tokio'), continent: uri('Q48'), continentLabel: b('Asien'), sitelinks: b('420') },
  { item: uri('Q155'), itemLabel: b('Brasilien'), dewiki: b('Brasilien'), capital: uri('Q2844'), capitalLabel: b('Brasília'), capDewiki: b('Brasília'), continent: uri('Q18'), continentLabel: b('Südamerika'), sitelinks: b('390') },
  // Nicht im Klexikon → muss herausgefiltert werden
  { item: uri('Q999999'), itemLabel: b('Fantasieland'), dewiki: b('Fantasieland'), capital: uri('Q999998'), capitalLabel: b('Fantasie'), capDewiki: b('Fantasie'), continent: uri('Q46'), continentLabel: b('Europa'), sitelinks: b('50') },
];

const KLEX_BASE = new Set([
  'Frankreich',
  'Paris',
  'Italien',
  'Rom',
  'Spanien',
  'Madrid',
  'Schweiz',
  'Bern',
  'Japan',
  'Tokio',
  'Brasilien',
  'Bayern',
  'Sachsen',
  'Hessen',
  'Niedersachsen',
  'Nürnberg',
  'Augsburg',
  'Leipzig',
  'Aachen',
  'Wien',
  'Donau',
  'Rhein',
  'Elbe',
  'Seine',
  'Mont Blanc',
  'Mount Everest',
  'Großglockner',
  'Matterhorn',
  'Löwe',
  'Amsel',
  'Axolotl',
  'Ameisen',
  'Gold',
  'Silber',
  'Kupfer',
  'Sauerstoff',
  'Merkur',
  'Venus',
  'Erde',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptun',
  'Alhambra',
  'Angkor Wat',
  'Kolosseum',
  'Taj Mahal',
  'Basketball',
  'Bleistift',
  'Computer',
  'Esperanto',
]);

describe('Wikidata-Muster für das Kompendium (#1089)', () => {
  it('hauptstadt: erzeugt deterministische Fragen mit regionalen Distraktoren und Klexikon-Filter', () => {
    const p = patternById('hauptstadt');
    const first = p.build(COUNTRY_ROWS, { klexSet: KLEX_BASE });
    const second = p.build(COUNTRY_ROWS, { klexSet: KLEX_BASE });
    expect(first).toEqual(second);
    expect(first.some((q) => q.question.includes('Fantasieland'))).toBe(false);
    const ch = first.find((q) => q.guid === 'bub:kompendium:wd-Q39-hauptstadt');
    expect(ch).toBeDefined();
    expect(ch!.guid.length).toBeLessThanOrEqual(40);
    expect(ch!.question).toBe('Wie heißt die Hauptstadt von der Schweiz?');
    expect(ch!.options[0]).toBe('Bern');
    expect(new Set(ch!.options).size).toBe(4);
    expect(ch!.options.slice(1)).not.toContain('Bern');
    expect(ch!.source).toBe('https://klexikon.zum.de/wiki/Schweiz');
    expect(ch!.tags).toContain('quelle::wikidata');
  });

  it('haupt-land: verlangt Klexikon-Artikel für Land und Hauptstadt', () => {
    const p = patternById('haupt-land');
    const list = p.build(COUNTRY_ROWS, { klexSet: KLEX_BASE });
    expect(list.some((q) => q.guid === 'bub:kompendium:wd-Q142-haupt-land')).toBe(true);
    // Brasília ist nicht in KLEX_BASE → muss entfallen
    expect(list.some((q) => q.guid === 'bub:kompendium:wd-Q155-haupt-land')).toBe(false);
    const fr = list.find((q) => q.guid === 'bub:kompendium:wd-Q142-haupt-land')!;
    expect(fr.guid.length).toBeLessThanOrEqual(40);
    expect(fr.question).toBe('Von welchem Land ist Paris die Hauptstadt?');
    expect(fr.options[0]).toBe('Frankreich');
  });

  it('kontinent: schließt transkontinentale Länder aus und nutzt Kontinente als Distraktoren', () => {
    const p = patternById('kontinent');
    const list = p.build(COUNTRY_ROWS, { klexSet: KLEX_BASE });
    // Frankreich ist wegen Überseegebieten ausgeschlossen, Japan und Brasilien sind eindeutig
    expect(list.some((q) => q.guid === 'bub:kompendium:wd-Q142-kontinent')).toBe(false);
    const jp = list.find((q) => q.guid === 'bub:kompendium:wd-Q17-kontinent')!;
    expect(jp.question).toBe('Auf welchem Kontinent liegt Japan?');
    expect(jp.options[0]).toBe('Asien');
    expect(new Set(jp.options).size).toBe(4);
  });

  it('bl-haupt: fragt Landeshauptstädte ab und schließt Stadtstaaten aus', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q980'), itemLabel: b('Bayern'), dewiki: b('Bayern'), capital: uri('Q1726'), capitalLabel: b('München'), sitelinks: b('140') },
      { item: uri('Q1202'), itemLabel: b('Sachsen'), dewiki: b('Sachsen'), capital: uri('Q1731'), capitalLabel: b('Dresden'), sitelinks: b('120') },
      { item: uri('Q1199'), itemLabel: b('Hessen'), dewiki: b('Hessen'), capital: uri('Q1721'), capitalLabel: b('Wiesbaden'), sitelinks: b('115') },
      { item: uri('Q1197'), itemLabel: b('Niedersachsen'), dewiki: b('Niedersachsen'), capital: uri('Q1715'), capitalLabel: b('Hannover'), sitelinks: b('118') },
      { item: uri('Q64'), itemLabel: b('Berlin'), dewiki: b('Berlin'), capital: uri('Q64'), capitalLabel: b('Berlin'), sitelinks: b('250') },
    ];
    const list = patternById('bl-haupt').build(rows, { klexSet: KLEX_BASE });
    expect(list.map((q) => q.options[0])).not.toContain('Berlin');
    const by = list.find((q) => q.guid === 'bub:kompendium:wd-Q980-bl-haupt')!;
    expect(by.guid.length).toBeLessThanOrEqual(40);
    expect(by.options[0]).toBe('München');
    expect(new Set(by.options).size).toBe(4);
  });

  it('stadt-bl: ordnet deutsche Großstädte ihrem Bundesland zu', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q2090'), itemLabel: b('Nürnberg'), dewiki: b('Nürnberg'), state: uri('Q980'), stateLabel: b('Bayern'), sitelinks: b('135') },
      { item: uri('Q2749'), itemLabel: b('Augsburg'), dewiki: b('Augsburg'), state: uri('Q980'), stateLabel: b('Bayern'), sitelinks: b('110') },
      { item: uri('Q2079'), itemLabel: b('Leipzig'), dewiki: b('Leipzig'), state: uri('Q1202'), stateLabel: b('Sachsen'), sitelinks: b('140') },
      { item: uri('Q1017'), itemLabel: b('Aachen'), dewiki: b('Aachen'), state: uri('Q1198'), stateLabel: b('Nordrhein-Westfalen'), sitelinks: b('125') },
      { item: uri('Q1715'), itemLabel: b('Hannover'), dewiki: b('Hannover'), state: uri('Q1197'), stateLabel: b('Niedersachsen'), sitelinks: b('130') },
    ];
    const klex = new Set([...KLEX_BASE, 'Hannover']);
    const list = patternById('stadt-bl').build(rows, { klexSet: klex });
    const nbg = list.find((q) => q.guid === 'bub:kompendium:wd-Q2090-stadt-bl')!;
    expect(nbg.guid.length).toBeLessThanOrEqual(40);
    expect(nbg.question).toBe('In welchem deutschen Bundesland liegt Nürnberg?');
    expect(nbg.options[0]).toBe('Bayern');
    expect(new Set(nbg.options).size).toBe(4);
  });

  it('stadt-fluss: schließt Zusammenfluss-Städte aus und wählt keine zweiten Flüsse als Distraktor', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q1741'), itemLabel: b('Wien'), dewiki: b('Wien'), river: uri('Q1653'), riverLabel: b('Donau'), riverDewiki: b('Donau'), countryLabel: b('Österreich'), sitelinks: b('260') },
      { item: uri('Q90'), itemLabel: b('Paris'), dewiki: b('Paris'), river: uri('Q1471'), riverLabel: b('Seine'), riverDewiki: b('Seine'), countryLabel: b('Frankreich'), sitelinks: b('320') },
      { item: uri('Q1731'), itemLabel: b('Dresden'), dewiki: b('Dresden'), river: uri('Q1644'), riverLabel: b('Elbe'), riverDewiki: b('Elbe'), countryLabel: b('Deutschland'), sitelinks: b('180') },
      { item: uri('Q365'), itemLabel: b('Köln'), dewiki: b('Köln'), river: uri('Q584'), riverLabel: b('Rhein'), riverDewiki: b('Rhein'), countryLabel: b('Deutschland'), sitelinks: b('210') },
      // Mehrdeutige Stadt mit zwei Klexikon-Flüssen → muss entfallen
      { item: uri('Q3104'), itemLabel: b('Koblenz'), dewiki: b('Koblenz'), river: uri('Q584'), riverLabel: b('Rhein'), riverDewiki: b('Rhein'), countryLabel: b('Deutschland'), sitelinks: b('90') },
      { item: uri('Q3104'), itemLabel: b('Koblenz'), dewiki: b('Koblenz'), river: uri('Q1653'), riverLabel: b('Donau'), riverDewiki: b('Donau'), countryLabel: b('Deutschland'), sitelinks: b('90') },
    ];
    const klex = new Set([...KLEX_BASE, 'Dresden', 'Köln', 'Koblenz']);
    const list = patternById('stadt-fluss').build(rows, { klexSet: klex });
    expect(list.some((q) => q.guid === 'bub:kompendium:wd-Q3104-stadt-fluss')).toBe(false);
    const wien = list.find((q) => q.guid === 'bub:kompendium:wd-Q1741-stadt-fluss')!;
    expect(wien.options[0]).toBe('Donau');
    expect(new Set(wien.options).size).toBe(4);
  });

  it('berg: erzeugt Bergfragen mit Höhenangabe in der Erklärung', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q142'), itemLabel: b('Frankreich'), dewiki: b('Frankreich'), peak: uri('Q583'), peakLabel: b('Mont Blanc'), peakDewiki: b('Mont Blanc'), elev: b('4808'), sitelinks: b('140') },
      { item: uri('Q48'), itemLabel: b('Asien'), dewiki: b('Asien'), peak: uri('Q513'), peakLabel: b('Mount Everest'), peakDewiki: b('Mount Everest'), elev: b('8848.86'), sitelinks: b('200') },
      { item: uri('Q40'), itemLabel: b('Österreich'), dewiki: b('Österreich'), peak: uri('Q160602'), peakLabel: b('Großglockner'), peakDewiki: b('Großglockner'), elev: b('3798'), sitelinks: b('90') },
      { item: uri('Q39'), itemLabel: b('Schweiz'), dewiki: b('Schweiz'), peak: uri('Q1378'), peakLabel: b('Matterhorn'), peakDewiki: b('Matterhorn'), elev: b('4478'), sitelinks: b('110') },
    ];
    const list = patternById('berg').build(rows, { klexSet: KLEX_BASE });
    const fr = list.find((q) => q.guid === 'bub:kompendium:wd-Q142-berg')!;
    expect(fr.options[0]).toBe('Mont Blanc');
    expect(fr.info).toContain('4808 Metern');
  });

  it('tierklasse: löst Kladistik-Konflikt Vogel+Reptil zugunsten von Vogel auf', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q140'), itemLabel: b('Löwe'), dewiki: b('Löwe'), group: b('Säugetier'), sitelinks: b('210') },
      { item: uri('Q25234'), itemLabel: b('Amsel'), dewiki: b('Amsel'), group: b('Vogel'), sitelinks: b('129') },
      { item: uri('Q25234'), itemLabel: b('Amsel'), dewiki: b('Amsel'), group: b('Reptil'), sitelinks: b('129') },
      { item: uri('Q170667'), itemLabel: b('Axolotl'), dewiki: b('Axolotl'), group: b('Amphibie'), sitelinks: b('81') },
      { item: uri('Q7386'), itemLabel: b('Ameisen'), dewiki: b('Ameisen'), group: b('Insekt'), sitelinks: b('238') },
    ];
    const list = patternById('tierklasse').build(rows, { klexSet: KLEX_BASE });
    const amsel = list.find((q) => q.guid === 'bub:kompendium:wd-Q25234-tierklasse')!;
    expect(amsel.options[0]).toBe('Vogel');
    expect(amsel.info).toContain('Vögeln');
    expect(new Set(amsel.options).size).toBe(4);
  });

  it('elem-sym und sym-elem: bilden beide Richtungen für Klexikon-Elemente', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q897'), itemLabel: b('Gold'), dewiki: b('Gold'), symbol: b('Au'), num: b('79'), sitelinks: b('250') },
      { item: uri('Q1090'), itemLabel: b('Silber'), dewiki: b('Silber'), symbol: b('Ag'), num: b('47'), sitelinks: b('230') },
      { item: uri('Q753'), itemLabel: b('Kupfer'), dewiki: b('Kupfer'), symbol: b('Cu'), num: b('29'), sitelinks: b('220') },
      { item: uri('Q629'), itemLabel: b('Sauerstoff'), dewiki: b('Sauerstoff'), symbol: b('O'), num: b('8'), sitelinks: b('240') },
    ];
    const es = patternById('elem-sym').build(rows, { klexSet: KLEX_BASE });
    const se = patternById('sym-elem').build(rows, { klexSet: KLEX_BASE });
    expect(es.find((q) => q.guid === 'bub:kompendium:wd-Q897-elem-sym')!.options[0]).toBe('Au');
    expect(se.find((q) => q.guid === 'bub:kompendium:wd-Q897-sym-elem')!.options[0]).toBe('Gold');
  });

  it('planet-pos und mond-planet: erzeugen Sonnensystem-Fragen', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q313'), itemLabel: b('Venus'), dewiki: b('Venus (Planet)'), parent: uri('Q525'), parentLabel: b('Sonne'), sitelinks: b('281') },
      { item: uri('Q2565'), itemLabel: b('Titan'), dewiki: b('Titan (Mond)'), parent: uri('Q193'), parentLabel: b('Saturn'), sitelinks: b('121') },
      { item: uri('Q3169'), itemLabel: b('Ganymed'), dewiki: b('Ganymed (Mond)'), parent: uri('Q319'), parentLabel: b('Jupiter'), sitelinks: b('113') },
    ];
    const po = patternById('planet-pos').build(rows, { klexSet: KLEX_BASE });
    expect(po.find((q) => q.guid === 'bub:kompendium:wd-Q313-planet-pos')!.options[0]).toBe('Venus');
    const mp = patternById('mond-planet').build(rows, { klexSet: KLEX_BASE });
    const titan = mp.find((q) => q.guid === 'bub:kompendium:wd-Q2565-mond-planet')!;
    expect(titan.question).toBe('Welchen Planeten umkreist der Mond Titan?');
    expect(titan.options[0]).toBe('Saturn');
  });

  it('bauwerk: ordnet historische Bauwerke ihrem Land zu', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q47476'), itemLabel: b('Alhambra'), dewiki: b('Alhambra'), country: uri('Q29'), countryLabel: b('Spanien'), continentLabel: b('Europa'), sitelinks: b('96') },
      { item: uri('Q43473'), itemLabel: b('Angkor Wat'), dewiki: b('Angkor Wat'), country: uri('Q424'), countryLabel: b('Kambodscha'), continentLabel: b('Asien'), sitelinks: b('140') },
      { item: uri('Q10285'), itemLabel: b('Kolosseum'), dewiki: b('Kolosseum'), country: uri('Q38'), countryLabel: b('Italien'), continentLabel: b('Europa'), sitelinks: b('160') },
      { item: uri('Q9141'), itemLabel: b('Taj Mahal'), dewiki: b('Taj Mahal'), country: uri('Q668'), countryLabel: b('Indien'), continentLabel: b('Asien'), sitelinks: b('180') },
    ];
    const list = patternById('bauwerk').build(rows, { klexSet: KLEX_BASE });
    const alhambra = list.find((q) => q.guid === 'bub:kompendium:wd-Q47476-bauwerk')!;
    expect(alhambra.options[0]).toBe('Spanien');
    expect(alhambra.category).toBe('geschichte');
  });

  it('erfinder: übernimmt nur eindeutige Erfindungen mit genau einem Erfinder', () => {
    const rows: SparqlBinding[] = [
      { item: uri('Q5372'), itemLabel: b('Basketball'), dewiki: b('Basketball'), inv: uri('Q188962'), invLabel: b('James Naismith'), invDewiki: b('James Naismith'), sitelinks: b('219') },
      { item: uri('Q14674'), itemLabel: b('Bleistift'), dewiki: b('Bleistift'), inv: uri('Q550298'), invLabel: b('Nicolas-Jacques Conté'), invDewiki: b('Nicolas-Jacques Conté'), sitelinks: b('153') },
      { item: uri('Q68'), itemLabel: b('Computer'), dewiki: b('Computer'), inv: uri('Q46633'), invLabel: b('Charles Babbage'), invDewiki: b('Charles Babbage'), sitelinks: b('300') },
      { item: uri('Q143'), itemLabel: b('Esperanto'), dewiki: b('Esperanto'), inv: uri('Q11758'), invLabel: b('Ludwik Lejzer Zamenhof'), invDewiki: b('Ludwik Lejzer Zamenhof'), sitelinks: b('283') },
      // Zwei Erfinder für dieselbe Sache → muss entfallen
      { item: uri('Q12345'), itemLabel: b('Doppelt'), dewiki: b('Doppelt'), inv: uri('Q1'), invLabel: b('Person A'), sitelinks: b('100') },
      { item: uri('Q12345'), itemLabel: b('Doppelt'), dewiki: b('Doppelt'), inv: uri('Q2'), invLabel: b('Person B'), sitelinks: b('100') },
    ];
    const klex = new Set([...KLEX_BASE, 'Doppelt']);
    const list = patternById('erfinder').build(rows, { klexSet: klex });
    expect(list.some((q) => q.guid === 'bub:kompendium:wd-Q12345-erfinder')).toBe(false);
    const bb = list.find((q) => q.guid === 'bub:kompendium:wd-Q5372-erfinder')!;
    expect(bb.options[0]).toBe('James Naismith');
    expect(new Set(bb.options).size).toBe(4);
  });

  it('Hilfsfunktionen: Grammatik, Schwierigkeit und Zusammenführung schützen geprueft-Notizen und verhindern Dubletten', () => {
    expect(countryDative('Schweiz')).toBe('der Schweiz');
    expect(ofCountry('Vereinigtes Königreich')).toBe('vom Vereinigten Königreich');
    expect(inCountry('Vereinigtes Königreich')).toBe('im Vereinigten Königreich');
    expect(difficultyFromLevel(1)).toBe(1);
    expect(difficultyFromLevel(2)).toBe(1);
    expect(difficultyFromLevel(3)).toBe(2);
    expect(difficultyFromLevel(5)).toBe(3);

    const existing = [
      '#separator:tab',
      '#html:true',
      '#notetype:Brett & Blatt: Quizfrage',
      '#deck:Brett & Blatt::Kompendium::Länder & Orte',
      '#columns:guid\tFrage\tRichtig\tFalsch 1\tFalsch 2\tFalsch 3\tErklärung\tQuelle\tBild\tStufe\tSchwierigkeit\tKategorie\tTags',
      '#guid column:1',
      '#tags column:13',
      'bub:wissensrad:1\tWie heißt die Hauptstadt von Frankreich?\tParis\tRom\tMadrid\tBern\tManuell.\thttps://de.wikipedia.org/wiki/Paris\t\t1\t1\torte\tklasse::3 thema::orte::europa quelle::eigen typ::auswahl',
      'bub:kompendium:wd-Q38-hauptstadt\tGeprüfte Frage?\tRom\tParis\tMadrid\tBern\tGeprüft.\thttps://klexikon.zum.de/wiki/Italien\t\t1\t1\torte\tklasse::3 thema::orte::europa quelle::wikidata geprueft typ::auswahl',
      'bub:kompendium:wd-Q99-hauptstadt\tAlte ungeprüfte Frage?\tA\tB\tC\tD\tAlt.\thttps://klexikon.zum.de/wiki/Alt\t\t2\t1\torte\tklasse::3 thema::orte::europa quelle::wikidata typ::auswahl',
    ].join('\n');

    const generated: GeneratedQuestion[] = [
      // Dublette zur manuellen Frage → auslassen
      { guid: 'bub:kompendium:wd-Q142-hauptstadt', patternId: 'hauptstadt', category: 'orte', question: 'Wie heißt die Hauptstadt von Frankreich?', options: ['Paris', 'Rom', 'Madrid', 'Bern'], info: 'Neu', source: 'https://klexikon.zum.de/wiki/Frankreich', image: '', level: 1, difficulty: 1, tags: ['klasse::3', 'thema::orte::europa', 'quelle::wikidata', 'typ::auswahl'] },
      // Gleiche guid wie geprueft-Notiz → nicht überschreiben
      { guid: 'bub:kompendium:wd-Q38-hauptstadt', patternId: 'hauptstadt', category: 'orte', question: 'Neue Version?', options: ['Rom', 'Paris', 'Madrid', 'Bern'], info: 'Neu', source: 'https://klexikon.zum.de/wiki/Italien', image: '', level: 1, difficulty: 1, tags: ['klasse::3', 'thema::orte::europa', 'quelle::wikidata', 'typ::auswahl'] },
      // Wirklich neue Frage → übernehmen
      { guid: 'bub:kompendium:wd-Q29-hauptstadt', patternId: 'hauptstadt', category: 'orte', question: 'Wie heißt die Hauptstadt von Spanien?', options: ['Madrid', 'Paris', 'Rom', 'Bern'], info: 'Madrid liegt in Spanien.', source: 'https://klexikon.zum.de/wiki/Spanien', image: '', level: 1, difficulty: 1, tags: ['klasse::3', 'thema::orte::europa', 'quelle::wikidata', 'typ::auswahl'] },
    ];

    const seen = new Set<string>([normalizeQuestion('Wie heißt die Hauptstadt von Frankreich?')]);
    const merged = mergeCompendiumFile(existing, 'orte', generated, seen);
    expect(merged.keptCount).toBe(2); // manuelle + geprueft; alte ungeprüfte wurde ersetzt
    expect(merged.added).toHaveLength(1);
    expect(merged.added[0]!.guid).toBe('bub:kompendium:wd-Q29-hauptstadt');
    expect(merged.text).toContain('Geprüfte Frage?');
    expect(merged.text).not.toContain('Alte ungeprüfte Frage?');
    expect(merged.text).toContain(formatQuestionRow(generated[2]!));
  });
});

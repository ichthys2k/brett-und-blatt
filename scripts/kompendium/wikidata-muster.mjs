/*
 * Muster-Definitionen und reine Transformationsfunktionen für den Wikidata-Fragengenerator (#1089).
 * Enthält keinerlei Netz- oder Dateisystemzugriffe, damit jedes Muster mit eingefrorenen
 * Beispielantworten deterministisch in Unit-Tests geprüft werden kann.
 */

export const COMPENDIUM_DECKS = {
  orte: 'Brett & Blatt::Kompendium::Länder & Orte',
  geschichte: 'Brett & Blatt::Kompendium::Geschichte',
  natur: 'Brett & Blatt::Kompendium::Natur & Technik',
  kunst: 'Brett & Blatt::Kompendium::Kunst & Sprache',
  sport: 'Brett & Blatt::Kompendium::Sport & Spiel',
  alltag: 'Brett & Blatt::Kompendium::Alltag & Unterhaltung',
};

/** Normalisiert einen Fragetext für den Dublettenabgleich (identisch zu tests/inhalte-anki.test.ts). */
export function normalizeQuestion(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Extrahiert die Q-Nummer aus einer Wikidata-URI (z. B. http://www.wikidata.org/entity/Q142 → Q142). */
export function qidOf(uri) {
  const match = /\/(Q\d+)$/.exec(String(uri ?? ''));
  return match ? match[1] : '';
}

/** Erzeugt die kanonische Klexikon-URL zu einem Artikeltitel. */
export function klexikonUrl(title) {
  return `https://klexikon.zum.de/wiki/${encodeURIComponent(String(title).replace(/ /g, '_'))}`;
}

/** Erzeugt die Wikidata-URL zu einer Q-Nummer. */
export function wikidataUrl(qid) {
  return `https://www.wikidata.org/wiki/${qid}`;
}

/** Entfernt Klammerzusätze wie „(Planet)“ oder „(Stadt)“ am Ende eines Wikipedia-Titels. */
export function stripDisambiguator(label) {
  return String(label ?? '')
    .replace(/\s*\([^)]*\)$/, '')
    .trim();
}

/** Prüft, ob einer der Kandidaten als Artikeltitel im Klexikon-Index vorkommt. */
export function matchKlexikon(klexSet, ...candidates) {
  if (!klexSet) return null;
  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = String(raw).trim();
    if (klexSet.has(trimmed)) return trimmed;
    const stripped = stripDisambiguator(trimmed);
    if (stripped && klexSet.has(stripped)) return stripped;
  }
  return null;
}

/** Prüft, ob ein Label ein echter deutscher Name ist (keine rohe Q-Nummer, nicht leer). */
export function isValidLabel(label) {
  const s = String(label ?? '').trim();
  return s.length > 0 && !/^Q\d+$/.test(s);
}

/** Deterministischer 32-Bit-Hash (FNV-1a) für reproduzierbare Distraktor-Auswahl. */
export function hashString(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Wählt deterministisch `count` Einträge aus `pool` anhand eines Startwertes aus. */
export function deterministicPick(seed, pool, count) {
  const unique = [...new Set(pool)];
  const scored = unique.map((item) => ({
    item,
    score: hashString(`${seed}::${item}`),
  }));
  scored.sort((a, b) => a.score - b.score || a.item.localeCompare(b.item, 'de'));
  return scored.slice(0, count).map((entry) => entry.item);
}

/**
 * Antwortlänge (#1102): Ist die richtige Antwort länger als jede falsche, ersetzt der Helfer die kürzeste
 * falsche Antwort durch eine aus `pool`, die mindestens so lang ist wie die richtige (deterministisch über `seed`).
 * Gibt der Pool nichts Passendes her, bleibt alles, wie es ist. Die falsche Antwort muss weiterhin eindeutig
 * falsch sein; dafür ist der Aufrufer zuständig (der Pool enthält nur Antworten, die nie richtig sein können).
 */
export function balanceWrongByLength(seed, correct, wrong, pool) {
  const longestWrong = Math.max(...wrong.map((w) => w.length));
  if (correct.length <= longestWrong) return wrong;
  const taken = new Set([correct, ...wrong]);
  const candidates = [...new Set(pool)].filter((c) => !taken.has(c) && c.length >= correct.length);
  if (candidates.length === 0) return wrong;
  const [replacement] = deterministicPick(`${seed}:laenge`, candidates, 1);
  const shortest = wrong.reduce((best, w, i) => (w.length < wrong[best].length ? i : best), 0);
  return wrong.map((w, i) => (i === shortest ? replacement : w));
}

/** Leitet die Schwierigkeit (1–3) aus der Stufe (1–5) ab: 1–2 → 1, 3 → 2, 4–5 → 3. */
export function difficultyFromLevel(level) {
  if (level <= 2) return 1;
  if (level === 3) return 2;
  return 3;
}

/** Leitet Stufe (1–5) aus der Anzahl der Wikipedia-Sitelinks und optionalen Schwellen ab. */
export function levelFromSitelinks(sitelinks, thresholds = [260, 190, 130, 80]) {
  const n = Number(sitelinks) || 0;
  if (n >= thresholds[0]) return 1;
  if (n >= thresholds[1]) return 2;
  if (n >= thresholds[2]) return 3;
  if (n >= thresholds[3]) return 4;
  return 5;
}

/** Leitet eine sinnvolle Einstiegs-Klassenstufe (3–7) aus der Stufe und einer Basis ab. */
export function gradeFromLevel(level, baseGrade = 3) {
  const raw = baseGrade + Math.max(0, level - 1);
  return Math.max(3, Math.min(7, raw));
}

/** Deutsche Ländernamen mit Artikel im Dativ („von …“ / „in …“). */
const COUNTRY_DATIVE = {
  Schweiz: 'der Schweiz',
  Türkei: 'der Türkei',
  Ukraine: 'der Ukraine',
  Slowakei: 'der Slowakei',
  Niederlande: 'den Niederlanden',
  'Vereinigte Staaten': 'den Vereinigten Staaten',
  USA: 'den USA',
  'Vereinigtes Königreich': 'dem Vereinigten Königreich',
  Vatikanstadt: 'der Vatikanstadt',
  Philippinen: 'den Philippinen',
  Mongolei: 'der Mongolei',
  'Dominikanische Republik': 'der Dominikanischen Republik',
  'Tschechische Republik': 'der Tschechischen Republik',
  'Vereinigte Arabische Emirate': 'den Vereinigten Arabischen Emiraten',
  'Demokratische Republik Kongo': 'der Demokratischen Republik Kongo',
  'Republik Kongo': 'der Republik Kongo',
  Elfenbeinküste: 'der Elfenbeinküste',
  'Zentralafrikanische Republik': 'der Zentralafrikanischen Republik',
  Malediven: 'den Malediven',
  Bahamas: 'den Bahamas',
  Seychellen: 'den Seychellen',
  Komoren: 'den Komoren',
  Marshallinseln: 'den Marshallinseln',
  Salomonen: 'den Salomonen',
  Irak: 'dem Irak',
  Iran: 'dem Iran',
  Sudan: 'dem Sudan',
  Südsudan: 'dem Südsudan',
  Jemen: 'dem Jemen',
  Libanon: 'dem Libanon',
  Senegal: 'dem Senegal',
  Tschad: 'dem Tschad',
  Niger: 'dem Niger',
  Oman: 'dem Oman',
  Moldau: 'der Republik Moldau',
};

export function countryDative(name) {
  return COUNTRY_DATIVE[name] ?? name;
}

/** „von <Land>“ mit sauberer Verschmelzung („vom Vereinigten Königreich“ statt „von dem …“). */
export function ofCountry(name) {
  const dat = countryDative(name);
  if (dat.startsWith('dem ')) return `vom ${dat.slice(4)}`;
  return `von ${dat}`;
}

/** „in <Land>“ mit sauberer Verschmelzung („im Vereinigten Königreich“ statt „in dem …“). */
export function inCountry(name) {
  const dat = countryDative(name);
  if (dat.startsWith('dem ')) return `im ${dat.slice(4)}`;
  return `in ${dat}`;
}

/** Normalisiert Kontinentnamen auf die sechs im Schulunterricht üblichen Kontinente. */
export function normalizeContinent(label) {
  const s = String(label ?? '').trim();
  if (s === 'Europa') return 'Europa';
  if (s === 'Asien') return 'Asien';
  if (s === 'Afrika') return 'Afrika';
  if (s === 'Nordamerika') return 'Nordamerika';
  if (s === 'Südamerika') return 'Südamerika';
  if (s === 'Ozeanien' || s === 'Australien' || s === 'Australien und Ozeanien') return 'Australien und Ozeanien';
  return null;
}

const ALL_CONTINENTS = ['Afrika', 'Asien', 'Europa', 'Nordamerika', 'Südamerika', 'Australien und Ozeanien'];

/** Bekannte transkontinentale oder mehrdeutige Länder für das Kontinent-Muster ausschließen. */
const TRANSCONTINENTAL_COUNTRIES = new Set([
  'Russland',
  'Türkei',
  'Ägypten',
  'Kasachstan',
  'Indonesien',
  'Aserbaidschan',
  'Georgien',
  'Armenien',
  'Zypern',
  'Panama',
  'Frankreich',
  'Spanien',
  'Portugal',
  'Niederlande',
  'Dänemark',
  'Vereinigtes Königreich',
  'Vereinigte Staaten',
  'Königreich der Niederlande',
]);

/** Länder, die mehrere Hauptstädte, Sonderstatus oder bereits eine manuelle Genitiv-Frage haben. */
const MULTI_CAPITAL_COUNTRIES = new Set([
  'Südafrika',
  'Bolivien',
  'Eswatini',
  'Sri Lanka',
  'Elfenbeinküste',
  'Tansania',
  'Benin',
  'Malaysia',
  'Königreich der Niederlande',
  'Niederlande',
  'Israel',
  'Palästina',
  'Westliche Sahara',
]);

/** Bereits manuell als Genitiv-Frage in content/kompendium/orte.txt vorhandene Hauptstädte. */
const MANUAL_CAPITAL_COUNTRIES = new Set(['Österreich', 'Australien', 'Kanada']);

/** Einheitlicher Hilfsbau einer Kompendium-Frage. */
function makeQuestion({
  qid,
  patternId,
  category,
  question,
  correct,
  wrong,
  info,
  source,
  level,
  grade,
  topicTag,
  subjectTag,
  pool,
}) {
  if (pool && Array.isArray(wrong) && wrong.length === 3 && correct) wrong = balanceWrongByLength(`${qid}:${patternId}`, String(correct).trim(), wrong, pool);
  if (!qid || !question || !correct || !Array.isArray(wrong) || wrong.length !== 3) return null;
  const options = [correct, ...wrong].map((o) => String(o).trim());
  if (options.some((o) => !o) || new Set(options).size !== 4) return null;
  // Verhindern, dass die richtige Antwort schon wörtlich in der Frage steht (z. B. „Frankfurt am Main“ → „Main“)
  const qNorm = ` ${normalizeQuestion(question)} `;
  const cNorm = normalizeQuestion(options[0]);
  if (cNorm.length >= 3 && qNorm.includes(` ${cNorm} `)) return null;
  const guid = `bub:kompendium:wd-${qid}-${patternId}`;
  if (guid.length > 40) return null;
  const tags = [`klasse::${grade}`, `thema::${category}::${topicTag}`];
  if (subjectTag) tags.push(`fach::${subjectTag}`);
  tags.push('quelle::wikidata', 'typ::auswahl');
  return {
    guid,
    patternId,
    category,
    question: question.trim(),
    options,
    info: info.trim(),
    source,
    image: '',
    level,
    difficulty: difficultyFromLevel(level),
    tags,
  };
}

/** Hilfsfunktion zum Auslesen eines SPARQL-Bindings. */
const val = (row, key) => row?.[key]?.value ?? '';

// ---------------------------------------------------------------- SPARQL-Abfragen

export const QUERIES = {
  laender: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?capital ?capitalLabel ?capDewiki ?continent ?continentLabel ?sitelinks WHERE {
  ?item wdt:P31 wd:Q3624078 .
  ?item p:P36 ?capStmt .
  ?capStmt ps:P36 ?capital .
  FILTER NOT EXISTS { ?capStmt pq:P582 ?end . }
  ?item wdt:P30 ?continent .
  ?item wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  OPTIONAL { ?s2 schema:about ?capital ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?capDewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  bundeslaender: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?capital ?capitalLabel ?sitelinks WHERE {
  ?item wdt:P31 wd:Q1221156 .
  ?item wdt:P36 ?capital .
  ?item wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  deStaedte: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?state ?stateLabel ?sitelinks WHERE {
  VALUES ?cls { wd:Q1549591 wd:Q22865 }
  ?item wdt:P31 ?cls .
  ?item wdt:P17 wd:Q183 .
  ?item (wdt:P131|wdt:P131/wdt:P131|wdt:P131/wdt:P131/wdt:P131) ?state .
  ?state wdt:P31 wd:Q1221156 .
  ?item wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  stadtFluss: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?river ?riverLabel ?riverDewiki ?countryLabel ?sitelinks WHERE {
  VALUES ?cls { wd:Q5119 wd:Q1549591 }
  ?item wdt:P31 ?cls .
  ?item wdt:P17 ?country .
  ?country wdt:P31 wd:Q3624078 .
  ?country wdt:P30 wd:Q46 .
  ?item wdt:P206 ?river .
  ?river wdt:P31 wd:Q4022 .
  ?river wikibase:sitelinks ?riverSitelinks .
  FILTER(?riverSitelinks >= 40)
  ?item wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= 45)
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  OPTIONAL { ?s2 schema:about ?river ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?riverDewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  hoechsteBerge: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?peak ?peakLabel ?peakDewiki ?elev ?sitelinks WHERE {
  { ?item wdt:P31 wd:Q3624078 } UNION { ?item wdt:P31 wd:Q5107 }
  ?item wdt:P610 ?peak .
  ?peak wdt:P2044 ?elev .
  ?peak wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= 25)
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  OPTIONAL { ?s2 schema:about ?peak ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?peakDewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  tiereKlexikon: {
    type: 'klexikon-batch',
    batchSize: 300,
    sparql: (valuesClause) => `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?group ?sitelinks WHERE {
  VALUES ?dewiki { ${valuesClause} }
  ?s schema:name ?dewiki ; schema:isPartOf <https://de.wikipedia.org/> ; schema:about ?item .
  ?item wdt:P31 wd:Q16521 .
  VALUES (?taxon ?group) {
    (wd:Q7377 "Säugetier")
    (wd:Q5113 "Vogel")
    (wd:Q10811 "Reptil")
    (wd:Q10908 "Amphibie")
    (wd:Q1390 "Insekt")
    (wd:Q127282 "Fisch")
    (wd:Q25371 "Fisch")
  }
  ?item wdt:P171+ ?taxon .
  ?item wikibase:sitelinks ?sitelinks .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  elemente: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?symbol ?num ?sitelinks WHERE {
  ?item wdt:P31 wd:Q11344 .
  ?item wdt:P246 ?symbol .
  ?item wdt:P1086 ?num .
  ?item wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  sonnensystem: {
    type: 'direct',
    sparql: `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?parent ?parentLabel ?sitelinks WHERE {
  VALUES ?parent { wd:Q525 wd:Q308 wd:Q313 wd:Q2 wd:Q111 wd:Q319 wd:Q193 wd:Q324 wd:Q332 }
  {
    VALUES ?pCls { wd:Q3504248 wd:Q30014 }
    ?item wdt:P31 ?pCls . ?item wdt:P397 ?parent .
  } UNION {
    ?item wdt:P31/wdt:P279* wd:Q2537 . ?item wdt:P397 ?parent .
    ?item wikibase:sitelinks ?sl . FILTER(?sl >= 65)
  }
  ?item wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?s1 schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?dewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  bauwerkeKlexikon: {
    type: 'klexikon-batch',
    batchSize: 600,
    sparql: (valuesClause) => `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?country ?countryLabel ?continentLabel ?sitelinks WHERE {
  VALUES ?dewiki { ${valuesClause} }
  ?s schema:name ?dewiki ; schema:isPartOf <https://de.wikipedia.org/> ; schema:about ?item .
  VALUES ?cls { wd:Q23413 wd:Q4989906 wd:Q839954 wd:Q2977 wd:Q16560 wd:Q12280 wd:Q12518 wd:Q32815 wd:Q44539 wd:Q16970 wd:Q570116 wd:Q41176 wd:Q33506 }
  ?item wdt:P31 ?cls .
  ?item wdt:P17 ?country .
  ?country wdt:P30 ?continent .
  ?item wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= 25)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },

  erfinderKlexikon: {
    type: 'klexikon-batch',
    batchSize: 600,
    sparql: (valuesClause) => `
SELECT DISTINCT ?item ?itemLabel ?dewiki ?inv ?invLabel ?invDewiki ?sitelinks WHERE {
  VALUES ?dewiki { ${valuesClause} }
  ?s schema:name ?dewiki ; schema:isPartOf <https://de.wikipedia.org/> ; schema:about ?item .
  ?item wdt:P61 ?inv .
  ?inv wdt:P31 wd:Q5 .
  FILTER NOT EXISTS { ?item wdt:P31 wd:Q3624078 }
  FILTER NOT EXISTS { ?item wdt:P31 wd:Q5107 }
  FILTER NOT EXISTS { ?item wdt:P31 wd:Q11344 }
  ?item wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= 35)
  OPTIONAL { ?s2 schema:about ?inv ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?invDewiki . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
}`,
  },
};

// ---------------------------------------------------------------- Hilfsfunktionen für Datengruppen

/** Bereitet Länder-Datensätze sauber auf (eindeutige Hauptstadt, Kontinente, Klexikon-Treffer). */
function groupCountries(rows, klexSet) {
  const byQid = new Map();
  for (const row of rows) {
    const qid = qidOf(val(row, 'item'));
    const name = val(row, 'itemLabel');
    const capital = val(row, 'capitalLabel');
    const cont = normalizeContinent(val(row, 'continentLabel'));
    if (!qid || !isValidLabel(name) || !isValidLabel(capital)) continue;
    let entry = byQid.get(qid);
    if (!entry) {
      entry = {
        qid,
        name,
        dewiki: val(row, 'dewiki'),
        capitals: new Map(),
        continents: new Set(),
        sitelinks: Number(val(row, 'sitelinks')) || 0,
      };
      byQid.set(qid, entry);
    }
    entry.capitals.set(capital, val(row, 'capDewiki'));
    if (cont) entry.continents.add(cont);
    entry.sitelinks = Math.max(entry.sitelinks, Number(val(row, 'sitelinks')) || 0);
  }
  const list = [];
  for (const entry of byQid.values()) {
    const countryKlex = matchKlexikon(klexSet, entry.name, entry.dewiki);
    const capitals = [...entry.capitals.entries()];
    const singleCapital = capitals.length === 1 ? capitals[0][0] : null;
    const capitalDewiki = capitals.length === 1 ? capitals[0][1] : '';
    const capitalKlex = singleCapital ? matchKlexikon(klexSet, singleCapital, capitalDewiki) : null;
    const continents = [...entry.continents];
    const primaryContinent = continents.includes('Europa') ? 'Europa' : continents[0] ?? null;
    list.push({
      ...entry,
      countryKlex,
      singleCapital,
      capitalKlex,
      continents,
      primaryContinent,
    });
  }
  // Europa zuerst, dann nach Bekanntheit (Sitelinks) absteigend, deterministisch per Q-Nummer
  list.sort((a, b) => {
    const euDiff = (b.primaryContinent === 'Europa' ? 1 : 0) - (a.primaryContinent === 'Europa' ? 1 : 0);
    if (euDiff !== 0) return euDiff;
    if (b.sitelinks !== a.sitelinks) return b.sitelinks - a.sitelinks;
    return a.qid.localeCompare(b.qid);
  });
  return list;
}

// ---------------------------------------------------------------- Muster-Definitionen

const ANIMAL_PLURAL = {
  Säugetier: 'Säugetieren',
  Vogel: 'Vögeln',
  Reptil: 'Reptilien',
  Amphibie: 'Amphibien',
  Fisch: 'Fischen',
  Insekt: 'Insekten',
};

const ANIMAL_GROUPS = ['Säugetier', 'Vogel', 'Reptil', 'Amphibie', 'Fisch', 'Insekt'];

/** Tiergruppen, die nie die richtige Antwort sind, aber als längere falsche Antwort taugen (#1102). */
export const ANIMAL_EXTRA_GROUPS = ['Spinnentier', 'Krebstier', 'Weichtier'];

const EXCLUDED_ANIMAL_TITLES = new Set([
  'Säugetiere',
  'Vögel',
  'Reptilien',
  'Amphibien',
  'Fische',
  'Insekten',
  'Wirbeltiere',
  'Tiere',
  'Mensch',
  'Menschen',
  'Homo sapiens',
  'Dinosaurier',
  'Urzeitkrebse',
  'Knorpelfische',
  'Knochenfische',
  'Singvögel',
  'Greifvögel',
  'Raubtiere',
  'Nagetiere',
  'Primaten',
  'Paarhufer',
  'Unpaarhufer',
  'Beuteltiere',
  'Meeressäuger',
  'Wale',
  'Schlangen',
  'Echsen',
  'Krokodile',
  'Schildkröten',
  'Käfer',
  'Schmetterlinge',
  'Hautflügler',
  'Zweiflügler',
  'Spinnentiere',
]);

const SOLAR_PLANETS = [
  { qid: 'Q308', name: 'Merkur', order: 1, ordWord: 'erster', info: 'Merkur ist der innerste und kleinste Planet unseres Sonnensystems.' },
  { qid: 'Q313', name: 'Venus', order: 2, ordWord: 'zweiter', info: 'Die Venus ist der zweite Planet von der Sonne aus und leuchtet oft als heller Morgen- oder Abendstern.' },
  { qid: 'Q2', name: 'Erde', order: 3, ordWord: 'dritter', info: 'Unsere Erde kreist als dritter Planet um die Sonne, zwischen Venus und Mars.' },
  { qid: 'Q111', name: 'Mars', order: 4, ordWord: 'vierter', info: 'Der Mars ist der vierte Planet von der Sonne aus und wird wegen seines eisenhaltigen Staubs auch der Rote Planet genannt.' },
  { qid: 'Q319', name: 'Jupiter', order: 5, ordWord: 'fünfter', info: 'Jupiter ist der fünfte Planet von der Sonne aus und der größte Planet im Sonnensystem.' },
  { qid: 'Q193', name: 'Saturn', order: 6, ordWord: 'sechster', info: 'Saturn ist der sechste Planet von der Sonne aus und bekannt für sein großes Ringsystem.' },
  { qid: 'Q324', name: 'Uranus', order: 7, ordWord: 'siebter', info: 'Uranus ist der siebte Planet von der Sonne aus und ein Eisriese.' },
  { qid: 'Q332', name: 'Neptun', order: 8, ordWord: 'achter', info: 'Neptun ist der achte und äußerste Planet unseres Sonnensystems.' },
];

const EXCLUDED_INVENTION_TITLES = new Set([
  'Apartheid',
  'Bikini',
  'Alkohol',
  'Tabak',
  'Atombombe',
  'Wasserstoffbombe',
  'Maschinengewehr',
  'Guillotine',
  'Dynamit',
  'Europa',
  'Relativitätstheorie',
  'Penicillin',
  'Röntgenstrahlung',
  'Buchdruck',
  'Amerika',
  'Australien',
  'Brasilien',
  'Neuseeland',
  'Grönland',
  'Antarktis',
  'Beschleunigung',
  'Geschwindigkeit',
  'Atoll',
  'Fingerabdruck',
  'Jungsteinzeit',
  'Altsteinzeit',
  'Steinzeit',
  'Bronzezeit',
  'Eisenzeit',
  'Mittelalter',
]);

const EXCLUDED_LANDMARK_TITLES = new Set([
  'Vatikanstadt',
  'Brasília',
  'Valletta',
  'Neusiedler See',
  'Baikalsee',
  'Berlin',
  'Rom',
  'Paris',
  'London',
  'Wien',
  'London Eye',
]);

export const PATTERNS = [
  // 1. Hauptstadt eines Landes
  {
    id: 'hauptstadt',
    category: 'orte',
    queryKey: 'laender',
    limit: 65,
    build(rows, { klexSet }) {
      const countries = groupCountries(rows, klexSet).filter(
        (c) =>
          c.countryKlex &&
          c.singleCapital &&
          !MULTI_CAPITAL_COUNTRIES.has(c.name) &&
          !MANUAL_CAPITAL_COUNTRIES.has(c.name) &&
          c.singleCapital !== c.name &&
          c.primaryContinent,
      );
      const capitalsByContinent = new Map();
      for (const c of countries) {
        const list = capitalsByContinent.get(c.primaryContinent) ?? [];
        list.push(c.singleCapital);
        capitalsByContinent.set(c.primaryContinent, list);
      }
      const allCapitals = countries.map((c) => c.singleCapital);
      const out = [];
      for (const c of countries) {
        const sameRegion = (capitalsByContinent.get(c.primaryContinent) ?? []).filter((cap) => cap !== c.singleCapital);
        const pool = sameRegion.length >= 3 ? sameRegion : allCapitals.filter((cap) => cap !== c.singleCapital);
        const wrong = deterministicPick(`${c.qid}:hauptstadt`, pool, 3);
        const isEurope = c.primaryContinent === 'Europa';
        const level = isEurope
          ? levelFromSitelinks(c.sitelinks, [350, 290, 240, 190])
          : levelFromSitelinks(c.sitelinks, [370, 310, 250, 190]);
        const grade = gradeFromLevel(level, isEurope ? 3 : 4);
        const q = makeQuestion({
          qid: c.qid,
          patternId: 'hauptstadt',
          category: 'orte',
          question: `Wie heißt die Hauptstadt ${ofCountry(c.name)}?`,
          correct: c.singleCapital,
          wrong,
          info: `${c.singleCapital} ist die Hauptstadt ${ofCountry(c.name)} und liegt in ${c.primaryContinent}.`,
          source: klexikonUrl(c.countryKlex),
          level,
          grade,
          topicTag: isEurope ? 'europa' : 'hauptstaedte',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 2. Land zu einer Hauptstadt
  {
    id: 'haupt-land',
    category: 'orte',
    queryKey: 'laender',
    limit: 40,
    build(rows, { klexSet }) {
      const countries = groupCountries(rows, klexSet).filter(
        (c) =>
          c.countryKlex &&
          c.capitalKlex &&
          c.singleCapital &&
          !MULTI_CAPITAL_COUNTRIES.has(c.name) &&
          c.singleCapital !== c.name &&
          c.primaryContinent,
      );
      const countriesByContinent = new Map();
      for (const c of countries) {
        const list = countriesByContinent.get(c.primaryContinent) ?? [];
        list.push(c.name);
        countriesByContinent.set(c.primaryContinent, list);
      }
      const allCountries = countries.map((c) => c.name);
      const out = [];
      for (const c of countries) {
        const sameRegion = (countriesByContinent.get(c.primaryContinent) ?? []).filter((n) => n !== c.name);
        const pool = sameRegion.length >= 3 ? sameRegion : allCountries.filter((n) => n !== c.name);
        const wrong = deterministicPick(`${c.qid}:haupt-land`, pool, 3);
        const isEurope = c.primaryContinent === 'Europa';
        const level = levelFromSitelinks(c.sitelinks, [370, 310, 260, 210]);
        const grade = gradeFromLevel(level, isEurope ? 3 : 4);
        const q = makeQuestion({
          qid: c.qid,
          patternId: 'haupt-land',
          category: 'orte',
          question: `Von welchem Land ist ${c.singleCapital} die Hauptstadt?`,
          correct: c.name,
          wrong,
          info: `${c.singleCapital} ist die Hauptstadt ${ofCountry(c.name)} in ${c.primaryContinent}.`,
          source: klexikonUrl(c.capitalKlex),
          level,
          grade,
          topicTag: isEurope ? 'europa' : 'hauptstaedte',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 3. Kontinent eines Landes
  {
    id: 'kontinent',
    category: 'orte',
    queryKey: 'laender',
    limit: 35,
    build(rows, { klexSet }) {
      const countries = groupCountries(rows, klexSet).filter(
        (c) => c.countryKlex && c.continents.length === 1 && !TRANSCONTINENTAL_COUNTRIES.has(c.name),
      );
      // Kontinente gleichmäßig mischen (nicht nur Europa)
      const nonEurope = countries.filter((c) => c.continents[0] !== 'Europa');
      const europe = countries.filter((c) => c.continents[0] === 'Europa');
      const ordered = [...nonEurope, ...europe];
      const out = [];
      for (const c of ordered) {
        const continent = c.continents[0];
        const wrong = deterministicPick(
          `${c.qid}:kontinent`,
          ALL_CONTINENTS.filter((k) => k !== continent),
          3,
        );
        const level = levelFromSitelinks(c.sitelinks, [350, 290, 230, 170]);
        const grade = gradeFromLevel(level, 3);
        const q = makeQuestion({
          qid: c.qid,
          patternId: 'kontinent',
          category: 'orte',
          question: `Auf welchem Kontinent liegt ${c.name}?`,
          correct: continent,
          wrong,
          info: `${c.name} liegt auf dem Kontinent ${continent}.`,
          source: klexikonUrl(c.countryKlex),
          level,
          grade,
          topicTag: 'kontinente',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 4. Hauptstadt eines deutschen Bundeslandes
  {
    id: 'bl-haupt',
    category: 'orte',
    queryKey: 'bundeslaender',
    limit: 13,
    build(rows, { klexSet }) {
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const name = val(row, 'itemLabel');
        const capital = val(row, 'capitalLabel');
        if (!qid || !isValidLabel(name) || !isValidLabel(capital) || name === capital) continue;
        const klex = matchKlexikon(klexSet, name, val(row, 'dewiki'));
        if (!klex) continue;
        if (!byQid.has(qid)) {
          byQid.set(qid, { qid, name, capital, klex, sitelinks: Number(val(row, 'sitelinks')) || 0 });
        }
      }
      const list = [...byQid.values()].sort((a, b) => b.sitelinks - a.sitelinks || a.qid.localeCompare(b.qid));
      const allCapitals = list.map((s) => s.capital);
      const out = [];
      for (const s of list) {
        const wrong = deterministicPick(
          `${s.qid}:bl-haupt`,
          allCapitals.filter((c) => c !== s.capital),
          3,
        );
        const level = levelFromSitelinks(s.sitelinks, [130, 110, 95, 80]);
        const grade = gradeFromLevel(level, 3);
        const q = makeQuestion({
          qid: s.qid,
          patternId: 'bl-haupt',
          category: 'orte',
          question: `Wie heißt die Landeshauptstadt von ${s.name}?`,
          correct: s.capital,
          wrong,
          info: `${s.capital} ist die Landeshauptstadt des deutschen Bundeslandes ${s.name}.`,
          source: klexikonUrl(s.klex),
          level,
          grade,
          topicTag: 'deutschland',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 5. Bundesland einer deutschen Großstadt
  {
    id: 'stadt-bl',
    category: 'orte',
    queryKey: 'deStaedte',
    limit: 30,
    build(rows, { klexSet }) {
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const city = val(row, 'itemLabel');
        const state = val(row, 'stateLabel');
        if (!qid || !isValidLabel(city) || !isValidLabel(state)) continue;
        if (city === state || state === 'Berlin' || state === 'Hamburg' || state === 'Bremen') continue;
        let entry = byQid.get(qid);
        if (!entry) {
          entry = { qid, city, dewiki: val(row, 'dewiki'), states: new Set(), sitelinks: Number(val(row, 'sitelinks')) || 0 };
          byQid.set(qid, entry);
        }
        entry.states.add(state);
        entry.sitelinks = Math.max(entry.sitelinks, Number(val(row, 'sitelinks')) || 0);
      }
      const list = [];
      const allStates = new Set();
      for (const entry of byQid.values()) {
        if (entry.states.size !== 1) continue;
        const klex = matchKlexikon(klexSet, entry.city, entry.dewiki);
        if (!klex) continue;
        const state = [...entry.states][0];
        allStates.add(state);
        list.push({ ...entry, state, klex });
      }
      const statePool = [...allStates].sort((a, b) => a.localeCompare(b, 'de'));
      list.sort((a, b) => b.sitelinks - a.sitelinks || a.qid.localeCompare(b.qid));
      const out = [];
      for (const c of list) {
        const wrong = deterministicPick(
          `${c.qid}:stadt-bl`,
          statePool.filter((st) => st !== c.state),
          3,
        );
        const level = levelFromSitelinks(c.sitelinks, [130, 100, 80, 60]);
        const grade = gradeFromLevel(level, 3);
        const q = makeQuestion({
          qid: c.qid,
          patternId: 'stadt-bl',
          category: 'orte',
          question: `In welchem deutschen Bundesland liegt ${c.city}?`,
          correct: c.state,
          wrong,
          info: `${c.city} ist eine bekannte Stadt im deutschen Bundesland ${c.state}.`,
          source: klexikonUrl(c.klex),
          level,
          grade,
          topicTag: 'deutschland',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 6. Fluss durch Stadt (DACH + Europa)
  {
    id: 'stadt-fluss',
    category: 'orte',
    queryKey: 'stadtFluss',
    limit: 20,
    build(rows, { klexSet }) {
      const byCity = new Map();
      const allKlexRivers = new Set();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const city = val(row, 'itemLabel');
        const river = val(row, 'riverLabel');
        const country = val(row, 'countryLabel');
        if (!qid || !isValidLabel(city) || !isValidLabel(river) || !isValidLabel(country)) continue;
        const riverKlex = matchKlexikon(klexSet, river, val(row, 'riverDewiki'));
        let entry = byCity.get(qid);
        if (!entry) {
          entry = {
            qid,
            city,
            dewiki: val(row, 'dewiki'),
            country,
            allRivers: new Set(),
            klexRivers: new Map(),
            sitelinks: Number(val(row, 'sitelinks')) || 0,
          };
          byCity.set(qid, entry);
        }
        entry.allRivers.add(river);
        if (riverKlex) {
          entry.klexRivers.set(river, riverKlex);
          allKlexRivers.add(river);
        }
      }
      const list = [];
      for (const entry of byCity.values()) {
        // Nur Städte mit genau einem Klexikon-Fluss (keine Zusammenfluss-Städte wie Koblenz/Passau)
        if (entry.klexRivers.size !== 1) continue;
        const cityKlex = matchKlexikon(klexSet, entry.city, entry.dewiki);
        if (!cityKlex) continue;
        const [[river, riverKlex]] = [...entry.klexRivers.entries()];
        list.push({ ...entry, cityKlex, river, riverKlex });
      }
      list.sort((a, b) => b.sitelinks - a.sitelinks || a.qid.localeCompare(b.qid));
      const riverPool = [...allKlexRivers].sort((a, b) => a.localeCompare(b, 'de'));
      const out = [];
      for (const c of list) {
        // Nie einen anderen Fluss als falsche Antwort wählen, der ebenfalls durch diese Stadt fließt
        const candidates = riverPool.filter((r) => !c.allRivers.has(r));
        const wrong = deterministicPick(`${c.qid}:stadt-fluss`, candidates, 3);
        const level = levelFromSitelinks(c.sitelinks, [220, 160, 115, 75]);
        const grade = gradeFromLevel(level, 3);
        const q = makeQuestion({
          qid: c.qid,
          patternId: 'stadt-fluss',
          category: 'orte',
          question: `Welcher Fluss fließt durch ${c.city}?`,
          correct: c.river,
          wrong,
          info: `Der Fluss ${c.river} fließt durch ${c.city} ${inCountry(c.country)}.`,
          source: klexikonUrl(c.cityKlex),
          level,
          grade,
          topicTag: 'fluesse',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 7. Höchster Berg eines Landes oder Kontinents
  {
    id: 'berg',
    category: 'orte',
    queryKey: 'hoechsteBerge',
    limit: 12,
    build(rows, { klexSet }) {
      const byItem = new Map();
      const seenPeaks = new Set();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const place = val(row, 'itemLabel');
        const peak = val(row, 'peakLabel');
        const elev = Math.round(Number(val(row, 'elev')));
        if (!qid || !isValidLabel(place) || !isValidLabel(peak) || !Number.isFinite(elev) || elev < 500) continue;
        // „Wie heißt der höchste Berg Deutschlands?“ existiert bereits manuell in orte.txt
        if (place === 'Deutschland') continue;
        const peakKlex = matchKlexikon(klexSet, peak, val(row, 'peakDewiki'));
        const placeKlex = matchKlexikon(klexSet, place, val(row, 'dewiki'));
        // Mindestens der Berg oder das Land/der Kontinent muss im Klexikon sein; Berg bekannt genug
        if (!peakKlex && !placeKlex) continue;
        const sl = Number(val(row, 'sitelinks')) || 0;
        if (!peakKlex && sl < 65) continue;
        if (!byItem.has(qid)) {
          byItem.set(qid, {
            qid,
            place,
            peak,
            elev,
            klex: peakKlex ?? placeKlex,
            hasPeakKlex: Boolean(peakKlex),
            sitelinks: sl,
          });
        }
      }
      const list = [...byItem.values()]
        .sort((a, b) => {
          const kDiff = (b.hasPeakKlex ? 1 : 0) - (a.hasPeakKlex ? 1 : 0);
          if (kDiff !== 0) return kDiff;
          if (b.sitelinks !== a.sitelinks) return b.sitelinks - a.sitelinks;
          return a.qid.localeCompare(b.qid);
        })
        .filter((item) => {
          if (seenPeaks.has(item.peak)) return false;
          seenPeaks.add(item.peak);
          return true;
        });
      const allPeaks = list.map((x) => x.peak);
      const out = [];
      for (const item of list) {
        const wrong = deterministicPick(
          `${item.qid}:berg`,
          allPeaks.filter((p) => p !== item.peak),
          3,
        );
        const level = levelFromSitelinks(item.sitelinks, [130, 95, 70, 45]);
        const grade = gradeFromLevel(level, 4);
        const q = makeQuestion({
          qid: item.qid,
          patternId: 'berg',
          category: 'orte',
          question: `Wie heißt der höchste Berg ${ofCountry(item.place)}?`,
          correct: item.peak,
          wrong,
          info: `${item.peak} ist mit rund ${item.elev} Metern der höchste Berg ${ofCountry(item.place)}.`,
          source: klexikonUrl(item.klex),
          level,
          grade,
          topicTag: 'gebirge',
          subjectTag: 'erdkunde',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 8. Tierklasse eines Tieres (Natur & Technik)
  {
    id: 'tierklasse',
    category: 'natur',
    queryKey: 'tiereKlexikon',
    limit: 100,
    build(rows, { klexSet }) {
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const dewiki = val(row, 'dewiki');
        const label = dewiki || val(row, 'itemLabel');
        const group = val(row, 'group');
        if (!qid || !isValidLabel(label) || !ANIMAL_PLURAL[group]) continue;
        if (EXCLUDED_ANIMAL_TITLES.has(label)) continue;
        const klex = matchKlexikon(klexSet, dewiki, val(row, 'itemLabel'));
        if (!klex) continue;
        let entry = byQid.get(qid);
        if (!entry) {
          entry = { qid, name: klex, klex, groups: new Set(), sitelinks: Number(val(row, 'sitelinks')) || 0 };
          byQid.set(qid, entry);
        }
        entry.groups.add(group);
        entry.sitelinks = Math.max(entry.sitelinks, Number(val(row, 'sitelinks')) || 0);
      }
      const list = [];
      for (const entry of byQid.values()) {
        // Kladistik-Bereinigung: Vögel (Aves) liegen in Wikidata unter Reptilia (Sauropsida) → Vogel hat Vorrang!
        let group = null;
        if (entry.groups.size === 1) {
          group = [...entry.groups][0];
        } else if (entry.groups.size === 2 && entry.groups.has('Vogel') && entry.groups.has('Reptil')) {
          group = 'Vogel';
        }
        if (!group) continue;
        list.push({ ...entry, group });
      }
      list.sort((a, b) => b.sitelinks - a.sitelinks || a.qid.localeCompare(b.qid));
      const out = [];
      for (const animal of list) {
        const wrong = deterministicPick(
          `${animal.qid}:tierklasse`,
          ANIMAL_GROUPS.filter((g) => g !== animal.group),
          3,
        );
        const level = levelFromSitelinks(animal.sitelinks, [180, 130, 95, 65]);
        const grade = gradeFromLevel(level, 3);
        const q = makeQuestion({
          qid: animal.qid,
          patternId: 'tierklasse',
          category: 'natur',
          question: `Zu welcher Tiergruppe zählt man „${animal.name}“?`,
          correct: animal.group,
          wrong,
          info: `In der Biologie zählt man „${animal.name}“ zu den ${ANIMAL_PLURAL[animal.group]}.`,
          source: klexikonUrl(animal.klex),
          level,
          grade,
          topicTag: 'tiere',
          subjectTag: 'biologie',
          pool: ANIMAL_EXTRA_GROUPS,
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 9. Chemisches Zeichen eines Elements
  {
    id: 'elem-sym',
    category: 'natur',
    queryKey: 'elemente',
    limit: 20,
    build(rows, { klexSet }) {
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const name = val(row, 'itemLabel');
        const symbol = val(row, 'symbol');
        const num = Number(val(row, 'num'));
        if (!qid || !isValidLabel(name) || !symbol || !Number.isInteger(num)) continue;
        const klex = matchKlexikon(klexSet, name, val(row, 'dewiki'));
        if (!klex) continue;
        if (!byQid.has(qid)) {
          byQid.set(qid, { qid, name, symbol, num, klex, sitelinks: Number(val(row, 'sitelinks')) || 0 });
        }
      }
      const list = [...byQid.values()].sort((a, b) => b.sitelinks - a.sitelinks || a.num - b.num);
      const allSymbols = list.map((e) => e.symbol);
      const out = [];
      for (const el of list) {
        const wrong = deterministicPick(
          `${el.qid}:elem-sym`,
          allSymbols.filter((s) => s !== el.symbol),
          3,
        );
        const level = levelFromSitelinks(el.sitelinks, [240, 210, 180, 150]);
        const grade = gradeFromLevel(level, 5);
        const q = makeQuestion({
          qid: el.qid,
          patternId: 'elem-sym',
          category: 'natur',
          question: `Welches chemische Zeichen hat das Element ${el.name}?`,
          correct: el.symbol,
          wrong,
          info: `Das chemische Element ${el.name} trägt im Periodensystem das Zeichen ${el.symbol} und die Ordnungszahl ${el.num}.`,
          source: klexikonUrl(el.klex),
          level,
          grade,
          topicTag: 'stoffe',
          subjectTag: 'chemie',
          pool: allSymbols,
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 10. Chemisches Element zu einem Zeichen
  {
    id: 'sym-elem',
    category: 'natur',
    queryKey: 'elemente',
    limit: 20,
    build(rows, { klexSet }) {
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const name = val(row, 'itemLabel');
        const symbol = val(row, 'symbol');
        const num = Number(val(row, 'num'));
        if (!qid || !isValidLabel(name) || !symbol || !Number.isInteger(num)) continue;
        const klex = matchKlexikon(klexSet, name, val(row, 'dewiki'));
        if (!klex) continue;
        if (!byQid.has(qid)) {
          byQid.set(qid, { qid, name, symbol, num, klex, sitelinks: Number(val(row, 'sitelinks')) || 0 });
        }
      }
      const list = [...byQid.values()].sort((a, b) => b.sitelinks - a.sitelinks || a.num - b.num);
      const allNames = list.map((e) => e.name);
      const out = [];
      for (const el of list) {
        const wrong = deterministicPick(
          `${el.qid}:sym-elem`,
          allNames.filter((n) => n !== el.name),
          3,
        );
        const level = levelFromSitelinks(el.sitelinks, [240, 210, 180, 150]);
        const grade = gradeFromLevel(level, 5);
        const q = makeQuestion({
          qid: el.qid,
          patternId: 'sym-elem',
          category: 'natur',
          question: `Für welches chemische Element steht das Zeichen ${el.symbol}?`,
          correct: el.name,
          wrong,
          info: `Das chemische Zeichen ${el.symbol} steht für ${el.name} (Ordnungszahl ${el.num}).`,
          source: klexikonUrl(el.klex),
          level,
          grade,
          topicTag: 'stoffe',
          subjectTag: 'chemie',
          pool: allNames,
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 11. Reihenfolge der Planeten im Sonnensystem
  {
    id: 'planet-pos',
    category: 'natur',
    queryKey: 'sonnensystem',
    limit: 8,
    build(rows, { klexSet }) {
      const presentQids = new Set(rows.map((r) => qidOf(val(r, 'item'))));
      // Merkur (Stelle 1) existiert bereits manuell in natur.txt („sonnennächster Planet“)
      const planets = SOLAR_PLANETS.filter((p) => p.order >= 2 && presentQids.has(p.qid) && matchKlexikon(klexSet, p.name));
      const allNames = SOLAR_PLANETS.map((p) => p.name);
      const out = [];
      for (const p of planets) {
        const wrong = deterministicPick(
          `${p.qid}:planet-pos`,
          allNames.filter((n) => n !== p.name),
          3,
        );
        const level = p.order <= 4 ? 1 : p.order <= 6 ? 2 : 3;
        const grade = p.order <= 4 ? 3 : 4;
        const q = makeQuestion({
          qid: p.qid,
          patternId: 'planet-pos',
          category: 'natur',
          question: `Welcher Planet steht im Sonnensystem an ${p.ordWord} Stelle von der Sonne aus?`,
          correct: p.name,
          wrong,
          info: p.info,
          source: klexikonUrl(p.name),
          level,
          grade,
          topicTag: 'sonnensystem',
          subjectTag: 'physik',
          pool: allNames,
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 12. Mond zu seinem Planeten
  {
    id: 'mond-planet',
    category: 'natur',
    queryKey: 'sonnensystem',
    limit: 16,
    build(rows, { klexSet }) {
      const planetNames = SOLAR_PLANETS.map((p) => p.name);
      const planetSet = new Set(planetNames);
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const parent = val(row, 'parentLabel');
        if (!qid || !planetSet.has(parent) || parent === 'Erde') continue;
        const parentKlex = matchKlexikon(klexSet, parent);
        if (!parentKlex) continue;
        const dewikiClean = stripDisambiguator(val(row, 'dewiki'));
        const label = dewikiClean || stripDisambiguator(val(row, 'itemLabel'));
        if (!isValidLabel(label)) continue;
        const sl = Number(val(row, 'sitelinks')) || 0;
        if (sl < 75) continue;
        if (!byQid.has(qid)) {
          byQid.set(qid, { qid, name: label, parent, parentKlex, sitelinks: sl });
        }
      }
      const list = [...byQid.values()].sort((a, b) => b.sitelinks - a.sitelinks || a.qid.localeCompare(b.qid));
      const out = [];
      for (const moon of list) {
        const wrong = deterministicPick(
          `${moon.qid}:mond-planet`,
          planetNames.filter((p) => p !== moon.parent && p !== 'Merkur' && p !== 'Venus'),
          3,
        );
        const level = levelFromSitelinks(moon.sitelinks, [120, 105, 90, 80]);
        const grade = gradeFromLevel(level, 5);
        const q = makeQuestion({
          qid: moon.qid,
          patternId: 'mond-planet',
          category: 'natur',
          question: `Welchen Planeten umkreist der Mond ${moon.name}?`,
          correct: moon.parent,
          wrong,
          info: `${moon.name} ist ein bekannter Mond des Planeten ${moon.parent} in unserem Sonnensystem.`,
          source: klexikonUrl(moon.parentKlex),
          level,
          grade,
          topicTag: 'sonnensystem',
          subjectTag: 'physik',
          pool: planetNames.filter((p) => p !== moon.parent && p !== 'Merkur' && p !== 'Venus'),
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 13. Historisches Bauwerk / Wahrzeichen -> Land (Geschichte)
  {
    id: 'bauwerk',
    category: 'geschichte',
    queryKey: 'bauwerkeKlexikon',
    limit: 30,
    build(rows, { klexSet }) {
      const byQid = new Map();
      const countriesByCont = new Map();
      const allCountries = new Set();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const dewiki = val(row, 'dewiki');
        const name = dewiki || val(row, 'itemLabel');
        const country = val(row, 'countryLabel');
        const cont = normalizeContinent(val(row, 'continentLabel')) ?? 'Welt';
        if (!qid || !isValidLabel(name) || !isValidLabel(country)) continue;
        if (EXCLUDED_LANDMARK_TITLES.has(name) || name === country) continue;
        const klex = matchKlexikon(klexSet, dewiki, val(row, 'itemLabel'));
        if (!klex) continue;
        allCountries.add(country);
        if (!countriesByCont.has(cont)) countriesByCont.set(cont, new Set());
        countriesByCont.get(cont).add(country);
        let entry = byQid.get(qid);
        if (!entry) {
          entry = { qid, name: klex, klex, countries: new Set(), continent: cont, sitelinks: Number(val(row, 'sitelinks')) || 0 };
          byQid.set(qid, entry);
        }
        entry.countries.add(country);
      }
      const list = [...byQid.values()]
        .filter((e) => e.countries.size === 1)
        .map((e) => ({ ...e, country: [...e.countries][0] }))
        .sort((a, b) => b.sitelinks - a.sitelinks || a.qid.localeCompare(b.qid));
      const fallbackCountries = [
        ...allCountries,
        'Deutschland',
        'Frankreich',
        'Italien',
        'Spanien',
        'Griechenland',
        'Ägypten',
        'Indien',
        'China',
        'Peru',
        'Mexiko',
      ];
      const out = [];
      for (const item of list) {
        const sameCont = [...(countriesByCont.get(item.continent) ?? [])].filter((c) => c !== item.country);
        const pool = sameCont.length >= 3 ? sameCont : fallbackCountries.filter((c) => c !== item.country);
        const wrong = deterministicPick(`${item.qid}:bauwerk`, pool, 3);
        const level = levelFromSitelinks(item.sitelinks, [130, 95, 65, 45]);
        const grade = gradeFromLevel(level, 3);
        const q = makeQuestion({
          qid: item.qid,
          patternId: 'bauwerk',
          category: 'geschichte',
          question: `In welchem Land steht das bekannte Bauwerk „${item.name}“?`,
          correct: item.country,
          wrong,
          info: `${item.name} ist ein berühmtes Bauwerk ${inCountry(item.country)}.`,
          source: klexikonUrl(item.klex),
          level,
          grade,
          topicTag: 'bauwerke',
          pool,
          subjectTag: 'geschichte',
        });
        if (q) out.push(q);
      }
      return out;
    },
  },

  // 14. Erfinder & Entdecker (Geschichte)
  {
    id: 'erfinder',
    category: 'geschichte',
    queryKey: 'erfinderKlexikon',
    limit: 20,
    build(rows, { klexSet }) {
      const byQid = new Map();
      for (const row of rows) {
        const qid = qidOf(val(row, 'item'));
        const dewiki = val(row, 'dewiki');
        const name = dewiki || val(row, 'itemLabel');
        const inv = val(row, 'invLabel');
        if (!qid || !isValidLabel(name) || !isValidLabel(inv)) continue;
        if (EXCLUDED_INVENTION_TITLES.has(name)) continue;
        const klex = matchKlexikon(klexSet, dewiki, val(row, 'itemLabel'));
        if (!klex) continue;
        let entry = byQid.get(qid);
        if (!entry) {
          entry = {
            qid,
            name: klex,
            klex,
            inventors: new Set(),
            invHasKlex: false,
            sitelinks: Number(val(row, 'sitelinks')) || 0,
          };
          byQid.set(qid, entry);
        }
        entry.inventors.add(inv);
        if (matchKlexikon(klexSet, inv, val(row, 'invDewiki'))) entry.invHasKlex = true;
      }
      // Nur eindeutige Erfindungen mit genau einem Erfinder in Wikidata
      const list = [...byQid.values()]
        .filter((e) => e.inventors.size === 1)
        .map((e) => ({ ...e, inventor: [...e.inventors][0] }))
        .sort((a, b) => {
          const kDiff = (b.invHasKlex ? 1 : 0) - (a.invHasKlex ? 1 : 0);
          if (kDiff !== 0) return kDiff;
          if (b.sitelinks !== a.sitelinks) return b.sitelinks - a.sitelinks;
          return a.qid.localeCompare(b.qid);
        });
      const allInventors = list.map((e) => e.inventor);
      const out = [];
      for (const item of list) {
        const wrong = deterministicPick(
          `${item.qid}:erfinder`,
          allInventors.filter((p) => p !== item.inventor),
          3,
        );
        const level = levelFromSitelinks(item.sitelinks, [240, 170, 120, 75]);
        const grade = gradeFromLevel(level, 4);
        const q = makeQuestion({
          qid: item.qid,
          patternId: 'erfinder',
          category: 'geschichte',
          question: `Wer gilt als Erfinder oder Entdecker von „${item.name}“?`,
          correct: item.inventor,
          wrong,
          info: `${item.inventor} gilt als Erfinder oder Entdecker von „${item.name}“.`,
          source: klexikonUrl(item.klex),
          level,
          grade,
          topicTag: 'erfindungen',
          subjectTag: 'geschichte',
          pool: allInventors,
        });
        if (q) out.push(q);
      }
      return out;
    },
  },
];

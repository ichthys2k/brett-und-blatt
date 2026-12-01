#!/usr/bin/env node
/*
 * Fragen-Generator aus Wikidata mit Klexikon-Filter für das Kompendium (#1089).
 *
 * Ruft Klexikon-Artikeltitel und definierte Wikidata-SPARQL-Muster ab (mit Zwischenspeicher
 * außerhalb des Repos), erzeugt deterministische Anki-Notizen und pflegt sie in
 * `content/kompendium/*.txt` ein, ohne manuelle oder `geprueft`-Notizen zu überschreiben.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMPENDIUM_DECKS, hashString, normalizeQuestion, PATTERNS, QUERIES } from './wikidata-muster.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_CACHE = '/tmp/kompendium-cache/wikidata';
const USER_AGENT = 'BrettUndBlatt/1.0 (https://spiele.lipponer.de)';
const KLEXIKON_API = 'https://klexikon.zum.de/api.php';
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
const ALL_CATEGORIES = ['orte', 'geschichte', 'natur', 'kunst', 'sport', 'alltag'];

const COLUMNS = ['guid', 'Frage', 'Richtig', 'Falsch 1', 'Falsch 2', 'Falsch 3', 'Erklärung', 'Quelle', 'Bild', 'Stufe', 'Schwierigkeit', 'Kategorie', 'Tags'];

const HELP_TEXT = `Verwendung: node scripts/kompendium/wikidata.mjs [Optionen]

Erzeugt kindgerechte Quizfragen aus Wikidata (gefiltert über Klexikon) und
pflegt sie deterministisch in content/kompendium/*.txt ein.
Bestehende manuelle Fragen und Notizen mit dem Tag „geprueft“ bleiben erhalten.

Optionen:
  --help, -h           Diesen Hilfetext anzeigen
  --cache <Ordner>     Zwischenspeicher für Rohdaten (Standard: ${DEFAULT_CACHE})
  --refresh            Zwischenspeicher ignorieren und alle Abfragen neu laden
  --dry-run            Nur zählen und prüfen, keine Dateien schreiben
  --muster <a,b,…>     Nur die angegebenen Muster ausführen
  --stichprobe <n>     N deterministisch gezogene neue Fragen im Markdown-Format ausgeben

Verfügbare Muster:
${PATTERNS.map((p) => `  - ${p.id.padEnd(22)} (${p.category}, Ziel bis ${p.limit})`).join('\n')}
`;

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

/** HTML-Kodierung wie in packages/engine/src/anki/learnItems.ts (fieldHtml). */
export function fieldHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>');
}

/** HTML-Rückwandlung für den Dublettenvergleich bestehender Zeilen. */
function unescapeHtml(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Anki-TSV-Zellenkodierung wie in packages/engine/src/anki/contentPacks.ts (quote). */
export function quoteCell(value) {
  const s = String(value ?? '');
  return s.includes('\t') || /["\r\n]/.test(s) || s.startsWith('#') ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Formatiert eine erzeugte Frage exakt als Zeile für content/kompendium/<kategorie>.txt. */
export function formatQuestionRow(q) {
  const cells = [
    q.guid,
    fieldHtml(q.question),
    fieldHtml(q.options[0]),
    fieldHtml(q.options[1]),
    fieldHtml(q.options[2]),
    fieldHtml(q.options[3]),
    fieldHtml(q.info),
    fieldHtml(q.source),
    fieldHtml(q.image ?? ''),
    fieldHtml(String(q.level)),
    fieldHtml(String(q.difficulty)),
    fieldHtml(q.category),
    q.tags.join(' '),
  ];
  return cells.map(quoteCell).join('\t');
}

/** Zerlegt eine TSV-Zeile (inkl. Anführungszeichen) in Zellen. */
function splitTsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"' && cur === '') {
      inQuotes = true;
    } else if (ch === '\t') {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

/** Liest eine bestehende Kompendium-TSV-Datei und trennt Kopfzeilen und Notizzeilen. */
export function parseCompendiumFile(text) {
  const headers = [];
  const rows = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (!line) continue;
    if (line.startsWith('#')) {
      headers.push(line);
      continue;
    }
    const cells = splitTsvLine(line);
    const guid = cells[0] ?? '';
    const question = unescapeHtml(cells[1] ?? '');
    const tags = (cells[12] ?? '').split(/\s+/).filter(Boolean);
    rows.push({ rawLine: line, guid, question, tags });
  }
  return { headers, rows };
}

/**
 * Führt bestehende Zeilen einer Kategorie-Datei mit neu erzeugten Wikidata-Fragen zusammen.
 * Behält alle manuellen Notizen (ohne `quelle::wikidata`) und alle Notizen mit Tag `geprueft`.
 * Dubletten (normalisierter Fragetext) gegen bereits vorhandene Fragen in `seenQuestions` werden ausgelassen.
 */
export function mergeCompendiumFile(existingText, category, generated, seenQuestions) {
  const parsed = parseCompendiumFile(existingText);
  const headers =
    parsed.headers.length > 0
      ? parsed.headers
      : [
          '#separator:tab',
          '#html:true',
          '#notetype:Brett & Blatt: Quizfrage',
          `#deck:${COMPENDIUM_DECKS[category]}`,
          `#columns:${COLUMNS.join('\t')}`,
          '#guid column:1',
          '#tags column:13',
        ];

  const keptRows = [];
  const keptGuids = new Set();
  for (const row of parsed.rows) {
    const isWikidata = row.tags.includes('quelle::wikidata');
    const isReviewed = row.tags.includes('geprueft');
    if (!isWikidata || isReviewed) {
      keptRows.push(row.rawLine);
      keptGuids.add(row.guid);
      seenQuestions.add(normalizeQuestion(row.question));
    }
  }

  const added = [];
  for (const q of generated) {
    if (keptGuids.has(q.guid)) continue;
    const norm = normalizeQuestion(q.question);
    if (seenQuestions.has(norm)) continue;
    seenQuestions.add(norm);
    keptGuids.add(q.guid);
    added.push(q);
  }

  const lines = [...headers, ...keptRows, ...added.map(formatQuestionRow)];
  return {
    text: `${lines.join('\n')}\n`,
    keptCount: keptRows.length,
    added,
  };
}

// ---------------------------------------------------------------- Netz & Cache

async function fetchJsonWithRetry(url, options, label) {
  let attempt = 0;
  while (attempt < 4) {
    attempt++;
    const response = await fetch(url, options);
    if (response.ok) return response.json();
    if ([429, 500, 502, 503, 504].includes(response.status) && attempt < 4) {
      const waitMs = attempt * 2500;
      console.error(`  [${label}] HTTP ${response.status}, neuer Versuch in ${waitMs} ms …`);
      await sleep(waitMs);
      continue;
    }
    throw new Error(`[${label}] HTTP ${response.status}: ${await response.text()}`);
  }
  throw new Error(`[${label}] Abruf fehlgeschlagen`);
}

async function loadKlexikonTitles(cacheDir, refresh) {
  const cacheFile = resolve(cacheDir, 'klexikon-titel.json');
  if (!refresh && existsSync(cacheFile)) {
    return JSON.parse(readFileSync(cacheFile, 'utf8'));
  }
  console.error('Lade Klexikon-Artikelverzeichnis …');
  const titles = [];
  let apcontinue = '';
  while (true) {
    const url =
      `${KLEXIKON_API}?action=query&list=allpages&apnamespace=0&apfilterredir=nonredirects&aplimit=500&format=json` +
      (apcontinue ? `&apcontinue=${encodeURIComponent(apcontinue)}` : '');
    const data = await fetchJsonWithRetry(url, { headers: { 'User-Agent': USER_AGENT } }, 'klexikon');
    for (const page of data.query?.allpages ?? []) titles.push(page.title);
    if (!data.continue?.apcontinue) break;
    apcontinue = data.continue.apcontinue;
    await sleep(250);
  }
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cacheFile, JSON.stringify(titles, null, 2), 'utf8');
  console.error(`  → ${titles.length} Klexikon-Artikel zwischengespeichert.`);
  return titles;
}

async function runSparql(sparql, label) {
  const data = await fetchJsonWithRetry(
    WIKIDATA_SPARQL,
    {
      method: 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `query=${encodeURIComponent(sparql)}`,
    },
    label,
  );
  return data.results?.bindings ?? [];
}

async function loadQueryRows(queryKey, klexTitles, cacheDir, refresh) {
  const cacheFile = resolve(cacheDir, `sparql-${queryKey}.json`);
  if (!refresh && existsSync(cacheFile)) {
    return JSON.parse(readFileSync(cacheFile, 'utf8'));
  }
  const spec = QUERIES[queryKey];
  if (!spec) throw new Error(`Unbekannte Abfrage: ${queryKey}`);
  let rows = [];
  if (spec.type === 'direct') {
    console.error(`Abfrage Wikidata [${queryKey}] …`);
    rows = await runSparql(spec.sparql, queryKey);
    await sleep(800);
  } else if (spec.type === 'klexikon-batch') {
    const batchSize = spec.batchSize ?? 400;
    const totalBatches = Math.ceil(klexTitles.length / batchSize);
    console.error(`Abfrage Wikidata [${queryKey}] in ${totalBatches} Paketen …`);
    for (let i = 0; i < klexTitles.length; i += batchSize) {
      const slice = klexTitles.slice(i, i + batchSize);
      const valuesClause = slice.map((t) => `${JSON.stringify(t)}@de`).join(' ');
      const part = await runSparql(spec.sparql(valuesClause), `${queryKey}#${Math.floor(i / batchSize) + 1}/${totalBatches}`);
      rows.push(...part);
      await sleep(700);
    }
  }
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cacheFile, JSON.stringify(rows), 'utf8');
  console.error(`  → ${rows.length} Rohzeilen zwischengespeichert.`);
  return rows;
}

// ---------------------------------------------------------------- CLI-Einstieg

function parseArgs(argv) {
  const opts = {
    help: false,
    cacheDir: DEFAULT_CACHE,
    refresh: false,
    dryRun: false,
    patterns: null,
    sampleCount: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--refresh') opts.refresh = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--cache') opts.cacheDir = resolve(argv[++i] ?? DEFAULT_CACHE);
    else if (arg === '--muster') opts.patterns = new Set((argv[++i] ?? '').split(',').filter(Boolean));
    else if (arg === '--stichprobe') opts.sampleCount = Number(argv[++i] ?? 0) || 0;
    else throw new Error(`Unbekannte Option: ${arg}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP_TEXT);
    return;
  }

  const activePatterns = opts.patterns ? PATTERNS.filter((p) => opts.patterns.has(p.id)) : PATTERNS;
  if (activePatterns.length === 0) {
    throw new Error('Keine gültigen Muster ausgewählt.');
  }

  const klexTitles = await loadKlexikonTitles(opts.cacheDir, opts.refresh);
  const klexSet = new Set(klexTitles);

  // Alle bestehenden geschützten Fragen aus allen 6 Dateien einsammeln (für kategorieübergreifende Dublettenprüfung)
  const existingByCat = new Map();
  const seenQuestions = new Set();
  for (const cat of ALL_CATEGORIES) {
    const filePath = resolve(ROOT, `content/kompendium/${cat}.txt`);
    const content = existsSync(filePath) ? readFileSync(filePath, 'utf8') : '';
    existingByCat.set(cat, content);
    const parsed = parseCompendiumFile(content);
    for (const row of parsed.rows) {
      const isWikidata = row.tags.includes('quelle::wikidata');
      const isReviewed = row.tags.includes('geprueft');
      if (!isWikidata || isReviewed) {
        seenQuestions.add(normalizeQuestion(row.question));
      }
    }
  }

  // Benötigte SPARQL-Abfragen laden
  const neededQueries = [...new Set(activePatterns.map((p) => p.queryKey))];
  const queryData = new Map();
  for (const qk of neededQueries) {
    queryData.set(qk, await loadQueryRows(qk, klexTitles, opts.cacheDir, opts.refresh));
  }

  // Muster ausführen, Dubletten vor dem Limit-Zuschnitt herausfiltern
  const generatedByCat = new Map(ALL_CATEGORIES.map((c) => [c, []]));
  const stats = [];
  const plannedNorms = new Set(seenQuestions);
  const plannedGuids = new Set();

  for (const pattern of activePatterns) {
    const rawRows = queryData.get(pattern.queryKey) ?? [];
    const built = pattern.build(rawRows, { klexSet });
    const accepted = [];
    for (const q of built) {
      if (accepted.length >= pattern.limit) break;
      const norm = normalizeQuestion(q.question);
      if (plannedNorms.has(norm) || plannedGuids.has(q.guid)) continue;
      plannedNorms.add(norm);
      plannedGuids.add(q.guid);
      accepted.push(q);
    }
    generatedByCat.get(pattern.category).push(...accepted);
    stats.push({ id: pattern.id, category: pattern.category, built: built.length, accepted: accepted.length, limit: pattern.limit });
  }

  console.log('\nErgebnis je Muster:');
  for (const s of stats) {
    console.log(`  ${s.id.padEnd(22)} (${s.category.padEnd(10)}): ${String(s.accepted).padStart(3)} übernommen (erzeugt: ${s.built}, Limit: ${s.limit})`);
  }

  const allAdded = [];
  console.log('\nZusammenfassung je Kategorie:');
  for (const cat of ALL_CATEGORIES) {
    const generated = generatedByCat.get(cat);
    if (generated.length === 0) continue;
    const catSeen = new Set(seenQuestions);
    const merged = mergeCompendiumFile(existingByCat.get(cat), cat, generated, catSeen);
    allAdded.push(...merged.added);
    console.log(`  ${cat.padEnd(12)}: ${merged.keptCount} behalten + ${merged.added.length} neu = ${merged.keptCount + merged.added.length}`);
    if (!opts.dryRun) {
      const filePath = resolve(ROOT, `content/kompendium/${cat}.txt`);
      writeFileSync(filePath, merged.text, 'utf8');
    }
  }
  console.log(`\nGesamt neu aus Wikidata: ${allAdded.length} Fragen${opts.dryRun ? ' (Probelauf, nichts geschrieben)' : ''}`);

  if (opts.sampleCount > 0 && allAdded.length > 0) {
    const sampled = [...allAdded]
      .sort((a, b) => hashString(`stichprobe::${a.guid}`) - hashString(`stichprobe::${b.guid}`))
      .slice(0, opts.sampleCount);
    console.log(`\n--- Stichprobe (${sampled.length} Fragen) ---`);
    sampled.forEach((q, idx) => {
      console.log(
        `${idx + 1}. **[${q.category}, Stufe ${q.level}]** ${q.question}\n   - **Richtig:** ${q.options[0]} | *Falsch:* ${q.options.slice(1).join(', ')}\n   - *Erklärung:* ${q.info}`,
      );
    });
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

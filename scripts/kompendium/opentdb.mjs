#!/usr/bin/env node
/*
 * Ruft geprüfte Fragen der Open Trivia DB (https://opentdb.com, CC BY-SA 4.0) für die fünf
 * freigegebenen Kategorien (Geography, Science & Nature, Animals, History, Mythology) ab,
 * legt Rohdaten, Kandidatenliste und Auswahlprotokoll außerhalb des Repos im Zwischenspeicher
 * ab und übernimmt geprüfte Übersetzungen ins Kompendium (`content/kompendium/*.txt`, #1090).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_CACHE = '/tmp/kompendium-cache/opentdb';
const RATE_LIMIT_MS = 5600;

export const ALLOWED_CATEGORIES = [
  { id: 22, name: 'Geography', defaultTarget: 'orte' },
  { id: 17, name: 'Science & Nature', defaultTarget: 'natur' },
  { id: 27, name: 'Animals', defaultTarget: 'natur' },
  { id: 23, name: 'History', defaultTarget: 'geschichte' },
  { id: 20, name: 'Mythology', defaultTarget: 'kunst' },
];

const COMPENDIUM_CATEGORIES = ['orte', 'geschichte', 'natur', 'kunst', 'sport', 'alltag'];

/** Deterministische 8-stellige Hash-Kennung aus der englischen Originalfrage. */
export function hashOriginalQuestion(englishQuestion) {
  return createHash('sha256').update(englishQuestion.trim()).digest('hex').slice(0, 8);
}

/** Automatische Vorfilterung offensichtlich ungeeigneter Fragen (je Grund protokolliert). */
function autoFilterReason(item) {
  const q = item.question;
  const all = `${q} ${item.correct_answer} ${item.incorrect_answers.join(' ')}`;

  // 1. US-spezifische Fragen (Bundesstaaten, Präsidenten, US-Sport, US-Politik)
  if (
    /\b(U\.?S\.?\s+state|United States\s+(state|president|constitution|congress|senate|supreme court|army|navy|civil war|revolutionary war)|American\s+(president|civil war|revolution|football|baseball|basketball|state)|NFL|NBA|MLB|NHL|Super Bowl|White House|Electoral College|Declaration of Independence|Gettysburg|Confederate|Union Army|50 states|state capital of|capital of (Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming))\b/i.test(
      all,
    )
  ) {
    return 'US-spezifisch';
  }

  // 2. Gewalt- und Kriegsdetails (Massenmord, Hinrichtungen, Folter, Waffen-Details)
  if (
    /\b(assassinated|assassination|massacre|genocide|holocaust|executed|execution|beheaded|guillotine|torture|suicide|serial killer|murdered|murderer|terrorist|bombing|atomic bomb|nuclear weapon|machine gun|rifle|pistol|sniper|casualties|death toll|killed in|bloodiest|concentration camp)\b/i.test(
      all,
    )
  ) {
    return 'Gewalt- oder Kriegsdetail';
  }

  // 3. Schnell veraltende Fakten (aktuelle Amtsinhaber, Einwohnerzahlen, Rekorde mit Jahresbezug)
  if (/\b(currently|as of 20\d\d|in 202\d|current president|current prime minister|population of .* in 20\d\d|most recent|latest)\b/i.test(q)) {
    return 'veraltender Fakt';
  }

  // 4. Popkultur / Videospiele / Filme / Marken in den eigentlich sachlichen Kategorien
  if (/\b(video game|Pokémon|Pokemon|Minecraft|Dungeons & Dragons|World of Warcraft|Harry Potter|Star Wars|Marvel|Disney|Netflix|YouTube|Twitter|Facebook|iPhone|PlayStation|Xbox|Nintendo)\b/i.test(all)) {
    return 'Popkultur/Marke';
  }

  return null;
}

function printHelp() {
  console.log(`Verwendung: node scripts/kompendium/opentdb.mjs [Optionen]

Lädt Fragen aus der Open Trivia DB (nur Kategorien 22, 17, 27, 23, 20), speichert Rohdaten,
Kandidatenliste und Auswahlprotokoll außerhalb des Repos und übernimmt geprüfte Übersetzungen.

Optionen:
  --cache <pfad>   Zwischenspeicher außerhalb des Repos (Standard: ${DEFAULT_CACHE})
  --fetch          Alle fünf Kategorien von opentdb.com abrufen und vorfiltern
  --status         Stand im Zwischenspeicher anzeigen
  --apply          Übersetzungen (<cache>/translations.json) ins Kompendium schreiben
                   und das vollständige Auswahlprotokoll erzeugen
  --sample [N]     N zufällige Stichproben (Original vs. Deutsch, Standard: 30) ausgeben
  --help           Diese Hilfe anzeigen
`);
}

function parseArgs(argv) {
  const args = { cache: DEFAULT_CACHE, mode: 'status', sampleCount: 30 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.mode = 'help';
    else if (a === '--fetch') args.mode = 'fetch';
    else if (a === '--status') args.mode = 'status';
    else if (a === '--apply') args.mode = 'apply';
    else if (a === '--sample') {
      args.mode = 'sample';
      if (argv[i + 1] && /^\d+$/.test(argv[i + 1])) args.sampleCount = Number(argv[++i]);
    } else if (a === '--cache' && argv[i + 1]) {
      args.cache = resolve(argv[++i]);
    } else {
      throw new Error(`Unbekannte Option: ${a}`);
    }
  }
  return args;
}

function assertOutsideRepo(cacheDir) {
  const rel = relative(ROOT, resolve(cacheDir));
  if (!rel.startsWith('..') && !rel.startsWith('/')) {
    throw new Error(`Der Zwischenspeicher (${cacheDir}) darf nicht innerhalb des Repos (${ROOT}) liegen!`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJsonWithRetry(url, label) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url);
    if (res.status === 429) {
      const wait = RATE_LIMIT_MS * attempt;
      console.error(`  [429] Rate-Limit bei ${label}, warte ${Math.round(wait / 1000)}s ...`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} bei ${label}`);
    }
    const data = await res.json();
    if (data.response_code === 5) {
      const wait = RATE_LIMIT_MS * attempt;
      console.error(`  [code 5] Rate-Limit bei ${label}, warte ${Math.round(wait / 1000)}s ...`);
      await sleep(wait);
      continue;
    }
    return data;
  }
  throw new Error(`Fehlgeschlagen nach 5 Versuchen: ${label}`);
}

async function fetchAllCategories(cacheDir) {
  mkdirSync(cacheDir, { recursive: true });
  const rawPath = resolve(cacheDir, 'raw.json');

  // 1. Zählungen je Kategorie abrufen
  const counts = {};
  for (const cat of ALLOWED_CATEGORIES) {
    const info = await fetchJsonWithRetry(`https://opentdb.com/api_count.php?category=${cat.id}`, `count ${cat.id}`);
    counts[cat.id] = info.category_question_count;
    console.log(`Kategorie ${cat.id} (${cat.name}): ${counts[cat.id].total_question_count} geprüfte Fragen`);
  }

  // 2. Sitzungs-Token holen
  const tokenRes = await fetchJsonWithRetry('https://opentdb.com/api_token.php?command=request', 'token');
  if (tokenRes.response_code !== 0 || !tokenRes.token) {
    throw new Error(`Konnte kein Sitzungs-Token abrufen: ${JSON.stringify(tokenRes)}`);
  }
  const token = tokenRes.token;
  console.log(`Sitzungs-Token erhalten. Starte Abruf (Pause ${RATE_LIMIT_MS / 1000}s je Anfrage)...`);

  const allQuestions = [];
  const seenHashes = new Set();

  for (const cat of ALLOWED_CATEGORIES) {
    const target = counts[cat.id].total_question_count;
    let fetchedInCat = 0;
    let batchSize = Math.min(50, target);
    console.log(`\n→ Lade Kategorie ${cat.id} (${cat.name}, Ziel: ${target})...`);

    while (fetchedInCat < target && batchSize >= 1) {
      await sleep(RATE_LIMIT_MS);
      const remaining = target - fetchedInCat;
      const amount = Math.min(batchSize, remaining);
      const url = `https://opentdb.com/api.php?amount=${amount}&category=${cat.id}&encode=url3986&token=${token}`;
      const data = await fetchJsonWithRetry(url, `cat ${cat.id} amount=${amount}`);

      if (data.response_code === 0 && Array.isArray(data.results)) {
        for (const r of data.results) {
          const question = decodeURIComponent(r.question).trim();
          const hash = hashOriginalQuestion(question);
          if (seenHashes.has(hash)) continue;
          seenHashes.add(hash);
          allQuestions.push({
            hash,
            guid: `bub:kompendium:otdb-${hash}`,
            category_id: cat.id,
            category_name: cat.name,
            default_target: cat.defaultTarget,
            type: decodeURIComponent(r.type),
            difficulty: decodeURIComponent(r.difficulty),
            question,
            correct_answer: decodeURIComponent(r.correct_answer).trim(),
            incorrect_answers: r.incorrect_answers.map((a) => decodeURIComponent(a).trim()),
          });
        }
        fetchedInCat += data.results.length;
        console.log(`  +${data.results.length} (gesamt in ${cat.name}: ${fetchedInCat}/${target})`);
        if (data.results.length < amount) break;
      } else if (data.response_code === 4) {
        console.log(`  Token leer für ${cat.name} bei ${fetchedInCat}/${target}.`);
        break;
      } else if (data.response_code === 1) {
        if (batchSize === 1) break;
        batchSize = Math.max(1, Math.floor(amount / 2));
        console.log(`  Weniger als ${amount} Fragen übrig, verkleinere Stapel auf ${batchSize}...`);
      } else {
        throw new Error(`Unerwarteter response_code ${data.response_code} bei cat ${cat.id}`);
      }
    }
  }

  const rawPayload = {
    fetchedAt: new Date().toISOString(),
    source: 'https://opentdb.com',
    license: 'CC BY-SA 4.0',
    categories: ALLOWED_CATEGORIES,
    counts,
    totalFetched: allQuestions.length,
    questions: allQuestions,
  };
  writeFileSync(rawPath, JSON.stringify(rawPayload, null, 2), 'utf8');
  console.log(`\nRohdaten gespeichert: ${rawPath} (${allQuestions.length} eindeutige Fragen)`);

  // Vorfilterung -> candidates.json + vorläufiges Protokoll
  const candidates = [];
  const autoRejected = [];
  for (const q of allQuestions) {
    const reason = autoFilterReason(q);
    if (reason) {
      autoRejected.push({ hash: q.hash, category_id: q.category_id, category_name: q.category_name, question: q.question, reason });
    } else {
      candidates.push(q);
    }
  }
  const candPath = resolve(cacheDir, 'candidates.json');
  writeFileSync(candPath, JSON.stringify({ totalCandidates: candidates.length, autoRejectedCount: autoRejected.length, candidates, autoRejected }, null, 2), 'utf8');
  console.log(`Kandidatenliste gespeichert: ${candPath} (${candidates.length} Kandidaten, ${autoRejected.length} automatisch vorgefiltert)`);

  writeProtocol(cacheDir, rawPayload, autoRejected, [], []);
}

function writeProtocol(cacheDir, rawPayload, autoRejected, manualRejected, accepted) {
  const acceptedByHash = new Set(accepted.map((a) => a.hash));
  const manualByHash = new Map(manualRejected.map((r) => [r.hash, r.reason]));
  const autoByHash = new Map(autoRejected.map((r) => [r.hash, r.reason]));

  const rejectedEntries = [];
  const reasonCounts = new Map();

  for (const q of rawPayload.questions) {
    if (acceptedByHash.has(q.hash)) continue;
    const reason = autoByHash.get(q.hash) ?? manualByHash.get(q.hash) ?? 'nicht ausgewählt (Auswahlkontingent / weniger passend für Kl. 3–7)';
    rejectedEntries.push({
      hash: q.hash,
      category_id: q.category_id,
      category_name: q.category_name,
      question: q.question,
      reason,
    });
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
  }

  const byCategory = {};
  for (const cat of ALLOWED_CATEGORIES) {
    const total = rawPayload.questions.filter((q) => q.category_id === cat.id).length;
    const kept = rawPayload.questions.filter((q) => q.category_id === cat.id && acceptedByHash.has(q.hash)).length;
    byCategory[cat.name] = { fetched: total, accepted: kept, rejected: total - kept };
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    fetched: rawPayload.questions.length,
    accepted: accepted.length,
    rejected: rejectedEntries.length,
    byCategory,
    reasons: Object.fromEntries([...reasonCounts.entries()].sort((a, b) => b[1] - a[1])),
  };

  writeFileSync(resolve(cacheDir, 'protocol.json'), JSON.stringify({ summary, rejected: rejectedEntries }, null, 2), 'utf8');

  const md = [
    '# Auswahlprotokoll Open Trivia DB (K3, #1090)',
    '',
    `- Abgerufen: **${summary.fetched}** Fragen aus 5 Kategorien`,
    `- Übernommen & übersetzt: **${summary.accepted}** Fragen`,
    `- Verworfen: **${summary.rejected}** Fragen`,
    '',
    '## Nach Kategorie',
    '',
    '| OpenTDB-Kategorie | Abgerufen | Übernommen | Verworfen |',
    '|---|---:|---:|---:|',
    ...Object.entries(byCategory).map(([name, c]) => `| ${name} | ${c.fetched} | ${c.accepted} | ${c.rejected} |`),
    '',
    '## Gründe für verworfene Fragen',
    '',
    '| Grund | Anzahl |',
    '|---|---:|',
    ...Object.entries(summary.reasons).map(([r, n]) => `| ${r} | ${n} |`),
    '',
    '## Einzelprotokoll verworfener Fragen',
    '',
    ...rejectedEntries.map((e) => `- \`${e.hash}\` [${e.category_name}] ${e.question} — **${e.reason}**`),
    '',
  ].join('\n');

  writeFileSync(resolve(cacheDir, 'protocol.md'), md, 'utf8');
  return summary;
}

function difficultyOfLevel(level) {
  if (level <= 2) return 1;
  if (level === 3) return 2;
  return 3;
}

function sanitizeCell(str) {
  return String(str ?? '')
    .replace(/[\t\r\n]+/g, ' ')
    .trim();
}

function applyTranslations(cacheDir) {
  const rawPath = resolve(cacheDir, 'raw.json');
  const candPath = resolve(cacheDir, 'candidates.json');
  const transPath = resolve(cacheDir, 'translations.json');
  const rejPath = resolve(cacheDir, 'rejections.json');

  if (!existsSync(rawPath) || !existsSync(transPath)) {
    throw new Error(`Fehlende Dateien im Cache (${cacheDir}): raw.json und translations.json werden benötigt.`);
  }
  const raw = JSON.parse(readFileSync(rawPath, 'utf8'));
  const cand = existsSync(candPath) ? JSON.parse(readFileSync(candPath, 'utf8')) : { autoRejected: [] };
  const translations = JSON.parse(readFileSync(transPath, 'utf8'));
  const manualRejected = existsSync(rejPath) ? JSON.parse(readFileSync(rejPath, 'utf8')) : [];

  const rawByHash = new Map(raw.questions.map((q) => [q.hash, q]));
  const grouped = new Map(COMPENDIUM_CATEGORIES.map((c) => [c, []]));

  for (const item of translations) {
    const orig = rawByHash.get(item.hash);
    if (!orig) throw new Error(`Unbekannter Hash in translations.json: ${item.hash}`);
    if (!COMPENDIUM_CATEGORIES.includes(item.category)) {
      throw new Error(`Ungültige Kategorie für ${item.hash}: ${item.category}`);
    }
    const level = Number(item.level);
    const difficulty = difficultyOfLevel(level);
    const guid = `bub:kompendium:otdb-${item.hash}`;
    const tags = item.tags.join(' ');
    const row = [
      guid,
      sanitizeCell(item.question),
      sanitizeCell(item.correct),
      sanitizeCell(item.wrong[0]),
      sanitizeCell(item.wrong[1]),
      sanitizeCell(item.wrong[2]),
      sanitizeCell(item.info),
      sanitizeCell(item.source),
      '',
      String(level),
      String(difficulty),
      item.category,
      tags,
    ].join('\t');
    grouped.get(item.category).push({ guid, row });
  }

  for (const cat of COMPENDIUM_CATEGORIES) {
    const filePath = resolve(ROOT, `content/kompendium/${cat}.txt`);
    const lines = readFileSync(filePath, 'utf8').split('\n');
    const header = [];
    const keptRows = [];
    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, '');
      if (!line) continue;
      if (line.startsWith('#')) {
        header.push(line);
        continue;
      }
      const guid = line.split('\t')[0];
      if (guid.startsWith('bub:kompendium:otdb-')) continue; // bestehende otdb-Zeilen neu schreiben
      keptRows.push(line);
    }
    const added = grouped.get(cat).map((x) => x.row);
    const output = [...header, ...keptRows, ...added].join('\n') + '\n';
    writeFileSync(filePath, output, 'utf8');
    console.log(`content/kompendium/${cat}.txt: ${keptRows.length} bestehend + ${added.length} neu (opentdb) = ${keptRows.length + added.length}`);
  }

  const summary = writeProtocol(cacheDir, raw, cand.autoRejected ?? [], manualRejected, translations);
  console.log(`\nAuswahlprotokoll aktualisiert: ${summary.fetched} abgerufen, ${summary.accepted} übernommen, ${summary.rejected} verworfen.`);
}

function showSample(cacheDir, count) {
  const raw = JSON.parse(readFileSync(resolve(cacheDir, 'raw.json'), 'utf8'));
  const translations = JSON.parse(readFileSync(resolve(cacheDir, 'translations.json'), 'utf8'));
  const rawByHash = new Map(raw.questions.map((q) => [q.hash, q]));

  // Deterministische Pseudo-Zufallsauswahl (stabil über Läufe hinweg)
  const shuffled = [...translations].sort((a, b) => {
    const ha = createHash('sha256').update(`sample-k3-${a.hash}`).digest('hex');
    const hb = createHash('sha256').update(`sample-k3-${b.hash}`).digest('hex');
    return ha.localeCompare(hb);
  });
  const picked = shuffled.slice(0, count);

  console.log('| # | Kat. / Kl. / St. | Englisches Original (OpenTDB) | Deutsche Fassung (Kompendium) |');
  console.log('|---:|---|---|---|');
  picked.forEach((t, i) => {
    const o = rawByHash.get(t.hash);
    const grade = t.tags.find((x) => x.startsWith('klasse::'))?.replace('klasse::', 'Kl. ') ?? '';
    const origCell = `${o.question} *(Antwort: ${o.correct_answer})*`.replace(/\|/g, '\\|');
    const deCell = `${t.question} *(Antwort: ${t.correct})*`.replace(/\|/g, '\\|');
    console.log(`| ${i + 1} | \`${t.category}\`, ${grade}, St. ${t.level} | ${origCell} | ${deCell} |`);
  });
}

function showStatus(cacheDir) {
  console.log(`Zwischenspeicher: ${cacheDir}`);
  for (const name of ['raw.json', 'candidates.json', 'translations.json', 'rejections.json', 'protocol.json', 'protocol.md']) {
    const p = resolve(cacheDir, name);
    console.log(`  ${existsSync(p) ? '✓' : '–'} ${name}`);
  }
  const protoPath = resolve(cacheDir, 'protocol.json');
  if (existsSync(protoPath)) {
    const { summary } = JSON.parse(readFileSync(protoPath, 'utf8'));
    console.log('\nProtokoll:', JSON.stringify(summary, null, 2));
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === 'help') {
    printHelp();
    return;
  }
  assertOutsideRepo(args.cache);
  if (args.mode === 'fetch') await fetchAllCategories(args.cache);
  else if (args.mode === 'apply') applyTranslations(args.cache);
  else if (args.mode === 'sample') showSample(args.cache, args.sampleCount);
  else showStatus(args.cache);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

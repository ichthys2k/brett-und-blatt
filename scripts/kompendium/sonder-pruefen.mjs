#!/usr/bin/env node
/*
 * Prüft Sonderkategorien im Kompendium (`content/kompendium/star-trek.txt`, `star-wars.txt`):
 * Anzahl, Stufenverteilung (1–5), Themen, Dubletten, Antwortlängen-Balance (#1102) und optional
 * Erreichbarkeit aller Quellen-Links per MediaWiki-API (`--links`, Zwischenspeicher in `/tmp/`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE_PATH = '/tmp/kompendium-cache/sonder-links.json';

const args = process.argv.slice(2);
const checkLinks = args.includes('--links');
const showLong = args.includes('--laenge');
const ids = args.filter((a) => !a.startsWith('--'));
const TARGETS = ids.length ? ids : ['star-trek', 'star-wars'];

const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const difficultyOf = (level) => (level <= 2 ? 1 : level === 3 ? 2 : 3);

function parseTxt(path) {
  const text = readFileSync(path, 'utf8');
  let columns = [];
  const rows = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line) continue;
    if (line.startsWith('#columns:')) {
      columns = line.slice('#columns:'.length).split('\t');
      continue;
    }
    if (line.startsWith('#')) continue;
    const cells = line.split('\t');
    const get = (name) => cells[columns.indexOf(name)] ?? '';
    rows.push({
      guid: get('guid'),
      question: get('Frage'),
      correct: get('Richtig'),
      wrong: [get('Falsch 1'), get('Falsch 2'), get('Falsch 3')],
      info: get('Erklärung'),
      source: get('Quelle'),
      image: get('Bild'),
      level: Number(get('Stufe')),
      difficulty: Number(get('Schwierigkeit')),
      category: get('Kategorie'),
      tags: get('Tags').split(/\s+/).filter(Boolean),
    });
  }
  return rows;
}

function wikiApiFor(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.hostname === 'de.wikipedia.org' && u.pathname.startsWith('/wiki/')) {
      return { api: 'https://de.wikipedia.org/w/api.php', title: decodeURIComponent(u.pathname.slice('/wiki/'.length)) };
    }
    if (u.hostname === 'en.wikipedia.org' && u.pathname.startsWith('/wiki/')) {
      return { api: 'https://en.wikipedia.org/w/api.php', title: decodeURIComponent(u.pathname.slice('/wiki/'.length)) };
    }
    if (u.hostname === 'memory-alpha.fandom.com' && u.pathname.startsWith('/de/wiki/')) {
      return { api: 'https://memory-alpha.fandom.com/de/api.php', title: decodeURIComponent(u.pathname.slice('/de/wiki/'.length)) };
    }
    if (u.hostname === 'memory-alpha.fandom.com' && u.pathname.startsWith('/wiki/')) {
      return { api: 'https://memory-alpha.fandom.com/api.php', title: decodeURIComponent(u.pathname.slice('/wiki/'.length)) };
    }
    if (u.hostname === 'jedipedia.fandom.com' && u.pathname.startsWith('/wiki/')) {
      return { api: 'https://jedipedia.fandom.com/api.php', title: decodeURIComponent(u.pathname.slice('/wiki/'.length)) };
    }
    if (u.hostname === 'starwars.fandom.com' && u.pathname.startsWith('/wiki/')) {
      return { api: 'https://starwars.fandom.com/api.php', title: decodeURIComponent(u.pathname.slice('/wiki/'.length)) };
    }
  } catch {
    return null;
  }
  return null;
}

async function verifyLinks(urls) {
  let cache = {};
  if (existsSync(CACHE_PATH)) {
    try {
      cache = JSON.parse(readFileSync(CACHE_PATH, 'utf8'));
    } catch {
      cache = {};
    }
  }
  const unique = [...new Set(urls)];
  const toCheck = unique.filter((u) => cache[u] === undefined);

  const byApi = new Map();
  const other = [];
  for (const url of toCheck) {
    const info = wikiApiFor(url);
    if (info) {
      if (!byApi.has(info.api)) byApi.set(info.api, []);
      byApi.get(info.api).push({ url, title: info.title.replace(/_/g, ' ') });
    } else {
      other.push(url);
    }
  }

  for (const [api, entries] of byApi) {
    for (let i = 0; i < entries.length; i += 40) {
      const batch = entries.slice(i, i + 40);
      const titles = batch.map((e) => e.title).join('|');
      const reqUrl = `${api}?action=query&titles=${encodeURIComponent(titles)}&redirects=1&format=json`;
      try {
        const res = await fetch(reqUrl, { headers: { 'User-Agent': 'BrettUndBlattKompendiumCheck/1.0' } });
        if (!res.ok) {
          for (const e of batch) cache[e.url] = `HTTP ${res.status}`;
          continue;
        }
        const data = await res.json();
        const normalizedMap = new Map((data.query?.normalized ?? []).map((n) => [n.from, n.to]));
        const redirectMap = new Map((data.query?.redirects ?? []).map((r) => [r.from, r.to]));
        const pages = Object.values(data.query?.pages ?? {});
        const missingSet = new Set(pages.filter((p) => 'missing' in p || 'invalid' in p).map((p) => p.title));
        const existingSet = new Set(pages.filter((p) => !('missing' in p) && !('invalid' in p)).map((p) => p.title));

        for (const e of batch) {
          let t = e.title;
          if (normalizedMap.has(t)) t = normalizedMap.get(t);
          if (redirectMap.has(t)) t = redirectMap.get(t);
          if (existingSet.has(t)) cache[e.url] = 'ok';
          else if (missingSet.has(t)) cache[e.url] = 'missing';
          else cache[e.url] = 'unknown';
        }
      } catch (err) {
        for (const e of batch) cache[e.url] = `err:${err.message}`;
      }
    }
  }

  for (const url of other) {
    try {
      const res = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'BrettUndBlattKompendiumCheck/1.0' } });
      cache[url] = res.ok ? 'ok' : `HTTP ${res.status}`;
    } catch (err) {
      cache[url] = `err:${err.message}`;
    }
  }

  mkdirSync(dirname(CACHE_PATH), { recursive: true });
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));

  return unique.filter((u) => cache[u] !== 'ok').map((u) => ({ url: u, status: cache[u] }));
}

let hadErrors = false;

for (const id of TARGETS) {
  const path = resolve(ROOT, `content/kompendium/${id}.txt`);
  if (!existsSync(path)) {
    console.log(`[${id}] Datei fehlt noch: ${path}`);
    continue;
  }
  const rows = parseTxt(path);
  const errors = [];
  const warnings = [];
  const levels = [0, 0, 0, 0, 0];
  const themes = new Map();
  const seenGuid = new Set();
  const seenQ = new Map();
  let strictLongest = 0;
  const longExamples = [];

  for (const r of rows) {
    if (!r.guid.startsWith(`bub:kompendium:${id}-`)) errors.push(`${r.guid}: ungültige guid`);
    if (seenGuid.has(r.guid)) errors.push(`${r.guid}: doppelte guid`);
    seenGuid.add(r.guid);
    if (r.category !== id) errors.push(`${r.guid}: Kategorie „${r.category}“ statt „${id}“`);
    if (!r.question.trim()) errors.push(`${r.guid}: Frage leer`);
    if (!r.info.trim()) errors.push(`${r.guid}: Erklärung leer`);
    if (!/^https?:\/\/\S+$/.test(r.source)) errors.push(`${r.guid}: ungültige Quelle „${r.source}“`);
    if (!Number.isInteger(r.level) || r.level < 1 || r.level > 5) errors.push(`${r.guid}: ungültige Stufe ${r.level}`);
    else levels[r.level - 1]++;
    if (r.difficulty !== difficultyOf(r.level)) errors.push(`${r.guid}: Schwierigkeit ${r.difficulty} passt nicht zu Stufe ${r.level}`);
    const opts = [r.correct, ...r.wrong];
    if (opts.some((o) => !o.trim())) errors.push(`${r.guid}: leere Antwort`);
    if (new Set(opts.map((o) => o.trim())).size !== 4) errors.push(`${r.guid}: doppelte Antwort`);

    const thema = r.tags.find((t) => t.startsWith(`thema::${id}::`));
    if (!thema) errors.push(`${r.guid}: Thema-Tag fehlt`);
    else themes.set(thema, (themes.get(thema) ?? 0) + 1);
    if (!r.tags.includes('quelle::eigen')) errors.push(`${r.guid}: quelle::eigen fehlt`);
    if (!r.tags.includes('typ::auswahl')) errors.push(`${r.guid}: typ::auswahl fehlt`);

    const nq = normalize(r.question);
    if (seenQ.has(nq)) errors.push(`${r.guid}: doppelte Frage zu ${seenQ.get(nq)}: „${r.question}“`);
    seenQ.set(nq, r.guid);

    const maxWrong = Math.max(...r.wrong.map((w) => w.length));
    if (r.correct.length > maxWrong) {
      strictLongest++;
      longExamples.push({ guid: r.guid, correct: r.correct, diff: r.correct.length - maxWrong, wrong: r.wrong });
    }

    const nc = normalize(r.correct);
    if (nc.length >= 5 && nq.includes(nc)) {
      warnings.push(`${r.guid}: Antwort „${r.correct}“ kommt im Fragetext vor`);
    }
  }

  const share = rows.length ? strictLongest / rows.length : 0;
  console.log(`\n=== ${id} (${rows.length} Fragen) ===`);
  console.log(`Stufen 1–5: ${levels.join(' / ')}`);
  console.log(`Antwortlänge strikt am längsten: ${strictLongest}/${rows.length} (${Math.round(share * 100)} %, Ziel ≤ 30 %, Limit 33 %)`);
  console.log('Themen:', [...themes.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.split('::')[2]}=${v}`).join(', '));

  if (share > 0.33) errors.push(`Antwortlänge überschreitet 33 % (${Math.round(share * 100)} %)`);
  if (showLong && longExamples.length) {
    console.log('Längste richtige Antworten (Top 25):');
    for (const ex of longExamples.sort((a, b) => b.diff - a.diff).slice(0, 25)) {
      console.log(`  ${ex.guid} (+${ex.diff}): "${ex.correct}" vs [${ex.wrong.map((w) => `"${w}"`).join(', ')}]`);
    }
  }

  if (warnings.length) {
    console.log(`Hinweise (${warnings.length}):`);
    for (const w of warnings.slice(0, 10)) console.log(`  ! ${w}`);
    if (warnings.length > 10) console.log(`  … und ${warnings.length - 10} weitere`);
  }

  if (checkLinks && rows.length) {
    const broken = await verifyLinks(rows.map((r) => r.source));
    if (broken.length) {
      for (const b of broken) errors.push(`Link defekt (${b.status}): ${b.url}`);
    } else {
      console.log(`Links geprüft: alle ${new Set(rows.map((r) => r.source)).size} eindeutigen Quellen-URLs erreichbar ✓`);
    }
  }

  if (errors.length) {
    hadErrors = true;
    console.log(`FEHLER (${errors.length}):`);
    for (const e of errors.slice(0, 30)) console.log(`  ✗ ${e}`);
    if (errors.length > 30) console.log(`  … und ${errors.length - 30} weitere`);
  } else {
    console.log('Prüfung bestanden ✓');
  }
}

if (hadErrors) process.exit(1);

#!/usr/bin/env node
/*
 * Übernimmt Bilder von Wikimedia Commons ins Fragen-Kompendium (#1093, K6):
 * prüft die Lizenz (Public Domain, PD-*, CC0, CC BY, CC BY-SA), lädt ein
 * Vorschau-Thumbnail, konvertiert es mit sharp in ein kompaktes WebP
 * (max. 640×480 px, < 200 KB) nach `content/kompendium/bilder/` und pflegt
 * den Urheber- und Lizenznachweis in `content/kompendium/bilder/lizenzen.json`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BILDER_DIR = resolve(ROOT, 'content/kompendium/bilder');
const LIZENZEN_PATH = resolve(BILDER_DIR, 'lizenzen.json');
const USER_AGENT = 'BrettUndBlatt/1.0 (https://spiele.lipponer.de)';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const MAX_BATCH = 50;
const MAX_WIDTH = 640;
const MAX_HEIGHT = 480;
const TARGET_MAX_BYTES = 100 * 1024;
const HARD_MAX_BYTES = 200 * 1024;
const DEFAULT_PAUSE_MS = 280;

const HINWEIS =
  'Lizenz- und Urhebernachweise für alle Bilder unter content/kompendium/bilder/ (Wikimedia Commons). Erzeugt und gepflegt mit scripts/kompendium/bild-uebernehmen.mjs.';

function printHelp() {
  console.log(`Aufruf:
  node scripts/kompendium/bild-uebernehmen.mjs --commons "File:..." --ziel <dateiname>.webp
  node scripts/kompendium/bild-uebernehmen.mjs --liste <pfad.json> [Optionen]

Optionen:
  --commons <Titel>     Wikimedia-Commons-Dateititel (z. B. "File:Flag_of_Germany.svg")
  --ziel <Datei>        Zieldateiname unter content/kompendium/bilder/ (endet auf .webp)
  --liste <Pfad>        JSON-Datei mit Array von { "commons": "File:...", "ziel": "name.webp" }
                        (oder Objekt mit Feld "bilder")
  --skip-existing       Bereits vorhandene Bilder mit Lizenzeintrag überspringen
  --pause <ms>          Pause zwischen Bild-Downloads in Millisekunden (Standard: ${DEFAULT_PAUSE_MS})
  --help, -h            Diese Hilfe anzeigen

Erlaubte Lizenzen:
  Public domain, PD-*, CC0, CC BY *, CC BY-SA * (kein NC, kein ND).
`);
}

async function loadSharp() {
  try {
    const mod = await import('sharp');
    return mod.default ?? mod;
  } catch {
    const req = createRequire(import.meta.url);
    const pnpmPath = resolve(ROOT, 'node_modules/.pnpm/node_modules/sharp');
    if (existsSync(pnpmPath)) {
      return req(pnpmPath);
    }
    throw new Error('Paket "sharp" nicht gefunden. Bitte zuerst `corepack pnpm install` ausführen.');
  }
}

function parseArgs(argv) {
  const opts = {
    commons: null,
    ziel: null,
    liste: null,
    skipExisting: false,
    pauseMs: DEFAULT_PAUSE_MS,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--commons') opts.commons = argv[++i];
    else if (arg === '--ziel') opts.ziel = argv[++i];
    else if (arg === '--liste') opts.liste = argv[++i];
    else if (arg === '--skip-existing') opts.skipExisting = true;
    else if (arg === '--pause') opts.pauseMs = Number(argv[++i]);
    else throw new Error(`Unbekannte Option: ${arg}`);
  }
  return opts;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripHtml(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function isLicenseAllowed(licenseShortName) {
  if (!licenseShortName) return false;
  const s = licenseShortName.trim();
  if (/(^|[\s-])(nc|nd)([\s-]|$)/i.test(s)) return false;
  return /^(public\s+domain|pd(?:-[\w.+/-]+)?|cc0(?:\s+[\w.+-]+)?|cc[\s-]by(?:-sa)?(?:\s+[\d.]+(?:\s+[\w.-]+)?)?)$/i.test(s);
}

function defaultLicenseUrl(license) {
  const low = license.toLowerCase();
  if (low.startsWith('cc0')) return 'https://creativecommons.org/publicdomain/zero/1.0/';
  if (low.startsWith('public domain') || low.startsWith('pd')) return 'https://creativecommons.org/publicdomain/mark/1.0/';
  return '';
}

function commonsPageUrl(title) {
  const underscored = title.replace(/ /g, '_');
  const encoded = encodeURIComponent(underscored).replace(/%3A/g, ':').replace(/%2F/g, '/');
  return `https://commons.wikimedia.org/wiki/${encoded}`;
}

async function fetchWithRetry(url, init = {}, maxRetries = 4) {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      ...init,
      headers: {
        'User-Agent': USER_AGENT,
        ...(init.headers ?? {}),
      },
    });
    if (res.ok) return res;
    if ((res.status === 429 || res.status === 503 || res.status === 502) && attempt < maxRetries) {
      attempt++;
      const retryAfter = Number(res.headers.get('retry-after')) || 0;
      const waitMs = Math.max(retryAfter * 1000, 1200 * attempt * attempt);
      console.warn(`  HTTP ${res.status} für ${url.slice(0, 80)}… – warte ${waitMs} ms (Versuch ${attempt}/${maxRetries})`);
      await sleep(waitMs);
      continue;
    }
    throw new Error(`HTTP ${res.status} ${res.statusText} für ${url}`);
  }
}

async function queryCommonsBatch(titles) {
  const params = new URLSearchParams({
    action: 'query',
    titles: titles.join('|'),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(MAX_WIDTH),
    redirects: '1',
    format: 'json',
  });
  const res = await fetchWithRetry(`${COMMONS_API}?${params.toString()}`);
  const data = await res.json();
  const query = data.query ?? {};

  const normMap = new Map();
  for (const n of query.normalized ?? []) normMap.set(n.from, n.to);
  const redirMap = new Map();
  for (const r of query.redirects ?? []) redirMap.set(r.from, r.to);

  const pageByTitle = new Map();
  for (const page of Object.values(query.pages ?? {})) {
    pageByTitle.set(page.title, page);
  }

  const result = new Map();
  for (const orig of titles) {
    let cur = orig;
    if (normMap.has(cur)) cur = normMap.get(cur);
    if (redirMap.has(cur)) cur = redirMap.get(cur);
    result.set(orig, pageByTitle.get(cur) ?? null);
  }
  return result;
}

async function convertToWebp(sharp, inputBuffer) {
  const base = sharp(inputBuffer, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(MAX_WIDTH, MAX_HEIGHT, { fit: 'inside', withoutEnlargement: true });

  const qualities = [80, 72, 64, 55, 45];
  let best = null;
  for (const quality of qualities) {
    const out = await base.clone().webp({ quality, effort: 5 }).toBuffer();
    best = out;
    if (out.length <= TARGET_MAX_BYTES) return out;
  }
  if (best.length >= HARD_MAX_BYTES) {
    throw new Error(`Konvertiertes WebP ist zu groß (${Math.round(best.length / 1024)} KB >= 200 KB)`);
  }
  return best;
}

function loadLizenzen() {
  if (!existsSync(LIZENZEN_PATH)) {
    return { hinweis: HINWEIS, bilder: [] };
  }
  const parsed = JSON.parse(readFileSync(LIZENZEN_PATH, 'utf8'));
  return {
    hinweis: parsed.hinweis || HINWEIS,
    bilder: Array.isArray(parsed.bilder) ? parsed.bilder : [],
  };
}

function saveLizenzen(data) {
  const sorted = [...data.bilder].sort((a, b) => a.file.localeCompare(b.file, 'en'));
  const payload = {
    hinweis: HINWEIS,
    bilder: sorted,
  };
  writeFileSync(LIZENZEN_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.liste && !opts.commons)) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }

  let items = [];
  if (opts.liste) {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), opts.liste), 'utf8'));
    items = Array.isArray(raw) ? raw : raw.bilder;
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error(`Keine Einträge in ${opts.liste} gefunden.`);
    }
  } else {
    if (!opts.commons || !opts.ziel) {
      throw new Error('Für Einzelübernahme müssen --commons und --ziel angegeben werden.');
    }
    items = [{ commons: opts.commons, ziel: opts.ziel }];
  }

  for (const item of items) {
    if (!item.commons || !item.ziel) {
      throw new Error(`Ungültiger Eintrag (braucht commons und ziel): ${JSON.stringify(item)}`);
    }
    if (!item.ziel.endsWith('.webp')) {
      throw new Error(`Zieldatei muss auf .webp enden: ${item.ziel}`);
    }
    if (!item.commons.startsWith('File:')) {
      item.commons = `File:${item.commons}`;
    }
  }

  mkdirSync(BILDER_DIR, { recursive: true });
  const sharp = await loadSharp();
  const lizenzen = loadLizenzen();
  const byFile = new Map(lizenzen.bilder.map((b) => [b.file, b]));

  const todo = opts.skipExisting
    ? items.filter((it) => !(existsSync(resolve(BILDER_DIR, it.ziel)) && byFile.has(it.ziel)))
    : items;

  console.log(`Zu übernehmen: ${todo.length} von ${items.length} Bildern.`);
  if (todo.length === 0) return;

  const failed = [];
  let succeeded = 0;

  for (let start = 0; start < todo.length; start += MAX_BATCH) {
    const batch = todo.slice(start, start + MAX_BATCH);
    const titles = batch.map((b) => b.commons);
    console.log(`\nAPI-Batch ${Math.floor(start / MAX_BATCH) + 1}: ${batch.length} Titel…`);
    const pages = await queryCommonsBatch(titles);

    for (const item of batch) {
      const page = pages.get(item.commons);
      if (!page || page.missing !== undefined || !page.imageinfo?.[0]) {
        console.error(`  FEHLER ${item.ziel}: Datei nicht gefunden (${item.commons})`);
        failed.push({ ...item, reason: 'nicht gefunden' });
        continue;
      }

      const info = page.imageinfo[0];
      const meta = info.extmetadata ?? {};
      const license = stripHtml(meta.LicenseShortName?.value ?? '');
      if (!isLicenseAllowed(license)) {
        console.error(`  FEHLER ${item.ziel}: Lizenz nicht erlaubt („${license || 'fehlt'}“) für ${page.title}`);
        failed.push({ ...item, reason: `Lizenz nicht erlaubt: ${license}` });
        continue;
      }

      const downloadUrl = info.thumburl || info.url;
      if (!downloadUrl) {
        console.error(`  FEHLER ${item.ziel}: Keine Download-URL für ${page.title}`);
        failed.push({ ...item, reason: 'keine URL' });
        continue;
      }

      try {
        const res = await fetchWithRetry(downloadUrl);
        const arrayBuf = await res.arrayBuffer();
        const webpBuf = await convertToWebp(sharp, Buffer.from(arrayBuf));
        const destPath = resolve(BILDER_DIR, item.ziel);
        writeFileSync(destPath, webpBuf);

        const rawTitle = stripHtml(meta.ObjectName?.value ?? '');
        const cleanTitle = rawTitle || page.title.replace(/^File:/, '').replace(/\.[^.]+$/, '');
        const author = stripHtml(meta.Artist?.value ?? '') || stripHtml(meta.Credit?.value ?? '') || 'Unbekannt (Wikimedia Commons)';
        const licenseUrl = stripHtml(meta.LicenseUrl?.value ?? '') || defaultLicenseUrl(license);

        byFile.set(item.ziel, {
          file: item.ziel,
          title: cleanTitle,
          source: commonsPageUrl(page.title),
          author,
          license,
          licenseUrl,
        });

        succeeded++;
        console.log(`  OK ${item.ziel} (${(webpBuf.length / 1024).toFixed(1)} KB, ${license})`);
      } catch (err) {
        console.error(`  FEHLER ${item.ziel}: ${err.message}`);
        failed.push({ ...item, reason: err.message });
      }

      if (opts.pauseMs > 0) await sleep(opts.pauseMs);
    }

    // Zwischenspeichern nach jedem Batch
    lizenzen.bilder = [...byFile.values()];
    saveLizenzen(lizenzen);
  }

  console.log(`\nFertig: ${succeeded} übernommen, ${failed.length} fehlgeschlagen.`);
  if (failed.length > 0) {
    console.error('Fehlgeschlagen:');
    for (const f of failed) console.error(`  - ${f.ziel} (${f.commons}): ${f.reason}`);
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

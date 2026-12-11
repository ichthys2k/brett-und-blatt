#!/usr/bin/env node
/**
 * Prototyp für Aufgaben aus Vorlagen mit der festen Stimme (#1505).
 *
 * Zerlegt einige Aufgabenvorlagen an den Platzhaltern in sprechbare Teile
 * (`speechParts` in der Engine), sammelt die festen Stücke und die eingesetzten
 * Werte und schreibt eine Hörprobe: Jede Aufgabe wird aus mehreren MP3s
 * zusammengesetzt, statt komplett auf die Browserstimme zu fallen.
 *
 * Aufruf:
 *   node scripts/vorleser/vorlagen-teile.mjs \
 *     --datei content/mathe/gym5/01-daten-erheben-darstellen-ablesen/vorlagen.txt \
 *     --guids bub:mathe:gym5-01:v-strichliste-vergleich,bub:mathe:gym5-01:v-strichliste-gesamt \
 *     --proben 12 --aus /tmp/opencode/vorleser-proto
 *
 * Danach rendern (Desktop, GPU):
 *   ~/tts-hoerprobe/qwen/bin/python scripts/vorleser/rendern.py \
 *     --arbeit /tmp/opencode/vorleser-proto/arbeit.json --out /tmp/opencode/vorleser-proto
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const VOICE = 'vorleser-kind';
const bundlePath = path.join(root, 'scripts/vorleser/_teile.mjs');

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const datei = path.resolve(root, arg('datei'));
const guids = arg('guids').split(',').map((s) => s.trim()).filter(Boolean);
const proben = Number(arg('proben', '12'));
const aus = path.resolve(arg('aus', '/tmp/opencode/vorleser-proto'));
const maxBeispiele = Number(arg('beispiele', '3'));

if (!datei || !fs.existsSync(datei)) {
  console.error('Fehlt: --datei <vorlagen.txt>');
  process.exit(2);
}
if (!guids.length) {
  console.error('Fehlt: --guids <guid,guid>');
  process.exit(2);
}

async function loadEngine() {
  const { build } = await import(path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js'));
  await build({
    stdin: {
      contents: [
        "export { compileTemplate, instantiate, speechParts } from './packages/engine/src/math/template';",
        "export { mathToSpeech } from './packages/engine/src/anki/speech';",
        "export { fieldText } from './packages/engine/src/anki/learnItems';",
        "export { Rng } from './packages/engine/src/random';",
      ].join('\n'),
      resolveDir: root,
      sourcefile: 'teile-einstieg.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundlePath,
    logLevel: 'error',
  });
  return import(bundlePath);
}

function fnv1a64(input) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

function parseAnkiTxt(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let columns = [];
  const rows = [];
  for (const line of lines) {
    if (line.startsWith('#columns:')) columns = line.slice('#columns:'.length).split('\t').map((s) => s.trim());
    else if (line.startsWith('#') || line.trim() === '') continue;
    else {
      const cells = line.split('\t');
      const row = {};
      columns.forEach((c, i) => {
        row[c] = cells[i] ?? '';
      });
      rows.push(row);
    }
  }
  return { columns, rows };
}

const { compileTemplate, instantiate, speechParts, mathToSpeech, fieldText, Rng } = await loadEngine();
const speechText = (text) => mathToSpeech(fieldText(text)).replace(/\s+/g, ' ').trim();

const { rows } = parseAnkiTxt(datei);
const wanted = rows.filter((r) => guids.includes(r.guid));
const missing = guids.filter((g) => !wanted.some((r) => r.guid === g));
if (missing.length) {
  console.error(`Nicht gefunden: ${missing.join(', ')}`);
  process.exit(2);
}

const work = new Map();
const examples = [];
let instanceCount = 0;
let splitCount = 0;
let fallbackCount = 0;
const fallbackGuids = new Set();

for (const row of wanted) {
  const template = compileTemplate({
    prompt: fieldText(row.Vorlage),
    variables: fieldText(row.Variablen),
    solution: fieldText(row.Lösung),
    format: fieldText(row.Format),
    conditions: fieldText(row.Bedingungen),
    errors: fieldText(row.Fehler),
    figure: fieldText(row.Bild),
  });
  let perRow = 0;
  for (let i = 0; i < proben; i++) {
    const task = instantiate(template, Rng.fromSeed(`${row.guid}#${i}`, 'vorlagen-teile'));
    if (!task) continue;
    instanceCount++;
    const parts = speechParts(template, task);
    if (!parts) {
      fallbackCount++;
      fallbackGuids.add(row.guid);
      continue;
    }
    splitCount++;
    const spokenParts = [];
    for (const part of parts) {
      const spoken = speechText(part.text);
      if (!spoken) continue;
      const hash = fnv1a64(`${VOICE}\n${spoken}`);
      work.set(hash, spoken);
      spokenParts.push({ kind: part.kind, text: part.text, spoken, hash });
    }
    if (perRow < maxBeispiele && spokenParts.length > 1) {
      examples.push({ guid: row.guid, prompt: task.prompt, parts: spokenParts });
      perRow++;
    }
  }
}

fs.mkdirSync(aus, { recursive: true });
const generated = new Date().toISOString().slice(0, 10);
const arbeit = { voice: VOICE, generated, items: [...work.entries()].map(([hash, text]) => ({ hash, text })).sort((a, b) => a.hash.localeCompare(b.hash)) };
fs.writeFileSync(path.join(aus, 'arbeit.json'), JSON.stringify(arbeit, null, 2) + '\n');
fs.writeFileSync(path.join(aus, 'beispiele.json'), JSON.stringify({ datei: path.relative(root, datei), examples }, null, 2) + '\n');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cards = examples
  .map((e, n) => {
    const parts = e.parts
      .map(
        (p, i) =>
          `<li><button data-play="${p.hash}">▶</button> <span class="spoken">${esc(p.spoken)}</span> <code>${p.kind}</code></li>`,
      )
      .join('');
    return `<article><h2>Aufgabe ${n + 1} <small>${esc(e.guid)}</small></h2>
<p class="prompt">${esc(e.prompt)}</p>
<p><button class="all" data-parts="${e.parts.map((p) => p.hash).join(',')}">Ganze Aufgabe aus Teilen</button>
<button class="browser" data-text="${esc(e.prompt)}">Browserstimme zum Vergleich</button></p>
<ol>${parts}</ol></article>`;
  })
  .join('\n');

const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Vorlagen mit fester Stimme (#1505)</title>
<style>
body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;line-height:1.5}
article{border:1px solid #ddd;border-radius:8px;padding:1rem 1.2rem;margin:1.2rem 0}
h2{margin:.2rem 0 .6rem;font-size:1.1rem}h2 small{font-weight:normal;color:#777;font-size:.75em}
.prompt{background:#f7f3ea;padding:.6rem .8rem;border-radius:6px}
button{cursor:pointer;border:1px solid #bbb;background:#fff;border-radius:6px;padding:.25rem .6rem;margin-right:.4rem}
button:hover{background:#eee}.spoken{font-weight:600}code{font-size:.75em;color:#888}
ol{margin:.3rem 0}li{margin:.15rem 0}
</style></head><body>
<h1>Vorlagen-Aufgaben mit der festen Stimme</h1>
<p>Prototyp (#1505): Der Aufgabentext wird an den Platzhaltern zerlegt und aus mehreren MP3s zusammengesetzt. Hörprobe: Klingt die Zusammensetzung natürlich, oder stören die Schnittstellen?</p>
<p><small>${examples.length} Beispiele aus ${path.relative(root, datei)} · ${arbeit.items.length} verschiedene Teile · ${splitCount} von ${instanceCount} Aufgaben zerlegt${fallbackCount ? `, ${fallbackCount} fallen zurück (${[...fallbackGuids].join(', ')})` : ''}</small></p>
${cards}
<audio id="player"></audio>
<script>
const player = document.getElementById('player');
let queue = [];
player.addEventListener('ended', () => { const next = queue.shift(); if (next) { player.src = next; player.play(); } });
document.querySelectorAll('button[data-play]').forEach((b) => b.addEventListener('click', () => {
  queue = []; player.src = b.dataset.play + '.mp3'; player.play();
}));
document.querySelectorAll('button.all').forEach((b) => b.addEventListener('click', () => {
  queue = b.dataset.parts.split(',').map((h) => h + '.mp3'); player.src = queue.shift(); player.play();
}));
document.querySelectorAll('button.browser').forEach((b) => b.addEventListener('click', () => {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(b.dataset.text.replace(/\\\\\\(|\\\\\\)/g, ''));
  u.lang = 'de-DE'; u.rate = 0.95; speechSynthesis.speak(u);
}));
</script>
</body></html>`;
fs.writeFileSync(path.join(aus, 'vorlagen-hoerprobe.html'), html);

console.log(
  JSON.stringify(
    {
      datei: path.relative(root, datei),
      aufgaben: instanceCount,
      zerlegt: splitCount,
      zurueckgefallen: fallbackCount,
      teile: arbeit.items.length,
      beispiele: examples.length,
      aus,
    },
    null,
    2,
  ),
);

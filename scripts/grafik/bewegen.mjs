#!/usr/bin/env node
/**
 * Bild-zu-Video mit dem lokalen ComfyUI (Wan 2.2 TI2V 5B, #1395).
 *
 * Lädt ein Standbild hoch, setzt Prompt, Zufallszahl, Größe und Bildzahl in den Workflow
 * `docs/grafik/comfyui-wan22-ti2v-5b.json`, reiht ihn in die Warteschlange von ComfyUI ein (andere Aufträge
 * laufen vorher fertig) und speichert die Einzelbilder als PNG in `--ziel`.
 *
 *   node scripts/grafik/bewegen.mjs --bild <png> --prompt "<Bewegung>" --ziel <Ordner> [--seed 1] [--frames 73] [--size 640 | --breite 480 --hoehe 640] [--steps 20]
 *
 * Danach macht `scripts/grafik/schleife.mjs` daraus eine nahtlose Schleife (WebM, animiertes WebP).
 * Anleitung: docs/grafik/lokal-erzeugen.md, Abschnitt „Bewegte Bilder“.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const server = args.server || 'http://127.0.0.1:8188';
if (!args.bild || !args.prompt || !args.ziel) {
  console.error('Aufruf: node scripts/grafik/bewegen.mjs --bild <png> --prompt "<Bewegung>" --ziel <Ordner> [--seed n] [--frames 73] [--size 640] [--steps 20]');
  process.exit(1);
}
const frames = Number(args.frames || 73);
if ((frames - 1) % 4 !== 0) throw new Error('--frames muss 4·k + 1 sein (z. B. 49, 73, 97).');
const size = Number(args.size || 640);
// Hochformat (z. B. Porträts 3:4 des Märchenstammtischs): --breite 480 --hoehe 640; sonst quadratisch --size.
const width = Number(args.breite || size);
const height = Number(args.hoehe || size);
if (width % 32 !== 0 || height % 32 !== 0) throw new Error('Breite und Höhe müssen Vielfache von 32 sein.');

const workflow = JSON.parse(await readFile(new URL('../../docs/grafik/comfyui-wan22-ti2v-5b.json', import.meta.url), 'utf8'));

// 1. Standbild hochladen.
const form = new FormData();
form.append('image', new Blob([await readFile(args.bild)], { type: 'image/png' }), `bewegt-${randomUUID().slice(0, 8)}-${basename(args.bild)}`);
form.append('overwrite', 'true');
const upload = await (await fetch(`${server}/upload/image`, { method: 'POST', body: form })).json();

// 2. Workflow füllen und einreihen.
workflow['5'].inputs.text = args.prompt;
workflow['7'].inputs.image = upload.subfolder ? `${upload.subfolder}/${upload.name}` : upload.name;
Object.assign(workflow['8'].inputs, { width, height, length: frames });
Object.assign(workflow['9'].inputs, { seed: Number(args.seed || 1), steps: Number(args.steps || 20) });
const started = Date.now();
const queued = await (await fetch(`${server}/prompt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: workflow, client_id: randomUUID() }) })).json();
if (!queued.prompt_id) throw new Error(`ComfyUI lehnt ab: ${JSON.stringify(queued)}`);
console.log(`eingereiht: ${queued.prompt_id}`);

// 3. Warten (ComfyUI arbeitet die Warteschlange der Reihe nach ab).
let entry;
for (;;) {
  await new Promise((done) => setTimeout(done, 3000));
  const history = await (await fetch(`${server}/history/${queued.prompt_id}`)).json();
  entry = history[queued.prompt_id];
  if (entry?.status?.completed || entry?.status?.status_str === 'error') break;
}
if (entry.status.status_str !== 'success') throw new Error(`Fehlgeschlagen: ${JSON.stringify(entry.status.messages?.at(-1))}`);

// 4. Einzelbilder holen.
await mkdir(args.ziel, { recursive: true });
const images = entry.outputs['11'].images;
for (const [i, img] of images.entries()) {
  const query = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder, type: img.type });
  const data = Buffer.from(await (await fetch(`${server}/view?${query}`)).arrayBuffer());
  await writeFile(join(args.ziel, `f${String(i).padStart(4, '0')}.png`), data);
}
const seconds = Math.round((Date.now() - started) / 1000);
await writeFile(join(args.ziel, 'auftrag.json'), JSON.stringify({ prompt: args.prompt, seed: Number(args.seed || 1), frames, width, height, steps: Number(args.steps || 20), seconds }, null, 2));
console.log(`${images.length} Bilder in ${args.ziel} (${seconds} s inkl. Warteschlange)`);

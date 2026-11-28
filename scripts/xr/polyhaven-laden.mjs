#!/usr/bin/env node
// Lädt CC0-Modelle und -Texturen von Poly Haven (https://polyhaven.com, alle Inhalte CC0) in einen
// Rohordner außerhalb des Repos (VR-Taverne T1, #908). Ins Repo kommt danach nur, was
// scripts/xr/modell-uebernehmen.mjs bzw. scripts/xr/textur-uebernehmen.mjs daraus macht.
//
//   node scripts/xr/polyhaven-laden.mjs <Zielordner> [--aufloesung 1k] <id> …
//
// Modelle: das glTF mit allen Begleitdateien; Texturen: Farbe, Normalen (GL) und ARM als JPG.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const API = 'https://api.polyhaven.com';
const HEADERS = { 'User-Agent': 'brett-und-blatt-modell-leitung' };
const argv = process.argv.slice(2);
const target = argv.shift();
if (!target) {
  console.error('Zielordner fehlt.');
  process.exit(1);
}
let res = '1k';
const ids = [];
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--aufloesung') res = argv[(i += 1)];
  else ids.push(argv[i]);
}

async function json(url) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

async function save(url, file) {
  // Nur Adressen von Poly Haven laden.
  if (!/^https:\/\/dl\.polyhaven\.org\//.test(url)) throw new Error(`unerwartete Adresse ${url}`);
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const data = Buffer.from(await r.arrayBuffer());
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  return data.length;
}

const meta = await json(`${API}/assets`);
for (const id of ids) {
  const info = meta[id];
  if (!info) throw new Error(`${id} gibt es bei Poly Haven nicht`);
  const files = await json(`${API}/files/${id}`);
  const dir = resolve(target, id);
  let bytes = 0;
  if (info.type === 2) {
    const gltf = files.gltf?.[res]?.gltf;
    if (!gltf) throw new Error(`${id}: kein glTF in ${res}`);
    bytes += await save(gltf.url, join(dir, `${id}.gltf`));
    for (const [path, inc] of Object.entries(gltf.include ?? {})) bytes += await save(inc.url, join(dir, path));
  } else {
    for (const map of ['Diffuse', 'nor_gl', 'arm']) {
      const f = files[map]?.[res]?.jpg;
      if (f) bytes += await save(f.url, join(dir, `${id}_${map}_${res}.jpg`));
    }
  }
  writeFileSync(join(dir, 'quelle.json'), JSON.stringify({ id, name: info.name, quelle: `https://polyhaven.com/a/${id}`, autoren: Object.keys(info.authors ?? {}), lizenz: 'CC0-1.0' }, null, 2));
  console.log(`✓ ${id} (${Math.round(bytes / 1024)} KB)`);
}

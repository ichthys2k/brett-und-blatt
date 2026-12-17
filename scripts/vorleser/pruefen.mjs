#!/usr/bin/env node
/**
 * Prüft, ob zu jedem festen Sprechtext der Mathe-Stufen eine MP3 vorliegt (#1506).
 *
 * Verglichen wird der aus dem Inhalt frisch berechnete Bestand (nicht nur das eingecheckte
 * Manifest) mit den Objekten in R2 bzw. dem lokalen Klang-Spiegel. So fällt auch neuer oder
 * geänderter Inhalt auf, für den noch niemand gerendert hat.
 *
 * Aufruf:
 *   node scripts/vorleser/pruefen.mjs            gegen R2; Exit 1 bei Lücke
 *   node scripts/vorleser/pruefen.mjs --lokal    gegen KLAENGE_DIR/vorleser
 *   node scripts/vorleser/pruefen.mjs --warnen   nur melden, immer Exit 0
 *
 * Zugangsdaten wie bei `hochladen.mjs`: scripts/vorleser/.env oder Umgebung.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareInventory, formatReport, manifestDrift } from './abgleich.mjs';
import { listKeys, loadEnv, r2Config } from './r2.mjs';
import { collectEntries } from './sammeln.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
loadEnv();

const args = new Set(process.argv.slice(2));
const lokal = args.has('--lokal');
const nurWarnen = args.has('--warnen');

const { entries } = await collectEntries();
const expected = new Map(entries.map((e) => [e.hash, { stufen: [...e.stufen] }]));

const manifestPath = path.join(root, 'apps/web/src/lib/vorleser-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// Bausteine der Aufgabenvorlagen (#1505): Der Katalog selbst ist nicht eingecheckt, also zählen die
// Hashes aus dem Manifest – jede davon muss eine MP3 haben.
for (const hash of Object.keys(manifest.parts ?? {})) {
  if (!expected.has(hash)) expected.set(hash, { stufen: ['Vorlagen'] });
}

// Ist der Katalog frisch gebaut (Deploy, lokal), muss er zum Manifest passen: sonst fehlen neue oder
// veraltete Bausteine, und Aufgaben fielen still auf die Browserstimme zurück.
const katalogPath = path.join(root, 'scripts/vorleser/katalog.json');
let katalogDrift = null;
if (fs.existsSync(katalogPath)) {
  const hashes = (JSON.parse(fs.readFileSync(katalogPath, 'utf8')).items ?? []).map((i) => i.hash).filter(Boolean);
  // Bausteine, die schon als fester Text im Manifest stehen, zählen mit; „veraltet“ betrifft nur `parts`.
  const all = new Set([...Object.keys(manifest.files ?? {}), ...Object.keys(manifest.parts ?? {})]);
  const parts = new Set(Object.keys(manifest.parts ?? {}));
  const katalogSet = new Set(hashes);
  katalogDrift = {
    missingInManifest: hashes.filter((h) => !all.has(h)),
    staleInManifest: [...parts].filter((h) => !katalogSet.has(h)),
  };
}

let keys;
if (lokal) {
  const basis = process.env.KLAENGE_DIR ? path.resolve(process.env.KLAENGE_DIR) : path.resolve(root, '../brett-und-blatt-klaenge');
  const dir = path.join(basis, 'vorleser');
  if (!fs.existsSync(dir)) {
    console.error(`Ordner fehlt: ${dir}`);
    process.exit(2);
  }
  keys = fs.readdirSync(dir).filter((f) => f.endsWith('.mp3'));
  console.log(`Lokal: ${keys.length} MP3s in ${dir}`);
} else {
  const config = r2Config();
  if (!config) {
    console.error('Fehlende Zugangsdaten: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (scripts/vorleser/.env oder Umgebung).');
    process.exit(2);
  }
  console.log(`Frage Objekte in R2 ab (${config.bucket}) …`);
  keys = await listKeys(config);
  console.log(`Im Bucket: ${keys.size} Objekte`);
}

const drift = manifestDrift({ contentHashes: expected.keys(), manifestHashes: [...Object.keys(manifest.files ?? {}), ...Object.keys(manifest.parts ?? {})] });

const result = compareInventory({ expected, keys });

// Neuaufnahmen (`ersatz.json`): Die neue Datei muss da sein, sonst bliebe der alte, falsche Klang im Umlauf.
const ersatzPath = path.join(root, 'scripts/vorleser/ersatz.json');
const ersatz = fs.existsSync(ersatzPath) ? JSON.parse(fs.readFileSync(ersatzPath, 'utf8')) : {};
const haveKeys = new Set([...keys].map((k) => (k.split('/').pop() ?? k)));
const ersatzMissing = Object.entries(ersatz).filter(([, file]) => !haveKeys.has(`${file}.mp3`)).map(([hash]) => hash);
if (ersatzMissing.length) console.log(`Neuaufnahmen fehlen: ${ersatzMissing.length} von ${Object.keys(ersatz).length}`);
console.log(formatReport(result, { drift }));
if (katalogDrift) {
  console.log(`Katalog der Vorlagen: ${katalogDrift.missingInManifest.length} Bausteine fehlen im Manifest, ${katalogDrift.staleInManifest.length} veraltet`);
}

const katalogOk = !katalogDrift || (katalogDrift.missingInManifest.length === 0 && katalogDrift.staleInManifest.length === 0);
if (result.missing.length === 0 && ersatzMissing.length === 0 && drift.missingInManifest.length === 0 && drift.staleInManifest.length === 0 && katalogOk) {
  console.log('Bestand vollständig, Manifest und Katalog passen zum Inhalt.');
  process.exit(0);
}

if (nurWarnen) {
  console.warn('Bestand unvollständig – nur Warnung (--warnen).');
  process.exit(0);
}
console.error('Bestand unvollständig. Bitte am Desktop rendern (scripts/vorleser/rendern.py), hochladen und das Manifest neu erzeugen (katalog-bauen.mjs, texte-sammeln.mjs).');
process.exit(1);

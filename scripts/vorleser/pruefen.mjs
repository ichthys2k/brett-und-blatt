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

const manifestPath = path.join(root, 'apps/web/src/lib/vorleser-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const drift = manifestDrift({ contentHashes: expected.keys(), manifestHashes: Object.keys(manifest.files ?? {}) });

const result = compareInventory({ expected, keys });
console.log(formatReport(result, { drift }));

if (result.missing.length === 0 && drift.missingInManifest.length === 0 && drift.staleInManifest.length === 0) {
  console.log('Bestand vollständig, Manifest passt zum Inhalt.');
  process.exit(0);
}

if (nurWarnen) {
  console.warn('Bestand unvollständig – nur Warnung (--warnen).');
  process.exit(0);
}
console.error('Bestand unvollständig. Bitte am Desktop rendern (scripts/vorleser/rendern.py), hochladen und das Manifest neu erzeugen (scripts/vorleser/texte-sammeln.mjs).');
process.exit(1);

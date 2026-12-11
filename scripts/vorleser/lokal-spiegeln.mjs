#!/usr/bin/env node
/**
 * Spiegelt Vorleser-MP3s in den lokalen R2-Bucket von `wrangler dev` (#1444).
 *
 * Miniflare simuliert R2 lokal, aber leer – ohne diesen Schritt bleibt der Vorleser im
 * lokalen Spieleserver stumm (die App fällt dann auf die Browserstimme zurück). Einmal
 * ausführen, danach liegen die Dateien im lokalen Bucket-Zustand von apps/server.
 *
 * Nutzt `wrangler r2 object put --local` (ein Prozess pro Datei, daher nur für lokale
 * Entwicklung gedacht; der Produktions-Upload läuft über scripts/vorleser/hochladen.mjs).
 *
 * Aufruf (aus dem Repo-Wurzelverzeichnis): node scripts/vorleser/lokal-spiegeln.mjs [--alle]
 * Ohne --alle werden nur die ersten 300 Dateien gespiegelt (reicht zum Reinhören).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const serverDir = path.join(root, 'apps/server');
const klaengeDir = process.env.KLAENGE_DIR ? path.resolve(process.env.KLAENGE_DIR) : path.resolve(root, '../brett-und-blatt-klaenge');
const localDir = path.join(klaengeDir, 'vorleser');
const alle = process.argv.includes('--alle');

if (!fs.existsSync(localDir)) {
  console.error(`Ordner fehlt: ${localDir}`);
  process.exit(1);
}

let files = fs.readdirSync(localDir).filter((f) => f.endsWith('.mp3'));
if (!alle) files = files.slice(0, 300);
console.log(`Spiegle ${files.length} von ${fs.readdirSync(localDir).filter((f) => f.endsWith('.mp3')).length} Dateien in den lokalen Bucket (${alle ? 'alle' : 'erste 300, --alle für mehr'}) …`);

let done = 0;
for (const file of files) {
  execFileSync(
    'corepack',
    ['pnpm', 'exec', 'wrangler', 'r2', 'object', 'put', `vorleser-brett-und-blatt/${file}`, '--local', '--file', path.join(localDir, file), '--content-type', 'audio/mpeg'],
    { cwd: serverDir, stdio: 'ignore' },
  );
  done++;
  if (done % 50 === 0) console.log(`… ${done}/${files.length}`);
}
console.log(`Fertig: ${done} Dateien im lokalen Bucket.`);

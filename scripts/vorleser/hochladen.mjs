#!/usr/bin/env node
/**
 * Lädt gerenderte Vorleser-MP3s zu R2 hoch (#1444).
 *
 * Die MP3s liegen nicht im Browser-Bundle, sondern im Bucket `vorleser-brett-und-blatt` – sonst würde
 * jeder Deploy mit jedem neuen Sprechtext größer. Ausgeliefert werden sie über den Spieleserver
 * (`GET /vorleser/<hash>.mp3`, `apps/server/src/index.ts`).
 *
 * Zugangsdaten aus scripts/vorleser/.env (gitignoriert) oder der Umgebung:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (Standard: vorleser-brett-und-blatt)
 *
 * Aufruf: node scripts/vorleser/hochladen.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listKeys, loadEnv, putObject, r2Config } from './r2.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
loadEnv();

const config = r2Config();
if (!config) {
  console.error('Fehlende Zugangsdaten: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (scripts/vorleser/.env oder Umgebung).');
  process.exit(1);
}

const KLAENGE_DIR = process.env.KLAENGE_DIR ? path.resolve(process.env.KLAENGE_DIR) : path.resolve(root, '../brett-und-blatt-klaenge');
const LOCAL_DIR = path.join(KLAENGE_DIR, 'vorleser');
const CONCURRENCY = 32;

async function main() {
  if (!fs.existsSync(LOCAL_DIR)) {
    console.error(`Ordner fehlt: ${LOCAL_DIR}`);
    process.exit(1);
  }
  const localFiles = fs.readdirSync(LOCAL_DIR).filter((f) => f.endsWith('.mp3'));
  console.log(`Lokal: ${localFiles.length} MP3s in ${LOCAL_DIR}`);
  console.log('Frage vorhandene Objekte im Bucket ab …');
  const existing = await listKeys(config);
  console.log(`Im Bucket: ${existing.size} Objekte`);
  const missing = localFiles.filter((f) => !existing.has(f));
  console.log(`Fehlend: ${missing.length}`);
  if (missing.length === 0) {
    console.log('Nichts zu tun.');
    return;
  }
  let done = 0;
  let failed = 0;
  const queue = [...missing];
  async function worker() {
    for (;;) {
      const file = queue.shift();
      if (!file) return;
      try {
        await putObject(config, file, fs.readFileSync(path.join(LOCAL_DIR, file)));
        done++;
      } catch (err) {
        failed++;
        console.error(String(err instanceof Error ? err.message : err));
      }
      if ((done + failed) % 200 === 0) console.log(`… ${done + failed}/${missing.length}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, missing.length) }, worker));
  console.log(`Fertig: ${done} hochgeladen, ${failed} fehlgeschlagen.`);
  if (failed > 0) process.exit(1);
}

await main();

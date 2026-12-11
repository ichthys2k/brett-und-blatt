#!/usr/bin/env node
/**
 * Erzeugt Manifest, Arbeitsliste und Bericht für den Vorleser (#1444).
 *
 * Ausgabe:
 *   apps/web/src/lib/vorleser-manifest.json  – Hash -> Hash (für die Web-App)
 *   scripts/vorleser/arbeit.json              – Arbeitsliste für rendern.py (hash, text)
 *   scripts/vorleser/bericht.json             – Zahlen/Übersicht
 *
 * Aufruf: node scripts/vorleser/texte-sammeln.mjs            (alle Mathe-Stufen)
 *         node scripts/vorleser/texte-sammeln.mjs gs1 gs2    (nur diese)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_STUFEN, VOICE, collectEntries } from './sammeln.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const stufen = process.argv.slice(2).length ? process.argv.slice(2) : ALL_STUFEN;
const { entries: list, scannedFiles, scannedNotes, skippedTemplates } = await collectEntries({ stufen });

const generated = new Date().toISOString().slice(0, 10);
const manifest = {
  voice: VOICE,
  generated,
  count: list.length,
  files: Object.fromEntries(list.map((e) => [e.hash, e.hash])),
};
const work = { voice: VOICE, generated, items: list.map(({ hash, text }) => ({ hash, text })) };
const report = {
  voice: VOICE,
  generated,
  stufen,
  scannedFiles,
  scannedNotes,
  skippedTemplateNotes: skippedTemplates,
  uniqueTexts: list.length,
  sample: list.slice(0, 20).map((e) => ({ hash: e.hash, text: e.text.slice(0, 120) })),
};

fs.mkdirSync(path.join(root, 'scripts/vorleser'), { recursive: true });
fs.writeFileSync(path.join(root, 'apps/web/src/lib/vorleser-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'scripts/vorleser/arbeit.json'), JSON.stringify(work, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'scripts/vorleser/bericht.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ scannedFiles, scannedNotes, skippedTemplateNotes: skippedTemplates, uniqueTexts: list.length }, null, 2));

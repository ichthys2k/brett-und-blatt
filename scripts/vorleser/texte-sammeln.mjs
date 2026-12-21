#!/usr/bin/env node
/**
 * Erzeugt Manifest, Arbeitsliste und Bericht für den Vorleser (#1444, #1505).
 *
 * Ausgabe:
 *   apps/web/src/lib/vorleser-manifest.json  – Hash -> Hash (für die Web-App), getrennt nach
 *                                              `files` (feste Texte aus dem Inhalt) und `parts`
 *                                              (Bausteine der Aufgabenvorlagen aus dem Katalog)
 *   scripts/vorleser/arbeit.json              – Arbeitsliste für rendern.py (hash, text)
 *   scripts/vorleser/bericht.json             – Zahlen/Übersicht
 *
 * Aufruf: node scripts/vorleser/texte-sammeln.mjs            (alle Mathe-Stufen)
 *         node scripts/vorleser/texte-sammeln.mjs gs1 gs2    (nur diese)
 *
 * Der Katalog der Vorlagen-Bausteine entsteht vorher mit `katalog-bauen.mjs` und steht in
 * `scripts/vorleser/katalog.json` (nicht im Repo). Fehlt er, enthält das Manifest nur die festen Texte.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_STUFEN, VOICE, collectEntries } from './sammeln.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const stufenArgs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const stufen = stufenArgs.length ? stufenArgs : ALL_STUFEN;
const { entries: list, scannedFiles, scannedNotes, skippedTemplates } = await collectEntries({ stufen });

/*
 * Bausteine der Aufgabenvorlagen (#1505) getrennt von den festen Texten halten: Die festen Texte
 * kommen aus dem Inhalt selbst, die Bausteine aus dem Katalog. So kann `pruefen.mjs` den Inhalt
 * weiterhin frisch gegen das Manifest abgleichen und die Bausteine gesondert prüfen.
 */
const katalogPath = path.join(root, 'scripts/vorleser/katalog.json');
const parts = [];
if (stufen.length === ALL_STUFEN.length && fs.existsSync(katalogPath)) {
  const known = new Set(list.map((e) => e.hash));
  for (const { hash, text } of JSON.parse(fs.readFileSync(katalogPath, 'utf8')).items ?? []) {
    if (!hash || !text || known.has(hash)) continue;
    known.add(hash);
    parts.push({ hash, text });
  }
}

// Neuaufnahmen (z. B. eine misslungene Aussprache): Hash -> neuer Dateiname. Der Hash allein ist im Browser
// unbegrenzt zwischengespeichert, darum bekommt die neue Aufnahme einen eigenen Namen (`<hash>-2`).
const ersatzPath = path.join(root, 'scripts/vorleser/ersatz.json');
const ersatz = fs.existsSync(ersatzPath) ? JSON.parse(fs.readFileSync(ersatzPath, 'utf8')) : {};
const fileOf = (hash) => ersatz[hash] ?? hash;

// `--nur-vorhandene`: ins Manifest nur Texte, deren MP3 im Klang-Repo (`KLAENGE_DIR/vorleser`) liegt. So zeigt das
// Manifest bei einem Teilstand nie auf fehlende Dateien; die App spricht den Rest mit der Browserstimme. Die Arbeitsliste
// (`arbeit.json`) bleibt vollständig, damit `rendern.py` weiter alles Fehlende findet.
const nurVorhandene = process.argv.includes('--nur-vorhandene');
const klangDir = path.join(process.env.KLAENGE_DIR ?? path.join(root, '../brett-und-blatt-klaenge'), 'vorleser');
const vorhanden = (hash) => !nurVorhandene || fs.existsSync(path.join(klangDir, `${fileOf(hash)}.mp3`));
const manifestList = list.filter((e) => vorhanden(e.hash));
const manifestParts = parts.filter((p) => vorhanden(p.hash));

const generated = new Date().toISOString().slice(0, 10);
const manifest = {
  voice: VOICE,
  generated,
  count: manifestList.length + manifestParts.length,
  files: Object.fromEntries(manifestList.map((e) => [e.hash, fileOf(e.hash)])),
  ...(manifestParts.length ? { parts: Object.fromEntries(manifestParts.map((p) => [p.hash, fileOf(p.hash)])) } : {}),
};
const work = { voice: VOICE, generated, items: [...list, ...parts].map(({ hash, text }) => ({ hash, text })) };
const report = {
  voice: VOICE,
  generated,
  stufen,
  scannedFiles,
  scannedNotes,
  skippedTemplateNotes: skippedTemplates,
  katalogParts: parts.length,
  uniqueTexts: list.length + parts.length,
  sample: list.slice(0, 20).map((e) => ({ hash: e.hash, text: e.text.slice(0, 120) })),
};

fs.mkdirSync(path.join(root, 'scripts/vorleser'), { recursive: true });
fs.writeFileSync(path.join(root, 'apps/web/src/lib/vorleser-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'scripts/vorleser/arbeit.json'), JSON.stringify(work, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'scripts/vorleser/bericht.json'), JSON.stringify(report, null, 2) + '\n');
console.log(
  JSON.stringify(
    { scannedFiles, scannedNotes, skippedTemplateNotes: skippedTemplates, katalogParts: parts.length, uniqueTexts: list.length + parts.length },
    null,
    2,
  ),
);

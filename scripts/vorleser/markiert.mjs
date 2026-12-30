#!/usr/bin/env node
/**
 * Holt die im Spiel als falsch markierten Sätze (`pruefung/` im R2-Bucket) und bereitet die Neuaufnahme vor.
 *
 *   node scripts/vorleser/markiert.mjs              zeigt die Liste und schreibt scripts/vorleser/markiert.json
 *   node scripts/vorleser/markiert.mjs --ersatz     trägt für Vorleser-Aufnahmen neue Dateinamen in ersatz.json ein
 *                                                   (danach: rendern.py --nur-ersatz --seed <anderer als zuvor>)
 *   node scripts/vorleser/markiert.mjs --erledigt <id …>   löscht erledigte Markierungen (erst nach der Veröffentlichung)
 *
 * Zugang: die Schlüsseldatei aus der App (`#/betreiber` → „Schlüsseldatei für den PC“), gesucht in VORLESER_PRUEF_DATEI
 * oder ~/Downloads/vorleser-pruefung.schluessel. Damit lassen sich nur Markierungen lesen, setzen und löschen.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const SERVER = 'https://brett-und-blatt.lipponer.workers.dev';

/** Nächster freier Name je markierter Vorleser-Aufnahme: `<hash>` → `<hash>-2`, `<hash>-2` → `<hash>-3`. */
export function nextReplacements(marks, ersatz) {
  const next = { ...ersatz };
  const skipped = [];
  for (const mark of marks) {
    // Bei Bausteinen ist offen, welcher falsch klingt: Das entscheidet ein Mensch (Notiz, Anhören).
    if (mark.kind !== 'vorleser' || mark.files.length !== 1) {
      skipped.push(mark);
      continue;
    }
    const [, hash, n] = /^([0-9a-f]{16})(?:-(\d+))?$/.exec(mark.files[0]) ?? [];
    if (!hash) {
      skipped.push(mark);
      continue;
    }
    const current = Number(/-(\d+)$/.exec(next[hash] ?? '')?.[1] ?? 1);
    // Schon eine neuere Fassung eingetragen (zweiter Lauf, alte Markierung): nichts hochzählen.
    if (current <= Number(n ?? 1)) next[hash] = `${hash}-${current + 1}`;
  }
  return { ersatz: next, skipped };
}

async function main() {
  const file = process.env.VORLESER_PRUEF_DATEI ?? path.join(os.homedir(), 'Downloads/vorleser-pruefung.schluessel');
  if (!fs.existsSync(file)) {
    console.error(`Keine Schlüsseldatei (${file}). In der App unter #/betreiber herunterladen.`);
    process.exit(1);
  }
  const token = fs.readFileSync(file, 'utf8').trim();
  const server = process.env.VITE_GAME_SERVER ?? SERVER;
  const call = async (method, suffix = '') => {
    const response = await fetch(`${server}/betreiber/vorleser${suffix}`, { method, headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Spieleserver: ${response.status} ${await response.text()}`);
    return response.json();
  };
  const args = process.argv.slice(2);
  if (args[0] === '--erledigt') {
    for (const id of args.slice(1)) {
      if (!/^[0-9a-f]{16}$/.test(id)) throw new Error(`Keine Kennung: ${id}`);
      await call('DELETE', `/${id}`);
      console.log(`erledigt: ${id}`);
    }
    return;
  }
  const { marks } = await call('GET');
  marks.sort((a, b) => a.at.localeCompare(b.at));
  fs.writeFileSync(path.join(dir, 'markiert.json'), `${JSON.stringify(marks, null, 2)}\n`);
  for (const m of marks) console.log([m.id, m.kind, m.reason, m.files.join('+') || '-', JSON.stringify(m.text), m.note ? JSON.stringify(m.note) : ''].join('  '));
  console.log(`${marks.length} markiert.`);
  if (args.includes('--ersatz')) {
    const file = path.join(dir, 'ersatz.json');
    const before = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { ersatz, skipped } = nextReplacements(marks, before);
    fs.writeFileSync(file, `${JSON.stringify(Object.fromEntries(Object.entries(ersatz).sort()), null, 2)}\n`);
    console.log(`${Object.keys(ersatz).filter((k) => ersatz[k] !== before[k]).length} neue Einträge in ersatz.json.`);
    if (skipped.length) console.log(`${skipped.length} von Hand: ${skipped.map((m) => m.id).join(' ')} (Bausteine, Figuren, Ansager oder ohne Aufnahme).`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

#!/usr/bin/env node
// Führt die Einzeleinträge aus docs/chronik/*.md in docs/CHRONIK.md zusammen
// (neueste zuerst, direkt nach der Einleitung) und löscht die Einzeldateien.
// `--pruefen` prüft nur Dateinamen und Form, ohne etwas zu ändern.
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const ordner = join(wurzel, 'docs/chronik');
const chronik = join(wurzel, 'docs/CHRONIK.md');
const NAME = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/;

export function eintraegeLesen(dir = ordner) {
  const dateien = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().reverse();
  const fehler = [];
  const eintraege = dateien.map((datei) => {
    if (!NAME.test(datei)) fehler.push(`${datei}: Name muss <JJJJ-MM-TT>-<name>.md sein`);
    const text = readFileSync(join(dir, datei), 'utf8').trim();
    if (!text.startsWith('**')) fehler.push(`${datei}: muss mit **Datum – Titel …** beginnen`);
    if (/\n\s*\n/.test(text)) fehler.push(`${datei}: nur ein Absatz (keine Leerzeile)`);
    return { datei, text };
  });
  return { eintraege, fehler };
}

export function einfuegen(chronikText, eintraege) {
  if (eintraege.length === 0) return chronikText;
  const teile = chronikText.split('\n\n');
  // teile[0] = Überschrift, teile[1] = Einleitung, danach die Einträge
  const kopf = teile.slice(0, 2).join('\n\n');
  const rest = teile.slice(2).join('\n\n');
  return `${kopf}\n\n${eintraege.map((e) => e.text).join('\n\n')}\n\n${rest}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const nurPruefen = process.argv.includes('--pruefen');
  const { eintraege, fehler } = eintraegeLesen();
  if (fehler.length) {
    console.error(fehler.join('\n'));
    process.exit(1);
  }
  console.log(`${eintraege.length} Einzeleintrag/-einträge`);
  if (nurPruefen || eintraege.length === 0) process.exit(0);
  writeFileSync(chronik, einfuegen(readFileSync(chronik, 'utf8'), eintraege));
  for (const e of eintraege) unlinkSync(join(ordner, e.datei));
  console.log('In docs/CHRONIK.md eingefügt, Einzeldateien gelöscht.');
}

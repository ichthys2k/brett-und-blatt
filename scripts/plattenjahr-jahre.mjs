#!/usr/bin/env node
// Erzeugt packages/games/record-year/src/edition1-years.ts aus der Jahrestabelle von Edition 1 (liegt außerhalb
// des Repos). Ins Repo kommen nur Fingerabdrücke der Spotify-Kennungen und die Jahre, keine Titel oder Kennungen.
// Aufruf: node scripts/plattenjahr-jahre.mjs <hitster-edition1-jahre.csv>
import { readFileSync, writeFileSync } from 'node:fs';
import { songKey } from '../packages/games/record-year/src/song-key.ts';

const source = process.argv[2];
if (!source) throw new Error('Aufruf: node scripts/plattenjahr-jahre.mjs <hitster-edition1-jahre.csv>');
const [head, ...rows] = readFileSync(source, 'utf8').trim().split(/\r?\n/).map((line) => line.split(';'));
const id = head.indexOf('Spotify_ID');
const year = head.indexOf('Jahr_Hitster');
if (id < 0 || year < 0) throw new Error('Spalten Spotify_ID und Jahr_Hitster fehlen.');
const entries = rows.map((row) => [songKey(`spotify:track:${row[id]}`), Number(row[year])]).sort(([a], [b]) => a.localeCompare(b));
if (new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error('Doppelte Lieder oder gleiche Fingerabdrücke.');
if (entries.some(([, y]) => !Number.isInteger(y) || y < 1900 || y > 2100)) throw new Error('Ungültiges Jahr.');
writeFileSync(
  new URL('../packages/games/record-year/src/edition1-years.ts', import.meta.url),
  `// Erzeugt mit scripts/plattenjahr-jahre.mjs – nicht von Hand ändern.\nexport const EDITION1_YEARS: Readonly<Record<string, number>> = {\n${entries.map(([key, y]) => `  '${key}': ${y},`).join('\n')}\n};\n`,
);
console.log(`${entries.length} Jahre geschrieben.`);

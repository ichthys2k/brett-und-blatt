#!/usr/bin/env node
/*
 * Antwortlänge angleichen (#1102): Bei Wikidata-Fragen, deren richtige Antwort länger ist als jede falsche, wird die
 * kürzeste falsche Antwort durch eine gleich lange oder längere ersetzt (Helfer `balanceWrongByLength` aus
 * `wikidata-muster.mjs`, derselbe wie im Generator). Richtige Antwort, Kennung und alle übrigen Felder bleiben unverändert;
 * Notizen mit dem Tag `geprueft` und alle nicht-Wikidata-Notizen werden nicht angefasst.
 *
 *   node scripts/kompendium/laenge-angleichen.mjs [--schreiben]
 *
 * Ohne `--schreiben` nur Zählung. Die Pools der falschen Antworten stammen aus den vorhandenen Fragen desselben Musters.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANIMAL_EXTRA_GROUPS, balanceWrongByLength } from './wikidata-muster.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CATEGORIES = ['orte', 'geschichte', 'natur', 'kunst', 'sport', 'alltag'];
const write = process.argv.includes('--schreiben');
const PATTERNS = new Set(['tierklasse', 'elem-sym', 'sym-elem', 'planet-pos', 'mond-planet', 'bauwerk', 'erfinder']);

let total = 0;
for (const cat of CATEGORIES) {
  const path = resolve(ROOT, `content/kompendium/${cat}.txt`);
  const lines = readFileSync(path, 'utf8').split('\n');
  const rows = lines.map((line) => (line && !line.startsWith('#') ? line.split('\t') : null));
  const patternOf = (cells) => /^bub:kompendium:wd-Q\d+-(.+)$/.exec(cells[0])?.[1];
  const pools = new Map();
  for (const cells of rows) {
    const id = cells && patternOf(cells);
    if (!id || !PATTERNS.has(id)) continue;
    const pool = pools.get(id) ?? new Set();
    for (const i of [2, 3, 4, 5]) pool.add(cells[i]);
    pools.set(id, pool);
  }
  let changed = 0;
  rows.forEach((cells, index) => {
    const id = cells && patternOf(cells);
    if (!id || !PATTERNS.has(id) || cells[12].split(/\s+/).includes('geprueft')) return;
    const pool = id === 'tierklasse' ? ANIMAL_EXTRA_GROUPS : [...pools.get(id)];
    const qid = /^bub:kompendium:wd-(Q\d+)-/.exec(cells[0])[1];
    const wrong = balanceWrongByLength(`${qid}:${id}`, cells[2], [cells[3], cells[4], cells[5]], pool);
    if (wrong.some((w, i) => w !== cells[3 + i])) {
      [cells[3], cells[4], cells[5]] = wrong;
      lines[index] = cells.join('\t');
      changed++;
    }
  });
  if (changed) console.log(`${cat}: ${changed} Fragen angepasst`);
  total += changed;
  if (write && changed) writeFileSync(path, lines.join('\n'));
}
console.log(`${total} Fragen ${write ? 'geändert' : 'würden geändert (mit --schreiben übernehmen)'}`);

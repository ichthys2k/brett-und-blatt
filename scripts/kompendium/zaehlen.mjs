#!/usr/bin/env node
/*
 * Zählt alle Fragen im Kompendium (`content/kompendium/*.txt`) und gibt eine Übersicht
 * nach Kategorie × Stufe × Klasse × Quelle aus (für K2–K4 und die Review, #1088).
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CATEGORIES = ['orte', 'geschichte', 'natur', 'kunst', 'sport', 'alltag'];
const LEVELS = ['1', '2', '3', '4', '5'];
const GRADES = ['3', '4', '5', '6', '7'];
const SOURCES = ['eigen', 'wikidata', 'opentdb'];

function parseFile(category) {
  const path = resolve(ROOT, `content/kompendium/${category}.txt`);
  const text = readFileSync(path, 'utf8');
  let columns = [];
  const rows = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line) continue;
    if (line.startsWith('#columns:')) {
      columns = line.slice('#columns:'.length).split('\t');
      continue;
    }
    if (line.startsWith('#')) continue;
    const cells = line.split('\t');
    const level = cells[columns.indexOf('Stufe')]?.trim() ?? '';
    const tags = (cells[columns.indexOf('Tags')] ?? '').split(/\s+/).filter(Boolean);
    const grade = tags.find((t) => t.startsWith('klasse::'))?.slice('klasse::'.length) ?? '?';
    const source = tags.find((t) => t.startsWith('quelle::'))?.slice('quelle::'.length) ?? '?';
    const answers = ['Richtig', 'Falsch 1', 'Falsch 2', 'Falsch 3'].map((name) => cells[columns.indexOf(name)] ?? '');
    const longestWrong = Math.max(...answers.slice(1).map((a) => a.length));
    const lengthRank = answers[0].length > longestWrong ? 'strikt' : answers[0].length === longestWrong ? 'gleich' : 'kuerzer';
    rows.push({ level, grade, source, lengthRank });
  }
  return rows;
}

const pad = (value, width, right = true) => (right ? String(value).padStart(width) : String(value).padEnd(width));

function printTable(title, colHeaders, matrix) {
  console.log(`\n${title}`);
  const catWidth = 12;
  const colWidth = Math.max(8, ...colHeaders.map((h) => h.length + 2));
  const head = [pad('Kategorie', catWidth, false), ...colHeaders.map((h) => pad(h, colWidth)), pad('Summe', 7)].join(' ');
  console.log(head);
  console.log('-'.repeat(head.length));
  const totals = new Array(colHeaders.length).fill(0);
  let grand = 0;
  for (const cat of CATEGORIES) {
    const counts = matrix.get(cat);
    const sum = counts.reduce((a, b) => a + b, 0);
    counts.forEach((n, i) => {
      totals[i] += n;
    });
    grand += sum;
    console.log([pad(cat, catWidth, false), ...counts.map((n) => pad(n, colWidth)), pad(sum, 7)].join(' '));
  }
  console.log('-'.repeat(head.length));
  console.log([pad('Gesamt', catWidth, false), ...totals.map((n) => pad(n, colWidth)), pad(grand, 7)].join(' '));
}

const byCat = new Map(CATEGORIES.map((c) => [c, parseFile(c)]));
const countBy = (keys, pick) => new Map(CATEGORIES.map((c) => [c, keys.map((k) => byCat.get(c).filter((r) => pick(r) === k).length)]));

const total = [...byCat.values()].reduce((a, rows) => a + rows.length, 0);
console.log(`Kompendium – gesamt: ${total} Fragen (${CATEGORIES.length} Kategorien)`);

printTable(
  'Kategorie × Stufe',
  LEVELS.map((l) => `Stufe ${l}`),
  countBy(LEVELS, (r) => r.level),
);
printTable(
  'Kategorie × Klasse (ab)',
  GRADES.map((g) => `Kl. ${g}`),
  countBy(GRADES, (r) => r.grade),
);
printTable(
  'Kategorie × Quelle',
  SOURCES,
  countBy(SOURCES, (r) => r.source),
);

/*
 * Antwortlänge (#1102): Anteil der Fragen, bei denen die richtige Antwort strikt länger ist als jede falsche. Reiner Zufall
 * ergäbe 25 %; das Ziel liegt bei höchstens 30 %, der Test in `tests/inhalte-anki.test.ts` lässt höchstens 33 % zu.
 */
const share = (rows, rank) => (rows.length ? `${Math.round((100 * rows.filter((r) => r.lengthRank === rank).length) / rows.length)} %` : '–');
console.log('\nAntwortlänge: richtige Antwort strikt am längsten / gleich lang wie die längste falsche');
for (const cat of CATEGORIES) {
  const rows = byCat.get(cat);
  const bySource = SOURCES.map((src) => `${src} ${share(rows.filter((r) => r.source === src), 'strikt')}`).join(', ');
  console.log(`${pad(cat, 12, false)} ${pad(share(rows, 'strikt'), 6)} / ${pad(share(rows, 'gleich'), 5)}   (${bySource})`);
}
const allRows = [...byCat.values()].flat();
console.log(`${pad('Gesamt', 12, false)} ${pad(share(allRows, 'strikt'), 6)} / ${pad(share(allRows, 'gleich'), 5)}`);

const SPECIAL_CATEGORIES = ['star-trek', 'star-wars'];
console.log('\nSonderkategorien (Stufe 1–5 / Antwortlänge strikt am längsten)');
for (const cat of SPECIAL_CATEGORIES) {
  const rows = parseFile(cat);
  const byLevel = LEVELS.map((l) => pad(rows.filter((r) => r.level === l).length, 4)).join(' ');
  console.log(`${pad(cat, 12, false)} ${byLevel}   Summe ${pad(rows.length, 4)}   (${share(rows, 'strikt')} strikt / ${share(rows, 'gleich')} gleich)`);
}

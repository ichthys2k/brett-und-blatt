import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const bundlePath = path.join(root, 'scripts/vorleser/_teile.mjs');

/** Bündelt die Engine-Funktionen selbst, damit der Katalog auch in der CI ohne Vorlauf läuft. */
async function loadEngine() {
  const { build } = await import(path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js'));
  await build({
    stdin: {
      contents: [
        "export { compileTemplate, instantiate, speechParts } from './packages/engine/src/math/template';",
        "export { mathToSpeech, speechBlocks, numberToWords } from './packages/engine/src/anki/speech';",
        "export { fieldText, deriveItems } from './packages/engine/src/anki/learnItems';",
        "export { Rng } from './packages/engine/src/random';",
      ].join('\n'),
      resolveDir: root,
      sourcefile: 'katalog-einstieg.ts',
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundlePath,
    logLevel: 'error',
  });
  return import(bundlePath);
}

const { compileTemplate, instantiate, speechParts, fieldText, deriveItems, Rng, mathToSpeech, speechBlocks, numberToWords } = await loadEngine();

/*
 * Sprechkatalog der Aufgabenvorlagen (#1505): Alle einzigartigen Bausteine, die `speechParts` aus den
 * Vorlagen schneidet, mit Sprechtext und Dateischlüssel. `texte-sammeln.mjs` nimmt die Liste ins Manifest
 * auf, `rendern.py` rendert sie. Ausgabe: `scripts/vorleser/katalog.json` (nicht im Repo).
 */

function fnv1a64(input) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

function parseAnkiTxt(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let columns = [];
  const rows = [];
  for (const line of lines) {
    if (line.startsWith('#columns:')) columns = line.slice('#columns:'.length).split('\t').map((s) => s.trim());
    else if (line.startsWith('#') || line.trim() === '') continue;
    else {
      const cells = line.split('\t');
      const row = {};
      columns.forEach((c, i) => { row[c] = cells[i] ?? ''; });
      rows.push(row);
    }
  }
  return rows;
}

const files = [];
// Alle Vorlagen unter content/mathe, auch die losen im Wurzelordner (#1535).
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'vorlagen.txt') files.push(p);
  }
};
walk(path.join(root, 'content/mathe'));
walk(path.join(root, 'content/physik'));
files.sort();

const items = [];
const seen = new Set();
/** Antworten der Quiz-Hülle (richtig und falsch) mit Häufigkeit; nur häufige kommen in den Katalog (#1535). */
const answers = new Map();
const MIN_HAEUFIG = Number(process.env.KATALOG_MIN_HAEUFIG ?? 3);
/** Bereits bekannte Dateischlüssel; verschiedene Rohtexte können denselben Sprechtext ergeben. */
const byHash = new Set();

for (const file of files) {
  for (const row of parseAnkiTxt(file)) {
    const template = (() => { try { return compileTemplate({ prompt: fieldText(row.Vorlage ?? ''), variables: fieldText(row.Variablen ?? ''), solution: fieldText(row['Lösung'] ?? ''), format: fieldText(row.Format ?? ''), conditions: fieldText(row.Bedingungen ?? ''), errors: fieldText(row.Fehler ?? ''), figure: fieldText(row.Bild ?? ''), }); } catch { return null; } })();
    if (!template) continue;
    
    for (let i = 0; i < 100; i++) {
      const task = instantiate(template, Rng.fromSeed(`${row.guid}#${i}`, 'katalog'));
      if (!task) continue;
      
      const parts = speechParts(template, task);
      if (!parts) continue;
      
      for (const p of parts) {
        // Der Rohtext bleibt unverändert: Leerzeichen am Rand ändern den Sprechtext („+ _ <“ → „plus Lücke ist kleiner als“).
        if (!p.text.trim() || seen.has(p.text)) continue;
        seen.add(p.text);

        const spoken = mathToSpeech(p.text).replace(/\s+/g, ' ').trim();
        if (!spoken) continue;
        const hash = fnv1a64(`vorleser-kind\n${spoken}`);
        if (byHash.has(hash)) continue;
        byHash.add(hash);
        items.push({ hash, text: spoken });
      }
    }
  }
}

// Antworten: dieselben Proben, über die Quiz-Ableitung; nur Texte, die oft vorkommen.
for (const file of files) {
  for (const row of parseAnkiTxt(file)) {
    const item = { kind: 'task', id: row.guid, prompt: fieldText(row.Vorlage ?? ''), variables: fieldText(row.Variablen ?? ''), solution: fieldText(row['Lösung'] ?? ''), format: fieldText(row.Format ?? ''), conditions: fieldText(row.Bedingungen ?? ''), errors: fieldText(row.Fehler ?? ''), figure: fieldText(row.Bild ?? '') };
    for (let i = 0; i < 100; i++) {
      let choices;
      try { choices = deriveItems([item], 'choice', Rng.fromSeed(`${row.guid}#${i}`, 'katalog-antworten')); } catch { break; }
      for (const c of choices.slice(0, 1)) {
        for (const opt of [c.correct, ...c.wrong]) {
          const spoken = mathToSpeech(opt).replace(/\s+/g, ' ').trim();
          if (spoken) answers.set(spoken, (answers.get(spoken) ?? 0) + 1);
        }
      }
    }
  }
}
let answersAdded = 0;
for (const [spoken, n] of [...answers.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))) {
  if (n < MIN_HAEUFIG) break;
  const hash = fnv1a64(`vorleser-kind\n${spoken}`);
  if (byHash.has(hash)) continue;
  byHash.add(hash);
  items.push({ hash, text: spoken });
  answersAdded++;
}

// Bausteine (#1535): Für Texte ohne eigene Aufnahme (zufällige große Zahlen) setzt die App die Aufgabe aus
// Wörtern und Zahlgruppen zusammen (`speechBlocks`). Hier kommen alle Bausteine der Proben in den Katalog,
// dazu jede Zahlgruppe von 1 bis 999 in den Formen, die vor „tausend“ und am Ende stehen.
const blockSource = new Set([...answers.keys(), ...items.map((i) => i.text)]);
let blocksAdded = 0;
const addBlock = (text) => {
  const spoken = text.replace(/\s+/g, ' ').trim();
  if (!spoken) return;
  const hash = fnv1a64(`vorleser-kind\n${spoken}`);
  if (byHash.has(hash)) return;
  byHash.add(hash);
  items.push({ hash, text: spoken });
  blocksAdded++;
};
for (const text of blockSource) for (const block of speechBlocks(text)) addBlock(block);
// Auch die Wörter jeder Vorlage selbst (unabhängig von den Proben): feste Aufgabentexte und Wortlisten wie „Äpfel|Birnen“.
for (const file of files) {
  for (const row of parseAnkiTxt(file)) {
    const prompt = fieldText(row.Vorlage ?? '').replace(/\{[^}]*\}/g, ' ').replace(/\\\(|\\\)|\\\[|\\\]/g, ' ');
    for (const block of speechBlocks(mathToSpeech(prompt))) addBlock(block);
    for (const alt of fieldText(row.Variablen ?? '').split(/[|\n;:]/)) {
      const w = alt.trim();
      if (/^\p{Lu}[\p{L}-]{2,}$/u.test(w) || /^\p{Ll}[\p{L}-]{3,}$/u.test(w) && !/\d/.test(w)) addBlock(w);
    }
  }
}
for (let n = 1; n < 1000; n++) {
  addBlock(numberToWords(n));
  addBlock(numberToWords(n, 'ein'));
  if (n >= 100 && n < 200) addBlock(`ein${numberToWords(n)}`);
}
for (const word of ['tausend', 'Million', 'Millionen', 'Milliarde', 'Milliarden', 'und', 'null']) addBlock(word);

// Nachtrag (#1535): seltene Texte, die die Proben oben nicht erreichen (gefunden mit `luecken-finden.mjs`).
for (const text of JSON.parse(fs.readFileSync(path.join(root, 'scripts/vorleser/nachtrag.json'), 'utf8'))) addBlock(text);

const katalog = {
  voice: 'vorleser-kind',
  generated: new Date().toISOString(),
  items,
};

const out = path.join(root, 'scripts/vorleser/katalog.json');
fs.writeFileSync(out, JSON.stringify(katalog, null, 1) + '\n');

console.log(`Davon ${blocksAdded} Bausteine (Wörter und Zahlgruppen).`);
console.log(`Davon ${answersAdded} Antworten (ab ${MIN_HAEUFIG}× in 100 Proben).`);
console.log(`Katalog: ${items.length} unique parts → ${path.relative(root, out)} (Hashes gebaut, noch nicht gerendert).`);

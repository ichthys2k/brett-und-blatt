/**
 * Findet Vorleser-Texte, die in Quiz-Aufgaben aus Aufgabenvorlagen gebraucht werden, aber noch keine MP3
 * haben (#1507): Aufgabenteile und Antworten (richtig und falsch). Spiegelt, was die Quiz-Hülle der Web-App
 * spricht: zerlegte Aufgabe (`speech`) oder ganzer Text, danach jede Antwort.
 *
 *   node scripts/vorleser/luecken-finden.mjs [--proben 60] [--stufe gym6]
 *
 * Schreibt `scripts/vorleser/luecken.json` (nicht im Repo): je fehlendem Sprechtext Hash, Text, Häufigkeit,
 * Art (Aufgabe/Antwort) und Stufen – als Arbeitsliste zum Rendern (`rendern.py`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const bundlePath = path.join(root, 'scripts/vorleser/_luecken.mjs');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const PROBEN = Number(arg('proben', 60));
const NUR = arg('stufe', null);

const { build } = await import(path.join(root, 'node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/lib/main.js'));
await build({
  stdin: {
    contents: [
      "export { deriveItems, fieldText } from './packages/engine/src/anki/learnItems';",
      "export { mathToSpeech, speechBlocks } from './packages/engine/src/anki/speech';",
      "export { Rng } from './packages/engine/src/random';",
    ].join('\n'),
    resolveDir: root, sourcefile: 'luecken-einstieg.ts', loader: 'ts',
  },
  bundle: true, platform: 'node', format: 'esm', outfile: bundlePath, logLevel: 'error',
});
const { deriveItems, fieldText, mathToSpeech, speechBlocks, Rng } = await import(bundlePath);

function fnv1a64(input) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) { h ^= BigInt(input.charCodeAt(i)); h = (h * prime) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'apps/web/src/lib/vorleser-manifest.json'), 'utf8'));
const known = { ...manifest.files, ...manifest.parts };
const speak = (t) => mathToSpeech(t).replace(/\s+/g, ' ').trim();
const hasExact = (spoken) => Boolean(known[fnv1a64(`vorleser-kind\n${spoken}`)] || known[spoken]);
// Wie die Web-App: ganze Aufnahme oder, wenn nicht vorhanden, alle Bausteine (Zahlen/Wörter) einzeln.
const has = (spoken) => spoken === '' || hasExact(spoken) || speechBlocks(spoken).every(hasExact);

function parse(file) {
  let columns = [];
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith('#columns:')) columns = line.slice(9).split('\t').map((s) => s.trim());
    else if (line.startsWith('#') || !line.trim()) continue;
    else { const cells = line.split('\t'); const row = {}; columns.forEach((c, i) => { row[c] = cells[i] ?? ''; }); rows.push(row); }
  }
  return rows;
}
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'vorlagen.txt') files.push(p); } };
walk(path.join(root, 'content/mathe'));
walk(path.join(root, 'content/physik'));

const missing = new Map();
const stats = {};
for (const file of files) {
  const inPhysik = file.includes(`${path.sep}content${path.sep}physik${path.sep}`);
  const rel = path.relative(path.join(root, inPhysik ? 'content/physik' : 'content/mathe'), file);
  const stufe = inPhysik ? `physik-${rel.split(path.sep)[0]}` : rel.includes(path.sep) ? rel.split(path.sep)[0] : 'ohne-stufe';
  if (NUR && stufe !== NUR) continue;
  const st = (stats[stufe] ??= { aufgaben: 0, ohneAufgabe: 0, antworten: 0, ohneAntwort: 0 });
  for (const row of parse(file)) {
    const item = { kind: 'task', id: row.guid, prompt: fieldText(row.Vorlage ?? ''), variables: fieldText(row.Variablen ?? ''), solution: fieldText(row['Lösung'] ?? ''), format: fieldText(row.Format ?? ''), conditions: fieldText(row.Bedingungen ?? ''), errors: fieldText(row.Fehler ?? ''), figure: fieldText(row.Bild ?? '') };
    for (let i = 0; i < PROBEN; i++) {
      let choices;
      try { choices = deriveItems([item], 'choice', Rng.fromSeed(`${row.guid}#${i}`, 'luecken')); } catch { break; }
      for (const c of choices.slice(0, 1)) {
        const note = (spoken, art) => {
          const m = missing.get(spoken) ?? { hash: fnv1a64(`vorleser-kind\n${spoken}`), text: spoken, n: 0, art, stufen: new Set() };
          m.n++; m.stufen.add(stufe); missing.set(spoken, m);
        };
        const spoken = c.speech && c.speech.length > 1 ? c.speech.map(speak).filter(Boolean) : [speak(c.question)];
        st.aufgaben++;
        const miss = spoken.filter((t) => !has(t));
        // Fehlt ein Teil, spricht die App die ganze Aufgabe mit der Browserstimme.
        if (miss.length) { st.ohneAufgabe++; for (const t of miss) note(t, 'Aufgabe'); }
        for (const opt of [c.correct, ...c.wrong]) {
          const t = speak(opt); st.antworten++;
          if (!has(t)) { st.ohneAntwort++; note(t, 'Antwort'); }
        }
      }
    }
  }
}
const list = [...missing.values()].sort((a, b) => b.n - a.n).map((m) => ({ ...m, stufen: [...m.stufen].sort() }));
fs.writeFileSync(path.join(root, 'scripts/vorleser/luecken.json'), JSON.stringify({ proben: PROBEN, stats, items: list }, null, 1) + '\n');
console.table(Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, { ...v, 'Aufgaben ohne Stimme %': Math.round((100 * v.ohneAufgabe) / (v.aufgaben || 1)), 'Antworten ohne Stimme %': Math.round((100 * v.ohneAntwort) / (v.antworten || 1)) }])));
console.log(`${list.length} verschiedene fehlende Texte (${list.filter((x) => x.art === 'Aufgabe').length} Aufgabenteile, ${list.filter((x) => x.art === 'Antwort').length} Antworten) → scripts/vorleser/luecken.json`);

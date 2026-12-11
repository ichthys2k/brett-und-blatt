import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname.split('/scripts')[0];
const { compileTemplate, instantiate, speechParts, fieldText, Rng } = await import(`${root}/scripts/vorleser/_teile.mjs`);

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
for (const stufe of ['gs1','gs2','gs3','gs4','sek5','sek6','sek7','gym5','gym6','gym7']) {
  const dir = path.join(root, 'content/mathe', stufe);
  if (!fs.existsSync(dir)) continue;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'vorlagen.txt') files.push(p);
    }
  };
  walk(dir);
}

const values = new Map();
const fixedParts = new Map();
const fallbacks = new Map();
let templates = 0, instances = 0, split = 0, fallback = 0;

console.log(`${files.length} Vorlagen-Dateien gefunden.`);

for (const file of files) {
  for (const row of parseAnkiTxt(file)) {
    const template = (() => { try { return compileTemplate({ prompt: fieldText(row.Vorlage ?? ''), variables: fieldText(row.Variablen ?? ''), solution: fieldText(row['Lösung'] ?? ''), format: fieldText(row.Format ?? ''), conditions: fieldText(row.Bedingungen ?? ''), errors: fieldText(row.Fehler ?? ''), figure: fieldText(row.Bild ?? ''), }); } catch { return null; } })();
    if (!template) continue;
    templates++;
    
    for (let i = 0; i < 100; i++) {
      const task = instantiate(template, Rng.fromSeed(`${row.guid}#${i}`, 'katalog'));
      if (!task) continue;
      instances++;
      
      const parts = speechParts(template, task);
      if (!parts) {
        fallback++;
        const t = task.prompt.replace(/\s+/g, ' ').trim();
        fallbacks.set(t, (fallbacks.get(t) ?? 0) + 1);
        continue;
      }
      split++;
      
      for (const p of parts) {
        const t = p.text.trim();
        if (!t) continue;
        const m = p.kind === 'value' ? values : fixedParts;
        m.set(t, (m.get(t) ?? 0) + 1);
      }
    }
  }
}

const distinct = {
  templates, instances, split, fallback,
  uniqueValues: values.size,
  uniqueFixedParts: fixedParts.size,
  uniqueFallbacks: fallbacks.size,
  totalParts: values.size + fixedParts.size,
};

console.log(JSON.stringify(distinct, null, 1));

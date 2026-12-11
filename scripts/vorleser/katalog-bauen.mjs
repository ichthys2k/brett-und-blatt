import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = import.meta.dirname.split('/scripts')[0];
const { compileTemplate, instantiate, speechParts, fieldText, Rng, mathToSpeech } = await import(`${root}/scripts/vorleser/_teile.mjs`);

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

const items = [];
const seen = new Set();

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
        const t = p.text.trim();
        if (!t || seen.has(t)) continue;
        seen.add(t);
        
        const spoken = mathToSpeech(t).replace(/\s+/g, ' ').trim();
        const hash = fnv1a64(`vorleser-kind\n${spoken}`);
        items.push({ hash, text: spoken });
      }
    }
  }
}

const manifest = {
  voice: 'vorleser-kind',
  generated: new Date().toISOString(),
  count: items.length,
  files: Object.fromEntries(items.map(it => [it.hash, it.hash])),
};

const arbeit = {
  voice: 'vorleser-kind',
  generated: new Date().toISOString(),
  items,
};

fs.writeFileSync('/tmp/opencode/katalog-manifest.json', JSON.stringify(manifest, null, 1) + '\n');
fs.writeFileSync('/tmp/opencode/katalog-arbeit.json', JSON.stringify(arbeit, null, 1) + '\n');

console.log(`Katalog: ${items.length} unique parts (hashes gebaut, noch nicht gerendert).`);

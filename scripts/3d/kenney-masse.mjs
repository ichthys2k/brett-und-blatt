#!/usr/bin/env node
// Maßtabelle der Kenney-Modelle (Mutschelbach-Kenney, P0 #2101): liest die Boxen aus packages/kenney3d/src/kits.json
// und schreibt docs/spiele/mutschelbach-kenney-masse.md (Breite × Tiefe × Höhe je Modell, in Modelleinheiten).
import { readFileSync, writeFileSync } from 'node:fs';
const kits = JSON.parse(readFileSync('packages/kenney3d/src/kits.json', 'utf8')).kits;
const r = (x) => (Math.round(x * 100) / 100).toString();
const SCHLUESSEL = {
  'hexagon-kit': ['grass', 'grass-forest', 'grass-hill', 'stone-hill', 'stone-mountain', 'water', 'river-straight', 'path-straight', 'bridge', 'building-castle', 'building-tower', 'building-watermill', 'building-village', 'building-market'],
  'castle-kit': ['wall', 'wall-corner', 'wall-doorway', 'wall-narrow', 'wall-narrow-gate', 'gate', 'tower-square-base', 'tower-square-mid', 'tower-square-top-roof-high', 'tower-hexagon-base', 'tower-hexagon-roof'],
  'fantasy-town-kit': ['wall', 'wall-door', 'roof', 'roof-high', 'roof-gable', 'road', 'fountain-round', 'stall', 'pillar-stone', 'wall-arch'],
  'nature-kit': ['tree_oak', 'tree_pineTallA', 'rock_tallA', 'bridge_wood', 'plant_bush', 'crops_wheatStageB'],
  'platformer-kit': ['block-grass', 'block-grass-large', 'block-grass-large-slope', 'block-grass-large-slope-steep'],
};
let out = `---\ntitle: Kenney-Maße für Mutschelbach (P0, #2101)\n---\n# Kenney-Maße für Mutschelbach\n\nErzeugt mit \`node scripts/3d/kenney-masse.mjs\` aus \`packages/kenney3d/src/kits.json\`. Einheiten sind Modelleinheiten (1 = Breite einer Kachel bzw. einer Wandplatte); die Welt rechnet mit Meter, den Faktor legt P1 je Ring fest.\n\n`;
const body = [];
for (const [kit, namen] of Object.entries(SCHLUESSEL)) {
  const m = kits[kit].models;
  body.push(`## ${kit}\n\n| Modell | Breite | Tiefe | Höhe |\n|---|---|---|---|`);
  for (const n of namen) {
    const b = m[n]; if (!b) { body.push(`| ${n} | fehlt | | |`); continue; }
    body.push(`| ${n} | ${r(b.max[0] - b.min[0])} | ${r(b.max[2] - b.min[2])} | ${r(b.max[1] - b.min[1])} |`);
  }
  body.push('');
}
const hex = kits['hexagon-kit'].models['grass'];
const bw = hex.max[0] - hex.min[0], bd = hex.max[2] - hex.min[2];
out += `## Rastermaße\n\n- Hexagon-Kachel: ${r(bw)} breit (Kante zu Kante), ${r(bd)} lang (Spitze zu Spitze), also Mittelpunktabstand ${r(bw)} in drei Richtungen.\n- Castle-Wand und Fantasy-Town-Wand: 1 breit; im Dorf-Übersetzer (\`packages/worlds/dorf/src/kenney.ts\`) auf 2,4 m je Zelle gestreckt.\n- Folgerung für P1: Kacheln für Umland und Ferne in eigenem Raster, Stadt in Quadratzellen; der Übergang liegt an Wiese und Hecke, nicht in einem gemischten Raster.\n\n` + body.join('\n') + '\n';
writeFileSync('docs/spiele/mutschelbach-kenney-masse.md', out);
console.log('geschrieben');

// Schreibt die Probe-SVGs und die Manifest-Motive für Weg B (#1494).
import { writeFileSync } from 'node:fs';
import { ICONS, svgOf } from './icons.mjs';
const here = new URL('../../../docs/grafik/emoji-probe/svg/', import.meta.url);
for (const [id, , body] of ICONS) writeFileSync(new URL(`${id}.svg`, here), svgOf(body));
console.log(`${ICONS.length} SVGs geschrieben`);

// Baut docs/grafik/emoji-probe/vergleich.html (#1494): Weg A (SVG) neben Weg B (gemalt) in 16/24/32/48 px, hell und dunkel.
// Gemalte Bilder: docs/grafik/emoji-probe/gemalt/<id>/v1.webp … v3.webp (fehlen sie, zeigt die Seite einen Platzhalter).
import { writeFileSync } from 'node:fs';
import { ICONS, svgOf } from './icons.mjs';
const SIZES = [16, 24, 32, 48];
const theme = (cls) => `<div class="t ${cls}">${ICONS.map(([id, name, body]) => `
  <div class="row"><div class="n">${name}</div>
   <div class="c"><b>A SVG</b>${SIZES.map((s) => svgOf(body, s)).join('')}</div>
   <div class="c"><b>B gemalt</b>${[1, 2, 3].map((v) => `<span class="v">${SIZES.map((s) => `<img src="gemalt/${id}/v${v}.webp" width="${s}" height="${s}" alt="" onerror="this.style.visibility='hidden'">`).join('')}</span>`).join('')}</div>
  </div>`).join('')}</div>`;
const html = `<!doctype html><meta charset="utf-8"><title>Emoji-Ersatz: SVG und gemalt (#1494)</title>
<style>
body{margin:0;font:14px system-ui;background:#888}
.t{padding:16px;--gold:#c9962b}
.light{background:#efe3c8;color:#2e2014}.dark{background:#1d1510;color:#f2e6d0;--gold:#e6b450}
.row{display:grid;grid-template-columns:150px 1fr 1fr;gap:12px;align-items:center;padding:6px 0;border-bottom:1px solid #8884}
.c{display:flex;gap:14px;align-items:center}.c b{width:70px;font-weight:600;font-size:12px}
.v{display:flex;gap:6px;align-items:center;margin-right:10px}
</style>
<h2 style="margin:12px 16px">Probe #1494 – hell</h2>${theme('light')}
<h2 style="margin:12px 16px">dunkel</h2>${theme('dark')}`;
writeFileSync(new URL('../../../docs/grafik/emoji-probe/vergleich.html', import.meta.url), html);

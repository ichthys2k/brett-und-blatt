/**
 * Baut aus `hoerprobe-5-7.html` (20 Texte je Stufe 5–7 plus offene Kandidaten, #1444/#1507) eine Bewertungsseite:
 * je Eintrag Player, „passt“/„Fehler“ und Notiz, unten „Ergebnis kopieren“ (Markdown-Liste für das Issue).
 *
 *   node scripts/vorleser/hoerprobe-bewerten.mjs [--audio <Ordner mit den MP3s>] [--out <Datei>]
 *
 * Die Seite zeigt auf lokale MP3s (Standard: `$KLAENGE_DIR/vorleser` oder `../brett-und-blatt-klaenge/vorleser`);
 * sie gehört nicht ins Repo (steht in `.gitignore`). Ergebnisse speichert die Seite im Browser (localStorage).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const audioDir = path.resolve(arg('audio', path.join(process.env.KLAENGE_DIR ?? path.join(root, '../brett-und-blatt-klaenge'), 'vorleser')));
const out = arg('out', path.join(root, 'scripts/vorleser/hoerprobe-bewerten.html'));
const src = fs.readFileSync(path.join(root, 'scripts/vorleser/hoerprobe-5-7.html'), 'utf8');
const unescape = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const sections = [];
let current = null;
for (const m of src.matchAll(/<h2>(.*?)(?:<small>.*?<\/small>)?<\/h2>|<h3>(.*?)<\/h3>|<tr>(.*?)<\/tr>/gs)) {
  if (m[1] !== undefined) { current = { title: unescape(m[1]).trim(), rows: [] }; sections.push(current); }
  else if (m[2] !== undefined) { current = { title: `Kandidat: ${unescape(m[2]).trim()}`, rows: [] }; sections.push(current); }
  else if (current) {
    const audio = /src="[^"]*?([0-9a-f]{16}(?:-\d+)?\.mp3)"/.exec(m[3]);
    if (!audio) continue;
    const cells = [...m[3].matchAll(/<td>(.*?)<\/td>/gs)].map((c) => unescape(c[1]).trim());
    current.rows.push({ text: cells[1] && cells.length > 3 ? cells[1] : cells[0], quelle: cells.length > 3 ? cells[2] : cells[1] ?? '', file: audio[1] });
  }
}
let n = 0;
const body = sections.filter((s) => s.rows.length).map((s) => `<h2>${esc(s.title)}</h2>\n` + s.rows.map((r) => {
  const id = `e${++n}`;
  return `<div class="e" id="${id}" data-text="${esc(r.text).replace(/"/g, '&quot;')}" data-sec="${esc(s.title)}"><div class="t"><b>${n}.</b> ${esc(r.text)} <code>${esc(r.quelle)}</code></div>
<audio controls preload="none" src="${pathToFileURL(path.join(audioDir, r.file)).href}"></audio>
<label><input type="radio" name="${id}" value="ok"> passt</label> <label><input type="radio" name="${id}" value="fehler"> Fehler</label>
<input type="text" class="note" placeholder="gehört als …">
</div>`;
}).join('\n')).join('\n');

fs.writeFileSync(out, `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Hörprobe bewerten (#1444, #1507)</title>
<style>body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem}h2{margin-top:2rem;border-top:2px solid #ddd;padding-top:1rem}.e{padding:.5rem 0;border-bottom:1px solid #eee}.t{margin-bottom:.3rem}code{font-size:.75em;color:#777}.note{width:40%;margin-left:.5rem}.e.f{background:#fff0f0}.e.k{background:#f0fff0}button{font-size:1rem;padding:.5rem 1rem}pre{background:#f6f6f6;padding:1rem;white-space:pre-wrap}</style></head><body>
<h1>Hörprobe bewerten</h1><p>${n} Einträge (je Stufe 5–7 zwanzig, dazu die offenen Kandidaten). Anhören, „passt“ oder „Fehler“ wählen, bei Fehlern notieren, was zu hören war. Stand wird im Browser gespeichert.</p>
${body}
<p><button id="kopieren">Ergebnis kopieren</button> <span id="z"></span></p><pre id="aus"></pre>
<script>
const K='hoerprobe-bewerten';const s=JSON.parse(localStorage.getItem(K)||'{}');
document.querySelectorAll('.e').forEach(e=>{const v=s[e.id]||{};
 if(v.w)e.querySelector('input[value='+v.w+']').checked=true;e.querySelector('.note').value=v.n||'';mark(e);
 e.addEventListener('input',()=>{const w=e.querySelector('input:checked');s[e.id]={w:w&&w.value,n:e.querySelector('.note').value};localStorage.setItem(K,JSON.stringify(s));mark(e);zaehle()})});
function mark(e){const w=e.querySelector('input:checked');e.classList.toggle('f',!!w&&w.value==='fehler');e.classList.toggle('k',!!w&&w.value==='ok')}
function zaehle(){const a=document.querySelectorAll('.e');let ok=0,f=0;a.forEach(e=>{const w=e.querySelector('input:checked');if(w)w.value==='ok'?ok++:f++});document.getElementById('z').textContent=ok+' passt, '+f+' Fehler, '+(a.length-ok-f)+' offen'}zaehle();
document.getElementById('kopieren').onclick=()=>{let t='',sec='';document.querySelectorAll('.e').forEach(e=>{const w=e.querySelector('input:checked');if(!w)return;if(e.dataset.sec!==sec){sec=e.dataset.sec;t+='\\n**'+sec+'**\\n'}
 t+='- ['+(w.value==='ok'?'x':' ')+'] '+e.dataset.text.slice(0,120)+(w.value==='fehler'?' → gehört: '+(e.querySelector('.note').value||'?'):'')+'\\n'});
 document.getElementById('aus').textContent=t;navigator.clipboard&&navigator.clipboard.writeText(t)};
</script></body></html>`);
console.log(`${n} Einträge → ${out}`);

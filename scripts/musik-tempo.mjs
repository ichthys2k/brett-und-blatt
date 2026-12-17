#!/usr/bin/env node
// Schätzt das Tempo (BPM) der Musikstücke und trägt es als `bpm` in packages/ui/src/audio/music.json ein (#1585).
// Aufruf: node scripts/musik-tempo.mjs [--schreiben] [id …]   (Klang-Repo über KLAENGE_DIR oder ../brett-und-blatt-klaenge, braucht ffmpeg)
// Ohne --schreiben wird nur berichtet. Verfahren: Mono bei 11 025 Hz, Energie-Hüllkurve in 512er Blöcken, positive Differenz
// (Einsätze), Autokorrelation über 60–180 BPM; Ergebnis auf ganze BPM gerundet. Eine Schätzung, kein Messgerät: Stücke mit
// unsicherem Ergebnis (schwache Spitze) bekommen keinen Eintrag.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const katalog = join(wurzel, 'packages/ui/src/audio/music.json');
const klaenge = process.env.KLAENGE_DIR ?? resolve(wurzel, '../brett-und-blatt-klaenge');
const args = process.argv.slice(2);
const schreiben = args.includes('--schreiben');
const ids = args.filter((a) => !a.startsWith('--'));

const RATE = 11025;
const BLOCK = 512;
const FPS = RATE / BLOCK;

/** Tempo-Schätzung aus rohen Mono-Samples; liefert { bpm, staerke } oder null. */
export function schaetzeTempo(samples) {
  const n = Math.floor(samples.length / BLOCK);
  if (n < FPS * 20) return null;
  const energie = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * BLOCK; j < (i + 1) * BLOCK; j++) s += samples[j] * samples[j];
    energie[i] = Math.log1p(1000 * s / BLOCK);
  }
  const einsatz = new Float64Array(n);
  let mittel = 0;
  for (let i = 1; i < n; i++) { einsatz[i] = Math.max(0, energie[i] - energie[i - 1]); mittel += einsatz[i]; }
  mittel /= n;
  for (let i = 0; i < n; i++) einsatz[i] -= mittel;
  const korr = (lag) => { let s = 0; for (let i = lag; i < n; i++) s += einsatz[i] * einsatz[i - lag]; return s / (n - lag); };
  const null0 = korr(0) || 1;
  let beste = { bpm: 0, wert: -Infinity };
  const werte = new Map();
  for (let bpm = 60; bpm <= 180; bpm++) {
    const lag = (FPS * 60) / bpm;
    const lo = Math.floor(lag), t = lag - lo;
    // Mehrere Vielfache (Schlag, Doppelschlag) stützen die Spitze.
    let w = 0;
    for (const m of [1, 2, 3]) { const l = lag * m; const a = Math.floor(l); w += (korr(a) * (1 - (l - a)) + korr(a + 1) * (l - a)) / m; }
    werte.set(bpm, w);
    if (w > beste.wert) beste = { bpm, wert: w };
  }
  // Oktavfehler: halbes oder doppeltes Tempo liegt oft fast gleich hoch; bevorzugt 80–160.
  let bpm = beste.bpm;
  for (const kandidat of [bpm * 2, bpm / 2]) {
    const k = Math.round(kandidat);
    if (werte.has(k) && werte.get(k) > 0.85 * beste.wert && Math.abs(k - 115) < Math.abs(bpm - 115)) bpm = k;
  }
  const staerke = beste.wert / null0;
  return { bpm, staerke };
}

function lade(datei) {
  const roh = execFileSync('ffmpeg', ['-v', 'error', '-i', datei, '-t', '150', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(roh.buffer, roh.byteOffset, Math.floor(roh.byteLength / 4));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const daten = JSON.parse(readFileSync(katalog, 'utf8'));
  let neu = 0;
  for (const stueck of daten.tracks) {
    if (ids.length && !ids.includes(stueck.id)) continue;
    try {
      const erg = schaetzeTempo(lade(join(klaenge, 'musik', stueck.file)));
      const sicher = erg && erg.staerke > 0.3;
      console.log(`${stueck.id.padEnd(32)} ${erg ? erg.bpm : '–'} BPM  Stärke ${erg ? erg.staerke.toFixed(2) : '–'}${sicher ? '' : '  (unsicher, übersprungen)'}`);
      if (sicher && schreiben) { stueck.bpm = erg.bpm; neu++; }
    } catch (fehler) {
      console.log(`${stueck.id.padEnd(32)} Fehler: ${String(fehler.message).split('\n')[0]}`);
    }
  }
  if (schreiben) {
    // Zeilenweise einfügen, damit das Format der Datei (ein Stück je Zeile) erhalten bleibt.
    let text = readFileSync(katalog, 'utf8');
    for (const stueck of daten.tracks) {
      if (stueck.bpm === undefined) continue;
      const zeile = new RegExp(`(\\{[^\\n]*"id": "${stueck.id}"[^\\n]*?)(,\\s*"bpm": \\d+)?(\\s*\\},?)$`, 'm');
      text = text.replace(zeile, `$1, "bpm": ${stueck.bpm}$3`);
    }
    writeFileSync(katalog, text);
    console.log(`${neu} Stücke geschrieben.`);
  }
}

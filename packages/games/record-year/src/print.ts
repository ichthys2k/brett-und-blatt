import { renderSVG } from 'uqr';
import { cardPath, SCANNER_PATH } from './card-link';
import type { DeckSong } from './deck';
import { meta } from './meta';
import { BUY_COST, MAX_TOKENS, startTokens, type Level } from './rules';

/*
 * Druckversion von Plattenjahr (#1112, D3): Bögen mit Liedkarten für den beidseitigen Druck (Duplex).
 * Vorne ein QR-Code mit dem Kartenlink, hinten Jahr, Titel und Interpret. Die Rückseite ist spaltenweise
 * gespiegelt, damit beim Wenden über die lange Kante jede Rückseite hinter ihrer Vorderseite liegt.
 * Ein Versatz in Millimetern gleicht Drucker aus, die die Rückseite verschoben drucken. Alles entsteht im
 * Browser; nichts geht an einen Server.
 */

export const CARD_MM = 60;
export const COLS = 3;
export const ROWS = 4;
export const PER_SHEET = COLS * ROWS;
const PAGE_W = 210;
const PAGE_H = 297;
const LEFT = (PAGE_W - COLS * CARD_MM) / 2;
const TOP = (PAGE_H - ROWS * CARD_MM) / 2;
/** Größter erlaubter Versatz je Richtung. */
export const MAX_OFFSET_MM = 10;

export interface PrintOffset {
  /** Verschiebung der Rückseite nach rechts (auf der Rückseite gemessen), in mm. */
  x: number;
  /** Verschiebung der Rückseite nach unten, in mm. */
  y: number;
}

export interface CardSpot {
  /** Laufende Nummer der Karte, ab 1. */
  number: number;
  song: DeckSong;
  /** Linke obere Ecke auf dem Blatt, in mm. */
  x: number;
  y: number;
}

export interface Sheet {
  front: CardSpot[];
  back: CardSpot[];
}

export const clampOffset = (value: number) => (Number.isFinite(value) ? Math.max(-MAX_OFFSET_MM, Math.min(MAX_OFFSET_MM, Math.round(value * 2) / 2)) : 0);

/** Verteilt die Lieder auf Bögen: je Bogen eine Vorder- und eine (gespiegelte, verschobene) Rückseite. */
export function layoutSheets(songs: readonly DeckSong[], offset: PrintOffset = { x: 0, y: 0 }): Sheet[] {
  const dx = clampOffset(offset.x);
  const dy = clampOffset(offset.y);
  const sheets: Sheet[] = [];
  for (let start = 0; start < songs.length; start += PER_SHEET) {
    const front: CardSpot[] = [];
    const back: CardSpot[] = [];
    songs.slice(start, start + PER_SHEET).forEach((song, i) => {
      const row = Math.floor(i / COLS);
      const col = i % COLS;
      const number = start + i + 1;
      front.push({ number, song, x: LEFT + col * CARD_MM, y: TOP + row * CARD_MM });
      back.push({ number, song, x: LEFT + (COLS - 1 - col) * CARD_MM + dx, y: TOP + row * CARD_MM + dy });
    });
    sheets.push({ front, back });
  }
  return sheets;
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const mm = (n: number) => `${Math.round(n * 100) / 100}mm`;
const at = (x: number, y: number) => `left:${mm(x)};top:${mm(y)}`;

/** Schnittmarken am Rand der Vorderseite: kurze Striche in Verlängerung jeder Kartenkante. */
function cutMarks(): string {
  const marks: string[] = [];
  for (let c = 0; c <= COLS; c++) {
    const x = LEFT + c * CARD_MM;
    marks.push(`<i class="ry-cut ry-cut-v" style="${at(x, TOP - 8)}"></i>`, `<i class="ry-cut ry-cut-v" style="${at(x, TOP + ROWS * CARD_MM + 2)}"></i>`);
  }
  for (let r = 0; r <= ROWS; r++) {
    const y = TOP + r * CARD_MM;
    marks.push(`<i class="ry-cut ry-cut-h" style="${at(LEFT - 8, y)}"></i>`, `<i class="ry-cut ry-cut-h" style="${at(LEFT + COLS * CARD_MM + 2, y)}"></i>`);
  }
  return marks.join('');
}

// Linien nur als Rahmen (border): Hintergrundfarben lassen Browser beim Drucken weg, wenn „Hintergrundgrafiken“ aus ist.
const STYLE = `@page{size:A4 portrait;margin:0}*{box-sizing:border-box;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}html,body{background:#fff;color:#000;font:10pt system-ui,sans-serif}
.ry-page{position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page}.ry-page:last-child{break-after:auto}
.ry-card{position:absolute;width:${CARD_MM}mm;height:${CARD_MM}mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:3.5mm;text-align:center;overflow:hidden}
.ry-brand{font-size:7pt;letter-spacing:.3em;text-transform:uppercase}.ry-qr{width:38mm;height:38mm}.ry-qr svg{display:block;width:100%;height:100%}
.ry-no{font-size:6.5pt;color:#444}.ry-year{font-size:28pt;font-weight:800;line-height:1}.ry-song{display:flex;flex-direction:column;gap:1.5mm;width:100%}
.ry-title{font-size:10.5pt;font-weight:700;line-height:1.15;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ry-artist{font-size:9pt;line-height:1.15;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ry-cut{position:absolute;width:0;height:0}.ry-cut-v{height:6mm;border-left:.25mm solid #000;margin-left:-.125mm}.ry-cut-h{width:6mm;border-top:.25mm solid #000;margin-top:-.125mm}
.ry-test .ry-card{border:.2mm dashed #999;justify-content:center;gap:2mm}.ry-cross{position:relative;width:20mm;height:20mm}
.ry-cross::before,.ry-cross::after{content:"";position:absolute;width:0;height:0}.ry-cross::before{left:10mm;top:0;height:20mm;border-left:.25mm solid #000;margin-left:-.125mm}.ry-cross::after{top:10mm;left:0;width:20mm;border-top:.25mm solid #000;margin-top:-.125mm}
.ry-hint{position:absolute;left:15mm;right:15mm;font-size:8pt;line-height:1.3}
@media screen{body{background:#888}.ry-page{margin:8mm auto;background:#fff;box-shadow:0 1mm 4mm #0006}}`;

function documentHtml(title: string, pages: string): string {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${escape(title)}</title><style>${STYLE}</style></head><body>${pages}<script>window.onload=function(){window.print()}</script></body></html>`;
}

/**
 * Mischt die Lieder für den Druck (Fisher-Yates). Sonst verrieten Kartennummer und Platz auf dem Bogen die
 * Reihenfolge der Playlist, und die ist oft nach Jahr oder Album sortiert.
 */
export function shuffleForPrint<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Wie `cardsHtml`, aber die Lieder kommen in der gegebenen Reihenfolge aufs Papier (für Tests und Vorschau). */
export function cardsHtmlInOrder(songs: readonly DeckSong[], base: string, offset: PrintOffset = { x: 0, y: 0 }): string {
  const pages = layoutSheets(songs, offset)
    .map((sheet) => {
      const front = sheet.front
        .map(({ number, song, x, y }) => {
          const link = base + (cardPath(song.u) ?? '');
          const qr = renderSVG(link, { border: 2, ecc: 'M', whiteColor: '#ffffff', blackColor: '#000000' });
          return `<div class="ry-card" style="${at(x, y)}"><div class="ry-brand">Plattenjahr</div><div class="ry-qr">${qr}</div><div class="ry-no">Nr. ${number}</div></div>`;
        })
        .join('');
      const back = sheet.back
        .map(({ number, song, x, y }) => `<div class="ry-card" style="${at(x, y)}"><div class="ry-year">${song.y}</div><div class="ry-song"><div class="ry-title">${escape(song.t)}</div><div class="ry-artist">${escape(song.a)}</div></div><div class="ry-no">Nr. ${number}</div></div>`)
        .join('');
      return `<section class="ry-page">${cutMarks()}${front}</section><section class="ry-page">${back}</section>`;
    })
    .join('');
  return documentHtml(`Plattenjahr – ${songs.length} Karten`, pages);
}

/**
 * Die ganze Druckdatei, zufällig gemischt: je Bogen eine Vorderseite (QR-Codes, Schnittmarken) und eine Rückseite.
 * `base` ist die Adresse der Seite ohne Hash, z. B. `https://spiele.lipponer.de/`.
 */
export function cardsHtml(songs: readonly DeckSong[], base: string, offset: PrintOffset = { x: 0, y: 0 }, random: () => number = Math.random): string {
  return cardsHtmlInOrder(shuffleForPrint(songs, random), base, offset);
}

/** Probeseite zum Ausrichten: vorne nummerierte Kreuze, hinten dieselben Kreuze gespiegelt und verschoben. */
export function testSheetHtml(offset: PrintOffset = { x: 0, y: 0 }): string {
  const dummy = Array.from({ length: PER_SHEET }, (_, i): DeckSong => ({ u: '', t: '', a: '', y: i + 1 }));
  const [sheet] = layoutSheets(dummy, offset);
  const card = ({ number, x, y }: CardSpot) => `<div class="ry-card" style="${at(x, y)}"><div class="ry-cross"></div><div class="ry-no">${number}</div></div>`;
  const hint = (y: number, text: string) => `<p class="ry-hint" style="top:${mm(y)}">${text}</p>`;
  const front = hint(6, 'Probeseite Plattenjahr: beidseitig drucken, Wenden über die lange Kante. Dann das Blatt gegen das Licht halten.') + cutMarks() + sheet!.front.map(card).join('');
  const back =
    hint(6, `Rückseite, Versatz rechts ${clampOffset(offset.x)} mm, unten ${clampOffset(offset.y)} mm. Auf dieser Seite gemessen: Liegen die Kreuze hier weiter rechts als die durchscheinenden, den Wert für rechts um den Abstand verkleinern (weiter links: vergrößern). Ebenso für unten. Die Nummern müssen übereinanderliegen; sonst im Druckdialog „Wenden über die lange Kante“ wählen.`) +
    sheet!.back.map(card).join('');
  return documentHtml('Plattenjahr – Probeseite', `<section class="ry-page ry-test">${front}</section><section class="ry-page ry-test">${back}</section>`);
}

// ---------- Zusatzbögen (D4): Spielanleitung und Marken ----------

/** Anzahl Marken auf dem Markenbogen: 8 Plätze mit je höchstens 5 Marken, dazu Reserve. */
export const TOKEN_COUNT = 48;
const TOKEN_MM = 24;
const TOKEN_COLS = 6;

/** Spielanleitung für den Tisch (aus derselben Kurzanleitung wie im Spiel) und ein Bogen Marken, einseitig zu drucken. */
export function rulesAndTokensHtml(base: string): string {
  const scanner = base + SCANNER_PATH;
  const qr = renderSVG(scanner, { border: 2, ecc: 'M', whiteColor: '#ffffff', blackColor: '#000000' });
  const levels: [Level, string][] = [
    ['original', 'Original'],
    ['pro', 'Profi'],
    ['expert', 'Experte'],
  ];
  const tokenRows = levels.map(([level, name]) => `<tr><td>${name}</td><td>${startTokens('single', level)}</td><td>${startTokens('coop', level)}</td></tr>`).join('');
  const steps = meta.howToPlay.map((line) => `<li>${escape(line)}</li>`).join('');
  const rules = `<section class="ry-page ry-rules">
<h1>Plattenjahr</h1><p class="ry-lead">Lieder hören und in die richtige Reihenfolge legen: Aus welchem Jahr stammt dieses Lied?</p>
<div class="ry-cols"><div>
<h2>Ihr braucht</h2><ul><li>die gedruckten Liedkarten, gemischt, QR-Seite nach oben</li><li>ein Handy mit dem Scanner (QR-Code rechts) und ein Spotify-Premium-Konto</li><li>Marken vom Markenbogen</li></ul>
<h2>Vorbereitung</h2><ul><li>Jede Person (oder jedes Team) zieht eine Karte und legt sie mit dem Jahr nach oben vor sich: der Anfang der eigenen Reihe.</li><li>Startmarken je Stufe (siehe Tabelle). Mehr als ${MAX_TOKENS} Marken hat niemand.</li><li>Ziel vorher festlegen: 5, 10 oder 15 Lieder in der Reihe (gewohnt sind 10).</li></ul>
</div><div class="ry-scan">${qr}<p>Scanner: Karte vor die Kamera halten, das Lied läuft – ohne Titel.</p></div></div>
<h2>Ablauf</h2><ol>${steps}</ol>
<h2>Am Tisch</h2><ul><li>Wer dran ist, scannt die oberste Karte, ohne die Rückseite anzusehen. Erst nach dem Legen (und den Einwürfen) wird sie umgedreht.</li><li>Kaufen: ${BUY_COST} Marken für ein Lied, das man ohne Raten richtig in die Reihe legt – nur wenn man selbst dran ist.</li><li>Zwei Teams spielen nach Sitzordnung im Wechsel. Gemeinsam: eine Reihe für alle; ein verpasstes Lied kostet eine Marke, ohne Marke ist das Spiel verloren.</li><li>Ist der Stapel leer, gewinnt die längste Reihe, bei Gleichstand die mit mehr Marken.</li></ul>
<table class="ry-table"><tr><th>Stufe</th><th>Startmarken</th><th>gemeinsam</th></tr>${tokenRows}</table>
<p class="ry-foot">Brett &amp; Blatt · spiele.lipponer.de · Plattenjahr ist ein freies Spiel (AGPL-3.0, Inhalte CC BY-SA 4.0).</p></section>`;
  const tokens = Array.from({ length: TOKEN_COUNT }, (_, i) => {
    const x = (PAGE_W - TOKEN_COLS * TOKEN_MM) / 2 + (i % TOKEN_COLS) * TOKEN_MM;
    const y = 20 + Math.floor(i / TOKEN_COLS) * (TOKEN_MM + 6);
    return `<div class="ry-token" style="${at(x + 1, y)}"><span>♪</span></div>`;
  }).join('');
  const tokenPage = `<section class="ry-page"><p class="ry-hint" style="top:8mm">Marken für Plattenjahr: ausschneiden, am besten auf dickes Papier drucken.</p>${tokens}</section>`;
  return documentHtml('Plattenjahr – Anleitung und Marken', rules + tokenPage).replace(
    '</style>',
    `.ry-rules{padding:14mm 16mm;font-size:9.5pt;line-height:1.35}.ry-rules h1{font-size:22pt}.ry-rules h2{font-size:11.5pt;margin:4mm 0 1.5mm}.ry-rules ul,.ry-rules ol{padding-left:5mm}.ry-rules li{margin-bottom:1mm}
.ry-lead{font-size:10.5pt;margin-top:1mm}.ry-cols{display:grid;grid-template-columns:1fr 40mm;gap:6mm;align-items:start}.ry-scan{text-align:center;font-size:8pt}.ry-scan svg{width:36mm;height:36mm}
.ry-table{border-collapse:collapse;margin-top:3mm}.ry-table td,.ry-table th{border:.2mm solid #000;padding:1mm 3mm;text-align:left}.ry-foot{position:absolute;bottom:10mm;left:16mm;right:16mm;font-size:7pt;color:#444}
.ry-token{position:absolute;width:${TOKEN_MM - 2}mm;height:${TOKEN_MM - 2}mm;border:.3mm solid #000;border-radius:50%;display:grid;place-items:center;}.ry-token span{display:grid;place-items:center;width:${TOKEN_MM - 9}mm;height:${TOKEN_MM - 9}mm;border:.3mm solid #000;border-radius:50%;font-size:14pt}</style>`,
  );
}

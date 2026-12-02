import { renderSVG } from 'uqr';
import { cardPath } from './card-link';
import type { DeckSong } from './deck';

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

const STYLE = `@page{size:A4 portrait;margin:0}*{box-sizing:border-box;margin:0}html,body{background:#fff;color:#000;font:10pt system-ui,sans-serif}
.ry-page{position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page}.ry-page:last-child{break-after:auto}
.ry-card{position:absolute;width:${CARD_MM}mm;height:${CARD_MM}mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:3.5mm;text-align:center;overflow:hidden}
.ry-brand{font-size:7pt;letter-spacing:.3em;text-transform:uppercase}.ry-qr{width:38mm;height:38mm}.ry-qr svg{display:block;width:100%;height:100%}
.ry-no{font-size:6.5pt;color:#444}.ry-year{font-size:28pt;font-weight:800;line-height:1}.ry-song{display:flex;flex-direction:column;gap:1.5mm;width:100%}
.ry-title{font-size:10.5pt;font-weight:700;line-height:1.15;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ry-artist{font-size:9pt;line-height:1.15;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ry-cut{position:absolute;background:#000}.ry-cut-v{width:.2mm;height:6mm;margin-left:-.1mm}.ry-cut-h{height:.2mm;width:6mm;margin-top:-.1mm}
.ry-test .ry-card{border:.2mm dashed #999;justify-content:center;gap:2mm}.ry-cross{position:relative;width:20mm;height:20mm}
.ry-cross::before,.ry-cross::after{content:"";position:absolute;background:#000}.ry-cross::before{left:9.9mm;top:0;width:.2mm;height:20mm}.ry-cross::after{top:9.9mm;left:0;height:.2mm;width:20mm}
.ry-hint{position:absolute;left:15mm;right:15mm;font-size:8pt;line-height:1.3}
@media screen{body{background:#888}.ry-page{margin:8mm auto;background:#fff;box-shadow:0 1mm 4mm #0006}}`;

function documentHtml(title: string, pages: string): string {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${escape(title)}</title><style>${STYLE}</style></head><body>${pages}<script>window.onload=function(){window.print()}</script></body></html>`;
}

/**
 * Die ganze Druckdatei: je Bogen eine Vorderseite (QR-Codes, Schnittmarken) und eine Rückseite.
 * `base` ist die Adresse der Seite ohne Hash, z. B. `https://spiele.lipponer.de/`.
 */
export function cardsHtml(songs: readonly DeckSong[], base: string, offset: PrintOffset = { x: 0, y: 0 }): string {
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

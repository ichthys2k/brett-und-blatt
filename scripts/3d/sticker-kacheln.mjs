#!/usr/bin/env node
// Zeichnet das Texturpaket „Sticker“ für die Klötzchen-Welt als SVG (eigene Zeichnungen, keine Vorlagen) und rendert es
// zu 120-px-Kacheln. Danach baut `atlas-bauen.mjs` daraus den zweiten Atlas mit demselben Raster wie der erste.
//
//   node scripts/3d/sticker-kacheln.mjs --ausgabe <dir> [--stil sticker|weich] [--px 120]

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const S = 120;
const INK = '#2b2233';

/** Zwei Spielarten derselben Zeichnungen: `sticker` mit Tuschekontur, `weich` mit Kante im dunkleren Farbton. */
export const STILE = {
  sticker: { line: () => INK, w: 3.2 },
  weich: { line: (dunkel) => dunkel, w: 2.6 },
  // Fünf Spielarten von „sticker“ zur Auswahl.
  'sticker-rand': { line: () => INK, w: 2.6, rand: 6 },
  'sticker-fein': { line: () => INK, w: 1.7 },
  'sticker-comic': { line: () => INK, w: 4.6, schatten: 3.5 },
  'sticker-papier': { line: () => '#4a3626', w: 2.4, schatten: 3, ton: { saturation: 0.78, brightness: 0.99 }, korn: true },
};

/** Legt unter jede umrandete Form einen weißen Stanzrand bzw. einen versetzten Schatten. */
function unterlegen(svg, stil) {
  if (!stil.rand && !stil.schatten) return svg;
  const umrandet = new RegExp(`<(?:path|rect|circle|ellipse) [^<>]*stroke="${stil.line()}"[^<>]*/>`, 'g');
  return svg.replace(umrandet, (form) => {
    const breite = Number(/stroke-width="([\d.]+)"/.exec(form)?.[1] ?? stil.w);
    const unter = (farbe, dazu) =>
      form
        .replace(/stroke="[^"]*"/, `stroke="${farbe}"`)
        .replace(/stroke-width="[^"]*"/, `stroke-width="${breite + dazu}"`)
        .replace(/fill="(?!none)[^"]*"/, `fill="${farbe}"`);
    let out = '';
    if (stil.schatten) out += `<g transform="translate(${stil.schatten} ${stil.schatten})" opacity="0.3">${unter(INK, stil.rand ?? 0)}</g>`;
    if (stil.rand) out += unter('#ffffff', stil.rand);
    return out + form;
  });
}

/** Feines Papierkorn als halbdurchsichtige Punkte, umlaufend wie der Rest. */
function korn() {
  const r = rng(907);
  return Array.from({ length: 420 }, () => `<circle cx="${n(r() * S)}" cy="${n(r() * S)}" r="${n(0.5 + r() * 0.7)}" fill="${r() > 0.5 ? '#fff' : '#4a3626'}" opacity="0.22"/>`).join('');
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Wiederholt ein Stück um die Kachel herum, damit sie an allen Kanten nahtlos anschließt. */
const wrap = (body) =>
  [-S, 0, S].flatMap((dx) => [-S, 0, S].map((dy) => `<g transform="translate(${dx} ${dy})">${body}</g>`)).join('');

const bg = (fill) => `<rect x="-2" y="-2" width="${S + 4}" height="${S + 4}" fill="${fill}"/>`;
const n = (v) => Math.round(v * 10) / 10;

function pen(stil, dunkel, width = stil.w) {
  return `stroke="${stil.line(dunkel)}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
}
const shine = (d, width = 3, opacity = 0.75) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const stroke = (d, color, width) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Abgerundetes, leicht unregelmäßiges Vieleck (Stein, Scholle). */
function blob(cx, cy, rx, ry, r, points = 7, wobble = 0.22) {
  const p = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2 + r() * 0.35;
    const k = 1 - wobble / 2 + r() * wobble;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${mid(p[points - 1], p[0]).map(n).join(' ')}`;
  for (let i = 0; i < points; i += 1) d += `Q${p[i].map(n).join(' ')} ${mid(p[i], p[(i + 1) % points]).map(n).join(' ')}`;
  return `${d}Z`;
}

/** Gleichmäßig verteilte, leicht verrückte Plätze (keine Häufchen, kein sichtbares Raster). */
function spots(cols, rows, r, jitter = 0.5) {
  const out = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const shift = (y % 2) * 0.5;
      out.push([((x + 0.5 + shift + (r() - 0.5) * jitter) * S) / cols, ((y + 0.5 + (r() - 0.5) * jitter) * S) / rows]);
    }
  }
  return out;
}

const flower = (x, y, stil, petals = '#fff6e0', heart = '#ffc533') =>
  `<g transform="translate(${n(x)} ${n(y)})">` +
  [0, 72, 144, 216, 288].map((a) => `<circle cy="-6" r="4.6" transform="rotate(${a})" fill="${petals}" ${pen(stil, '#4e9a2c', stil.w * 0.7)}/>`).join('') +
  `<circle r="3.6" fill="${heart}"/></g>`;

const nail = (x, y, stil) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#d9dde6" ${pen(stil, '#8a5a2c', 2)}/>`;

/** Reihen versetzter, abgerundeter Steine (Backstein, Pflaster). */
function courses(rows, perRow, draw) {
  const h = S / rows;
  const w = S / perRow;
  let out = '';
  for (let row = 0; row < rows; row += 1) {
    for (let i = 0; i < perRow; i += 1) out += draw(i * w + (row % 2) * (w / 2), row * h, w, h, row, i);
  }
  return out;
}

export const KACHELN = {
  gras(stil) {
    const r = rng(11);
    const tufts = spots(4, 4, r, 0.55)
      .map(([x, y], i) => {
        if (i === 6) return flower(x, y, stil);
        const h = 12 + r() * 5;
        const fill = i % 3 ? '#9bdc4a' : '#b4e95c';
        const d = `M${n(x - 8)} ${n(y + 5)}Q${n(x - 12)} ${n(y - h * 0.5)} ${n(x - 9)} ${n(y - h * 0.7)}Q${n(x - 3)} ${n(y - h * 0.4)} ${n(x - 2)} ${n(y - 1)}Q${n(x - 4)} ${n(y - h)} ${n(x + 1)} ${n(y - h - 3)}Q${n(x + 6)} ${n(y - h * 0.6)} ${n(x + 3)} ${n(y - 1)}Q${n(x + 6)} ${n(y - h * 0.7)} ${n(x + 11)} ${n(y - h * 0.6)}Q${n(x + 12)} ${n(y - 1)} ${n(x + 7)} ${n(y + 5)}Z`;
        return `<path d="${d}" fill="${fill}" ${pen(stil, '#4e9a2c', stil.w * 0.8).replace(INK, '#2f5e22')}/>`;
      })
      .join('');
    return bg('#72c23a') + wrap(tufts);
  },

  erde(stil) {
    const r = rng(23);
    const stones = spots(3, 3, r, 0.7)
      .map(([x, y], i) => {
        const big = i % 3 === 0;
        const rx = big ? 14 : 8;
        const ry = big ? 10 : 6;
        return `<path d="${blob(x, y, rx, ry, r, 6)}" fill="${big ? '#d99a5e' : '#b8743f'}" ${pen(stil, '#6e3f1f')}/>` +
          shine(`M${n(x - rx * 0.55)} ${n(y - ry * 0.2)}Q${n(x - rx * 0.35)} ${n(y - ry * 0.6)} ${n(x)} ${n(y - ry * 0.6)}`, 2.4, 0.55);
      })
      .join('');
    const crumbs = spots(4, 4, r, 0.9).map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.6 + r() * 1.6)}" fill="#7d4a26"/>`).join('');
    return bg('#9d6034') + wrap(crumbs + stones);
  },

  stein(stil) {
    const r = rng(97);
    const rocks = [
      [28, 24, 33, 26], [88, 20, 28, 24], [60, 62, 34, 25], [6, 66, 24, 24], [32, 102, 32, 23], [92, 98, 30, 28],
    ]
      .map(([x, y, rx, ry], i) =>
        `<path d="${blob(x, y, rx, ry, r, 6, 0.2)}" fill="${['#b9c2d0', '#aab4c5', '#c6cedb'][i % 3]}" ${pen(stil, '#6d788e')}/>` +
        shine(`M${x - rx * 0.6} ${y - ry * 0.2}Q${x - rx * 0.5} ${y - ry * 0.62} ${x - rx * 0.05} ${y - ry * 0.66}`, 3.4, 0.7))
      .join('');
    return bg('#8b96ab') + wrap(rocks);
  },

  sand(stil) {
    const r = rng(113);
    const waves = spots(2, 4, r, 0.35)
      .map(([x, y]) => stroke(`M${n(x - 18)} ${n(y + 3)}Q${n(x - 6)} ${n(y - 8)} ${n(x + 4)} ${n(y)}T${n(x + 22)} ${n(y - 2)}`, '#e5b95c', 4.5) +
        shine(`M${n(x - 16)} ${n(y + 8)}Q${n(x - 6)} ${n(y - 2)} ${n(x + 2)} ${n(y + 4)}`, 3, 0.7))
      .join('');
    const shell = `<path d="M84 80c-11-3-13-14-6-19 5-4 13-2 15 4 2 7-2 14-9 15Z" fill="#ffc9b0" ${pen(stil, '#c87a5a', stil.w * 0.8)}/>` + stroke('M84 79 79 65M84 79 88 64', '#c87a5a', 1.8);
    const grains = spots(5, 5, r, 0.9).map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="1.7" fill="#d9a94e"/>`).join('');
    return bg('#f8d97e') + wrap(grains + waves + shell);
  },

  schnee(stil) {
    const r = rng(131);
    const drifts = spots(2, 3, r, 0.4)
      .map(([x, y]) => stroke(`M${n(x - 20)} ${n(y)}Q${n(x - 10)} ${n(y - 12)} ${n(x)} ${n(y - 2)}Q${n(x + 9)} ${n(y - 10)} ${n(x + 20)} ${n(y - 1)}`, '#c4dcf5', 5))
      .join('');
    const sparkle = (x, y, s) => `<path d="M${x} ${y - s}Q${x + 1.5} ${y - 1.5} ${x + s} ${y}Q${x + 1.5} ${y + 1.5} ${x} ${y + s}Q${x - 1.5} ${y + 1.5} ${x - s} ${y}Q${x - 1.5} ${y - 1.5} ${x} ${y - s}Z" fill="#fff" ${pen(stil, '#8fb8e6', stil.w * 0.55)}/>`;
    return bg('#eef7ff') + wrap(drifts + sparkle(26, 78, 9) + sparkle(94, 24, 7) + sparkle(78, 96, 5));
  },

  wasser(stil) {
    const wave = (x, y) => {
      const d = `M${x - 24} ${y}Q${x - 14} ${y - 11} ${x - 3} ${y - 3}Q${x + 1} ${y + 1} ${x + 8} ${y - 1}Q${x + 18} ${y - 6} ${x + 22} ${y - 2}`;
      return stroke(d, stil.line('#2a86c9'), 8) + stroke(d, '#c9f1ff', 8 - stil.w);
    };
    const bubble = (x, y, s) => `<circle cx="${x}" cy="${y}" r="${s}" fill="#c9f1ff" fill-opacity="0.85"/>`;
    return bg('#3fb4ea') + wrap(wave(30, 30) + wave(90, 60) + wave(36, 94) + bubble(86, 20, 3.5) + bubble(96, 28, 2) + bubble(62, 108, 2.6));
  },

  holz(stil) {
    // Rinde aus kurzen, runden Furchen; durchgehende Tuschelinien sahen am Stamm wie ein Strichcode aus.
    const ridge = (x, y, h, k) => {
      const d = `M${x} ${y}q${k} ${h / 2} 0 ${h}`;
      return stroke(d, stil.line('#8d5426') === '#8d5426' ? '#8d5426' : '#6a3d1c', 6) + shine(`M${x + 6} ${y + 6}q${k * 0.6} ${h / 2 - 6} 0 ${h - 14}`, 2.6, 0.22);
    };
    const knot = `<ellipse cx="62" cy="70" rx="8" ry="12" fill="#8d5426" ${pen(stil, '#7a4a22')}/><ellipse cx="62" cy="70" rx="2.6" ry="5" fill="#5d3414"/>`;
    return bg('#c98a47') + wrap(
      ridge(14, 8, 48, 6) + ridge(14, 76, 30, -5) + ridge(40, 40, 56, -6) + ridge(62, 4, 34, 5) +
      ridge(86, 58, 50, 6) + ridge(88, 10, 26, -5) + ridge(108, 34, 40, -5) + ridge(56, 96, 34, 5) + knot);
  },

  planken(stil) {
    let out = '';
    [['#f0b869', 0, 70], ['#e6a857', 30, 25], ['#f4c178', 60, 96], ['#e9ae5e', 90, 48]].forEach(([fill, y, cut]) => {
      out += `<rect x="-6" y="${y}" width="132" height="30" rx="5" fill="${fill}" ${pen(stil, '#9b642c')}/>`;
      out += stroke(`M${cut} ${y + 2}v26`, stil.line('#9b642c'), stil.w);
      out += stroke(`M${(cut + 26) % 96 + 8} ${y + 13}q12 -5 26 0`, '#c8893f', 2.6);
      out += shine(`M${(cut + 66) % 90 + 8} ${y + 6}h18`, 2.4, 0.65);
      out += nail(cut - 7, y + 15, stil) + nail(cut + 8, y + 15, stil);
    });
    return bg('#e6a857') + wrap(out);
  },

  pflaster(stil) {
    const r = rng(83);
    const tones = ['#d3cbbd', '#c4c9d1', '#e0d5c0', '#bfc6cf'];
    const cells = courses(4, 3, (x, y, w, h, row, i) =>
      `<path d="${blob(x + w / 2, y + h / 2, w * 0.52, h * 0.53, r, 8, 0.12)}" fill="${tones[(row + i * 3) % 4]}" ${pen(stil, '#7d7468')}/>` +
      shine(`M${x + 8} ${y + 13}Q${x + 9} ${y + 6} ${x + 18} ${y + 6}`, 2.8, 0.75));
    return bg('#9a9184') + wrap(cells);
  },

  backstein(stil) {
    const tones = ['#ee6b4d', '#e05a40', '#f47d57'];
    const bricks = courses(4, 2, (x, y, w, h, row, i) =>
      `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="7" fill="${tones[(row * 2 + i) % 3]}" ${pen(stil, '#a3352a')}/>` +
      shine(`M${x + 10} ${y + 14}q0 -5 6 -5h14`, 2.8, 0.6));
    return bg('#f6e3c4') + wrap(bricks);
  },

  dachziegel(stil) {
    const tile = (x, y, fill) =>
      `<path d="M${x - 15} ${y - 8}H${x + 15}V${y + 16}Q${x + 15} ${y + 30} ${x} ${y + 30}Q${x - 15} ${y + 30} ${x - 15} ${y + 16}Z" fill="${fill}" ${pen(stil, '#8e2b22')}/>` +
      shine(`M${x - 8} ${y + 4}v13q0 5 4 6`, 3, 0.55);
    let out = '';
    // Von unten nach oben, damit jede Reihe die darunterliegende überdeckt (auch über die Kante hinweg).
    for (let row = 5; row >= -2; row -= 1) {
      for (let i = -1; i <= 4; i += 1) out += tile(i * 30 + (((row % 2) + 2) % 2) * 15, row * 30, (((i + 4) % 4) * 3 + ((row + 4) % 4)) % 5 === 0 ? '#f0694a' : '#e4503a');
    }
    return bg('#e4503a') + out;
  },

  fachwerk(stil) {
    const beam = (d) => stroke(d, stil.line('#5d3718'), 15 + stil.w * 2) + stroke(d, '#9a5f34', 15);
    const wood =
      beam('M0 0L120 120') +
      beam('M60 -4V124') +
      beam('M0 0H120') + beam('M0 120H120') + beam('M0 -4V124') + beam('M120 -4V124');
    const grain = stroke('M14 2h24M80 2h20M14 118h30M82 118h22M2 20v30M118 66v30M60 22v20', '#c1834c', 2.4);
    const pegs = [[60, 2], [60, 60], [60, 118]].map(([x, y]) => nail(x, y, stil)).join('');
    return bg('#fbeecb') + stroke('M24 92q6 -5 12 0M84 36q6 -5 12 0', '#e6d2a2', 3) + wood + grain + pegs;
  },

  stroh(stil) {
    const r = rng(251);
    const straws = spots(5, 5, r, 0.8)
      .map(([x, y], i) => {
        const a = -0.55 + r() * 0.5 + (i % 4 === 0 ? 1.4 : 0);
        const d = `M${n(x - Math.cos(a) * 17)} ${n(y - Math.sin(a) * 17)}L${n(x + Math.cos(a) * 17)} ${n(y + Math.sin(a) * 17)}`;
        return stroke(d, stil.line('#a8741c'), 8) + stroke(d, ['#ffdc5c', '#ffe98a', '#f7c83f'][i % 3], 8 - stil.w);
      })
      .join('');
    return bg('#d9a42c') + wrap(straws);
  },

  'kiste-seite'(stil) {
    const boards = [0, 1, 2, 3].map((i) => `<rect x="6" y="${8 + i * 26}" width="108" height="26" rx="4" fill="${i % 2 ? '#d99045' : '#e59f52'}" ${pen(stil, '#7a4a22')}/>`).join('');
    const band = (x) => `<rect x="${x}" y="6" width="14" height="108" rx="4" fill="#8f9bb5" ${pen(stil, '#525c75')}/>` + nail(x + 7, 16, stil) + nail(x + 7, 104, stil);
    const lock = `<rect x="44" y="44" width="32" height="32" rx="9" fill="#ffc533" ${pen(stil, '#a8741c')}/><circle cx="60" cy="56" r="5" fill="${INK}"/><path d="M57 58h6l2 11H55Z" fill="${INK}"/>` + shine('M50 56v-4q0 -2 3 -2', 2.6, 0.8);
    return bg('#8a5427') + boards + band(12) + band(94) + lock + `<rect x="2" y="2" width="116" height="116" rx="8" fill="none" stroke="${stil.line('#7a4a22')}" stroke-width="${stil.w * 1.6}"/>`;
  },

  leuchtstein(stil) {
    const r = rng(311);
    const gems = [[32, 32, 27, 26], [88, 34, 26, 27], [34, 90, 28, 25], [90, 90, 25, 26]]
      .map(([x, y, rx, ry]) =>
        `<path d="${blob(x, y, rx, ry, r, 6, 0.18)}" fill="#ffe36b" ${pen(stil, '#d8891c')}/><ellipse cx="${x}" cy="${y}" rx="${rx * 0.5}" ry="${ry * 0.45}" fill="#fff6bd"/>` +
        shine(`M${x - rx * 0.55} ${y - ry * 0.1}q1 ${-ry * 0.5} ${rx * 0.45} ${-ry * 0.55}`, 3.2, 0.95))
      .join('');
    return bg('#f2a52e') + wrap(gems);
  },
};

export function kachelSvg(id, name = 'sticker', px = S) {
  const stil = STILE[name];
  const body = unterlegen(KACHELN[id](stil), stil) + (stil.korn ? korn() : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${S} ${S}">${body}</svg>`;
}

function loadSharp() {
  const require = createRequire(import.meta.url);
  try {
    return require('sharp');
  } catch {
    return require(resolve(import.meta.dirname, '../../node_modules/.pnpm/node_modules/sharp'));
  }
}

export async function renderKacheln(dir, stil = 'sticker', px = S) {
  const sharp = loadSharp();
  mkdirSync(dir, { recursive: true });
  for (const id of Object.keys(KACHELN)) {
    // In doppelter Größe rendern und verkleinern: glattere Kanten.
    let bild = sharp(Buffer.from(kachelSvg(id, stil, px * 2))).resize(px, px);
    if (STILE[stil].ton) bild = bild.modulate(STILE[stil].ton);
    const png = await bild.png().toBuffer();
    writeFileSync(join(dir, `${id}.png`), png);
  }
  return Object.keys(KACHELN);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const ids = await renderKacheln(resolve(arg('ausgabe', 'sticker-kacheln')), arg('stil', 'sticker'), Number(arg('px', S)));
  console.log(`${ids.length} Kacheln gezeichnet.`);
}

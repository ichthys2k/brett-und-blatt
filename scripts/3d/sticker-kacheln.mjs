#!/usr/bin/env node
// Zeichnet das Texturpaket „Sticker“ für die Klötzchen-Welt als SVG (eigene Zeichnungen, keine Vorlagen) und rendert es
// zu 120-px-Kacheln. Danach baut `atlas-bauen.mjs` daraus den zweiten Atlas mit demselben Raster wie der erste.
//
//   node scripts/3d/sticker-kacheln.mjs --ausgabe <dir> [--px 120]

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const S = 120;
const INK = '#2b2233';

/** Stil „A3 · Feine Linie“ (Wahl vom 27.12.2026): dünne Tuschekontur, flache Farben. */
const W = 1.7;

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

function pen(width = W) {
  return `stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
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

const flower = (x, y, petals = '#fff6e0', heart = '#ffc533') =>
  `<g transform="translate(${n(x)} ${n(y)})">` +
  [0, 72, 144, 216, 288].map((a) => `<circle cy="-6" r="4.6" transform="rotate(${a})" fill="${petals}" ${pen(W * 0.7)}/>`).join('') +
  `<circle r="3.6" fill="${heart}"/></g>`;

const nail = (x, y) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#d9dde6" ${pen(2)}/>`;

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
  gras() {
    const r = rng(11);
    const tufts = spots(4, 4, r, 0.55)
      .map(([x, y], i) => {
        if (i === 6) return flower(x, y);
        const h = 12 + r() * 5;
        const fill = i % 3 ? '#9bdc4a' : '#b4e95c';
        const d = `M${n(x - 8)} ${n(y + 5)}Q${n(x - 12)} ${n(y - h * 0.5)} ${n(x - 9)} ${n(y - h * 0.7)}Q${n(x - 3)} ${n(y - h * 0.4)} ${n(x - 2)} ${n(y - 1)}Q${n(x - 4)} ${n(y - h)} ${n(x + 1)} ${n(y - h - 3)}Q${n(x + 6)} ${n(y - h * 0.6)} ${n(x + 3)} ${n(y - 1)}Q${n(x + 6)} ${n(y - h * 0.7)} ${n(x + 11)} ${n(y - h * 0.6)}Q${n(x + 12)} ${n(y - 1)} ${n(x + 7)} ${n(y + 5)}Z`;
        return `<path d="${d}" fill="${fill}" ${pen(W * 0.8).replace(INK, '#2f5e22')}/>`;
      })
      .join('');
    return bg('#72c23a') + wrap(tufts);
  },

  erde() {
    const r = rng(23);
    const stones = spots(3, 3, r, 0.7)
      .map(([x, y], i) => {
        const big = i % 3 === 0;
        const rx = big ? 14 : 8;
        const ry = big ? 10 : 6;
        return `<path d="${blob(x, y, rx, ry, r, 6)}" fill="${big ? '#d99a5e' : '#b8743f'}" ${pen()}/>` +
          shine(`M${n(x - rx * 0.55)} ${n(y - ry * 0.2)}Q${n(x - rx * 0.35)} ${n(y - ry * 0.6)} ${n(x)} ${n(y - ry * 0.6)}`, 2.4, 0.55);
      })
      .join('');
    const crumbs = spots(4, 4, r, 0.9).map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.6 + r() * 1.6)}" fill="#7d4a26"/>`).join('');
    return bg('#9d6034') + wrap(crumbs + stones);
  },

  stein() {
    const r = rng(97);
    const rocks = [
      [28, 24, 33, 26], [88, 20, 28, 24], [60, 62, 34, 25], [6, 66, 24, 24], [32, 102, 32, 23], [92, 98, 30, 28],
    ]
      .map(([x, y, rx, ry], i) =>
        `<path d="${blob(x, y, rx, ry, r, 6, 0.2)}" fill="${['#b9c2d0', '#aab4c5', '#c6cedb'][i % 3]}" ${pen()}/>` +
        shine(`M${x - rx * 0.6} ${y - ry * 0.2}Q${x - rx * 0.5} ${y - ry * 0.62} ${x - rx * 0.05} ${y - ry * 0.66}`, 3.4, 0.7))
      .join('');
    return bg('#8b96ab') + wrap(rocks);
  },

  sand() {
    const r = rng(113);
    const waves = spots(2, 4, r, 0.35)
      .map(([x, y]) => stroke(`M${n(x - 18)} ${n(y + 3)}Q${n(x - 6)} ${n(y - 8)} ${n(x + 4)} ${n(y)}T${n(x + 22)} ${n(y - 2)}`, '#e5b95c', 4.5) +
        shine(`M${n(x - 16)} ${n(y + 8)}Q${n(x - 6)} ${n(y - 2)} ${n(x + 2)} ${n(y + 4)}`, 3, 0.7))
      .join('');
    const shell = `<path d="M84 80c-11-3-13-14-6-19 5-4 13-2 15 4 2 7-2 14-9 15Z" fill="#ffc9b0" ${pen(W * 0.8)}/>` + stroke('M84 79 79 65M84 79 88 64', '#c87a5a', 1.8);
    const grains = spots(5, 5, r, 0.9).map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="1.7" fill="#d9a94e"/>`).join('');
    return bg('#f8d97e') + wrap(grains + waves + shell);
  },

  schnee() {
    const r = rng(131);
    const drifts = spots(2, 3, r, 0.4)
      .map(([x, y]) => stroke(`M${n(x - 20)} ${n(y)}Q${n(x - 10)} ${n(y - 12)} ${n(x)} ${n(y - 2)}Q${n(x + 9)} ${n(y - 10)} ${n(x + 20)} ${n(y - 1)}`, '#c4dcf5', 5))
      .join('');
    const sparkle = (x, y, s) => `<path d="M${x} ${y - s}Q${x + 1.5} ${y - 1.5} ${x + s} ${y}Q${x + 1.5} ${y + 1.5} ${x} ${y + s}Q${x - 1.5} ${y + 1.5} ${x - s} ${y}Q${x - 1.5} ${y - 1.5} ${x} ${y - s}Z" fill="#fff" ${pen(W * 0.55)}/>`;
    return bg('#eef7ff') + wrap(drifts + sparkle(26, 78, 9) + sparkle(94, 24, 7) + sparkle(78, 96, 5));
  },

  wasser() {
    const wave = (x, y) => {
      const d = `M${x - 24} ${y}Q${x - 14} ${y - 11} ${x - 3} ${y - 3}Q${x + 1} ${y + 1} ${x + 8} ${y - 1}Q${x + 18} ${y - 6} ${x + 22} ${y - 2}`;
      return stroke(d, INK, 8) + stroke(d, '#c9f1ff', 8 - W);
    };
    const bubble = (x, y, s) => `<circle cx="${x}" cy="${y}" r="${s}" fill="#c9f1ff" fill-opacity="0.85"/>`;
    return bg('#3fb4ea') + wrap(wave(30, 30) + wave(90, 60) + wave(36, 94) + bubble(86, 20, 3.5) + bubble(96, 28, 2) + bubble(62, 108, 2.6));
  },

  holz() {
    // Rinde aus kurzen, runden Furchen; durchgehende Tuschelinien sahen am Stamm wie ein Strichcode aus.
    const ridge = (x, y, h, k) => {
      const d = `M${x} ${y}q${k} ${h / 2} 0 ${h}`;
      return stroke(d, '#6a3d1c', 6) + shine(`M${x + 6} ${y + 6}q${k * 0.6} ${h / 2 - 6} 0 ${h - 14}`, 2.6, 0.22);
    };
    const knot = `<ellipse cx="62" cy="70" rx="8" ry="12" fill="#8d5426" ${pen()}/><ellipse cx="62" cy="70" rx="2.6" ry="5" fill="#5d3414"/>`;
    return bg('#c98a47') + wrap(
      ridge(14, 8, 48, 6) + ridge(14, 76, 30, -5) + ridge(40, 40, 56, -6) + ridge(62, 4, 34, 5) +
      ridge(86, 58, 50, 6) + ridge(88, 10, 26, -5) + ridge(108, 34, 40, -5) + ridge(56, 96, 34, 5) + knot);
  },

  planken() {
    let out = '';
    [['#f0b869', 0, 70], ['#e6a857', 30, 25], ['#f4c178', 60, 96], ['#e9ae5e', 90, 48]].forEach(([fill, y, cut]) => {
      out += `<rect x="-6" y="${y}" width="132" height="30" rx="5" fill="${fill}" ${pen()}/>`;
      out += stroke(`M${cut} ${y + 2}v26`, INK, W);
      out += stroke(`M${(cut + 26) % 96 + 8} ${y + 13}q12 -5 26 0`, '#c8893f', 2.6);
      out += shine(`M${(cut + 66) % 90 + 8} ${y + 6}h18`, 2.4, 0.65);
      out += nail(cut - 7, y + 15) + nail(cut + 8, y + 15);
    });
    return bg('#e6a857') + wrap(out);
  },

  pflaster() {
    const r = rng(83);
    const tones = ['#d3cbbd', '#c4c9d1', '#e0d5c0', '#bfc6cf'];
    const cells = courses(4, 3, (x, y, w, h, row, i) =>
      `<path d="${blob(x + w / 2, y + h / 2, w * 0.52, h * 0.53, r, 8, 0.12)}" fill="${tones[(row + i * 3) % 4]}" ${pen()}/>` +
      shine(`M${x + 8} ${y + 13}Q${x + 9} ${y + 6} ${x + 18} ${y + 6}`, 2.8, 0.75));
    return bg('#9a9184') + wrap(cells);
  },

  backstein() {
    const tones = ['#ee6b4d', '#e05a40', '#f47d57'];
    const bricks = courses(4, 2, (x, y, w, h, row, i) =>
      `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="7" fill="${tones[(row * 2 + i) % 3]}" ${pen()}/>` +
      shine(`M${x + 10} ${y + 14}q0 -5 6 -5h14`, 2.8, 0.6));
    return bg('#f6e3c4') + wrap(bricks);
  },

  dachziegel() {
    const tile = (x, y, fill) =>
      `<path d="M${x - 15} ${y - 8}H${x + 15}V${y + 16}Q${x + 15} ${y + 30} ${x} ${y + 30}Q${x - 15} ${y + 30} ${x - 15} ${y + 16}Z" fill="${fill}" ${pen()}/>` +
      shine(`M${x - 8} ${y + 4}v13q0 5 4 6`, 3, 0.55);
    let out = '';
    // Von unten nach oben, damit jede Reihe die darunterliegende überdeckt (auch über die Kante hinweg).
    for (let row = 5; row >= -2; row -= 1) {
      for (let i = -1; i <= 4; i += 1) out += tile(i * 30 + (((row % 2) + 2) % 2) * 15, row * 30, (((i + 4) % 4) * 3 + ((row + 4) % 4)) % 5 === 0 ? '#f0694a' : '#e4503a');
    }
    return bg('#e4503a') + out;
  },

  fachwerk() {
    const beam = (d) => stroke(d, INK, 15 + W * 2) + stroke(d, '#9a5f34', 15);
    const wood =
      beam('M0 0L120 120') +
      beam('M60 -4V124') +
      beam('M0 0H120') + beam('M0 120H120') + beam('M0 -4V124') + beam('M120 -4V124');
    const grain = stroke('M14 2h24M80 2h20M14 118h30M82 118h22M2 20v30M118 66v30M60 22v20', '#c1834c', 2.4);
    const pegs = [[60, 2], [60, 60], [60, 118]].map(([x, y]) => nail(x, y)).join('');
    return bg('#fbeecb') + stroke('M24 92q6 -5 12 0M84 36q6 -5 12 0', '#e6d2a2', 3) + wood + grain + pegs;
  },

  stroh() {
    const r = rng(251);
    const straws = spots(5, 5, r, 0.8)
      .map(([x, y], i) => {
        const a = -0.55 + r() * 0.5 + (i % 4 === 0 ? 1.4 : 0);
        const d = `M${n(x - Math.cos(a) * 17)} ${n(y - Math.sin(a) * 17)}L${n(x + Math.cos(a) * 17)} ${n(y + Math.sin(a) * 17)}`;
        return stroke(d, INK, 8) + stroke(d, ['#ffdc5c', '#ffe98a', '#f7c83f'][i % 3], 8 - W);
      })
      .join('');
    return bg('#d9a42c') + wrap(straws);
  },

  'kiste-seite'() {
    const boards = [0, 1, 2, 3].map((i) => `<rect x="6" y="${8 + i * 26}" width="108" height="26" rx="4" fill="${i % 2 ? '#d99045' : '#e59f52'}" ${pen()}/>`).join('');
    const band = (x) => `<rect x="${x}" y="6" width="14" height="108" rx="4" fill="#8f9bb5" ${pen()}/>` + nail(x + 7, 16) + nail(x + 7, 104);
    const lock = `<rect x="44" y="44" width="32" height="32" rx="9" fill="#ffc533" ${pen()}/><circle cx="60" cy="56" r="5" fill="${INK}"/><path d="M57 58h6l2 11H55Z" fill="${INK}"/>` + shine('M50 56v-4q0 -2 3 -2', 2.6, 0.8);
    return bg('#8a5427') + boards + band(12) + band(94) + lock + `<rect x="2" y="2" width="116" height="116" rx="8" fill="none" stroke="${INK}" stroke-width="${W * 1.6}"/>`;
  },

  leuchtstein() {
    const r = rng(311);
    const gems = [[32, 32, 27, 26], [88, 34, 26, 27], [34, 90, 28, 25], [90, 90, 25, 26]]
      .map(([x, y, rx, ry]) =>
        `<path d="${blob(x, y, rx, ry, r, 6, 0.18)}" fill="#ffe36b" ${pen()}/><ellipse cx="${x}" cy="${y}" rx="${rx * 0.5}" ry="${ry * 0.45}" fill="#fff6bd"/>` +
        shine(`M${x - rx * 0.55} ${y - ry * 0.1}q1 ${-ry * 0.5} ${rx * 0.45} ${-ry * 0.55}`, 3.2, 0.95))
      .join('');
    return bg('#f2a52e') + wrap(gems);
  },

  dunkelholz() {
    let out = '';
    [['#8a5a34', 0, 76], ['#7b4f2d', 40, 28], ['#855632', 80, 100]].forEach(([fill, y, cut]) => {
      out += `<rect x="-6" y="${y}" width="132" height="40" rx="6" fill="${fill}" ${pen()}/>`;
      out += stroke(`M${cut} ${y + 2}v36`, INK, W);
      out += stroke(`M${(cut + 20) % 90 + 8} ${y + 14}q14 -6 30 0M${(cut + 56) % 90 + 8} ${y + 29}q9 -4 18 0`, '#5d3a20', 3);
      out += shine(`M${(cut + 68) % 88 + 10} ${y + 7}h16`, 2.4, 0.4) + nail(cut - 8, y + 20) + nail(cut + 9, y + 20);
    });
    return bg('#7b4f2d') + wrap(out);
  },

  marmor() {
    const vein = (d, w = 3.2) => stroke(d, '#b9b5c8', w);
    return bg('#f3f1f6') + wrap(
      vein('M-4 34C20 40 30 18 52 26S86 54 124 34') + vein('M52 26q8 16 2 32', 1.8) +
      vein('M-4 96C22 80 46 108 70 92S104 78 124 96') + vein('M70 92q14 6 16 20', 1.8) +
      stroke('M16 62l14 6M92 66l12 -6', '#d9d5e4', 3) + shine('M14 14h22', 4, 0.9) + shine('M78 112h18', 4, 0.9));
  },

  lehm() {
    const r = rng(271);
    const dents = spots(3, 3, r, 0.7)
      .map(([x, y]) => stroke(`M${n(x - 9)} ${n(y)}q9 ${n(6 + r() * 3)} 18 0`, '#a95c36', 4) + shine(`M${n(x - 7)} ${n(y + 8)}q7 4 14 0`, 2.4, 0.3))
      .join('');
    const crack = stroke('M18 14l10 9 -3 11M84 70l-11 8 4 12M96 18l9 7', INK, W);
    return bg('#cf8156') + wrap(dents + crack);
  },

  moos() {
    const r = rng(269);
    const rocks = [[30, 30, 32, 27], [90, 28, 29, 26], [62, 76, 33, 27], [6, 84, 26, 26], [96, 104, 27, 22]]
      .map(([x, y, rx, ry]) => `<path d="${blob(x, y, rx, ry, r, 6, 0.2)}" fill="#aab4c5" ${pen()}/>` + shine(`M${x - rx * 0.55} ${y}q2 ${-ry * 0.55} ${rx * 0.5} ${-ry * 0.62}`, 3, 0.6))
      .join('');
    const moss = [[20, 14, 22, 12], [78, 50, 24, 13], [40, 100, 26, 14], [108, 74, 14, 12]]
      .map(([x, y, rx, ry]) => `<path d="${blob(x, y, rx, ry, r, 9, 0.55)}" fill="#7cbf45" ${pen()}/>` +
        `<circle cx="${x - rx * 0.35}" cy="${y - ry * 0.2}" r="2.6" fill="#b4e95c"/><circle cx="${x + rx * 0.3}" cy="${y + ry * 0.15}" r="2" fill="#b4e95c"/>`)
      .join('');
    return bg('#8b96ab') + wrap(rocks + moss);
  },

  eis() {
    const crack = (d) => stroke(d, '#7fc4ea', 3.4);
    return bg('#bfe8fb') + wrap(
      crack('M-4 40L26 32L44 52L78 44L96 16L124 22') + crack('M44 52L38 82L58 100L54 124M58 100L92 90L124 104M92 90L78 44') +
      shine('M10 76l18 -18', 7, 0.9) + shine('M22 82l10 -10', 4, 0.9) + shine('M68 78l16 -16', 6, 0.8) + shine('M56 22l12 -12', 4, 0.9));
  },

  pilz() {
    const dot = (x, y, rad) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="#fff6e0" ${pen()}/>`;
    return bg('#e4503a') + wrap(
      dot(22, 22, 13) + dot(82, 30, 9) + dot(52, 66, 15) + dot(108, 84, 12) + dot(20, 100, 8) +
      shine('M44 26q4 -6 11 -6M88 58q4 -6 11 -6M70 108q4 -6 11 -6', 3, 0.5));
  },

  erz() {
    const nugget = (x, y, rx, ry, r) => `<path d="${blob(x, y, rx, ry, r, 6, 0.35)}" fill="#ffc533" ${pen()}/>` + shine(`M${x - rx * 0.45} ${y - ry * 0.05}q1 ${-ry * 0.45} ${rx * 0.4} ${-ry * 0.5}`, 2.8, 0.9);
    const gem = (x, y) => `<path d="M${x} ${y - 13}L${x + 10} ${y - 2}L${x} ${y + 13}L${x - 10} ${y - 2}Z" fill="#4fc3f7" ${pen()}/>` + stroke(`M${x - 10} ${y - 2}h20M${x} ${y - 13}v26`, '#1f8fd0', 1.4) + shine(`M${x - 5} ${y - 4}l4 -5`, 2.4, 0.9);
    const r = rng(227);
    const pebbles = spots(3, 3, r, 0.8).map(([x, y]) => `<path d="${blob(x, y, 9, 7, r, 6)}" fill="#aab4c5" opacity="0.8"/>`).join('');
    return bg('#8b96ab') + wrap(pebbles + nugget(32, 30, 19, 15, r) + nugget(80, 82, 17, 14, r) + nugget(96, 66, 9, 8, r) + gem(86, 26) + gem(28, 86));
  },

  glas() {
    // Durchsichtig: kein Hintergrund mit voller Deckung, damit man hindurchsieht.
    return `<rect width="${S}" height="${S}" fill="#bfe6f7" fill-opacity="0.4"/>` +
      `<rect x="4" y="4" width="112" height="112" rx="8" fill="none" stroke="#e3f6ff" stroke-width="9"/>` +
      `<rect x="8.5" y="8.5" width="103" height="103" rx="5" fill="none" ${pen()}/>` +
      shine('M26 70L70 26', 8, 0.85) + shine('M34 90L90 34', 3.5, 0.85) + shine('M76 98l20 -20', 6, 0.7);
  },

  laterne() {
    const pane = (x, y) => `<rect x="${x}" y="${y}" width="42" height="42" rx="8" fill="#ffd95e" ${pen()}/><ellipse cx="${x + 21}" cy="${y + 23}" rx="13" ry="14" fill="#fff6bd"/>` + shine(`M${x + 8} ${y + 17}q0 -9 9 -9`, 3, 0.95);
    return bg('#6b4a33') + pane(13, 13) + pane(65, 13) + pane(13, 65) + pane(65, 65) +
      [[7, 7], [113, 7], [7, 113], [113, 113]].map(([x, y]) => nail(x, y)).join('');
  },

  tisch() {
    let cells = '';
    for (let y = 0; y < 6; y += 1) for (let x = 0; x < 6; x += 1) cells += `<rect x="${18 + x * 14}" y="${18 + y * 14}" width="14" height="14" fill="${(x + y) % 2 ? '#8a5a34' : '#fbeecb'}"/>`;
    return bg('#e6a857') + stroke('M8 40v26M112 54v30M34 8h24M66 112h28', '#c8893f', 2.6) + cells +
      `<rect x="18" y="18" width="84" height="84" fill="none" ${pen(2.6)}/>` +
      [[9, 9], [111, 9], [9, 111], [111, 111]].map(([x, y]) => nail(x, y)).join('');
  },

  wegweiser() {
    const boards = [0, 1, 2].map((i) => `<rect x="4" y="${4 + i * 37.4}" width="112" height="37.4" rx="6" fill="${['#f0b869', '#e6a857', '#eeb262'][i]}" ${pen()}/>`).join('');
    return bg('#9a5f34') + boards +
      `<path d="M20 50H64V32L102 60L64 88V70H20Z" fill="#8a5a34" ${pen(2.4)}/>` + shine('M26 55h42V43', 3, 0.5) +
      nail(13, 14) + nail(107, 14) + nail(13, 106) + nail(107, 106);
  },

  leiter() {
    const rungs = [0, 1, 2, 3].map((i) => `<rect x="14" y="${8 + i * 30}" width="92" height="13" rx="6" fill="#e6a857" ${pen()}/>` + shine(`M36 ${12 + i * 30}h30`, 2.4, 0.6)).join('');
    const rail = (x) => `<rect x="${x}" y="-6" width="18" height="132" rx="5" fill="#c98a47" ${pen()}/>` + shine(`M${x + 5} 10v34`, 2.6, 0.5) + [14, 44, 74, 104].map((y) => nail(x + 9, y)).join('');
    return bg('#54381f') + rungs + rail(10) + rail(92);
  },

  'werkbank-oben'() {
    const boards = [0, 1, 2, 3].map((i) => `<rect x="4" y="${4 + i * 28}" width="112" height="28" rx="4" fill="${i % 2 ? '#e6a857' : '#f0b869'}" ${pen()}/>`).join('');
    const saw = `<g transform="rotate(-35 60 60)"><path d="M30 52H92L96 68L89 64L84 70L78 64L72 70L66 64L60 70L54 64L48 70L42 64L36 70L30 64Z" fill="#d9dde6" ${pen()}/>` +
      `<rect x="10" y="46" width="24" height="28" rx="9" fill="#e4503a" ${pen()}/><rect x="16" y="54" width="10" height="11" rx="4" fill="#f0b869" ${pen()}/>` + shine('M40 57h44', 2.6, 0.9) + '</g>';
    return bg('#9a5f34') + boards + saw + nail(14, 14) + nail(100, 98) + nail(24, 100);
  },

  'werkbank-seite'() {
    const top = `<rect x="-4" y="0" width="128" height="22" rx="4" fill="#f0b869" ${pen()}/>` + stroke('M20 11h26M76 11h20', '#c8893f', 2.6);
    const legs = [6, 96].map((x) => `<rect x="${x}" y="22" width="18" height="100" rx="3" fill="#9a5f34" ${pen()}/>`).join('');
    const hammer = `<rect x="39" y="48" width="9" height="46" rx="4" fill="#e6a857" ${pen()}/><path d="M28 40H52Q62 40 62 52L54 51H28Z" fill="#aab4c5" ${pen()}/>`;
    const wrench = `<path d="M76 44a11 11 0 1 0 14 0v10h-14ZM79 62h8v30a4 4 0 0 1 -8 0Z" fill="#aab4c5" ${pen()}/>` + shine('M83 68v18', 2.4, 0.9);
    return bg('#c98a47') + stroke('M30 112h60M40 30h40', '#a8682f', 3) + legs + top + hammer + wrench;
  },

  'kiste-oben'() {
    const boards = [0, 1, 2, 3].map((i) => `<rect x="${6 + i * 27}" y="6" width="27" height="108" rx="4" fill="${i % 2 ? '#d99045' : '#e59f52'}" ${pen()}/>`).join('');
    const corner = (x, y, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 0H32V13H13V32H0Z" fill="#8f9bb5" ${pen()}/>` + nail(7, 7) + '</g>';
    return bg('#8a5427') + boards + corner(4, 4, 0) + corner(116, 4, 90) + corner(116, 116, 180) + corner(4, 116, 270) +
      `<rect x="2" y="2" width="116" height="116" rx="8" fill="none" ${pen(2.6)}/>`;
  },
};

/** Gestrickte Maschen in einer Farbe: [Grund, Masche, Glanz]. */
const WOLLE = {
  weiss: ['#dcd8cf', '#f6f2e9'],
  rot: ['#b93a33', '#e4503a'],
  blau: ['#3465ad', '#4a86d8'],
  gelb: ['#d9a820', '#ffcf3d'],
  gruen: ['#468f3d', '#62b552'],
  schwarz: ['#25222d', '#423d4e'],
  orange: ['#d06d1f', '#f4903a'],
  lila: ['#72399f', '#9a58c9'],
};

for (const [name, [grund, masche]] of Object.entries(WOLLE)) {
  KACHELN[`wolle-${name}`] = () => {
    const loop = (x, y) =>
      `<g transform="translate(${x} ${y})"><ellipse cx="-4.6" cy="0" rx="5" ry="10" transform="rotate(-24 -4.6 0)" fill="${masche}" ${pen(1)}/>` +
      `<ellipse cx="4.6" cy="0" rx="5" ry="10" transform="rotate(24 4.6 0)" fill="${masche}" ${pen(1)}/></g>` + shine(`M${x - 8} ${y - 3}l2 -3`, 2, 0.45);
    let out = '';
    for (let row = 0; row < 6; row += 1) for (let i = 0; i < 5; i += 1) out += loop(12 + i * 24, 10 + row * 20);
    return bg(grund) + wrap(out);
  };
}

/** Förderband mit Pfeilen in Laufrichtung; gezeichnet nach Osten und dann gedreht (Bild oben = Norden). */
for (const [name, turn] of [['ost', 0], ['sued', 90], ['west', 180], ['nord', 270]]) {
  KACHELN[`band-${name}`] = () => {
    const arrow = (x) => `<path d="M${x} 24H${x + 18}L${x + 44} 60L${x + 18} 96H${x}L${x + 26} 60Z" fill="#ffc533" ${pen()}/>` + shine(`M${x + 8} 30h8l12 17`, 2.6, 0.7);
    const rail = (y) =>
      `<rect x="-4" y="${y}" width="128" height="14" fill="#ffc533"/>` +
      [0, 30, 60, 90].map((x) => `<path d="M${x} ${y}h15v14h-15Z" fill="${INK}"/>`).join('') +
      stroke(`M-4 ${y}h128M-4 ${y + 14}h128`, INK, W);
    return `<g transform="rotate(${turn} 60 60)">${bg('#575468')}${arrow(-54)}${arrow(6)}${arrow(66)}${rail(0)}${rail(106)}</g>`;
  };
}

export function kachelSvg(id, px = S) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${S} ${S}">${KACHELN[id]()}</svg>`;
}

function loadSharp() {
  const require = createRequire(import.meta.url);
  try {
    return require('sharp');
  } catch {
    return require(resolve(import.meta.dirname, '../../node_modules/.pnpm/node_modules/sharp'));
  }
}

export async function renderKacheln(dir, px = S) {
  const sharp = loadSharp();
  mkdirSync(dir, { recursive: true });
  for (const id of Object.keys(KACHELN)) {
    // In doppelter Größe rendern und verkleinern: glattere Kanten.
    const png = await sharp(Buffer.from(kachelSvg(id, px * 2))).resize(px, px).png().toBuffer();
    writeFileSync(join(dir, `${id}.png`), png);
  }
  return Object.keys(KACHELN);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const ids = await renderKacheln(resolve(arg('ausgabe', 'sticker-kacheln')), Number(arg('px', S)));
  console.log(`${ids.length} Kacheln gezeichnet.`);
}

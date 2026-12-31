/*
 * Aufkleber der Fabrik: je Gebäude, Ware und Werkzeug ein gezeichnetes Bild im Sticker-Stil (weißer Stanzrand, dunkle Kontur,
 * flache Farbe), damit auch Kinder, die noch nicht sicher lesen, die Knöpfe erkennen. Alles im Code gezeichnet, Feld 48 × 48.
 */
import { memo } from 'react';

const INK = '#2b2233';
const WOOD = '#b9763f';
const WOOD_LIGHT = '#e0a562';
const STONE = '#cdc8bb';
const STONE_DARK = '#9d978a';
const ROOF = '#c9502f';
const WALL = '#f2dfb8';
const WATER = '#4aa8e0';
const GREEN = '#6fae4a';
const YELLOW = '#f4c542';
const BROWN = '#8a5a33';
const METAL = '#8f9aa8';

const p = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
const c = (x: number, y: number, r: number, fill: string): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const r = (x: number, y: number, w: number, h: number, fill: string, round = 2): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}"/>`;
const e = (x: number, y: number, rx: number, ry: number, fill: string): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const line = (d: string): string => `<path d="${d}" fill="none"/>`;

/** Ein Haus mit Dach als Grundform der Werkstätten. */
const house = (roof: string, wall = WALL): string => r(9, 22, 30, 20, wall) + p('M5 23 24 7l19 16z', roof);
const log = (x: number, y: number, w: number): string => r(x, y, w, 9, WOOD, 4.5) + e(x + w - 4, y + 4.5, 3.6, 4.5, WOOD_LIGHT);
const block = (x: number, y: number, w: number, h: number): string => r(x, y, w, h, STONE, 2) + line(`M${x + 3} ${y + 4}h${w / 3}`);
const sack = (x: number, y: number, s: number, fill: string): string =>
  p(`M${x - 8 * s} ${y + 14 * s}c${-4 * s} ${-10 * s} ${s} ${-18 * s} ${5 * s} ${-20 * s}l${-2 * s} ${-5 * s}h${10 * s}l${-2 * s} ${5 * s}c${4 * s} ${2 * s} ${9 * s} ${10 * s} ${5 * s} ${20 * s}z`, fill);
const drop = (x: number, y: number, s: number): string => p(`M${x} ${y}c${5 * s} ${7 * s} ${8 * s} ${11 * s} ${8 * s} ${15 * s}a${8 * s} ${8 * s} 0 0 1 ${-16 * s} 0c0 ${-4 * s} ${3 * s} ${-8 * s} ${8 * s} ${-15 * s}z`, WATER);
const ear = (x: number): string => [12, 19, 26].map((y) => e(x - 4, y + 2, 3, 5, YELLOW) + e(x + 4, y + 2, 3, 5, YELLOW)).join('');
const wheat = line('M16 44V20M32 44V20M24 44V14') + ear(16) + ear(32) + e(24, 9, 3.5, 6, YELLOW) + ear(24);

export const ART = {
  // Gebäude
  quarry: p('M3 42 14 14l9 8 8-12 14 32z', STONE) + line('M14 14l3 14M31 10l-2 16') + r(20, 33, 14, 10, STONE_DARK, 2)
    + line('M8 30 22 16') + p('M13 8c7-1 13 3 16 9-6-3-11-4-17-2z', METAL),
  stonemason: block(5, 27, 30, 15) + p('M24 12l8-6 10 12-8 6z', METAL) + line('M28 19 14 34') + p('M12 36l6-6 3 3-6 6z', WOOD),
  crusher: p('M8 8h32l-9 14H17z', METAL) + r(14, 21, 20, 9, STONE_DARK) + c(20, 26, 4, YELLOW) + c(28, 26, 4, YELLOW)
    + p('M6 43l7-9 6 9zM18 43l7-7 5 7zM29 43l8-10 6 10z', STONE),
  'undershot-wheel': p('M3 38c6-5 10 3 16 0s10 4 16 0 8 0 10 1v6H3z', WATER) + c(24, 23, 18, WOOD_LIGHT) + c(24, 23, 11, WALL)
    + line('M24 5v36M6 23h36M11 10l26 26M37 10 11 36') + c(24, 23, 4, BROWN),
  shaft: r(3, 21, 42, 8, METAL, 4) + c(12, 25, 8.5, WOOD_LIGHT) + c(12, 25, 2.5, BROWN) + c(36, 25, 8.5, WOOD_LIGHT) + c(36, 25, 2.5, BROWN) + line('M7 13c3-4 7-4 10 0M17 13v-5M17 13h-5'),
  'stack-yard': r(5, 39, 38, 5, BROWN) + block(7, 27, 16, 12) + block(25, 27, 16, 12) + block(16, 14, 16, 13),
  warehouse: house(BROWN) + r(15, 27, 18, 15, WOOD) + line('M24 27v15M15 34h18') + c(24, 17, 4, YELLOW),
  store: r(8, 14, 32, 28, WOOD_LIGHT) + line('M8 22h32M8 34h32M12 22l24 12M36 22 12 34') + r(6, 9, 36, 7, WOOD),
  landing: p('M2 36c6-5 10 3 16 0s10 4 16 0 8 0 12 1v8H2z', WATER) + r(5, 27, 24, 5, WOOD_LIGHT) + r(8, 31, 4, 11, BROWN) + r(22, 31, 4, 11, BROWN)
    + p('M26 30h19l-4 7H30z', WOOD) + r(34, 14, 3, 16, BROWN) + p('M37 14l8 6-8 4z', ROOF) + block(9, 17, 11, 10),
  'griffin-roost': r(16, 24, 16, 18, METAL) + r(10, 19, 28, 7, WOOD) + p('M14 19c0-9 20-9 20 0z', WOOD_LIGHT) + p('M24 12 6 4l6 11zM24 12l18-8-6 11z', YELLOW) + c(24, 11, 4, BROWN),
  ranch: house('#8f3f5f') + r(4, 34, 40, 4, WOOD_LIGHT),
  pottery: p('M16 14h16l-3 6c8 5 9 14 3 22H16c-6-8-5-17 3-22z', ROOF),
  kiln: p('M10 44c0-20 8-22 10-38h8c2 16 10 18 10 38z', '#9a5a44') + p('M19 44v-8c0-6 10-6 10 0v8z', YELLOW),
  brickworks: block(6, 30, 17, 12) + r(25, 30, 17, 12, ROOF) + r(15, 16, 18, 12, ROOF),
  'lime-kiln': p('M8 44 15 14h18l7 30z', STONE) + p('M15 14c0-10 18-10 18 0z', '#fff') + r(19, 32, 10, 12, INK),
  'mortar-hut': p('M7 24h34l-5 18H12z', WOOD) + e(24, 24, 17, 6, STONE) + line('M26 24 38 6'),
  glassworks: p('M6 44c0-22 9-34 18-34s18 12 18 34z', '#c9b18a') + r(16, 28, 16, 16, '#8fd0e8') + line('M24 28v16M16 36h16'),
  'ash-house': r(10, 16, 28, 28, WOOD, 8) + line('M10 24h28M10 36h28') + e(24, 16, 14, 5, '#e6e3da'),
  furnace: p('M10 44 16 8h16l6 36z', '#8a6a5a') + p('M17 44v-9c0-8 14-8 14 0v9z', YELLOW) + e(24, 9, 8, 3, ROOF),
  'nail-forge': p('M6 26h30l8 4-12 4v8H14v-8z', METAL) + line('M12 8v14M22 6v16M32 8v14M9 8h6M19 6h6M29 8h6'),
  smithy: p('M8 24h28l8 5-14 4v10H16V33c-6-1-8-5-8-9z', METAL) + r(21, 4, 8, 20, WOOD) + r(14, 4, 22, 10, STONE_DARK),
  'gear-forge': c(19, 29, 13, METAL) + c(19, 29, 5, INK) + c(34, 15, 9, STONE) + c(34, 15, 3, INK),
  'rolling-mill': c(24, 14, 9, METAL) + c(24, 34, 9, METAL) + r(4, 21, 40, 6, STONE),
  wheelwright: c(24, 24, 18, WOOD_LIGHT) + c(24, 24, 11, WOOD) + c(24, 24, 4, BROWN) + line('M24 6v36M6 24h36'),
  carpentry: log(6, 30, 36) + log(10, 20, 30) + log(15, 10, 22),
  'sleeper-works': r(6, 12, 8, 30, BROWN) + r(20, 12, 8, 30, BROWN) + r(34, 12, 8, 30, BROWN) + r(3, 17, 42, 4, METAL) + r(3, 33, 42, 4, METAL),
  tannery: p('M12 8l12 5 12-5-4 10 6 8-6 4 4 12-12-5-12 5 4-12-6-4 6-8z', '#b97a48'),
  'book-press': r(10, 7, 28, 35, ROOF) + r(14, 10, 24, 29, '#fff') + r(10, 7, 6, 35, BROWN) + line('M20 18h13M20 25h13'),
  'dye-works': p('M8 22h32l-4 20H12z', WOOD) + e(24, 22, 16, 5, ROOF) + r(20, 5, 9, 18, WATER),
  joinery: r(6, 26, 36, 8, WOOD_LIGHT) + r(9, 34, 5, 10, WOOD) + r(34, 34, 5, 10, WOOD) + p('M12 24 30 8l6 6-10 10z', METAL),
  lathe: r(6, 30, 36, 8, WOOD) + p('M20 30c-6-8 2-10 0-16 2-6 6-6 8 0-2 6 6 8 0 16z', WOOD_LIGHT) + c(24, 9, 5, WOOD_LIGHT),
  'sewing-room': p('M14 12h20c10 14 10 30-10 30S4 26 14 12z', '#7ea6e8') + line('M14 16h20M30 8 42 2'),
  'game-packer': r(7, 18, 34, 24, ROOF) + r(5, 12, 38, 9, YELLOW) + r(21, 12, 6, 30, '#fff'),
  madder: line('M24 44V18M24 30 12 20M24 26l12-10') + c(12, 18, 5, ROOF) + c(36, 14, 5, ROOF) + c(24, 14, 6, ROOF),
  'raw-jug': p('M17 8h14l-3 9c10 4 10 17 5 25H15c-5-8-5-21 5-25z', ROOF),
  jug: p('M17 8h14l-3 9c10 4 10 17 5 25H15c-5-8-5-21 5-25z', ROOF) + line('M15 28h18M31 14c10 0 10 12 3 13'),
  'red-cloth': r(8, 13, 32, 24, '#c4453f', 4) + line('M8 21h32M8 29h32'),
  'game-board': r(6, 9, 36, 30, WOOD_LIGHT, 3) + block(10, 13, 9, 9) + r(19, 22, 10, 9, BROWN) + r(29, 13, 9, 9, BROWN),
  figure: c(24, 13, 8, WOOD_LIGHT) + p('M17 22h14l5 20H12z', WOOD_LIGHT),
  pouch: p('M17 15h14c10 9 12 27-7 27S7 24 17 15z', '#7ea6e8') + line('M14 8l20 8M34 8 14 16'),
  'game-box': r(7, 17, 34, 25, ROOF, 2) + r(5, 11, 38, 9, YELLOW, 2) + r(21, 11, 6, 31, '#fff'),
  hides: p('M12 8l12 5 12-5-4 10 6 8-6 4 4 12-12-5-12 5 4-12-6-4 6-8z', '#b97a48'),
  quicklime: p('M6 40l8-16 10 4 9-12 9 24z', '#fff') + line('M14 24l4 16M33 16l-4 24'),
  mortar: p('M8 24h32l-5 18H13z', WOOD) + e(24, 24, 16, 6, STONE),
  iron: p('M6 34l8-12h28l-8 12z', METAL) + r(6, 34, 28, 7, STONE_DARK),
  nails: line('M12 8v30M24 10v32M36 8v30M7 8h10M19 10h10M31 8h10'),
  tool: r(21, 16, 6, 28, WOOD, 2) + r(10, 8, 28, 12, METAL, 3),
  potash: p('M10 40c2-14 26-14 28 0z', '#e6e3da') + c(20, 26, 4, '#fff') + c(30, 27, 3, '#fff'),
  glass: r(10, 8, 28, 32, '#bfe6f4', 2) + line('M24 8v32M10 24h28M15 13l5 5'),
  leather: p('M10 12c8 4 20 4 28 0-4 8-4 16 0 24-8-4-20-4-28 0 4-8 4-16 0-24z', '#8a5a33'),
  book: r(10, 7, 28, 35, ROOF, 2) + r(14, 10, 24, 29, '#fff') + r(10, 7, 6, 35, BROWN) + line('M20 18h13M20 25h13'),
  rail: r(4, 14, 40, 6, METAL) + r(18, 20, 12, 12, STONE_DARK) + r(8, 32, 32, 6, METAL),
  sleeper: log(6, 14, 36) + log(6, 30, 36),
  eggs: e(17, 27, 8, 11, '#fff') + e(31, 29, 8, 11, '#f3e3c4'),
  milk: p('M17 10h14v8l5 8v16H12V26l5-8z', '#fff') + r(12, 28, 24, 8, WATER) + r(16, 6, 16, 6, ROOF),
  meat: p('M9 18c10-12 30-8 31 6s-18 20-28 14-8-15-3-20z', '#c4655a') + c(27, 22, 5, '#f4e4d8'),
  'farm-field': r(4, 33, 40, 11, BROWN) + house(ROOF),
  'field-plot': r(4, 12, 40, 30, BROWN) + line('M8 20h32M8 28h32M8 36h32'),
  fence: r(8, 12, 6, 32, BROWN) + r(34, 12, 6, 32, BROWN) + r(4, 20, 40, 6, WOOD_LIGHT) + r(4, 32, 40, 6, WOOD_LIGHT),
  'hen-run': c(22, 28, 13, '#fff') + c(33, 17, 8, '#fff') + p('M40 16l6 3-6 3z', YELLOW) + p('M29 10c2-5 8-5 9 0z', ROOF) + c(34, 16, 1.5, INK) + line('M18 41v4M27 41v4'),
  'sheep-pen': c(16, 27, 10, '#fff') + c(27, 24, 11, '#fff') + c(24, 31, 10, '#fff') + e(37, 22, 7, 9, INK) + line('M17 39v5M29 39v5'),
  'goat-pen': r(9, 22, 26, 15, WOOD_LIGHT, 6) + p('M31 26l4-14 10 2-3 12z', WOOD_LIGHT) + line('M37 12 33 4M42 13l3-8M13 37v7M30 37v7') + c(40, 18, 1.5, INK),
  'cow-pen': r(7, 19, 29, 18, '#fff', 6) + c(17, 25, 5, INK) + c(27, 32, 4, INK) + r(31, 12, 14, 14, '#fff', 5) + p('M32 13l-3-6 7 4zM44 13l3-6-7 4z', METAL) + r(33, 21, 10, 6, ROOF, 3) + line('M12 37v7M31 37v7'),
  target: c(24, 25, 19, ROOF) + c(24, 25, 13, '#fff') + c(24, 25, 8, ROOF) + c(24, 25, 3, YELLOW),
  woodlot: p('M15 4 4 24h6L3 35h24l-7-11h6z', GREEN) + r(12, 35, 6, 8, BROWN) + log(22, 34, 23) + log(26, 25, 18),
  sawmill: c(30, 20, 13, METAL) + p('M30 4l3 5h-6zM46 20l-5 3v-6zM30 36l-3-5h6zM14 20l5-3v6zM41 9l-1 6-4-4zM41 31l-6-1 4-4z', METAL)
    + c(30, 20, 4, STONE) + r(3, 31, 34, 10, WOOD_LIGHT) + line('M8 36h20'),
  field: r(4, 33, 40, 11, BROWN) + line('M10 39h28') + wheat.replace(/44V/g, '35V'),
  well: r(12, 27, 24, 16, STONE) + line('M20 27v16M28 27v16M12 35h24') + r(12, 12, 4, 16, WOOD) + r(32, 12, 4, 16, WOOD)
    + p('M7 14 24 3l17 11z', ROOF) + line('M24 14v10') + r(19, 21, 10, 8, WATER),
  mill: p('M14 43l4-25h12l4 25z', WALL) + p('M16 19l8-9 8 9z', ROOF) + r(20, 32, 8, 11, BROWN)
    + p('M22 17 7 5 4 10l15 11zM26 17 41 5l3 5-15 11zM22 21 9 35l5 3 11-15zM26 21l13 14-5 3-11-15z', WOOD_LIGHT) + c(24, 19, 3.5, BROWN),
  'kneading-room': p('M6 26h36c0 10-7 17-18 17S6 36 6 26z', WOOD) + p('M9 26c0-9 7-14 15-14s15 5 15 14z', '#f6e4b4')
    + line('M18 18c3 2 3 4 1 6M28 17c3 2 3 5 1 7'),
  oven: p('M5 43V25C5 13 14 7 24 7s19 6 19 18v18z', '#d9885a') + p('M12 43V29c0-7 5-11 12-11s12 4 12 11v14z', INK)
    + p('M16 43c-1-7 5-8 4-14 5 3 6 7 5 9 3-1 3-3 3-5 4 3 5 7 4 10z', YELLOW),
  sorter: r(3, 24, 16, 12, METAL, 3) + p('M19 24 34 8l8 8-15 15z', METAL) + p('M19 36l15 8 8-9-15-6z', METAL)
    + r(32, 5, 12, 12, STONE, 2) + r(32, 33, 12, 12, BROWN, 2) + c(19, 30, 5, YELLOW),
  tip: p('M4 44c5-3 9-20 20-20s15 17 20 20z', BROWN) + p('M6 8h24l-4 14H12z', METAL) + c(17, 25, 3, BROWN) + c(22, 29, 3, BROWN) + line('M6 8 2 4'),
  'clay-pit': p('M3 44V24h12v8h12v7h18v5z', '#b86f4a') + line('M27 30 41 6') + p('M20 27l10-4 4 8c-4 6-10 6-14-4z', METAL),
  'gravel-bank': p('M3 38c7-4 12 3 21 0s14-3 21 0v7H3z', WATER) + p('M8 37c4-9 10-16 17-16s13 8 16 16z', '#d9b877') + c(19, 31, 3, STONE) + c(28, 28, 3, STONE_DARK) + c(32, 34, 3, STONE),
  'sand-pit': p('M4 43c7-3 10-20 20-20s13 17 20 20z', '#f2d79a') + line('M27 26 40 5') + p('M20 24l10-4 4 8c-4 6-10 6-14-4z', METAL),
  'ore-mine': p('M3 43c1-20 8-34 21-34s20 14 21 34z', STONE_DARK) + p('M14 43V27h20v16z', INK) + r(10, 24, 5, 19, WOOD) + r(33, 24, 5, 19, WOOD) + r(8, 19, 32, 6, WOOD_LIGHT) + c(24, 39, 4, '#a8553a'),
  'shale-quarry': r(4, 35, 40, 8, '#5a5660', 1) + r(8, 27, 34, 8, '#77727f', 1) + r(4, 19, 32, 8, '#5a5660', 1) + r(10, 11, 24, 8, '#77727f', 1),
  'salt-spring': r(5, 10, 38, 24, BROWN) + line('M11 10v24M18 10v24M25 10v24M32 10v24M38 10v24') + p('M3 11 24 2l21 9z', ROOF) + p('M4 45l9-13 9 13zM24 45l8-11 9 11z', '#eef4f8'),
  'charcoal-pile': p('M4 43c2-18 10-27 20-27s18 9 20 27z', '#6b5a4c') + p('M17 43c0-7 3-10 7-10s7 3 7 10z', '#f2913d') + line('M24 13c-4-4 4-5 0-10'),
  'copper-works': house('#c87a45') + r(14, 29, 20, 13, INK) + p('M24 30c5 5 6 8 0 12-6-4-5-7 0-12z', '#f2913d') + r(33, 5, 6, 13, STONE_DARK),
  foundry: p('M10 8h28l-4 14H14z', METAL) + p('M22 22h4v10h-4z', '#f2913d') + p('M24 30c7 0 9 6 11 13H13c2-7 4-13 11-13z', '#d8a53a'),
  charcoal: r(6, 27, 17, 13, '#3a3438', 5) + r(24, 29, 18, 12, '#4d4a52', 5) + r(14, 15, 19, 13, '#2b262c', 5) + c(21, 20, 2, '#f2913d'),
  copper: p('M5 36l7-12h24l7 12v6H5z', '#c87a45') + p('M12 24l5-10h14l5 10z', '#e59a63') + line('M12 35h10'),
  bell: p('M24 8c10 0 12 9 13 19l5 8H6l5-8c1-10 3-19 13-19z', '#d8a53a') + c(24, 39, 5, BROWN) + r(21, 3, 6, 6, BROWN),
  'rag-collector': p('M10 22h28l-4 21H14z', WOOD_LIGHT) + p('M12 24c3-12 9-8 12-12 5 5 11 0 12 12z', '#c9bfa8') + line('M17 30v8M24 30v8M31 30v8'),
  'paper-mill': house('#6f8fb8') + r(17, 28, 14, 14, '#fffdf4', 1) + line('M20 32h8M20 36h8'),
  'print-shop': house('#8d6fc0') + r(16, 30, 16, 12, METAL) + r(19, 24, 10, 8, '#fffdf4', 1) + line('M22 28h4'),
  retort: p('M8 43c0-16 7-25 16-25s16 9 16 25z', STONE_DARK) + p('M18 43c0-6 2-9 6-9s6 3 6 9z', '#f2913d') + p('M24 18c0-9 8-11 16-9v5c-7-1-10 0-10 6z', METAL),
  'ink-kitchen': house('#4a5aa8') + p('M18 30h12l3 12H15z', INK) + r(21, 25, 6, 6, METAL),
  'flax-field': r(5, 34, 38, 9, BROWN) + line('M12 34V18M20 34V15M28 34V18M36 34V15') + c(12, 15, 4, '#7ea6e8') + c(20, 12, 4, '#7ea6e8') + c(28, 15, 4, '#7ea6e8') + c(36, 12, 4, '#7ea6e8'),
  ropery: house('#c99a5b') + c(24, 34, 8, '#e0c48a') + c(24, 34, 3, BROWN) + line('M32 36c6 2 8 0 10-4'),
  'scaffold-works': r(9, 8, 5, 36, WOOD) + r(34, 8, 5, 36, WOOD) + r(6, 17, 36, 5, WOOD_LIGHT) + r(6, 31, 36, 5, WOOD_LIGHT) + line('M14 31l20-9M14 22l20 9'),
  pasture: p('M6 30c-4-8 4-16 10-12 2-8 16-8 17 0 8-3 13 6 8 12 0 7-9 9-13 5-4 5-14 4-15-2-3 2-7 1-7-3z', '#fffdf4') + c(38, 23, 6, INK) + line('M15 37v7M30 37v7'),
  'spinning-room': house('#c2698f') + c(24, 33, 9, WOOD_LIGHT) + c(24, 33, 3, '#dcd6f0') + line('M24 24v18M15 33h18'),
  loom: r(8, 8, 5, 36, WOOD) + r(35, 8, 5, 36, WOOD) + r(8, 8, 32, 6, WOOD) + r(14, 26, 20, 14, '#9fb6dd', 1) + line('M17 14v12M22 14v12M27 14v12M31 14v12'),
  'belt-maker': house('#6b5a4c') + c(18, 34, 6, METAL) + c(32, 34, 4, METAL) + line('M18 28l14 2M18 40l14-2'),
  resin: p('M24 5c8 12 13 18 13 26a13 13 0 0 1-26 0c0-8 5-14 13-26z', '#e39a2e') + c(19, 31, 3, '#ffd98a'),
  bamboo: r(12, 5, 8, 38, '#7fae5a', 3) + r(27, 9, 8, 34, '#98c46f', 3) + line('M12 18h8M12 31h8M27 22h8M27 33h8') + p('M20 16c6-6 10-6 14-4-4 6-9 6-14 4z', GREEN),
  rubber: c(24, 25, 17, '#d8cdb6') + c(19, 20, 4, '#f4eede') + line('M13 30c6 6 16 7 22 1'),
  rags: p('M8 14l14 3 9-7 9 11-8 5 6 13-15-3-10 8-1-14-8-6z', '#c9bfa8') + line('M17 22l6 6M28 20l-3 9'),
  paper: r(11, 8, 26, 33, '#fffdf4') + r(15, 5, 26, 33, '#fffdf4') + line('M20 13h16M20 20h16M20 27h10'),
  leaflet: p('M10 6h21l8 8v28H10z', '#f7e58a') + p('M31 6v8h8z', '#fffdf4') + line('M16 20h16M16 27h16M16 34h9'),
  oil: r(16, 6, 16, 8, BROWN) + p('M13 14h22l4 9v20H9V23z', '#6b5a4c') + p('M24 24c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11z', '#e8b23a'),
  ink: r(17, 9, 14, 9, METAL) + p('M10 24c0-4 5-6 9-6h10c4 0 9 2 9 6v19H10z', '#2f3f8f') + r(16, 27, 16, 10, '#fffdf4'),
  flax: line('M16 43 22 12M24 43V10M32 43 26 12') + c(22, 10, 5, '#7ea6e8') + c(31, 16, 4, '#7ea6e8') + r(15, 31, 18, 6, BROWN),
  rope: c(24, 25, 18, '#d9b877') + c(24, 25, 10, '#b98a4a') + c(24, 25, 4, '#d9b877') + line('M38 36l6 7'),
  scaffold: r(8, 6, 5, 37, WOOD) + r(35, 6, 5, 37, WOOD) + r(6, 16, 36, 4, WOOD_LIGHT) + r(6, 32, 36, 4, WOOD_LIGHT) + line('M13 32l22-12'),
  wool: p('M8 30c-4-8 3-14 9-11 1-10 16-10 17-1 8-3 12 7 6 12 1 8-10 10-14 6-5 5-14 3-14-2-3 1-4-2-4-4z', '#f4f1e6') + line('M17 27c3 3 6 3 8 0'),
  yarn: c(23, 24, 17, '#b9a5e0') + line('M9 17c12 2 22 10 28 20M7 27c10 0 19 5 23 13M17 8c12 3 20 11 23 20') + line('M36 37c4 4 6 4 9 3'),
  cloth: p('M7 14h28l7 6v22H14l-7-6z', '#9fb6dd') + p('M7 14h28v22H7z', '#b8cbeb') + line('M14 14v22M21 14v22M28 14v22'),
  'drive-belt': c(14, 26, 10, METAL) + c(35, 26, 7, METAL) + line('M14 16l21 3M14 36l21-3') + c(14, 26, 3, INK) + c(35, 26, 2, INK),
  'trading-post': house(GREEN) + r(9, 32, 9, 10, WOOD) + r(30, 32, 9, 10, WOOD) + c(13, 31, 4, '#3f9d84') + c(35, 31, 4, '#3f9d84'),
  'earth-loader': p('M2 44c4-3 7-17 16-17s12 14 16 17z', BROWN) + line('M42 42V16L24 8') + p('M14 8h13l-2 13c-5 4-10 3-13-1z', METAL) + r(36, 38, 11, 6, WOOD) + c(17, 25, 3, BROWN),
  // Waren
  limestone: p('M5 36 11 18l13-7 14 7 5 18-10 7H14z', STONE) + line('M11 18l11 9 16-9M22 27l-2 14'),
  ashlar: p('M6 18l8-8h28l-8 8z', '#e7e3d8') + p('M34 18l8-8v20l-8 8z', STONE_DARK) + r(6, 18, 28, 20, STONE, 1),
  gravel: c(14, 35, 9, STONE) + c(31, 36, 10, STONE_DARK) + c(23, 24, 9, STONE) + c(37, 24, 6, STONE) + c(11, 21, 6, STONE_DARK),
  wood: log(4, 27, 27) + log(17, 34, 27) + log(12, 17, 27),
  board: r(4, 12, 40, 9, WOOD_LIGHT) + r(4, 22, 40, 9, WOOD_LIGHT) + r(4, 32, 40, 9, WOOD_LIGHT) + line('M9 17h14M25 27h12M10 36h9'),
  grain: wheat,
  water: drop(24, 6, 1.6),
  flour: sack(24, 26, 1.15, '#fbf6ea') + line('M19 28h10M21 33h6'),
  dough: p('M5 34c0-12 9-19 19-19s19 7 19 19c0 8-9 8-19 8S5 42 5 34z', '#f6e4b4') + line('M16 24c4 1 6 4 6 8M29 22c3 2 5 5 5 8'),
  mutschel: p('M24 3l5 13 14-8-8 14 11 8-14 1 3 14-11-9-11 9 3-14-14-1 11-8-8-14 14 8z', '#e2a43c') + c(24, 24, 7, '#f6cd6f'),
  soil: p('M4 41c6-2 9-22 20-22s14 20 20 22z', BROWN) + c(19, 33, 2.5, WOOD_LIGHT) + c(29, 36, 2, WOOD_LIGHT) + c(25, 27, 2, WOOD_LIGHT),
  clay: p('M5 40c-3-9 4-20 12-21 7-9 22-3 23 7 6 4 5 14 0 15z', '#b86f4a') + line('M16 27c4-2 8-1 10 2'),
  'river-sand': p('M4 42c7-3 10-22 20-22s13 19 20 22z', '#d9b877') + c(19, 34, 1.5, BROWN) + c(27, 30, 1.5, BROWN) + c(31, 37, 1.5, BROWN),
  'quartz-sand': p('M4 42c7-3 10-22 20-22s13 19 20 22z', '#f2d79a') + p('M24 25l3 5-3 5-3-5z', '#fff') + p('M34 33l2 3-2 3-2-3z', '#fff'),
  'bog-iron': c(15, 34, 10, '#8f4a2e') + c(33, 35, 9, '#a8553a') + c(25, 21, 10, '#8f4a2e') + line('M21 18c2-2 5-2 7 0M11 31c1-2 4-3 6-2'),
  'copper-ore': p('M6 37 11 19l13-8 15 8 4 18-11 7H15z', '#8a7f74') + p('M14 27l8-6 5 7-6 7z', '#3f9d84') + p('M30 25l6 1 1 8-7 1z', '#3f9d84'),
  'oil-shale': r(5, 32, 38, 8, '#4d4a52', 1) + r(9, 23, 32, 8, '#6b6772', 1) + r(6, 14, 30, 8, '#4d4a52', 1),
  salt: p('M4 42c6-3 11-24 20-24s14 21 20 24z', '#eef4f8') + line('M19 32l3-3M28 28l2 3M26 37h4'),
  brick: r(4, 14, 19, 10, '#d0694a') + r(25, 14, 19, 10, '#d0694a') + r(14, 26, 20, 10, '#d0694a') + r(4, 38, 19, 8, '#d0694a') + r(25, 38, 19, 8, '#d0694a'),
  beam: p('M5 34 33 6l9 9-28 28z', WOOD) + line('M13 34l22-22') + e(10, 39, 6, 6, WOOD_LIGHT),
  'wooden-gear': p('M20 4h8l1 6 5 2 5-4 5 6-4 5 2 4 6 1v8l-6 1-2 5 4 5-6 6-5-4-4 2-1 6h-8l-1-6-5-2-5 4-6-6 4-5-2-4-6-1v-8l6-1 2-5-4-5 6-6 5 4 4-2z', WOOD_LIGHT) + c(24, 24, 6, WALL),
  'iron-gear': p('M20 4h8l1 6 5 2 5-4 5 6-4 5 2 4 6 1v8l-6 1-2 5 4 5-6 6-5-4-4 2-1 6h-8l-1-6-5-2-5 4-6-6 4-5-2-4-6-1v-8l6-1 2-5-4-5 6-6 5 4 4-2z', METAL) + c(24, 24, 6, STONE),
  beutel: sack(24, 24, 1.2, WOOD_LIGHT) + line('M17 17h14'),
  // Werkzeuge
  ansehen: line('M31 31l12 12') + p('M34 30l10 10-4 4-10-10z', WOOD) + c(20, 20, 15, METAL) + c(20, 20, 10, '#cdeeff') + line('M14 18c1-3 3-5 6-5'),
  bauen: house(ROOF) + r(19, 30, 10, 12, BROWN) + c(37, 36, 10, GREEN) + p('M35 30h4v4h4v4h-4v4h-4v-4h-4v-4h4z', '#fff'),
  bahn: r(3, 25, 42, 13, '#5a5262', 6.5) + c(10, 31.5, 3.5, METAL) + c(24, 31.5, 3.5, METAL) + c(38, 31.5, 3.5, METAL)
    + r(8, 14, 11, 11, STONE) + r(23, 14, 11, 11, STONE) + p('M36 8l10 8-10 8z', YELLOW),
  abreissen: p('M16 6l26 18-9 13L7 19z', METAL) + line('M20 16 6 40') + p('M3 39l6-9 6 4-6 10z', WOOD) + p('M24 42l5-7 4 7zM35 44l4-10 5 10z', STONE),
  zurueck: p('M20 5 3 20l17 15v-9c10-1 16 3 17 15 8-12 6-29-17-28z', YELLOW),
  neu: p('M24 4a20 20 0 1 1-19 14l8 3a11.5 11.5 0 1 0 11-8v7L10 10 24 0z', GREEN),
  mehr: c(24, 24, 20, '#7c6bb0') + c(13, 24, 4, '#fff') + c(24, 24, 4, '#fff') + c(35, 24, 4, '#fff'),
  ebnen: p('M3 34h42v10H3z', BROWN) + r(9, 24, 30, 11, YELLOW, 4) + r(14, 10, 7, 15, METAL) + p('M11 8h13v6H11z', WOOD),
  graben: p('M3 28h42v16H3z', BROWN) + p('M9 28c4 4 8-3 14 0s10 3 16 0v9c-10 5-20 5-30 0z', WATER)
    + line('M30 26 42 6') + p('M22 24l10-4 4 8c-4 5-10 5-14-4z', METAL),
  halde: p('M3 43 24 14l21 29z', BROWN) + c(21, 30, 2.5, WOOD_LIGHT) + c(29, 37, 2.5, WOOD_LIGHT) + r(31, 4, 3, 20, WOOD) + p('M34 5h11l-4 5 4 5H34z', ROOF),
  linien: r(4, 16, 27, 17, WOOD_LIGHT) + line('M13 16v17M22 16v17') + p('M31 20h8l5 7v6H31z', ROOF) + c(12, 36, 6, INK) + c(12, 36, 2, METAL) + c(35, 36, 6, INK) + c(35, 36, 2, METAL),
  lasttiere: r(9, 22, 24, 13, METAL, 6) + p('M27 25l5-14h10l3 6-8 4-3 9z', METAL) + p('M33 12l-3-9 6 6zM39 11l1-9 3 9z', METAL) + r(14, 16, 13, 11, WOOD, 2)
    + line('M13 35v9M29 35v9M9 25l-4 8') + c(38, 15, 1.5, INK),
  siedlung: r(4, 27, 17, 16, WALL) + p('M2 28 12 16l11 12z', YELLOW) + r(24, 18, 19, 25, WALL) + p('M21 19 33 5l13 14z', ROOF) + r(9, 34, 6, 9, BROWN) + r(30, 32, 7, 11, BROWN) + r(29, 22, 9, 6, WATER),
  aufzug: p('M2 44 46 18v26z', GREEN) + r(5, 14, 5, 28, WOOD) + r(37, 4, 5, 18, WOOD) + line('M7 15 39 6') + line('M22 11v9') + p('M14 20h16l-2 13H16z', WOOD_LIGHT) + r(18, 15, 8, 6, STONE),
  runter: c(24, 24, 20, GREEN) + p('M19 10h10v14h9L24 39 10 24h9z', '#fff'),
  rauf: c(24, 24, 20, GREEN) + p('M19 38h10V24h9L24 9 10 24h9z', '#fff'),
} as const;

export type ArtName = keyof typeof ART;
export const isArt = (name: string): name is ArtName => Object.hasOwn(ART, name);

/** Der Stanzrand: dieselbe Zeichnung ganz in Weiß und breit umrandet. */
const border = (body: string): string => body.replace(/ fill="(?!none)[^"]*"/g, '');

export const Sticker = memo(function Sticker({ art, size = 40 }: { art: ArtName; size?: number }) {
  const body = ART[art];
  return (
    <svg
      className="hfa-sticker" width={size} height={size} viewBox="-4 -4 56 56" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round"
      dangerouslySetInnerHTML={{ __html: `<g fill="#fff" stroke="#fff" stroke-width="7">${border(body)}</g><g stroke="${INK}" stroke-width="2">${body}</g>` }}
    />
  );
});

// Baut „Brett und Blatt Sticker“: die am häufigsten sichtbaren Bild-Emoji als Aufkleber für das Aussehen „Sticker“.
//
//   node scripts/emoji-schrift/bauen.mjs   # einmalig vorher (richtet die Python-Umgebung mit nanoemoji ein)
//   node scripts/emoji-schrift/sticker.mjs [--kontaktbogen <Datei.png>]
//
// Die Zeichnungen stehen unten als SVG (100 × 100). Sie werden im Browser zu Bildern gerendert (weißer Aufkleberrand),
// zu einer Bitmap-Schrift zusammengesetzt (sbix: Chrome, Edge, Safari; sonst bleiben die gemalten Bilder) und nach
// `apps/web/src/assets/schrift/bub-emoji-bilder-sticker.{woff2,css}` geschrieben. Nur `:root[data-look='sticker']` nutzt sie.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { MOTIVE } from './sticker-motive.mjs';
import { STICKER_SPRITE } from '../../packages/ui/src/icons/stickerSprite.ts';
import { leseKatalog, zeichenListe } from './bauen.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ziel = join(root, 'apps/web/src/assets/schrift');
const venv = join(homedir(), '.cache/brett-und-blatt-schrift');

const INK = '#2b2233';
const RED = '#d6453d';
const BLUE = '#3672c9';
const GREEN = '#3f9a55';
const GOLD = '#f0b429';
const CREAM = '#fbf0d6';
const WOOD = '#9a5f34';
const SKY = '#7fc4ea';
const GREY = '#c4c8d0';
const BRONZE = '#c8813f';
const SKIN = '#f2c08f';
const L = `stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;
const p = (d, fill) => `<path ${L} fill="${fill}" d="${d}"/>`;
const c = (x, y, r, fill) => `<circle ${L} fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const r = (x, y, w, h, fill, rx = 6) => `<rect ${L} fill="${fill}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const l = (d, color = INK, width = 5) => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const t = (v, x, y, size, fill = INK) => `<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-size="${size}" font-weight="800" text-anchor="middle" fill="${fill}">${v}</text>`;

const house = (x, y, s, roof) => `<g transform="translate(${x} ${y}) scale(${s})">${p('M16 46H84V92H16Z', CREAM)}${p('M6 50 50 10 94 50Z', roof)}${p('M40 92V66H60V92Z', WOOD)}${r(64, 58, 14, 14, SKY, 2)}</g>`;
const medal = (metal, n) => p('M28 6H46L56 42H40Z', RED) + p('M72 6H54L44 42H60Z', BLUE) + c(50, 66, 27, metal) + t(n, 50, 78, 34);
const tree = p('M42 94V66H58V94Z', WOOD) + p('M50 4Q80 8 76 32Q96 44 82 62Q74 74 50 70Q26 74 18 62Q4 44 24 32Q20 8 50 4Z', GREEN);

export const STICKER = {
  '🏛': p('M8 36 50 8 92 36Z', CREAM) + [20, 42, 64].map((x) => r(x, 40, 14, 38, '#fffaf0', 3)).join('') + r(8, 78, 84, 14, CREAM, 3),
  '🌙': p('M62 8C32 12 14 34 16 56C18 80 40 94 62 92Q80 90 90 76Q52 82 44 52Q38 24 62 8Z', GOLD),
  '👑': p('M12 80 8 26 32 46 50 14 68 46 92 26 88 80Z', GOLD) + c(50, 62, 7, RED) + c(28, 64, 5, BLUE) + c(72, 64, 5, BLUE),
  '🚪': r(22, 6, 56, 88, WOOD, 6) + r(33, 18, 34, 28, '#b97a48', 3) + r(33, 56, 34, 28, '#b97a48', 3) + c(68, 52, 4.5, GOLD),
  '🏘': house(-4, 4, 0.68, RED) + house(36, 8, 0.64, BLUE) + house(14, 34, 0.66, GREEN),
  '🎯': c(50, 50, 44, '#fffaf0') + c(50, 50, 29, RED) + c(50, 50, 13, '#fffaf0') + l('M50 50 84 16') + p('M76 8H92V24Z', BLUE),
  '🥇': medal(GOLD, '1'),
  '🥈': medal(GREY, '2'),
  '🥉': medal(BRONZE, '3'),
  '🪙': c(50, 50, 43, GOLD) + c(50, 50, 30, '#ffd35c') + p('M50 30 57 44 72 46 61 57 64 72 50 65 36 72 39 57 28 46 43 44Z', GOLD),
  '🔢': r(10, 10, 80, 80, BLUE, 16) + t('123', 50, 62, 34, '#fff'),
  '🪑': p('M28 8H72V50H28Z', WOOD) + r(22, 50, 56, 14, '#b97a48') + l('M28 66V92M72 66V92', WOOD, 11) + l('M40 18V42M60 18V42', CREAM, 6),
  '🖼': r(8, 14, 84, 72, GOLD, 6) + r(19, 25, 62, 50, SKY, 2) + p('M19 75 40 48 54 62 64 52 81 75Z', GREEN) + c(66, 38, 7, GOLD),
  '💌': r(8, 24, 84, 58, '#fffaf0', 8) + l('M10 30 50 58 90 30') + p('M50 74C30 60 34 42 44 44Q49 45 50 51Q51 45 56 44C66 42 70 60 50 74Z', RED),
  '🎁': r(16, 42, 68, 50, RED, 4) + r(10, 28, 80, 18, RED, 4) + r(43, 28, 14, 64, GOLD, 0) + p('M50 28C30 30 22 8 36 8Q46 8 50 28Q54 8 64 8C78 8 70 30 50 28Z', GOLD),
  '🕯': r(36, 42, 28, 50, CREAM, 6) + p('M50 6Q68 26 50 38Q32 26 50 6Z', GOLD) + l('M50 38V44') + r(24, 88, 52, 8, BRONZE, 3),
  '🏠': house(0, 0, 1, RED),
  '🧮': r(10, 10, 80, 80, WOOD, 8) + r(20, 20, 60, 60, CREAM, 3) + [34, 50, 66].map((y, i) => l(`M20 ${y}H80`, INK, 3) + [0, 1, 2].map((k) => c(30 + k * 11 + i * 8, y, 6, [RED, BLUE, GREEN][i])).join('')).join(''),
  '☀': l('M50 6V18M50 82V94M6 50H18M82 50H94M19 19 28 28M72 72 81 81M81 19 72 28M28 72 19 81', GOLD, 9) + c(50, 50, 24, GOLD),
  '🪵': r(14, 34, 60, 40, WOOD, 14) + `<ellipse ${L} fill="${CREAM}" cx="74" cy="54" rx="16" ry="20"/><ellipse fill="none" stroke="${WOOD}" stroke-width="4" cx="74" cy="54" rx="7" ry="10"/>` + l('M24 46H48M28 62H54', '#6f4222', 4),
  '🫙': r(28, 8, 44, 16, RED, 4) + p('M28 24H72Q82 30 82 44V82Q82 92 72 92H28Q18 92 18 82V44Q18 30 28 24Z', '#cfeaf7') + r(28, 48, 44, 24, CREAM, 3),
  '🌳': tree,
  '🏙': r(8, 38, 26, 54, SKY, 3) + r(36, 10, 28, 82, CREAM, 3) + r(66, 28, 26, 64, RED, 3) + [22, 38, 54, 70].map((y) => l(`M44 ${y}H56`)).join('') + l('M15 52H27M15 68H27M73 44H85M73 60H85'),
  '🧊': p('M50 8 88 28V72L50 92 12 72V28Z', SKY) + l('M12 28 50 48 88 28M50 48V92') + l('M24 40 40 48', '#fff', 6),
  '🎟': p('M8 26H92V42Q82 44 82 50T92 58V74H8V58Q18 56 18 50T8 42Z', GOLD) + l('M66 32V68', INK, 3) + t('★', 42, 63, 36, RED),
  '🖐': p('M30 92Q14 72 14 58Q20 50 30 62V22Q36 12 42 22V46V14Q50 4 56 14V46V18Q64 10 70 20V50V32Q78 24 84 34V68Q84 94 56 92Z', SKIN),
  '🔧': p('M68 8Q52 10 50 26Q49 32 52 38L12 76Q8 84 14 88Q20 94 28 88L64 50Q72 54 80 50Q94 42 90 26L76 40 62 36 60 22Z', GREY),
  '⚙': p('M42 6H58L61 19 71 24 83 17 94 29 85 40 88 48 96 50V62L85 62 80 74 88 85 76 95 65 86 57 89 54 96H42L39 85 29 80 17 88 7 76 15 65 11 57 4 54V42L16 39 20 29 13 17 25 7 35 16 41 14Z', GREY) + c(50, 51, 15, CREAM),
  '📖': p('M8 20Q30 10 50 22Q70 10 92 20V80Q70 70 50 84Q30 70 8 80Z', '#fffaf0') + l('M50 24V80') + l('M20 34Q30 31 40 36M20 48Q30 45 40 50M60 36Q70 31 80 34M60 50Q70 45 80 48', BLUE, 4),
  '🔗': `<g transform="rotate(-45 50 50)">${l('M42 36H26A14 14 0 0 0 26 64H42M58 36H74A14 14 0 0 1 74 64H58', INK, 17)}${l('M42 36H26A14 14 0 0 0 26 64H42M58 36H74A14 14 0 0 1 74 64H58', GREY, 9)}${l('M36 50H64', INK, 17)}${l('M36 50H64', BLUE, 9)}</g>`,
  '⭐': p('M50 6 63 35 94 38 70 59 78 91 50 74 22 91 30 59 6 38 37 35Z', GOLD),
  '🏆': p('M26 10H74V34Q74 58 50 60Q26 58 26 34Z', GOLD) + l('M26 18H12Q10 40 30 44M74 18H88Q90 40 70 44', GOLD, 7) + r(44, 58, 12, 20, GOLD, 2) + r(28, 76, 44, 16, WOOD, 4),
  '👋': p('M36 92Q18 76 16 58Q22 50 34 62L28 28Q34 16 42 26L48 50L46 16Q54 6 60 16L62 48L66 20Q74 12 80 22L78 54Q86 40 92 46Q90 70 78 84Q62 98 36 92Z', SKIN) + l('M10 28Q10 16 20 10M16 36Q16 28 22 22', BLUE, 5),
  '⏳': r(20, 6, 60, 12, WOOD, 4) + r(20, 82, 60, 12, WOOD, 4) + p('M28 18H72Q72 40 56 50Q72 60 72 82H28Q28 60 44 50Q28 40 28 18Z', '#cfeaf7') + p('M38 30H62L50 44Z', GOLD) + p('M36 80 50 66 64 80Z', GOLD),
  '👥': c(68, 32, 16, BLUE) + p('M46 84Q46 52 68 52Q92 52 92 84Z', BLUE) + c(34, 36, 19, RED) + p('M8 92Q8 58 34 58Q60 58 60 92Z', RED),
  '🎲': r(12, 12, 76, 76, CREAM, 18) + [[32, 32], [68, 32], [50, 50], [32, 68], [68, 68]].map(([x, y]) => `<circle fill="${INK}" cx="${x}" cy="${y}" r="8"/>`).join(''),
  ...MOTIVE,
};

/** Ein Aufkleber als SVG mit weißem Rand, 128 px groß. */
export /*
 * Alle übrigen Zeichen der Strich-Schrift bekommen die Aufkleber-Fassung ihres Symbols (`stickerSprite.ts`, wie in
 * `stickerLook.ts`). Ausgenommen sind Zeichen, die Spiele als Figuren, Kartenfarben oder Platzmarken benutzen.
 */
const SPIELZEICHEN = (p) => (p >= 0x2654 && p <= 0x2667) || (p >= 0x25a0 && p <= 0x25ff && p !== 0x25b6 && p !== 0x25c0) || p === 0x2b1b || p === 0x2b1c;
const gruppe = (formen, fill, stroke, breite) => (formen ? `<g fill="${fill}" stroke="${stroke}" stroke-width="${breite}">${formen}</g>` : '');
const symbol = ([color, fills, lines, dots]) => {
  const inhalt =
    !fills && !dots
      ? gruppe(lines, 'none', INK, 4.2) + gruppe(lines, 'none', color, 1.7)
      : gruppe(fills, color, INK, 1.8) + gruppe(dots, color, INK, 1.8) + gruppe(lines, 'none', INK, 1.8);
  // Die Symbole liegen auf 24 × 24, die Zeichnungen auf 100 × 100; den weißen Rand setzt `stickerSvg`.
  return `<g transform="translate(2 2) scale(4)" stroke-linejoin="round" stroke-linecap="round">${inhalt}</g>`;
};
const ALLE = { ...STICKER };
for (const [punkt, name] of zeichenListe(leseKatalog())) {
  const zeichen = String.fromCodePoint(punkt);
  if (!ALLE[zeichen] && STICKER_SPRITE[name] && !SPIELZEICHEN(punkt)) ALLE[zeichen] = symbol(STICKER_SPRITE[name]);
}

const stickerSvg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 120 120" width="128" height="128"><filter id="rand" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="6"/><feFlood flood-color="#ffffff"/><feComposite operator="in" in2="SourceAlpha" result="w"/><feMorphology in="SourceAlpha" operator="dilate" radius="6" result="d"/><feFlood flood-color="#ffffff"/><feComposite operator="in" in2="d" result="weiss"/><feDropShadow in="weiss" dx="0" dy="1.5" stdDeviation="1.5" flood-opacity="0.35"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter><g filter="url(#rand)">${body}</g></svg>`;

const arbeit = join(tmpdir(), `bub-sticker-${process.pid}`);
rmSync(arbeit, { recursive: true, force: true });
mkdirSync(join(arbeit, 'svg'), { recursive: true });
const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 128, height: 128 } });
const bogen = process.argv.indexOf('--kontaktbogen');
const punkte = [];
const dateien = [];
for (const [zeichen, body] of Object.entries(ALLE)) {
  const punkt = zeichen.codePointAt(0);
  await page.setContent(`<body style="margin:0">${stickerSvg(body)}</body>`);
  const png = (await page.screenshot({ omitBackground: true })).toString('base64');
  const datei = join(arbeit, 'svg', `emoji_u${punkt.toString(16)}.svg`);
  writeFileSync(datei, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128" width="128" height="128"><image width="128" height="128" xlink:href="data:image/png;base64,${png}"/></svg>`);
  dateien.push(datei);
  punkte.push(punkt);
}
if (bogen > 0) {
  await page.setViewportSize({ width: 900, height: 420 });
  await page.setContent(`<body style="margin:12px;background:#f3efe6;display:flex;flex-wrap:wrap;gap:8px">${Object.values(ALLE).map((b) => stickerSvg(b).replace('width="128" height="128"', 'width="88" height="88"').replace('id="rand"', 'id="rand"')).join('')}</body>`);
  await page.screenshot({ path: process.argv[bogen + 1] });
}
await browser.close();

const env = { ...process.env, PATH: `${join(venv, 'bin')}:${process.env.PATH}` };
execFileSync(join(venv, 'bin/nanoemoji'), ['--color_format', 'sbix', '--family', 'Brett und Blatt Sticker', '--output_file', 'sticker.ttf', '--build_dir', join(arbeit, 'build'), ...dateien], { env, stdio: 'inherit', cwd: arbeit });
execFileSync(join(venv, 'bin/python'), ['-c', `from fontTools.ttLib import TTFont; f=TTFont(${JSON.stringify(join(arbeit, 'build/sticker.ttf'))}); f.flavor='woff2'; f.save(${JSON.stringify(join(ziel, 'bub-emoji-bilder-sticker.woff2'))})`], { stdio: 'inherit' });
punkte.sort((a, b) => a - b);
writeFileSync(
  join(ziel, 'bub-emoji-bilder-sticker.css'),
  `/* Erzeugt von scripts/emoji-schrift/sticker.mjs – nicht von Hand bearbeiten. */\n@font-face {\n  font-family: 'Brett und Blatt Sticker';\n  src: url('./bub-emoji-bilder-sticker.woff2') format('woff2');\n  unicode-range: ${punkte.map((n) => `U+${n.toString(16).toUpperCase()}`).join(', ')};\n  font-display: swap;\n}\n`,
);
rmSync(arbeit, { recursive: true, force: true });
console.log(`${punkte.length} Aufkleber-Zeichen geschrieben`);

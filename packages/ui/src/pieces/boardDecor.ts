/** Gezeichnete Aufkleber am Tischrand (Bäume, Häuser, Blumen). Sie liegen hinter dem Brett und verdecken nie etwas. */

const INK = '#2b2233';

/** Aufkleber: Schatten, weißer Rand, Farbe mit Tintenkontur. */
function die(d: string, fill: string): string {
  return `<g stroke-linejoin="round"><path d="${d}" transform="translate(2 3)" fill="${INK}" stroke="${INK}" stroke-width="7" opacity=".25"/><path d="${d}" fill="#fffdf6" stroke="#fffdf6" stroke-width="7"/><path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.6"/></g>`;
}

const at = (x: number, y: number, s: number, body: string) => `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
const tree = (x: number, y: number, s = 1) =>
  at(x, y, s, die('M-3 4H3V18H-3Z', '#9a5f34') + die('M0-20C10-20 12-12 10-9C18-6 16 8 6 8H-6C-16 8-18-6-10-9C-12-12-10-20 0-20Z', '#3f9a55'));
const house = (x: number, y: number, roof: string) =>
  at(x, y, 1, die('M-14-2V16H14V-2Z', '#fbf0d6') + die('M-19 0 0-18 19 0Z', roof) + '<rect x="-4" y="5" width="8" height="11" fill="#9a5f34"/>');
const flower = (x: number, y: number, fill: string) =>
  at(x, y, 1, die('M0-8C6-12 10-4 5-2C12 2 6 10 1 5C-1 12-10 8-5 2C-12 0-8-10 0-8Z', fill) + '<circle r="2.6" fill="#f0b429"/>');
const tuft = (x: number, y: number) => at(x, y, 1, die('M-11 6Q-9-6-4 2Q0-12 4 2Q9-6 11 6Z', '#6fbf4a'));

const uri = (width: number, height: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`)}")`;

export function boardDecor(): Record<string, string> {
  return {
    '--brett-rand-oben': uri(390, 70, tree(36, 34) + flower(78, 52, '#fff') + tuft(312, 56) + house(352, 40, '#d6453d')),
    '--brett-rand-unten': uri(390, 70, tuft(40, 22) + flower(318, 28, '#ff8f8a') + tree(354, 36, 1.1)),
    '--brett-welt-oben': uri(390, 90, tree(40, 46, 1.4) + house(112, 62, '#d6453d') + tree(168, 58) + house(292, 58, '#3672c9') + flower(80, 76, '#fff') + flower(226, 78, '#ff8f8a') + tuft(356, 72)),
    '--brett-welt-unten': uri(390, 90, tuft(36, 20) + house(72, 58, '#f0b429') + flower(124, 36, '#f0b429') + tree(330, 46, 1.3) + flower(262, 30, '#fff') + tuft(208, 62)),
  };
}

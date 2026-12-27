import { FIGURE_COLORS, FIGURE_FUR, FIGURE_HAIR_COLORS, FIGURE_PIVOTS, FIGURE_SKIN, passPet, petHas, type FigureBone, type PassPet, type FigureFace, type FigureFx, type FigureItem, type FigurePart, type FigureSpec } from '@brett-und-blatt/engine';
import { asSticker, DROP, HEAD_AT, HEAD_GROW, inkLines, LEG_X, LEG_Y, legY, noLine, PET_GROW, PET_SHIFT, scaleAt, within } from './sticker';

/*
 * Zeichnet eine Spielfigur (#1579) als SVG-Text: Kind (x 0–200) und Tierbegleiter (um x 214) in einem gemeinsamen
 * Koordinatensystem, jedes Gelenk als eigene Gruppe `<g data-bone="…" data-who="person|pet">` mit Drehpunkt. Die Teile
 * hängen an Gelenken, nicht an Bildkoordinaten: Ein neuer Hut oder Ärmel bewegt sich deshalb mit jedem Clip mit.
 *
 * Alle Werte kommen aus der geprüften Beschreibung der Engine (Formen aus Positivlisten, Farben aus festen Paletten);
 * es wird kein fremder Text in das SVG geschrieben. Neue Teile: eine Funktion hier, die Form in die Liste der Engine.
 */

const INK = '#2b2622';
const SHADE = 'rgba(43,38,34,.18)';
const LIGHT = 'rgba(255,255,255,.55)';
const cloth = (part: FigurePart<string>) => FIGURE_COLORS[part.color] ?? FIGURE_COLORS[0];
const GOLD = '#c9a227';
const BELL = '#f2c84b';
/** Zweitfarbe für Narrenmuster: Gold zur gewählten Farbe, Weinrot, wenn die Farbe selbst gelb oder golden ist. */
const second = (part: FigurePart<string>) => ([2, 12].includes(part.color) ? '#7a1f2b' : GOLD);
const WHITE_FUR = '#f4f1e6';

/** Hellt auf (`amount` > 0) oder dunkelt ab (< 0); nur für feste Farben aus den Paletten. */
function shadeHex(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (v: number) => {
    const out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.round(Math.min(255, Math.max(0, out))).toString(16).padStart(2, '0');
  };
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

export type FigureView = 'all' | 'person' | 'pet' | 'head' | 'face' | 'body' | 'feet' | 'petHead' | 'petPortrait' | 'petClose' | 'square';
/** Bildausschnitte (viewBox) für Vorschau-Kacheln und Anzeigen; alle außer `all` und `person` sind quadratisch. */
export const FIGURE_VIEWS: Readonly<Record<FigureView, string>> = {
  all: '-14 -38 310 308',
  person: '-14 -38 228 308',
  square: '-13 -38 308 308',
  pet: '163 112 145 145',
  head: '2 -30 196 196',
  // Rundes Profilbild der Figur: Gesicht in der Mitte (die Kachel `head` lässt oben Platz für hohe Hüte).
  face: '6 24 188 188',
  body: '22 118 156 156',
  feet: '60 190 80 80',
  petHead: '189 141 78 78',
  // Rundes Profilbild: Kopf samt Ohren mit Rand für den Kreis.
  petPortrait: '177 122 102 102',
  // Nah am Gesicht für die Kopfleiste: Augen, Schnauze, Hut, Brille und Halsschmuck; lange Ohren dürfen oben hinausragen.
  petClose: '188 132 88 88',
};

// ---------------------------------------------------------------- Kind

function hairBack(s: FigureSpec): string {
  const c = FIGURE_HAIR_COLORS[s.hair.color] ?? INK;
  if (s.hair.form === 'lang') return `<path d="M48,92 Q44,172 62,178 L138,178 Q156,172 152,92Z" fill="${c}"/>`;
  if (s.hair.form === 'zoepfe') return `<circle cx="42" cy="132" r="15" fill="${c}"/><circle cx="158" cy="132" r="15" fill="${c}"/><circle cx="36" cy="156" r="11" fill="${c}"/><circle cx="164" cy="156" r="11" fill="${c}"/>`;
  if (s.hair.form === 'dutt') return `<circle cx="100" cy="40" r="20" fill="${c}"/>`;
  if (s.hair.form === 'zopf') return `<path d="M118,44 C150,18 178,44 168,86 C162,110 168,128 178,142 C150,134 138,106 144,82 C148,64 138,56 124,58Z" fill="${c}"/><path d="M160,60 C166,80 160,100 164,118" stroke="${SHADE}" stroke-width="3" fill="none"/>`;
  if (s.hair.form === 'wuschel') return `<path d="M46,104 C36,46 164,46 154,104 L150,126 L50,126Z" fill="${c}"/>`;
  return '';
}

function hairFront(s: FigureSpec): string {
  const c = FIGURE_HAIR_COLORS[s.hair.color] ?? INK;
  const cap = `<path d="M52,98 C46,26 154,26 148,98 C142,74 124,62 100,64 C76,62 58,74 52,98Z" fill="${c}"/>`;
  switch (s.hair.form) {
    case 'kurz':
    case 'dutt':
      return cap;
    case 'zoepfe':
      return `${cap}<circle cx="52" cy="118" r="5" fill="${FIGURE_COLORS[0]}"/><circle cx="148" cy="118" r="5" fill="${FIGURE_COLORS[0]}"/>`;
    case 'lang':
      return `<path d="M50,124 C40,20 160,20 150,124 C146,84 134,66 112,64 Q100,80 76,74 C62,82 54,98 50,124Z" fill="${c}"/>`;
    case 'locken': {
      let out = '';
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (1.02 + i * 0.12);
        out += `<circle cx="${(100 + 48 * Math.cos(a)).toFixed(1)}" cy="${(90 + 46 * Math.sin(a)).toFixed(1)}" r="15" fill="${c}"/>`;
      }
      return out;
    }
    case 'seitlich':
      return `<path d="M52,100 C44,22 158,20 150,104 C148,90 144,80 136,74 C124,90 98,96 66,84 C60,88 55,94 52,100Z" fill="${c}"/><path d="M74,64 C96,56 124,58 140,72" stroke="${LIGHT}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`;
    case 'undercut':
      return `<path d="M52,98 C50,70 60,58 70,56 L130,56 C140,58 150,70 148,98 C144,84 140,78 134,74 L66,74 C60,78 56,84 52,98Z" fill="${c}" opacity=".55"/><path d="M58,72 C52,34 98,16 136,28 C154,34 160,52 152,66 C144,58 130,58 120,64 C100,74 76,76 58,72Z" fill="${c}"/><path d="M82,40 C104,30 128,32 144,42" stroke="${LIGHT}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`;
    case 'zopf':
      return `<path d="M52,96 C46,28 154,28 148,96 C140,70 122,62 100,62 C78,62 60,70 52,96Z" fill="${c}"/><circle cx="126" cy="50" r="6" fill="${FIGURE_COLORS[5]}"/>`;
    case 'wuschel':
      return `<path d="M50,100 C40,58 60,32 100,34 C140,32 162,58 150,100 L146,84 L138,94 L134,76 L122,88 L114,72 L104,86 L94,70 L84,86 L74,74 L66,92 L58,80Z" fill="${c}"/><path d="M84,36 L78,22 L94,32 M104,34 L110,18 L116,36" fill="${c}" stroke="${c}" stroke-width="5" stroke-linejoin="round"/>`;
    case 'stoppel':
      return `<path d="M53,92 C50,30 150,30 147,92 C140,66 122,58 100,58 C78,58 60,66 53,92Z" fill="${c}" opacity=".75"/>`;
    case 'igel':
      return `<path d="M52,94 L50,58 L64,66 L66,38 L80,56 L90,30 L100,52 L112,30 L120,56 L134,38 L136,66 L150,58 L148,94 C140,74 122,66 100,66 C78,66 60,74 52,94Z" fill="${c}"/>`;
    default:
      return '';
  }
}

function eyes(s: FigureSpec): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  const white = (dx: number, ry: number) => `<ellipse cx="82" cy="100" rx="8.5" ry="${ry}" fill="#fff"/><ellipse cx="118" cy="100" rx="8.5" ry="${ry}" fill="#fff"/><circle cx="${82 + dx}" cy="102" r="4.8" fill="${INK}"/><circle cx="${118 + dx}" cy="102" r="4.8" fill="${INK}"/>`;
  switch (s.eyes) {
    case 'laessig':
      return `${white(0, 8)}<path d="M72,101 Q82,88 92,101 L92,90 L72,90Z M108,101 Q118,88 128,101 L128,90 L108,90Z" fill="${skin}"/><path d="M72,100 Q82,97 92,100 M108,100 Q118,97 128,100" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'entschlossen':
      return `${white(0, 7)}<path d="M70,90 L94,90 L93,99 L71,95Z M106,90 L130,90 L129,95 L107,99Z" fill="${skin}"/><path d="M71,95 L93,99 M107,99 L129,95" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'seitenblick':
      return `${white(4, 8.5)}<path d="M72,98 Q82,88 92,98 L92,88 L72,88Z M108,98 Q118,88 128,98 L128,88 L108,88Z" fill="${skin}"/><path d="M73,97 Q82,94 91,97 M109,97 Q118,94 127,97" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'punkt':
      return `<circle cx="82" cy="100" r="5.5" fill="${INK}"/><circle cx="118" cy="100" r="5.5" fill="${INK}"/>`;
    case 'froh':
      return `<path d="M74,102 Q82,92 90,102 M110,102 Q118,92 126,102" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    case 'zwinker':
      return `<circle cx="82" cy="100" r="5.5" fill="${INK}"/><path d="M110,101 h16" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    case 'sterne':
      return star(82, 100, 9, 4, INK) + star(118, 100, 9, 4, INK);
    default:
      return `<ellipse cx="82" cy="99" rx="8" ry="9.5" fill="#fff"/><ellipse cx="118" cy="99" rx="8" ry="9.5" fill="#fff"/><circle cx="83" cy="101" r="5.2" fill="${INK}"/><circle cx="119" cy="101" r="5.2" fill="${INK}"/><circle cx="85" cy="98.5" r="1.8" fill="#fff"/><circle cx="121" cy="98.5" r="1.8" fill="#fff"/>`;
  }
}

function brows(s: FigureSpec): string {
  const c = s.hair.form === 'keine' ? INK : FIGURE_HAIR_COLORS[s.hair.color] ?? INK;
  const line = (d: string, w: number) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  switch (s.brows) {
    case 'sanft':
      return line('M72,85 Q82,79 92,84 M108,84 Q118,79 128,85', 4);
    case 'wild':
      return line('M70,81 L93,88 M107,88 L130,81', 6);
    case 'skeptisch':
      return line('M72,86 L92,86 M108,82 Q118,72 129,79', 4.5);
    default:
      return '';
  }
}

function mouth(s: FigureSpec): string {
  switch (s.mouth) {
    case 'laecheln':
      return `<path d="M90,116 Q100,124 110,116" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'grinsen':
      return `<path d="M86,114 Q100,128 114,114" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M84,112 l4,3 M116,112 l-4,3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    case 'staunen':
      return `<ellipse cx="100" cy="119" rx="5" ry="6.5" fill="#7a2e2e"/>`;
    case 'schief':
      return `<path d="M90,119 Q104,123 113,112" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M113,112 l3,-2" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`;
    case 'gerade':
      return `<path d="M91,118 Q100,120 109,117" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'zahnluecke':
      return `<path d="M87,114 Q100,131 113,114Z" fill="#7a2e2e"/><path d="M90,115 h8 v5 h-8Z M102,115 h8 v5 h-8Z" fill="#fff"/>`;
    case 'zunge':
      return `<path d="M88,114 Q100,126 112,114Z" fill="#7a2e2e"/><ellipse cx="100" cy="121" rx="5" ry="4" fill="#ff8a9a"/>`;
    default:
      return `<path d="M88,114 Q100,130 112,114Z" fill="#7a2e2e"/><path d="M92,115 h16" stroke="#fff" stroke-width="3"/>`;
  }
}

function star(x: number, y: number, outer: number, inner: number, fill: string, extra = ''): string {
  let points = '';
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    points += `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)} `;
  }
  return `<polygon points="${points.trim()}" fill="${fill}"${extra}/>`;
}

/** Brille im Kopf-Koordinatensystem des Kindes (Augen bei 82/118, 100); das Tier nutzt sie verkleinert. */
function glasses(part: FigurePart<string>): string {
  const c = cloth(part);
  const arms = `<path d="M69,98 L54,94 M131,98 L146,94" stroke="${c}" stroke-width="3.5"/>`;
  switch (part.form) {
    case 'rund':
      return `<g fill="rgba(255,255,255,.18)" stroke="${c}" stroke-width="3.5"><circle cx="82" cy="100" r="13"/><circle cx="118" cy="100" r="13"/></g><path d="M95,100 h10" stroke="${c}" stroke-width="3.5"/>${arms}`;
    case 'eckig':
      return `<g fill="rgba(255,255,255,.18)" stroke="${c}" stroke-width="3.5"><rect x="68" y="90" width="28" height="20" rx="4"/><rect x="104" y="90" width="28" height="20" rx="4"/></g><path d="M96,99 h8" stroke="${c}" stroke-width="3.5"/>${arms}`;
    case 'stern':
      return `${star(82, 100, 15, 7, c, ' opacity=".9"')}${star(118, 100, 15, 7, c, ' opacity=".9"')}<path d="M95,100 h10" stroke="${c}" stroke-width="3.5"/>`;
    case 'herz': {
      const heart = (x: number) => `<path d="M${x},112 C${x - 18},100 ${x - 12},86 ${x},94 C${x + 12},86 ${x + 18},100 ${x},112Z" fill="${c}" opacity=".85"/>`;
      return `${heart(82)}${heart(118)}<path d="M94,98 h12" stroke="${c}" stroke-width="3.5"/>`;
    }
    case 'maske':
      return `<path fill-rule="evenodd" d="M62,92 Q82,82 100,93 Q118,82 138,92 L135,107 Q118,116 103,105 L97,105 Q82,116 65,107Z M73,99 a9,6.5 0 1,0 18,0 a9,6.5 0 1,0 -18,0Z M109,99 a9,6.5 0 1,0 18,0 a9,6.5 0 1,0 -18,0Z" fill="${c}" stroke="${GOLD}" stroke-width="2"/>`;
    case 'augenklappe':
      return `<path d="M52,86 L146,110" stroke="${INK}" stroke-width="3"/><ellipse cx="118" cy="101" rx="12" ry="11" fill="${c}" stroke="${INK}" stroke-width="2.5"/><ellipse cx="118" cy="101" rx="12" ry="11" fill="${SHADE}"/>`;
    case 'monokel':
      return `<circle cx="118" cy="100" r="13" fill="rgba(255,255,255,.22)" stroke="${GOLD}" stroke-width="3.5"/><path d="M130,106 Q140,128 128,150" stroke="${GOLD}" stroke-width="2" fill="none" stroke-dasharray="3 2"/><path d="M110,94 l5,-3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
    case 'sonne':
      return `<rect x="68" y="92" width="28" height="18" rx="7" fill="${INK}" opacity=".88"/><rect x="104" y="92" width="28" height="18" rx="7" fill="${INK}" opacity=".88"/><path d="M96,98 h8" stroke="${c}" stroke-width="3.5"/>${arms}`;
    default:
      return '';
  }
}

/** Kopfbedeckung im Kopf-Koordinatensystem des Kindes (Kopf um 100/94, Radius 48). */
function hat(part: FigurePart<string>): string {
  const c = cloth(part);
  switch (part.form) {
    case 'zauberhut':
      return `<path d="M60,54 L104,-14 L140,54Z" fill="${c}"/><path d="M104,-14 L140,54 L118,54Z" fill="${SHADE}"/><ellipse cx="100" cy="54" rx="58" ry="10" fill="${c}"/>${star(97, 26, 9, 4, '#f2c84b')}`;
    case 'krone':
      return `<path d="M62,58 L62,26 L80,42 L100,16 L120,42 L138,26 L138,58Z" fill="#f2b705"/><rect x="62" y="50" width="76" height="8" fill="#d99a00"/><circle cx="100" cy="40" r="5" fill="${c}"/><circle cx="78" cy="48" r="3.5" fill="#3b82d8"/><circle cx="122" cy="48" r="3.5" fill="#5cb85c"/>`;
    case 'muetze':
      return `<path d="M52,76 C52,20 148,20 148,76Z" fill="${c}"/><rect x="48" y="66" width="104" height="16" rx="8" fill="${c}"/><rect x="48" y="66" width="104" height="16" rx="8" fill="${SHADE}"/><circle cx="100" cy="24" r="11" fill="#f4f1e6"/>`;
    case 'kappe':
      return `<path d="M54,72 C54,28 146,28 146,72Z" fill="${c}"/><path d="M100,66 Q150,60 170,74 Q140,80 100,72Z" fill="${c}"/><path d="M100,66 Q150,60 170,74 Q140,80 100,72Z" fill="${SHADE}"/><circle cx="100" cy="32" r="4" fill="${SHADE}"/>`;
    case 'schleife':
      return `<path d="M100,50 L76,36 Q70,50 76,64 Z M100,50 L124,36 Q130,50 124,64 Z" fill="${c}"/><circle cx="100" cy="50" r="7" fill="${c}"/><circle cx="100" cy="50" r="7" fill="${SHADE}"/>`;
    case 'blumen': {
      const colors = ['#e2574c', '#f2c84b', '#d466a8', '#f4f1e6', c];
      let out = `<path d="M54,70 Q100,36 146,70" stroke="#5cb85c" stroke-width="5" fill="none"/>`;
      for (let i = 0; i < 5; i++) {
        const x = 58 + i * 21;
        const y = 66 - Math.sin((i / 4) * Math.PI) * 20;
        out += `<circle cx="${x}" cy="${y.toFixed(1)}" r="8" fill="${colors[i]}"/><circle cx="${x}" cy="${y.toFixed(1)}" r="3" fill="#f2b705"/>`;
      }
      return out;
    }
    case 'pirat':
      return `<path d="M36,62 Q100,34 164,62 Q148,14 100,18 Q52,14 36,62Z" fill="${INK}"/><path d="M40,58 Q100,36 160,58" stroke="${c}" stroke-width="4" fill="none"/><circle cx="100" cy="38" r="7" fill="#f4f1e6"/><path d="M95,48 l10,6 M105,48 l-10,6" stroke="#f4f1e6" stroke-width="2.5"/>`;
    case 'barett':
      return `<ellipse cx="92" cy="56" rx="54" ry="17" fill="${c}" transform="rotate(-10 92 56)"/><path d="M52,70 Q100,56 144,62" stroke="${SHADE}" stroke-width="6" fill="none"/><path d="M118,52 C146,20 172,18 180,26 C164,32 142,42 124,58Z" fill="#f4f1e6"/><path d="M122,56 C140,40 160,30 178,27" stroke="${SHADE}" stroke-width="2" fill="none"/><circle cx="120" cy="56" r="5" fill="${GOLD}"/>`;
    case 'kapuze':
      return `<path fill-rule="evenodd" d="M38,128 C26,40 70,14 100,12 C130,14 174,40 162,128 L156,146 L44,146Z M58,112 C52,56 148,56 142,112 C140,130 122,142 100,142 C78,142 60,130 58,112Z" fill="${c}"/><path d="M58,112 C52,56 148,56 142,112" stroke="${SHADE}" stroke-width="6" fill="none"/><path d="M100,12 C110,30 112,44 108,56" stroke="${SHADE}" stroke-width="3" fill="none"/>`;
    case 'narrenkappe': {
      const alt = second(part);
      return `<path d="M60,72 C52,40 30,26 10,40 C30,42 46,54 72,66Z" fill="${c}"/><path d="M74,66 C80,32 94,12 102,-2 C110,22 118,44 126,66Z" fill="${alt}"/><path d="M128,66 C154,54 170,42 190,40 C170,26 148,40 140,72Z" fill="${c}"/><path d="M52,76 Q100,58 148,76 L148,86 Q100,70 52,86Z" fill="${alt}"/><g fill="${BELL}" stroke="${INK}" stroke-width="1.2"><circle cx="10" cy="40" r="6"/><circle cx="102" cy="-2" r="6"/><circle cx="190" cy="40" r="6"/></g>`;
    }
    case 'bandana':
      return `<path d="M50,76 Q100,54 150,76 L150,90 Q100,68 50,90Z" fill="${c}"/><path d="M146,78 L170,66 L164,88Z M146,84 L166,100 L152,102Z" fill="${c}"/><g fill="#fff" opacity=".7"><circle cx="72" cy="76" r="2.2"/><circle cx="92" cy="70" r="2.2"/><circle cx="112" cy="70" r="2.2"/><circle cx="132" cy="76" r="2.2"/></g>`;
    case 'hoerner':
      return `<path d="M72,60 C62,38 64,18 80,4 C78,22 82,38 90,54Z M128,60 C138,38 136,18 120,4 C122,22 118,38 110,54Z" fill="${c}"/><path d="M70,44 l10,-3 M70,32 l9,-4 M130,44 l-10,-3 M130,32 l-9,-4" stroke="${SHADE}" stroke-width="3" stroke-linecap="round"/>`;
    case 'stirnreif':
      return `<path d="M54,82 Q100,64 146,82" stroke="${GOLD}" stroke-width="5" fill="none"/><path d="M100,62 L108,72 L100,82 L92,72Z" fill="${c}" stroke="${GOLD}" stroke-width="2.5"/><circle cx="74" cy="76" r="3" fill="${c}"/><circle cx="126" cy="76" r="3" fill="${c}"/><path d="M97,68 l3,-2" stroke="#fff" stroke-width="1.5" opacity=".8"/>`;
    case 'helm':
      return `<path d="M50,92 C48,30 152,30 150,92 L150,100 L134,100 L134,80 L66,80 L66,100 L50,100Z" fill="#b8c0c8"/><path d="M100,34 v46" stroke="#9aa3ad" stroke-width="5"/><path d="M100,34 C112,10 136,10 140,22 C126,20 112,26 104,36Z" fill="${c}"/>`;
    default:
      return '';
  }
}

function leg(s: FigureSpec, x: number, side: 'L' | 'R'): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  const c = cloth(s.bottom);
  const sh = cloth(s.shoes);
  const left = x - 9;
  let out = `<rect x="${left}" y="196" width="18" height="44" rx="8" fill="${skin}"/>`;
  if (s.top.form !== 'kleid' && s.top.form !== 'magierrobe') {
    if (['hose', 'latz', 'reithose'].includes(s.bottom.form)) out += `<rect x="${left - 2}" y="198" width="22" height="40" rx="5" fill="${c}"/>`;
    if (s.bottom.form === 'reithose') out += `<rect x="${left + 1}" y="210" width="16" height="12" rx="4" fill="${SHADE}"/><path d="M${side === 'L' ? left - 1 : left + 19},200 v36" stroke="${GOLD}" stroke-width="2.5"/>`;
    if (s.bottom.form === 'pluderhose') out += `<rect x="${left}" y="222" width="18" height="16" rx="4" fill="#f4f1e6"/><path d="M${left - 7},198 h32 q5,16 -4,28 h-24 q-9,-12 -4,-28Z" fill="${c}"/><path d="M${left + 2},202 v20 M${left + 9},200 v24 M${left + 16},202 v20" stroke="${SHADE}" stroke-width="3"/>`;
    if (s.bottom.form === 'narrenbeine') out += `<rect x="${left - 1}" y="198" width="20" height="42" rx="6" fill="${side === 'L' ? c : second(s.bottom)}"/>`;
    if (s.bottom.form === 'kurz') out += `<rect x="${left - 2}" y="198" width="22" height="20" rx="5" fill="${c}"/>`;
  }
  const toe = side === 'L' ? -4 : 4;
  if (s.shoes.form === 'turnschuh') out += `<rect x="${left - 4 + toe}" y="234" width="26" height="16" rx="8" fill="${sh}"/><path d="M${left - 3 + toe},246 h24" stroke="#fff" stroke-width="3"/>`;
  if (s.shoes.form === 'stulpenstiefel') out += `<rect x="${left - 1}" y="214" width="20" height="32" rx="4" fill="${sh}"/><path d="M${left - 6},208 h30 l-4,12 h-22Z" fill="${sh}"/><path d="M${left - 6},208 h30 l-4,12 h-22Z" fill="${LIGHT}" opacity=".35"/><rect x="${left - 3 + toe}" y="240" width="24" height="10" rx="5" fill="${sh}"/><rect x="${left + 5}" y="228" width="8" height="6" rx="1" fill="none" stroke="${GOLD}" stroke-width="2"/>`;
  if (s.shoes.form === 'schnabelschuhe') {
    const dir = side === 'L' ? -1 : 1;
    const tipX = x + dir * 24;
    const d = `M${left - 1},238 h20 Q${x + dir * 20},238 ${tipX},232 Q${x + dir * 22},250 ${x},250 H${left - 1}Z`;
    out += `<path d="${d}" fill="${sh}"/><path d="${d}" fill="${SHADE}" opacity=".4"/><circle cx="${tipX}" cy="231" r="3.5" fill="${BELL}" stroke="${INK}" stroke-width="1"/>`;
  }
  if (s.shoes.form === 'stiefel') out += `<rect x="${left - 1}" y="220" width="20" height="26" rx="4" fill="${sh}"/><rect x="${left - 3 + toe}" y="240" width="24" height="10" rx="5" fill="${sh}"/><path d="M${left - 1},224 h20" stroke="${SHADE}" stroke-width="4"/>`;
  return out;
}

function hips(s: FigureSpec): string {
  if (s.top.form === 'kleid' || s.top.form === 'magierrobe') return '';
  const c = cloth(s.bottom);
  switch (s.bottom.form) {
    case 'hose':
    case 'kurz':
      return `<rect x="66" y="192" width="68" height="16" rx="6" fill="${c}"/>`;
    case 'reithose':
      return `<rect x="66" y="192" width="68" height="16" rx="6" fill="${c}"/><rect x="66" y="192" width="68" height="5" fill="${INK}" opacity=".55"/><rect x="95" y="190" width="10" height="8" rx="1.5" fill="none" stroke="${GOLD}" stroke-width="2"/>`;
    case 'pluderhose':
      return `<path d="M62,192 h76 q6,10 2,20 h-80 q-4,-10 2,-20Z" fill="${c}"/>`;
    case 'narrenbeine':
      return `<path d="M66,198 a6,6 0 0 1 6,-6 h28 v16 h-34Z" fill="${c}"/><path d="M100,192 h28 a6,6 0 0 1 6,6 v10 h-34Z" fill="${second(s.bottom)}"/>`;
    case 'latz':
      return `<rect x="66" y="192" width="68" height="16" rx="6" fill="${c}"/><rect x="80" y="158" width="40" height="40" rx="6" fill="${c}"/><path d="M80,162 L74,138 M120,162 L126,138" stroke="${c}" stroke-width="6" stroke-linecap="round"/><circle cx="84" cy="166" r="3" fill="#f2c84b"/><circle cx="116" cy="166" r="3" fill="#f2c84b"/>`;
    case 'rock':
      return `<path d="M68,192 L132,192 L146,228 Q100,236 54,228Z" fill="${c}"/><path d="M68,192 L132,192 L134,200 L66,200Z" fill="${SHADE}"/>`;
    default:
      return '';
  }
}

function arm(s: FigureSpec, x: number): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  const c = cloth(s.top);
  let out = `<rect x="${x - 9}" y="142" width="18" height="56" rx="9" fill="${skin}"/><circle cx="${x}" cy="200" r="11" fill="${skin}"/>`;
  switch (s.top.form) {
    case 'tshirt':
      out += `<rect x="${x - 11}" y="140" width="22" height="26" rx="9" fill="${c}"/>`;
      break;
    case 'lederwams':
      out += `<rect x="${x - 11}" y="140" width="22" height="54" rx="10" fill="#f4f1e6"/><rect x="${x - 12}" y="180" width="24" height="10" rx="4" fill="#f4f1e6"/><rect x="${x - 12}" y="180" width="24" height="10" rx="4" fill="${SHADE}"/><rect x="${x - 11}" y="140" width="22" height="16" rx="8" fill="${c}"/>`;
      break;
    case 'kapuzenmantel':
      out += `<rect x="${x - 11}" y="140" width="22" height="56" rx="10" fill="${c}"/><rect x="${x - 11}" y="186" width="22" height="9" rx="3" fill="${SHADE}"/>`;
      break;
    case 'wappenrock':
      out += `<rect x="${x - 10}" y="140" width="20" height="56" rx="9" fill="#9aa3ad"/><g fill="${SHADE}">${[150, 160, 170, 180].map((y) => `<circle cx="${x - 4}" cy="${y}" r="1.6"/><circle cx="${x + 4}" cy="${y + 5}" r="1.6"/>`).join('')}</g>`;
      break;
    case 'narrenwams':
      out += `<rect x="${x - 10}" y="140" width="20" height="56" rx="9" fill="${x < 100 ? c : second(s.top)}"/><rect x="${x - 10}" y="186" width="20" height="8" rx="3" fill="${SHADE}"/>`;
      break;
    case 'magierrobe':
      out += `<path d="M${x - 11},140 L${x + 11},140 L${x + 17},196 L${x - 17},196Z" fill="${c}"/><path d="M${x - 17},192 L${x + 17},192" stroke="${GOLD}" stroke-width="4"/>`;
      break;
    case 'kleid':
      out += `<rect x="${x - 11}" y="140" width="22" height="20" rx="9" fill="${c}"/>`;
      break;
    case 'pulli':
    case 'ringel':
      out += `<rect x="${x - 10}" y="140" width="20" height="56" rx="9" fill="${c}"/><rect x="${x - 10}" y="186" width="20" height="8" rx="3" fill="${SHADE}"/>`;
      if (s.top.form === 'ringel') out += `<path d="M${x - 10},156 h20 M${x - 10},172 h20" stroke="#f4f1e6" stroke-width="5"/>`;
      break;
    case 'ruestung':
      out += `<rect x="${x - 10}" y="140" width="20" height="56" rx="9" fill="#9aa3ad"/><path d="M${x - 10},164 h20" stroke="#b8c0c8" stroke-width="4"/>`;
      break;
  }
  return out;
}

/** Farbe am Ellbogen: Ärmel, wo es lange Ärmel gibt, sonst Haut (deckt die Fuge beim Beugen). */
function elbowFill(s: FigureSpec, x: number): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  switch (s.top.form) {
    case 'tshirt':
    case 'kleid':
      return skin;
    case 'lederwams':
      return '#f4f1e6';
    case 'ruestung':
    case 'wappenrock':
      return '#9aa3ad';
    case 'narrenwams':
      return x < 100 ? cloth(s.top) : second(s.top);
    default:
      return cloth(s.top);
  }
}

/** Farbe am Knie: Hosenbein bei langen Hosen, sonst Haut. */
function kneeFill(s: FigureSpec, side: 'L' | 'R'): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  if (s.top.form === 'kleid' || s.top.form === 'magierrobe') return skin;
  if (s.bottom.form === 'narrenbeine') return side === 'L' ? cloth(s.bottom) : second(s.bottom);
  return ['hose', 'latz', 'reithose', 'pluderhose'].includes(s.bottom.form) ? cloth(s.bottom) : skin;
}

/** Gesichter, die ein Clip kurz zeigt; liegen über Augen und Mund und sind sonst unsichtbar. */
const FACE_OVERLAYS: Record<FigureFace, string> = {
  zu: `<path d="M73,100 Q82,107 91,100 M109,100 Q118,107 127,100" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M94,118 Q100,122 106,118" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  weit: `<circle cx="82" cy="99" r="11" fill="#fff"/><circle cx="118" cy="99" r="11" fill="#fff"/><circle cx="82" cy="100" r="5" fill="${INK}"/><circle cx="118" cy="100" r="5" fill="${INK}"/><ellipse cx="100" cy="120" rx="5" ry="6.5" fill="#7a2e2e"/>`,
  froh: `<path d="M73,103 Q82,92 91,103 M109,103 Q118,92 127,103" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M88,114 Q100,130 112,114Z" fill="#7a2e2e"/>`,
  angestrengt: `<path d="M74,95 L89,101 L74,107 M126,95 L111,101 L126,107" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M92,119 h16" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`,
};

/** Gegenstände in der rechten Hand (Hand bei 139/200 im Unterarm) bzw. die Kiste vor der Brust. */
const ITEMS: Record<FigureItem, string> = {
  ball: `<circle cx="139" cy="206" r="10" fill="#e2574c"/><path d="M130,203 Q139,209 148,203" stroke="#f4f1e6" stroke-width="3" fill="none"/>`,
  wuerfel: `<rect x="130" y="198" width="18" height="18" rx="4" fill="#f4f1e6" stroke="${INK}" stroke-width="1.5"/><g fill="${INK}"><circle cx="135" cy="203" r="1.8"/><circle cx="139" cy="207" r="1.8"/><circle cx="143" cy="211" r="1.8"/></g>`,
  karte: `<rect x="131" y="196" width="16" height="22" rx="2.5" fill="#fbf5e6" stroke="${INK}" stroke-width="1.5"/><path d="M139,212 C131,206 134,200 139,204 C144,200 147,206 139,212Z" fill="#a32a1c"/>`,
  stab: `<path d="M139,196 L139,238" stroke="#5a3b22" stroke-width="4" stroke-linecap="round"/>${'<polygon points="139,232 141.5,238 148,238 143,242 145,248 139,244.5 133,248 135,242 130,238 136.5,238" fill="#f2c84b"/>'}`,
  becher: `<path d="M131,198 h16 l-2,18 h-12Z" fill="#c0603a"/><path d="M147,202 q6,0 6,5 q0,5 -6,5" stroke="#c0603a" stroke-width="2.5" fill="none"/>`,
  buch: `<rect x="128" y="196" width="22" height="18" rx="2" fill="#2f5d3a"/><path d="M139,196 v18" stroke="#c9a227" stroke-width="2"/>`,
  kiste: `<rect x="72" y="150" width="56" height="40" rx="3" fill="#8a5a3b"/><path d="M72,163 h56 M72,177 h56" stroke="#5a3b22" stroke-width="2.5"/><rect x="72" y="150" width="56" height="40" rx="3" fill="none" stroke="#5a3b22" stroke-width="3"/>`,
};

/** Effekte: über dem Kopf (Kopf-Koordinaten), an der Hand bzw. an den Füßen. */
const FX: Record<FigureFx, string> = {
  sterne: `${star(68, 34, 9, 4, BELL)}${star(100, 18, 9, 4, BELL)}${star(132, 34, 9, 4, BELL)}`,
  herzen: `<g fill="#e2574c"><path d="M78,40 C68,32 72,22 78,28 C84,22 88,32 78,40Z"/><path d="M122,32 C112,24 116,14 122,20 C128,14 132,24 122,32Z"/></g>`,
  idee: `<circle cx="150" cy="18" r="11" fill="#f2c84b" stroke="${INK}" stroke-width="1.5"/><rect x="145" y="28" width="10" height="7" rx="2" fill="#9aa3ad"/><path d="M150,0 v-6 M164,8 l5,-4 M136,8 l-5,-4" stroke="#f2c84b" stroke-width="2.5" stroke-linecap="round"/>`,
  zzz: `<path d="M138,40 h10 l-10,12 h10 M154,22 h8 l-8,10 h8 M168,8 h6 l-6,8 h6" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linejoin="round" stroke-linecap="round" opacity=".7"/>`,
  noten: `<g fill="${INK}" opacity=".75"><ellipse cx="140" cy="36" rx="5" ry="4"/><path d="M144,36 v-18 l8,4" stroke="${INK}" stroke-width="2" fill="none"/><ellipse cx="160" cy="22" rx="4.5" ry="3.5"/><path d="M164,22 v-14" stroke="${INK}" stroke-width="2"/></g>`,
  funken: `${star(150, 196, 5, 2, BELL)}${star(132, 214, 4, 1.6, '#f29c38')}${star(148, 216, 4, 1.6, BELL)}<circle cx="130" cy="194" r="2" fill="#f29c38"/>`,
  glanz: `<path d="M152,186 L155,194 L163,197 L155,200 L152,208 L149,200 L141,197 L149,194Z" fill="#fff" stroke="${BELL}" stroke-width="1.5"/>`,
  staub: `<g fill="#b8a890" opacity=".8"><circle cx="66" cy="248" r="7"/><circle cx="56" cy="244" r="5"/><circle cx="134" cy="248" r="7"/><circle cx="144" cy="244" r="5"/></g>`,
};
const HEAD_FX: readonly FigureFx[] = ['sterne', 'herzen', 'idee', 'zzz', 'noten'];
const hidden = (kind: 'face' | 'fx' | 'hold', name: string, inner: string) => `<g data-${kind}="${name}" opacity="0">${inner}</g>`;

function torso(s: FigureSpec): string {
  const c = cloth(s.top);
  const shape = 'M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L134,202 L66,202Z';
  switch (s.top.form) {
    case 'kleid':
      return `<path d="M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L134,190 L150,232 Q100,242 50,232 L66,190Z" fill="${c}"/><path d="M66,190 L134,190 L136,198 L64,198Z" fill="${SHADE}"/>`;
    case 'ruestung':
      return `<path d="${shape}" fill="#b8c0c8"/><path d="M100,140 v60 M70,170 h60" stroke="${c}" stroke-width="10"/>`;
    case 'ringel':
      return `<path d="${shape}" fill="${c}"/><path d="M68,152 h64 M67,168 h66 M66,184 h68" stroke="#f4f1e6" stroke-width="6"/>`;
    case 'pulli':
      return `<path d="${shape}" fill="${c}"/><rect x="66" y="194" width="68" height="8" rx="3" fill="${SHADE}"/>`;
    case 'lederwams':
      return `<path d="${shape}" fill="#f4f1e6"/><path d="M72,150 Q72,140 86,138 L96,138 L96,200 L68,200Z M128,150 Q128,140 114,138 L104,138 L104,200 L132,200Z" fill="${c}"/><path d="M96,146 L104,152 M104,146 L96,152 M96,158 L104,164 M104,158 L96,164 M96,170 L104,176 M104,170 L96,176" stroke="${INK}" stroke-width="2"/><rect x="66" y="190" width="68" height="8" rx="3" fill="${INK}" opacity=".6"/><rect x="94" y="188" width="12" height="12" rx="2" fill="none" stroke="${GOLD}" stroke-width="2.5"/>`;
    case 'kapuzenmantel':
      return `<path d="M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L140,214 L60,214Z" fill="${c}"/><path d="M96,140 L104,140 L108,214 L92,214Z" fill="${SHADE}"/><path d="M72,146 Q100,168 128,146 Q126,128 100,124 Q74,128 72,146Z" fill="${c}"/><path d="M72,146 Q100,168 128,146 Q126,128 100,124 Q74,128 72,146Z" fill="${SHADE}"/><circle cx="100" cy="150" r="6" fill="${GOLD}"/><circle cx="100" cy="150" r="2.5" fill="${INK}" opacity=".4"/>`;
    case 'wappenrock':
      return `<path d="${shape}" fill="#9aa3ad"/><path d="M78,136 L122,136 L125,206 L75,206Z" fill="${c}"/><path d="M78,136 L122,136 L125,206 L75,206Z" fill="none" stroke="${GOLD}" stroke-width="2.5"/>${star(100, 168, 13, 5.5, GOLD)}`;
    case 'narrenwams': {
      const alt = second(s.top);
      let diamonds = '';
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) if ((row + col) % 2 === 0) diamonds += `<path d="M${74 + col * 16},${146 + row * 15} l8,7.5 l-8,7.5 l-8,-7.5Z"/>`;
      return `<path d="${shape}" fill="${c}"/><g fill="${alt}">${diamonds}</g><path d="M78,136 L84,148 L92,138 L100,150 L108,138 L116,148 L122,136Z" fill="${alt}"/><g fill="${BELL}" stroke="${INK}" stroke-width="1"><circle cx="84" cy="150" r="3"/><circle cx="100" cy="152" r="3"/><circle cx="116" cy="150" r="3"/></g>`;
    }
    case 'magierrobe':
      return `<path d="M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L142,240 Q100,246 58,240Z" fill="${c}"/><path d="M96,138 L104,138 L106,242 L94,242Z" fill="${GOLD}" opacity=".85"/><path d="M58,236 Q100,244 142,236" stroke="${GOLD}" stroke-width="4" fill="none"/>${star(78, 172, 6, 2.5, GOLD)}${star(122, 196, 6, 2.5, GOLD)}${star(80, 216, 5, 2, GOLD)}<path d="M120,160 a7,7 0 1,0 6,10 a5.5,5.5 0 1,1 -6,-10Z" fill="${GOLD}"/>`;
    default:
      return `<path d="${shape}" fill="${c}"/>`;
  }
}

function extraBack(s: FigureSpec): string {
  const c = cloth(s.extra);
  if (s.extra.form === 'umhang') return `<path d="M66,140 L134,140 L158,234 Q100,248 42,234Z" fill="${c}"/><path d="M66,140 L134,140 L140,160 L60,160Z" fill="${SHADE}"/>`;
  if (s.extra.form === 'fluegel') return `<path d="M80,160 C40,120 10,150 24,190 C40,180 60,186 80,180Z M120,160 C160,120 190,150 176,190 C160,180 140,186 120,180Z" fill="#fff" stroke="${c}" stroke-width="4"/>`;
  if (s.extra.form === 'drachenfluegel') {
    const wing = 'M80,160 L28,116 L34,136 L12,138 L26,156 L6,166 L30,174 L22,192 L80,184Z';
    const one = `<path d="${wing}" fill="${c}"/><path d="${wing}" fill="none" stroke="${INK}" stroke-width="2" opacity=".5"/><path d="M80,164 L34,136 M80,170 L26,156 M80,176 L30,174" stroke="${SHADE}" stroke-width="2.5"/>`;
    return `${one}<g transform="translate(200 0) scale(-1 1)">${one}</g>`;
  }
  if (s.extra.form === 'laute') return `<g transform="rotate(32 140 190)"><rect x="135" y="96" width="10" height="70" rx="3" fill="#5a3b22"/><rect x="132" y="88" width="16" height="14" rx="3" fill="#3f2a18"/><ellipse cx="140" cy="196" rx="24" ry="30" fill="${c}"/><ellipse cx="140" cy="196" rx="24" ry="30" fill="none" stroke="#5a3b22" stroke-width="3"/><circle cx="140" cy="188" r="7" fill="${INK}" opacity=".7"/></g>`;
  if (s.extra.form === 'zauberstab') return `<path d="M158,250 L158,118" stroke="#5a3b22" stroke-width="7" stroke-linecap="round"/><path d="M152,120 Q158,112 164,120" stroke="#5a3b22" stroke-width="5" fill="none"/><circle cx="158" cy="107" r="16" fill="${c}" opacity=".25"/><path d="M158,92 L167,108 L158,122 L149,108Z" fill="${c}" stroke="${GOLD}" stroke-width="2"/>`;
  if (s.extra.form === 'marotte') return `<path d="M40,250 L40,150" stroke="#5a3b22" stroke-width="5" stroke-linecap="round"/><path d="M32,138 C24,120 14,118 8,124 C18,126 24,134 30,142Z M40,134 C42,116 46,108 50,100 C54,112 52,124 50,134Z M48,138 C58,124 68,120 74,126 C64,128 56,136 50,144Z" fill="${c}"/><circle cx="40" cy="144" r="10" fill="#f6c9a2"/><circle cx="37" cy="143" r="1.5" fill="${INK}"/><circle cx="43" cy="143" r="1.5" fill="${INK}"/><path d="M36,148 Q40,151 44,148" stroke="${INK}" stroke-width="1.3" fill="none"/><g fill="${BELL}" stroke="${INK}" stroke-width="1"><circle cx="8" cy="124" r="3.5"/><circle cx="50" cy="100" r="3.5"/><circle cx="74" cy="126" r="3.5"/></g>`;
  if (s.extra.form === 'rucksack') return `<rect x="58" y="146" width="84" height="58" rx="14" fill="${c}"/><rect x="58" y="146" width="84" height="58" rx="14" fill="${SHADE}"/>`;
  return '';
}

/** Schal bzw. Halsteil im Körper-Koordinatensystem des Kindes; das Tier nutzt ihn verkleinert. */
function neck(part: FigurePart<string>): string {
  const c = cloth(part);
  if (part.form === 'schal') return `<rect x="70" y="128" width="60" height="16" rx="8" fill="${c}"/><rect x="108" y="136" width="14" height="38" rx="5" fill="${c}"/><path d="M108,166 h14" stroke="${SHADE}" stroke-width="4"/>`;
  if (part.form === 'halsband') return `<rect x="72" y="130" width="56" height="10" rx="5" fill="${c}"/><circle cx="100" cy="146" r="7" fill="#f2c84b"/>`;
  if (part.form === 'fliege') return `<path d="M100,138 L80,128 L80,148Z M100,138 L120,128 L120,148Z" fill="${c}"/><circle cx="100" cy="138" r="5" fill="${c}"/>`;
  if (part.form === 'amulett') return `<path d="M82,136 Q100,160 118,136" stroke="${GOLD}" stroke-width="2.5" fill="none"/><path d="M100,150 L108,160 L100,174 L92,160Z" fill="${c}" stroke="${GOLD}" stroke-width="2.5"/><path d="M97,157 l3,-3" stroke="#fff" stroke-width="1.5" opacity=".8"/>`;
  if (part.form === 'halskrause') {
    let ruff = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ruff += `<circle cx="${(100 + 30 * Math.cos(a)).toFixed(1)}" cy="${(138 + 9 * Math.sin(a)).toFixed(1)}" r="8"/>`;
    }
    return `<g fill="#f4f1e6" stroke="${c}" stroke-width="1.8">${ruff}</g><ellipse cx="100" cy="138" rx="24" ry="6" fill="#f4f1e6"/>`;
  }
  if (part.form === 'rucksack') return `<path d="M74,140 L80,198 M126,140 L120,198" stroke="${INK}" stroke-width="5" opacity=".6"/>`;
  return '';
}

function head(s: FigureSpec): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  const ears =
    s.ears === 'spitz'
      ? `<path d="M58,92 L26,74 L52,114Z M142,92 L174,74 L148,114Z" fill="${skin}"/><path d="M50,96 L34,82 M150,96 L166,82" stroke="${SHADE}" stroke-width="3" stroke-linecap="round"/>`
      : `<circle cx="52" cy="102" r="9" fill="${skin}"/><circle cx="148" cy="102" r="9" fill="${skin}"/>`;
  const face = `${ears}<circle cx="100" cy="94" r="48" fill="${skin}"/>`;
  // Groß: ohne Pausbacken, dafür ein angedeutetes Kinn – wirkt älter, bleibt freundlich.
  if (s.build === 'gross') return `${face}<path d="M78,132 Q100,146 122,132 Q100,140 78,132Z" fill="${SHADE}" opacity=".5"/>`;
  return `${face}<circle cx="76" cy="114" r="7" fill="#ff7a7a" opacity=".35"/><circle cx="124" cy="114" r="7" fill="#ff7a7a" opacity=".35"/>`;
}

// ---------------------------------------------------------------- Rückansicht

/** Haare, die den Hinterkopf bedecken: eine Haube bis in den Nacken, darüber die Form der Frisur. */
function hairFromBehind(s: FigureSpec): string {
  const c = FIGURE_HAIR_COLORS[s.hair.color] ?? INK;
  const skull = `<path d="M52,98 C46,26 154,26 148,98 C148,122 128,138 100,138 C72,138 52,122 52,98Z" fill="${c}"/><path d="M76,62 Q100,46 126,64" stroke="${LIGHT}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>`;
  switch (s.hair.form) {
    case 'keine':
      return '';
    case 'stoppel':
      return `<path d="M53,92 C50,30 150,30 147,92 C147,112 126,126 100,126 C74,126 53,112 53,92Z" fill="${c}" opacity=".75"/>`;
    case 'undercut':
      // Kurz rasierte Seiten und Nacken, oben das lange Haar.
      return `<path d="M53,92 C50,30 150,30 147,92 C147,112 126,126 100,126 C74,126 53,112 53,92Z" fill="${c}" opacity=".55"/>` + hairFront(s);
    case 'lang':
      return `<path d="M50,94 C40,20 160,20 150,94 L154,176 Q100,188 46,176Z" fill="${c}"/>`;
    case 'locken':
    case 'wuschel':
      return hairBack(s) + skull + hairFront(s);
    case 'igel':
    case 'kurz':
    case 'seitlich':
      return skull + hairFront(s);
    default:
      return skull + hairBack(s);
  }
}

/** Kopfbedeckung von hinten: ohne Schirm, Wappen und Gesichtsöffnung. */
function hatFromBehind(part: FigurePart<string>): string {
  const c = cloth(part);
  if (part.form === 'kappe') return `<path d="M54,72 C54,28 146,28 146,72Z" fill="${c}"/><path d="M84,72 C84,56 116,56 116,72Z" fill="${SHADE}"/><circle cx="100" cy="32" r="4" fill="${SHADE}"/>`;
  if (part.form === 'pirat') return `<path d="M36,62 Q100,34 164,62 Q148,14 100,18 Q52,14 36,62Z" fill="${INK}"/><path d="M40,58 Q100,36 160,58" stroke="${c}" stroke-width="4" fill="none"/>`;
  if (part.form === 'kapuze') return `<path d="M38,128 C26,40 70,14 100,12 C130,14 174,40 162,128 L156,146 L44,146Z" fill="${c}"/><path d="M100,12 C112,50 112,96 100,146" stroke="${SHADE}" stroke-width="3" fill="none"/>`;
  return hat(part);
}

function headBack(s: FigureSpec): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  const ears = s.ears === 'spitz' ? `<path d="M58,92 L26,74 L52,114Z M142,92 L174,74 L148,114Z" fill="${skin}"/>` : `<circle cx="52" cy="102" r="9" fill="${skin}"/><circle cx="148" cy="102" r="9" fill="${skin}"/>`;
  return `${ears}<circle cx="100" cy="94" r="48" fill="${skin}"/>${hairFromBehind(s)}${hatFromBehind(s.hat)}`;
}

/** Oberteil von hinten: Vorderseiten-Zierat (Wappen, Schnürung, Knöpfe) fehlt. */
function torsoBack(s: FigureSpec): string {
  const c = cloth(s.top);
  const shape = 'M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L134,202 L66,202Z';
  const braces = s.bottom.form === 'latz' ? `<path d="M76,140 L122,198 M124,140 L78,198" stroke="${cloth(s.bottom)}" stroke-width="6" stroke-linecap="round"/>` : '';
  switch (s.top.form) {
    case 'ruestung':
      return `<path d="${shape}" fill="#b8c0c8"/><path d="M100,142 v56" stroke="#9aa3ad" stroke-width="5"/>${braces}`;
    case 'lederwams':
      return `<path d="${shape}" fill="${c}"/><rect x="66" y="190" width="68" height="8" rx="3" fill="${INK}" opacity=".6"/>${braces}`;
    case 'wappenrock':
      return `<path d="${shape}" fill="#9aa3ad"/><path d="M78,136 L122,136 L125,206 L75,206Z" fill="${c}" stroke="${GOLD}" stroke-width="2.5"/>${braces}`;
    case 'kapuzenmantel':
      return `<path d="M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L140,214 L60,214Z" fill="${c}"/><path d="M76,140 Q100,186 124,140 Q100,128 76,140Z" fill="${c}" stroke="${INK}" stroke-width="2"/><path d="M76,140 Q100,186 124,140 Q100,128 76,140Z" fill="${SHADE}"/>`;
    case 'magierrobe':
      return `<path d="M70,152 Q70,138 86,136 L114,136 Q130,138 130,152 L142,240 Q100,246 58,240Z" fill="${c}"/><path d="M58,236 Q100,244 142,236" stroke="${GOLD}" stroke-width="4" fill="none"/>${star(100, 184, 9, 4, GOLD)}${braces}`;
    default:
      return torso(s) + braces;
  }
}

/** Halsteil von hinten: nur, was um den Nacken läuft. */
function neckBack(part: FigurePart<string>): string {
  const c = cloth(part);
  if (part.form === 'schal') return `<rect x="70" y="128" width="60" height="16" rx="8" fill="${c}"/>`;
  if (part.form === 'halsband') return `<rect x="72" y="130" width="56" height="10" rx="5" fill="${c}"/>`;
  if (part.form === 'halskrause') return neck(part);
  return '';
}

// ---------------------------------------------------------------- Tier (Passtier, #1587)

/*
 * Der Begleiter ist das Passtier: Bauanleitung aus der Engine (`player-figure-pets.ts`), gezeichnet von vorn im
 * Rahmen des Fuchses (Kopf Mitte 214/196, Radius 22; Rumpf um 214/234; Pfoten bei y 249). Alle Grundformen nutzen
 * dieselben Gelenke, damit jeder Clip jedes Tier bewegt: Arme = Vorderpfoten, Flügel, Flossen oder Scheren.
 */

/** Kopf des Tiers: Mitte 214/196, Radius 22 – Zubehör des Kindes wird mit diesem Faktor daraufgesetzt. */
const PET_SCALE = 0.46;
const PET_TRANSFORM = `translate(${(214 - 100 * PET_SCALE).toFixed(2)} ${(196 - 94 * PET_SCALE).toFixed(2)}) scale(${PET_SCALE})`;
/** Spiegelt an der Mittelachse des Tiers (x = 214). */
const mx = (x: number) => 428 - x;
const both = (make: (side: 1 | -1, x: (v: number) => number) => string) => make(-1, (v) => v) + make(1, mx);

function petEars(pet: PassPet, fur: string): string {
  const inner = pet.belly;
  switch (pet.ears) {
    case 'spitz': {
      const tip = pet.id === 'fuchs' ? INK : inner;
      return `<path d="M196,190 L194,166 L210,180Z M232,190 L234,166 L218,180Z" fill="${fur}"/><path d="M197,186 L196,172 L205,181Z M231,186 L232,172 L223,181Z" fill="${tip}" opacity="${pet.id === 'fuchs' ? 0.5 : 0.9}"/>`;
    }
    case 'rund': {
      const outer = pet.mark === 'panda' ? pet.accent : fur;
      const big = pet.id === 'maus' || pet.id === 'koala' ? 11 : 8;
      return both((_, x) => `<circle cx="${x(197 - (big - 8))}" cy="${180 - (big - 8) / 2}" r="${big}" fill="${outer}"/><circle cx="${x(197 - (big - 8))}" cy="${180 - (big - 8) / 2}" r="${big / 2}" fill="${pet.id === 'maus' || pet.id === 'ratte' ? pet.accent : pet.id === 'koala' ? '#fff' : LIGHT}"/>`);
    }
    case 'lang':
      return both((side, x) => `<ellipse cx="${x(203)}" cy="160" rx="6" ry="20" fill="${fur}" transform="rotate(${side * 10} ${x(203)} 176)"/>` + (pet.id === 'hase' ? `<ellipse cx="${x(203)}" cy="162" rx="3" ry="14" fill="${pet.accent}" transform="rotate(${side * 10} ${x(203)} 176)"/>` : ''));
    case 'klein':
      return both((side, x) => `<ellipse cx="${x(191)}" cy="186" rx="8" ry="4" fill="${fur}" transform="rotate(${side * -25} ${x(191)} 186)"/><ellipse cx="${x(191)}" cy="186" rx="4" ry="2" fill="${inner}" opacity=".8" transform="rotate(${side * -25} ${x(191)} 186)"/>`);
    case 'haengend': {
      const c = pet.id === 'pudel' ? '#fff' : shadeHex(fur, -0.22);
      return both((side, x) => `<ellipse cx="${x(192)}" cy="200" rx="7" ry="14" fill="${c}" transform="rotate(${side * 12} ${x(192)} 188)"/>`);
    }
    case 'segel':
      return both((_, x) => `<ellipse cx="${x(184)}" cy="198" rx="15" ry="19" fill="${fur}"/><ellipse cx="${x(184)}" cy="198" rx="9" ry="13" fill="${pet.belly}" opacity=".7"/>`);
    default:
      return '';
  }
}

/** Hörner, Mähne, Kämme und Fühler: hinter dem Kopf gezeichnet. */
function petCrownBack(pet: PassPet, fur: string): string {
  let out = '';
  if (petHas(pet, 'maehne')) {
    let tufts = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      tufts += `<circle cx="${(214 + Math.cos(a) * 26).toFixed(1)}" cy="${(198 + Math.sin(a) * 26).toFixed(1)}" r="9" fill="${pet.accent}"/>`;
    }
    out += `<circle cx="214" cy="198" r="28" fill="${pet.accent}"/>${tufts}`;
  }
  if (petHas(pet, 'hoerner')) out += both((side, x) => `<path d="M${x(202)},180 Q${x(194)},166 ${x(190)},160 Q${x(200)},166 ${x(208)},178Z" fill="${pet.id === 'drache' ? '#efe3c8' : pet.accent}"/>`);
  if (petHas(pet, 'kringelhoerner')) out += both((_, x) => `<circle cx="${x(190)}" cy="188" r="10" fill="${pet.accent}"/><circle cx="${x(190)}" cy="188" r="5" fill="none" stroke="${shadeHex(pet.accent, -0.3)}" stroke-width="2"/>`);
  if (petHas(pet, 'geweih')) out += both((_, x) => `<path d="M${x(204)},178 L${x(198)},160 L${x(188)},152 M${x(198)},160 L${x(200)},148 M${x(201)},168 L${x(190)},164" stroke="${pet.accent}" stroke-width="4" stroke-linecap="round" fill="none"/>`);
  if (petHas(pet, 'knubbel')) out += both((_, x) => `<path d="M${x(207)},178 L${x(205)},166" stroke="${pet.accent}" stroke-width="3.5" stroke-linecap="round"/><circle cx="${x(205)}" cy="165" r="3" fill="${shadeHex(pet.accent, -0.2)}"/>`);
  if (petHas(pet, 'kamm') && pet.plan === 'vierbeiner') out += `<path d="M206,176 Q214,164 222,176 Q218,170 214,178 Q210,170 206,176Z" fill="${pet.accent}"/><path d="M200,182 Q196,196 192,206" stroke="${pet.accent}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  if (petHas(pet, 'kamm') && pet.plan === 'vogel') out += both((_, x) => `<path d="M${x(212)},176 L${x(206)},158" stroke="${INK}" stroke-width="1.5"/><circle cx="${x(206)}" cy="157" r="3" fill="${pet.accent}"/>`);
  if (petHas(pet, 'hahnenkamm')) out += `<path d="M204,180 Q202,164 210,170 Q212,158 218,168 Q224,160 224,176Z" fill="#d64a3a"/>`;
  if (petHas(pet, 'fuehler')) out += both((side, x) => `<path d="M${x(207)},178 Q${x(200)},164 ${x(194)},158" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="${x(194)}" cy="158" r="3" fill="${pet.accent === INK ? INK : pet.accent}"/>`);
  if (petHas(pet, 'stielaugen')) out += both((_, x) => `<path d="M${x(206)},196 L${x(204)},172" stroke="${fur}" stroke-width="3"/><circle cx="${x(204)}" cy="170" r="5.5" fill="#fff"/><circle cx="${x(204)}" cy="171" r="2.8" fill="${INK}"/>`);
  if (petHas(pet, 'fontaene')) out += `<path d="M214,174 Q214,164 214,158 M214,160 Q205,155 200,162 M214,160 Q223,155 228,162" stroke="#8ac4f0" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (petHas(pet, 'finne') && pet.plan === 'schwimmer') out += `<path d="M204,180 Q214,154 226,170 L222,182Z" fill="${pet.id === 'tropenfisch' ? pet.accent : shadeHex(fur, -0.15)}"/>`;
  if (petHas(pet, 'stacheln')) out += Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return `<path d="M${(214 + c * 20).toFixed(1)},${(198 + s * 20).toFixed(1)} L${(214 + c * 29).toFixed(1)},${(198 + s * 29).toFixed(1)}" stroke="${pet.accent}" stroke-width="3" stroke-linecap="round"/>`;
  }).join('');
  return out;
}

/** Schnauze, Nase und Mund; dazu Horn, Zähne, Kehllappen und Bart vor dem Kopf. */
function petSnout(pet: PassPet, fur: string): string {
  const reptile = ['drache', 'krokodil', 'elefant', 'nashorn', 'nilpferd', 'schildkroete', 'delfin', 'hai', 'wal'].includes(pet.id);
  const muzzle = reptile ? shadeHex(fur, 0.15) : pet.id === 'schaf' ? shadeHex(fur, 0.12) : pet.belly;
  const nose = (y: number, rx = 2.6) => `<ellipse cx="214" cy="${y}" rx="${rx}" ry="${rx * 0.77}" fill="${INK}"/>`;
  const smile = (y: number) => `<path d="M211,${y} Q214,${y + 3} 217,${y}" stroke="${INK}" stroke-width="1.2" fill="none"/>`;
  let out = '';
  switch (pet.snout) {
    case 'spitz':
      out = `<ellipse cx="214" cy="206" rx="10" ry="7" fill="${muzzle}"/>${nose(203)}${smile(207)}`;
      break;
    case 'kurz':
      out = `<ellipse cx="214" cy="207" rx="8" ry="5.5" fill="${muzzle}"/>${nose(204, 2.2)}${smile(208)}`;
      break;
    case 'breit':
      out = `<ellipse cx="214" cy="207" rx="12.5" ry="8.5" fill="${muzzle}"/>${nose(203, 3.4)}${smile(208.5)}`;
      break;
    case 'lang':
      out = `<ellipse cx="214" cy="209" rx="11" ry="9.5" fill="${muzzle}"/><circle cx="210" cy="208" r="1.5" fill="${INK}"/><circle cx="218" cy="208" r="1.5" fill="${INK}"/>${smile(212)}`;
      break;
    case 'scheibe':
      out = `<ellipse cx="214" cy="206" rx="8.5" ry="6.5" fill="${muzzle}" stroke="${pet.accent}" stroke-width="1.5"/><ellipse cx="211" cy="206" rx="1.5" ry="2.2" fill="${pet.accent}"/><ellipse cx="217" cy="206" rx="1.5" ry="2.2" fill="${pet.accent}"/>`;
      break;
    case 'schnabel':
      out = ['ente', 'schwan'].includes(pet.id)
        ? `<path d="M204,204 Q214,198 224,204 Q224,212 214,212 Q204,212 204,204Z" fill="${pet.accent}"/><path d="M206,207 Q214,209 222,207" stroke="${shadeHex(pet.accent, -0.3)}" stroke-width="1" fill="none"/>`
        : pet.id === 'flamingo'
          ? `<path d="M207,202 L221,202 Q222,212 214,218 Q209,210 207,202Z" fill="#fbecd8"/><path d="M211,212 Q214,218 214,218 Q216,214 218,210Z" fill="${INK}"/>`
          : `<path d="M207,202 L221,202 L214,${pet.id === 'papagei' ? 216 : 212}Z" fill="${pet.id === 'papagei' ? '#4a4440' : pet.accent}"/>`;
      break;
    case 'ruessel':
      out = `<path d="M214,202 C214,222 210,232 202,236" stroke="${fur}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M214,204 C214,222 210,232 202,236" stroke="${SHADE}" stroke-width="2" fill="none"/>` + both((_, x) => `<path d="M${x(206)},210 Q${x(202)},218 ${x(206)},222" stroke="${pet.accent}" stroke-width="3" stroke-linecap="round" fill="none"/>`);
      break;
    default:
      out = smile(206);
  }
  if (petHas(pet, 'zaehne')) out += `<path d="M206,212 l2,3 l2,-3 l2,3 l2,-3 l2,3 l2,-3 l2,3 l2,-3" stroke="#fff" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`;
  if (petHas(pet, 'nasenhorn')) out += `<path d="M210,200 Q214,180 218,200Z" fill="${pet.accent}"/>`;
  if (petHas(pet, 'horn')) out += `<path d="M209,178 L214,148 L219,178Z" fill="#f2c84b"/><path d="M210,172 L218,168 M211,164 L217,160 M212,156 L216,154" stroke="#c9a227" stroke-width="1.4"/>`;
  if (petHas(pet, 'kehllappen')) out += `<path d="M216,210 Q220,222 214,224 Q212,216 214,210Z" fill="#d64a3a"/>`;
  if (petHas(pet, 'bart')) out += `<path d="M210,214 L214,228 L218,214Z" fill="${shadeHex(fur, -0.25)}"/>`;
  return out;
}

/** Augen; Glupschaugen (Frosch, Krokodil) sitzen oben auf dem Kopf. */
function petEyes(pet: PassPet, fur: string): string {
  if (petHas(pet, 'stielaugen')) return '';
  if (petHas(pet, 'glupsch'))
    return both((_, x) => `<circle cx="${x(203)}" cy="180" r="8" fill="${fur}"/><circle cx="${x(203)}" cy="180" r="5.5" fill="#fff"/><circle cx="${x(203.6)}" cy="181" r="3" fill="${INK}"/><circle cx="${x(204.4)}" cy="179.6" r="1" fill="#fff"/>`);
  return `<circle cx="205.7" cy="198.8" r="2.8" fill="${INK}"/><circle cx="222.3" cy="198.8" r="2.8" fill="${INK}"/><circle cx="206.5" cy="197.8" r=".9" fill="#fff"/><circle cx="223.1" cy="197.8" r=".9" fill="#fff"/>`;
}

function petFaceMarks(pet: PassPet): string {
  if (pet.mark === 'panda') return both((side, x) => `<ellipse cx="${x(205)}" cy="199" rx="6" ry="7.5" fill="${pet.accent}" transform="rotate(${side * 20} ${x(205)} 199)"/>`);
  if (pet.mark === 'maske') return `<path d="M193,196 Q214,188 235,196 Q236,204 228,204 Q214,198 200,204 Q192,204 193,196Z" fill="${pet.accent}" opacity=".85"/>`;
  if (pet.mark === 'ruecken') return `<path d="M210,176 Q214,174 218,176 L216,190 L212,190Z" fill="${pet.accent}"/>`;
  return '';
}

/** Gewähltes Muster bzw. Zeichnung der Art: auf dem Rumpf … */
function petPatternBody(pattern: string, color: string): string {
  if (pattern === 'punkte') return `<g fill="${color}" opacity=".35"><circle cx="203" cy="226" r="3"/><circle cx="226" cy="224" r="2.5"/><circle cx="220" cy="244" r="3"/></g>`;
  if (pattern === 'streifen') return `<path d="M196,226 q6,4 0,10 M232,226 q-6,4 0,10" stroke="${color}" stroke-width="3" opacity=".4" fill="none" stroke-linecap="round"/>`;
  return '';
}

/** … und auf dem Kopf. */
function petPatternHead(pattern: string, color: string): string {
  if (pattern === 'punkte') return `<g fill="${color}" opacity=".35"><circle cx="206" cy="186" r="2"/><circle cx="224" cy="188" r="2.5"/></g>`;
  if (pattern === 'streifen') return `<path d="M214,175 v8 M206,176 l2,7 M222,176 l-2,7" stroke="${color}" stroke-width="3" opacity=".4" fill="none" stroke-linecap="round"/>`;
  return '';
}

function petTail(pet: PassPet, fur: string): string {
  switch (pet.tail) {
    case 'busch': {
      const tip = pet.id === 'stinktier' ? '#fff' : pet.id === 'eichhoernchen' ? shadeHex(fur, 0.2) : pet.id === 'waschbaer' ? INK : '#fff';
      const rings = pet.id === 'waschbaer' ? `<path d="M238,236 l8,-4 M244,224 l8,-1 M246,212 l7,2" stroke="${INK}" stroke-width="3"/>` : '';
      const big = pet.id === 'eichhoernchen' ? `<path d="M232,244 C272,244 274,180 246,170 C258,200 244,228 228,234Z" fill="${fur}"/>` : `<path d="M232,244 C262,240 262,206 248,200 C252,222 240,234 228,236Z" fill="${fur}"/>`;
      return `${big}${rings}<path d="M248,200 C254,206 256,214 254,218 C250,212 248,206 248,200Z" fill="${tip}"/>`;
    }
    case 'stummel':
      return `<circle cx="234" cy="244" r="5" fill="${pet.id === 'hirsch' ? '#fff' : fur}"/>`;
    case 'bommel':
      return `<circle cx="235" cy="244" r="7" fill="${pet.id === 'pudel' ? fur : '#fff'}"/>`;
    case 'ringel':
      return `<path d="M234,242 q8,-2 8,-8 q0,-6 -5,-5 q-4,1 -2,5" stroke="${fur}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'quaste':
      return `<path d="M234,240 C246,242 248,250 248,256" stroke="${fur}" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="248" cy="256" rx="4" ry="6" fill="${pet.accent === WHITE_FUR ? shadeHex(fur, -0.3) : pet.accent}"/>`;
    case 'dick':
      return `<path d="M230,246 C256,248 262,226 254,214 C252,226 244,236 228,236Z" fill="${fur}"/>` + (pet.id === 'drache' ? `<path d="M254,214 L264,206 L250,204 L248,192 L244,208Z" fill="${pet.accent}"/>` : '');
    case 'feder':
      return `<path d="M230,238 L256,218 L252,232 L262,228 L248,246Z" fill="${pet.id === 'hahn' ? pet.accent : shadeHex(fur, -0.1)}"/>` + (pet.id === 'papagei' ? `<path d="M232,242 L262,250 L258,242Z" fill="#f2c84b"/>` : '');
    case 'flosse':
      return `<path d="M232,232 L256,214 Q250,232 256,250Z" fill="${pet.id === 'tropenfisch' ? pet.accent : shadeHex(fur, -0.1)}"/>`;
    case 'stachel':
      return `<path d="M228,246 L240,252 L228,250Z" fill="${INK}"/>`;
    case 'rad':
      return ''; // Fächer: hinter dem ganzen Vogel (petFan)
    case 'keine':
      return '';
    default: {
      const color = pet.id === 'maus' || pet.id === 'ratte' ? pet.accent : fur;
      return `<path d="M232,246 C254,246 250,220 244,214" stroke="${color}" stroke-width="${pet.id === 'maus' ? 3 : 5}" fill="none" stroke-linecap="round"/>`;
    }
  }
}

/** Pfauenrad und Truthahnfächer hinter dem Vogel. */
function petFan(pet: PassPet): string {
  if (pet.tail !== 'rad') return '';
  let out = '';
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.08 + (i / 8) * 0.84);
    const x = 214 + Math.cos(a) * 40;
    const y = 232 + Math.sin(a) * 40;
    out += `<path d="M214,232 L${(214 + Math.cos(a - 0.12) * 40).toFixed(1)},${(232 + Math.sin(a - 0.12) * 40).toFixed(1)} Q${x.toFixed(1)},${(y - 6).toFixed(1)} ${(214 + Math.cos(a + 0.12) * 40).toFixed(1)},${(232 + Math.sin(a + 0.12) * 40).toFixed(1)}Z" fill="${pet.accent}"/>`;
    out += pet.id === 'pfau' ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="#f2c84b"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="#2f6fb0"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5" fill="#f2c84b" opacity=".8"/>`;
  }
  return out;
}

type PetBoneFn = (who: 'person' | 'pet', name: FigureBone, inner: string) => string;

/** Rumpf, Pfoten bzw. Flügel, Flossen, Scheren je Grundform; Kopf und Schwanz kommen aus `pet`. */
function petBody(pet: PassPet, fur: string, belly: string, bone: PetBoneFn): { back: string; body: string; front: string } {
  const octo = petHas(pet, 'tentakel');
  const crab = petHas(pet, 'scheren');
  switch (pet.plan) {
    case 'vogel': {
      const legColor = pet.id === 'flamingo' ? '#f29ab0' : pet.id === 'taube' ? '#d9788a' : '#f29c38';
      const wing = pet.id === 'papagei' ? pet.accent : shadeHex(fur, -0.1);
      return {
        back: petFan(pet),
        body: `<ellipse cx="214" cy="232" rx="20" ry="19" fill="${fur}"/><ellipse cx="214" cy="237" rx="12" ry="12" fill="${belly}"/>`,
        front:
          bone('pet', 'legL', `<path d="M208,246 v5 M203,251 h10" stroke="${legColor}" stroke-width="2.5" stroke-linecap="round"/>`) +
          bone('pet', 'legR', `<path d="M220,246 v5 M215,251 h10" stroke="${legColor}" stroke-width="2.5" stroke-linecap="round"/>`) +
          bone('pet', 'armL', `<ellipse cx="197" cy="236" rx="7" ry="13" fill="${wing}" transform="rotate(14 197 236)"/><path d="M193,240 q4,4 8,2" stroke="${SHADE}" stroke-width="2" fill="none"/>`) +
          bone('pet', 'armR', `<ellipse cx="231" cy="236" rx="7" ry="13" fill="${wing}" transform="rotate(-14 231 236)"/><path d="M235,240 q-4,4 -8,2" stroke="${SHADE}" stroke-width="2" fill="none"/>`),
      };
    }
    case 'schwimmer': {
      const fin = shadeHex(fur, -0.12);
      return {
        back: '',
        body: `<ellipse cx="214" cy="228" rx="23" ry="18" fill="${fur}"/><ellipse cx="214" cy="236" rx="14" ry="9" fill="${belly}"/>` + (pet.mark === 'streifen' ? `<path d="M200,214 q-4,14 0,28 M228,214 q4,14 0,28" stroke="${pet.accent}" stroke-width="5" fill="none" opacity=".9"/>` : ''),
        front:
          bone('pet', 'armL', `<path d="M194,230 L180,240 L194,242Z" fill="${fin}"/>`) +
          bone('pet', 'armR', `<path d="M234,230 L248,240 L234,242Z" fill="${fin}"/>`) +
          (petHas(pet, 'fuehler') ? both((_, x) => `<path d="M${x(208)},180 Q${x(196)},150 ${x(176)},146" stroke="${pet.accent}" stroke-width="1.6" fill="none"/>`) : ''),
      };
    }
    case 'kriecher':
      return {
        back: bone('pet', 'tail', `<circle cx="262" cy="246" r="8" fill="${fur}"/><circle cx="248" cy="244" r="9.5" fill="${fur}"/><circle cx="232" cy="241" r="11" fill="${fur}"/><circle cx="248" cy="240" r="2" fill="${pet.accent}"/><circle cx="262" cy="242" r="2" fill="${pet.accent}"/>`),
        body: `<circle cx="214" cy="234" r="15" fill="${fur}"/><circle cx="214" cy="238" r="8" fill="${belly}"/>`,
        front: bone('pet', 'armL', `<circle cx="206" cy="250" r="3" fill="${pet.accent}"/>`) + bone('pet', 'armR', `<circle cx="222" cy="250" r="3" fill="${pet.accent}"/>`),
      };
    case 'krabbler': {
      if (octo) {
        const arm = (x: number, bend: number) => `<path d="M${x},214 C${x + bend},230 ${x - bend},240 ${x + bend * 1.4},250" stroke="${fur}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
        return {
          back: '',
          body: '',
          front:
            bone('pet', 'legL', arm(204, -4) + arm(196, -6)) +
            bone('pet', 'legR', arm(224, 4) + arm(232, 6)) +
            bone('pet', 'armL', arm(210, -3) + `<path d="M196,214 C186,222 180,232 176,226" stroke="${fur}" stroke-width="6" fill="none" stroke-linecap="round"/>`) +
            bone('pet', 'armR', arm(218, 3) + `<path d="M232,214 C242,222 248,232 252,226" stroke="${fur}" stroke-width="6" fill="none" stroke-linecap="round"/>`),
        };
      }
      if (crab) {
        const legs = (x: (v: number) => number) => `<path d="M${x(196)},234 L${x(184)},244 M${x(198)},238 L${x(188)},250 M${x(202)},240 L${x(196)},252" stroke="${fur}" stroke-width="3" stroke-linecap="round"/>`;
        return {
          back: '',
          body: `<ellipse cx="214" cy="232" rx="28" ry="15" fill="${fur}"/><ellipse cx="214" cy="238" rx="16" ry="7" fill="${belly}"/>`,
          front:
            bone('pet', 'legL', legs((v) => v)) +
            bone('pet', 'legR', legs(mx)) +
            bone('pet', 'armL', `<path d="M190,228 L182,216" stroke="${fur}" stroke-width="4"/><path d="M182,218 C170,214 170,200 180,198 L182,206 L188,200 C192,206 190,216 182,218Z" fill="${fur}"/>`) +
            bone('pet', 'armR', `<path d="M238,228 L246,216" stroke="${fur}" stroke-width="4"/><path d="M246,218 C258,214 258,200 248,198 L246,206 L240,200 C236,206 238,216 246,218Z" fill="${fur}"/>`),
        };
      }
      // Biene und Schmetterling
      const wings = petHas(pet, 'falterfluegel')
        ? both((side, x) => `<path d="M${x(210)},224 C${x(176)},196 ${x(170)},218 ${x(184)},230 C${x(170)},242 ${x(190)},254 ${x(210)},236Z" fill="${pet.accent}"/><circle cx="${x(186)}" cy="216" r="4" fill="#f2c84b"/><circle cx="${x(190)}" cy="240" r="3" fill="#f4f1e6"/>`)
        : both((side, x) => `<ellipse cx="${x(198)}" cy="214" rx="9" ry="13" fill="#e8f4fb" opacity=".85" stroke="${SHADE}" transform="rotate(${side * -30} ${x(198)} 214)"/>`);
      const stripes = pet.id === 'biene' ? `<path d="M200,230 h28 M199,238 h30 M203,246 h22" stroke="${INK}" stroke-width="4"/>` : '';
      return {
        back: wings,
        body: `<ellipse cx="214" cy="236" rx="15" ry="16" fill="${fur}"/>${stripes}`,
        front: bone('pet', 'legL', `<path d="M206,248 l-3,5 M210,250 l-1,4" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`) + bone('pet', 'legR', `<path d="M222,248 l3,5 M218,250 l1,4" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`),
      };
    }
    default: {
      const paws = pet.mark === 'panda' ? pet.accent : fur;
      const hoof = ['kuh', 'ochse', 'bueffel', 'pferd', 'einhorn', 'zebra', 'ziege', 'hirsch', 'schaf', 'widder', 'lama', 'kamel', 'trampeltier', 'giraffe', 'schwein'].includes(pet.id);
      const toe = (cx: number) => (hoof ? `<rect x="${cx - 5}" y="249" width="10" height="4" rx="1.5" fill="${shadeHex(pet.id === 'schaf' || pet.id === 'widder' ? '#8a7a6a' : fur, -0.45)}"/>` : '');
      let back = '';
      if (petHas(pet, 'hoecker')) back += `<ellipse cx="232" cy="214" rx="10" ry="9" fill="${fur}"/>`;
      if (petHas(pet, 'hoecker2')) back += `<ellipse cx="196" cy="214" rx="9" ry="8" fill="${fur}"/><ellipse cx="232" cy="214" rx="9" ry="8" fill="${fur}"/>`;
      if (petHas(pet, 'fluegel')) back += `<path d="M200,226 L182,204 L188,216 L178,220 L196,234Z M228,226 L246,204 L240,216 L250,220 L232,234Z" fill="${fur}"/><path d="M200,226 L182,204 L188,216 L178,220 L196,234Z M228,226 L246,204 L240,216 L250,220 L232,234Z" fill="${SHADE}"/>`;
      if (petHas(pet, 'zacken')) back += `<path d="M236,222 l6,-4 l-2,7 l6,-2 l-4,6 l6,0 l-6,5Z" fill="${pet.id === 'drache' ? pet.accent : shadeHex(fur, -0.2)}"/>`;
      let body = `<ellipse cx="214" cy="234" rx="22" ry="18" fill="${fur}"/><ellipse cx="214" cy="238" rx="12" ry="11" fill="${belly}"/>`;
      if (petHas(pet, 'wolle')) body = Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return `<circle cx="${(214 + Math.cos(a) * 17).toFixed(1)}" cy="${(234 + Math.sin(a) * 13).toFixed(1)}" r="9" fill="${fur}"/>`;
      }).join('') + `<ellipse cx="214" cy="234" rx="20" ry="16" fill="${fur}"/><g fill="none" stroke="${SHADE}" stroke-width="1.5"><path d="M202,228 q4,-4 8,0 M216,240 q4,-4 8,0 M204,244 q3,-3 6,0"/></g>`;
      if (petHas(pet, 'panzer')) body += `<path d="M192,236 Q192,212 214,212 Q236,212 236,236 Q214,244 192,236Z" fill="${pet.accent}"/><path d="M202,216 l6,8 l12,0 l6,-8 M208,224 l-6,10 M220,224 l6,10 M208,224 v12 M220,224 v12" stroke="${shadeHex(pet.accent, 0.3)}" stroke-width="1.5" fill="none"/>`;
      if (petHas(pet, 'beutel')) body += `<path d="M204,240 Q214,252 224,240" stroke="${shadeHex(belly, -0.25)}" stroke-width="2" fill="none"/>`;
      if (pet.mark === 'sattel') body += `<path d="M193,226 Q214,232 235,226 L235,234 Q214,240 193,234Z" fill="${pet.accent}"/><circle cx="214" cy="233" r="2.5" fill="${GOLD}"/>`;
      return {
        back,
        body,
        front:
          bone('pet', 'legL', `<ellipse cx="204" cy="249" rx="7" ry="4" fill="${paws}"/>${toe(204)}`) +
          bone('pet', 'legR', `<ellipse cx="224" cy="249" rx="7" ry="4" fill="${paws}"/>${toe(224)}`),
      };
    }
  }
}

function pet(s: FigureSpec, back = false): { shadow: string; body: string } | null {
  if (s.pet.kind === 'keins') return null;
  const bone: PetBoneFn = boneGroup;
  const kind = passPet(s.pet.kind);
  const fur = s.pet.fur >= 0 ? FIGURE_FUR[s.pet.fur] ?? kind.fur : kind.fur;
  const headColor = kind.head && s.pet.fur < 0 ? kind.head : fur;
  const belly = back ? fur : s.pet.pattern === 'bauch' ? '#fff' : kind.belly;
  const octo = petHas(kind, 'tentakel');
  const crab = petHas(kind, 'scheren');
  const patternColor = s.pet.pattern === 'punkte' || s.pet.pattern === 'streifen' ? INK : kind.accent;
  const pattern = s.pet.pattern === 'punkte' || s.pet.pattern === 'streifen' ? s.pet.pattern : kind.mark === 'punkte' || kind.mark === 'streifen' ? kind.mark : '';
  const neckLift = petHas(kind, 'hals') ? 12 : 0;
  // Kopf: Krake als große Knolle, Krabbe flach im Panzer, sonst rund.
  const skull = octo
    ? `<ellipse cx="214" cy="194" rx="24" ry="25" fill="${headColor}"/>`
    : crab
      ? `<ellipse cx="214" cy="212" rx="20" ry="13" fill="${headColor}"/>`
      : `<circle cx="214" cy="196" r="22" fill="${headColor}"/>`;
  const face = back
    ? ''
    : crab
    ? `<path d="M209,218 Q214,221 219,218" stroke="${INK}" stroke-width="1.4" fill="none"/>`
    : `${petFaceMarks(kind)}${petSnout(kind, headColor)}<g data-gaze="pet" style="transform:translate(calc(var(--gaze-x,0) * var(--gaze-pet,1.5) * 1px),calc(var(--gaze-y,0) * var(--gaze-pet,1.5) * 1px));transition:transform var(--gaze-ms,150ms) ease-out"><g data-eyes="pet" style="transform-box:view-box;transform-origin:214px 198.8px">${petEyes(kind, headColor)}</g></g>`;
  const accessories = `<g transform="${PET_TRANSFORM}">${back ? '' : glasses(s.pet.glasses)}${hat(s.pet.hat)}</g>`;
  const headInner = petCrownBack(kind, headColor) + petEars(kind, headColor) + skull + (kind.plan !== 'schwimmer' && kind.plan !== 'vogel' ? petPatternHead(pattern, patternColor) : '') + face + accessories;
  const head = neckLift ? `<g transform="translate(0 -${neckLift})">${headInner}</g>` : headInner;
  const parts = petBody(kind, fur, belly, bone);
  const shadow = `<ellipse cx="214" cy="252" rx="${kind.plan === 'schwimmer' ? 18 : 28}" ry="${kind.plan === 'schwimmer' ? 3.5 : 5}" fill="rgba(0,0,0,.18)"/>`;
  const neckPost = neckLift ? `<rect x="207" y="${206 - neckLift}" width="14" height="${neckLift + 14}" rx="6" fill="${kind.head ?? fur}"/>` + (pattern === 'punkte' ? `<circle cx="211" cy="${210 - neckLift / 2}" r="2.4" fill="${patternColor}" opacity=".5"/><circle cx="217" cy="${214 - neckLift / 3}" r="2" fill="${patternColor}" opacity=".5"/>` : '') : '';
  const frontPaws =
    kind.plan === 'vierbeiner'
      ? bone('pet', 'armL', `<ellipse cx="203" cy="236" rx="5" ry="8" fill="${kind.mark === 'panda' ? kind.accent : fur}"/>`) + bone('pet', 'armR', `<ellipse cx="225" cy="236" rx="5" ry="8" fill="${kind.mark === 'panda' ? kind.accent : fur}"/>`)
      : '';
  const body =
    (back ? '' : parts.back + bone('pet', 'tail', petTail(kind, fur))) +
    parts.body +
    (kind.plan === 'vierbeiner' || kind.plan === 'kriecher' ? petPatternBody(pattern, patternColor) : '') +
    neckPost +
    (kind.plan === 'krabbler' && !crab ? '' : parts.front) +
    `<g transform="${PET_TRANSFORM}">${back ? neckBack(s.pet.neck) : neck(s.pet.neck)}</g>` +
    bone('pet', 'head', head) +
    (kind.plan === 'krabbler' && !crab ? parts.front : '') +
    (back ? parts.back + bone('pet', 'tail', petTail(kind, fur)) : frontPaws);
  // Alle Begleiter gleich groß wie die Passbilder; die echte Größe (Maus bis Elefant) zeigt erst das Klötzchen-Modell.
  // Schatten außerhalb des Körpergelenks, damit er beim Hüpfen am Boden bleibt.
  return { shadow, body: bone('pet', 'body', body) };
}

// ---------------------------------------------------------------- Zusammensetzen

export interface FigureSvgOptions {
  /** Breite des Stanzrands, Vorgabe 1; kleine Anzeigen nehmen mehr, damit er sichtbar bleibt. */
  rim?: number;
  /** Von hinten gezeichnet (die Figur geht weg): ohne Gesicht, Mitgetragenes vorn. */
  back?: boolean;
  /** Kind zeichnen (Vorgabe ja). */
  person?: boolean;
  /** Tier zeichnen (Vorgabe ja, sofern eines gewählt ist). */
  pet?: boolean;
  /** Vorsilbe für die Kennungen der Schnittmasken; je Bild auf der Seite eindeutig (nur a–z, 0–9). */
  idPrefix?: string;
}

const boneGroup = (who: 'person' | 'pet', name: FigureBone, inner: string): string => {
  const pivot = FIGURE_PIVOTS[who][name];
  const origin = pivot ? ` style="transform-box:view-box;transform-origin:${pivot[0]}px ${pivot[1]}px"` : '';
  return `<g data-who="${who}" data-bone="${name}"${origin}>${inner}</g>`;
};

/** Beingelenk der 2D-Figur: Drehpunkt auf der gestauchten Höhe. */
const legBone = (name: string, x: number, y: number, inner: string): string => `<g data-who="person" data-bone="${name}" style="transform-box:view-box;transform-origin:${x}px ${legY(y)}px">${inner}</g>`;

/**
 * Der Inhalt eines `<svg>` (ohne das Element selbst); Ausschnitt über `FIGURE_VIEWS`.
 *
 * Arme und Beine sind seit #1583 zweiteilig: Oberarm bzw. Oberschenkel und darin Unterarm bzw. Unterschenkel, beide aus
 * derselben Zeichnung über Schnittmasken geschnitten, mit einer Scheibe in Ärmel- bzw. Hosenfarbe über der Fuge. Die
 * Unterarme liegen in einer zweiten Ebene vor Körper und Kopf (dieselbe `armL`/`armR`-Drehung noch einmal), damit eine
 * Hand am Kinn oder vor der Brust zu sehen ist.
 */
export function figureSvg(spec: FigureSpec, options: FigureSvgOptions = {}): string {
  let out = '';
  if (options.person !== false) {
    const id = (options.idPrefix ?? 'f').replace(/[^a-z0-9]/gi, '') || 'f';
    const upper = `${id}-oben`;
    const lower = `${id}-unten`;
    const thigh = `${id}-ober`;
    const calf = `${id}-wade`;
    const defs =
      `<defs><clipPath id="${upper}" clipPathUnits="userSpaceOnUse"><rect x="-60" y="-200" width="320" height="374"/></clipPath>` +
      `<clipPath id="${lower}" clipPathUnits="userSpaceOnUse"><rect x="-60" y="170" width="320" height="200"/></clipPath>` +
      `<clipPath id="${thigh}" clipPathUnits="userSpaceOnUse"><rect x="-60" y="-200" width="320" height="422"/></clipPath>` +
      `<clipPath id="${calf}" clipPathUnits="userSpaceOnUse"><rect x="-60" y="218" width="320" height="200"/></clipPath></defs>`;
    const cut = (clip: string, inner: string) => `<g clip-path="url(#${clip})">${inner}</g>`;
    const armBack = (side: 'L' | 'R', x: number) => boneGroup('person', `arm${side}`, cut(upper, arm(spec, x)));
    const armFront = (side: 'L' | 'R', x: number, rim = false) =>
      boneGroup(
        'person',
        `arm${side}`,
        `<circle data-joint="1" cx="${x}" cy="172" r="11" fill="${elbowFill(spec, x)}"/>` +
          boneGroup(
            'person',
            `foreArm${side}`,
            cut(lower, arm(spec, x)) +
              (side === 'R' && !rim
                ? (Object.keys(ITEMS) as FigureItem[]).filter((item) => item !== 'kiste').map((item) => hidden('hold', item, ITEMS[item])).join('') + hidden('fx', 'funken', FX.funken) + hidden('fx', 'glanz', FX.glanz)
                : ''),
          ),
      );
    // Kurze Beine: Die Zeichnung wird innerhalb der Gelenke gestaucht, dafür liegen die Drehpunkte höher.
    const short = (x: number, inner: string) => within(scaleAt(x, 250, LEG_X, LEG_Y), inner);
    const legPart = (side: 'L' | 'R', x: number) =>
      legBone(`leg${side}`, x, 200, short(x, cut(thigh, leg(spec, x, side))) + `<circle data-joint="1" cx="${x}" cy="${legY(220)}" r="11" fill="${kneeFill(spec, side)}"/>` + legBone(`shin${side}`, x, 220, short(x, cut(calf, leg(spec, x, side)))));
    // Statur: Kopf um das Kinn verkleinert („groß“, Teenager) oder vergrößert („klein“); Hut, Brille und Haare wachsen mit.
    const headScale = HEAD_GROW * (spec.build === 'gross' ? 0.86 : spec.build === 'klein' ? 1.05 : 1);
    const scaled = (inner: string) => within(scaleAt(100, HEAD_AT, headScale), inner);
    const eyeScale = (inner: string) => within(scaleAt(100, 101, 1.14, 1.2), inner);
    /** Oberkörper sitzt tiefer, weil die Beine kürzer sind. */
    const drop = (inner: string) => within(`translate(0 ${DROP})`, inner);
    // Lange Kleider und Mitgetragenes enden über dem Boden.
    const long = ['kleid', 'magierrobe', 'kapuzenmantel'].includes(spec.top.form);
    const back = options.back === true;
    const clothes = within(scaleAt(100, 140, 1, spec.top.form === 'magierrobe' ? 0.86 : long ? 0.93 : 0.91), back ? torsoBack(spec) : torso(spec));
    const carried = within(scaleAt(100, 118, 1, 0.9), extraBack(spec));
    const faces = (Object.keys(FACE_OVERLAYS) as FigureFace[]).map((face) => hidden('face', face, eyeScale(noLine(FACE_OVERLAYS[face])))).join('');
    const gaze = `<g data-gaze="person" style="transform:translate(calc(var(--gaze-x,0) * var(--gaze-person,3) * 1px),calc(var(--gaze-y,0) * var(--gaze-person,3) * 1px));transition:transform var(--gaze-ms,150ms) ease-out">${noLine(eyes(spec))}</g>`;
    /** Alle Teile in Malreihenfolge; `rim` lässt für den Stanzrand alles weg, was innerhalb des Umrisses liegt oder unsichtbar ist. */
    const parts = (rim: boolean) =>
      (back ? '' : drop(carried + boneGroup('person', 'head', scaled(hairBack(spec))))) +
      legPart('L', 87) +
      legPart('R', 113) +
      drop(
        hips(spec) +
          armBack('L', 61) +
          armBack('R', 139) +
          clothes +
          within('translate(0 9)', back ? neckBack(spec.extra) : neck(spec.extra)) +
          // Von hinten liegt Mitgetragenes vor dem Rücken und seitenverkehrt.
          (back ? within('translate(200 0) scale(-1 1)', carried) : '') +
          (rim || back ? '' : hidden('hold', 'kiste', ITEMS.kiste)) +
          boneGroup(
            'person',
            'head',
            scaled(
              back
                ? headBack(spec)
                : head(spec) +
                    (rim ? '' : `<g data-face="normal">${eyeScale(gaze)}${noLine(mouth(spec))}</g>` + faces + noLine(brows(spec))) +
                    hairFront(spec) +
                    (rim ? glasses(spec.glasses) : eyeScale(glasses(spec.glasses))) +
                    hat(spec.hat),
            ) + (rim ? '' : HEAD_FX.map((fx) => hidden('fx', fx, FX[fx])).join('')),
          ) +
          armFront('L', 61, rim) +
          armFront('R', 139, rim),
      ) +
      (rim ? '' : hidden('fx', 'staub', FX.staub));
    // Der Schatten liegt außerhalb des Körpergelenks: Er bleibt am Boden, wenn die Figur hüpft oder springt.
    out += defs + `<ellipse cx="100" cy="256" rx="60" ry="9" fill="rgba(0,0,0,.18)"/>` + asSticker(boneGroup('person', 'body', parts(true)), boneGroup('person', 'body', inkLines(parts(false))), options.rim);
  }
  if (options.pet !== false) {
    const drawn = pet(spec, options.back === true);
    if (drawn) out += within(`translate(${PET_SHIFT} 0) ${scaleAt(214, 252, PET_GROW)}`, drawn.shadow + asSticker(drawn.body, inkLines(drawn.body), options.rim, PET_GROW));
  }
  return out;
}

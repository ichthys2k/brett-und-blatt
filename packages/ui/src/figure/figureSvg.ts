import { FIGURE_COLORS, FIGURE_FUR, FIGURE_HAIR_COLORS, FIGURE_PIVOTS, FIGURE_SKIN, type FigureBone, type FigureFace, type FigureFx, type FigureItem, type FigurePart, type FigureSpec } from '@brett-und-blatt/engine';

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

export type FigureView = 'all' | 'person' | 'pet' | 'head' | 'body' | 'feet' | 'petHead' | 'square';
/** Bildausschnitte (viewBox) für Vorschau-Kacheln und Anzeigen; alle außer `all` und `person` sind quadratisch. */
export const FIGURE_VIEWS: Readonly<Record<FigureView, string>> = {
  all: '0 -24 260 290',
  person: '0 -24 200 290',
  square: '-15 -24 290 290',
  pet: '162 140 116 116',
  head: '22 -16 156 156',
  body: '25 108 150 150',
  feet: '50 168 100 100',
  petHead: '186 160 56 56',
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
  const cap = `<path d="M52,98 C46,40 154,40 148,98 C142,74 124,62 100,64 C76,62 58,74 52,98Z" fill="${c}"/>`;
  switch (s.hair.form) {
    case 'kurz':
    case 'dutt':
      return cap;
    case 'zoepfe':
      return `${cap}<circle cx="52" cy="118" r="5" fill="${FIGURE_COLORS[0]}"/><circle cx="148" cy="118" r="5" fill="${FIGURE_COLORS[0]}"/>`;
    case 'lang':
      return `<path d="M50,124 C40,38 160,38 150,124 C146,84 134,66 112,64 Q100,80 76,74 C62,82 54,98 50,124Z" fill="${c}"/>`;
    case 'locken': {
      let out = '';
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (1.02 + i * 0.12);
        out += `<circle cx="${(100 + 48 * Math.cos(a)).toFixed(1)}" cy="${(90 + 46 * Math.sin(a)).toFixed(1)}" r="15" fill="${c}"/>`;
      }
      return out;
    }
    case 'seitlich':
      return `<path d="M52,100 C44,36 158,32 150,104 C148,90 144,80 136,74 C124,90 98,96 66,84 C60,88 55,94 52,100Z" fill="${c}"/><path d="M74,64 C96,56 124,58 140,72" stroke="${LIGHT}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`;
    case 'undercut':
      return `<path d="M52,98 C50,70 60,58 70,56 L130,56 C140,58 150,70 148,98 C144,84 140,78 134,74 L66,74 C60,78 56,84 52,98Z" fill="${c}" opacity=".55"/><path d="M58,72 C52,34 98,16 136,28 C154,34 160,52 152,66 C144,58 130,58 120,64 C100,74 76,76 58,72Z" fill="${c}"/><path d="M82,40 C104,30 128,32 144,42" stroke="${LIGHT}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`;
    case 'zopf':
      return `<path d="M52,96 C46,40 154,40 148,96 C140,70 122,62 100,62 C78,62 60,70 52,96Z" fill="${c}"/><circle cx="126" cy="50" r="6" fill="${FIGURE_COLORS[5]}"/>`;
    case 'wuschel':
      return `<path d="M50,100 C40,58 60,32 100,34 C140,32 162,58 150,100 L146,84 L138,94 L134,76 L122,88 L114,72 L104,86 L94,70 L84,86 L74,74 L66,92 L58,80Z" fill="${c}"/><path d="M84,36 L78,22 L94,32 M104,34 L110,18 L116,36" fill="${c}" stroke="${c}" stroke-width="5" stroke-linejoin="round"/>`;
    case 'stoppel':
      return `<path d="M53,92 C50,44 150,44 147,92 C140,66 122,58 100,58 C78,58 60,66 53,92Z" fill="${c}" opacity=".75"/>`;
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
  let out = `<rect x="${x - 9}" y="142" width="18" height="56" rx="9" fill="${skin}"/><circle cx="${x}" cy="200" r="9" fill="${skin}"/>`;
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

// ---------------------------------------------------------------- Tier

const PET_COLOR: Readonly<Record<string, string>> = { fuchs: '#e8823a', baer: '#8a5a3b', hase: '#d8cfc4', katze: '#8f969e', drache: '#4f9a5a' };
/** Kopf des Tiers: Mitte 214/196, Radius 22 – Zubehör des Kindes wird mit diesem Faktor daraufgesetzt. */
const PET_SCALE = 0.46;
const PET_TRANSFORM = `translate(${(214 - 100 * PET_SCALE).toFixed(2)} ${(196 - 94 * PET_SCALE).toFixed(2)}) scale(${PET_SCALE})`;

function petEars(kind: string, fur: string): string {
  switch (kind) {
    case 'fuchs':
      return `<path d="M196,190 L194,166 L210,180Z M232,190 L234,166 L218,180Z" fill="${fur}"/><path d="M197,186 L196,172 L205,181Z M231,186 L232,172 L223,181Z" fill="${INK}" opacity=".5"/>`;
    case 'baer':
      return `<circle cx="197" cy="180" r="8" fill="${fur}"/><circle cx="231" cy="180" r="8" fill="${fur}"/><circle cx="197" cy="180" r="4" fill="${LIGHT}"/><circle cx="231" cy="180" r="4" fill="${LIGHT}"/>`;
    case 'drache':
      return `<path d="M201,182 L194,162 L208,177Z M227,182 L234,162 L220,177Z" fill="#efe3c8"/><path d="M214,174 l-4,-6 l4,2 l4,-2Z" fill="${fur}"/>`;
    case 'hase':
      return `<ellipse cx="203" cy="160" rx="6" ry="20" fill="${fur}" transform="rotate(-10 203 176)"/><ellipse cx="225" cy="160" rx="6" ry="20" fill="${fur}" transform="rotate(10 225 176)"/><ellipse cx="203" cy="162" rx="3" ry="14" fill="#ffb3c1" transform="rotate(-10 203 176)"/><ellipse cx="225" cy="162" rx="3" ry="14" fill="#ffb3c1" transform="rotate(10 225 176)"/>`;
    default:
      return `<path d="M197,188 L196,170 L209,180Z M231,188 L232,170 L219,180Z" fill="${fur}"/>`;
  }
}

function petTail(kind: string, fur: string): string {
  switch (kind) {
    case 'fuchs':
      return `<path d="M232,244 C262,240 262,206 248,200 C252,222 240,234 228,236Z" fill="${fur}"/><path d="M248,200 C254,206 256,214 254,218 C250,212 248,206 248,200Z" fill="#fff"/>`;
    case 'baer':
      return `<circle cx="234" cy="244" r="5" fill="${fur}"/>`;
    case 'hase':
      return `<circle cx="235" cy="244" r="7" fill="#fff"/>`;
    case 'drache':
      return `<path d="M230,246 C256,248 262,226 254,214 C252,226 244,236 228,236Z" fill="${fur}"/><path d="M254,214 L264,206 L250,204 L248,192 L244,208Z" fill="#c0603a"/>`;
    default:
      return `<path d="M232,246 C254,246 250,220 244,214" stroke="${fur}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  }
}

function petPattern(pattern: string): string {
  if (pattern === 'punkte') return `<g fill="${INK}" opacity=".25"><circle cx="203" cy="226" r="3"/><circle cx="226" cy="224" r="2.5"/><circle cx="220" cy="244" r="3"/><circle cx="206" cy="186" r="2"/><circle cx="224" cy="188" r="2.5"/></g>`;
  if (pattern === 'streifen') return `<path d="M196,226 q6,4 0,10 M232,226 q-6,4 0,10 M214,175 v8 M206,176 l2,7 M222,176 l-2,7" stroke="${INK}" stroke-width="3" opacity=".3" fill="none" stroke-linecap="round"/>`;
  return '';
}

function pet(s: FigureSpec, bone: (who: 'person' | 'pet', name: FigureBone, inner: string) => string): string {
  if (s.pet.kind === 'keins') return '';
  const fur = s.pet.fur >= 0 ? FIGURE_FUR[s.pet.fur] ?? PET_COLOR.fuchs! : PET_COLOR[s.pet.kind] ?? PET_COLOR.fuchs!;
  const belly = s.pet.pattern === 'bauch' ? '#fff' : LIGHT;
  const headInner =
    petEars(s.pet.kind, fur) +
    `<circle cx="214" cy="196" r="22" fill="${fur}"/><ellipse cx="214" cy="206" rx="10" ry="7" fill="${belly}"/>` +
    `<circle cx="205.7" cy="198.8" r="2.8" fill="${INK}"/><circle cx="222.3" cy="198.8" r="2.8" fill="${INK}"/><circle cx="206.5" cy="197.8" r=".9" fill="#fff"/><circle cx="223.1" cy="197.8" r=".9" fill="#fff"/>` +
    `<ellipse cx="214" cy="203" rx="2.6" ry="2" fill="${INK}"/><path d="M211,207 Q214,210 217,207" stroke="${INK}" stroke-width="1.2" fill="none"/>` +
    `<g transform="${PET_TRANSFORM}">${glasses(s.pet.glasses)}${hat(s.pet.hat)}</g>`;
  const body =
    `<ellipse cx="214" cy="252" rx="28" ry="5" fill="rgba(0,0,0,.18)"/>` +
    bone('pet', 'tail', petTail(s.pet.kind, fur)) +
    (s.pet.kind === 'drache' ? `<path d="M200,226 L182,204 L188,216 L178,220 L196,234Z M228,226 L246,204 L240,216 L250,220 L232,234Z" fill="${fur}"/><path d="M200,226 L182,204 L188,216 L178,220 L196,234Z M228,226 L246,204 L240,216 L250,220 L232,234Z" fill="${SHADE}"/>` : '') +
    `<ellipse cx="214" cy="234" rx="22" ry="18" fill="${fur}"/><ellipse cx="214" cy="238" rx="12" ry="11" fill="${belly}"/>` +
    petPattern(s.pet.pattern) +
    bone('pet', 'legL', `<ellipse cx="204" cy="249" rx="7" ry="4" fill="${fur}"/>`) +
    bone('pet', 'legR', `<ellipse cx="224" cy="249" rx="7" ry="4" fill="${fur}"/>`) +
    `<g transform="${PET_TRANSFORM}">${neck(s.pet.neck)}</g>` +
    bone('pet', 'head', headInner) +
    bone('pet', 'armL', `<ellipse cx="203" cy="236" rx="5" ry="8" fill="${fur}"/>`) +
    bone('pet', 'armR', `<ellipse cx="225" cy="236" rx="5" ry="8" fill="${fur}"/>`);
  return bone('pet', 'body', body);
}

// ---------------------------------------------------------------- Zusammensetzen

export interface FigureSvgOptions {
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
    const armFront = (side: 'L' | 'R', x: number) =>
      boneGroup(
        'person',
        `arm${side}`,
        `<circle cx="${x}" cy="172" r="11" fill="${elbowFill(spec, x)}"/>` +
          boneGroup(
            'person',
            `foreArm${side}`,
            cut(lower, arm(spec, x)) +
              (side === 'R'
                ? (Object.keys(ITEMS) as FigureItem[]).filter((item) => item !== 'kiste').map((item) => hidden('hold', item, ITEMS[item])).join('') + hidden('fx', 'funken', FX.funken) + hidden('fx', 'glanz', FX.glanz)
                : ''),
          ),
      );
    const legPart = (side: 'L' | 'R', x: number) =>
      boneGroup('person', `leg${side}`, cut(thigh, leg(spec, x, side)) + `<circle cx="${x}" cy="220" r="10" fill="${kneeFill(spec, side)}"/>` + boneGroup('person', `shin${side}`, cut(calf, leg(spec, x, side))));
    // Statur: Kopf um das Kinn verkleinert („groß“, Teenager) oder vergrößert („klein“); Hut, Brille und Haare wachsen mit.
    const headScale = spec.build === 'gross' ? 0.84 : spec.build === 'klein' ? 1.06 : 1;
    const scaled = (inner: string) => (headScale === 1 ? inner : `<g transform="translate(100 140) scale(${headScale}) translate(-100 -140)">${inner}</g>`);
    const faces = (Object.keys(FACE_OVERLAYS) as FigureFace[]).map((face) => hidden('face', face, FACE_OVERLAYS[face])).join('');
    const body =
      `<ellipse cx="100" cy="252" rx="56" ry="8" fill="rgba(0,0,0,.18)"/>` +
      extraBack(spec) +
      boneGroup('person', 'head', scaled(hairBack(spec))) +
      legPart('L', 87) +
      legPart('R', 113) +
      hips(spec) +
      armBack('L', 61) +
      armBack('R', 139) +
      torso(spec) +
      neck(spec.extra) +
      hidden('hold', 'kiste', ITEMS.kiste) +
      boneGroup(
        'person',
        'head',
        scaled(head(spec) + `<g data-face="normal">${eyes(spec)}${mouth(spec)}</g>` + faces + brows(spec) + hairFront(spec) + glasses(spec.glasses) + hat(spec.hat)) + HEAD_FX.map((fx) => hidden('fx', fx, FX[fx])).join(''),
      ) +
      armFront('L', 61) +
      armFront('R', 139) +
      hidden('fx', 'staub', FX.staub);
    out += defs + boneGroup('person', 'body', body);
  }
  if (options.pet !== false) out += pet(spec, boneGroup);
  return out;
}

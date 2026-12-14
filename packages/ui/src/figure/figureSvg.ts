import { FIGURE_COLORS, FIGURE_FUR, FIGURE_HAIR_COLORS, FIGURE_PIVOTS, FIGURE_SKIN, type FigureBone, type FigurePart, type FigureSpec } from '@brett-und-blatt/engine';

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
    case 'igel':
      return `<path d="M52,94 L50,58 L64,66 L66,38 L80,56 L90,30 L100,52 L112,30 L120,56 L134,38 L136,66 L150,58 L148,94 C140,74 122,66 100,66 C78,66 60,74 52,94Z" fill="${c}"/>`;
    default:
      return '';
  }
}

function eyes(s: FigureSpec): string {
  switch (s.eyes) {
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

function mouth(s: FigureSpec): string {
  switch (s.mouth) {
    case 'laecheln':
      return `<path d="M90,116 Q100,124 110,116" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'grinsen':
      return `<path d="M86,114 Q100,128 114,114" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M84,112 l4,3 M116,112 l-4,3" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    case 'staunen':
      return `<ellipse cx="100" cy="119" rx="5" ry="6.5" fill="#7a2e2e"/>`;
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
  if (s.top.form !== 'kleid') {
    if (s.bottom.form === 'hose' || s.bottom.form === 'latz') out += `<rect x="${left - 2}" y="198" width="22" height="40" rx="5" fill="${c}"/>`;
    if (s.bottom.form === 'kurz') out += `<rect x="${left - 2}" y="198" width="22" height="20" rx="5" fill="${c}"/>`;
  }
  const toe = side === 'L' ? -4 : 4;
  if (s.shoes.form === 'turnschuh') out += `<rect x="${left - 4 + toe}" y="234" width="26" height="16" rx="8" fill="${sh}"/><path d="M${left - 3 + toe},246 h24" stroke="#fff" stroke-width="3"/>`;
  if (s.shoes.form === 'stiefel') out += `<rect x="${left - 1}" y="220" width="20" height="26" rx="4" fill="${sh}"/><rect x="${left - 3 + toe}" y="240" width="24" height="10" rx="5" fill="${sh}"/><path d="M${left - 1},224 h20" stroke="${SHADE}" stroke-width="4"/>`;
  return out;
}

function hips(s: FigureSpec): string {
  if (s.top.form === 'kleid') return '';
  const c = cloth(s.bottom);
  switch (s.bottom.form) {
    case 'hose':
    case 'kurz':
      return `<rect x="66" y="192" width="68" height="16" rx="6" fill="${c}"/>`;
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
    default:
      return `<path d="${shape}" fill="${c}"/>`;
  }
}

function extraBack(s: FigureSpec): string {
  const c = cloth(s.extra);
  if (s.extra.form === 'umhang') return `<path d="M66,140 L134,140 L158,234 Q100,248 42,234Z" fill="${c}"/><path d="M66,140 L134,140 L140,160 L60,160Z" fill="${SHADE}"/>`;
  if (s.extra.form === 'fluegel') return `<path d="M80,160 C40,120 10,150 24,190 C40,180 60,186 80,180Z M120,160 C160,120 190,150 176,190 C160,180 140,186 120,180Z" fill="#fff" stroke="${c}" stroke-width="4"/>`;
  if (s.extra.form === 'rucksack') return `<rect x="58" y="146" width="84" height="58" rx="14" fill="${c}"/><rect x="58" y="146" width="84" height="58" rx="14" fill="${SHADE}"/>`;
  return '';
}

/** Schal bzw. Halsteil im Körper-Koordinatensystem des Kindes; das Tier nutzt ihn verkleinert. */
function neck(part: FigurePart<string>): string {
  const c = cloth(part);
  if (part.form === 'schal') return `<rect x="70" y="128" width="60" height="16" rx="8" fill="${c}"/><rect x="108" y="136" width="14" height="38" rx="5" fill="${c}"/><path d="M108,166 h14" stroke="${SHADE}" stroke-width="4"/>`;
  if (part.form === 'halsband') return `<rect x="72" y="130" width="56" height="10" rx="5" fill="${c}"/><circle cx="100" cy="146" r="7" fill="#f2c84b"/>`;
  if (part.form === 'fliege') return `<path d="M100,138 L80,128 L80,148Z M100,138 L120,128 L120,148Z" fill="${c}"/><circle cx="100" cy="138" r="5" fill="${c}"/>`;
  if (part.form === 'rucksack') return `<path d="M74,140 L80,198 M126,140 L120,198" stroke="${INK}" stroke-width="5" opacity=".6"/>`;
  return '';
}

function head(s: FigureSpec): string {
  const skin = FIGURE_SKIN[s.skin] ?? FIGURE_SKIN[1];
  return `<circle cx="52" cy="102" r="9" fill="${skin}"/><circle cx="148" cy="102" r="9" fill="${skin}"/><circle cx="100" cy="94" r="48" fill="${skin}"/><circle cx="76" cy="114" r="7" fill="#ff7a7a" opacity=".35"/><circle cx="124" cy="114" r="7" fill="#ff7a7a" opacity=".35"/>`;
}

// ---------------------------------------------------------------- Tier

const PET_COLOR: Readonly<Record<string, string>> = { fuchs: '#e8823a', baer: '#8a5a3b', hase: '#d8cfc4', katze: '#8f969e' };
/** Kopf des Tiers: Mitte 214/196, Radius 22 – Zubehör des Kindes wird mit diesem Faktor daraufgesetzt. */
const PET_SCALE = 0.46;
const PET_TRANSFORM = `translate(${(214 - 100 * PET_SCALE).toFixed(2)} ${(196 - 94 * PET_SCALE).toFixed(2)}) scale(${PET_SCALE})`;

function petEars(kind: string, fur: string): string {
  switch (kind) {
    case 'fuchs':
      return `<path d="M196,190 L194,166 L210,180Z M232,190 L234,166 L218,180Z" fill="${fur}"/><path d="M197,186 L196,172 L205,181Z M231,186 L232,172 L223,181Z" fill="${INK}" opacity=".5"/>`;
    case 'baer':
      return `<circle cx="197" cy="180" r="8" fill="${fur}"/><circle cx="231" cy="180" r="8" fill="${fur}"/><circle cx="197" cy="180" r="4" fill="${LIGHT}"/><circle cx="231" cy="180" r="4" fill="${LIGHT}"/>`;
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
}

const boneGroup = (who: 'person' | 'pet', name: FigureBone, inner: string): string => {
  const pivot = FIGURE_PIVOTS[who][name];
  const origin = pivot ? ` style="transform-box:view-box;transform-origin:${pivot[0]}px ${pivot[1]}px"` : '';
  return `<g data-who="${who}" data-bone="${name}"${origin}>${inner}</g>`;
};

/** Der Inhalt eines `<svg>` (ohne das Element selbst); Ausschnitt über `FIGURE_VIEWS`. */
export function figureSvg(spec: FigureSpec, options: FigureSvgOptions = {}): string {
  let out = '';
  if (options.person !== false) {
    const body =
      `<ellipse cx="100" cy="252" rx="56" ry="8" fill="rgba(0,0,0,.18)"/>` +
      extraBack(spec) +
      boneGroup('person', 'head', hairBack(spec)) +
      boneGroup('person', 'legL', leg(spec, 87, 'L')) +
      boneGroup('person', 'legR', leg(spec, 113, 'R')) +
      hips(spec) +
      boneGroup('person', 'armL', arm(spec, 61)) +
      boneGroup('person', 'armR', arm(spec, 139)) +
      torso(spec) +
      neck(spec.extra) +
      boneGroup('person', 'head', head(spec) + eyes(spec) + mouth(spec) + hairFront(spec) + glasses(spec.glasses) + hat(spec.hat));
    out += boneGroup('person', 'body', body);
  }
  if (options.pet !== false) out += pet(spec, boneGroup);
  return out;
}

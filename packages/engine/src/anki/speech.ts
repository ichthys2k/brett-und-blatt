/*
 * Sprechtext für den Vorleser (#1432): macht aus Lernstoff mit Formeln (`\(…\)`), Ziffern, Rechenzeichen, Geld, Uhrzeiten und Einheiten
 * einen deutschen Text, den eine Sprachsynthese ohne eigenes Mathe-Wissen richtig vorliest: `\frac{3}{4}` → „drei Viertel“,
 * `3,25 €` → „drei Euro fünfundzwanzig“, `6 · _ = 48` → „sechs mal Lücke ist gleich achtundvierzig“.
 * Der Sprechtext ist zugleich der Schlüssel der vorab erzeugten Audiodateien: gleiche Ausgabe heißt gleiche Datei.
 */

import { replaceClozes } from './clozeParse';
import { hasMath, splitMath, texToPlain } from './math';
import { tryParseUnit, type UnitFactor } from '../math/units';

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** Zahl unter 1000 als Wort; `one` ist die Form der Eins am Ende („eins“ allein, „ein“ vor „tausend“). */
function below1000(n: number, one: string): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  let out = h ? (h === 1 ? 'hundert' : ONES[h]! + 'hundert') : '';
  if (r === 1) out += h ? 'eins' : one;
  else if (r < 20) out += r ? ONES[r]! : '';
  else {
    const t = Math.floor(r / 10);
    const o = r % 10;
    out += (o ? (o === 1 ? 'ein' : ONES[o]!) + 'und' : '') + TENS[t]!;
  }
  return out;
}

/**
 * Ganze Zahl als deutsches Zahlwort (bis unter einer Billion): 1 → „eins“, 21 → „einundzwanzig“, 100 → „hundert“,
 * 340085 → „dreihundertvierzigtausendfünfundachtzig“, 2000000 → „zwei Millionen“. Mit `article` steht die Eins als „ein“ (vor einem Hauptwort).
 */
export function numberToWords(value: number, article: 'ein' | 'eine' | null = null): string {
  if (!Number.isFinite(value)) return String(value);
  if (value < 0) return `minus ${numberToWords(-value, article)}`;
  const n = Math.floor(value);
  if (n === 0) return 'null';
  if (n >= 1e12) return String(n).split('').map((d) => ONES[+d]).join(' ');
  const billions = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const thousands = Math.floor((n % 1e6) / 1e3);
  const rest = n % 1e3;
  const parts: string[] = [];
  if (billions) parts.push(billions === 1 ? 'eine Milliarde' : `${below1000(billions, 'eins')} Milliarden`);
  if (millions) parts.push(millions === 1 ? 'eine Million' : `${below1000(millions, 'eins')} Millionen`);
  let tail = '';
  if (thousands) tail += thousands === 1 ? 'tausend' : below1000(thousands, 'ein') + 'tausend';
  // Ein kleiner Rest hinter „tausend“ bekommt ein „und“: „dreihundertvierzigtausend und fünfundachtzig“. In der Hörkontrolle (#1432)
  // sprach die Stimme so die Zahl in drei von drei Fällen richtig, zusammengeschrieben nur in zwei.
  if (rest && n >= 1000 && rest < 100) tail += ' und ';
  if (rest) {
    const word = below1000(rest, article ?? 'eins');
    // Steht vor dem Rest schon „tausend“ oder „Million“, fehlt sonst das „ein“ vor „hundert“:
    // „tausendhundertzwei“ statt „tausendeinhundertzwei“ (#1507). Allein bleibt „hundertzwei“ wie gewohnt.
    const compound = (thousands > 0 || parts.length > 0) && rest >= 100 && rest < 200;
    tail += compound ? `ein${word}` : word;
  }
  if (tail) parts.push(tail);
  return parts.join(' ');
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Nenner als Bruchwort: 2 → „Halb“, 3 → „Drittel“, 4 → „Viertel“, 7 → „Siebtel“, 20 → „Zwanzigstel“, 100 → „Hundertstel“. */
function denominatorWord(den: number): string {
  if (den === 3) return 'Drittel';
  if (den === 7) return 'Siebtel';
  if (den === 8) return 'Achtel';
  const word = numberToWords(den);
  return capital(word + (den < 20 ? 'tel' : 'stel'));
}

/** Bruch aus ganzen Zahlen: 1/2 → „ein Halb“, 3/2 → „drei Halbe“, 3/4 → „drei Viertel“, 1/5 → „ein Fünftel“. */
export function fractionToWords(num: number, den: number): string {
  const neg = num < 0 !== den < 0 && num !== 0;
  const a = Math.abs(num);
  const b = Math.abs(den);
  const sign = neg ? 'minus ' : '';
  if (b === 1) return sign + numberToWords(a);
  const count = a === 1 ? 'ein' : numberToWords(a);
  if (b === 2) return sign + count + (a === 1 ? ' Halb' : ' Halbe');
  return `${sign}${count} ${denominatorWord(b)}`;
}

/** Ordnungszahl: 1 → „erste“, 3 → „dritte“, 7 → „siebte“, 20 → „zwanzigste“; `ending` ist „e“ oder „en“. */
export function ordinalToWords(n: number, ending: 'e' | 'en' = 'e'): string {
  const special: Record<number, string> = { 1: 'erst', 3: 'dritt', 7: 'siebt', 8: 'acht' };
  const stem = special[n] ?? (n < 20 ? numberToWords(n) + 't' : numberToWords(n) + 'st');
  return stem + ending;
}

/** Ziffern einzeln (Nachkommastellen, Periode): „25“ → „zwei fünf“. */
const digits = (s: string): string => s.split('').map((d) => ONES[+d]).join(' ');

/** Dezimalzahl mit Komma: „3,25“ → „drei Komma zwei fünf“. */
export function decimalToWords(text: string): string {
  const [int, frac] = text.split(',');
  return frac ? `${numberToWords(Number(int))} Komma ${digits(frac)}` : numberToWords(Number(int));
}

// Marken zwischen Formel- und Textschritt (Zeichen aus dem privaten Bereich, kommen im Lernstoff nicht vor)
const F_OPEN = '\uE000';
const F_SEP = '\uE001';
const F_CLOSE = '\uE002';
const PERIOD = '\uE003';
// Gesprochene Klammern: werden erst am Ende zu „, Klammer auf, …, Klammer zu,“ (die Kommas geben der Stimme eine kurze Pause)
const K_OPEN = '\uE004';
const K_CLOSE = '\uE005';

const INT = /^[−-]?\d+$/;
const toInt = (s: string): number => Number(s.replace('−', '-'));

// Ziffer direkt vor einem einzelnen Buchstaben („2t“, „0,5t“) ist ein Produkt, keine Einheit: die Marke verhindert „zwei Tonnen“
const VAR_SEP = '\uE006';
/** Eine `{…}`-Gruppe mit höchstens einer Verschachtelung, ein Befehl oder ein einzelnes Zeichen (Grenzen von Integral und Limes). */
const ARG = String.raw`(\{(?:[^{}]|\{[^{}]*\})*\}|\\[a-zA-Z]+|[^\s{\\])`;
const VEC_END = String.raw`(?:\\(?:vec|overrightarrow)\s*\{[^{}]*\}|\\end\{[bpvBV]?matrix\})`;
const inText = (s: string): string => `\\text{ ${s} }`;
const unbrace = (a: string): string => (a.startsWith('{') ? a.slice(1, -1) : a);

/** Betragsstriche: öffnend nach Anfang, Operator oder Klammer, schließend vor Ende, Operator oder Klammer – Koordinaten wie `A(1|b|3)` bleiben. */
const ABS_BAR = new RegExp(
  String.raw`(?<=(?:^|[(=+\-−·<>≤≥,{\[]|\\cdot|\\[lg]eq?|\\pm)\s*)\|([^|]+?)\|(?=\s*(?:$|[)=+\-−·<>≤≥,.;^\]}]|\\cdot|\\[lg]eq?|\\pm|\\text|\\,|\\quad))`,
  'gu',
);

/** Vorbereitung der Formel: Gradzeichen, Betragsstriche, Integrale, Grenzwerte, Mengen, Striche und Indizes. */
const speechTexPrepare = (tex: string): string => {
  let t = tex
    .replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°')
    .replace(/\\(?:left|right)\s*\||\\[lr]vert/g, '|')
    .replace(/(?<![\p{L}\d|])\|\s*(\\vec\s*\{[^{}|]*\}|\p{L})\s*\|(?![\p{L}\d|])/gu, '\\text{ Betrag von }$1')
    .replace(ABS_BAR, (_m, inner: string) => `\\text{ Betrag von }${inner.trim()}\\text{ , }`);

  // Integral mit und ohne Grenzen, „dx“ als „d x“
  const hasInt = /\\int(?![a-zA-Z])/.test(t);
  t = t
    .replace(new RegExp(String.raw`\\int\s*_\s*${ARG}\s*\^\s*${ARG}`, 'g'), (_m, a: string, b: string) => `${inText('Integral von')}{${unbrace(a)}}${inText('bis')}{${unbrace(b)}} `)
    .replace(/\\int(?![a-zA-Z])/g, inText('Integral'));
  if (hasInt) t = t.replace(/(?:\\,|\\;|\s)\s*d([a-zA-Z])(?![a-zA-Z])/g, (_m, v: string) => ` ${inText('d')}${v}`);
  // Grenzwert: „lim_{x→∞}“ → „Limes für x gegen unendlich“
  t = t.replace(new RegExp(String.raw`\\lim\s*_\s*${ARG}`, 'g'), (_m, a: string) => `${inText('Limes für')}{${unbrace(a).replace(/\\(?:to|rightarrow)\b/g, inText('gegen'))}} `);
  t = t
    .replace(/\\(?:to|rightarrow)(?=\s*[-−]?\s*\\infty)/g, inText('gegen'))
    .replace(/[-−]\s*\\infty\b/g, inText('minus unendlich'))
    .replace(/\\infty\b/g, inText('unendlich'));

  // Zahlbereiche, Mengen, Verknüpfungen
  t = t
    .replace(/\\mathbb\s*\{\s*([RNZQC])\s*\}/g, (_m, c: string) => inText({ R: 'die reellen Zahlen', N: 'die natürlichen Zahlen', Z: 'die ganzen Zahlen', Q: 'die rationalen Zahlen', C: 'die komplexen Zahlen' }[c]!))
    .replace(/\\setminus\b/g, inText('ohne'))
    .replace(/\\cap\b/g, inText('geschnitten mit'))
    .replace(/\\cup\b/g, inText('vereinigt mit'));
  // „\mid“: in Mengenschreibweise „mit“, in P(A \mid B) „unter der Bedingung“
  for (let prev = ''; prev !== t; ) {
    prev = t;
    t = t.replace(/(\\\{[^{}]*?)\\mid\b/, `$1${inText('mit')}`).replace(/(\([^()]*?)\\mid\b/, `$1${inText('unter der Bedingung')}`);
  }
  // Skalarprodukt „a ∘ b“ und Vektorprodukt „a × b“
  t = t.replace(new RegExp(String.raw`(${VEC_END})\s*\\circ\s*`, 'g'), `$1${inText('mal')}`);
  t = t.replace(/\\times\b/g, (m, offset: number, whole: string) => {
    const before = whole.slice(0, offset).trimEnd().slice(-1);
    const after = whole.slice(offset + m.length).trimStart()[0] ?? '';
    return /[\d,]/.test(before) || /\d/.test(after) ? m : inText('Kreuz');
  });

  // Winkelfunktionen: „cos φ“ statt „cosφ“
  t = t.replace(/\\(sin|cos|tan)(?![a-zA-Z])/g, (_m, f: string) => inText({ sin: 'Sinus', cos: 'Kosinus', tan: 'Tangens' }[f]!));

  // Ableitungsstrich: „f'(x)“ → „f Strich von x“, „f''“ → „f zwei Strich“, „u'v“ → „u Strich v“
  const strich = (n: number): string => (n === 1 ? 'Strich' : `${numberToWords(n)} Strich`);
  t = t.replace(/(\p{L})\s*\^\s*\{?\s*\\prime\s*\}?/gu, `$1'`);
  t = t.replace(/(\p{L})((?:'|′){1,3})(?:\(([^()+·*/=<>]*)\))?/gu, (_m, l: string, marks: string, arg: string | undefined) =>
    `${l}${inText(strich(marks.length) + (arg !== undefined ? ' von' : ''))}${arg ?? ''} `,
  );

  t = t.replace(/\)\s*((?:'|′){1,3})/g, (_m, marks: string) => `)${inText(strich(marks.length))}`);

  // Indizes aus Buchstaben und Wörtern („P_A(B)“ → „P A von B“); Indexziffern bleiben als Tiefzahl
  t = t.replace(new RegExp(String.raw`_\s*${ARG}(?:\s*\(([^()]*)\))?`, 'g'), (m, a: string, arg: string | undefined) => {
    const inner = unbrace(a).trim();
    if (/^\d+$/.test(inner)) return m;
    const von = arg !== undefined ? `${inText('von')}${arg} ` : '';
    return ` ${/^[\d,\s]+$/.test(inner) ? inner.replace(/[,\s]+/g, ' ') : inner} ${von}`;
  });

  // „2t“ ist ein Produkt, keine Einheit
  return t.replace(/(\d)(?=[a-zA-Z](?![a-zA-Z]))/g, `$1${VAR_SEP}`);
};

/** Formel → Text mit Bruch- und Periodenmarken; der Textschritt spricht dann alles zusammen. */
const texToSpeechPlain = (tex: string): string =>
  texToPlain(speechTexPrepare(tex), {
    vector: (cells) => ` Vektor ${cells.join(', ')} `,
    vec: (inner) => (inner === '0' ? ' Nullvektor ' : ` Vektor ${/^[A-Z]{2,}$/.test(inner) ? inner.split('').join(' ') : inner} `),
    frac: (num, den, mixed) => (mixed ? ' und ' : '') + F_OPEN + num.trim() + F_SEP + den.trim() + F_CLOSE,
    overline: (inner, before) => (/[\d,]$/.test(before) && /^\d+$/.test(inner) ? PERIOD + inner : ` Strecke ${inner.split('').join(' ')} `),
  }).replace(/(?<=[\p{L}\d)\s])-(?=[\p{L}\d(\s])/gu, '−');

interface Unit {
  one: string;
  many: string;
  article: 'ein' | 'eine';
}
const unit = (one: string, many = one, article: 'ein' | 'eine' = 'ein'): Unit => ({ one, many, article });
const UNITS: Record<string, Unit> = {
  km: unit('Kilometer'), m: unit('Meter'), dm: unit('Dezimeter'), cm: unit('Zentimeter'), mm: unit('Millimeter'),
  'km²': unit('Quadratkilometer'), 'm²': unit('Quadratmeter'), 'dm²': unit('Quadratdezimeter'), 'cm²': unit('Quadratzentimeter'), 'mm²': unit('Quadratmillimeter'),
  'm³': unit('Kubikmeter'), 'dm³': unit('Kubikdezimeter'), 'cm³': unit('Kubikzentimeter'), 'mm³': unit('Kubikmillimeter'),
  ha: unit('Hektar'), t: unit('Tonne', 'Tonnen', 'eine'), kg: unit('Kilogramm'), g: unit('Gramm'), mg: unit('Milligramm'),
  l: unit('Liter'), ml: unit('Milliliter'), hl: unit('Hektoliter'), cl: unit('Zentiliter'),
  h: unit('Stunde', 'Stunden', 'eine'), min: unit('Minute', 'Minuten', 'eine'), s: unit('Sekunde', 'Sekunden', 'eine'),
  '€': unit('Euro'), ct: unit('Cent'), '%': unit('Prozent'), '‰': unit('Promille'), '°': unit('Grad'), '°C': unit('Grad Celsius'),
};
const UNIT_RE = Object.keys(UNITS)
  .sort((a, b) => b.length - a.length)
  .map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
/** Sächliche Einheiten: „ein halbes Kilogramm“ statt „ein halber Kilogramm“. */
const NEUTER_UNITS = new Set(['kg', 'g', 'mg']);

/** Zahl (ganz oder mit Komma) mit Einheit: „1 m“ → „ein Meter“, „2,5 kg“ → „zwei Komma fünf Kilogramm“, „1 h“ → „eine Stunde“. */
function amount(num: string, u: Unit): string {
  if (num.includes(',')) return `${decimalToWords(num)} ${u.many}`;
  const n = Number(num);
  return n === 1 ? `${u.article} ${u.one}` : `${numberToWords(n)} ${u.many}`;
}

/** Geldbetrag: „3,25“ → „drei Euro fünfundzwanzig“, „0,50“ → „fünfzig Cent“, „4,00“ → „vier Euro“, „1,05“ → „ein Euro fünf“. */
function money(euro: number, cent: number): string {
  if (!euro) return cent === 1 ? 'ein Cent' : `${numberToWords(cent)} Cent`;
  const e = euro === 1 ? 'ein Euro' : `${numberToWords(euro)} Euro`;
  return cent ? `${e} ${numberToWords(cent)}` : e;
}


// ---------------------------------------------------------------- Physik-Einheiten (#1857)

/** Gesprochene Namen der Physik-Einheiten: Einzahl, Mehrzahl. */
const PHYSICS_UNITS: Record<string, readonly [string, string]> = {
  m: ['Meter', 'Meter'], g: ['Gramm', 'Gramm'], s: ['Sekunde', 'Sekunden'], A: ['Ampere', 'Ampere'], K: ['Kelvin', 'Kelvin'], mol: ['Mol', 'Mol'], cd: ['Candela', 'Candela'],
  N: ['Newton', 'Newton'], J: ['Joule', 'Joule'], W: ['Watt', 'Watt'], Pa: ['Pascal', 'Pascal'], Hz: ['Hertz', 'Hertz'], V: ['Volt', 'Volt'], Ω: ['Ohm', 'Ohm'],
  C: ['Coulomb', 'Coulomb'], F: ['Farad', 'Farad'], T: ['Tesla', 'Tesla'], H: ['Henry', 'Henry'], Wh: ['Wattstunde', 'Wattstunden'], bar: ['Bar', 'Bar'],
  l: ['Liter', 'Liter'], t: ['Tonne', 'Tonnen'], min: ['Minute', 'Minuten'], h: ['Stunde', 'Stunden'], d: ['Tag', 'Tage'], '°C': ['Grad Celsius', 'Grad Celsius'],
};
const PHYSICS_PREFIXES: Record<string, string> = { p: 'Piko', n: 'Nano', µ: 'Mikro', m: 'Milli', c: 'Zenti', d: 'Dezi', k: 'Kilo', M: 'Mega', G: 'Giga' };
/** Nur diese Zeichen sind Physik und nicht schon Längen, Gewichte usw. (`UNITS`): sie dürfen auch allein hinter einer Zahl stehen. */
const PHYSICS_ONLY = /^(?:[pnµmckMG]?(?:N|J|W|Pa|Hz|V|Ω|A|C|F|T|H|Wh|bar|mol|cd)|K|°C|Ohm)$/;

function spokenFactor(f: UnitFactor, plural: boolean, exponent: number): string {
  const [one, many] = PHYSICS_UNITS[f.symbol]!;
  const name = plural ? many : one;
  const base = f.prefix ? PHYSICS_PREFIXES[f.prefix]! + name.charAt(0).toLowerCase() + name.slice(1) : name;
  if (exponent === 2) return `Quadrat${base.charAt(0).toLowerCase()}${base.slice(1)}`;
  if (exponent === 3) return `Kubik${base.charAt(0).toLowerCase()}${base.slice(1)}`;
  return exponent === 1 ? base : `${base} hoch ${numberToWords(exponent)}`;
}

/** Spricht eine Einheit mit Zahl: „12 m/s“ → „zwölf Meter pro Sekunde“, „4,2 kJ/(kg·K)“ → „vier Komma zwei Kilojoule pro Kilogramm und Kelvin“. */
function speakPhysicsAmount(num: string, factors: readonly UnitFactor[]): string {
  const up = factors.filter((f) => f.exp > 0);
  const down = factors.filter((f) => f.exp < 0);
  const one = !num.includes(',') && Number(num) === 1;
  const top = up.map((f, i) => spokenFactor(f, !one && i === 0, f.exp)).join(' ');
  const bottom = down.map((f) => spokenFactor(f, false, -f.exp));
  const amountText = num.includes(',') ? decimalToWords(num) : numberToWords(Number(num), one ? 'ein' : null);
  if (!up.length) return `${amountText} pro ${bottom.join(' und ')}`;
  return `${amountText} ${top}${bottom.length ? ` pro ${bottom.join(' und ')}` : ''}`;
}

/** Ein möglicher Einheitentext hinter einer Zahl: Zeichen, Hochzahlen, „/“, „·“ und Klammern. */
const UNIT_EXPR = String.raw`(?:[A-Za-zµΩ°]+(?:[²³⁻¹⁰⁴⁵⁶⁷⁸⁹]+|\^\(?-?\d+\)?)?|\()(?:[A-Za-zµΩ°²³⁻¹⁰⁴⁵⁶⁷⁸⁹()^\d·*/-]*[A-Za-zµΩ°²³¹⁰⁴⁵⁶⁷⁸⁹\d)])?`;

const GREEK: Record<string, string> = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', Δ: 'Delta', ε: 'epsilon', θ: 'theta', λ: 'lambda', μ: 'mü', ρ: 'rho', σ: 'sigma', φ: 'phi', ω: 'omega' };
const SUPER: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ⁿ': 'n' };
const OPERATOR = /[+−·×:=<>≤≥≠≈]|(?<=\s)-(?=\s)/;

/** Spricht Klartext (Formeln schon als Marken). */
function speakPlain(input: string, context: string): string {
  let t = input
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    // Lückentext-Markup von Anki: {{c1::Antwort::Hinweis}} → Antwort
    .replace(/[\s\S]+/, (x) => replaceClozes(x, (c) => c.answer))
    .replace(/<=/g, '≤')
    .replace(/>=/g, '≥')
    // Abkürzungen ausschreiben; sonst liest die Stimme „z. B.“ als „zehn B.“
    .replace(/\bz\.\s*B\.?/gi, ' zum Beispiel ')
    .replace(/\bd\.\s*h\.?/gi, ' das heißt ')
    // Jahre: „753 v. Chr.“ → „753 vor Christus“, „im 5. Jh.“ → „im 5. Jahrhundert“; 1100 bis 1999 vor der Angabe als „zwölfhundert…“
    .replace(/(?<![\d.,−-])(1[1-9])(\d{2})(?=\s*[vn]\.\s*Chr\b)/g, (_m, h: string, r: string) => `${numberToWords(+h)}hundert${+r ? numberToWords(+r) : ''}`)
    .replace(/\bv\.\s*Chr\b\.?/g, 'vor Christus')
    .replace(/\bn\.\s*Chr\b\.?/g, 'nach Christus')
    .replace(/\bJh\./g, 'Jahrhundert')
    .replace(/\bbzw\.?/gi, ' beziehungsweise ')
    .replace(/\busw\.?/gi, ' und so weiter ')
    .replace(/\bca\./gi, ' circa ')
    .replace(/\bNr\./gi, ' Nummer ')
    .replace(/\bvgl\./gi, ' vergleiche ')
    .replace(/\bevtl\./gi, ' eventuell ')
    .replace(/\bggf\./gi, ' gegebenenfalls ')
    .replace(/\binkl\./gi, ' inklusive ')
    // Bruchzeichen aus dem Inhalt (statt „½“ liest die Stimme sonst „eilt“ o. Ä.)
    .replace(/½/g, ' ein Halb ')
    .replace(/⅓/g, ' ein Drittel ')
    .replace(/⅔/g, ' zwei Drittel ')
    .replace(/¼/g, ' ein Viertel ')
    .replace(/¾/g, ' drei Viertel ')
    .replace(/⅕/g, ' ein Fünftel ')
    .replace(/⅖/g, ' zwei Fünftel ')
    .replace(/⅗/g, ' drei Fünftel ')
    .replace(/⅘/g, ' vier Fünftel ')
    .replace(/⅙/g, ' ein Sechstel ')
    .replace(/⅚/g, ' fünf Sechstel ')
    .replace(/⅐/g, ' ein Siebtel ')
    .replace(/⅛/g, ' ein Achtel ')
    .replace(/⅜/g, ' drei Achtel ')
    .replace(/⅝/g, ' fünf Achtel ')
    .replace(/⅞/g, ' sieben Achtel ')
    .replace(/⅑/g, ' ein Neuntel ')
    .replace(/⅒/g, ' ein Zehntel ')
    // Tausendergruppen „1 000 000“, „340 085“, „1 102,50“ zusammenziehen
    .replace(/(?<![\d,])\d{1,3}(?: \d{3})+(?!\d)/g, (m) => m.replace(/ /g, ''))
    // „^2“ aus Klartext-Formeln und hochgestellte Ziffern einheitlich
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ]+/g, (m) => '^' + [...m].map((c) => SUPER[c]).join(''));

  // Brüche aus Formeln
  t = t.replace(new RegExp(`${F_OPEN}([^${F_OPEN}${F_CLOSE}]*)${F_SEP}([^${F_OPEN}${F_CLOSE}]*)${F_CLOSE}`, 'g'), (_m, num: string, den: string) =>
    INT.test(num) && INT.test(den) ? ` ${fractionToWords(toInt(num), toInt(den))} ` : ` ${speakPlain(num, context)}, geteilt durch ${speakPlain(den, context)}, `,
  );
  // Bruch vor Einheit: „ein Halb l“ → „ein halber Liter“, „drei Viertel kg“ → „drei Viertel Kilogramm“
  t = t.replace(new RegExp(`\\b(\\d+)\\s+ein Halb\\s+(${UNIT_RE})(?![\\p{L}\\d²³^])`, 'gu'), (_m, n: string, u: string) => {
    const un = UNITS[u]!;
    return `${+n === 1 ? 'eineinhalb' : `${numberToWords(+n)}einhalb`} ${un.many}`;
  });
  t = t.replace(new RegExp(`\\b(ein Halb|\\p{L}+ (?:Halbe|\\p{Lu}\\p{Ll}*tel))\\s+(${UNIT_RE})(?![\\p{L}\\d²³^])`, 'gu'), (_m, frac: string, u: string) => {
    const un = UNITS[u]!;
    if (frac === 'ein Halb') {
      // „ein halbes Kilogramm“ (sächlich), aber „ein halber Liter“ und „eine halbe Stunde“
      const half = NEUTER_UNITS.has(u) ? 'ein halbes' : un.article === 'eine' ? 'eine halbe' : 'ein halber';
      return `${half} ${un.one}`;
    }
    return `${frac} ${frac.startsWith('ein ') ? un.one : un.many}`;
  });
  // Brüche im Klartext „3/4“ (nicht Datum oder Pfad)
  t = t.replace(/(?<![\d/.^])(\d+)\/(\d+)(?![\d/])/g, (_m, a: string, b: string) => ` ${fractionToWords(+a, +b)} `);

  // Uhrzeiten
  t = t.replace(/(?<![\d,])(\d{1,2}):(\d{2})\s*Uhr\b/g, (_m, h: string, m: string) => `${+h === 1 ? 'ein' : numberToWords(+h)} Uhr${+m ? ' ' + numberToWords(+m) : ''}`);
  t = t.replace(/(?<![\d,:])(\d{1,2})(?=\s*Uhr\b)/g, (_m, h: string) => (+h === 1 ? 'ein' : numberToWords(+h)));

  // Ordnungszahlen nach Artikel oder Präposition: „die 3. Spalte“ → „die dritte Spalte“, „im 2. Jahr“ → „im zweiten Jahr“
  t = t.replace(/\b([Dd]er|[Dd]ie|[Dd]as|[Dd]em|[Dd]en|[Dd]es|[Ii]m|[Aa]m|[Zz]um|[Zz]ur|[Vv]om|[Bb]eim|[Ii]ns|[Jj]ede|[Jj]eder|[Jj]edes|[Jj]eden|[Jj]edem)\s+(\d+)\.\s+(?=\p{L})/gu, (_m, art: string, n: string) => `${art} ${ordinalToWords(+n, /^(der|die|das|jede|jeder|jedes)$/i.test(art) ? 'e' : 'en')} `);
  // Mengen und Teilermengen: „T(12) = {1, 2, …}“ → „T von zwölf ist gleich die Menge eins, zwei, …“
  t = t
    .replace(/\\?\{\s*/g, ' die Menge ')
    .replace(/\s*\\?\}/g, ' ')
    .replace(/\b([TV])\((\d+)\)/g, '$1 von $2')
    .replace(/ℕ/g, ' die natürlichen Zahlen ')
    .replace(/ℤ/g, ' die ganzen Zahlen ')
    .replace(/ℚ/g, ' die rationalen Zahlen ');
  // Koordinaten „A(1|3)“
  t = t.replace(/(Punkt\s*)?(\p{Lu}?)\s*\((−?-?\d+(?:,\d+)?)\s*\|\s*(−?-?\d+(?:,\d+)?)\)/gu, (_m, punkt: string | undefined, name: string, x: string, y: string) => ` ${punkt ?? ''}${name || (punkt ? '' : 'Punkt')} mit x ${x} und y ${y} `);
  // Quadranten „II“
  if (/Quadrant/i.test(context)) t = t.replace(/(?<![\p{L}])(IV|III|II|I)(?![\p{L}])/gu, (q) => ` ${numberToWords({ I: 1, II: 2, III: 3, IV: 4 }[q]!)} `);
  // Zusammensetzungen „2-€-Münze“, „50-ct-Münze“
  t = t.replace(/(?<![\d,])(\d+)-(€|ct)-/g, (_m, n: string, u: string) => `${capital(numberToWords(+n))}-${u === '€' ? 'Euro' : 'Cent'}-`);
  // Planquadrate und Bezeichner „C4“, „DIN-A4“, „Ü1“
  t = t.replace(/(?<![\p{L}\d])(\p{Lu})(\d{1,2})(?![\p{L}\d,])/gu, (_m, l: string, n: string) => `${l} ${numberToWords(+n)}`);

  // Geld mit Komma
  t = t.replace(/(?<![\d,])(\d+),(\d{2})\s*€/g, (_m, e: string, c: string) => money(+e, +c));
  // Verhältnis und Maßstab: „1 : 4“ → „eins zu vier“
  if (/Verhältnis|Maßstab/i.test(context)) t = t.replace(/(?<![\d,])(\d+)\s*:\s*(\d+)(?!\d|,\d)/g, (_m, a: string, b: string) => `${numberToWords(+a)} zu ${numberToWords(+b)}`);
  // Physik-Einheiten (#1857): „12 m/s“ → „zwölf Meter pro Sekunde“, „4,2 kJ/(kg·K)“, „230 V“, „50 Hz“; nur Zusammensetzungen und Einheiten, die `UNITS` nicht kennt
  t = t.replace(new RegExp(`(?<![\\d,^]|\\^-)(\\d+(?:,\\d+)?)\\s*(${UNIT_EXPR})(?![\\p{L}\\d])`, 'gu'), (m, n: string, expr: string) => {
    const unitText = expr.replace(/[.,;:!?]$/, '');
    const parsed = tryParseUnit(unitText);
    if (!parsed || parsed.factors.some((f) => !PHYSICS_UNITS[f.symbol])) return m;
    const composite = parsed.factors.length > 1 || parsed.factors.some((f) => f.exp !== 1);
    if (!composite && !PHYSICS_ONLY.test(unitText)) return m;
    return ` ${speakPhysicsAmount(n, parsed.factors)} `;
  });
  // Zahl mit Einheit (auch „cm^2“)
  t = t.replace(/(?<![\d,])(\d+(?:,\d+)?)\s*(km|dm|cm|mm|m)\^([23])(?![\p{L}\d])/gu, (_m, n: string, u: string, p: string) => `${n} ${u}${p === '2' ? '²' : '³'}`);
  t = t.replace(new RegExp(`(?<![\\d,^]|\\^-)(\\d+(?:,\\d+)?)\\s*(${UNIT_RE})(?![\\p{L}\\d²³])`, 'gu'), (_m, n: string, u: string) => amount(n, UNITS[u]!));
  // Einheit ohne Zahl nach „in“ („Wie viel Draht braucht man (in cm)?“)
  t = t.replace(/(?<![\p{L}\d])(km|dm|cm|mm|m)\^([23])(?![\d\p{L}])/gu, (_m, u: string, p: string) => UNITS[u + (p === '2' ? '²' : '³')]!.many);
  t = t.replace(new RegExp(`(?<=\\b(?:in|viele?|welche|Einheit)\\s)(${UNIT_RE})(?![\\p{L}\\d²³^])`, 'gu'), (u) => UNITS[u]!.many);
  // Einheit ohne Zahl davor (z. B. in „Wie viel cm²?“)
  t = t.replace(/(?<![\p{L}\d])(km|dm|cm|mm|m)([²³])(?![\p{L}\d])/gu, (m) => UNITS[m]?.many ?? m);

  // Hochzahl als Klammerausdruck („a^(m + n)“) oder negative Variable („a^-n“)
  t = t.replace(/\^\(((?:[^()]|\([^()]*\))*)\)/g, (m, inner: string) => (/^-?\d+$/.test(inner.trim()) ? m : ` hoch ${inner.replace(/^-/, 'minus ')} `));
  t = t.replace(/\^-([a-zA-Z])(?![\p{L}])/gu, (_m, v: string) => ` hoch minus ${v} `);
  // Potenzen
  t = t.replace(/\^(?:\((-?\d+)\)|(-?\d+))/g, (_m, p1: string | undefined, p2: string | undefined) => ` hoch ${numberToWords(toInt(p1 ?? p2!))} `);
  // Hochzahl als Buchstabe (2^x, a^n)
  t = t.replace(/\^\s*([a-zA-Z]{1,3})(?![\p{L}])/gu, (_m, v: string) => ` hoch ${v} `);

  // Klammern nur, wenn darin gerechnet wird
  t = t.replace(/\(([^()]*)\)/g, (m, inner: string) => (OPERATOR.test(inner) && /[\d\p{L}]/u.test(inner) && !/\p{L}{3,}/u.test(inner) ? ` ${K_OPEN} ${inner} ${K_CLOSE} ` : m));

  // Lücken und Platzhalter
  t = t.replace(/_+|□|\[\s*\]/g, ' Lücke ');

  // Satzdoppelpunkt nach einer Klammer ist kein Geteilt-Zeichen (#1507): „… (einmal bei jedem Teilkörper): O = O₁ + O₂“
  // wurde sonst „… geteilt durch O ist gleich …“. Nach einer Rechnung wie „(180° − 40°) : 2“ bleibt es Geteilt.
  t = t.replace(/\(([^()]*)\)\s*:\s*/gu, (_m, inner: string, offset: number, whole: string) => {
    const after = whole.slice(offset + _m.length);
    const sentence =
      /^\p{L}{2,}/u.test(after) ||
      /^\p{L}\s*=/u.test(after) ||
      (/^\d/.test(after) && /\p{L}/u.test(inner) && !/[+−·×:/=<>]/.test(inner));
    return sentence ? `(${inner}). ` : _m;
  });

  // Rechenzeichen
  t = t
    .replace(/\s*\+\s*/g, ' plus ')
    .replace(/\s*[·×]\s*/g, ' mal ')
    // „÷“ heißt immer geteilt, auch ohne Zahl davor („÷ 2“ auf den Rechenkarten im Drachenei)
    .replace(/\s*÷\s*/g, ' geteilt durch ')
    .replace(/\s*±\s*/g, ' plus minus ')
    .replace(/\s*∓\s*/g, ' minus plus ')
    // Mengen, Zahlbereiche und Grenzwerte
    .replace(/\s*→\s*(?=[−-]?\s*∞)/g, ' gegen ')
    .replace(/[−-]\s*∞/g, ' minus unendlich ')
    .replace(/∞/g, ' unendlich ')
    .replace(/\s*∩\s*/g, ' geschnitten mit ')
    .replace(/\s*∪\s*/g, ' vereinigt mit ')
    .replace(/\s*∖\s*/g, ' ohne ')
    .replace(/\s*∉\s*/g, ' ist kein Element von ')
    .replace(/\s*∈\s*/g, ' ist Element von ')
    .replace(/\s*⊂\s*/g, ' ist Teilmenge von ')
    .replace(/∅/g, ' leere Menge ')
    .replace(/ℝ/g, ' die reellen Zahlen ')
    .replace(/ℂ/g, ' die komplexen Zahlen ')
    .replace(/\s*≈\s*/g, ' ist ungefähr ')
    .replace(/\s*≠\s*/g, ' ist ungleich ')
    .replace(/\s*≤\s*/g, ' ist kleiner oder gleich ')
    .replace(/\s*≥\s*/g, ' ist größer oder gleich ')
    .replace(/\s+<\s+/g, ' ist kleiner als ')
    .replace(/\s+>\s+/g, ' ist größer als ')
    .replace(/\s*=\s*/g, ' ist gleich ')
    .replace(/\s*[→⇒]\s*/g, ', dann ')
    .replace(/\s*∣\s*/g, ' teilt ')
    // Zeichen der Geometrie und Zuordnungen (#1508)
    .replace(/\s*∥\s*/g, ' parallel zu ')
    .replace(/\s*⊥\s*/g, ' senkrecht zu ')
    .replace(/\s*↦\s*/g, ' wird zugeordnet zu ')
    .replace(/\s*≙\s*/g, ' entspricht ')
    .replace(/∠\s*/g, 'Winkel ')
    .replace(/(?<=[\p{L}\d)])\s*\/\s*(?=[\p{L}\d(])/gu, ' geteilt durch ')
    .replace(/√\s*/g, ' Wurzel aus ')
    .replace(/π/g, ' Pi ')
    .replace(/∫/g, ' Integral ')
    .replace(/[αβγδΔεθλμρσφω]/g, (c) => ` ${GREEK[c]} `)
    // Geteilt: Doppelpunkt zwischen Zahlen, Buchstaben, Lücken oder Klammern (nicht am Satzende „Rechne:“)
    .replace(/(?<=(?:^|[^\p{L}])\p{L}|[\d)\uE005]|Lücke)\s*:\s*(?=[\d(\uE004]|Lücke|\p{L}(?!\p{L}))/gu, ' geteilt durch ')
    // Minus: Strich zwischen Leerzeichen, Gedankenstrich-Minus oder vor einer Zahl
    .replace(/\s*−\s*/g, ' minus ')
    .replace(/(?<=(?:^|[^\p{L}])\p{L}|[\d)\uE005]|Lücke)\s+-\s+(?=[\d(\uE004]|Lücke|\p{L}(?!\p{L}))/gu, ' minus ')
    .replace(/(?<![\p{L}\d])-(?=\d)/gu, 'minus ');

  // Dezimalzahlen mit Periode und Komma
  t = t.replace(new RegExp(`(?<![\\d,])(\\d+),(\\d*)${PERIOD}(\\d+)`, 'g'), (_m, i: string, f: string, p: string) => `${numberToWords(+i)} Komma${f ? ' ' + digits(f) : ''} Periode ${digits(p)}`);
  t = t.replace(/(?<!\d|\d,)(\d+),(\d+)(?!\d|,\d)/g, (m) => decimalToWords(m));
  t = t.replace(/(?<![\d\p{L}]),(\d+)/gu, (_m, f: string) => `Komma ${digits(f)}`);

  // Indexziffern und Basisangaben (#1507): „x₁“ → „x eins“, „O₁₂“ → „O eins zwei“;
  // „11001₂“ → „eins eins null null eins zur Basis zwei“ (sonst läse die Stimme „elftausend und eins“).
  const SUB_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
  const basis = (b: string): string => numberToWords(Number([...b].map((c) => SUB_DIGITS.indexOf(c)).join('')));
  // „(10100)₂“: die Klammern um eine reine Zahl tragen nichts bei
  t = t.replace(/\((\d+)\)\s*([₀-₉]+)/g, (_m, n: string, b: string) => ` ${digits(n)} zur Basis ${basis(b)} `);
  t = t.replace(/(?<![\d₀-₉])(\d+)\s*([₀-₉]+)(?![\d₀-₉])/g, (_m, n: string, b: string) => ` ${digits(n)} zur Basis ${basis(b)} `);
  t = t.replace(/(\p{L})\s*([₀-₉]+)/gu, (_m, l: string, b: string) => `${l} ${[...b].map((c) => ONES[SUB_DIGITS.indexOf(c)]!).join(' ')} `);

  // Übrige ganze Zahlen
  t = t.replace(/(?<![\p{L}\d,])(\d+)(?!\d|,\d)/gu, (_m, n: string) => ` ${numberToWords(+n)} `);

  // Zeichen ohne Zahl davor („das Zeichen <“, „Wie viel °C?“, „p %“)
  t = t
    .replace(/°C/g, ' Grad Celsius ')
    .replace(/°/g, ' Grad ')
    .replace(/%/g, ' Prozent ')
    .replace(/‰/g, ' Promille ')
    .replace(/€/g, ' Euro ')
    .replace(/</g, ' kleiner als ')
    .replace(/>/g, ' größer als ')
    .replace(/=/g, ' ist gleich ')
    .replace(/\+/g, ' plus ');

  t = t.replace(/\uE004/g, ', Klammer auf, ').replace(/\uE005/g, ', Klammer zu, ');

  return t
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(new RegExp(VAR_SEP, 'g'), ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/,\s*([,.!?;:])/g, '$1')
    .replace(/,\s*$/g, '')
    .replace(/^,\s*/g, '')
    .replace(/([:.!?;])\s*,/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

/**
 * Lernstoff als Sprechtext (#1432): Formeln, Zahlen, Rechenzeichen, Geld, Uhrzeiten und Einheiten ausgeschrieben.
 * Eingabe ist Klartext wie aus `fieldText`; Formeln stehen als `\(…\)` oder `\[…\]` darin. Steht in einer Notiz ein Feld „Sprechtext“,
 * hat es Vorrang und wird gar nicht erst durch diese Funktion geschickt.
 */
export function mathToSpeech(text: string): string {
  text = replaceClozes(text, (c) => c.answer);
  // Hervorgehobene Stelle eines Satzes (#2006): hört man nicht, deshalb am Ende noch einmal nennen.
  const marked = [...text.matchAll(/【([^】]*)】/g)].map((m) => m[1]);
  if (marked.length) text = `${text.replace(/[【】]/g, '')} Markiert ist: ${marked.join(' … ')}.`;
  const plain = hasMath(text) ? splitMath(text).map((p) => ('tex' in p ? ` ${texToSpeechPlain(p.tex)} ` : p.text)).join('') : text;
  return speakPlain(plain, text);
}

const NUMBER_FRAGMENTS =
  /^(?:null|einen|eine|eins|ein|zwei|drei|vier|fünf|sechs|sech|sieben|sieb|acht|neun|zehn|elf|zwölf|zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|tausend|und)+$/i;

/**
 * Zerlegt einen Sprechtext in Bausteine, für die es einzeln Aufnahmen geben kann: Wörter, und lange Zahlwörter
 * an der Stelle „tausend“ („dreihundertvierzigtausendfünfundachtzig“ → „dreihundertvierzig“, „tausend“,
 * „fünfundachtzig“). Satzzeichen am Rand fallen weg. Die App setzt damit eine Aufgabe zusammen, für die es als
 * Ganzes keine Aufnahme gibt (zufällige große Zahlen), statt auf die Browserstimme auszuweichen.
 */
export function speechBlocks(spoken: string): string[] {
  const out: string[] = [];
  for (const raw of spoken.split(/\s+/)) {
    const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!word) continue;
    const lower = word.toLowerCase();
    if (lower !== 'tausend' && lower.includes('tausend') && NUMBER_FRAGMENTS.test(lower)) {
      for (const piece of lower.split(/(tausend)/)) if (piece) out.push(piece);
    } else out.push(word);
  }
  return out;
}

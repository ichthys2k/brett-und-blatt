/*
 * Elementdaten für die Chemie (#2006): alle 118 Elemente mit Ordnungszahl, Symbol, deutschem Namen, Lage im Periodensystem, Familie, Art,
 * Zustand bei 25 °C, Atommasse, Elektronegativität und Schalenbelegung.
 *
 * Quellen: Symbole, Namen und Atommassen aus Wikidata (CC0, Abruf 21.12.2026), Atommassen auf eine Nachkommastelle gerundet wie im
 * Schul-Periodensystem (Cl 35,5; Cu 63,5; Ar 39,9 wie in den meisten Schulbüchern). Bei Elementen ohne stabile Isotope steht in eckigen
 * Klammern die Massenzahl des langlebigsten bekannten Isotops (`radioactive`). Elektronegativitäten nach Pauling. Lage, Familie, Schalen und
 * Art rechnet der Code aus der Ordnungszahl; `test/chem-elements.test.ts` prüft Summen und Lage.
 */
import { MathError, rat, type Rational } from '../math/rational';

const ROWS = [
  'H Wasserstoff 1.0 2.20|He Helium 4.0|Li Lithium 6.9 0.98|Be Beryllium 9.0 1.57|B Bor 10.8 2.04|C Kohlenstoff 12.0 2.55',
  'N Stickstoff 14.0 3.04|O Sauerstoff 16.0 3.44|F Fluor 19.0 3.98|Ne Neon 20.2|Na Natrium 23.0 0.93|Mg Magnesium 24.3 1.31',
  'Al Aluminium 27.0 1.61|Si Silicium 28.1 1.90|P Phosphor 31.0 2.19|S Schwefel 32.1 2.58|Cl Chlor 35.5 3.16|Ar Argon 39.9',
  'K Kalium 39.1 0.82|Ca Calcium 40.1 1.00|Sc Scandium 45.0 1.36|Ti Titan 47.9 1.54|V Vanadium 50.9 1.63|Cr Chrom 52.0 1.66',
  'Mn Mangan 54.9 1.55|Fe Eisen 55.8 1.83|Co Cobalt 58.9 1.88|Ni Nickel 58.7 1.91|Cu Kupfer 63.5 1.90|Zn Zink 65.4 1.65',
  'Ga Gallium 69.7 1.81|Ge Germanium 72.6 2.01|As Arsen 74.9 2.18|Se Selen 79.0 2.55|Br Brom 79.9 2.96|Kr Krypton 83.8 3.00',
  'Rb Rubidium 85.5 0.82|Sr Strontium 87.6 0.95|Y Yttrium 88.9 1.22|Zr Zirconium 91.2 1.33|Nb Niob 92.9 1.6|Mo Molybdän 96.0 2.16',
  'Tc Technetium [98] 1.9|Ru Ruthenium 101.1 2.2|Rh Rhodium 102.9 2.28|Pd Palladium 106.4 2.20|Ag Silber 107.9 1.93|Cd Cadmium 112.4 1.69',
  'In Indium 114.8 1.78|Sn Zinn 118.7 1.96|Sb Antimon 121.8 2.05|Te Tellur 127.6 2.1|I Iod 126.9 2.66|Xe Xenon 131.3 2.6',
  'Cs Caesium 132.9 0.79|Ba Barium 137.3 0.89|La Lanthan 138.9 1.10|Ce Cer 140.1|Pr Praseodym 140.9|Nd Neodym 144.2',
  'Pm Promethium [145]|Sm Samarium 150.4|Eu Europium 152.0|Gd Gadolinium 157.2|Tb Terbium 158.9|Dy Dysprosium 162.5',
  'Ho Holmium 164.9|Er Erbium 167.3|Tm Thulium 168.9|Yb Ytterbium 173.0|Lu Lutetium 175.0|Hf Hafnium 178.5 1.3',
  'Ta Tantal 180.9 1.5|W Wolfram 183.8 2.36|Re Rhenium 186.2 1.9|Os Osmium 190.2 2.2|Ir Iridium 192.2 2.20|Pt Platin 195.1 2.28',
  'Au Gold 197.0 2.54|Hg Quecksilber 200.6 2.00|Tl Thallium 204.4 1.62|Pb Blei 207.2 2.33|Bi Bismut 209.0 2.02|Po Polonium [209]',
  'At Astat [210]|Rn Radon [222]|Fr Francium [223]|Ra Radium [226] 0.9|Ac Actinium [227]|Th Thorium 232.0',
  'Pa Protactinium 231.0|U Uran 238.0 1.38|Np Neptunium [237]|Pu Plutonium [244]|Am Americium [243]|Cm Curium [247]',
  'Bk Berkelium [247]|Cf Californium [251]|Es Einsteinium [252]|Fm Fermium [257]|Md Mendelevium [258]|No Nobelium [259]',
  'Lr Lawrencium [266]|Rf Rutherfordium [267]|Db Dubnium [268]|Sg Seaborgium [269]|Bh Bohrium [270]|Hs Hassium [271]',
  'Mt Meitnerium [278]|Ds Darmstadtium [281]|Rg Roentgenium [282]|Cn Copernicium [285]|Nh Nihonium [286]|Fl Flerovium [289]',
  'Mc Moscovium [290]|Lv Livermorium [293]|Ts Tenness [294]|Og Oganesson [294]',
].join('|').split('|');

export type ElementKind = 'metall' | 'halbmetall' | 'nichtmetall';
export type ElementState = 'fest' | 'flüssig' | 'gasförmig';
export type ElementFamily =
  | 'Wasserstoff'
  | 'Alkalimetalle'
  | 'Erdalkalimetalle'
  | 'Borgruppe'
  | 'Kohlenstoffgruppe'
  | 'Stickstoffgruppe'
  | 'Chalkogene'
  | 'Halogene'
  | 'Edelgase'
  | 'Übergangsmetalle'
  | 'Lanthanoide'
  | 'Actinoide';

export interface ChemElement {
  /** Ordnungszahl = Protonenzahl. */
  z: number;
  symbol: string;
  name: string;
  period: number;
  /** Gruppe 1 bis 18; null bei den Elementen, die unter der Tafel stehen (Ce–Lu, Th–Lr). */
  group: number | null;
  /** Hauptgruppe 1 bis 8 (I bis VIII), sonst null. */
  mainGroup: number | null;
  block: 's' | 'p' | 'd' | 'f';
  family: ElementFamily;
  /** null bei den superschweren Elementen ab 109, deren Eigenschaften niemand kennt. */
  kind: ElementKind | null;
  /** Zustand bei 25 °C und Normaldruck; null ab 104 (nicht gemessen). */
  state: ElementState | null;
  /** Relative Atommasse, eine Nachkommastelle; bei `radioactive` die Massenzahl des langlebigsten Isotops. */
  mass: number;
  /** Kein stabiles Isotop und keine Standard-Atommasse (im Periodensystem in eckigen Klammern). */
  radioactive: boolean;
  /** Elektronegativität nach Pauling (fehlt, wenn es keinen üblichen Wert gibt). */
  en?: number;
  /** Elektronen je Schale (K, L, M …); leer ab 104 (nur berechnete Vorhersagen). */
  shells: readonly number[];
  /** Außenelektronen, nur bei Hauptgruppen. */
  valence: number | null;
}

const NOBLE = [0, 2, 10, 18, 36, 54, 86, 118];

/** Unterschalen in der Reihenfolge, in der sie besetzt werden: [Schale, höchstens]. */
const FILL: readonly [string, number, number][] = [
  ['1s', 1, 2], ['2s', 2, 2], ['2p', 2, 6], ['3s', 3, 2], ['3p', 3, 6], ['4s', 4, 2], ['3d', 3, 10], ['4p', 4, 6], ['5s', 5, 2], ['4d', 4, 10],
  ['5p', 5, 6], ['6s', 6, 2], ['4f', 4, 14], ['5d', 5, 10], ['6p', 6, 6], ['7s', 7, 2], ['5f', 5, 14], ['6d', 6, 10], ['7p', 7, 6],
];
/** Gemessene Ausnahmen von dieser Reihenfolge: Elektronen, die von einer Unterschale in eine andere wechseln. */
const SHIFTS: Readonly<Record<string, readonly [string, string, number]>> = {
  Cr: ['4s', '3d', 1], Cu: ['4s', '3d', 1], Nb: ['5s', '4d', 1], Mo: ['5s', '4d', 1], Ru: ['5s', '4d', 1], Rh: ['5s', '4d', 1], Pd: ['5s', '4d', 2], Ag: ['5s', '4d', 1],
  La: ['4f', '5d', 1], Ce: ['4f', '5d', 1], Gd: ['4f', '5d', 1], Pt: ['6s', '5d', 1], Au: ['6s', '5d', 1],
  Ac: ['5f', '6d', 1], Th: ['5f', '6d', 2], Pa: ['5f', '6d', 1], U: ['5f', '6d', 1], Np: ['5f', '6d', 1], Cm: ['5f', '6d', 1], Lr: ['6d', '7p', 1],
};
const LAST_KNOWN_SHELLS = 103;

function shellsOf(z: number, symbol: string): number[] {
  if (z > LAST_KNOWN_SHELLS) return [];
  const filled = new Map<string, number>();
  let rest = z;
  for (const [sub, , max] of FILL) {
    const n = Math.min(rest, max);
    filled.set(sub, n);
    rest -= n;
  }
  const shift = SHIFTS[symbol];
  if (shift) {
    filled.set(shift[0], filled.get(shift[0])! - shift[2]);
    filled.set(shift[1], filled.get(shift[1])! + shift[2]);
  }
  const shells: number[] = [];
  for (const [sub, n] of FILL) shells[n - 1] = (shells[n - 1] ?? 0) + filled.get(sub)!;
  while (shells[shells.length - 1] === 0) shells.pop();
  return shells;
}

function placeOf(z: number): { period: number; group: number | null; block: ChemElement['block'] } {
  const period = NOBLE.findIndex((n) => z <= n);
  const at = z - NOBLE[period - 1]!;
  const length = NOBLE[period]! - NOBLE[period - 1]!;
  if (z === 2) return { period, group: 18, block: 's' };
  if (at <= 2) return { period, group: at, block: 's' };
  if (length === 32) {
    // Lanthan und Actinium stehen in Gruppe 3, die 14 Elemente danach unter der Tafel.
    if (at === 3) return { period, group: 3, block: 'd' };
    if (at <= 17) return { period, group: null, block: at === 17 ? 'd' : 'f' };
  }
  const group = 18 - (length - at);
  return { period, group, block: group >= 13 ? 'p' : 'd' };
}

const MAIN_FAMILY: readonly ElementFamily[] = ['Alkalimetalle', 'Erdalkalimetalle', 'Borgruppe', 'Kohlenstoffgruppe', 'Stickstoffgruppe', 'Chalkogene', 'Halogene', 'Edelgase'];
const HALF_METALS = new Set(['B', 'Si', 'Ge', 'As', 'Sb', 'Te', 'At']);
const NON_METALS = new Set(['H', 'He', 'C', 'N', 'O', 'F', 'Ne', 'P', 'S', 'Cl', 'Ar', 'Se', 'Br', 'Kr', 'I', 'Xe', 'Rn']);
const GASES = new Set(['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn']);
const LIQUIDS = new Set(['Br', 'Hg']);

/** Alle Elemente, nach Ordnungszahl (Platz 0 = Wasserstoff). */
export const ELEMENTS: readonly ChemElement[] = ROWS.map((row, i) => {
  const [symbol, name, mass, en] = row.split(' ') as [string, string, string, string | undefined];
  const z = i + 1;
  const { period, group, block } = placeOf(z);
  const mainGroup = group === null || (group > 2 && group < 13) ? null : group <= 2 ? group : group - 10;
  const lanthanoid = z >= 57 && z <= 71;
  const actinoid = z >= 89 && z <= 103;
  const family: ElementFamily = z === 1 ? 'Wasserstoff' : lanthanoid ? 'Lanthanoide' : actinoid ? 'Actinoide' : mainGroup ? MAIN_FAMILY[mainGroup - 1]! : 'Übergangsmetalle';
  const valence = mainGroup === null ? null : z === 2 ? 2 : mainGroup;
  return {
    z,
    symbol,
    name,
    period,
    group,
    mainGroup,
    block,
    family,
    kind: z >= 109 ? null : HALF_METALS.has(symbol) ? 'halbmetall' : NON_METALS.has(symbol) ? 'nichtmetall' : 'metall',
    state: z >= 104 ? null : GASES.has(symbol) ? 'gasförmig' : LIQUIDS.has(symbol) ? 'flüssig' : 'fest',
    mass: Number(mass.replace(/[[\]]/g, '')),
    radioactive: mass.startsWith('['),
    ...(en ? { en: Number(en) } : {}),
    shells: shellsOf(z, symbol),
    valence,
  };
});

const BY_SYMBOL = new Map(ELEMENTS.map((e) => [e.symbol, e]));
const BY_NAME = new Map(ELEMENTS.map((e) => [e.name.toLowerCase(), e]));

/** Das Element zu Ordnungszahl oder Symbol (Groß- und Kleinschreibung zählt: `Co` ist Cobalt); undefined, wenn es das nicht gibt. */
export const elementOf = (key: number | string): ChemElement | undefined => (typeof key === 'number' ? ELEMENTS[key - 1] : BY_SYMBOL.get(key));
/** Das Element zu einem deutschen Namen („Natrium“), ohne Rücksicht auf Groß- und Kleinschreibung. */
export const elementByName = (name: string): ChemElement | undefined => BY_NAME.get(name.trim().toLowerCase());

/** Wie `elementOf` mit Ordnungszahl, wirft aber `MathError`, wenn es das Element nicht gibt. */
export function needElement(z: number): ChemElement {
  const e = Number.isInteger(z) ? ELEMENTS[z - 1] : undefined;
  if (!e) throw new MathError(`Element: Ordnungszahl muss eine ganze Zahl von 1 bis ${ELEMENTS.length} sein, nicht ${String(z).replace('.', ',')}`);
  return e;
}

/** Atommasse als exakter Bruch (für Vorlagen). */
export const atomicMass = (e: ChemElement): Rational => rat(Math.round(e.mass * 10), 10);

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
/** Hauptgruppe in römischen Ziffern, z. B. „VII“. */
export const romanGroup = (mainGroup: number): string => ROMAN[mainGroup - 1] ?? '';

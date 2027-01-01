/*
 * Feste Geografie von Mutschelland nach der Lage Reutlingens: Achalm, Georgenberg, Roßberg, Echaz, Neckar und Albtrauf als reine Formeln in Metern (x nach Osten, z nach Süden).
 * Daraus formt `hoehe.ts` das begehbare Gelände.
 */
import { linienAbstand } from '../linie';
import { valueNoise } from '../rng';
import { NEUE_LANDSCHAFT } from './landschaft';
import { STADT_NEU } from '../stadtNeu/an';
import { NEUE_TORE } from '../stadtNeu/plan';

/** Mittelpunkt des Achalm-Kegels (östlich der Stadt, wie in Reutlingen) und Radius der Kachelringe. */
export const ACHALM = { x: 420, z: -35, ringe: 3 } as const;
/** Höhe der Achalm-Kuppe über dem Tal in Metern. */
export const ACHALM_TOP = 62;
/** Ein Punkt an der Achalm, als Versatz von der Kegelmitte: So zieht alles am Berg mit, wenn er verschoben wird. */
export const amBerg = (dx: number, dz: number): [number, number] => [ACHALM.x + dx, ACHALM.z + dz];

/** Hier wachsen am Berg keine Bäume: Horste, Weinberg, Schäferkarren, Gipfelrast, Felsen, Greifenhorst und Ankunft. */
export const LICHTUNGEN: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = (
  [
    [-54, 46, -46, 54],
    [58, 46, 66, 54],
    [62, -72, 70, -64],
    [26, 59, 72, 85],
    [-88, -100, -72, -84],
    [-6, 24, 6, 32],
    [-77, 59, -55, 81],
    [73, -19, 95, 3],
    [72, 30, 92, 50],
    [20, -90, 40, -70],
    [-88, -40, -68, -20],
    [-7, 68, 11, 85],
    [-62, -145, -12, -118],
  ] as const
)
  .map(([x0, z0, x1, z1]) => [...amBerg(x0, z0), ...amBerg(x1, z1)] as const)
  // Lichtung um den Schönbergturm bei Pfullingen (`../schoenberg/plan.ts`), nach Norden mit Blick auf die Stadt.
  .concat([[-6, 610, 42, 664] as const]);

/** Weitere Berge: Mitte, halbe Breite der Kuppe, Radius des Kegels und Höhe in Metern. */
export const BERGE = [
  { id: 'georgenberg', x: -80, z: 450, kuppe: 12, r: 95, hoehe: 38 },
  // Auf der Albhochfläche der neuen Landschaft ragt er über sie hinaus.
  { id: 'rossberg', x: -470, z: 890, kuppe: 14, r: NEUE_LANDSCHAFT ? 90 : 100, hoehe: NEUE_LANDSCHAFT ? 100 : 48 },
] as const;

/**
 * Linie der Echaz von der Alb im Süden an der Stadt vorbei nach Nordwesten zum Neckar. Zwischen x = -100 und 200 liegt
 * sie wie früher (dort stehen Brücke, Mühle, Boot und die Orte der Auen).
 */
export const ECHAZ: readonly (readonly [number, number])[] = [
  [380, 975],
  [300, 800],
  [230, 600],
  [240, 420],
  [232, 335],
  [200, 300],
  [-100, 270],
  [-190, 140],
  [-265, 0],
  [-350, -90],
  [-450, -210],
  [-540, -300],
  [-600, -430],
  [-590, -540],
];

/**
 * Neue Landschaft: Der Neckar kommt wie in echt von Tübingen her (`tuebingen.ts`), an der Küste im Nordwesten beginnend, nimmt
 * Steinlach, Ammer und Echaz auf und fließt im Nordosten zwischen Regenwald und Wüste ins Meer. In x steigend.
 */
const NECKAR_OBERLAUF: readonly (readonly [number, number])[] = [
  [-2260, -1700],
  [-2060, -1545],
  [-1820, -1385],
  [-1700, -1301],
  [-1580, -1220],
  [-1460, -1139],
  [-1340, -1055],
  [-1240, -985],
  [-1180, -930],
  [-1142, -890],
  [-1136, -830],
  [-1100, -780],
  [-1040, -724],
  [-980, -654],
  [-920, -604],
  [-860, -557],
  [-800, -516],
  [-740, -491],
];

/** Neue Landschaft: ein Seitenarm des Neckars; dazwischen liegt die Neckarinsel mit ihrer Platanenallee. */
export const NECKAR_ARM: readonly (readonly [number, number])[] = [
  [-1445, -1127],
  [-1408, -1065],
  [-1366, -1022],
  [-1290, -962],
  [-1225, -915],
  [-1180, -903],
  [-1142, -890],
];

/**
 * Neue Landschaft: Die Steinlach begrenzt die Heimat im Westen. Sie kommt aus dem See der Seenhügel (`TEICHE`), fließt an den
 * Bambusbergen vorbei und mündet unterhalb von Tübingen in den Neckar.
 */
export const STEINLACH: readonly (readonly [number, number])[] = [
  [-1190, 890],
  [-1172, 760],
  [-1165, 650],
  [-1125, 430],
  [-1065, 120],
  [-1030, -150],
  [-1022, -330],
  [-960, -420],
  [-740, -491],
];

/** Neue Landschaft: Die Ammer fließt hinter Spitzberg, Schlossberg und Österberg und mündet bei Lustnau in den Neckar. */
export const AMMER: readonly (readonly [number, number])[] = [
  [-1480, -1500],
  [-1370, -1400],
  [-1250, -1275],
  [-1130, -1152],
  [-1030, -1062],
  [-940, -962],
  [-850, -860],
  [-790, -760],
  [-775, -660],
  [-795, -570],
  [-812, -524],
];

/** Neue Landschaft: Der Goldersbach kommt aus dem Schönbuch und fließt bei Lustnau in die Ammer. */
export const GOLDERSBACH: readonly (readonly [number, number])[] = [
  [-850, -1420],
  [-862, -1290],
  [-805, -1165],
  [-820, -1040],
  [-768, -920],
  [-790, -760],
];
/** Neue Landschaft: die Ammer oberhalb der Ammerauen, von der Küste im Nordwesten bis zum alten Lauf. */
export const AMMER_OBERLAUF: readonly (readonly [number, number])[] = [
  [-1890, -2060],
  [-1850, -1930],
  [-1775, -1800],
  [-1700, -1670],
  [-1620, -1560],
  [-1480, -1500],
];

/** Neue Landschaft: Der Kochhart kommt als Bach von Westen und mündet in den Ammerauen in die Ammer. */
export const KOCHHART: readonly (readonly [number, number])[] = [
  [-2000, -1795],
  [-1910, -1780],
  [-1835, -1755],
  [-1757, -1770],
];
const NECKAR_MUENDUNG: readonly (readonly [number, number])[] = [
  [1200, -860],
  [1500, -1000],
  [1800, -1250],
  [2100, -1640],
];

/** Linie des Neckars im Norden (von Westen nach Osten). */
export const NECKAR: readonly (readonly [number, number])[] = [
  ...(NEUE_LANDSCHAFT ? NECKAR_OBERLAUF : ([[-960, -420]] as const)),
  [-590, -540],
  [-420, -640],
  [-250, -690],
  [-60, -690],
  [40, -830],
  [170, -890],
  [380, -900],
  [620, -830],
  [960, -800],
  ...(NEUE_LANDSCHAFT ? NECKAR_MUENDUNG : []),
];

/** Neue Landschaft: Die Erms entspringt in ihrem Albtal, trennt Heimat und Wüste und mündet hinter Metzingen in den Neckar. */
export const ERMS: readonly (readonly [number, number])[] = [
  [1112, -60],
  [1090, -140],
  [1090, -390],
  [1040, -475],
  [938, -497],
  [780, -486],
  [722, -530],
  [698, -630],
  [610, -740],
  [505, -864],
];

/** Neue Landschaft: Die Wiesaz läuft von Gönningen an Bronnweiler vorbei nach Westen in den Neckar. */
export const WIESAZ: readonly (readonly [number, number])[] = [
  [-600, 760],
  [-640, 650],
  [-692, 560],
  [-722, 470],
  [-840, 440],
  [-940, 460],
  [-1030, 440],
  [-1120, 400],
];

/**
 * Neue Landschaft: Die Donau fließt am Südfuß der Alb nach Osten bis an den Kartenrand und trennt sie von der Savanne. Sie kommt aus dem
 * See unter der Hochalb (`TEICHE`); am Albweg (x = -200) liegt sie gerade für die Brücke. Von Westen nach Osten, in x steigend.
 */
export const DONAU: readonly (readonly [number, number])[] = [
  [-930, 1702],
  [-850, 1722],
  [-740, 1762],
  [-620, 1782],
  [-500, 1766],
  [-390, 1752],
  [-290, 1768],
  [-110, 1768],
  [10, 1790],
  [140, 1802],
  [280, 1778],
  [430, 1744],
  [580, 1738],
  [720, 1766],
  [870, 1796],
  [1010, 1784],
  [1140, 1796],
  [1260, 1836],
  [1420, 1930],
  [1600, 1850],
  [1750, 1760],
  [2100, 1850],
  [2450, 1940],
  [2750, 1900],
  [3100, 1930],
];

/** Furten: flache Stellen, durch die man zu Fuß ans andere Ufer kommt (Mitte und Richtung des Flusses). */
export const FURTEN: readonly { x: number; z: number; laengs: readonly [number, number] }[] = NEUE_LANDSCHAFT
  ? [
      // Erms bei Metzingen.
      { x: 710, z: -580, laengs: [0.233, 0.972] },
      // Wiesaz bei Bronnweiler.
      { x: -707, z: 515, laengs: [0.316, 0.949] },
      // Steinlach vor den Seenhügeln.
      { x: -1145, z: 540, laengs: [0.179, 0.984] },
      // Ammer am Weg nach Pfäffingen.
      { x: -1513, z: -1513, laengs: [0.918, 0.396] },
      // Kochhart zwischen Poltringen und Reusten.
      { x: -1792, z: -1763, laengs: [0.982, -0.189] },
    ]
  : [];

/** So viel breiter als die Echaz ist der Neckar auf jeder Seite (Meter). */
export const NECKAR_BREITER = 3;

/** So viel breiter als die Echaz ist die Donau auf jeder Seite (Meter): Sie ist mit Abstand der größte Fluss. */
export const DONAU_BREITER = 17;

/** Mittellinie des Albtraufs: Bergkette im Süden, die die Welt abschließt. */
export function traufZ(x: number): number {
  return 1020 + 90 * Math.sin(x / 260) + 40 * Math.sin(x / 90);
}

/** Abstand zur Echaz in Metern. */
export const echazDistance = (x: number, z: number): number => linienAbstand(x, z, ECHAZ);
/** Abstand zum Neckar samt Seitenarm und Steinlach, die gleich breit ist, in Metern. */
export const neckarDistance = (x: number, z: number): number => {
  const d = linienAbstand(x, z, NECKAR);
  if (!NEUE_LANDSCHAFT || x > -600) return d;
  return Math.min(d, linienAbstand(x, z, STEINLACH), z < -700 ? linienAbstand(x, z, NECKAR_ARM) : Infinity);
};
/** So viel schmaler als die Echaz ist die Wiesaz auf jeder Seite (Meter). */
const WIESAZ_SCHMALER = 2;
/** Abstand zur Erms in Metern (nur in der neuen Landschaft). */
export const ermsDistance = (x: number, z: number): number => (NEUE_LANDSCHAFT ? linienAbstand(x, z, ERMS) : Infinity);
/** Abstand zur Donau in Metern (nur in der neuen Landschaft), mal breiter, mal schmaler; weit weg nur `Infinity`. */
export const donauDistance = (x: number, z: number): number => (NEUE_LANDSCHAFT && z > 1500 && z < 2200 && x > -1200 && x < 3100 ? linienAbstand(x, z, DONAU) + 12 * (valueNoise(8818, x, z, 150) - 0.5) * Math.min(1, Math.abs(x + 200) / 200) : Infinity);
/** Abstand zu Ammer und Goldersbach in Metern; weit weg nur `Infinity`. */
const bachDistance = (x: number, z: number): number => {
  if (x > -500 || x < -2100 || z > -400 || z < -2200) return Infinity;
  const oben = x < -1400 ? Math.min(linienAbstand(x, z, AMMER_OBERLAUF), linienAbstand(x, z, KOCHHART) + 1) : Infinity;
  return Math.min(oben, linienAbstand(x, z, AMMER), linienAbstand(x, z, GOLDERSBACH));
};
/** Abstand zum nächsten Fluss, als wäre er so schmal wie die Echaz; danach richten sich Bett und Ufer. */
export function flussDistance(x: number, z: number): number {
  const alt = Math.min(echazDistance(x, z), neckarDistance(x, z) - NECKAR_BREITER);
  return NEUE_LANDSCHAFT ? Math.min(alt, donauDistance(x, z) - DONAU_BREITER, ermsDistance(x, z), linienAbstand(x, z, WIESAZ) + WIESAZ_SCHMALER, bachDistance(x, z) + WIESAZ_SCHMALER) : alt;
}

/** Weg von der Stadt nach Süden zur Brücke über die Echaz (x = 0). */
export const BRUECKENWEG: readonly (readonly [number, number])[] = [
  [0, 160],
  [0, 300],
];

/**
 * Weg von der Landstraße vor dem Gartentor zur Burg Achalm: Fußweg in Schlangenlinien, der den Kegel von Norden her in
 * Kehren hinaufführt. Linie in Metern (x nach Osten, z nach Süden).
 */
export const BURGWEG: readonly (readonly [number, number])[] = [
  [280, 0],
  [290, -70],
  [310, -130],
  amBerg(-90, -120),
  amBerg(-20, -100),
  amBerg(-90, -60),
  amBerg(-20, -40),
  amBerg(30, -15),
  amBerg(2, -12),
];

/** Abstand zu Burgweg und Brückenweg in Metern. */
export const burgwegDistance = (x: number, z: number): number => Math.min(linienAbstand(x, z, BURGWEG), linienAbstand(x, z, BRUECKENWEG));

/** Länge der Landstraßen vor den Toren in Metern, von der Stadtmitte aus gemessen. */
export const LANDSTRASSE = 280;
/** Halbe Breite der Landstraßen in Metern (drei Zellen von 2,4 m). */
export const LANDSTRASSE_HALB = 3.6;
/** Halbe Seite der Stadt in Metern (Mauer); die Landstraßen beginnen an den Toren. */
const TOR_R = 57.6;

/**
 * Mitte der Landstraße quer zu ihrer Richtung: In der neuen Stadt steht das Südtor 6 m weiter östlich; die Straße kommt aus
 * seinem Hauptbogen und schwenkt bis zur Feldflur wieder auf x = 0. Nur Farbe und Bewuchs, keine Höhen.
 */
function mitteNordSued(z: number): number {
  if (!STADT_NEU || z <= 0) return 0;
  const t = Math.min(1, Math.max(0, (SCHWENK_BIS - z) / (SCHWENK_BIS - SCHWENK_AB)));
  return SUEDTOR_X * t * t * (3 - 2 * t);
}
const SUEDTOR_X = NEUE_TORE.find((t) => t.id === 'tuebinger-tor')!.x;
const SCHWENK_AB = 115;
const SCHWENK_BIS = 123;

/** Liegt `(x, z)` auf einer Landstraße vor Nordtor, Tübinger Tor (Süden) oder Gartentor (Osten)? */
export function aufLandstrasse(x: number, z: number): boolean {
  if (Math.abs(x - mitteNordSued(z)) <= LANDSTRASSE_HALB && Math.abs(z) > TOR_R && Math.abs(z) <= LANDSTRASSE) return true;
  return Math.abs(z) <= LANDSTRASSE_HALB && x > TOR_R && x <= LANDSTRASSE;
}

/** Abstand zur Mittellinie der Landstraße in Metern, `Infinity` abseits ihrer Länge. */
export function landstrasseAbstand(x: number, z: number): number {
  const nordSued = Math.abs(z) > TOR_R && Math.abs(z) <= LANDSTRASSE ? Math.abs(x - mitteNordSued(z)) : Infinity;
  const ost = x > TOR_R && x <= LANDSTRASSE ? Math.abs(z) : Infinity;
  return Math.min(nordSued, ost);
}

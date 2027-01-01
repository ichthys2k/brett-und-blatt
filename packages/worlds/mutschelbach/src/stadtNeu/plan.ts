/*
 * Der Stadtplan der neuen Stadt (`stadt=neu`, #2577) nach dem genehmigten Modell: Viertel, Mauerring, Tore, Trennzeilen
 * mit geknickten Durchgängen und der Kirchberg. Nur Daten und kleine Rechnungen in Spielmetern (x Ost, z Süd), ohne
 * Abhängigkeiten, weil auch `an.ts` sie liest.
 */

export type Punkt = readonly [number, number];

/**
 * Die sieben Viertel; `ziel` ist ein Punkt darin, den man zu Fuß erreichen muss (Karte und Wegweiser), `ankunft` der Punkt
 * der Schnellreise. `kennung` heißt wie beim alten Viertel an seiner Stelle, damit Links (`reise-kirche`) weiter gelten.
 * Markt, Brettgasse, Spielgärten und Abenteuer kommen nahe an Reiseziele, die der Spieleserver schon kennt.
 */
export const QUARTIERE = [
  { id: 'markt', kennung: 'markt', name: 'Markt', ziel: [0, 8], ankunft: [0, 5.4] },
  { id: 'brettgasse', kennung: 'brettgasse', name: 'Brettgasse', ziel: [-66, -20], ankunft: [-16.5, -28.6] },
  { id: 'spielgaerten', kennung: 'spielgaerten', name: 'Spielgärten', ziel: [-70, -82], ankunft: [-11.3, -66] },
  { id: 'kirchberg', kennung: 'kirche', name: 'Kirchberg', ziel: [56, -70], ankunft: [54, -65] },
  { id: 'abenteuer', kennung: 'abenteuer', name: 'Abenteuerviertel', ziel: [70, 40], ankunft: [33.6, 21] },
  { id: 'gelehrte', kennung: 'gelehrte', name: 'Gelehrtenhof', ziel: [-68, 68], ankunft: [-68, 68] },
  { id: 'tor', kennung: 'tor', name: 'Torviertel', ziel: [6, 80], ankunft: [6, 80] },
] as const;

/** Ecken des Mauerrings, im Uhrzeigersinn ab Nordwesten. */
export const MAUER: readonly Punkt[] = [[-115, -62], [-92, -110], [60, -110], [112, -72], [112, 80], [78, 114], [-82, 114], [-115, 80]];

/** Umschließendes Rechteck des Rings. */
export const STADT_INNEN = { x0: -115, z0: -110, x1: 112, z1: 114 } as const;

export interface NeuesTor {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Himmelsrichtung nach außen. */
  seite: 'n' | 's' | 'o' | 'w';
}

export const NEUE_TORE: readonly NeuesTor[] = [
  { id: 'nordtor', name: 'Nordtor', x: -24, z: -110, seite: 'n' },
  { id: 'tuebinger-tor', name: 'Tübinger Tor', x: 6, z: 114, seite: 's' },
  { id: 'gartentor', name: 'Gartentor', x: 112, z: -6, seite: 'o' },
  { id: 'bahnhofstor-west', name: 'Westbahnhof', x: -115, z: 37, seite: 'w' },
  { id: 'bahnhofstor-ost', name: 'Ostbahnhof', x: 112, z: 43, seite: 'o' },
  { id: 'bahnhofstor-sued', name: 'Südbahnhof', x: 56, z: 114, seite: 's' },
];

/**
 * Eine Trennzeile aus Häusern von `von` bis `bis` (waagrecht oder senkrecht). `durch`: Koordinate des Durchgangs entlang
 * der Zeile; `seite`: auf welcher Seite (+1 = Süden bzw. Osten) das Sichtschutzhaus dahinter steht.
 */
export interface Zeile {
  von: Punkt;
  bis: Punkt;
  durch?: number;
  seite?: 1 | -1;
}

/*
 * Gegenüber dem Modell: die Zeile zwischen Spielgärten und Kirchberg liegt 3 m weiter östlich (die Straße zum Nordtor),
 * die Zeile im Norden der Brettgasse endet vor dieser Straße, und das Sichtschutzhaus des Kirchbergs steht südlich der
 * Zeile (nördlich davon steht der Glockenturm).
 */
export const ZEILEN: readonly Zeile[] = [
  { von: [-30, -28], bis: [4, -28], durch: -14, seite: -1 },
  { von: [4, -28], bis: [30, -28], durch: 18, seite: 1 },
  { von: [-30, -28], bis: [-30, 30], durch: -2, seite: -1 },
  { von: [30, -28], bis: [30, 30], durch: 4, seite: 1 },
  { von: [-30, 30], bis: [-20, 30] },
  { von: [-20, 30], bis: [30, 30], durch: 6, seite: 1 },
  { von: [-115, -55], bis: [-4, -55], durch: -72, seite: -1 },
  { von: [7, -110], bis: [7, -55], durch: -88, seite: -1 },
  { von: [7, -55], bis: [7, -28], durch: -41, seite: -1 },
  { von: [30, -28], bis: [112, -28], durch: 70, seite: 1 },
  { von: [-115, 20], bis: [-30, 20], durch: -80, seite: 1 },
  { von: [-30, 20], bis: [-30, 30] },
  { von: [-20, 30], bis: [-20, 114], durch: 72, seite: -1 },
  { von: [30, 30], bis: [30, 114], durch: 62, seite: 1 },
  // Am Portalplatz sind die Zeilen unterbrochen: Riegel dahinter, damit man nicht gerade hindurchsieht. Im Osten bleibt der
  // Weg zum Ostbahnhof (z = 43) frei.
  { von: [62, 14.6], bis: [62, 40.4] },
  { von: [62, 45.6], bis: [62, 58] },
  { von: [12, 57.5], bis: [27.2, 57.5] },
];

/** Torlücke der Durchgänge, Abstand und Länge des Sichtschutzhauses, Tiefe der Häuser. */
export const LUECKE = 7;
export const VERSATZ = 10;
export const SCHUTZ_LANG = 21;
export const TIEFE = 6;

/** Gepflasterte Wege von den alten Straßen zu den neuen Toren (Stützpunkte, nur achsparallel). */
export const WEGE: readonly (readonly Punkt[])[] = [
  [[0, -58.8], [0, -108], [-24, -108], [-24, -110]],
  [[0, 58.8], [6, 58.8], [6, 114]],
  [[58.8, 0], [68, 0], [68, 12], [108, 12], [108, -6], [114, -6]],
  [[68, 12], [68, 43], [114, 43]],
  [[68, 43], [56, 43], [56, 116]],
  [[-58.8, 0], [-80, 0], [-80, 37], [-117, 37]],
];
export const WEG_BREIT = 4.8;

/**
 * Der Kirchberg: ebene Kuppe (für den späteren Bau der Kirche), rundum Stützmauern, Treppe an der Südseite. Die Maße sind
 * Vielfache von 4 m, weil die Physik den Boden in diesem Raster abtastet (`physik.ts`).
 */
export const KIRCHBERG = { x0: 36, x1: 76, z0: -88, z1: -60, hoch: 4, rand: 4 } as const;
export const TREPPE = { x0: 48, x1: 60, z0: KIRCHBERG.z1, z1: KIRCHBERG.z1 + 12 } as const;

/** Liegt `(x, z)` innerhalb des Mauerrings? */
export function inMauer(x: number, z: number): boolean {
  let innen = false;
  for (let i = 0, j = MAUER.length - 1; i < MAUER.length; j = i++) {
    const [ax, az] = MAUER[i]!;
    const [bx, bz] = MAUER[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) innen = !innen;
  }
  return innen;
}

/** Abstand zum Mauerring in Metern; 0 innerhalb. */
export function abstandMauer(x: number, z: number): number {
  if (inMauer(x, z)) return 0;
  let d = Infinity;
  for (let i = 0; i < MAUER.length; i += 1) {
    const [ax, az] = MAUER[i]!;
    const [bx, bz] = MAUER[(i + 1) % MAUER.length]!;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return d;
}

/** Name des Viertels an `(x, z)` für die Ortsanzeige, grob entlang der Trennzeilen; außerhalb der Mauer `null`. */
export function viertelName(x: number, z: number): string | null {
  if (!inMauer(x, z)) return null;
  const name = (id: (typeof QUARTIERE)[number]['id']) => QUARTIERE.find((q) => q.id === id)!.name;
  // Die Spielgärten liegen nördlich der Brettgasse, der Kirchberg im Nordosten.
  if (z < -55 && x < 7) return name('spielgaerten');
  if (z < -28 && x > 30) return name('kirchberg');
  if (x < -30) return name(z < 20 ? 'brettgasse' : 'gelehrte');
  if (x > 30) return name('abenteuer');
  if (z > 30) return name(x < -20 ? 'gelehrte' : 'tor');
  return name(z < -28 ? 'brettgasse' : 'markt');
}

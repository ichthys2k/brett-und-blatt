/*
 * Die drei Kleinstädte Betzingen, Pfullingen und Metzingen (Etappe 2 der Reutlinger Lage): ebene Plätze, freie Bauflächen,
 * Wege und der Betzinger Mühlkanal als reine Daten und Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 * `relief.ts` ebnet danach den Boden, `umland.ts` färbt die Wege und hält Bäume fern; die Häuser stehen in `ortschaftenBau.ts`.
 */
import { linienAbstand } from './linie';

export interface OrtsFlaeche {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export type OrtschaftId = 'betzingen' | 'pfullingen' | 'metzingen';

export interface Ortschaft {
  id: OrtschaftId;
  name: string;
  /** Zweite Zeile auf dem Ortsschild. */
  motto: string;
  /** Farbe auf Karte und Knöpfen. */
  farbe: string;
  /** Mitte des Platzes. */
  x: number;
  z: number;
  /** Ortsschild am Ortseingang (Blickrichtung des Schilds: 0 nach Süden, 90 nach Osten, 270 nach Westen). */
  schild: { x: number; z: number; drehung: 0 | 90 | 180 | 270 };
  /** Vom Wegenetz bis auf den Platz. */
  weg: readonly (readonly [number, number])[];
  /** Ab diesem Stützpunkt des Wegs ist der Streifen daneben geebnet (davor bleibt das Gelände). */
  ebenAb: number;
}

/** Halbe Seite der ebenen Fläche eines Orts und des gepflasterten Platzes (Meter). */
export const ORT_HALB = 48;
export const PLATZ_HALB = 13;

export const ORTSCHAFTEN: readonly Ortschaft[] = [
  {
    id: 'betzingen',
    name: 'Betzingen',
    motto: 'Weberdorf an der Echaz',
    farbe: '#c0504d',
    x: -420,
    z: -70,
    schild: { x: -338, z: -96, drehung: 90 },
    ebenAb: 0,
    weg: [[0, -160], [-70, -155], [-190, -100], [-300, -100], [-348, -105], [-377, -105], [-384, -74], [-395, -70], [-420, -70]],
  },
  {
    id: 'pfullingen',
    name: 'Pfullingen',
    motto: 'Mühlenstadt an der Echaz',
    farbe: '#4f7fc4',
    x: 170,
    z: 375,
    schild: { x: 112, z: 353, drehung: 270 },
    // Vor dem Südufer liegt ein Hügel am Albweg: Er bleibt, wie er ist.
    ebenAb: 3,
    weg: [[-18, 322], [4, 323], [40, 327], [100, 346], [130, 375], [170, 375]],
  },
  {
    id: 'metzingen',
    name: 'Metzingen',
    motto: 'Stadt der sieben Keltern',
    farbe: '#8d6bb5',
    x: 595,
    z: -572,
    schild: { x: 601, z: -515, drehung: 0 },
    ebenAb: 0,
    weg: [[560, -300], [590, -380], [592, -470], [595, -530], [595, -572]],
  },
];

export const ortschaft = (id: OrtschaftId): Ortschaft => ORTSCHAFTEN.find((o) => o.id === id)!;

/** Freie, ebene Wiesen neben Betzingen und Pfullingen (je 128 × 128 m), für spätere Bauten; nichts darauf festgelegt. */
export const BAUFLAECHEN: Readonly<Record<'betzingen' | 'pfullingen', OrtsFlaeche>> = {
  betzingen: { x0: -600, z0: -70, x1: -472, z1: 58 },
  pfullingen: { x0: 84, z0: 428, x1: 212, z1: 556 },
};

/** Die ebenen Flächen: die Orte selbst und die Bauflächen. */
const FLAECHEN: readonly OrtsFlaeche[] = [
  ...ORTSCHAFTEN.map((o) => ({ x0: o.x - ORT_HALB, z0: o.z - ORT_HALB, x1: o.x + ORT_HALB, z1: o.z + ORT_HALB })),
  ...Object.values(BAUFLAECHEN),
];

/** Der Mühlkanal in Betzingen: zweigt aus der Echaz ab und fließt am Ostrand des Orts wieder hinein. */
export const MUEHLKANAL: readonly (readonly [number, number])[] = [
  [-339, -79],
  [-372, -58],
  [-372, -40],
  [-348, -32],
  [-299, -36],
];
const KANAL_SOHLE = -1.4;

/** Halbe Breite des ebenen Streifens beidseits der Wege: Straße und daneben Platz für eine 5 m breite Trasse. */
export const TRASSE_HALB = 9;
/** Über diese Strecke läuft das ebene Land weich in die Hügel aus. */
const BOESCHUNG = 30;

const rechteckAbstand = (r: OrtsFlaeche, x: number, z: number): number => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

/** Abstand zum nächsten Ortsweg in Metern. */
export function ortswegAbstand(x: number, z: number): number {
  if (x < -460 || x > 640 || z < -620 || z > 420) return Infinity;
  return Math.min(...ORTSCHAFTEN.map((o) => linienAbstand(x, z, o.weg)));
}

/** Ebnet Orte, Bauflächen und Wegestreifen auf Höhe 0 (vor den Flussbetten, die bleiben). */
export function ebneOrtschaften(x: number, z: number, h: number): number {
  // Grob außerhalb aller Flächen: nichts zu tun (die Funktion läuft für jeden Geländepunkt).
  if (x < -640 || x > 683 || z < -660 || z > 596) return h;
  let d = Infinity;
  for (const f of FLAECHEN) d = Math.min(d, rechteckAbstand(f, x, z));
  for (const o of ORTSCHAFTEN) d = Math.min(d, Math.max(0, linienAbstand(x, z, o.weg.slice(o.ebenAb)) - TRASSE_HALB));
  d = Math.min(d, Math.max(0, linienAbstand(x, z, MUEHLKANAL) - 9));
  if (d >= BOESCHUNG) return h;
  const t = d / BOESCHUNG;
  return h * t * t * (3 - 2 * t);
}

/** Gräbt den Mühlkanal in den geebneten Boden. */
export function mitMuehlkanal(x: number, z: number, h: number): number {
  if (x < -378 || x > -295 || z < -85 || z > -26) return h;
  const d = linienAbstand(x, z, MUEHLKANAL);
  if (d >= 3.8) return h;
  const t = Math.min(1, Math.max(0, (d - 1.8) / 2));
  return Math.min(h, KANAL_SOHLE + (h - KANAL_SOHLE) * t * t * (3 - 2 * t));
}

/** Liegt `(x, z)` in einem Ort, auf einer Baufläche oder am Weg dorthin (`rand` Meter Zugabe)? Dort wächst nichts Wildes. */
export function inOrtschaft(x: number, z: number, rand = 0): boolean {
  if (x < -660 || x > 700 || z < -680 || z > 620) return false;
  return FLAECHEN.some((f) => rechteckAbstand(f, x, z) <= rand + 2) || ORTSCHAFTEN.some((o) => linienAbstand(x, z, o.weg.slice(o.ebenAb)) <= TRASSE_HALB + rand || linienAbstand(x, z, o.weg) <= 3 + Math.min(rand, 1)) || linienAbstand(x, z, MUEHLKANAL) <= 4 + rand;
}

/** Über 0: gepflastert (Platz) oder Weg; Maß wie die Bodenfelder in `umland.ts`. */
export function ortsPflaster(x: number, z: number, halbeZelle: number): number {
  let v = -1;
  const weg = ortswegAbstand(x, z);
  if (weg < Infinity) {
    const breit = Math.max(2.4, halbeZelle);
    v = Math.max(v, (breit - weg) / breit);
  }
  for (const o of ORTSCHAFTEN) v = Math.max(v, (PLATZ_HALB - Math.max(Math.abs(x - o.x), Math.abs(z - o.z))) / 2);
  return Math.min(1, v);
}

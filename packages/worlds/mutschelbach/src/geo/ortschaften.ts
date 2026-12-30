/*
 * Die Kleinstädte Betzingen, Pfullingen und Metzingen und die zehn Dörfer der Reutlinger Lage: ebene Plätze, freie Bauflächen,
 * Wege, Bahntrassen und der Betzinger Mühlkanal als reine Daten und Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 * `hoehe.ts` ebnet danach den Boden, `boden.ts` färbt die Wege, `../umland.ts` hält Bäume fern; die Häuser stehen in `../ortschaftenBau.ts`.
 */
import { aufAlbtrauf, aufstiegAbstand, zahnstangeAbstand } from './albtrauf';
import { linienAbstand } from '../linie';
import { TRASSEN, TRASSE_STREIFEN } from './trassen';
import { inAmmerOrt } from './ammerauen';

export interface OrtsFlaeche {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export type DorfId = 'eningen' | 'wannweil' | 'rommelsbach' | 'sondelfingen' | 'ohmenhausen' | 'goenningen' | 'altenburg' | 'mittelstadt' | 'lichtenstein' | 'hohbuch';
export type WeilerId = 'orschelhagen' | 'oferdingen' | 'sickenhausen' | 'degerschlacht' | 'reicheneck' | 'bronnweiler' | 'glems';
export type OrtschaftId = 'betzingen' | 'pfullingen' | 'metzingen' | DorfId | WeilerId;

export interface Ortschaft {
  id: OrtschaftId;
  name: string;
  /** Dorf statt Kleinstadt: kleiner, mit 6 bis 10 Häusern. */
  dorf?: boolean;
  /** Weiler: noch kleiner als ein Dorf, mit 3 bis 5 Häusern (zählt auch als `dorf`). */
  weiler?: boolean;
  /** Halbe Seite der ebenen Fläche und des gepflasterten Platzes (Meter). */
  halb: number;
  platz: number;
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
const DORF_HALB = 36;
const DORF_PLATZ = 9;

type Punkt = readonly [number, number];
const WEILER_HALB = 24;
const WEILER_PLATZ = 6;
const dorf = (id: DorfId | WeilerId, name: string, motto: string, farbe: string, x: number, z: number, weg: readonly Punkt[], schild: Ortschaft['schild']): Ortschaft => ({
  id, name, motto, farbe, x, z, weg, schild, dorf: true, halb: DORF_HALB, platz: DORF_PLATZ, ebenAb: 0,
});

const weiler = (id: WeilerId, name: string, motto: string, farbe: string, x: number, z: number, weg: readonly Punkt[], schild: Ortschaft['schild']): Ortschaft => ({
  ...dorf(id, name, motto, farbe, x, z, weg, schild),
  weiler: true,
  halb: WEILER_HALB,
  platz: WEILER_PLATZ,
});

export const ORTSCHAFTEN: readonly Ortschaft[] = [
  {
    id: 'betzingen',
    name: 'Betzingen',
    motto: 'Weberdorf an der Echaz',
    farbe: '#c0504d',
    halb: ORT_HALB,
    platz: PLATZ_HALB,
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
    halb: ORT_HALB,
    platz: PLATZ_HALB,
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
    halb: ORT_HALB,
    platz: PLATZ_HALB,
    x: 595,
    z: -572,
    schild: { x: 601, z: -515, drehung: 0 },
    ebenAb: 0,
    weg: [[560, -300], [590, -380], [592, -470], [595, -530], [595, -572]],
  },
  dorf('eningen', 'Eningen', 'Dorf der Krämer', '#b5793a', 505, 150, [[250, 0], [265, 60], [300, 130], [400, 150], [505, 150]], { x: 462, z: 156, drehung: 270 }),
  dorf('wannweil', 'Wannweil', 'Dorf mit der Turmruine', '#6b8f71', -630, -215, [[-580, -316], [-588, -260], [-598, -220], [-630, -215]], { x: -589, z: -226, drehung: 90 }),
  dorf('rommelsbach', 'Rommelsbach', 'Obstgärten und Weber', '#c4603a', -95, -559, [[6, -600], [-30, -570], [-55, -559], [-95, -559]], { x: -52, z: -553, drehung: 90 }),
  dorf('sondelfingen', 'Sondelfingen', 'Dorf der Grafschaft', '#8a6fb0', 130, -390, [[0, -240], [60, -290], [86, -384], [130, -390]], { x: 87, z: -377, drehung: 270 }),
  dorf('ohmenhausen', 'Ohmenhausen', 'Dörrobst vom Ofen', '#9c5a3c', -617, 175, [[-428, -70], [-466, -68], [-466, 0], [-455, 80], [-520, 150], [-560, 175], [-617, 175]], { x: -575, z: 169, drehung: 90 }),
  dorf('goenningen', 'Gönningen', 'Tulpen und Samenhändler', '#d14f7a', -501, 734, [[-617, 175], [-600, 300], [-619, 518], [-575, 660], [-548, 734], [-501, 734]], { x: -543, z: 728, drehung: 270 }),
  dorf('altenburg', 'Altenburg', 'Römisches Landgut am Neckar', '#a8862f', -290, -610, [[6, -600], [-60, -610], [-180, -610], [-245, -610], [-290, -610]], { x: -248, z: -603, drehung: 90 }),
  dorf('mittelstadt', 'Mittelstadt', 'Anleger am Neckar', '#3f88a8', 170, -825, [[6, -600], [50, -720], [95, -800], [130, -825], [170, -825]], { x: 130, z: -818, drehung: 270 }),
  dorf('lichtenstein', 'Lichtenstein', 'Schlösschen am Albtrauf', '#6a86a8', 290, 945, [[130, 375], [120, 420], [100, 560], [140, 700], [200, 830], [235, 900], [245, 945], [290, 945]], { x: 249, z: 939, drehung: 270 }),
  dorf('hohbuch', 'Hohbuch', 'Hochschulcampus', '#4f6fb5', -395, 170, [[-455, 80], [-450, 165], [-395, 170]], { x: -440, z: 176, drehung: 270 }),
  weiler('orschelhagen', 'Orschel-Hagen', 'Würfel rollen am Waldrand', '#3f8f8a', -89, -440, [[-72, -344], [-62, -390], [-62, -434], [-89, -440]], { x: -66, z: -429, drehung: 90 }),
  weiler('oferdingen', 'Oferdingen', 'Schach am Neckar', '#5b6b8c', -68, -764, [[-110, -735], [-100, -758], [-68, -764]], { x: -94, z: -752, drehung: 270 }),
  weiler('sickenhausen', 'Sickenhausen', 'Domino in den Wiesen', '#7a6a58', -280, -545, [[-240, -610], [-240, -552], [-280, -545]], { x: -250, z: -556, drehung: 90 }),
  weiler('degerschlacht', 'Degerschlacht', 'Rüben, Rüben, Rüben', '#9a4f86', -336, -420, [[-290, -363], [-300, -408], [-336, -420]], { x: -307, z: -403, drehung: 90 }),
  weiler('reicheneck', 'Reicheneck', 'Markttag auf der Höhe', '#c0783c', 151, -638, [[6, -600], [80, -624], [151, -638]], { x: 122, z: -626, drehung: 270 }),
  weiler('bronnweiler', 'Bronnweiler', 'Wer hat die nächste Karte?', '#4a7f57', -650, 510, [[-614, 460], [-630, 500], [-650, 510]], { x: -628, z: 490, drehung: 90 }),
  weiler('glems', 'Glems', 'Obstwiesen und Glockenschlag', '#a8483c', 770, -170, [[740, -282], [742, -170], [770, -170]], { x: 750, z: -164, drehung: 270 }),
];

export const ortschaft = (id: OrtschaftId): Ortschaft => ORTSCHAFTEN.find((o) => o.id === id)!;

/** Der Ort, auf dessen ebener Fläche der Punkt liegt (für die Ortsanzeige). */
export function ortschaftAn(x: number, z: number): Ortschaft | null {
  return ORTSCHAFTEN.find((o) => Math.abs(x - o.x) <= o.halb && Math.abs(z - o.z) <= o.halb) ?? null;
}

/** Freie, ebene Wiesen für spätere Bauten (bei Betzingen steht seit 29.12.2026 die Figurenzauber-Schule): groß bei Betzingen, Pfullingen, Eningen, Mittelstadt und Lichtenstein, sonst 24 × 24 m. */
export const BAUFLAECHEN: Readonly<Record<Exclude<OrtschaftId, 'metzingen' | WeilerId>, OrtsFlaeche>> = {
  betzingen: { x0: -600, z0: -70, x1: -472, z1: 58 },
  pfullingen: { x0: 84, z0: 428, x1: 212, z1: 556 },
  eningen: { x0: 566, z0: 120, x1: 694, z1: 248 },
  mittelstadt: { x0: 240, z0: -862, x1: 368, z1: -734 },
  lichtenstein: { x0: 100, z0: 860, x1: 228, z1: 988 },
  wannweil: { x0: -700, z0: -227, x1: -676, z1: -203 },
  rommelsbach: { x0: -170, z0: -571, x1: -146, z1: -547 },
  sondelfingen: { x0: 172, z0: -402, x1: 196, z1: -378 },
  ohmenhausen: { x0: -690, z0: 163, x1: -666, z1: 187 },
  goenningen: { x0: -462, z0: 722, x1: -438, z1: 746 },
  altenburg: { x0: -358, z0: -622, x1: -334, z1: -598 },
  hohbuch: { x0: -430, z0: 212, x1: -406, z1: 236 },
};

/** Die ebenen Flächen: die Orte selbst und die Bauflächen. */
const FLAECHEN: readonly OrtsFlaeche[] = [
  ...ORTSCHAFTEN.map((o) => ({ x0: o.x - o.halb, z0: o.z - o.halb, x1: o.x + o.halb, z1: o.z + o.halb })),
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

/** Rechteck um eine Linie: So lässt sich Fernes billig überspringen (die Funktionen laufen für jeden Geländepunkt). */
interface Strecke {
  punkte: readonly Punkt[];
  box: OrtsFlaeche;
  /** Halbe Breite des ebenen, freien Streifens. */
  halb: number;
}

const strecke = (punkte: readonly Punkt[], halb: number): Strecke => ({
  punkte,
  halb,
  box: {
    x0: Math.min(...punkte.map((p) => p[0])),
    z0: Math.min(...punkte.map((p) => p[1])),
    x1: Math.max(...punkte.map((p) => p[0])),
    z1: Math.max(...punkte.map((p) => p[1])),
  },
});

/** Abstand zur Strecke, soweit er unter `reicht` bleiben kann. */
const nah = (s: Strecke, x: number, z: number, reicht: number): number => (rechteckAbstand(s.box, x, z) > reicht ? Infinity : linienAbstand(x, z, s.punkte));

const WEGE = ORTSCHAFTEN.map((o) => strecke(o.weg, o.dorf ? 4 : TRASSE_HALB));
/** Die ebenen Teile der Wege und die Bahntrassen. */
const EBEN: readonly Strecke[] = [...ORTSCHAFTEN.map((o) => strecke(o.weg.slice(o.ebenAb), o.dorf ? 4 : TRASSE_HALB)), ...TRASSEN.map((t) => strecke(t.punkte, TRASSE_STREIFEN / 2))];
const KANAL = strecke(MUEHLKANAL, 9);

/** Alles, was geebnet wird, liegt in diesem Rechteck. */
const RAHMEN: OrtsFlaeche = [...FLAECHEN, ...EBEN.map((s) => s.box)].reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) }));

/** Abstand zum nächsten Ortsweg in Metern. */
export function ortswegAbstand(x: number, z: number): number {
  if (rechteckAbstand(RAHMEN, x, z) > 16) return Infinity;
  let d = Infinity;
  for (const s of WEGE) d = Math.min(d, nah(s, x, z, 16));
  return d;
}

/** Ebnet Orte, Bauflächen, Wege und Trassen auf Höhe 0 (vor den Flussbetten, die bleiben). */
/** Am Zaun südwestlich der Stadt (auf der gemeinsamen Baustelle gebaut) ist die Böschung der Echazbahn kürzer, damit der Boden dort seine Höhe behält. */
const ZAUN: OrtsFlaeche = { x0: -150, z0: 64, x1: -124, z1: 72 };
const BOESCHUNG_AM_ZAUN = 23;
const amZaun = (x: number, z: number): number => Math.max(0, 1 - rechteckAbstand(ZAUN, x, z) / 14);

export function ebneOrtschaften(x: number, z: number, h: number): number {
  // Grob außerhalb aller Flächen: nichts zu tun.
  if (rechteckAbstand(RAHMEN, x, z) >= BOESCHUNG) return h;
  // Ab `BOESCHUNG` zählt keine Fläche mehr: Nur was näher liegen kann, wird ausgerechnet (läuft je Bodenpunkt).
  let d: number = BOESCHUNG;
  for (const f of FLAECHEN) if (f.x0 - x < d && x - f.x1 < d && f.z0 - z < d && z - f.z1 < d) d = Math.min(d, rechteckAbstand(f, x, z));
  for (const s of EBEN) d = Math.min(d, Math.max(0, nah(s, x, z, BOESCHUNG + s.halb) - s.halb));
  d = Math.min(d, Math.max(0, nah(KANAL, x, z, BOESCHUNG + 9) - 9));
  const breit = BOESCHUNG - (BOESCHUNG - BOESCHUNG_AM_ZAUN) * amZaun(x, z);
  if (d >= breit) return h;
  const t = d / breit;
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

/** Liegt `(x, z)` in einem Ort, auf einer Baufläche, am Weg dorthin oder auf einer Trasse (`rand` Meter Zugabe)? Dort wächst nichts Wildes. */
export function inOrtschaft(x: number, z: number, rand = 0): boolean {
  if (inAmmerOrt(x, z, rand)) return true;
  if (aufstiegAbstand(x, z) <= 4 + rand || zahnstangeAbstand(x, z) <= TRASSE_STREIFEN / 2 + rand || aufAlbtrauf(x, z)) return true;
  if (rechteckAbstand(RAHMEN, x, z) > rand + 4) return false;
  return (
    FLAECHEN.some((f) => rechteckAbstand(f, x, z) <= rand + 2) ||
    EBEN.some((s) => nah(s, x, z, s.halb + rand) <= s.halb + rand) ||
    WEGE.some((s) => nah(s, x, z, 3 + Math.min(rand, 1)) <= 3 + Math.min(rand, 1)) ||
    nah(KANAL, x, z, 4 + rand) <= 4 + rand
  );
}

/** Über 0: gepflastert (Platz) oder Weg; Maß wie die Bodenfelder in `umland.ts`. */
export function ortsPflaster(x: number, z: number, halbeZelle: number): number {
  let v = -1;
  const weg = ortswegAbstand(x, z);
  if (weg < Infinity) {
    const breit = Math.max(2.4, halbeZelle);
    v = Math.max(v, (breit - weg) / breit);
  }
  const hinauf = aufstiegAbstand(x, z);
  if (hinauf < Infinity) {
    const breit = Math.max(2.4, halbeZelle);
    v = Math.max(v, (breit - hinauf) / breit);
  }
  for (const o of ORTSCHAFTEN) v = Math.max(v, (o.platz - Math.max(Math.abs(x - o.x), Math.abs(z - o.z))) / 2);
  return Math.min(1, v);
}

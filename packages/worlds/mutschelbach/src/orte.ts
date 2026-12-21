import { tischSlot, tischSpielAm, type TischRubrik } from '@brett-und-blatt/world-dorf/tische';
import { Bau, platte, satteldach, turm } from './bau';
import { CELL } from './spec';
import type { Sperre } from './stadt';

/*
 * Orte der Stadt (Lobby-Umbau, #2161): zwölf Spieltische in der Brettgasse, Portale im Abenteuerviertel, im Forschungslabor
 * (Experimente) und im Gelehrtenviertel sowie die Plätze am Markt und im Kirchviertel (Rathaus, Turniertafel, Schwarzes Brett,
 * Spiegel, Laden). Reine Daten und Bauplan; die Bühne zeigt in der Nähe ein Panel, die Web-App öffnet Spiel, Portal oder
 * Ort (`onSitAtTable`, `onUsePortal`, `onPlaceAction`). Die Portal-Kennungen (`ziel`) sind ein fester Vertrag mit der Web-App.
 */

export type PortalGruppe = 'abenteuer' | 'experiment' | 'lernen';
export type OrtName = 'rathaus' | 'turniertafel' | 'brett' | 'spiegel' | 'laden';

export type OrtArt =
  | { art: 'tisch'; rubrik: TischRubrik; platz: number }
  | {
      art: 'portal';
      ziel: string;
      gruppe: PortalGruppe;
      /** Farbwelt der leuchtenden Fläche (siehe Bühne). */
      stil: string;
      /** Größe der leuchtenden Fläche in Metern (Breite, Höhe). */
      flaeche: readonly [number, number];
    }
  | { art: 'ort'; ort: OrtName };

/** `drehung`: Blickrichtung, in der man vor dem Ort steht (0 = nach Süden, 90 = Osten, 180 = Norden, 270 = Westen). */
export type Ort = {
  id: string;
  name: string;
  x: number;
  z: number;
  drehung: 0 | 90 | 180 | 270;
  /** Punkt etwa 2 m vor dem Ort, an dem man ankommt. */
  ankunft: readonly [number, number];
} & OrtArt;

const VORN: Record<number, readonly [number, number]> = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] };
/** Abstand des Ankunftspunkts vom Ort in Metern. */
const ANKUNFT_ABSTAND = 2.3;

type OrtEingabe = {
  id: string;
  name: string;
  x: number;
  z: number;
  drehung: 0 | 90 | 180 | 270;
  /** Abstand des Ankunftspunkts in Metern (Standard 2,3). */
  abstand?: number;
} & OrtArt;

function ort(o: OrtEingabe): Ort {
  const v = VORN[o.drehung]!;
  const a = o.abstand ?? ANKUNFT_ABSTAND;
  const { abstand: _abstand, ...rest } = o;
  const ankunft: readonly [number, number] = [Math.round((o.x + v[0] * a) * 100) / 100, Math.round((o.z + v[1] * a) * 100) / 100];
  return { ...rest, ankunft } as Ort;
}

/* ------------------------------------------------------------------------------------------------ */
/* Brettgasse (Nordwesten): Gasse in Ost-West-Richtung, je Rubrik eine Vierergruppe aus zwei Tischen je Seite.            */
/* ------------------------------------------------------------------------------------------------ */

const GASSE_Z = -27.6;
const GASSE_GRUPPEN: readonly { rubrik: TischRubrik; x: number; name: string }[] = [
  { rubrik: 'brett', x: -45.6, name: 'Brettspiele' },
  { rubrik: 'karten', x: -34, name: 'Kartenspiele' },
  { rubrik: 'familie', x: -22.4, name: 'Familienspiele' },
];
const RUBRIK_BASIS: Record<TischRubrik, number> = { brett: 0, karten: 4, familie: 8 };
const TISCH_RUBRIK_TITEL: Record<TischRubrik, string> = { brett: 'Brettspiel-Tisch', karten: 'Kartenspiel-Tisch', familie: 'Familienspiel-Tisch' };
/** Abstand der Tischreihen von der Gassenmitte. */
const REIHE = 4.2;

function brettgasseTische(): Ort[] {
  const out: Ort[] = [];
  for (const g of GASSE_GRUPPEN) {
    for (let k = 0; k < 4; k += 1) {
      const nord = k < 2;
      const x = g.x + (k % 2 === 0 ? -2.7 : 2.7);
      out.push(
        ort({
          id: `tisch-${g.rubrik}-${k + 1}`,
          name: `${TISCH_RUBRIK_TITEL[g.rubrik]} ${k + 1}`,
          art: 'tisch',
          rubrik: g.rubrik,
          platz: RUBRIK_BASIS[g.rubrik] + k,
          x,
          z: GASSE_Z + (nord ? -REIHE : REIHE),
          drehung: nord ? 0 : 180,
        }),
      );
    }
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------ */
/* Abenteuerviertel (Südosten): Portalplatz, sechs Torbögen in einem Hufeisen, offen nach Norden.                     */
/* ------------------------------------------------------------------------------------------------ */

const ABENTEUER: readonly { ziel: string; name: string; stil: string; x: number; z: number; drehung: 90 | 180 | 270 }[] = [
  { ziel: 'schneeball', name: 'Schneeballwiese', stil: 'schnee', x: 21.6, z: 27, drehung: 90 },
  { ziel: 'minigolf', name: 'Minigolf', stil: 'gruen', x: 21.6, z: 36.6, drehung: 90 },
  { ziel: 'kloetzchenland', name: 'Klötzchenland', stil: 'nether', x: 28.8, z: 45.6, drehung: 180 },
  { ziel: 'rumpelpfad', name: 'Rumpelpfad', stil: 'erde', x: 38.4, z: 45.6, drehung: 180 },
  { ziel: 'sammelfieber', name: 'Sammelfieber', stil: 'gold', x: 45.6, z: 36.6, drehung: 270 },
  { ziel: 'gipfelhuepfer', name: 'Gipfelhüpfer', stil: 'himmel', x: 45.6, z: 27, drehung: 270 },
];

/* ------------------------------------------------------------------------------------------------ */
/* Forschungslabor (Gelehrtenviertel im Südwesten): Fachwerkhaus als Fassade, dahinter eine offene Laborhalle.            */
/* ------------------------------------------------------------------------------------------------ */

const LABOR_Z = 47.6;
const LABOR: readonly { ziel: string; name: string; x: number }[] = [
  { ziel: 'brezelbach-3d', name: 'Mutschelland 3D', x: -46.4 },
  { ziel: 'dorf', name: 'Dorf Mutschelland', x: -40 },
  { ziel: 'spielwiese', name: 'Spielwiese', x: -33.6 },
  { ziel: 'bewegungslabor', name: 'Bewegungslabor', x: -27.2 },
  { ziel: 'vr-app', name: 'VR-App', x: -20.8 },
];

/** Die Flächen der Viertel, die der Hausgenerator freihalten muss (auf den Grundstücksraster ausgerichtet). */
export const BRETTGASSE_FLAECHE: Sperre = { x0: -51.6, z0: -39.6, x1: -15.6, z1: -15.6 };
export const PORTALPLATZ_FLAECHE: Sperre = { x0: 15.6, z0: 15.6, x1: 51.6, z1: 51.6 };
export const LABOR_FLAECHE: Sperre = { x0: -51.6, z0: 15.6, x1: -15.6, z1: 51.6 };
export const BIBLIOTHEK_FLAECHE: Sperre = { x0: -15.6, z0: 27.6, x1: -3.6, z1: 39.6 };
const RATHAUS_FLAECHE: Sperre = { x0: -24.4, z0: -8, x1: -10, z1: 8 };
const LADENZEILE_FLAECHE: Sperre = { x0: 27.6, z0: -15.6, x1: 51.6, z1: -3.6 };

export const ORTE: readonly Ort[] = [
  ...brettgasseTische(),
  ...ABENTEUER.map((p) =>
    ort({
      id: `portal-${p.ziel}`,
      name: p.name,
      art: 'portal',
      ziel: p.ziel,
      gruppe: 'abenteuer',
      stil: p.stil,
      flaeche: p.ziel === 'kloetzchenland' ? [2.4, 3.6] : [3.4, 4],
      x: p.x,
      z: p.z,
      drehung: p.drehung,
    }),
  ),
  ...LABOR.map((p) =>
    ort({ id: `portal-${p.ziel}`, name: p.name, art: 'portal', ziel: p.ziel, gruppe: 'experiment', stil: 'labor', flaeche: [3.4, 3.4], x: p.x, z: LABOR_Z, drehung: 180 }),
  ),
  // Die Bibliothek steht als Lerntor im Gelehrtenviertel östlich des Labors, an der Straße.
  ort({ id: 'portal-bibliothek', name: 'Bibliothek', art: 'portal', ziel: 'bibliothek', gruppe: 'lernen', stil: 'buch', flaeche: [3.4, 4], x: -12, z: 33.6, drehung: 90 }),
  ort({ id: 'ort-rathaus', name: 'Rathaus', art: 'ort', ort: 'rathaus', x: -11.4, z: 0, drehung: 90, abstand: 2.4 }),
  ort({ id: 'ort-turniertafel', name: 'Turniertafel', art: 'ort', ort: 'turniertafel', x: 5.2, z: -5.2, drehung: 270 }),
  ort({ id: 'ort-brett', name: 'Schwarzes Brett', art: 'ort', ort: 'brett', x: -5.2, z: -5.2, drehung: 90 }),
  ort({ id: 'ort-spiegel', name: 'Spiegel', art: 'ort', ort: 'spiegel', x: 33, z: -9.4, drehung: 0 }),
  ort({ id: 'ort-laden', name: 'Laden', art: 'ort', ort: 'laden', x: 45, z: -9.4, drehung: 0 }),
];

/** Reichweite in Metern, in der das Panel eines Ortes erscheint. */
export const ORT_REICHWEITE = 3;

export function naechsterOrt(x: number, z: number): Ort | null {
  let best: Ort | null = null;
  let d = ORT_REICHWEITE;
  for (const o of ORTE) {
    const e = Math.hypot(o.x - x, o.z - z);
    if (e <= d) {
      best = o;
      d = e;
    }
  }
  return best;
}

/** Der Ort mit dieser Kennung (`tisch-brett-1`, `portal-minigolf`, `ort-rathaus`). */
export function ortMitId(id: string): Ort | null {
  return ORTE.find((o) => o.id === id) ?? null;
}

/** Ankunftspunkt etwa 2 m vor einem Ort (frei von Blockern) oder `null` bei unbekannter Kennung. */
export function ankunftVon(ortId: string): [number, number] | null {
  const o = ortMitId(ortId);
  return o ? [o.ankunft[0], o.ankunft[1]] : null;
}

/** Das Spiel (gameId) an einem Tisch zu einem Zeitpunkt: reihum durch die Spiele der Rubrik, täglich neu (wie im Dorf). */
export function tischSpiel(o: Ort, jetztMs: number = Date.now()): string {
  if (o.art !== 'tisch') throw new Error(`${o.id} ist kein Tisch`);
  return tischSpielAm(o.platz, tischSlot(jetztMs)).id;
}

/* ------------------------------------------------------------------------------------------------ */
/* Bauen                                                                                          */
/* ------------------------------------------------------------------------------------------------ */

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';

function pflaster(b: Bau, x0: number, z0: number, x1: number, z1: number): void {
  for (let x = x0 + CELL / 2; x < x1; x += CELL) {
    for (let z = z0 + CELL / 2; z < z1; z += CELL) b.put(TOWN, 'road', [x, 0.03, z], 0, [CELL, 1, CELL]);
  }
}

/** Torbogen: zwei Steinpfeiler, Sturz und Wimpel; die Öffnung (3,6 m) bleibt begehbar, die Fläche zeichnet die Bühne. */
function bogen(b: Bau, x: number, z: number, laengsX: boolean, h: number): void {
  const a = 2.3;
  for (const s of [-1, 1]) {
    const px = laengsX ? x + s * a : x;
    const pz = laengsX ? z : z + s * a;
    b.put(CASTLE, 'wall-pillar', [px, 0, pz], 0, [1, h / 1.31, 1], true);
  }
  b.put(CASTLE, 'wall', [x, h, z], 0, laengsX ? [5.6, 0.8 / 1.31, 1] : [1, 0.8 / 1.31, 5.6]);
  b.put(CASTLE, 'flag-pennant', [x, h + 0.8, z], 0, CELL);
}

/** Klötzchenland-Portal: hoher Rahmen aus dunklen Blöcken (Holzblöcke, 4 breit, 5 hoch), innen 2,4 × 3,6 m. */
function kloetzchenRahmen(b: Bau, x: number, z: number, laengsX: boolean): void {
  const s = 1.2;
  const block = (lx: number, y: number) => {
    const px = laengsX ? x + lx : x;
    const pz = laengsX ? z : z + lx;
    b.put(TOWN, 'wall-wood-block', [px, y, pz], 0, s, true);
  };
  for (let i = 0; i < 4; i += 1) {
    block((i - 1.5) * s, 0);
    block((i - 1.5) * s, 4 * s);
  }
  for (let j = 1; j < 4; j += 1) {
    block(-1.5 * s, j * s);
    block(1.5 * s, j * s);
  }
}

function tisch(b: Bau, o: Ort & { art: 'tisch' }): void {
  b.put(TOWN, 'pillar-stone', [o.x, 0, o.z], 0, [4, 0.8, 4]);
  b.put(TOWN, 'planks', [o.x, 0.8, o.z], 0, [2, 3, 2], true);
  for (const s of [-1, 1]) b.put(TOWN, 'stall-bench', [o.x + s * 1.6, 0, o.z], 0, CELL * 0.8);
}

function baueBrettgasse(b: Bau): void {
  b.from = 'brettgasse';
  pflaster(b, BRETTGASSE_FLAECHE.x0 + 2.4, GASSE_Z - 3.6, BRETTGASSE_FLAECHE.x1 - 2.4, GASSE_Z + 3.6);
  for (const o of ORTE) if (o.art === 'tisch') tisch(b, o);
  for (const g of GASSE_GRUPPEN) {
    // Gruppenschild: Pfosten mit Banner am Anfang der Gruppe, Laternen zwischen den Gruppen.
    b.put(TOWN, 'pillar-wood', [g.x, 0, GASSE_Z], 0, [CELL * 1.2, CELL * 2.2, CELL * 1.2]);
    b.put(TOWN, g.rubrik === 'karten' ? 'banner-green' : 'banner-red', [g.x, CELL * 0.6, GASSE_Z], 90, CELL * 1.3);
  }
  for (const x of [-51, -39.8, -28.2, -17]) b.put(TOWN, 'lantern', [x, 0, GASSE_Z + 2.2], 0, CELL * 0.9);
  for (const x of [-51, -39.8, -28.2, -17]) b.put(TOWN, 'lantern', [x, 0, GASSE_Z - 2.2], 0, CELL * 0.9);
}

function baueAbenteuer(b: Bau): void {
  b.from = 'portalplatz';
  pflaster(b, 24, 24, 43.2, 43.2);
  for (const o of ORTE) {
    if (o.art !== 'portal' || o.gruppe !== 'abenteuer') continue;
    b.from = o.id;
    const laengsX = o.drehung === 180;
    if (o.ziel === 'kloetzchenland') kloetzchenRahmen(b, o.x, o.z, laengsX);
    else bogen(b, o.x, o.z, laengsX, 4.2);
  }
  b.from = 'portalplatz';
  b.put(TOWN, 'fountain-round', [33.6, 0, 31], 0, CELL * 0.9, true);
  for (const [x, z] of [[27, 22], [40, 22]] as const) b.put(TOWN, 'lantern', [x, 0, z], 0, CELL);
}

function baueLabor(b: Bau): void {
  b.from = 'labor';
  // Fassade: zwei Fachwerkhäuser (Erdgeschoss verputzt, Obergeschoss in Holz und vorkragend) mit einer Durchfahrt in der Mitte.
  const z0 = 17.5;
  const z1 = 22.5;
  const gap0 = -36;
  const gap1 = -31.2;
  const x0 = -46;
  const x1 = -21.2;
  for (const [a, c] of [[x0, gap0], [gap1, x1]] as const) {
    b.put(TOWN, 'wall-block', [(a + c) / 2, 0, (z0 + z1) / 2], 0, [c - a, 3, z1 - z0], true);
    b.put(TOWN, 'wall-wood-block', [(a + c) / 2, 3, (z0 + z1) / 2], 0, [c - a + 0.5, 3, z1 - z0 + 0.5]);
    for (let m = a + 1.4; m < c - 0.7; m += 2.4) {
      platte(b, 'wall-window-shutters', 'n', z0, m, 2.4, 0.4, 2.4);
      platte(b, 'wall-wood-window-shutters', 'n', z0 - 0.25, m, 2.4, 3.2, 2.4);
    }
  }
  // Sturz über der Durchfahrt.
  b.put(TOWN, 'wall-wood-block', [(gap0 + gap1) / 2, 3.6, (z0 + z1) / 2], 0, [gap1 - gap0 + 0.5, 2.4, z1 - z0 + 0.5]);
  satteldach(b, TOWN, 'roof-high', x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, 6, 2.8);
  b.put(TOWN, 'chimney', [x1 - 2.2, 8, (z0 + z1) / 2 - 0.4], 0, CELL * 0.9);
  b.put(TOWN, 'chimney', [x0 + 2.4, 8, (z0 + z1) / 2 + 0.4], 0, CELL * 0.9);
  // Turm am Westende mit Fahne.
  const top = turm(b, -47.6, 20, CELL * 1.9, 2);
  b.put(CASTLE, 'flag', [-47.6, top, 20], 0, CELL * 1.2);
  // Laborhalle: Mauern an West, Süd und Ost (Osten mit Lücke), Stützen und Dach über den Portalen.
  const wH = 3.6 / 1.31;
  for (let z = 25.2; z < 50.4; z += CELL) {
    b.put(CASTLE, 'wall', [-50.4, 0, z], 0, [CELL, wH, CELL], true);
    if (Math.abs(z - 36.4) > 3.4) b.put(CASTLE, 'wall', [-16.8, 0, z], 0, [CELL, wH, CELL], true);
  }
  for (let x = -49.2; x < -16; x += CELL) b.put(CASTLE, 'wall', [x, 0, 50.4], 0, [CELL, 4.8 / 1.31, CELL], true);
  for (const x of [-49.8, -43.2, -36.8, -30.4, -24, -17.4]) b.put(CASTLE, 'wall-pillar', [x, 0, 45.4], 0, [0.9, 4.6 / 1.31, 0.9]);
  satteldach(b, TOWN, 'roof-high', -51, 45.2, -16.2, 51, 4.6, 2.2);
  pflaster(b, -50.4, 23.5, -16.8, 50.4);
  for (const o of ORTE) {
    if (o.art !== 'portal' || o.gruppe !== 'experiment') continue;
    b.from = o.id;
    bogen(b, o.x, o.z, true, 3.8);
  }
  b.from = 'portal-bibliothek';
  bogen(b, -12, 33.6, false, 4.2);
  b.put(TOWN, 'stall-bench', [-9.6, 0, 37.4], 0, CELL * 0.8);
  b.put(TOWN, 'lantern', [-9.6, 0, 29.6], 0, CELL);
  b.put(TOWN, 'tree', [-6, 0, 33.6], 0, 3, true);
  b.from = 'labor';
  for (const [x, z] of [[-44, 28], [-23, 28], [-44, 38], [-23, 38]] as const) {
    b.put(TOWN, 'lantern', [x, 0, z], 0, CELL);
  }
  // Labortisch und Fässer als Kulisse der Halle.
  b.put(TOWN, 'planks', [-33.6, 0.9, 30], 0, [3.2, 3, 1.6], true);
  b.put(TOWN, 'pillar-stone', [-35, 0, 30], 0, [4, 0.9, 4]);
  b.put(TOWN, 'pillar-stone', [-32.2, 0, 30], 0, [4, 0.9, 4]);
  b.put('platformer-kit', 'barrel', [-45, 0, 27], 0, CELL * 0.7);
  b.put('platformer-kit', 'barrel', [-44.2, 0, 28.2], 0, CELL * 0.7);
  b.put('platformer-kit', 'crate', [-21.5, 0, 27], 0, CELL * 0.8);
}

function baueMarktOrte(b: Bau): void {
  // Rathaus: steinerner Saalbau mit Satteldach, Uhrturm vor der Mitte, Türen links und rechts.
  b.from = 'rathaus';
  const r = RATHAUS_FLAECHE;
  b.put(TOWN, 'wall-block', [(r.x0 + r.x1 - 2) / 2, 0, 0], 0, [r.x1 - r.x0 - 2.4, 7.2, 14.4], true);
  satteldach(b, TOWN, 'roof-high', r.x0 - 0.4 - 2.2, -7.4, r.x1 - 2.4 - 0.1, 7.4, 7.2, 3.6);
  const top = turm(b, -13.6, 0, CELL * 1.5, 2);
  b.put(CASTLE, 'flag', [-13.6, top, 0], 0, CELL);
  for (const m of [-4.8, 4.8]) {
    platte(b, 'wall-doorway-round', 'o', r.x1 - 2.4, m, 2.4, 0, 3);
    platte(b, 'wall-window-shutters', 'o', r.x1 - 2.4, m, 2.4, 3.6, 3);
  }
  for (const m of [-2.4, 2.4]) platte(b, 'wall-window-shutters', 'o', r.x1 - 2.4, m, 2.4, 3.6, 3);
  for (const s of [-1, 1]) b.put(TOWN, 'banner-red', [r.x1 - 2.1, 0, s * 8.4], 0, CELL);

  // Turniertafel (Gestell mit großer Holztafel) und Schwarzes Brett (Pfosten mit Brettern) rund um den Brunnen.
  b.from = 'turniertafel';
  for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [5.2, 0, -5.2 + s * 1.7], 0, [CELL * 0.8, CELL * 1.6, CELL * 0.8], true);
  b.put(TOWN, 'wall-wood-block', [5.2, 1.0, -5.2], 0, [0.3, 1.9, 3.4]);
  b.put(TOWN, 'banner-green', [4.8, 1.6, -5.2], 0, CELL * 0.7);
  b.from = 'schwarzes-brett';
  for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [-5.2, 0, -5.2 + s * 1.2], 0, [CELL * 0.8, CELL * 1.5, CELL * 0.8], true);
  b.put(TOWN, 'wall-wood-block', [-5.2, 1.0, -5.2], 0, [0.3, 1.5, 2.6]);
  b.put('platformer-kit', 'sign', [-4.9, 1.4, -5.2], 90, CELL * 0.9);

  // Wegweiser am Brunnen: Pfosten mit vier Schildern in die vier Viertel.
  b.from = 'wegweiser';
  b.put(TOWN, 'pillar-wood', [2.6, 0, 2.6], 0, [CELL * 0.7, CELL * 1.8, CELL * 0.7], true);
  for (const [i, rot] of ([0, 90, 180, 270] as const).entries()) b.put('platformer-kit', 'sign', [2.6, 1.5 + i * 0.25, 2.6], rot, CELL * 0.9);
}

function baueKirchviertel(b: Bau): void {
  b.from = 'spiegel';
  // Spiegel: Steinrahmen mit rundem Fenster.
  for (const s of [-1, 1]) b.put(TOWN, 'pillar-stone', [33 + s * 1.2, 0, -9.4], 0, [CELL * 0.8, CELL * 1.6, CELL * 0.8], true);
  b.put(TOWN, 'wall-window-round', [33, 0.6, -9.4], 0, [CELL * 0.8, CELL * 0.8, CELL * 0.8]);
  b.put(TOWN, 'wall-block-half', [33, 3.6, -9.4], 0, [3.2, 0.5, 0.8]);
  b.from = 'laden';
  // Laden: zwei Marktstände mit Kisten und Fass.
  b.put(TOWN, 'stall-red', [44, 0, -10.6], 0, CELL * 1.3, true);
  b.put(TOWN, 'stall-green', [47, 0, -10.6], 0, CELL * 1.3, true);
  b.put('platformer-kit', 'crate', [49.4, 0, -9.6], 0, CELL * 0.7);
  b.put('platformer-kit', 'barrel', [41.6, 0, -9.6], 0, CELL * 0.7);
  b.put(TOWN, 'lantern', [39, 0, -7.2], 0, CELL);
  b.put(TOWN, 'lantern', [27.8, 0, -7.2], 0, CELL);
}

export function baueOrte(b: Bau): Sperre[] {
  baueBrettgasse(b);
  baueAbenteuer(b);
  baueLabor(b);
  baueMarktOrte(b);
  baueKirchviertel(b);
  return [BRETTGASSE_FLAECHE, PORTALPLATZ_FLAECHE, LABOR_FLAECHE, BIBLIOTHEK_FLAECHE, RATHAUS_FLAECHE, LADENZEILE_FLAECHE];
}

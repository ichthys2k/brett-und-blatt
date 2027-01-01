import { tischSlot, tischSpielAm, type TischRubrik } from '@brett-und-blatt/world-dorf/tische';
import { STADT_NEU } from './stadtNeu/an';
import { baueRathausSaal, BIBLIOTHEK_PORTAL, RATHAUS_FLAECHE } from './rathaus';
import { Bau, bannerLage, platte, satteldach, turm } from './bau';
import { baueFahnenmasten } from './fahnen';
import { fachwerkhaus, type HausSpec } from './haus';
import { ortschaft, type OrtschaftId } from './ortschaften';
import { KARTEN_ORTE, type KartenOrt } from './kartenorte';
import { PORTAL_DEKO, SCHNEEMAENNER } from './portalDeko';
import { CELL } from './spec';
import type { Sperre } from './stadt';


/*
 * Orte der Stadt (Lobby-Umbau, #2161): zwölf Spieltische in der Brettgasse, Portale im Abenteuerviertel, im Forschungslabor
 * (Experimente) und im Gelehrtenviertel sowie die Plätze am Markt und im Kirchviertel (Rathaus, Turniertafel, Schwarzes Brett,
 * Spiegel, Laden). Reine Daten und Bauplan; die Bühne zeigt in der Nähe ein Panel, die Web-App öffnet Spiel, Portal oder
 * Ort (`onSitAtTable`, `onUsePortal`, `onPlaceAction`). Die Portal-Kennungen (`ziel`) sind ein fester Vertrag mit der Web-App.
 */

export type PortalGruppe = 'abenteuer' | 'experiment' | 'lernen' | 'ortschaft';
export type OrtName = 'rathaus' | 'turniertafel' | 'brett' | 'spiegel' | 'laden' | 'graben';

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
/* Abenteuerviertel (Südosten): Portalplatz, Tore ringsum; im Norden bleibt in der Mitte der Zugang frei.          */
/* ------------------------------------------------------------------------------------------------ */

const ABENTEUER_ALT: readonly { ziel: string; name: string; stil: string; x: number; z: number; drehung: 0 | 90 | 180 | 270 }[] = [
  { ziel: 'schneeball', name: 'Schneeball Royale: Arena', stil: 'schnee', x: 21.6, z: 27, drehung: 90 },
  { ziel: 'minigolf', name: 'Minigolf', stil: 'gruen', x: 21.6, z: 36.6, drehung: 90 },
  { ziel: 'kloetzchenland', name: 'Klötzchenland', stil: 'nether', x: 33.6, z: 45.6, drehung: 180 },
  { ziel: 'rumpelpfad', name: 'Rumpelpfad', stil: 'erde', x: 42, z: 45.6, drehung: 180 },
  { ziel: 'sammelfieber', name: 'Sammelfieber', stil: 'gold', x: 45.6, z: 36.6, drehung: 270 },
  { ziel: 'gipfelhuepfer', name: 'Gipfelhüpfer', stil: 'himmel', x: 45.6, z: 27, drehung: 270 },
  // Die zwei Strategie-Welten im Norden; die Schneeball-Arena steht bewusst weit vom Tor zum Schneeball Royale.
  { ziel: 'farbenland', name: 'Farbenland', stil: 'farbe', x: 26.4, z: 18, drehung: 0 },
  { ziel: 'schneeball-arena', name: 'Schneeball-Arena', stil: 'arena', x: 40.8, z: 18, drehung: 0 },
];

/* In der neuen Stadt liegt der Minigolf-Park direkt vor dem Nordtor: Sein Tor entfällt, das Tor von Schneeball Royale rückt an
   dessen Platz. */
const GOLFTOR = ABENTEUER_ALT.find((p) => p.ziel === 'minigolf')!;
const ABENTEUER = STADT_NEU
  ? ABENTEUER_ALT.filter((p) => p !== GOLFTOR).map((p) => (p.ziel === 'schneeball' ? { ...p, x: GOLFTOR.x, z: GOLFTOR.z, drehung: GOLFTOR.drehung } : p))
  : ABENTEUER_ALT;

/* ------------------------------------------------------------------------------------------------ */
/* Forschungslabor (Gelehrtenviertel im Südwesten): Fachwerkhaus als Fassade, dahinter eine offene Laborhalle.            */
/* ------------------------------------------------------------------------------------------------ */

const LABOR_Z = 47.6;
const LABOR: readonly { ziel: string; name: string; x: number; stil: string }[] = [
  { ziel: 'brezelbach-3d', name: 'Mutschelland 3D', x: -46.4, stil: 'exp-mutschel' },
  { ziel: 'dorf', name: 'Dorf Mutschelland', x: -40, stil: 'exp-dorf' },
  { ziel: 'spielwiese', name: 'Spielwiese', x: -33.6, stil: 'exp-wiese' },
  { ziel: 'bewegungslabor', name: 'Bewegungslabor', x: -27.2, stil: 'exp-bewegung' },
  { ziel: 'vr-app', name: 'VR-App', x: -20.8, stil: 'exp-vr' },
];

/* Die Kleinstädte und Dörfer: je ein Portal am Nordrand des Platzes; die Kennung ist die Spiel-Kennung. */
const ORTSPORTALE: readonly { ziel: string; name: string; stil: string; ort: OrtschaftId }[] = [
  { ziel: 'pairs', name: 'Paare finden', stil: 'tracht', ort: 'betzingen' },
  { ziel: 'whisper-wood', name: 'Flüsterwald', stil: 'fluester', ort: 'pfullingen' },
  { ziel: 'color-and-shape', name: 'Farbe & Form', stil: 'farbform', ort: 'metzingen' },
  { ziel: 'marketplace', name: 'Marktplatz', stil: 'kraemer', ort: 'eningen' },
  { ziel: 'treasure-ladder', name: 'Die Schatzleiter', stil: 'schlange', ort: 'wannweil' },
  { ziel: 'color-sorter', name: 'Narrenhof', stil: 'obst', ort: 'rommelsbach' },
  { ziel: 'grafschaft', name: 'Grafschaft', stil: 'kirchort', ort: 'sondelfingen' },
  { ziel: 'black-peter', name: 'Schwarzer Peter', stil: 'hutzel', ort: 'ohmenhausen' },
  { ziel: 'monastery-garden', name: 'Klostergarten', stil: 'tulpen', ort: 'goenningen' },
  { ziel: 'mill', name: 'Mühle', stil: 'rom', ort: 'altenburg' },
  { ziel: 'duck-rally', name: 'Enten-Rallye', stil: 'neckar', ort: 'mittelstadt' },
  { ziel: 'knowledge-wheel', name: 'Wissensrad', stil: 'campus', ort: 'hohbuch' },
  { ziel: 'kniffel', name: 'Würfelblock', stil: 'wuerfel', ort: 'orschelhagen' },
  { ziel: 'chess', name: 'Schach', stil: 'schach', ort: 'oferdingen' },
  { ziel: 'dominoes', name: 'Domino', stil: 'domino', ort: 'sickenhausen' },
  { ziel: 'turnip-patch', name: 'Rübenacker', stil: 'ruebe', ort: 'degerschlacht' },
  { ziel: 'market-stalls', name: 'Marktstände', stil: 'markttag', ort: 'reicheneck' },
  { ziel: 'who-has', name: 'Wer hat …?', stil: 'kette', ort: 'bronnweiler' },
  { ziel: 'fruit-bell', name: 'Obstglocke', stil: 'obstglocke', ort: 'glems' },
];

/** Portal-Kennung eines Kartenorts; die Burg behält die bisherige. */
const figurZiel = (id: KartenOrt['id']): string => (id === 'burg' ? 'figurenzauber' : `figurenzauber-${id}`);

/** Die Flächen der Viertel, die der Hausgenerator freihalten muss (auf den Grundstücksraster ausgerichtet). */
/** Rahmen des Klötzchenland-Portals aus dunklen Blöcken (Kantenlänge, Spalten, Zeilen); die Bühne zeichnet ihn. */
export const KLOETZ_RAHMEN = { s: 1.25, spalten: 6, zeilen: 8 } as const;

export const BRETTGASSE_FLAECHE: Sperre = { x0: -51.6, z0: -39.6, x1: -3.6, z1: -15.6 };
/** Allee vom Markt zum Portalplatz und Laborweg vom Markt zum Forschungslabor (je ein Grundstück). */
export const ALLEE_FLAECHE: Sperre = { x0: 3.6, z0: 15.6, x1: 15.6, z1: 27.6 };
export const LABORWEG_FLAECHE: Sperre = { x0: -39.6, z0: 3.6, x1: -27.6, z1: 15.6 };
export const PORTALPLATZ_FLAECHE: Sperre = { x0: 15.6, z0: 15.6, x1: 51.6, z1: 51.6 };
export const LABOR_FLAECHE: Sperre = { x0: -51.6, z0: 15.6, x1: -15.6, z1: 51.6 };
export const BIBLIOTHEK_FLAECHE: Sperre = { x0: -15.6, z0: 27.6, x1: -3.6, z1: 39.6 };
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
      flaeche: p.ziel === 'kloetzchenland' ? [KLOETZ_RAHMEN.spalten * KLOETZ_RAHMEN.s - 2 * KLOETZ_RAHMEN.s, (KLOETZ_RAHMEN.zeilen - 2) * KLOETZ_RAHMEN.s] : [3.4, 4],
      x: p.x,
      z: p.z,
      drehung: p.drehung,
    }),
  ),
  ...LABOR.map((p) =>
    ort({ id: `portal-${p.ziel}`, name: p.name, art: 'portal', ziel: p.ziel, gruppe: 'experiment', stil: p.stil, flaeche: [3.4, 3.4], x: p.x, z: LABOR_Z, drehung: 180 }),
  ),
  // Figurenzauber: je ein Portal an den beiden Kartenorten (`kartenorte.ts`).
  ...KARTEN_ORTE.map((k) =>
    ort({ id: `portal-${figurZiel(k.id)}`, name: `Figurenzauber: ${k.name}`, art: 'portal', ziel: figurZiel(k.id), gruppe: 'ortschaft', stil: 'schloss', flaeche: [3.4, 4], x: k.eingang.x, z: k.eingang.z, drehung: k.eingang.drehung }),
  ),
  ...ORTSPORTALE.map((p) => {
    const o = ortschaft(p.ort);
    return ort({ id: `portal-${p.ziel}`, name: p.name, art: 'portal', ziel: p.ziel, gruppe: 'ortschaft', stil: p.stil, flaeche: [3.4, 4], x: o.x, z: o.z - o.platz - 1, drehung: 0 });
  }),
  // Die Bibliothek steht als Lerntor hinten im Saal des Rathauses.
  ort({ id: 'portal-bibliothek', name: 'Bibliothek', art: 'portal', ziel: 'bibliothek', gruppe: 'lernen', stil: 'buch', flaeche: [3.4, 4], x: BIBLIOTHEK_PORTAL.x, z: BIBLIOTHEK_PORTAL.z, drehung: 90 }),
  ort({ id: 'ort-rathaus', name: 'Rathaus', art: 'ort', ort: 'rathaus', x: -11.4, z: 0, drehung: 90, abstand: 2.4 }),
  ort({ id: 'ort-turniertafel', name: 'Turniertafel', art: 'ort', ort: 'turniertafel', x: 5.2, z: -5.2, drehung: 270 }),
  ort({ id: 'ort-brett', name: 'Schwarzes Brett', art: 'ort', ort: 'brett', x: -5.2, z: -5.2, drehung: 90 }),
  ort({ id: 'ort-spiegel', name: 'Spiegel', art: 'ort', ort: 'spiegel', x: 33, z: -9.4, drehung: 0 }),
  ort({ id: 'ort-laden', name: 'Laden', art: 'ort', ort: 'laden', x: 45, z: -9.4, drehung: 0 }),
  // Maulwurf Mats an der Straße zum Gartentor; dahinter liegen die Wiesen, auf denen gegraben wird.
  ort({ id: 'ort-graben', name: 'Graben mit Mats', art: 'ort', ort: 'graben', x: 53.4, z: 4.6, drehung: 180 }),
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
const PLAT = 'platformer-kit';

function pflaster(b: Bau, x0: number, z0: number, x1: number, z1: number): void {
  for (let x = x0 + CELL / 2; x < x1; x += CELL) {
    for (let z = z0 + CELL / 2; z < z1; z += CELL) b.put(TOWN, 'road', [x, 0.03, z], 0, [CELL, 1, CELL]);
  }
}

/** Torbogen: zwei Steinpfeiler, Sturz und Wimpel; die Öffnung (3,6 m) bleibt begehbar, die Fläche zeichnet die Bühne. `aufsatz`: Mauerstück über dem Sturz als Träger eines Schilds. */
function bogen(b: Bau, x: number, z: number, laengsX: boolean, h: number, aufsatz = 0): void {
  const a = 2.3;
  for (const s of [-1, 1]) {
    const px = laengsX ? x + s * a : x;
    const pz = laengsX ? z : z + s * a;
    b.put(CASTLE, 'wall-pillar', [px, 0, pz], 0, [1, h / 1.31, 1], true);
  }
  b.put(CASTLE, 'wall', [x, h, z], 0, laengsX ? [5.6, 0.8 / 1.31, 1] : [1, 0.8 / 1.31, 5.6]);
  if (aufsatz > 0) b.put(CASTLE, 'wall', [x, h + 0.8, z], 0, laengsX ? [5.6, aufsatz / 1.31, 1] : [1, aufsatz / 1.31, 5.6]);
  else b.put(CASTLE, 'flag-pennant', [x, h + 0.8, z], 0, CELL);
}

/** Klötzchenland-Portal: Blockrahmen; die Blöcke zeichnet die Bühne dunkel (Kollision hier als vier Kästen). */
function kloetzchenRahmen(b: Bau, x: number, z: number, laengsX: boolean): void {
  const { s, spalten, zeilen } = KLOETZ_RAHMEN;
  const halbB = (spalten * s) / 2;
  const t = s / 2;
  const kasten = (a0: number, a1: number, y: number) => {
    void y;
    if (laengsX) b.block(x + a0, z - t, x + a1, z + t);
    else b.block(x - t, z + a0, x + t, z + a1);
  };
  kasten(-halbB, -halbB + s, 0);
  kasten(halbB - s, halbB, 0);
  kasten(-halbB + s, halbB - s, 0);
}

/** Hilfen für Portale aus Kenney-Teilen: Orte relativ zur Mitte (quer zur Öffnung, in die Tiefe). */
function lage(x: number, z: number, laengsX: boolean) {
  return (da: number, dd: number): [number, number] => (laengsX ? [x + da, z + dd] : [x + dd, z + da]);
}

type V3 = [number, number, number];

/** Zeichen neben den Toren der Dörfer: Paket, Modell, Maßstab. */
const ORTSZEICHEN: Readonly<Record<string, readonly [string, string, number]>> = {
  marketplace: ['survival-kit', 'box', CELL * 1.4],
  'treasure-ladder': ['survival-kit', 'chest', CELL * 1.4],
  'color-sorter': ['nature-kit', 'flower_redA', 4],
  grafschaft: ['castle-kit', 'flag', CELL],
  'black-peter': ['survival-kit', 'barrel', CELL * 1.4],
  'monastery-garden': ['nature-kit', 'flower_yellowA', 4],
  mill: ['nature-kit', 'statue_obelisk', 2.4],
  'duck-rally': ['nature-kit', 'lily_large', 3],
  figurenzauber: ['castle-kit', 'flag-pennant', CELL],
  'figurenzauber-altstadt': ['castle-kit', 'flag-pennant', CELL],
  'figurenzauber-schule': ['castle-kit', 'flag-pennant', CELL],
  'knowledge-wheel': ['fantasy-town-kit', 'lantern', CELL],
};

function portalKenney(b: Bau, o: Ort & { art: 'portal' }): void {
  const laengsX = o.drehung === 180 || o.drehung === 0;
  const at = lage(o.x, o.z, laengsX);
  const lang: 0 | 90 = laengsX ? 0 : 90;
  // Tiefenrichtung nach vorn (zur Seite, aus der man kommt).
  const v = VORN[o.drehung]!;
  const vor = (d: number) => (laengsX ? d * v[1]! : d * v[0]!);
  const put = (kit: string, m: string, da: number, y: number, dd: number, sc: number | V3, solid = false, rot: 0 | 90 | 180 | 270 = 0) => {
    const [px, pz] = at(da, vor(dd));
    b.put(kit, m, [px, y, pz], rot, sc, solid);
  };
  const saeulen = (kit: string, m: string, sc: V3, n: number, uh: number, a = 2.5) => {
    for (const sg of [-1, 1]) for (let i = 0; i < n; i += 1) put(kit, m, sg * a, i * uh * sc[1], 0, sc, true);
  };
  const reihe = (kit: string, m: string, sc: V3, y: number, quer: readonly number[], solid = false) => {
    for (const q of quer) put(kit, m, q, y, 0, sc, solid, lang);
  };
  switch (o.ziel) {
    case 'schneeball':
      saeulen(PLAT, 'block-snow', [1.5, 1.3, 1.5], 3, 1);
      reihe(PLAT, 'block-snow-long', [1.5, 0.9, 1.4], 3.9, [-1.55, 1.55]);
      for (const sg of [-1, 1]) {
        put(PLAT, 'tree-pine-snow', sg * 4.4, 0, 0.4, 3.2, true);
        put(PLAT, 'tree-pine-snow-small', sg * 3.7, 0, 1.9, 2.6, true);
      }
      break;
    case 'minigolf':
      saeulen(PLAT, 'block-grass', [1.5, 1.3, 1.5], 3, 1);
      reihe(PLAT, 'block-grass-long', [1.5, 0.9, 1.4], 3.9, [-1.55, 1.55]);
      for (const sg of [-1, 1]) put('minigolf-kit', 'flag-red', sg * 2.5, 4.8, 0, 3.4);
      put('minigolf-kit', 'hole-round', 0, 0.03, 2.2, 2.6);
      put('minigolf-kit', 'ball-red', 1.2, 0.2, 2.9, 12);
      put('minigolf-kit', 'windmill', 5.4, 0, 0.8, 2.8, true, lang);
      break;
    case 'rumpelpfad':
      saeulen(PLAT, 'crate-strong', [3, 3, 3], 2, 0.6, 2.6);
      reihe(PLAT, 'crate-strong', [3, 3, 3], 3.6, [-2.6, 0, 2.6]);
      put(PLAT, 'saw', 0, 5.4, 0, 3.4);
      for (const sg of [-1, 1]) {
        put(PLAT, 'trap-spikes', sg * 1.2, 0, 2, 3);
        put(PLAT, 'block-moving', sg * 4.4, 0, 0.6, 3.2, true);
      }
      break;
    case 'sammelfieber':
      saeulen(PLAT, 'crate', [2.6, 2.6, 2.6], 3, 0.5);
      reihe(PLAT, 'chest', [2.6, 2.6, 2.6], 3.9, [-2.6, -1.3, 0, 1.3, 2.6]);
      put(PLAT, 'coin-gold', 0, 5.2, 0, 5.5);
      for (const sg of [-1, 1]) {
        put(PLAT, 'coin-gold', sg * 2.5, 5.2, 0, 3.2);
        put(PLAT, 'barrel', sg * 3.9, 0, 1.2, 2.6, true);
        put(PLAT, 'crate', sg * 4.2, 0, 0.1, 2.4, true);
        put(PLAT, 'jewel', sg * 1.6, 0.02, 2.2, 3.2);
      }
      break;
    case 'gipfelhuepfer':
      saeulen('nature-kit', 'cliff_block_rock', [1.6, 1.6, 1.6], 3, 1, 2.5);
      reihe('nature-kit', 'cliff_blockHalf_rock', [1.6, 1.6, 1.6], 4.8, [-3.2, -1.6, 0, 1.6, 3.2]);
      put('nature-kit', 'rock_tallA', -3, 5.6, 0, 3.4);
      put('nature-kit', 'rock_tallB', 3, 5.6, 0, 3.4);
      put(CASTLE, 'flag', 0, 5.6, 0, 4);
      put('hexagon-kit', 'stone-mountain', 0, 0, -4.5, 6);
      break;
    case 'farbenland':
      // Blumen, an denen man im Spiel Farbe sammelt; Tor, Pinsel und Töpfe stehen in `portalDeko.ts`.
      for (const sg of [-1, 1]) {
        for (const [da, dd] of [[4.2, 2.2], [4.9, 1.4], [4.6, -0.4], [3.6, 2.9]] as const) put(PLAT, 'flowers', sg * da, 0, dd, 1.9);
      }
      break;
    case 'schneeball-arena':
      // Zwei Zinnentürme mit Wehrgang als Tor, davor je zwei Schneemänner; Fahnen und Ofen stehen in `portalDeko.ts`.
      for (const sg of [-1, 1]) {
        put(CASTLE, 'tower-square-base', sg * 2.9, 0, 0, 1.6, true);
        put(CASTLE, 'tower-square-mid', sg * 2.9, 1.616, 0, 1.6);
        put(CASTLE, 'tower-square-top', sg * 2.9, 3.232, 0, 1.6);
      }
      put(CASTLE, 'wall', 0, 3.6, 0, [4.2, 0.9, 0.9], false, 0);
      for (const [a, d] of SCHNEEMAENNER) put('holiday-kit', 'snowman', a, 0.16, d, 1.6, true);
      break;
    case 'pairs':
      // Trachtenfiguren beiderseits des Tors.
      bogen(b, o.x, o.z, laengsX, 4.2);
      for (const sg of [-1, 1]) {
        put('mini-shop', 'mannequin', sg * 3.4, 0, 0.6, 2.4, true);
        // Vorn am Pfeiler (Mitte 2,3 neben dem Tor, einen halben Meter tief).
        const [px, pz] = at(sg * 2.3, vor(0.5));
        const fahne = bannerLage(px, pz, laengsX ? (v[1] > 0 ? 's' : 'n') : v[0] > 0 ? 'o' : 'w', CELL);
        b.put(TOWN, 'banner-red', [fahne.x, 0.2, fahne.z], fahne.rotY, CELL);
      }
      break;
    case 'whisper-wood':
      bogen(b, o.x, o.z, laengsX, 4.2);
      for (const sg of [-1, 1]) {
        put('nature-kit', 'tree_pineRoundA', sg * 3.9, 0, -0.4, 4.5, true);
        put('nature-kit', 'mushroom_redGroup', sg * 2.9, 0, 0.8, 4);
      }
      break;
    case 'marketplace':
    case 'treasure-ladder':
    case 'color-sorter':
    case 'grafschaft':
    case 'black-peter':
    case 'monastery-garden':
    case 'mill':
    case 'duck-rally':
    case 'figurenzauber':
    case 'figurenzauber-altstadt':
    case 'figurenzauber-schule':
    case 'knowledge-wheel': {
      // Ein Tor und daneben zwei Zeichen des Spiels.
      bogen(b, o.x, o.z, laengsX, 4.2);
      const [kit, m, s] = ORTSZEICHEN[o.ziel]!;
      for (const sg of [-1, 1]) put(kit, m, sg * 3.4, 0, 0.4, s, true);
      break;
    }
    case 'color-and-shape':
      bogen(b, o.x, o.z, laengsX, 4.2);
      for (const [a, m] of [[-4.4, 'stall-red'], [4.4, 'stall-green']] as const) put(TOWN, m, a, 0, 0, CELL, true, 90);
      break;
    default:
      bogen(b, o.x, o.z, laengsX, 4.2);
  }
  // Eigene Aufbauten (die Bühne zeichnet sie): hier nur ihre Hindernisse.
  for (const [a0, d0, a1, d1] of PORTAL_DEKO[o.ziel]?.blocker ?? []) {
    const [x0, z0] = at(a0, vor(d0));
    const [x1, z1] = at(a1, vor(d1));
    b.block(x0, z0, x1, z1);
  }
}

function tisch(b: Bau, o: Ort & { art: 'tisch' }): void {
  b.put(TOWN, 'pillar-stone', [o.x, 0, o.z], 0, [4, 0.8, 4]);
  b.put(TOWN, 'planks', [o.x, 0.8, o.z], 0, [2, 3, 2], true);
  for (const s of [-1, 1]) b.put(TOWN, 'stall-bench', [o.x + s * 1.6, 0, o.z], 0, CELL * 0.8);
  // Schildpfosten hinter dem Tisch; das Schild mit dem Spielnamen zeichnet die Bühne.
  const p = tischSchildLage(o);
  b.put(TOWN, 'pillar-wood', [p.x, 0, p.z], 0, [CELL * 0.5, 2.3, CELL * 0.5]);
}

/** Lage des Schilds am Tisch: hinter dem Tisch, zur Gasse gedreht (Mitte in Metern über dem Boden `y`). */
export function tischSchildLage(o: Ort): { x: number; y: number; z: number; drehung: number } {
  const v = VORN[o.drehung]!;
  return { x: o.x - v[0]! * 1.15, y: 2.6, z: o.z - v[1]! * 1.15, drehung: o.drehung };
}

/** Pfosten mit Querbalken über der Gasse (Träger der Gruppenschilder). */
function portalgalgen(b: Bau, x: number, z: number): void {
  for (const sg of [-1, 1]) b.put(TOWN, 'pillar-wood', [x, 0, z + sg * 2.4], 0, [CELL * 1.2, 5.4, CELL * 1.2], true);
  b.put(TOWN, 'wall-wood-block', [x, 4.4, z], 0, [0.6, 0.7, 5.6]);
  b.put(TOWN, 'banner-red', [x, 3.3, z + 2.4], 0, CELL);
}

/** Die Häuser an der Brettgasse samt Gasthaus. Auch `fachwerk/` liest sie (neue Häuser unter `stadt=neu`). */
export const BRETTGASSE_HAEUSER: readonly (HausSpec & { from: string })[] = [
  ...[-48, -40, -32, -24, -16].map((cx, i) => ({ from: 'brettgasse-haeuser', cx, cz: -36.6, w: 6.8, d: 6, front: 's' as const, etagen: (i % 3 === 2 ? 1 : 2) as 1 | 2, dachH: 2.2 + (i % 2) * 0.5 })),
  ...[-48, -40, -32, -24, -16, -8].map((cx, i) => ({ from: 'brettgasse-haeuser', cx, cz: -18.3, w: 6.8, d: 5.4, front: 'n' as const, etagen: (i % 2 ? 1 : 2) as 1 | 2, dachH: 2.2 + (i % 3) * 0.3 })),
  { from: 'gasthaus', cx: -8.2, cz: -33.6, w: 8.2, d: 7.2, front: 's', dachH: 3.2 },
];

function baueBrettgasse(b: Bau): void {
  b.from = 'brettgasse';
  pflaster(b, -49.2, GASSE_Z - 4.8, -3.6, GASSE_Z + 4.8);
  for (const o of ORTE) if (o.art === 'tisch') tisch(b, o);
  for (const g of GASSE_GRUPPEN) portalgalgen(b, g.x, GASSE_Z);
  for (const x of [-51, -39.8, -28.2, -17, -8]) b.put(TOWN, 'lantern', [x, 0, GASSE_Z + 3], 0, CELL * 0.9);
  for (const x of [-51, -39.8, -28.2, -17, -8]) b.put(TOWN, 'lantern', [x, 0, GASSE_Z - 3], 0, CELL * 0.9);
  // Häuserzeilen beiderseits der Gasse (Fachwerk, Tür zur Gasse); am Ostende das Gasthaus.
  for (const h of BRETTGASSE_HAEUSER) fachwerkhaus(b, h);
  // Schachturm: Wahrzeichen der Brettgasse, vom Markt aus zu sehen.
  b.from = 'schachturm';
  const s = CELL * 1.6;
  b.put(CASTLE, 'tower-square-base', [-10, 0, -45], 0, s, true);
  let y = 1.01 * s;
  for (let i = 0; i < 3; i += 1) {
    b.put(CASTLE, 'tower-square-mid', [-10, y, -45], 0, s);
    y += 1.01 * s;
  }
  b.put(CASTLE, 'tower-square-top', [-10, y, -45], 0, s);
  b.put(CASTLE, 'flag', [-10, y + 1.2, -45], 0, CELL * 1.4);
  b.put(TOWN, 'banner-red', [-10 + 2.0, 4, -45], 0, CELL * 2);
  b.put(TOWN, 'tree', [-14, 0, -44], 0, 3.2, true);
  b.put(TOWN, 'tree', [-6, 0, -44], 0, 3, true);
}

function baueAbenteuer(b: Bau): void {
  b.from = 'portalplatz';
  pflaster(b, 24, 16.8, 43.2, 48);
  for (const o of ORTE) {
    if (o.art !== 'portal' || o.gruppe !== 'abenteuer') continue;
    b.from = o.id;
    if (o.ziel === 'kloetzchenland') kloetzchenRahmen(b, o.x, o.z, o.drehung === 180);
    else portalKenney(b, o);
  }
  b.from = 'portalplatz';
  b.put(TOWN, 'fountain-round', [33.6, 0, 31], 0, CELL * 0.9, true);
  for (const [x, z] of [[31.9, 17.4], [35.3, 17.4], [29, 40], [38.5, 40], [24.5, 44]] as const) b.put(TOWN, 'lantern', [x, 0, z], 0, CELL);
  // Portalwächterhütte und Kisten in der Südwestecke, Bäume und Hecken an den Rändern.
  b.put(TOWN, 'stall-red', [25.2, 0, 46.2], 0, CELL * 1.3, true);
  b.put(PLAT, 'crate', [27.8, 0, 46.4], 0, CELL * 0.8, true);
  b.put(PLAT, 'barrel', [22.8, 0, 46.6], 0, CELL * 0.7, true);
  b.put(TOWN, 'stall-bench', [28.6, 0, 40.6], 90, CELL * 0.8);
  b.put(TOWN, 'stall-bench', [38.6, 0, 40.6], 90, CELL * 0.8);
  for (const [x, z] of [[17.5, 18], [17.5, 52], [49.5, 18], [49.5, 52], [17, 30], [17, 42], [50.5, 31], [50.5, 42], [30, 53], [38, 53]] as const) b.put(TOWN, 'tree-high', [x, 0, z], 0, 2.6, true);
  for (const [x, z] of [[19, 24], [48.5, 24], [19, 46], [47.5, 49]] as const) b.put(TOWN, 'hedge-large', [x, 0, z], 0, CELL);
  // Allee vom Markt: gepflastert, mit Tor, Laternen und Bäumen.
  b.from = 'allee';
  pflaster(b, 3.6, 22.8, 24, 27);
  for (const x of [6, 14, 20]) {
    b.put(TOWN, 'lantern', [x, 0, 22.2], 0, CELL);
    b.put(TOWN, 'lantern', [x, 0, 27.6], 0, CELL);
  }
  for (const sg of [-1, 1]) b.put(TOWN, 'pillar-wood', [11.5, 0, 24.9 + sg * 2.9], 0, [CELL * 1.2, 5.2, CELL * 1.2], true);
  b.put(TOWN, 'wall-wood-block', [11.5, 4.1, 24.9], 0, [0.6, 0.7, 6.4]);
  for (const [x, z] of [[8, 18.5], [14.5, 18.5], [9, 30]] as const) b.put(TOWN, 'tree', [x, 0, z], 0, 3, true);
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
    let k = 0;
    for (let m = a + 1.4; m < c - 0.7; m += 2.4, k += 1) {
      platte(b, 'wall-window-shutters', 'n', z0, m, 2.4, 0.4, 2.4);
      platte(b, k % 2 === 1 ? 'wall-wood-detail-cross' : 'wall-wood-window-shutters', 'n', z0 - 0.25, m, 2.4, 3.2, 2.4);
    }
  }
  // Sturz über der Durchfahrt (trägt das Schild „Forschungslabor“).
  b.put(TOWN, 'wall-wood-block', [(gap0 + gap1) / 2, 3.6, (z0 + z1) / 2], 0, [gap1 - gap0 + 0.5, 2.4, z1 - z0 + 0.5]);
  satteldach(b, TOWN, 'roof-high', x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, 6, 2.8);
  b.put(TOWN, 'chimney', [x1 - 2.2, 8, (z0 + z1) / 2 - 0.4], 0, CELL * 0.9);
  b.put(TOWN, 'chimney', [x0 + 2.4, 8, (z0 + z1) / 2 + 0.4], 0, CELL * 0.9);
  b.put(TOWN, 'chimney', [-27, 8, (z0 + z1) / 2], 0, CELL * 1.1);
  // Alchemistenturm am Westende mit Fahne.
  const top = turm(b, -47.6, 20, CELL * 1.9, 3);
  b.put(CASTLE, 'flag', [-47.6, top, 20], 0, CELL * 1.4);
  // Fässer, Kisten und ein Karren vor dem Haus.
  for (const [x, z, m] of [[-44.5, 15.6, 'barrel'], [-43.4, 16.4, 'barrel'], [-42.4, 15.8, 'crate'], [-26, 16, 'crate'], [-24.8, 16.6, 'barrel'], [-23.6, 15.9, 'barrel']] as const) b.put(PLAT, m, [x, 0, z], 0, CELL * 0.75, true);
  b.put(TOWN, 'cart', [-28.4, 0, 15.2], 90, CELL * 0.9, true);
  // Laborweg vom Markt: gepflastert, Laternen und Bäume.
  b.from = 'laborweg';
  pflaster(b, -36, 3.6, -31.2, 17.5);
  for (const z of [6.5, 12]) {
    b.put(TOWN, 'lantern', [-37, 0, z], 0, CELL);
    b.put(TOWN, 'lantern', [-30.2, 0, z], 0, CELL);
  }
  for (const [x, z] of [[-38.4, 9], [-29.8, 9.6], [-38.4, 14], [-29.8, 14]] as const) b.put(TOWN, 'tree', [x, 0, z], 0, 3, true);
  b.from = 'labor';
  // Laborhalle: Mauern an West, Süd und Ost (Osten mit Lücke), Stützen und hohes Dach über den Portalen.
  const wH = 3.6 / 1.31;
  for (let z = 25.2; z < 50.4; z += CELL) {
    b.put(CASTLE, 'wall', [-50.4, 0, z], 0, [CELL, wH, CELL], true);
    if (Math.abs(z - 36.4) > 3.4) b.put(CASTLE, 'wall', [-16.8, 0, z], 0, [CELL, wH, CELL], true);
  }
  for (let x = -49.2; x < -16; x += CELL) b.put(CASTLE, 'wall', [x, 0, 50.4], 0, [CELL, 6 / 1.31, CELL], true);
  for (const x of [-49.8, -43.2, -36.8, -30.4, -24, -17.4]) b.put(CASTLE, 'wall-pillar', [x, 0, 45.4], 0, [0.9, 6 / 1.31, 0.9]);
  satteldach(b, TOWN, 'roof-high', -51, 45.2, -16.2, 51, 6, 2.4);
  pflaster(b, -50.4, 23.5, -16.8, 50.4);
  for (const o of ORTE) {
    if (o.art !== 'portal' || o.gruppe !== 'experiment') continue;
    b.from = o.id;
    bogen(b, o.x, o.z, true, 3.8, 1.4);
  }
  // Lesegarten: der frühere Platz der Bibliothek. Die Teile bleiben, wie sie sind (auf der Baustelle umgesetzte Stücke
  // hängen an ihren Kennungen).
  b.from = 'portal-bibliothek';
  bogen(b, -12, 33.6, false, 4.2, 1.6);
  b.put(TOWN, 'stall-bench', [-9.6, 0, 37.4], 0, CELL * 0.8);
  b.put(TOWN, 'lantern', [-9.6, 0, 29.6], 0, CELL);
  b.put(TOWN, 'tree', [-6, 0, 33.6], 0, 3, true);
  b.from = 'labor';
  for (const [x, z] of [[-44, 28], [-23, 28], [-44, 38], [-23, 38]] as const) b.put(TOWN, 'lantern', [x, 0, z], 0, CELL);
  // Labortisch, Fässer und Kisten als Kulisse der Halle.
  b.put(TOWN, 'planks', [-33.6, 0.9, 30], 0, [3.2, 3, 1.6], true);
  b.put(TOWN, 'pillar-stone', [-35, 0, 30], 0, [4, 0.9, 4]);
  b.put(TOWN, 'pillar-stone', [-32.2, 0, 30], 0, [4, 0.9, 4]);
  b.put(PLAT, 'barrel', [-45, 0, 27], 0, CELL * 0.7);
  b.put(PLAT, 'barrel', [-44.2, 0, 28.2], 0, CELL * 0.7);
  b.put(PLAT, 'crate', [-21.5, 0, 27], 0, CELL * 0.8);
  b.put(PLAT, 'crate', [-22.6, 0, 27.4], 0, CELL * 0.7);
  b.put(PLAT, 'chest', [-33.6, 0.95, 30], 0, CELL * 0.6);
}

function baueMarktOrte(b: Bau): void {
  // Rathaus: das größte Haus am Markt, begehbarer Saalbau mit hohem Dach, Uhrturm vor der Mitte, offene Türen links und rechts.
  b.from = 'rathaus';
  const r = RATHAUS_FLAECHE;
  const hr = 9.6;
  baueRathausSaal(b, hr, r.x1 - 2.4);
  satteldach(b, TOWN, 'roof-high', r.x0 - 0.4 - 2.2, -7.4, r.x1 - 2.4 - 0.1, 7.4, hr, 4.2);
  const top = turm(b, -14, 0, CELL * 1.9, 3);
  b.put(CASTLE, 'flag', [-14, top, 0], 0, CELL * 1.3);
  for (const m of [-4.8, 4.8]) {
    platte(b, 'wall-window-shutters', 'o', r.x1 - 2.4, m, 2.4, 3.6, 3);
    platte(b, 'wall-window-shutters', 'o', r.x1 - 2.4, m, 2.4, 6.9, 3);
  }
  for (const m of [-7.8, 7.8, -2.4 - 0, 2.4]) {
    if (Math.abs(m) < 3) continue;
    platte(b, 'wall-window-shutters', 'o', r.x1 - 2.4, m, 2.4, 3.6, 3);
  }
  for (const m of [-6.2, 6.2]) platte(b, 'wall-window-shutters', 'o', r.x1 - 2.4, m, 2.4, 6.9, 3);
  for (const s of [-1, 1]) b.put(TOWN, 'banner-red', [r.x1 - 2.1, 0, s * 8.4], 0, CELL);
  // Rahmen um das Lernportal.
  b.from = 'rathaus-bibliothek';
  bogen(b, BIBLIOTHEK_PORTAL.x, BIBLIOTHEK_PORTAL.z, false, 4.2, 0.8);

  // Turniertafel: große Anschlagtafel auf zwei hohen Pfosten mit kleinem Dach.
  b.from = 'turniertafel';
  for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [5.2, 0, -5.2 + s * 2.3], 0, [CELL * 0.8, 4.2, CELL * 0.8], true);
  b.put(TOWN, 'wall-wood-block', [5.2, 1.2, -5.2], 0, [0.3, 2.4, 4.4]);
  b.put(TOWN, 'wall-wood-block-half', [5.2, 3.7, -5.2], 0, [1.0, 0.5, 5.2]);
  b.put(TOWN, 'banner-green', [4.8, 1.2, -7.6], 0, CELL * 0.8);
  b.put(TOWN, 'banner-green', [4.8, 1.2, -2.8], 0, CELL * 0.8);
  // Schwarzes Brett: Pfosten mit Bretter.
  b.from = 'schwarzes-brett';
  for (const s of [-1, 1]) b.put(TOWN, 'pillar-wood', [-5.2, 0, -5.2 + s * 1.2], 0, [CELL * 0.8, CELL * 1.5, CELL * 0.8], true);
  b.put(TOWN, 'wall-wood-block', [-5.2, 1.0, -5.2], 0, [0.3, 1.5, 2.6]);
}

function baueKirchviertel(b: Bau): void {
  b.from = 'spiegel';
  // Spiegel: Holzrahmen mit hellem Glas (die Fläche zeichnet die Bühne) und Steinsockel.
  b.put(TOWN, 'wall-wood-block', [31.0, 0, -9.4], 0, [0.5, 3.8, 0.7], true);
  b.put(TOWN, 'wall-wood-block', [35.0, 0, -9.4], 0, [0.5, 3.8, 0.7], true);
  b.put(TOWN, 'wall-wood-block', [33.0, 3.4, -9.4], 0, [4.0, 0.5, 0.7]);
  b.put(TOWN, 'wall-wood-block', [33.0, 0.2, -9.4], 0, [4.0, 0.5, 0.7]);
  b.put(PLAT, 'coin-gold', [33.0, 3.9, -9.4], 0, 3);
  b.from = 'laden';
  // Laden: Marktstand mit Auslage, Kisten, Fass und Karren.
  b.put(TOWN, 'stall-red', [44, 0, -10.6], 0, CELL * 1.3, true);
  b.put(TOWN, 'stall-green', [47, 0, -10.6], 0, CELL * 1.3, true);
  b.put('mini-shop', 'display-fruit', [44, 0, -10.8], 0, 2.6);
  b.put('mini-shop', 'display-bread', [47, 0, -10.8], 0, 2.6);
  b.put(PLAT, 'crate', [49.8, 0, -9.6], 0, CELL * 0.7, true);
  b.put(PLAT, 'barrel', [41.6, 0, -9.6], 0, CELL * 0.7, true);
  b.put(TOWN, 'cart', [41, 0, -12.4], 90, CELL * 0.9, true);
  b.put(TOWN, 'lantern', [39, 0, -7.2], 0, CELL);
  b.put(TOWN, 'lantern', [27.8, 0, -7.2], 0, CELL);
  for (const [x, z] of [[29, -13], [37.5, -12.5], [51, -6]] as const) b.put(TOWN, 'tree-high', [x, 0, z], 0, 2.6, true);
  b.put(TOWN, 'stall-bench', [36, 0, -6.8], 0, CELL * 0.8);
  b.put(TOWN, 'stall-bench', [30, 0, -6.8], 0, CELL * 0.8);
}

export function baueOrte(b: Bau): Sperre[] {
  baueBrettgasse(b);
  baueAbenteuer(b);
  baueLabor(b);
  baueMarktOrte(b);
  baueKirchviertel(b);
  baueFahnenmasten(b);
  for (const o of ORTE) {
    if (o.art !== 'portal' || o.gruppe !== 'ortschaft') continue;
    b.from = o.id;
    portalKenney(b, o);
  }
  return [BRETTGASSE_FLAECHE, PORTALPLATZ_FLAECHE, LABOR_FLAECHE, BIBLIOTHEK_FLAECHE, RATHAUS_FLAECHE, LADENZEILE_FLAECHE, ALLEE_FLAECHE, LABORWEG_FLAECHE];
}

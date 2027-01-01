import { LICHTENSTEIN_TAFEL } from './doerferBau';
import { FAHNEN } from './fahnen';
import { ORTSCHAFTEN, ortschaft, type DorfId } from './ortschaften';
import { RATHAUS_TUEREN } from './rathaus';
import type { MapIconId } from '@brett-und-blatt/hud/light';
import { ORTE } from './orte';
import { STADT_NEU } from './stadtNeu/an';

/*
 * Schilder und Fahnen der Stadt als reine Daten (Feinschliff, #2161): Die Bühne packt alle Texte in einen Atlas und zeichnet sie
 * in einem Aufruf. `drehung` ist die Blickrichtung der Vorderseite (0 = nach Süden, 90 = Osten, 180 = Norden, 270 = Westen,
 * wie bei `Ort.drehung`); `y` ist die Mitte über dem Boden. Die Rückseite zeigt denselben Text (oder `textRueck`).
 */

export type SchildStil = 'holz' | 'banner' | string;

export interface Schild {
  id: string;
  text: string;
  /** Zweite, kleinere Zeile. */
  sub?: string;
  x: number;
  y: number;
  z: number;
  drehung: number;
  breite: number;
  hoehe: number;
  /** `holz` (dunkles Brett), `banner` (Fahne) oder eine Farbe `#rrggbb` für Rand und Akzent. */
  stil: SchildStil;
  /** Text der Rückseite, wenn er sich unterscheidet. */
  textRueck?: string;
  /** Zugespitztes Wegweiser-Brett mit diesem Zeichen: die Spitze zeigt vorn nach links, hinten nach rechts. */
  pfeil?: MapIconId;
  /** Fußweg bis zum Ziel, etwa `40 m`; steht klein am Ende des Bretts. */
  weit?: string;
  /** Höhe über dem Boden an dieser Stelle statt an der eigenen (alle Teile eines Pfostens stehen gleich). */
  boden?: readonly [number, number];
  /** Nur die Vorderseite zeichnen. */
  einseitig?: boolean;
  /** Zeichen auf einer Fahne. */
  zeichen?: 'schach' | 'kreuz' | 'stern' | 'buch';
}

/** Farbe der leuchtenden Fläche je Stil (Bühne) und Akzent der Schilder. */
export const STIL_FARBEN: Record<string, string> = {
  nether: '#9b3cff',
  schnee: '#9fd8ff',
  gruen: '#46d36a',
  erde: '#ff7a1a',
  gold: '#ffd21f',
  himmel: '#6ec0ff',
  farbe: '#ff4fd8',
  arena: '#e8414f',
  'exp-mutschel': '#ff9f43',
  'exp-dorf': '#5ed37a',
  'exp-wiese': '#ff7eb6',
  'exp-bewegung': '#4aa3ff',
  'exp-vr': '#2fe3d6',
  buch: '#e8c27a',
  tracht: '#d8483c',
  fluester: '#3f8f6a',
  farbform: '#c94fb0',
  kraemer: '#b5793a',
  schlange: '#4f8f5a',
  obst: '#c4603a',
  kirchort: '#8a6fb0',
  hutzel: '#9c5a3c',
  tulpen: '#d14f7a',
  rom: '#a8862f',
  neckar: '#3f88a8',
  wuerfel: '#3f8f8a',
  schach: '#5b6b8c',
  domino: '#7a6a58',
  ruebe: '#9a4f86',
  markttag: '#c0783c',
  kette: '#4a7f57',
  obstglocke: '#a8483c',
  schloss: '#6a86a8',
  campus: '#4f6fb5',
};

/** Ortsschilder (beidseitig) und die Namen der Wahrzeichen in den Kleinstädten. */
function ortsSchilder(): Schild[] {
  const eingang = ORTSCHAFTEN.flatMap((o): Schild[] =>
    [0, 180].map((d) => {
      const drehung = (o.schild.drehung + d) % 360;
      const rad = (drehung * Math.PI) / 180;
      return { id: `ortsschild-${o.id}-${d}`, text: o.name, sub: o.motto, x: o.schild.x + Math.sin(rad) * 0.2, y: 2.7, z: o.schild.z + Math.cos(rad) * 0.2, drehung, breite: 4.4, hoehe: 1.3, stil: o.farbe };
    }),
  );
  const [b, p, m] = [ortschaft('betzingen'), ortschaft('pfullingen'), ortschaft('metzingen')];
  const tafel = (id: string, text: string, sub: string, x: number, y: number, z: number, stil: string): Schild => ({ id, text, sub, x, y, z, drehung: 0, breite: 4.6, hoehe: 1.2, stil });
  const dorfTafel = (id: DorfId, text: string, sub: string): Schild => {
    const o = ortschaft(id);
    return { ...tafel(`dorf-${id}`, text, sub, o.x, 3.2, o.z - 17.5, o.farbe), breite: 4.2 };
  };
  return [
    ...eingang,
    dorfTafel('eningen', 'Krämerlager', 'Von hier zogen Händler weit ins Land'),
    dorfTafel('wannweil', 'Turmruine', 'Die Sage: Eine Schlange bewacht den Turm'),
    dorfTafel('rommelsbach', 'Obst und Weberei', 'Äpfel und Tuch aus Rommelsbach'),
    dorfTafel('sondelfingen', 'Stephanuskirche', 'Schon 1275 erwähnt'),
    dorfTafel('ohmenhausen', 'Dörrofen', 'Hier wurden Hutzeln gedörrt'),
    dorfTafel('goenningen', 'Samenhändler', 'Tulpen und Samen für die ganze Welt'),
    dorfTafel('altenburg', 'Römisches Landgut', 'Römer lebten am Neckar'),
    dorfTafel('mittelstadt', 'Neckaranleger', 'Mittelstadt hatte keine Bahn'),
    { ...dorfTafel('lichtenstein', 'Schlösschen', 'Hier geht es den Albtrauf hinauf'), x: LICHTENSTEIN_TAFEL.x, y: 2.6, z: LICHTENSTEIN_TAFEL.z, drehung: 180 },
    dorfTafel('hohbuch', 'Campus Hohbuch', 'Hier wird studiert'),
    tafel('zehntscheuer', 'Zehntscheuer', 'Hier wurde der Zehnte gelagert', b.x, 5.4, b.z - 31.2, b.farbe),
    tafel('trachtenmuseum', 'Trachtenmuseum', 'Kleider von früher', p.x, 3.4, p.z - 32.4, p.farbe),
    { ...tafel('urschel', 'Urschelstein', 'Die Sage: Urschel wartet auf Erlösung', p.x - 8, 4.2, p.z - 7, '#8a8f98'), breite: 4.2 },
    tafel('kelternplatz', 'Kelternplatz', 'Hier wurden Trauben gepresst', m.x, 5.4, m.z - 31.2, m.farbe),
  ];
}

const PORTAL_SCHILD_Y: Record<string, number> = { kloetzchenland: 11.4, bibliothek: 5.2 };

const ZEICHEN: Record<string, Schild['zeichen']> = { brettgasse: 'schach', kirche: 'kreuz', abenteuer: 'stern', gelehrte: 'buch' };

/** Standorte der Gruppenschilder in der Brettgasse (Mitte der Gruppe). */
export const GASSE_SCHILDER = [
  { x: -45.6, text: 'Brettspiele' },
  { x: -34, text: 'Kartenspiele' },
  { x: -22.4, text: 'Familienspiele' },
] as const;

function portalSchilder(): Schild[] {
  const out: Schild[] = [];
  for (const o of ORTE) {
    if (o.art !== 'portal') continue;
    const rad = (o.drehung * Math.PI) / 180;
    const nx = Math.sin(rad);
    const nz = Math.cos(rad);
    const kloetz = o.ziel === 'kloetzchenland';
    const experiment = o.gruppe === 'experiment';
    out.push({
      id: `schild-${o.id}`,
      text: o.name,
      // In der neuen Stadt reicht das Schild am Eingang des Forschungslabors.
      sub: experiment && !STADT_NEU ? 'Experiment' : undefined,
      x: o.x + nx * (experiment ? 0.62 : kloetz ? 0.2 : 0.9),
      y: PORTAL_SCHILD_Y[o.ziel] ?? (experiment ? 5.2 : 6.1),
      z: o.z + nz * (experiment ? 0.62 : kloetz ? 0.2 : 0.9),
      drehung: o.drehung,
      breite: kloetz ? 7.6 : experiment ? 5 : 5.6,
      hoehe: kloetz ? 1.9 : experiment ? 1.25 : 1.4,
      stil: STIL_FARBEN[o.stil] ?? '#e8c27a',
    });
  }
  return out;
}

function banner(): Schild[] {
  return FAHNEN.map((f, i) => ({
    id: `fahne-${i}`,
    text: '',
    x: f.x,
    y: 3.2,
    z: f.z,
    drehung: f.drehung,
    breite: 1.1,
    hoehe: 2.6,
    stil: 'banner',
    sub: f.farbe,
    zeichen: ZEICHEN[f.viertel],
  }));
}

function sonstige(): Schild[] {
  const gasse = GASSE_SCHILDER.flatMap((g): Schild[] =>
    [90, 270].map((d) => ({
      id: `gasse-${g.text}-${d}`,
      text: g.text,
      x: g.x + (d === 90 ? 0.36 : -0.36),
      y: 3.85,
      z: -27.6,
      drehung: d,
      breite: 4.2,
      hoehe: 1.05,
      stil: '#c0504d',
    })),
  );
  return [
    ...gasse,
    { id: 'labor-haupt', text: 'Forschungslabor', sub: 'Eingang zu den Experimenten', x: -33.6, y: 4.5, z: 16.95, drehung: 180, breite: 4.7, hoehe: 1.5, stil: '#4f7fc4' },
    { id: 'labor-haupt-innen', text: 'Forschungslabor', x: -33.6, y: 4.5, z: 23.05, drehung: 0, breite: 4.7, hoehe: 1.2, stil: '#4f7fc4' },
    { id: 'wirt', text: 'Zur goldenen Mutschel', sub: 'Gasthaus', x: -9, y: 4.7, z: -29.6, drehung: 0, breite: 4.6, hoehe: 1.4, stil: '#d9a441' },
    { id: 'wirt-ost', text: 'Zur goldenen Mutschel', sub: 'Gasthaus', x: -3.9, y: 4.7, z: -33.6, drehung: 90, breite: 4.4, hoehe: 1.4, stil: '#d9a441' },
    { id: 'allee', text: 'Abenteuerviertel', sub: 'Acht Welten zum Spielen und Entdecken', x: 11.5, y: 4.6, z: 24.9, drehung: 270, breite: 5.2, hoehe: 1.4, stil: '#4f9d5d' },
    { id: 'allee-r', text: 'Markt', x: 11.5, y: 4.6, z: 24.9, drehung: 90, breite: 5.2, hoehe: 1.4, stil: '#d9a441' },
    { id: 'rathaus', text: 'Rathaus', sub: 'Turniere · Bibliothek', x: -11.9, y: 5.6, z: 0, drehung: 90, breite: 5.2, hoehe: 1.3, stil: '#d9a441' },
    { id: 'turniertafel', text: 'Turniertafel', sub: 'Zwischenstände', x: 4.95, y: 2.6, z: -5.2, drehung: 270, breite: 3, hoehe: 0.8, stil: '#8d6bb5' },
    { id: 'brett', text: 'Schwarzes Brett', x: -4.95, y: 2.3, z: -5.2, drehung: 90, breite: 2.4, hoehe: 0.6, stil: '#e8c27a' },
    { id: 'spiegel', text: 'Spiegel', sub: 'Deine Figur', x: 33, y: 4.9, z: -9.0, drehung: 0, breite: 2.8, hoehe: 0.9, stil: '#8d6bb5' },
    { id: 'laden', text: 'Laden', sub: 'Neues zum Anziehen', x: 45.6, y: 3.7, z: -8.7, drehung: 0, breite: 3, hoehe: 0.9, stil: '#8d6bb5' },
    { id: 'graben', text: 'Graben', sub: 'mit Maulwurf Mats', x: 53.4, y: 2.5, z: 5.3, drehung: 180, breite: 2.6, hoehe: 0.8, stil: '#a0672e' },
    { id: 'bibliothek-haus', text: 'Lesegarten', sub: 'Die Bibliothek ist im Rathaus', x: -11.4, y: 5.2, z: 33.6, drehung: 90, breite: 4.2, hoehe: 1.2, stil: STIL_FARBEN.buch! },
    // In der neuen Stadt steht „Bibliothek“ schon im großen Rathausschild.
    ...(STADT_NEU ? [] : RATHAUS_TUEREN).map((z, i): Schild => ({ id: `rathaus-tuer-${i}`, text: 'Bibliothek', x: -11.85, y: 3.15, z, drehung: 90, breite: 2.2, hoehe: 0.55, stil: STIL_FARBEN.buch! })),
  ];
}

/** Alle festen Schilder (die Tischschilder kommen täglich neu aus der Bühne). */
export function schilderListe(): Schild[] {
  return [...portalSchilder(), ...banner(), ...sonstige(), ...ortsSchilder()];
}

export const SCHILDER: readonly Schild[] = schilderListe();

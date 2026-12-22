import { STADTTEILE } from './stadtteile';
import { FAHNEN } from './fahnen';
import { ORTE, WEGWEISER } from './orte';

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
  /** Text der Rückseite, wenn er sich unterscheidet (Wegweiser). */
  textRueck?: string;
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
};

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
      sub: experiment ? 'Experiment' : undefined,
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

function wegweiser(): Schild[] {
  const out: Schild[] = [];
  const ziele = STADTTEILE.filter((s) => s.id !== 'markt');
  ziele.forEach((v, i) => {
    const mx = (v.x0 + v.x1) / 2;
    const mz = (v.z0 + v.z1) / 2;
    const l = Math.hypot(mx - WEGWEISER.x, mz - WEGWEISER.z);
    const dx = (mx - WEGWEISER.x) / l;
    const dz = (mz - WEGWEISER.z) / l;
    // Brett parallel zur Richtung: die Fläche zeigt zur Seite.
    const nx = dz;
    const nz = -dx;
    out.push({
      id: `wegweiser-${v.id}`,
      text: `${v.name} ›`,
      textRueck: `‹ ${v.name}`,
      x: WEGWEISER.x + dx * 1.7,
      y: 3.9 - i * 0.62,
      z: WEGWEISER.z + dz * 1.7,
      drehung: (Math.atan2(nx, nz) * 180) / Math.PI,
      breite: 3.2,
      hoehe: 0.62,
      stil: v.farbe,
    });
  });
  return out;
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
    { id: 'rathaus', text: 'Rathaus', sub: 'Party und Turniere', x: -11.9, y: 5.6, z: 0, drehung: 90, breite: 4.6, hoehe: 1.3, stil: '#d9a441' },
    { id: 'turniertafel', text: 'Turniertafel', sub: 'Zwischenstände', x: 4.95, y: 2.6, z: -5.2, drehung: 270, breite: 3, hoehe: 0.8, stil: '#8d6bb5' },
    { id: 'brett', text: 'Schwarzes Brett', x: -4.95, y: 2.3, z: -5.2, drehung: 90, breite: 2.4, hoehe: 0.6, stil: '#e8c27a' },
    { id: 'spiegel', text: 'Spiegel', sub: 'Deine Figur', x: 33, y: 4.9, z: -9.0, drehung: 0, breite: 2.8, hoehe: 0.9, stil: '#8d6bb5' },
    { id: 'laden', text: 'Laden', sub: 'Neues zum Anziehen', x: 45.6, y: 3.7, z: -8.7, drehung: 0, breite: 3, hoehe: 0.9, stil: '#8d6bb5' },
    { id: 'bibliothek-haus', text: 'Bibliothek', sub: 'Lernen', x: -11.4, y: 5.2, z: 33.6, drehung: 90, breite: 4.2, hoehe: 1.2, stil: STIL_FARBEN.buch! },
  ];
}

/** Alle festen Schilder (die Tischschilder kommen täglich neu aus der Bühne). */
export function schilderListe(): Schild[] {
  const alle = [...portalSchilder(), ...banner(), ...wegweiser(), ...sonstige()];
  // Das Bibliotheksportal bekommt sein Schild aus `sonstige`.
  return alle.filter((s) => s.id !== 'schild-portal-bibliothek');
}

export const SCHILDER: readonly Schild[] = schilderListe();

import { Bau, satteldach, turm } from './bau';
import { ACHALM, ACHALM_TOP } from './geografie';
import { CELL, STADT_R } from './spec';
import { TOR_ZELLEN, TORE, type Sperre, type Tor } from './stadt';

/*
 * Reutlinger Wahrzeichen aus Kenney-Teilen (#2101, P4): Tübinger Tor, Nordtor und Gartentor, Marienkirche und die
 * Burg Achalm. Aussehen nach Cornelius' Fotos und `docs/spiele/mutschelland.md`; die Teile sind Andeutungen im
 * Kenney-Stil (Spitzbogen, Maßwerk und Fialen gibt es in keinem Kit). Rein, ohne three und DOM.
 */

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';

/** Torhaus: zwei Türme beiderseits der Öffnung, Sturz und Satteldach darüber, Fahnen auf den Türmen. */
export function torhaus(b: Bau, tor: Tor, turmBreite: number, mitte: number, dach: boolean): void {
  b.from = tor.id;
  const halbOffen = (TOR_ZELLEN * CELL) / 2;
  const off = halbOffen + turmBreite / 2;
  const waagrecht = tor.seite === 's' || tor.seite === 'n';
  const pos = (a: number, d: number): [number, number] => (waagrecht ? [tor.x + a, tor.z + d] : [tor.x + d, tor.z + a]);
  let top = 0;
  for (const sg of [-1, 1]) {
    const [x, z] = pos(sg * off, 0);
    top = turm(b, x, z, turmBreite, mitte);
    b.put(CASTLE, 'flag', [x, top, z], 0, CELL * 1.2);
  }
  const sturzY = 3.8;
  const [mx, mz] = pos(0, 0);
  const tiefe = turmBreite * 0.8;
  const sx = waagrecht ? TOR_ZELLEN * CELL : tiefe;
  const sz = waagrecht ? tiefe : TOR_ZELLEN * CELL;
  b.put(CASTLE, 'wall', [mx, sturzY, mz], 0, [sx, 1.4 / 1.31 * 1.0, sz]);
  if (dach) {
    // Tübinger Tor: gestufter Bogen unter dem Sturz (Kragsteine verengen die Öffnung nach oben) und zwei Fahnen vorn.
    for (const [i, y] of [2.5, 3.15].entries()) {
      const w = 1.7 * (i + 1);
      for (const sg of [-1, 1]) {
        const [cx, cz] = pos(sg * (halbOffen - w / 2), 0);
        b.put(CASTLE, 'wall', [cx, y, cz], 0, [waagrecht ? w : tiefe, 0.65 / 1.31, waagrecht ? tiefe : w]);
      }
    }
    for (const sg of [-1, 1]) {
      const [fx, fz] = pos(sg * (halbOffen - 0.4), tiefe / 2 + 0.1);
      b.put(TOWN, 'banner-green', [fx, 1.4, fz], waagrecht ? 90 : 0, CELL * 1.1);
    }
  }
  if (dach) satteldach(b, TOWN, 'roof-high', mx - sx / 2, mz - sz / 2, mx + sx / 2, mz + sz / 2, sturzY + 1.4, 2.6);
}

export function baueTore(b: Bau): void {
  for (const tor of TORE) {
    const tuebinger = tor.id === 'tuebinger-tor';
    b.stoff = 'kalk';
    torhaus(b, tor, CELL * (tuebinger ? 2.2 : 1.9), tuebinger ? 3 : 2, tuebinger);
    delete b.stoff;
  }
}

/** Fläche der Marienkirche im Nordosten der Stadt (Meter). */
export const KIRCHE: Sperre = { x0: 20, z0: -54, x1: 50, z1: -20 };

/**
 * Marienkirche: Langhaus mit hohem Satteldach und Strebepfeilern, Westturm mit Spitzhelm, Chor im Osten mit Apsis
 * aus Sechseck-Turmteilen. Das Langhaus liegt in Ost-West-Richtung (Turm im Westen, Chor im Osten).
 */
export function baueMarienkirche(b: Bau): Sperre {
  b.from = 'marienkirche';
  const cz = (KIRCHE.z0 + KIRCHE.z1) / 2;
  const x0 = KIRCHE.x0 + 5;
  const x1 = KIRCHE.x1 - 7;
  const breite = 12;
  const h = 9;
  b.put(TOWN, 'wall-block', [(x0 + x1) / 2, 0, cz], 0, [x1 - x0, h, breite], true);
  satteldach(b, TOWN, 'roof-high', x0, cz - breite / 2, x1, cz + breite / 2, h, 5.5);
  for (let x = x0 + 1.5; x < x1; x += CELL * 1.5) {
    for (const sg of [-1, 1]) b.put(TOWN, 'pillar-stone', [x, 0, cz + sg * (breite / 2 + 0.5)], 0, [2.2, h * 0.8, 2.2]);
  }
  const s = CELL * 2.2;
  // Westturm: Schäfte aus Stein, darüber ein hoher Steinhelm (spitze Dachteile übereinander) und der goldene Engel.
  const tx = x0 - s / 2;
  b.put(CASTLE, 'tower-square-base', [tx, 0, cz], 0, s, true);
  let ty = 1.01 * s;
  for (let i = 0; i < 2; i += 1) {
    b.put(CASTLE, 'tower-square-mid', [tx, ty, cz], 0, s);
    ty += 1.01 * s;
  }
  b.put(CASTLE, 'tower-square-top', [tx, ty, cz], 0, s);
  ty += 0.5 * s;
  const helm = [1.0, 0.7, 0.45, 0.25];
  for (const f of helm) {
    b.put(TOWN, 'roof-point', [tx, ty, cz], 0, [s * 0.9 * f, s * 1.1, s * 0.9 * f]);
    ty += s * 0.55;
  }
  b.put('platformer-kit', 'coin-gold', [tx, ty, cz], 0, s * 0.5);
  b.block(x0 - s, cz - s / 2, x0, cz + s / 2);
  const chor = CELL * 2.5;
  b.put(CASTLE, 'tower-hexagon-base', [x1 + chor * 0.4, 0, cz], 0, chor, true);
  b.put(CASTLE, 'tower-hexagon-roof', [x1 + chor * 0.4, 1.31 * chor, cz], 0, chor);
  return KIRCHE;
}

/** Spitze der Achalm: die Burg steht auf einem Felssockel über dem Kachelkegel. */
export const BURG = { x: ACHALM.x, z: ACHALM.z, sockelY: ACHALM_TOP * 0.8, sockelR: 14 } as const;

/** Burg Achalm: Ringmauer mit Tor nach Norden, viereckiger Bergfried, Palas mit Satteldach, Fahne. */
export function baueBurg(b: Bau): void {
  b.from = 'achalm';
  b.stoff = 'kalk';
  const { x, z, sockelY, sockelR } = BURG;
  b.put(CASTLE, 'wall', [x, sockelY - 6, z], 0, [sockelR * 2, 6 / 1.31, sockelR * 2]);
  const y = sockelY;
  const r = 11;
  const n = Math.round((2 * r) / CELL);
  for (let i = -n / 2; i <= n / 2; i += 1) {
    const p = i * CELL;
    if (Math.abs(i) > 1) b.put(CASTLE, 'wall', [x + p, y, z - r], 0, [CELL, 3.2 / 1.31, CELL]);
    b.put(CASTLE, 'wall', [x + p, y, z + r], 0, [CELL, 3.2 / 1.31, CELL]);
    b.put(CASTLE, 'wall', [x - r, y, z + p], 0, [CELL, 3.2 / 1.31, CELL]);
    b.put(CASTLE, 'wall', [x + r, y, z + p], 0, [CELL, 3.2 / 1.31, CELL]);
  }
  const top = turm(b, x - 7, z - 7, CELL * 2, 2, false, y);
  b.put(CASTLE, 'flag', [x - 7, top, z - 7], 0, CELL * 1.5);
  b.put(TOWN, 'wall-block', [x + 4, y, z + 2], 0, [10, 4.5, 6]);
  satteldach(b, TOWN, 'roof-high', x - 1, z - 1, x + 9, z + 5, y + 4.5, 3);
  delete b.stoff;
}

/** Maximilianbrunnen auf dem Markt: die runde Schale bekommt eine Säule mit goldener Kugel (Münze) und Fahnen. */
export function baueBrunnen(b: Bau): void {
  b.from = 'maximilianbrunnen';
  b.put(TOWN, 'pillar-stone', [0, 0.3, 0], 0, [CELL * 0.6, CELL * 1.6, CELL * 0.6]);
  b.put('platformer-kit', 'coin-gold', [0, 0.3 + CELL * 1.6, 0], 0, CELL * 0.6);
  for (const sg of [-1, 1]) b.put(TOWN, 'banner-red', [sg * CELL * 1.3, 0, 0], sg > 0 ? 90 : 270, CELL * 0.9);
}

export function baueWahrzeichen(b: Bau): Sperre[] {
  baueTore(b);
  baueBrunnen(b);
  const kirche = baueMarienkirche(b);
  const torSperren: Sperre[] = TORE.map((t) => ({ x0: t.x - 14, z0: t.z - 14, x1: t.x + 14, z1: t.z + 14 }));
  void STADT_R;
  return [kirche, ...torSperren];
}

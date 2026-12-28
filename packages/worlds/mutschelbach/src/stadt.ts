import { Bau, platte, satteldach, turm, type Seite } from './bau';
import { hash2, seedNumber } from './rng';
import { CELL, STADT_HALB, STADT_R, type Blocker, type WeltTeil } from './spec';

/*
 * Stadt im Quadratraster: Mauerring mit Türmen und drei Toren (Tübinger Tor im Süden, Nordtor, Gartentor im Osten),
 * zwei Hauptstraßen mit Marktplatz, Landstraßen vor den Toren und Häuser auf Grundstücken. Wahrzeichen kommen aus
 * `wahrzeichen.ts` und reservieren ihre Fläche; die Häuser weichen aus. Rein, ohne three und DOM.
 */

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';


/** Reservierte Fläche in Metern (Wahrzeichen, Markt): Grundstücke weichen aus. */
/** Die zwei Portalbögen der früheren Stadt an der Tübinger Straße (je ±4 m); nur noch für die Nummerierung der Häuser. */
const ALTE_PORTALSPERREN: readonly Sperre[] = [
  { x0: -11, z0: 26, x1: -3, z1: 34 },
  { x0: 3, z0: 26, x1: 11, z1: 34 },
];

export interface Sperre {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Breite der Tor-Öffnung in Zellen (ungerade, um die Straßenmitte). */
export const TOR_ZELLEN = 5;
/** Höhe der Stadtmauer in Metern. */
export const MAUER_H = 4.8;
/** Halbe Breite der Hauptstraßen in Zellen (3 Zellen breit). */
export const STRASSE = 1;
/** Halbe Seite des Marktplatzes in Zellen. */
export const MARKT_HALB = 4;
export { LANDSTRASSE } from './geografie';

export interface Tor {
  id: string;
  name: string;
  /** Mitte der Öffnung in Metern. */
  x: number;
  z: number;
  /** Himmelsrichtung nach außen. */
  seite: 'n' | 's' | 'o' | 'w';
}

export const TORE: readonly Tor[] = [
  { id: 'tuebinger-tor', name: 'Tübinger Tor', x: 0, z: STADT_R, seite: 's' },
  { id: 'nordtor', name: 'Nordtor', x: 0, z: -STADT_R, seite: 'n' },
  { id: 'gartentor', name: 'Gartentor', x: STADT_R, z: 0, seite: 'o' },
];

export function inTorOeffnung(i: number): boolean {
  return Math.abs(i) <= (TOR_ZELLEN - 1) / 2;
}

/** Mauer, Ecktürme und Tortürme. Die Tore selbst gestaltet `wahrzeichen.ts` (Torhäuser, Fahnen). */
export function baueMauer(b: Bau): void {
  b.from = 'stadtmauer';
  b.stoff = 'kalk';
  const r = STADT_R;
  for (let i = -STADT_HALB; i <= STADT_HALB; i += 1) {
    const p = i * CELL;
    const sued = inTorOeffnung(i);
    // Nord und Süd: Öffnung bei x ≈ 0; Ost: Öffnung bei z ≈ 0; West: durchgehend.
    if (!sued) {
      b.put(CASTLE, 'wall', [p, 0, -r], 0, [CELL, MAUER_H / 1.31, CELL], true);
      b.put(CASTLE, 'wall', [p, 0, r], 0, [CELL, MAUER_H / 1.31, CELL], true);
      b.put(CASTLE, 'wall', [r, 0, p], 0, [CELL, MAUER_H / 1.31, CELL], true);
    }
    b.put(CASTLE, 'wall', [-r, 0, p], 0, [CELL, MAUER_H / 1.31, CELL], true);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) turm(b, sx * r, sz * r, CELL * 1.9, 2);
  delete b.stoff;
}

/** Straßen: zwei Hauptachsen, Marktpflaster und Landstraßen vor den Toren. */
export function baueStrassen(b: Bau): void {
  b.from = 'strassen';
  const y = 0.02;
  const road = (x: number, z: number) => b.put(TOWN, 'road', [x, y, z], 0, [CELL, 1, CELL]);
  for (let i = -STADT_HALB; i <= STADT_HALB; i += 1) {
    for (let k = -STRASSE; k <= STRASSE; k += 1) {
      road(k * CELL, i * CELL);
      road(i * CELL, k * CELL);
    }
  }
  for (let i = -MARKT_HALB; i <= MARKT_HALB; i += 1) {
    for (let k = -MARKT_HALB; k <= MARKT_HALB; k += 1) {
      if (Math.abs(i) <= STRASSE || Math.abs(k) <= STRASSE) continue;
      road(i * CELL, k * CELL);
    }
  }
  // Die Landstraßen vor den Toren sind kein Kachelband mehr: das Gelände färbt sie als Weg (`aufLandstrasse`), so folgen sie den Hügeln.
}

/** Marktplatz: Brunnen in der Mitte, Marktstände ringsum an den vier Seiten. */
export function baueMarkt(b: Bau): Sperre {
  b.from = 'markt';
  b.put(TOWN, 'fountain-round', [0, 0, 0], 0, CELL * 1.2, true);
  const rand = (i: number) => hash2(7, i, 3);
  let n = 0;
  for (const sg of [-1, 1]) {
    for (const k of [-3, -2, 2, 3]) {
      const st = rand(n++) > 0.5 ? 'stall-red' : 'stall-green';
      b.put(TOWN, st, [k * CELL, 0, sg * (MARKT_HALB * CELL - 0.6)], sg > 0 ? 90 : 270, CELL, true);
      b.put(TOWN, st, [sg * (MARKT_HALB * CELL - 0.6), 0, k * CELL], sg > 0 ? 180 : 0, CELL, true);
    }
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.put(TOWN, 'lantern', [x * 2.6 * CELL, 0, z * 2.6 * CELL], 0, CELL);
  const m = (MARKT_HALB + 0.5) * CELL;
  return { x0: -m, z0: -m, x1: m, z1: m };
}

function schneidet(a: Sperre, c: Sperre): boolean {
  return a.x0 < c.x1 && a.x1 > c.x0 && a.z0 < c.z1 && a.z1 > c.z0;
}

/**
 * Häuser, Gärten und Bäume auf Grundstücken von 5 × 5 Zellen zwischen den Straßen. Grundstücke, die Sperren
 * schneiden, bleiben frei. Haus = ein Block (`wall-block`) mit Satteldach; viele Häuser ergeben eine Zeile.
 */
export function baueHaeuser(b: Bau, sperren: readonly Sperre[], seedText: string, neueSperren: readonly Sperre[] = []): number {
  // Der Welt-Editor (#2116) hängt an stabilen Teile-Kennungen, und die enthalten die Herkunft `haus-<n>`. Damit die Häuser der
  // alten Stadt ihre Nummern behalten, zählt `alt` so weiter, als gälten nur die früheren Sperren (samt der zwei alten Portalbögen
  // an der Tübinger Straße); Grundstücke, die erst jetzt frei werden, heißen `haus-neu-…`.
  const frueher: readonly Sperre[] = [...sperren.filter((s) => !neueSperren.includes(s)), ...ALTE_PORTALSPERREN];
  let alt = 0;
  const seed = seedNumber(seedText);
  let count = 0;
  const lot = 5;
  const ende = STADT_HALB - 2;
  for (let qx = -1; qx <= 1; qx += 2) {
    for (let qz = -1; qz <= 1; qz += 2) {
      for (let ix = 2; ix + lot <= ende + 1; ix += lot) {
        for (let iz = 2; iz + lot <= ende + 1; iz += lot) {
          const cx = qx * (ix + (lot - 1) / 2) * CELL;
          const cz = qz * (iz + (lot - 1) / 2) * CELL;
          const flaeche: Sperre = { x0: cx - 2.5 * CELL, z0: cz - 2.5 * CELL, x1: cx + 2.5 * CELL, z1: cz + 2.5 * CELL };
          const r = hash2(seed, Math.round(cx), Math.round(cz));
          const frueherFrei = !frueher.some((s) => schneidet(s, flaeche));
          if (sperren.some((s) => schneidet(s, flaeche))) {
            if (frueherFrei && r < 0.72) alt += 1;
            continue;
          }
          const vorher = alt;
          if (frueherFrei && r < 0.72) alt += 1;
          b.from = frueherFrei ? `haus-${vorher}` : `haus-neu-${qx > 0 ? 'o' : 'w'}${qz > 0 ? 's' : 'n'}${ix}-${iz}`;
          if (r < 0.72) {
            const w = (3 + Math.floor(hash2(seed + 1, Math.round(cx), Math.round(cz)) * 2)) * CELL;
            const d = (3 + Math.floor(hash2(seed + 2, Math.round(cx), Math.round(cz)) * 2)) * CELL;
            const etagen = 1 + Math.floor(hash2(seed + 3, Math.round(cx), Math.round(cz)) * 2);
            const h = etagen * 3 + 0.6;
            // Bürgerhaus aus dem Kenney-Paket „modular buildings“ (fertige Häuser und Stadthäuser, Front zur Straße).
            if (hash2(seed + 8, Math.round(cx), Math.round(cz)) < 0.4) {
              const modelle = ['building-sample-house-b', 'building-sample-house-c', 'building-sample-house-a', 'building-sample-tower-a', 'building-sample-tower-b', 'building-sample-tower-c', 'building-sample-tower-d'];
              const pick = Math.floor(hash2(seed + 9, Math.round(cx), Math.round(cz)) * modelle.length);
              const modell = modelle[pick]!;
              const turmartig = modell.includes('tower');
              const front = Math.abs(cx) < Math.abs(cz) ? (cx > 0 ? 270 : 90) : cz > 0 ? 180 : 0;
              b.put('modular-buildings', modell, [cx, 0, cz], front as 0 | 90 | 180 | 270, turmartig ? 4.4 : 5, true);
              count += 1;
              continue;
            }
            // Abwechslung: Holzhaus oder verputztes Haus, Dachhöhe, Anbau an der straßenabgewandten Seite.
            const holz = hash2(seed + 5, Math.round(cx), Math.round(cz)) < 0.4;
            const dachH = 1.9 + hash2(seed + 6, Math.round(cx), Math.round(cz)) * 1.4;
            b.put(TOWN, holz ? 'wall-wood-block' : 'wall-block', [cx, 0, cz], 0, [w, h, d], true);
            satteldach(b, TOWN, 'roof-high', cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, h, dachH);
            const zuXr = Math.abs(cx) < Math.abs(cz);
            if (w <= 3 * CELL + 0.01 && hash2(seed + 7, Math.round(cx), Math.round(cz)) < 0.55) {
              // Anbau (niedriger Schuppen) auf der Seite weg von der Straße, wenn die Fläche reicht.
              const dir = zuXr ? (cx > 0 ? 1 : -1) : cz > 0 ? 1 : -1;
              const ax = zuXr ? cx + dir * (w / 2 + CELL * 0.5) : cx;
              const az = zuXr ? cz : cz + dir * (d / 2 + CELL * 0.5);
              const aw = zuXr ? CELL : Math.min(w, 2 * CELL);
              const ad = zuXr ? Math.min(d, 2 * CELL) : CELL;
              b.put(TOWN, holz ? 'wall-block' : 'wall-wood-block', [ax, 0, az], 0, [aw, 3.0, ad], true);
              satteldach(b, TOWN, 'roof-high', ax - aw / 2, az - ad / 2, ax + aw / 2, az + ad / 2, 3.0, 1.6);
            }
            if (hash2(seed + 4, Math.round(cx), Math.round(cz)) < 0.7) b.put(TOWN, 'chimney', [cx + w * 0.28, h + 0.7, cz - d * 0.18], 0, CELL * 0.9);
            // Tür zur nächsten Hauptstraße hin, sonst Fenster mit Läden; im Obergeschoss nur Fenster.
            const zuX = Math.abs(cx) < Math.abs(cz);
            const tuerSeite: Seite = zuX ? (cx > 0 ? 'w' : 'o') : cz > 0 ? 'n' : 's';
            for (const seite of ['n', 's', 'o', 'w'] as const) {
              const waagrecht = seite === 'n' || seite === 's';
              const laenge = waagrecht ? w : d;
              const edge = seite === 'o' ? cx + w / 2 : seite === 'w' ? cx - w / 2 : seite === 'n' ? cz - d / 2 : cz + d / 2;
              const mitte = waagrecht ? cx : cz;
              const n = Math.max(1, Math.round(laenge / CELL));
              for (let k = 0; k < n; k += 1) {
                const m = mitte - laenge / 2 + ((k + 0.5) * laenge) / n;
                for (let e = 0; e < etagen; e += 1) {
                  const tuer = seite === tuerSeite && e === 0 && k === Math.floor(n / 2);
                  platte(b, tuer ? (holz ? 'wall-wood-doorway-round' : 'wall-doorway-round') : holz ? 'wall-wood-window-shutters' : 'wall-window-shutters', seite, edge, m, laenge / n, e * 3, 3);
                }
              }
            }
            count += 1;
          } else if (r < 0.92) {
            b.put(TOWN, 'tree', [cx, 0, cz], 0, 3.2, true);
            b.put(TOWN, 'hedge-large', [cx - 2 * CELL, 0, cz], 0, CELL);
          }
        }
      }
    }
  }
  return count;
}

export interface Stadt {
  teile: WeltTeil[];
  blocker: Blocker[];
  haeuser: number;
}

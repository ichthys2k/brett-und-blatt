import type { MinimapArea } from '@brett-und-blatt/hud';
import type { MinimapBounds, MinimapKind, MinimapPoint } from '@brett-und-blatt/hud/light';
import { AFFENFELSEN, ALBWEG, FERN_GEBIET, WASSERLOCH, inFerne } from './ferne';
import { LANDSCHAFTEN } from './landschaften';
import { nebenweltAn, type NebenTor, type Nebenwelt, type NebenweltId } from './nebenwelt/index';
import { ORTE } from './orte';
import { LANDSCHAFTSZIELE } from './reiseziele';
import { STADT_R } from './spec';
import { STADTTEILE, type Stadtteil, type StadtteilId } from './stadtteile';

/*
 * Schnellreise und Minikarte der Stadt (Lobby-HUD, #2161): Das Weltmenü bietet je Stadtteil einen Eintrag, der die eigene
 * Figur an dessen Ankunftspunkt setzt; die Minikarte färbt die Viertel ein und zeigt Tische, Portale und Plätze als Punkte.
 * Reine Rechnung ohne three, React und DOM.
 */

export interface Reiseziel {
  id: StadtteilId;
  name: string;
  farbe: string;
  x: number;
  z: number;
  /** Kamerawinkel (`yaw` zeigt von der Figur zur Kamera): die Figur blickt zur Stadtmitte, die Kamera steht auf der Außenseite. */
  yaw: number;
}

/** Ziele der Schnellreise in der Reihenfolge der Stadtteile. */
export const SCHNELLREISE: readonly Reiseziel[] = STADTTEILE.map((s: Stadtteil) => ({
  id: s.id,
  name: s.name,
  farbe: s.farbe,
  x: s.ankunft[0],
  z: s.ankunft[1],
  yaw: s.id === 'markt' ? Math.PI : Math.atan2(s.ankunft[0], s.ankunft[1]),
}));

/** Ziel einer Schnellreise; `null` bei unbekannter Kennung. */
export function schnellreiseZiel(id: string): Reiseziel | null {
  return SCHNELLREISE.find((z) => z.id === id) ?? null;
}

/** Ausschnitt der Minikarte: die Stadt samt Mauer mit etwas Rand. */
export const KARTE_GRENZEN: MinimapBounds = { minX: -STADT_R - 4, maxX: STADT_R + 4, minZ: -STADT_R - 4, maxZ: STADT_R + 4 };

/** Namen der Punktarten für den Vorleser-Text der Karte. */
export const KARTE_NAMEN: Partial<Record<MinimapKind, string>> = { item: 'Spieltische', goal: 'Portale', target: 'Plätze', player: 'Mitspieler', friend: 'Party' };

/** Eingefärbte Stadtteile (der Markt zuletzt, damit er die Ecken der Viertel überdeckt). */
export const KARTE_GEBIETE: readonly MinimapArea[] = [...STADTTEILE]
  .sort((a, b) => Number(a.id === 'markt') - Number(b.id === 'markt'))
  .map((s) => ({ x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, color: s.farbe, name: s.name }));

/** Feste Punkte der Karte: Tische (Raute), Portale (Quadrat) und Plätze (Kreuz). */
export const KARTE_ORTE: readonly MinimapPoint[] = ORTE.map((o) => ({
  id: o.id,
  kind: o.art === 'tisch' ? 'item' : o.art === 'portal' ? 'goal' : 'target',
  x: o.x,
  z: o.z,
}));

export type BlattId = 'stadt' | 'umland' | 'fern' | NebenweltId;

export interface KartenBlatt {
  id: BlattId;
  titel: string;
  /** Kurzer Name für die Wahl im Kartenfenster. */
  kurz: string;
  hinweis: string;
  grenzen: MinimapBounds;
  gebiete: readonly MinimapArea[];
  orte: readonly MinimapPoint[];
}

export const STADTPLAN: KartenBlatt = {
  id: 'stadt',
  titel: 'Stadtplan',
  kurz: 'Stadt',
  hinweis: 'Gelb: Markt, rot: Brettgasse, grün: Abenteuer, blau: Gelehrte, lila: Kirche. Raute: Spieltisch, Quadrat: Portal, Kreuz: Platz, Stern: deine Party.',
  grenzen: KARTE_GRENZEN,
  gebiete: KARTE_GEBIETE,
  orte: KARTE_ORTE,
};

/** Kante des Blatts vom fernen Land: quadratisch wie der Stadtplan. */
const BLATT = FERN_GEBIET.z1 - FERN_GEBIET.z0;
const BLATT_X = (FERN_GEBIET.x0 + FERN_GEBIET.x1 - BLATT) / 2;

/** Karte des fernen Landes (#2257): Pass, Weg, Savanne und ihre Orte. */
export const FERNPLAN: KartenBlatt = {
  id: 'fern',
  titel: 'Albpass und Savanne',
  kurz: 'Savanne',
  hinweis: 'Grau: Albpass, gelb: Savanne, blau: Wasserloch, braun: Albweg. Kreuz: Pass, Wasserloch und Affenfelsen, Stern: deine Party.',
  grenzen: { minX: BLATT_X, maxX: BLATT_X + BLATT, minZ: FERN_GEBIET.z0, maxZ: FERN_GEBIET.z1 },
  gebiete: [
    { x0: FERN_GEBIET.x0, z0: FERN_GEBIET.z0, x1: FERN_GEBIET.x1, z1: 1800, color: '#8f968c', name: 'Albpass' },
    { x0: FERN_GEBIET.x0, z0: 1800, x1: FERN_GEBIET.x1, z1: FERN_GEBIET.z1, color: '#d9b462', name: 'Savanne' },
    { x0: WASSERLOCH.x - 32, z0: WASSERLOCH.z - 32, x1: WASSERLOCH.x + 32, z1: WASSERLOCH.z + 32, color: '#4fa8d6', name: 'Wasserloch' },
    ...ALBWEG.slice(1).flatMap(([x, z], i) => {
      const [vx, vz] = ALBWEG[i]!;
      return z > FERN_GEBIET.z0 ? [{ x0: Math.min(x, vx) - 6, z0: Math.max(vz, FERN_GEBIET.z0), x1: Math.max(x, vx) + 6, z1: z, color: '#a0743c', name: 'Albweg' }] : [];
    }),
  ],
  orte: [
    { id: 'fern-pass', kind: 'target', x: -200, z: 1590 },
    { id: 'fern-wasserloch', kind: 'target', x: WASSERLOCH.x, z: WASSERLOCH.z },
    { id: 'fern-affenfelsen', kind: 'target', x: AFFENFELSEN.x, z: AFFENFELSEN.z },
  ],
};

/** Ausschnitt des Umlands: von der alten Buche bis zur Achalm. */
const UMLAND_GRENZEN: MinimapBounds = { minX: -500, maxX: 660, minZ: -370, maxZ: 790 };

/** Karte des Lands um die Stadt (#2366): die Landschaften als Farbflächen, die Stadt grau, die Tore als Quadrate. */
export function umlandPlan(tore: readonly Pick<NebenTor, 'welt' | 'x' | 'z'>[] = []): KartenBlatt {
  return {
    id: 'umland',
    titel: 'Rund um die Stadt',
    kurz: 'Umland',
    hinweis: 'Grau: Stadt. Die Landschaften haben die Farben ihrer Knöpfe. Quadrat: Tor, Stern: deine Party.',
    grenzen: UMLAND_GRENZEN,
    gebiete: [
      ...LANDSCHAFTEN.flatMap((l) => {
        const ziel = LANDSCHAFTSZIELE.find((z) => z.id === l.id && z.blatt === 'umland');
        return ziel ? [{ ...l.gebiet, color: ziel.farbe, name: l.name }] : [];
      }),
      { x0: -STADT_R, z0: -STADT_R, x1: STADT_R, z1: STADT_R, color: '#6f6a62', name: 'Stadt' },
    ],
    orte: tore.map((t) => ({ id: `tor-${t.welt}`, kind: 'goal' as const, x: t.x, z: t.z })),
  };
}

/** Karte einer Nebenwelt (#2258): Plätze und Rücktor. */
function nebenPlan(n: Nebenwelt): KartenBlatt {
  const [mx, mz] = n.mitte;
  return {
    id: n.id,
    titel: n.name,
    kurz: n.id === 'hoehlen' ? 'Höhlen' : 'Miniatur',
    hinweis: `${n.orte.map((o) => o.name).join(', ')}. Quadrat: Tor zurück, Stern: deine Party.`,
    grenzen: { minX: mx - n.halb, maxX: mx + n.halb, minZ: mz - n.halb, maxZ: mz + n.halb },
    gebiete: n.orte.map((o) => ({ x0: o.x - o.r, z0: o.z - o.r, x1: o.x + o.r, z1: o.z + o.r, color: n.boden, name: o.name })),
    orte: [{ id: `${n.id}-ausgang`, kind: 'goal', x: n.ausgang[0], z: n.ausgang[1] }],
  };
}

/** Welche Karte gilt an diesem Ort? */
export function blattFuer(x: number, z: number, tore: readonly Pick<NebenTor, 'welt' | 'x' | 'z'>[] = []): KartenBlatt {
  const neben = nebenweltAn(x, z);
  if (neben) return nebenPlan(neben);
  if (inFerne(x, z)) return FERNPLAN;
  return Math.max(Math.abs(x), Math.abs(z)) <= KARTE_GRENZEN.maxX ? STADTPLAN : umlandPlan(tore);
}

/** Blätter zur Wahl im Kartenfenster: Stadt, Umland, Savanne und, falls man dort ist, die Nebenwelt. */
export function kartenBlaetter(x: number, z: number, tore: readonly Pick<NebenTor, 'welt' | 'x' | 'z'>[] = []): KartenBlatt[] {
  const neben = nebenweltAn(x, z);
  return [...(neben ? [nebenPlan(neben)] : []), STADTPLAN, umlandPlan(tore), FERNPLAN];
}

/** Steht `p` auf diesem Blatt? Auf dem Stadtplan bleiben Ferne am Rand sichtbar. */
function aufBlatt(blatt: KartenBlatt, p: readonly [number, number]): boolean {
  const neben = nebenweltAn(p[0], p[1]);
  if (neben) return neben.id === blatt.id;
  if (blatt.id === 'stadt') return true;
  return blatt.id === (inFerne(p[0], p[1]) ? 'fern' : 'umland');
}

/** Alle Punkte: feste Orte, Mitspieler und die eigene Figur (zuletzt, wird obenauf gezeichnet). */
export function karteBauen(eigen: readonly [number, number], andere: readonly (readonly [number, number])[], party: readonly (readonly [number, number])[] = [], blatt: KartenBlatt = blattFuer(eigen[0], eigen[1])): MinimapPoint[] {
  const drauf = (p: readonly [number, number]) => aufBlatt(blatt, p);
  return [
    ...blatt.orte,
    ...andere.filter(drauf).map((p, i) => ({ id: `p${i}`, kind: 'player' as const, x: p[0], z: p[1] })),
    ...party.filter(drauf).map((p, i) => ({ id: `party${i}`, kind: 'friend' as const, x: p[0], z: p[1] })),
    // Auf einem anderen Blatt als dem eigenen steht man nicht (sonst klebte das Zeichen am Rand).
    ...(drauf(eigen) ? [{ id: 'self', kind: 'self' as const, x: eigen[0], z: eigen[1] }] : []),
  ];
}

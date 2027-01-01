import type { MinimapArea } from '@brett-und-blatt/hud';
import { SCHOENBERG } from './schoenberg/plan';
import { STEG } from './stocherkahn/strecke';
import type { MinimapBounds, MinimapKind, MinimapPoint } from '@brett-und-blatt/hud/light';
import { AUSSICHT, BAMBUSWEGE, HAENGEBRUECKEN, HB, SCHLUCHT, schluchtX } from './bambus';
import { TEEHAUS } from './biome/bambusberge';
import { LAGER_REGEN, TIGERLICHTUNG } from './biome/regenwald';
import { GOLFPARK } from './golf/sperre';
import { RUEBENACKER } from './ruebenacker/sperre';
import { FARNSCHLUCHT, FLUSS, REGENBRUECKEN, URWALDWEGE, farnX, flussX } from './regenwald';
import { AFFENFELSEN, ALBWEG, FERN_GEBIET, WASSERLOCH, inFerne } from './ferne';
import { DONAU, DONAU_BREITER } from './geo/heimat';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { LAGEN, rectWelt, toWelt, type Lage } from './lage';
import { BAMBUS_WELT, REGEN_WELT, WUESTE_WELT } from './lande';
import { LANDSCHAFTEN } from './landschaften';
import { nebenweltAn, type NebenTor, type Nebenwelt, type NebenweltId } from './nebenwelt/index';
import { ORTSCHAFTEN } from './ortschaften';
import { ORTE } from './orte';
import { LANDSCHAFTSZIELE, landzielAnkunft } from './reiseziele';
import { ACKER_ANKUNFT } from './ruebenacker/huegel';
import { SEE_START } from './stausee/platz';
import { TURM_START } from './turm/platz';
import type { Welt } from './welt';
import { STADT_R } from './spec';
import { STADT_NEU } from './stadtNeu/an';
import { NEUE_GEBIETE, NEUE_GRENZEN, NEUER_HINWEIS } from './stadtNeu/karte';
import { MUTSCHELBACH_TRAVEL_TARGETS, TELEPORT_TARGET_RADIUS } from '@brett-und-blatt/online';
import { inMauer, QUARTIERE } from './stadtNeu/plan';
import { QUARTIER_FARBEN } from './stadtNeu/karte';
import { STADTTEILE, type Stadtteil, type StadtteilId } from './stadtteile';
import { FELSBOEGEN, KARAWANSEREI, OASEN, TAFELFELS, WUESTENWEGE } from './wueste';

/*
 * Schnellreise und Minikarte der Stadt (Lobby-HUD, #2161): Das Weltmenü bietet je Stadtteil einen Eintrag, der die eigene
 * Figur an dessen Ankunftspunkt setzt; die Minikarte färbt die Viertel ein und zeigt Tische, Portale und Plätze als Punkte.
 * Reine Rechnung ohne three, React und DOM.
 */

export interface Reiseziel {
  id: StadtteilId | 'spielgaerten' | 'tor';
  name: string;
  farbe: string;
  x: number;
  z: number;
  /** Kamerawinkel (`yaw` zeigt von der Figur zur Kamera): die Figur blickt zur Stadtmitte, die Kamera steht auf der Außenseite. */
  yaw: number;
}

/** Kennung, Name, Farbe und Ankunft je Viertel: die fünf alten, mit `stadt=neu` die sieben neuen. */
const VIERTEL: readonly { id: Reiseziel['id']; name: string; farbe: string; ankunft: readonly [number, number] }[] = STADT_NEU
  ? QUARTIERE.map((q) => ({ id: q.kennung, name: q.name, farbe: QUARTIER_FARBEN[q.id], ankunft: q.ankunft }))
  : STADTTEILE.map((s: Stadtteil) => s);

/** Ziele der Schnellreise in der Reihenfolge der Viertel. */
export const SCHNELLREISE: readonly Reiseziel[] = VIERTEL.map((s) => ({
  id: s.id,
  name: s.name,
  farbe: s.farbe,
  x: s.ankunft[0],
  z: s.ankunft[1],
  yaw: s.id === 'markt' ? Math.PI : Math.atan2(s.ankunft[0], s.ankunft[1]),
}));

/**
 * Nimmt ein Raum den Sprung zu diesem Punkt an? Der Spieleserver kennt nur feste Reiseziele; anderswohin würde er Reisende
 * zurücksetzen. Unter `stadt=neu` prüft das die Viertel; ein Viertel ohne Ziel in `MUTSCHELBACH_TRAVEL_TARGETS` wird im Raum
 * nicht angeboten.
 */
export function imRaumErreichbar(x: number, y: number, z: number): boolean {
  return MUTSCHELBACH_TRAVEL_TARGETS.some((t) => Math.hypot(t[0] - x, t[1] - y, t[2] - z) <= TELEPORT_TARGET_RADIUS);
}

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
export const KARTE_ORTE: readonly MinimapPoint[] = ORTE.filter((o) => o.art !== 'portal' || o.gruppe !== 'ortschaft').map((o) => ({
  id: o.id,
  kind: o.art === 'tisch' ? 'item' : o.art === 'portal' ? 'goal' : 'target',
  x: o.x,
  z: o.z,
}));

export type BlattId = 'stadt' | 'umland' | 'fern' | 'bambus' | 'regenwald' | 'wueste' | NebenweltId;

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
  hinweis: STADT_NEU ? NEUER_HINWEIS : 'Gelb: Markt, rot: Brettgasse, grün: Abenteuer, blau: Gelehrte, lila: Kirche. Raute: Spieltisch, Quadrat: Portal, Kreuz: Platz, Stern: deine Party.',
  grenzen: STADT_NEU ? NEUE_GRENZEN : KARTE_GRENZEN,
  gebiete: STADT_NEU ? NEUE_GEBIETE : KARTE_GEBIETE,
  orte: KARTE_ORTE,
};

const punktSavanne = (id: string, p: { x: number; z: number }) => {
  const [x, z] = toWelt(LAGEN.savanne, p.x, p.z);
  return { id, kind: 'target' as const, x, z };
};

/** Eine geschlängelte Schlucht auf der Karte: kurze Stücke entlang ihrer Mitte. */
function schluchtStuecke(l: Lage, s: { kante: number; z0: number; z1: number }, mitte: (z: number) => number, color: string, name: string): MinimapArea[] {
  const n = Math.ceil((s.z1 - s.z0) / 40);
  const lang = (s.z1 - s.z0) / n;
  return Array.from({ length: n }, (_, i) => {
    const z0 = s.z0 + i * lang;
    const x = mitte(z0 + lang / 2);
    return flaecheIn(l, { x0: x - s.kante, z0, x1: x + s.kante, z1: z0 + lang, color, name });
  });
}

/** Kante des Blatts vom fernen Land: quadratisch wie der Stadtplan. */
const BLATT = FERN_GEBIET.z1 - FERN_GEBIET.z0;
const BLATT_X = (FERN_GEBIET.x0 + FERN_GEBIET.x1 - BLATT) / 2;

/** Hier beginnt auf dem Blatt die Savanne. */
const SAVANNE_AB = NEUE_LANDSCHAFT ? 1814 : 1400;
const PASS = toWelt(LAGEN.albpass, -200, NEUE_LANDSCHAFT ? 1650 : 1590);

/** Karte des fernen Landes (#2257): Pass, Weg, Savanne und ihre Orte. */
export const FERNPLAN: KartenBlatt = {
  id: 'fern',
  titel: 'Donautal und Savanne',
  kurz: 'Savanne',
  hinweis: 'Grün: Alb, blau: Donau und Wasserloch, gelb: Savanne, braun: Albweg. Kreuz: Donautal, Wasserloch und Affenfelsen, Stern: deine Party.',
  grenzen: { minX: BLATT_X, maxX: BLATT_X + BLATT, minZ: FERN_GEBIET.z0, maxZ: FERN_GEBIET.z1 },
  gebiete: [
    { x0: FERN_GEBIET.x0, z0: FERN_GEBIET.z0, x1: FERN_GEBIET.x1, z1: SAVANNE_AB, color: '#8fae74', name: 'Donautal' },
    { x0: FERN_GEBIET.x0, z0: SAVANNE_AB, x1: FERN_GEBIET.x1, z1: FERN_GEBIET.z1, color: '#d9b462', name: 'Savanne' },
    { ...rectWelt(LAGEN.savanne, { x0: WASSERLOCH.x - 32, z0: WASSERLOCH.z - 32, x1: WASSERLOCH.x + 32, z1: WASSERLOCH.z + 32 }), color: '#4fa8d6', name: 'Wasserloch' },
    ...(NEUE_LANDSCHAFT
      ? DONAU.slice(1).flatMap(([x, z], i) => {
          const [vx, vz] = DONAU[i]!;
          const halb = DONAU_BREITER + 6;
          return x > BLATT_X && vx < BLATT_X + BLATT ? [{ x0: vx, z0: Math.min(z, vz) - halb, x1: x, z1: Math.max(z, vz) + halb, color: '#4fa8d6', name: 'Donau' }] : [];
        })
      : []),
    ...ALBWEG.slice(1).flatMap(([x, z], i) => {
      const [vx, vz] = ALBWEG[i]!;
      return z > FERN_GEBIET.z0 ? [{ x0: Math.min(x, vx) - 6, z0: Math.max(vz, FERN_GEBIET.z0), x1: Math.max(x, vx) + 6, z1: z, color: '#a0743c', name: 'Albweg' }] : [];
    }),
  ],
  orte: [
    { id: 'fern-pass', kind: 'target' as const, x: PASS[0], z: PASS[1] },
    punktSavanne('fern-wasserloch', WASSERLOCH),
    punktSavanne('fern-affenfelsen', AFFENFELSEN),
  ],
};

/** Eine Fläche und ein Punkt aus den Koordinaten eines Landes auf der Karte der Welt. */
const flaecheIn = (l: Lage, a: MinimapArea): MinimapArea => ({ ...a, ...rectWelt(l, a) });
const punktIn = (l: Lage, id: string, p: { x: number; z: number }) => {
  const [x, z] = toWelt(l, p.x, p.z);
  return { id, kind: 'target' as const, x, z };
};

/** Die Wege in kurzen Stücken: Die Karte kennt nur Rechtecke. */
function wegStuecke(l: Lage, wege: typeof BAMBUSWEGE, g: { x0: number; z0: number; x1: number; z1: number }) {
  return wege.map((weg) => weg.map(([x, z]) => toWelt(l, x, z))).flatMap((weg) =>
    weg.slice(1).flatMap(([x, z], i) => {
      const [vx, vz] = weg[i]!;
      const n = Math.ceil(Math.hypot(x - vx, z - vz) / 14);
      return Array.from({ length: n }, (_, k) => {
        const px = vx + ((x - vx) * (k + 0.5)) / n;
        const pz = vz + ((z - vz) * (k + 0.5)) / n;
        return { x0: px - 8, z0: pz - 8, x1: px + 8, z1: pz + 8, color: '#a0743c', name: 'Weg' };
      }).filter((r) => r.x0 >= g.x0 && r.x1 <= g.x1 && r.z0 >= g.z0 && r.z1 <= g.z1);
    }),
  );
}

/** Karte der Bambusberge (#2385): Wege, Schlucht, Brücken und Orte; quadratisch um das Gebiet. */
const B = BAMBUS_WELT;
const B_KANTE = Math.max(B.x1 - B.x0, B.z1 - B.z0);
const B_X = (B.x0 + B.x1 - B_KANTE) / 2;
const B_Z = (B.z0 + B.z1 - B_KANTE) / 2;

export const BAMBUSPLAN: KartenBlatt = {
  id: 'bambus',
  titel: 'Bambusberge',
  kurz: 'Bambus',
  hinweis: 'Grün: Bambusberge, grau: Nebelschlucht, braun: Wege und Brücken. Kreuz: Teehaus und Aussicht, Stern: deine Party.',
  grenzen: { minX: B_X, maxX: B_X + B_KANTE, minZ: B_Z, maxZ: B_Z + B_KANTE },
  gebiete: [
    { ...B, color: '#8fbc72', name: 'Bambusberge' },
    ...schluchtStuecke(LAGEN.bambus, SCHLUCHT, schluchtX, '#7f8a86', 'Nebelschlucht'),
    ...wegStuecke(LAGEN.bambus, BAMBUSWEGE, B),
    ...HAENGEBRUECKEN.map((z) => flaecheIn(LAGEN.bambus, { x0: SCHLUCHT.x - HB.lang, z0: z - 6, x1: SCHLUCHT.x + HB.lang, z1: z + 6, color: '#6b4a26', name: 'Hängebrücke' })),
  ],
  orte: [
    punktIn(LAGEN.bambus, 'bambus-teehaus', TEEHAUS),
    punktIn(LAGEN.bambus, 'bambus-aussicht', AUSSICHT),
  ],
};

/** Karte des Regenwalds (#2392): Wege, Schluchten, Brücken und Orte; quadratisch um das Gebiet. */
const R = REGEN_WELT;
const R_KANTE = Math.max(R.x1 - R.x0, R.z1 - R.z0);
const R_X = (R.x0 + R.x1 - R_KANTE) / 2;
const R_Z = (R.z0 + R.z1 - R_KANTE) / 2;

export const REGENWALDPLAN: KartenBlatt = {
  id: 'regenwald',
  titel: 'Regenwald',
  kurz: 'Regenwald',
  hinweis: 'Grün: Regenwald, blau: Fluss, grau: Farnschlucht, braun: Wege und Brücken. Kreuz: Lager, Baumdorf, Aussichtsbaum und Tigerlichtung, Stern: deine Party.',
  grenzen: { minX: R_X, maxX: R_X + R_KANTE, minZ: R_Z, maxZ: R_Z + R_KANTE },
  gebiete: [
    { ...R, color: '#4f8f52', name: 'Regenwald' },
    ...schluchtStuecke(LAGEN.regen, FLUSS, flussX, '#4fa8d6', 'Flussschlucht'),
    ...schluchtStuecke(LAGEN.regen, FARNSCHLUCHT, farnX, '#6d7466', 'Farnschlucht'),
    ...wegStuecke(LAGEN.regen, URWALDWEGE, R),
    ...REGENBRUECKEN.map((b) => flaecheIn(LAGEN.regen, { x0: b.x - b.lang, z0: b.z - 6, x1: b.x + b.lang, z1: b.z + 6, color: '#6b4a26', name: 'Hängebrücke' })),
  ],
  orte: [
    punktIn(LAGEN.regen, 'regen-lager', LAGER_REGEN),
    punktIn(LAGEN.regen, 'regen-baumdorf', { x: 715, z: 2488 }),
    punktIn(LAGEN.regen, 'regen-aussicht', { x: 1006, z: 2269 }),
    punktIn(LAGEN.regen, 'regen-tiger', TIGERLICHTUNG),
  ],
};

/** Karte der Wüste (#2402): Wege, Oasen, Karawanserei, Felsbögen und Tafelfels; quadratisch um das Gebiet. */
const W = WUESTE_WELT;
const W_KANTE = Math.max(W.x1 - W.x0, W.z1 - W.z0);
const W_X = (W.x0 + W.x1 - W_KANTE) / 2;
const W_Z = (W.z0 + W.z1 - W_KANTE) / 2;

export const WUESTENPLAN: KartenBlatt = {
  id: 'wueste',
  titel: 'Wüste',
  kurz: 'Wüste',
  hinweis: 'Gelb: Wüste, blau: Oasen, rot: Fels, braun: Wege und Karawanserei. Kreuz: Karawanserei, Oasen, Felsbögen und Tafelfels, Stern: deine Party.',
  grenzen: { minX: W_X, maxX: W_X + W_KANTE, minZ: W_Z, maxZ: W_Z + W_KANTE },
  gebiete: [
    { ...W, color: '#e8c27c', name: 'Wüste' },
    ...OASEN.map((o) => flaecheIn(LAGEN.wueste, { x0: o.x - o.r, z0: o.z - o.r, x1: o.x + o.r, z1: o.z + o.r, color: '#4fa8d6', name: 'Oase' })),
    flaecheIn(LAGEN.wueste, { x0: TAFELFELS.x - TAFELFELS.fuss, z0: TAFELFELS.z - TAFELFELS.fuss, x1: TAFELFELS.x + TAFELFELS.fuss, z1: TAFELFELS.z + TAFELFELS.fuss, color: '#c2744a', name: 'Tafelfels' }),
    ...wegStuecke(LAGEN.wueste, WUESTENWEGE, W),
    flaecheIn(LAGEN.wueste, { x0: KARAWANSEREI.x - 18, z0: KARAWANSEREI.z - 16, x1: KARAWANSEREI.x + 18, z1: KARAWANSEREI.z + 16, color: '#8a5a32', name: 'Karawanserei' }),
  ],
  orte: [
    punktIn(LAGEN.wueste, 'wueste-karawanserei', KARAWANSEREI),
    punktIn(LAGEN.wueste, 'wueste-oase', OASEN[0]),
    punktIn(LAGEN.wueste, 'wueste-quelle', OASEN[1]),
    ...FELSBOEGEN.map((b, i) => punktIn(LAGEN.wueste, `wueste-bogen${i}`, b)),
    punktIn(LAGEN.wueste, 'wueste-tafelfels', TAFELFELS),
  ],
};

/** Welches Blatt gilt im fernen Land? */
const fernBlatt = (x: number, z: number): 'fern' | 'bambus' | 'regenwald' | 'wueste' => {
  const in_ = (r: { x0: number; z0: number; x1: number; z1: number }) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  if (in_(W) && x > W.x0) return 'wueste';
  if (in_(B) && x < B.x1) return 'bambus';
  return in_(R) && x > R.x0 ? 'regenwald' : 'fern';
};

/** Ausschnitt des Umlands: mit allen Orten, von Mittelstadt bis Lichtenstein. */
const UMLAND_GRENZEN: MinimapBounds = { minX: -700, maxX: 820, minZ: -900, maxZ: 990 };

/** Karte des Lands um die Stadt (#2366): die Landschaften als Farbflächen, die Stadt grau, die Tore als Quadrate. */
export function umlandPlan(tore: readonly Pick<NebenTor, 'welt' | 'x' | 'z'>[] = []): KartenBlatt {
  return {
    id: 'umland',
    titel: 'Rund um die Stadt',
    kurz: 'Umland',
    hinweis: 'Grau: Stadt, hellgrün darüber: Minigolf-Park, braun im Südosten: Königsgarten. Die Landschaften haben die Farben ihrer Knöpfe. Quadrat: Tor, Stern: deine Party.',
    grenzen: UMLAND_GRENZEN,
    gebiete: [
      ...LANDSCHAFTEN.flatMap((l) => {
        const ziel = LANDSCHAFTSZIELE.find((z) => z.id === l.id && z.blatt === 'umland' && l.gebiet.x1 > UMLAND_GRENZEN.minX);
        return ziel ? [{ ...l.gebiet, color: ziel.farbe, name: l.name }] : [];
      }),
      ...ORTSCHAFTEN.map((o) => ({ x0: o.x - o.halb, z0: o.z - o.halb, x1: o.x + o.halb, z1: o.z + o.halb, color: o.farbe, name: o.name })),
      ...(STADT_NEU ? NEUE_GEBIETE.map((g) => (g.name === 'Stadtmauer' ? g : { ...g, color: '#6f6a62' })) : [{ x0: -STADT_R, z0: -STADT_R, x1: STADT_R, z1: STADT_R, color: '#6f6a62', name: 'Stadt' }]),
      { x0: GOLFPARK.x0, z0: GOLFPARK.z0, x1: GOLFPARK.x1, z1: GOLFPARK.z1, color: '#7ccf8e', name: 'Minigolf-Park' },
      { x0: RUEBENACKER.x0, z0: RUEBENACKER.z0, x1: RUEBENACKER.x1, z1: RUEBENACKER.z1, color: '#c99a5b', name: 'Königsgarten' },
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
  if (inFerne(x, z)) return { fern: FERNPLAN, bambus: BAMBUSPLAN, regenwald: REGENWALDPLAN, wueste: WUESTENPLAN }[fernBlatt(x, z)];
  return (STADT_NEU ? inMauer(x, z) : Math.max(Math.abs(x), Math.abs(z)) <= KARTE_GRENZEN.maxX) ? STADTPLAN : umlandPlan(tore);
}

/** Blätter zur Wahl im Kartenfenster: Stadt, Umland, Savanne und, falls man dort ist, die Nebenwelt. */
export function kartenBlaetter(x: number, z: number, tore: readonly Pick<NebenTor, 'welt' | 'x' | 'z'>[] = []): KartenBlatt[] {
  const neben = nebenweltAn(x, z);
  return [...(neben ? [nebenPlan(neben)] : []), STADTPLAN, umlandPlan(tore), FERNPLAN, BAMBUSPLAN, REGENWALDPLAN, WUESTENPLAN];
}

/** Steht `p` auf diesem Blatt? Auf dem Stadtplan bleiben Ferne am Rand sichtbar. */
function aufBlatt(blatt: KartenBlatt, p: readonly [number, number]): boolean {
  const neben = nebenweltAn(p[0], p[1]);
  if (neben) return neben.id === blatt.id;
  if (blatt.id === 'stadt') return true;
  return blatt.id === (inFerne(p[0], p[1]) ? fernBlatt(p[0], p[1]) : 'umland');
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

/**
 * Ankunft aus einem Link (`#/welt/mutschelbach?ziel=…`): `turmplatz`, `ruebenacker`, `schule` oder `reise-<Kennung>` mit der Kennung eines Stadtteils,
 * einer Landschaft oder eines Tors. `null` bei allem anderen; dann gelten die übrigen Ankunftsorte der Bühne.
 */
export function linkAnkunft(welt: Welt, ziel: string): { x: number; z: number; yaw: number } | null {
  // In der neuen Stadt führt der alte Link an den Stausee, wo man Turmbau spielt.
  if (ziel === 'turmplatz') return STADT_NEU ? { ...SEE_START } : { x: TURM_START.x, z: TURM_START.z, yaw: TURM_START.yaw };
  if (ziel === 'ruebenacker') return { ...ACKER_ANKUNFT };
  // Auf dem Kahnsteg unter der Neckarbrücke, Blick aufs Wasser.
  if (ziel === 'stocherkahn') return { x: STEG.x1 + 0.4, z: STEG.z, yaw: Math.PI / 2 };
  // Vor dem Eingang des Schönbergturms, Blick nach Norden auf den Turm und Pfullingen.
  if (ziel === 'schoenbergturm') return { x: SCHOENBERG.x, z: SCHOENBERG.z + 16, yaw: 0 };
  if (ziel === 'schule') {
    // Vor dem Portal am Schultor, Blick nach Norden auf die Schule.
    const [x, z] = ORTE.find((o) => o.id === 'portal-figurenzauber-schule')!.ankunft;
    return { x, z, yaw: 0 };
  }
  if (!ziel.startsWith('reise-')) return null;
  const id = ziel.slice('reise-'.length);
  return schnellreiseZiel(id) ?? landzielAnkunft(welt, id);
}

/*
 * Schmuck des Minigolf-Parks (#2112): ein kleiner mittelalterlicher Festplatz rund um die neun Bahnen – Torhaus, Palisade,
 * Schlägerausgabe, Brunnen, Rosengarten und zu jeder Bahn eine Szene, die zu ihrem Namen passt. Nur Daten, ohne three und
 * React. Alles steht innerhalb von `GOLFPARK`, abseits der Bahnen und Wege (geprüft in `test/golf.test.ts`), und ändert
 * weder Bahnen noch Ballphysik.
 */
import { kenneyModelBox, placementBox, type KenneyPlacement, type KenneyVec3 } from '@brett-und-blatt/kenney3d/light';

type Hoehe = (x: number, z: number) => number;

export interface DekoTeil extends KenneyPlacement {
  /** Die Spielfigur läuft nicht hindurch. */
  fest?: true;
}

export type LichtArt = 'laterne' | 'fackel' | 'feuer';
export interface DekoLicht {
  art: LichtArt;
  pos: KenneyVec3;
}

export interface ParkDeko {
  teile: DekoTeil[];
  lichter: DekoLicht[];
  /** Wimpelketten von Punkt zu Punkt. */
  ketten: readonly (readonly [KenneyVec3, KenneyVec3])[];
}

interface Wahl {
  /** Höhe über dem Boden. */
  h?: number;
  fest?: boolean;
  farbe?: readonly [number, number, number];
  /** Bodenhöhe von dieser Stelle nehmen (Teile eines Gebäudes stehen auf einer Höhe). */
  boden?: readonly [number, number];
}

const KITS = {
  burg: 'castle-kit',
  stadt: 'fantasy-town-kit',
  natur: 'nature-kit',
  golf: 'minigolf-kit',
  hof: 'graveyard-kit',
  lager: 'survival-kit',
  arena: 'mini-arena',
  verlies: 'mini-dungeon',
  wald: 'mini-forest',
  fest: 'holiday-kit',
  tier: 'cube-pets',
  kiste: 'platformer-kit',
} as const;
type KitName = keyof typeof KITS;
type Modell = `${KitName}/${string}`;
type Mass = number | KenneyVec3;

const WASSER = [92, 172, 214] as const;

/** Rand des Parks: feste Riegel statt eines Quaders je Latte. */
export const ZAEUNE: readonly { id: string; x0: number; z0: number; x1: number; z1: number; hoehe: number }[] = [
  { id: 'nord-west', x0: -62.6, z0: -105.4, x1: -42.1, z1: -105.1, hoehe: 1.5 },
  { id: 'nord-ost', x0: -37.9, z0: -105.4, x1: -6.8, z1: -105.1, hoehe: 1.5 },
  { id: 'west', x0: -62.7, z0: -105.4, x1: -62.4, z1: -64.8, hoehe: 1.5 },
  { id: 'sued', x0: -62.6, z0: -65.1, x1: -12.6, z1: -64.7, hoehe: 0.7 },
  { id: 'ost', x0: -7.2, z0: -105.2, x1: -6.8, z1: -75.6, hoehe: 1 },
];

/** Offene Waldpforte in der Palisade, zwischen zwei Türmen. */
export const WALDPFORTE = { x: -40, z: -104.85 } as const;

export function parkDeko(y: Hoehe): ParkDeko {
  const teile: DekoTeil[] = [];
  const lichter: DekoLicht[] = [];
  const ketten: [KenneyVec3, KenneyVec3][] = [];

  /** Stellt ein Modell mit der Mitte seines Grundrisses auf (x, z). */
  const stelle = (name: Modell, x: number, z: number, scale: Mass, rotY = 0, w: Wahl = {}) => {
    const [kit, model] = name.split('/') as [KitName, string];
    const teil: KenneyPlacement = { kit: KITS[kit], model, pos: [0, 0, 0], rotY, scale };
    const b = placementBox(teil, kenneyModelBox(teil));
    const boden = y(...(w.boden ?? [x, z]));
    const pos: KenneyVec3 = [x - (b.min[0] + b.max[0]) / 2, boden + (w.h ?? -0.04) - b.min[1], z - (b.min[2] + b.max[2]) / 2];
    teile.push({ ...teil, pos, ...(w.farbe ? { farbe: w.farbe } : {}), ...(w.fest ? { fest: true } : {}) });
  };
  const fest = (name: Modell, x: number, z: number, scale: Mass, rotY = 0, w: Wahl = {}) => stelle(name, x, z, scale, rotY, { ...w, fest: true });

  const laterne = (x: number, z: number, rotY = 0) => {
    stelle('fest/lantern', x, z, 1.35, rotY);
    lichter.push({ art: 'laterne', pos: [x, y(x, z) + 1.88, z] });
  };
  const fackel = (x: number, z: number) => {
    stelle('stadt/pillar-wood', x, z, [0.9, 1.5, 0.9]);
    lichter.push({ art: 'fackel', pos: [x, y(x, z) + 1.62, z] });
  };
  /** Runder Turm mit blauem Spitzdach. */
  const turm = (x: number, z: number, s: number, hoch = 1) => {
    const boden = [x, z] as const;
    fest('burg/tower-hexagon-base', x, z, [s, s * hoch, s], 0, { boden });
    stelle('burg/tower-hexagon-mid', x, z, s, 0, { boden, h: 1.29 * s * hoch - 0.04 });
    stelle('burg/tower-hexagon-roof', x, z, s, 0, { boden, h: 1.29 * s * hoch + 0.44 * s - 0.04 });
  };
  /** Fachwerkhäuschen, eine Zelle groß, First entlang z. */
  const haus = (x: number, z: number, s: number, rotY: number, waende: readonly [string, string, string, string], dach: string) => {
    const unten = y(x, z) - 0.05;
    waende.forEach((model, i) => teile.push({ kit: KITS.stadt, model, pos: [x, unten, z], scale: s, rotY: (rotY + i * 90) % 360 }));
    teile.push({ kit: KITS.stadt, model: dach, pos: [x, unten + s, z], scale: s, rotY });
    // Unsichtbar steckt der Quader im Haus: ein Klotz, damit niemand hindurchläuft.
    fest('golf/block', x, z, [s * 0.86, s * 6.4, s * 0.86], 0, { farbe: [120, 86, 62], boden: [x, z] });
  };
  const blumen = (x0: number, z0: number, x1: number, z1: number, n: number, s = 2.2) => {
    const sorten = ['flower_redB', 'flower_yellowB', 'flower_purpleC'];
    for (let i = 0; i < n; i += 1) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      stelle(`natur/${sorten[i % 3]!}`, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, s, (i * 75) % 360);
    }
  };
  /** Wasserfläche knapp über der Wiese. */
  const wasser = (x: number, z: number, b: number, l: number) => stelle('golf/block', x, z, [b, 1, l], 0, { farbe: WASSER, h: -0.05 });

  // --- Rand: Palisade im Norden und Westen, Hecke zur Stadtmauer, Mauer zur Nordstraße ---
  const palisade = (n: number, x: (i: number) => number, z: (i: number) => number, rotY: number) => {
    for (let i = 0; i < n; i += 1) stelle('lager/fence-fortified', x(i), z(i), [4.1, 2.8, 3], rotY);
  };
  palisade(10, (i) => -61.6 + i * 2.04, () => -105.25, 0);
  palisade(15, (i) => -36.9 + i * 2.04, () => -105.25, 0);
  palisade(20, () => -62.55, (i) => -104.3 + i * 2.04, 90);
  for (let i = 0; i < 16; i += 1) stelle('stadt/hedge', -61 + i * 3.1, -64.9, [1.5, 1.6, 3.1], 90);
  for (let i = 0; i < 10; i += 1) stelle('hof/stone-wall', -7, -77.1 - i * 3, [3, 1.2, 1.8], 90);
  for (let i = 0; i < 6; i += 1) stelle('hof/border-pillar', -7, -75.6 - i * 6, [1.9, 1.7, 1.9]);

  // --- Eingang: Banner und Wimpel am Torhaus, ein Wachturm daneben ---
  for (const s of [-1, 1]) {
    stelle('burg/flag-banner-short', -6.72, -69 + s * 2.75, [1.4, 2.1, 1.9], 0, { h: 0.75 });
    stelle('burg/flag-pennant', -8.2, -69 + s * 2.8, 2, 90, { h: 5.1 });
  }
  turm(-8.55, -75, 2.1);
  fackel(-10.2, -66.7);
  fackel(-9.55, -73.6);
  stelle('natur/pot_large', -9.9, -65.6, 1.8);
  stelle('natur/flower_redB', -9.9, -65.6, 2.4, 40, { h: 0.2 });
  blumen(-14.6, -65.6, -20, -65.6, 5);

  // --- Festplatz: Schlägerausgabe, Schenke und Brunnen unter Wimpelketten ---
  fest('stadt/stall-red', -14.1, -76.1, 2.1, 270);
  for (const [i, farbe] of (['red', 'blue', 'green'] as const).entries()) stelle(`golf/club-${farbe}`, -12.2 + i * 0.16, -75 - i * 0.12, 1.05, i * 60, { h: 0.12 });
  fest('kiste/barrel', -12.05, -75.1, 1.2);
  for (const [i, farbe] of (['red', 'blue', 'green'] as const).entries()) stelle(`golf/ball-${farbe}`, -14.8 + i * 0.5, -75.6, 3, 0, { h: 0.72 });
  stelle('arena/trophy', -13.2, -75.9, 0.8, 0, { h: 0.72 });
  fest('stadt/stall-green', -22, -76.1, 2.1, 270);
  fest('kiste/barrel', -20.1, -76.4, 1.3);
  fest('kiste/barrel', -20.2, -77.2, 1.3, 40);
  stelle('kiste/barrel', -20.1, -76.8, 1.1, 20, { h: 0.56 });
  fest('kiste/crate', -23.9, -76.6, 1.3, 15);
  fest('stadt/stall', -21.9, -73.4, [1.6, 1.7, 2], 90);
  stelle('stadt/stall-bench', -21.9, -72.45, 1.7, 90);
  stelle('stadt/stall-bench', -21.9, -74.35, 1.7, 90);
  // Ziehbrunnen: Becken, zwei Pfosten, Dach, Eimer.
  const brunnen = [-17.9, -76] as const;
  fest('stadt/fountain-round', ...brunnen, [0.95, 2.4, 0.95]);
  for (const s of [-1, 1]) stelle('stadt/pillar-wood', brunnen[0] + s * 0.78, brunnen[1], [0.9, 2.1, 0.9]);
  stelle('stadt/roof-gable', ...brunnen, [2, 1.3, 1.5], 0, { h: 2 });
  stelle('lager/bucket', brunnen[0], brunnen[1], 2, 0, { h: 1 });
  lichter.push({ art: 'laterne', pos: [brunnen[0], y(...brunnen) + 1.85, brunnen[1]] });
  // Masten der Wimpelketten.
  const masten = [[-12, -72.4], [-12, -78.8], [-24.2, -79], [-24.2, -72.4]] as const;
  for (const [x, z] of masten) stelle('stadt/pillar-wood', x, z, [0.8, 3.4, 0.8]);
  const spitze = ([x, z]: readonly [number, number], h: number): KenneyVec3 => [x, y(x, z) + h, z];
  masten.forEach((m, i) => ketten.push([spitze(m, 3.3), spitze(masten[(i + 1) % 4]!, 3.3)]));
  ketten.push([spitze(masten[0], 3.3), spitze(masten[2], 3.3)], [spitze(masten[1], 3.3), spitze(masten[3], 3.3)]);

  // --- 1 Kleiner Buckel: Katzen machen Buckel auf den Strohballen ---
  fest('hof/hay-bale-bundled', -18.2, -66.6, 1.9);
  fest('hof/hay-bale', -16.8, -66.4, 1.9, 90);
  stelle('tier/animal-cat', -18.2, -66.6, 0.42, 20, { h: 0.68 });
  stelle('tier/animal-cat', -20.4, -66.7, 0.34, 330);

  // --- 2 Um die Ecke: ein Fachwerkhaus steht genau an der Ecke ---
  haus(-28.7, -73.8, 2.3, 0, ['wall-wood-window-shutters', 'wall-wood-detail-cross', 'wall-wood-window-shutters', 'wall-wood-door'], 'roof-high-gable');
  stelle('lager/signpost', -35.3, -66.9, 4, 45);
  laterne(-30.6, -71.7);
  fest('kiste/barrel', -27.1, -72.9, 1.2);
  blumen(-29.7, -72.2, -28.2, -72.2, 3, 2);

  // --- 3 Berg und Tal: Felsen, Tannen und ein Karren voller Steine ---
  fest('natur/rock_tallA', -42, -66.2, 2, 90);
  fest('natur/rock_largeA', -45.4, -66.1, 1.8);
  stelle('natur/tree_pineRoundA', -43.6, -65.9, 1.9);
  stelle('natur/tree_pineRoundA', -49.6, -65.6, 1.2);
  fest('natur/rock_largeA', -47.2, -72.6, 2.2, 90);
  fest('natur/rock_tallA', -49, -73, 1.8);
  stelle('natur/mushroom_redGroup', -45.8, -72.2, 2);
  fest('stadt/cart', -41.2, -72, 1.4, 90);
  stelle('natur/rock_smallFlatA', -41.1, -72, 1.8, 20, { h: 0.6 });
  stelle('natur/rock_smallA', -41.4, -71.9, 1.6, 70, { h: 0.6 });

  // --- 4 Windmühle: Weizenfeld, Strohballen und Mehlkarren ---
  for (const [x, z] of [[-54.7, -74.7], [-53.6, -74.7], [-52.5, -74.7], [-54.7, -73.7], [-53.6, -73.7], [-52.5, -73.7]] as const) stelle('natur/crops_wheatStageB', x, z, [2.1, 1.7, 2.1], 0, { farbe: [228, 188, 92] });
  fest('stadt/cart-high', -53.2, -70.8, 1.5, 90);
  fest('hof/hay-bale-bundled', -60.9, -73, 2, 90);
  fest('hof/hay-bale-bundled', -60.9, -74.6, 2, 90);
  stelle('hof/hay-bale', -60.9, -73.8, 2, 90, { h: 0.72 });

  // --- 5 Hohe Brücke: ein Bach läuft darunter durch, Fahnen zeigen den Brückenzoll ---
  wasser(-48.7, -80.4, 2.6, 11.6);
  for (let i = 0; i < 6; i += 1) {
    stelle('natur/stone_smallFlatA', -50.2 + (i % 2) * 0.15, -75.2 - i * 2.05, 2, i * 50);
    stelle('natur/stone_smallFlatA', -47.2 - (i % 2) * 0.15, -74.9 - i * 2.05, 2, i * 65 + 20);
  }
  stelle('natur/canoe', -48.9, -84, 1.7, 15, { h: 0.06 });
  stelle('natur/lily_large', -48.2, -77.3, 2.2, 0, { h: 0.08 });
  stelle('natur/lily_small', -49.3, -78.6, 2.2, 40, { h: 0.08 });
  stelle('natur/plant_flatTall', -47.4, -75.6, 2.4);
  stelle('natur/plant_flatTall', -50, -86, 2.4, 30);
  for (const x of [-51.4, -46.2]) for (const z of [-79.2, -83]) stelle('burg/flag', x, z, 2, z < -80 ? 90 : 270);

  // --- 6 Burgtor: Burgmauer mit zwei Türmen, gegenüber ein Katapult ---
  for (let i = 0; i < 4; i += 1) stelle('burg/wall-narrow', -21.05 + i * 1.4, -84.35, [1.3, 1.35, 1.4], 90, { boden: [-19, -84.35] });
  teile.push({ kit: KITS.golf, model: 'block', pos: [-18.95, y(-19, -84.35) - 0.05, -84.35], scale: [5.4, 11, 0.4], farbe: [214, 190, 158], fest: true });
  turm(-22.4, -84.3, 1.6, 1.15);
  turm(-15.5, -84.4, 1.6, 1.15);
  for (const [i, x] of [-20.4, -17.6].entries()) stelle(i === 0 ? 'stadt/banner-red' : 'stadt/banner-green', x, -83.92, 1.5, 270, { h: 0.55 });
  fest('burg/siege-catapult', -28, -78, 1.15, 180);

  // --- 7 Looping: Ritterturnier mit Zelten, Schranke, Zielscheibe und Pokal ---
  fest('wald/tent', -21.9, -102.4, 2);
  fest('natur/tent_detailedOpen', -14.2, -103, 2.6);
  for (let i = 0; i < 4; i += 1) stelle('stadt/fence', -20.4 + i * 1.9, -100, [1.5, 2.2, 1.9], 90);
  teile.push({ kit: KITS.golf, model: 'block', pos: [-17.55, y(-17.5, -100) - 0.05, -100], scale: [7.4, 5.4, 0.08], farbe: [146, 92, 62], fest: true });
  stelle('burg/flag', -21.6, -100, 2, 90);
  stelle('burg/flag', -13.5, -100, 2, 90);
  fest('wald/target', -11.4, -99.6, 2.2, 90);
  fest('arena/weapon-rack', -18.2, -102.9, 1.7);
  stelle('arena/weapon-spear', -18.6, -102.9, 2, 0, { h: 0.1 });
  stelle('arena/weapon-spear', -17.9, -102.9, 2, 60, { h: 0.1 });
  for (const x of [-12.4, -20.4]) stelle('arena/banner', x, -97.6, 2);
  fest('arena/statue', -24.2, -93.2, 1.5, 90);
  stelle('verlies/shield-round', -12.6, -102.2, 1.8, 20);

  // --- 8 Rutsche: das Wasser treibt ein Mühlrad ---
  wasser(-36.6, -96.6, 4.4, 1.5);
  stelle('stadt/watermill', -36.6, -96.55, [1.1, 1.45, 1.45], 90, { h: -0.3 });
  haus(-36.6, -94.4, 2.4, 90, ['wall-window-shutters', 'wall-door', 'wall-window-shutters', 'wall-detail-cross'], 'roof-gable');
  fest('natur/log_stack', -33.4, -94.2, 1.9);
  fest('kiste/barrel', -34.6, -93.1, 1.3);
  fest('kiste/crate', -39, -93.4, 1.4, 20);
  stelle('natur/plant_flatTall', -39, -96.9, 2.4);
  stelle('natur/plant_flatTall', -34.1, -96.9, 2.4, 60);

  // --- 9 Sprung über den Teich: Fischerlager am Ufer, Seerosen auf dem Teich ---
  fest('lager/tent-canvas', -49.8, -99.6, 3.8, 90);
  stelle('lager/campfire-pit', -50.4, -96.4, 3.4);
  stelle('lager/campfire-stand', -50.4, -96.4, 3.4);
  stelle('lager/fish', -50.4, -96.4, 3, 0, { h: 0.55 });
  lichter.push({ art: 'feuer', pos: [-50.4, y(-50.4, -96.4) + 0.28, -96.4] });
  stelle('stadt/stall-stool', -51.9, -95.6, 1.7);
  stelle('stadt/stall-stool', -49.2, -95, 1.7);
  stelle('lager/bucket', -52.2, -97.6, 2.4);
  // Der Teich liegt etwas über der Wiese; Ufersteine fassen ihn ein (die Bahn dazwischen bleibt frei).
  for (const [x, z, r] of [[-60.3, -94.9, 0], [-60.4, -93.75, 90], [-55.7, -94.8, 180], [-55.6, -93.75, 270]] as const) stelle('natur/stone_smallFlatA', x, z, [2.2, 7, 2.2], r);
  stelle('natur/lily_large', -59.8, -94.3, 2, 0, { h: 0.33 });
  stelle('natur/lily_small', -56.4, -93.7, 2, 70, { h: 0.33 });

  // --- Waldpforte: zwei Türme und eine Laterne ---
  for (const s of [-1, 1]) {
    fest('burg/tower-square', WALDPFORTE.x + s * 2.12, WALDPFORTE.z, [1.5, 1.9, 1.5]);
    stelle('burg/flag-pennant', WALDPFORTE.x + s * 2.12, WALDPFORTE.z, 1.7, 90, { h: 2.1 });
  }
  ketten.push([spitze([WALDPFORTE.x - 1.35, WALDPFORTE.z], 2.35), spitze([WALDPFORTE.x + 1.35, WALDPFORTE.z], 2.35)]);
  turm(-61.2, -104.1, 1.7, 1.1);

  // --- Rosengarten am Querweg und Rastplatz unter der Brücke ---
  fest('stadt/fountain-round', -20.4, -89.4, 1);
  for (const s of [-1, 1]) {
    stelle('stadt/hedge', -20.4 + s * 3.1, -89.5, [1.6, 1.8, 2.8]);
    stelle('stadt/stall-bench', -20.4 + s * 1.9, -87.75, 1.7, 90);
    blumen(-20.4 + s * 3.75, -88.4, -20.4 + s * 3.75, -90.6, 4);
  }
  stelle('stadt/hedge', -20.4, -91.1, [1.4, 1.6, 5], 90);
  fest('stadt/stall', -40.4, -76, [1.6, 1.7, 2], 90);
  stelle('stadt/stall-bench', -40.4, -75.05, 1.7, 90);
  stelle('stadt/stall-bench', -40.4, -76.95, 1.7, 90);
  fest('kiste/barrel', -38.6, -77.4, 1.2);
  blumen(-42.4, -73.6, -38.4, -73.6, 5);
  blumen(-33, -87.6, -28.4, -87.6, 5);

  // --- Büsche und Gräser in den Ecken ---
  for (const [x, z, s] of [[-52.6, -104, 2.4], [-34.4, -104, 2.4], [-28.6, -103.6, 2], [-8.2, -97.6, 2.4], [-30.8, -90.4, 2.2], [-40.6, -89.8, 2.4], [-23.6, -65.9, 1.9], [-32, -65.9, 2], [-39.4, -79.2, 1.4]] as const) stelle('natur/plant_bushDetailed', x, z, s, (x * 40) % 90);
  for (const [x, z] of [[-31, -104.2], [-8.1, -83.6], [-41.2, -92.6], [-27.8, -91.8], [-34.6, -73]] as const) stelle('natur/grass_leafsLarge', x, z, 2);

  // --- Laternen an den Wegen ---
  for (const [x, z] of [[-9.4, -80.4], [-25.6, -72.4], [-37.9, -71.2], [-45.2, -87.8], [-31.6, -87.5], [-11.9, -87.5], [-53.6, -89.5], [-26.6, -96.6], [-41.4, -101.6], [-52, -65.8]] as const) laterne(x, z);
  fackel(-23.9, -97.6);
  fackel(-16.6, -97.4);

  return { teile, lichter, ketten };
}

/** Feinheiten, auf die die Brille verzichtet (Budget 150 000 Dreiecke je Auge); alles Feste bleibt sichtbar. */
const NUR_AM_BILDSCHIRM = /^(flower_|grass_|plant_|crops_|mushroom_|animal-|ball-|lily_|stone_small|canoe|fish|bucket|trophy|weapon-|shield-|flag-pennant|flag$|stall-stool)/;

/** Schmuck für die Brille. */
export const dekoFuerBrille = (deko: ParkDeko): DekoTeil[] => deko.teile.filter((t) => t.fest || !NUR_AM_BILDSCHIRM.test(t.model));

/** Höhe über dem Boden, ab der ein Teil die Sicht verstellen kann. */
const SICHT_HOCH = 1.6;

/** Teile, hinter oder in denen die Kamera nicht stehen soll: Türme, Häuser, Stände, Zelte. */
export function sichtBloecke(deko: ParkDeko): (x: number, z: number, y: number) => boolean {
  const boxen = deko.teile.flatMap((t) => {
    const b = placementBox(t);
    const [w, h, l] = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    // Schlanke Pfosten, Fahnen und Laternen stören die Sicht kaum.
    return (t.fest || h > SICHT_HOCH || b.min[1] > 1) && Math.min(w, l) > 0.7 && (h > SICHT_HOCH || b.min[1] > 1) ? [b] : [];
  });
  return (x, z, y) => boxen.some((b) => x > b.min[0] - 0.15 && x < b.max[0] + 0.15 && z > b.min[2] - 0.15 && z < b.max[2] + 0.15 && y < b.max[1] + 0.15 && y > b.min[1] - 0.15);
}

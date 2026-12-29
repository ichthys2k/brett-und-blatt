/*
 * Bepflanzung zwischen Heimat, Ländern und Küste (Klimakranz): Jede Richtung setzt ihr Land über dessen Rechteck hinaus
 * fort, in den Diagonalen stehen Übergänge (Nebelwald, Felsgrat, Steppe, Seenhügel). Eine Streuung in Weltkoordinaten, die
 * nur außerhalb der Gebiete der Länder pflanzt und in deren Saum mit ihnen verzahnt. Lockerer als in den Ländern und mit
 * wenigen Modellen je Gegend, damit eine Ansicht nicht mehr kostet als dort.
 */
import type { Biom, Pflanze } from '../biome';
import { HOCHALB_FELS, hochwegDistance, massiv, PLAETZE } from '../gebirge';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { albFeld } from '../geo/boden';
import { inOase } from '../geo/bodensee';
import { imSchwarzwald, schluchtX } from '../geo/schlucht';
import { suedostLand } from '../geo/sandsturm';
import { donauDistance } from '../geo/heimat';
import { aufFlaechenalb, suedAbstand } from '../geo/suedkante';
import { albGilt, kantenAbstand } from '../geo/trauf';
import { inTuebingen, regenwaldTiefe, tuebingenGegend, type TuebingenGegend } from '../geo/tuebingen';
import { HEIM_R, richtung, type Richtung } from '../kranz';
import { valueNoise } from '../rng';
import { ALBPASS } from './albpass';
import { BAMBUSBERGE } from './bambusberge';
import { REGENWALD } from './regenwald';
import { SAVANNE } from './savanne';
import { WUESTE } from './wueste';
import { LAGEN, rectWelt } from '../lage';
import { schlittenBahn } from '../relief';
import { bahnNaehe } from '../schlitten/bahn';
import { BERG, TAL } from '../schlitten/gondel';
import { seedNumber } from '../rng';
import { WELT_SEED } from '../spec';

/* An der Donau pflanzt in der neuen Landschaft nur dieser Übergang, damit die Auen durchgehen. */
const LAENDER = [...(NEUE_LANDSCHAFT ? [] : [ALBPASS]), SAVANNE, BAMBUSBERGE, REGENWALD, WUESTE].map((b) => rectWelt(LAGEN[b.land!], b.landschaft.gebiet));

let aufPiste: ((x: number, z: number) => boolean) | undefined;

/** So weit vor dem Rand eines Landes endet dessen eigener Saum: Dort pflanzt der Übergang mit. */
const VERZAHNT = 45;

/** Liegt `(x, z)` frei von Heimat und Ländern? */
function zwischen(x: number, z: number): boolean {
  // Der Regenwald wächst bis ans Nordufer des Neckars, sonst beginnt der Übergang hinter der Heimat.
  if (Math.hypot(x, z) < HEIM_R + 30 && regenwaldTiefe(x, z) < 8) return false;
  const saum = VERZAHNT * valueNoise(77, x, z, 60);
  if ([[TURM_X, TURM_Z], [WRACK.x, WRACK.z], [ANLEGER.x, ANLEGER.z]].some((o) => Math.hypot(x - o[0]!, z - o[1]!) < 12)) return false;
  if ([TAL, BERG].some((o) => Math.hypot(x - o[0], z - o[1]) < 22)) return false;
  if ((aufPiste ??= bahnNaehe(schlittenBahn(), 14))(x, z)) return false;
  if (hochwegDistance(x, z) < 5 || PLAETZE.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) return false;
  return imSchwarzwald(x, z) || inOase(x, z) || inTuebingen(x, z) || !LAENDER.some((r) => Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z) > saum);
}

/** Südlich davon liegt Savanne, davor das grüne Albhochland. */
const SAVANNE_AB = 1600;

type Gegend = Richtung | 'oase' | 'schwarzwald' | 'hochland' | 'flaechenalb' | 'aue' | 'bergwald' | 'baumgrenze' | 'gipfel' | TuebingenGegend;

export function gegend(x: number, z: number): Gegend {
  const seed = seedNumber(WELT_SEED);
  // Höhenstufen der Hochalb: Bergwald, verschneite Tannen, darüber nur Fels.
  const berg = massiv(seed, x, z) + (valueNoise(80, x, z, 60) - 0.5) * 30;
  if (berg > 25) return berg < 140 ? 'bergwald' : berg < 215 ? 'baumgrenze' : 'gipfel';
  const tuebingen = tuebingenGegend(x, z);
  if (tuebingen) return tuebingen;
  if (inOase(x, z)) return 'oase';
  if (imSchwarzwald(x, z)) return 'schwarzwald';
  const r = richtung(seed, x, z);
  if (NEUE_LANDSCHAFT) {
    if (donauDistance(x, z) < 62 + 34 * valueNoise(78, x, z, 60)) return 'aue';
    // Nördlich der Donau liegt die Alb: oben Hochland, unten Felder.
    const alb = suedAbstand(x, z) > 0;
    if (alb && aufFlaechenalb(x, z) && kantenAbstand(x, z) > 0) return 'flaechenalb';
    if (alb && ((albGilt(x, z) > 0.5 && kantenAbstand(x, z) > -40) || r === 'sued')) return 'hochland';
    const ecke = suedostLand(x, z);
    if (ecke) return ecke === 'wueste' ? 'ost' : 'sued';
    return r;
  }
  return r === 'sued' && z < SAVANNE_AB + 120 * (valueNoise(78, x, z, 130) - 0.5) ? 'hochland' : r;
}

type Wahl = (w: (k: number) => number) => Pflanze;

/** Ein Eintrag: kumulierter Anteil und was dort wächst. */
type Liste = readonly (readonly [bis: number, wahl: Wahl])[];

const eins = (liste: Liste, anteil: number, w: (k: number) => number): Pflanze | null => liste.find(([bis]) => anteil < bis)?.[1](w) ?? null;

const baum = (model: string, s: number, stamm = 0.4): Wahl => (w) => {
  const g = s * (0.8 + w(6) * 0.45);
  return { model, scale: g, kern: [stamm, 4] };
};
const fels = (model: string, s: number, farbe?: readonly [number, number, number]): Wahl => (w) => {
  const g = s * (0.75 + w(6) * 0.6);
  return { model, scale: g, kern: [g * 0.25, g * 0.4], ...(farbe ? { farbe } : {}) };
};
const kraut = (model: string, s: number, farbe?: readonly [number, number, number]): Wahl => (w) => ({ model, scale: s * (0.8 + w(5) * 0.6), ...(farbe ? { farbe } : {}) });

const DUERR = [206, 176, 104] as const;
const GOLD = [222, 188, 96] as const;
const KAKTUS = [96, 138, 78] as const;
const SANDSTEIN = [206, 160, 112] as const;
const GRAU = [150, 144, 132] as const;
/** Steine der Hochalb. */
const HOCHFELS = NEUE_LANDSCHAFT ? HOCHALB_FELS : ([214, 208, 190] as const);

/** Bäume und Felsen: Anteile am Raster von 22 m. */
const GROSS: Readonly<Record<Gegend, Liste>> = {
  nord: [[0.3, baum('tree_default_dark', 9, 0.6)], [0.48, baum('tree_palmDetailedTall', 6)]],
  // Nebelwald.
  nordwest: [[0.28, baum('tree_pineTallA', 6.5)], [0.46, baum('tree_default_dark', 8, 0.6)]],
  // Trockener Felsgrat im Regenschatten.
  nordost: [[0.14, fels('rock_tallA', 6, GRAU)], [0.24, fels('rock_largeA', 5, GRAU)], [0.28, baum('stump_old', 4, 0.5)]],
  ost: [[0.07, (w) => ({ model: 'cactus_tall', scale: 5 + w(6) * 3, farbe: KAKTUS, kern: [0.7, 3] })], [0.13, fels('rock_largeB', 5, SANDSTEIN)]],
  // Steppe.
  suedost: [[0.07, baum('tree_plateau', 7)], [0.11, fels('rock_largeC', 4, SANDSTEIN)]],
  sued: [[0.16, (w) => {
    const g = 0.75 + w(6) * 0.45;
    return { model: 'tree_plateau', scale: [10 * g, 7 * g, 10 * g], kern: [0.45, 5] };
  }], [0.2, fels('rock_largeC', 4.5)]],
  hochland: [[0.14, baum('tree_pineRoundA', 4.5)], [0.2, baum('tree_fat', 5, 0.7)], [0.23, fels('rock_largeB', 4)]],
  // Hecken und einzelne Eichen an den Feldrainen (die Schicht unten wählt die Stellen).
  flaechenalb: [[0.16, baum('tree_oak', 5.5, 0.6)], [0.3, baum('tree_default', 5)], [0.42, baum('tree_detailed', 5)]],
  // Oase am Nordufer des Bodensees: dichte Palmen.
  oase: [[0.14, baum('tree_palmDetailedTall', 7)], [0.26, baum('tree_palm', 6)], [0.36, baum('tree_palmBend', 6)]],
  // Jenseits der Schlucht: dunkle Tannen, dicht an dicht.
  schwarzwald: [[0.34, baum('tree_pineTallA', 8)], [0.5, baum('tree_pineTallA', 6)]],
  // Auwald: Weiden, Pappeln, Erlen.
  aue: [[0.16, baum('tree_default', 7, 0.5)], [0.27, baum('tree_tall', 8.5)], [0.36, baum('tree_detailed', 7, 0.5)]],
  bergwald: [[0.34, baum('tree_pineTallA', 6.5)], [0.46, baum('tree_pineRoundA', 5)]],
  baumgrenze: [[0.16, baum('tree_pineRoundA', 3.5)], [0.22, fels('rock_largeA', 5, HOCHFELS)]],
  gipfel: [[0.1, fels('rock_tallA', 5, HOCHFELS)]],
  // Am Spitzberg und Schlossberg lichter Wald und Weinbergsmauern, im Tal Bäume am Feldrain.
  spitzberg: [[0.16, baum('tree_oak', 5.5, 0.5)], [0.3, baum('tree_default', 5.5)], [0.33, fels('rock_largeB', 3)]],
  tal: [[0.14, baum('tree_oak', 5, 0.5)], [0.26, baum('tree_detailed', 5.5)], [0.34, baum('tree_default', 5.5)]],
  // Seenhügel.
  suedwest: [[0.2, baum('tree_oak', 7, 0.6)], [0.32, baum('tree_default', 6)]],
  west: [[0.2, (w) => {
    const g = 0.7 + w(6) * 0.45;
    return { model: 'crops_bambooStageA', scale: [8 * g, 12 * g, 8 * g], farbe: [124, 170, 72] };
  }], [0.34, baum('tree_pineRoundA', 5)]],
};

/** Gras und Kleinzeug: Anteile am Raster von 9 m. */
const KLEIN: Readonly<Record<Gegend, Liste>> = {
  nord: [[0.3, kraut('grass_large', 4, [86, 144, 72])], [0.4, kraut('plant_bushDetailed', 4)]],
  nordwest: [[0.2, kraut('grass_leafs', 4)], [0.3, kraut('plant_bushSmall', 4)]],
  nordost: [[0.12, kraut('stone_smallFlatA', 3.5, GRAU)], [0.18, kraut('grass', 3, DUERR)]],
  ost: [[0.07, kraut('grass', 3, DUERR)], [0.1, kraut('stone_smallFlatA', 3, SANDSTEIN)]],
  suedost: [[0.32, kraut('grass_large', 3.5, DUERR)], [0.36, kraut('plant_bushSmall', 3, DUERR)]],
  sued: [[0.32, kraut('grass_large', 4, GOLD)], [0.36, kraut('plant_bushSmall', 3.5)]],
  hochland: [[0.2, kraut('grass_leafs', 3)], [0.27, kraut('flower_purpleA', 3)], [0.31, kraut('stone_smallFlatA', 3)]],
  flaechenalb: [[0.18, kraut('grass_leafs', 3)], [0.24, kraut('flower_redA', 3)], [0.3, kraut('flower_yellowA', 3)], [0.34, kraut('plant_bushDetailed', 3.5)]],
  aue: [[0.3, (w) => ({ model: 'grass_large', scale: [3.4, 5.5 + w(5) * 2.5, 3.4], farbe: [112, 164, 84] })], [0.37, kraut('plant_bushDetailed', 4.5)], [0.42, kraut('flower_yellowA', 3)]],
  bergwald: [[0.2, kraut('grass_leafs', 3.5)], [0.25, kraut('stone_smallFlatA', 3.5, HOCHFELS)]],
  baumgrenze: [[0.08, kraut('stone_smallFlatA', 4, HOCHFELS)]],
  gipfel: [[0.06, kraut('stone_smallFlatA', 4, HOCHFELS)]],
  oase: [[0.22, kraut('grass_large', 4.5, [132, 200, 84])], [0.32, kraut('plant_bushLarge', 4, [120, 190, 90])], [0.36, kraut('flower_redA', 3)], [0.4, kraut('flower_yellowA', 3)]],
  schwarzwald: [[0.2, kraut('plant_bushLarge', 4, [50, 92, 58])], [0.26, kraut('grass_leafs', 3.5, [66, 108, 66])]],
  spitzberg: [[0.2, kraut('grass_leafs', 3)], [0.27, kraut('flower_yellowA', 3)], [0.33, kraut('plant_bushDetailed', 3.5)]],
  tal: [[0.2, kraut('grass_leafs', 3)], [0.27, kraut('flower_yellowA', 3)], [0.33, kraut('flower_redA', 3)]],
  suedwest: [[0.2, kraut('grass_leafs', 3.5)], [0.27, kraut('flower_yellowA', 3)], [0.33, kraut('flower_purpleA', 3)]],
  west: [[0.22, kraut('grass_leafs', 3.5)], [0.28, kraut('crops_bambooStageB', 5, [124, 170, 72])]],
};

/** Orte an den Rändern. */
const TURM_Z = -600;
const TURM_X = schluchtX(TURM_Z) + 62;
const WRACK = { x: 2690, z: 320 } as const;
const ANLEGER = { x: -330, z: 2958 } as const;

export const UEBERGANG: Biom = {
  landschaft: { id: 'uebergang', name: 'Übergänge', gebiet: { x0: -3000, z0: -3000, x1: 2900, z1: 3450 }, rand: 0 },
  // Die Bodenfarbe kommt aus dem Kranz (`kranz.ts`).
  boden: { farbe: [0, 0, 0], staerke: 0 },
  schichten: [
    {
      raster: 22,
      abstand: 2.6,
      gross: true,
      waehle: (w, x, z) => {
        // In lockeren Hainen: dazwischen bleibt freies Land. Der Regenwald steht geschlossen.
        const dicht = regenwaldTiefe(x, z) > 0 || inOase(x, z) || imSchwarzwald(x, z);
        const anteil = w(4) * (dicht ? 0.62 : valueNoise(79, x, z, 120) > 0.5 ? 0.7 : 1.9);
        if (anteil >= 0.5 || !zwischen(x, z)) return null;
        const wo = gegend(x, z);
        // Auf den Feldern steht kein Baum, nur am Rain.
        return (wo === 'flaechenalb' || wo === 'tal') && (albFeld(x, z)?.rain ?? 0) > 9 ? null : eins(GROSS[wo], anteil, w);
      },
    },
    {
      raster: 9,
      abstand: 1.2,
      waehle: (w, x, z) => {
        if (w(4) >= 0.42 || !zwischen(x, z)) return null;
        const feld = albFeld(x, z);
        return feld && feld.los < 0.55 && feld.rain > 4 ? null : eins(KLEIN[gegend(x, z)], w(4), w);
      },
    },
  ],
  // Kleine Entdeckungen an den Rändern: ein Aussichtsturm über der Schlucht, ein halb verwehtes Wrack vor dem Sturm und ein
  // Anleger in der Oase.
  orte: NEUE_LANDSCHAFT
    ? [
        {
          id: 'schluchtwarte',
          flaeche: [TURM_X - 8, TURM_Z - 8, TURM_X + 8, TURM_Z + 8],
          teile: [{ kit: 'hexagon-kit', model: 'building-tower', x: TURM_X, z: TURM_Z, scale: 9, kern: [3.6, 8, 3.6] }],
        },
        {
          id: 'duenenwrack',
          flaeche: [WRACK.x - 14, WRACK.z - 14, WRACK.x + 14, WRACK.z + 14],
          teile: [{ kit: 'pirate-kit', model: 'ship-wreck', x: WRACK.x, z: WRACK.z, dy: -2.2, rotY: 90, scale: 1.5, kern: [7, 5, 3] }],
        },
        {
          id: 'anleger',
          flaeche: [ANLEGER.x - 8, ANLEGER.z - 8, ANLEGER.x + 8, ANLEGER.z + 20],
          teile: [
            { kit: 'pirate-kit', model: 'boat-row-large', x: ANLEGER.x, z: ANLEGER.z + 16, rotY: 0, scale: 1.4 },
            { kit: 'fantasy-town-kit', model: 'stall-bench', x: ANLEGER.x - 5, z: ANLEGER.z - 3, scale: 1.8 },
            { kit: 'fantasy-town-kit', model: 'lantern', x: ANLEGER.x + 4, z: ANLEGER.z - 2, scale: 1.8, kern: [0.2, 2.8, 0.2] },
          ],
        },
      ]
    : [],
  schilder: [],
  wirkungen: [],
  // Sparsam: je ein kleines Revier, weit auseinander.
  wesen: [
    NEUE_LANDSCHAFT ? { id: 'uebergang-schoenbuch', a: 'affe', x: -1080, z: -1380, r: 14, n: 2 } : { id: 'uebergang-nebelwald', a: 'reh', x: -1180, z: -1140, r: 14, n: 2 },
    { id: 'uebergang-felsgrat', a: 'bergvogel', x: 1150, z: -1180, r: 12, n: 2 },
    { id: 'uebergang-steppe', a: 'warzenschwein', x: 1180, z: 1120, r: 14, n: 3 },
    { id: 'uebergang-seenhuegel', a: 'reh', x: -1070, z: 1010, r: 14, n: 2 },
    { id: 'uebergang-hochland', a: 'hase', x: 260, z: 1400, r: 12, n: 2 },
    { id: 'uebergang-donau', a: 'reh', x: 330, z: 1690, r: 12, n: 2 },
    { id: 'uebergang-savanne-west', a: 'giraffe', x: -1000, z: 2000, r: 18, n: 2 },
    { id: 'uebergang-savanne-ost', a: 'elefant', x: 650, z: 1960, r: 18, n: 2 },
  ],
};

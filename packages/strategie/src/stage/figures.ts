import type { BufferGeometry } from 'three';

import { ANT_FIGURES } from './ants';
import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, diamondShape, heartShape, polyShape, roundRect, starShape, type Paint, type Vec3 } from './geo';
import { balduin } from './heroes/balduin';
import { benno, bennoturm, klotz, schneeburg } from './heroes/benno';
import { dora } from './heroes/dora';
import { frieda } from './heroes/frieda';
import { kalle } from './heroes/kalle';
import { klara } from './heroes/klara';
import { konrad, konradoben, schubkugel } from './heroes/konrad';
import { kunibert } from './heroes/kunibert';
import { lotte } from './heroes/lotte';
import { meta } from './heroes/meta';
import { mika, stab } from './heroes/mika';
import { minna, rampe } from './heroes/minna';
import { molli } from './heroes/molli';
import { nele } from './heroes/nele';
import { poldi } from './heroes/poldi';
import { funkel } from './heroes/funkel';
import { gretel } from './heroes/gretel';
import { memo } from './heroes/memo';
import { vera } from './heroes/vera';
import { zenzi } from './heroes/zenzi';
import { doppelsechs, fass, huegel, loch, mutschelmann, riese, schaf, schneeriese, stein } from './heroes/things';
import { BLUSH, CREAM, GOLD, INK, RED, SKIN, STRAW, WOOD, WOOD_DARK, bobbleHat, brush, chessBase, crown, face, feet, hand, scarf } from './kit';
import type { FigureId } from './types';

/*
 * Lebendig gewordene Schachfiguren, Spielkarten und Würfel. Blick nach +z, Fußpunkt im Ursprung, rechte Hand bei −x.
 * Große Köpfe, große Augen und klare Umrisse von oben: Aus 25 m Kameraabstand ist eine Figur nur etwa 35 Pixel hoch.
 * Was in Teamfarbe leuchtet, liegt oben und außen (Mützen, Umhänge, Sockel).
 */

/** Figuren der Schneeball-Arena, die je eine Datei in `heroes/` haben. */
const NEW_HERO_FIGURES = ['lotte', 'kalle', 'klara', 'balduin', 'nele', 'poldi', 'kunibert', 'frieda', 'meta', 'dora', 'molli', 'benno', 'minna', 'mika', 'konrad', 'zenzi', 'funkel', 'gretel', 'memo', 'vera'] as const;
/** Figuren in anderer Gestalt: auf dem Turm, auf der Kugel, im Riesenmantel. */
const HERO_SHAPES = ['bennoturm', 'konradoben', 'schneeriese'] as const;
/** Aufgestellte Dinge und der Riese der Schneeball-Arena. */
const ARENA_THINGS = ['schaf', 'fass', 'stein', 'doppelsechs', 'riese', 'huegel', 'loch', 'klotz', 'schneeburg', 'rampe', 'stab', 'schubkugel', 'mutschelmann'] as const;

export const FIGURE_IDS: readonly FigureId[] = [
  'bauer', 'laeufer', 'bube', 'springer', 'turmwagen', 'dame',
  'baeuerchen', 'roessel', 'bruno', 'herzeline', 'joker', 'wuerfel', 'ente',
  'ameise', 'waechterin',
  ...NEW_HERO_FIGURES,
  ...HERO_SHAPES,
  ...ARENA_THINGS,
];
export const HERO_IDS: readonly FigureId[] = ['roessel', 'bruno', 'herzeline', 'joker', 'wuerfel', 'ente', ...NEW_HERO_FIGURES, ...HERO_SHAPES];
export const figureBudget = (id: FigureId): number => (HERO_IDS.includes(id) ? 1600 : 900);

/**
 * Pferdekopf eines Schachspringers mit geschwungenem Hals. Ursprung ist der Halsansatz, Höhe etwa `scale`.
 * Von vorn und oben lesbar: helle Blesse, breite Schnauze, abstehende Ohren und eine Mähne als Kamm.
 */
function horseHead(b: GeoBuilder, scale: number, coat: Paint, mane: string, muzzle: string): void {
  b.group({ scale }, () => {
    b.ball(0.27, coat, { at: [0, 0.14, -0.03], scale: [0.95, 1.15, 0.95] }, 10, 6);
    b.tube(0.17, 0.25, 0.5, coat, { at: [0, 0.4, 0.0], rot: [0.16, 0, 0] }, 10, true);
    b.group({ at: [0, 0.72, 0.1], rot: [0.5, 0, 0] }, () => {
      b.ball(0.27, coat, { scale: [0.92, 0.88, 1.12] }, 12, 8);
      b.tube(0.15, 0.21, 0.34, coat, { at: [0, -0.02, 0.3], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.9] }, 10, true);
      b.ball(0.185, muzzle, { at: [0, -0.02, 0.46], scale: [1.1, 0.86, 0.82] }, 10, 6);
      b.ball(0.11, muzzle, { at: [0, 0.17, 0.2], scale: [0.62, 0.5, 1.7], rot: [0.22, 0, 0] }, 7, 4);
      for (const s of [1, -1]) {
        b.ball(0.034, '#5a3040', { at: [s * 0.085, 0.09, 0.575], scale: [1, 1, 0.6] }, 5, 3);
        b.eye([s * 0.205, 0.13, 0.11], 0.115, [-0.75, s * 0.62, 0], [-0.1 * s, -0.08, 0]);
        b.tube(0, 0.085, 0.27, coat, { at: [s * 0.15, 0.3, -0.13], rot: [-0.35, 0, -s * 0.32] }, 6);
        b.tube(0, 0.05, 0.2, muzzle, { at: [s * 0.152, 0.285, -0.095], rot: [-0.35, 0, -s * 0.32] }, 4);
      }
      b.ball(0.12, mane, { at: [0, 0.29, 0.02], scale: [0.85, 0.75, 1.35], rot: [0.3, 0, 0] }, 7, 5);
    });
    const curls: [number, number, number][] = [[0.93, -0.12, 0.15], [0.79, -0.24, 0.155], [0.61, -0.28, 0.155], [0.42, -0.28, 0.15], [0.23, -0.29, 0.135]];
    for (const [y, z, r] of curls) b.ball(r, mane, { at: [0, y, z], scale: [0.8, 1, 1] }, 7, 5);
  });
}

type Draw = (b: GeoBuilder) => void;

const DRAW: Readonly<Record<FigureId, Draw>> = {
  ...ANT_FIGURES,
  lotte,
  kalle,
  klara,
  balduin,
  nele,
  poldi,
  kunibert,
  frieda,
  meta,
  dora,
  molli,
  benno,
  minna,
  mika,
  konrad,
  zenzi,
  funkel,
  gretel,
  memo,
  vera,
  bennoturm,
  konradoben,
  huegel,
  loch,
  klotz,
  schneeburg,
  rampe,
  stab,
  schubkugel,
  schaf,
  fass,
  stein,
  doppelsechs,
  riese,
  mutschelmann,
  schneeriese,
  // Bauer: runder Schachbauer mit Strohhut und Korb.
  bauer(b) {
    feet(b, 0.17, 0.15, WOOD_DARK);
    b.lathe([[0, 0.1], [0.40, 0.1], [0.43, 0.2], [0.35, 0.34], [0.23, 0.56], [0.2, 0.7]], TEAM, {}, 12);
    b.ring(0.25, 0.06, CREAM, { at: [0, 0.68, 0], rot: [Math.PI / 2, 0, 0] }, 10, 4);
    b.ball(0.34, SKIN, { at: [0, 0.96, 0] }, 12, 8);
    face(b, 0.93, 0.34, 0.105, { up: 0.12 });
    b.group({ at: [0, 1.13, -0.03], rot: [-0.16, 0, 0] }, () => {
      b.lathe([[0.0, 0.05], [0.28, 0.0], [0.5, -0.03], [0.52, 0.01], [0.27, 0.07], [0.24, 0.24], [0.12, 0.32], [0, 0.33]], STRAW, {}, 12);
      b.tube(0.262, 0.285, 0.1, TEAM, { at: [0, 0.12, 0] }, 12, true);
    });
    b.group({ at: [0, 0.52, -0.37], rot: [0.12, 0, 0] }, () => {
      b.tube(0.24, 0.17, 0.36, '#b9803f', {}, 8);
      b.ring(0.235, 0.035, '#8a5a28', { at: [0, 0.18, 0], rot: [Math.PI / 2, 0, 0] }, 8, 4);
      b.dome(0.2, TEAM_LIGHT, { at: [0, 0.15, 0], scale: [1, 0.55, 1] }, 8, 2);
    });
    b.moving(MOVE.tool, [-0.34, 0.6, 0], () => {
      hand(b, [-0.4, 0.5, 0.16], 0.1, SKIN);
      b.tube(0.035, 0.035, 0.5, WOOD, { at: [-0.4, 0.62, 0.24], rot: [0.5, 0, 0] }, 5);
      b.box(0.13, 0.13, 0.26, '#aab4c4', { at: [-0.4, 0.86, 0.36], rot: [0.5, 0, 0] });
    });
    b.moving(MOVE.hand, [0.34, 0.6, 0], () => hand(b, [0.4, 0.48, 0.12], 0.1, SKIN));
  },

  // Läufer: schlanker Schachläufer mit Bischofsmütze und wehendem Schal.
  laeufer(b) {
    feet(b, 0.12, 0.12, WOOD_DARK);
    b.lathe([[0, 0.1], [0.32, 0.1], [0.34, 0.18], [0.24, 0.3], [0.15, 0.55], [0.13, 0.82], [0.2, 0.92]], TEAM, {}, 12);
    b.ring(0.285, 0.035, CREAM, { at: [0, 0.24, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
    scarf(b, 0.92, 0.17, 0.085, 0.62, TEAM_LIGHT);
    b.ball(0.27, CREAM, { at: [0, 1.17, 0], scale: [1, 1.05, 1] }, 12, 7);
    face(b, 1.14, 0.27, 0.1, { up: 0.08, spread: 0.45 });
    b.lathe([[0.285, 0], [0.295, 0.06], [0.24, 0.24], [0.12, 0.42], [0, 0.5]], TEAM, { at: [0, 1.29, -0.02], rot: [-0.14, 0, 0] }, 12);
    b.box(0.055, 0.44, 0.2, CREAM, { at: [0.07, 1.57, 0.12], rot: [-0.45, 0, -0.55] });
    b.ball(0.085, GOLD, { at: [0, 1.84, -0.09] }, 7, 5);
    b.moving(MOVE.tool, [-0.2, 0.8, 0], () => hand(b, [-0.29, 0.66, 0.08], 0.085, CREAM));
    b.moving(MOVE.hand, [0.2, 0.8, 0], () => hand(b, [0.29, 0.66, 0.08], 0.085, CREAM));
  },

  // Bube: Spielkarte auf zwei Beinen mit Barett, Feder und großem Pinsel.
  bube(b) {
    feet(b, 0.17, 0.14, INK);
    for (const s of [1, -1]) b.tube(0.07, 0.07, 0.26, CREAM, { at: [s * 0.17, 0.24, 0] }, 6);
    b.slab(roundRect(0.86, 0.84, 0.13), 0.13, TEAM, { at: [0, 0.76, 0], rot: [-0.08, 0, 0] }, 0, 2);
    b.slab(roundRect(0.7, 0.68, 0.09), 0.17, '#fffdf6', { at: [0, 0.76, 0], rot: [-0.08, 0, 0] }, 0, 2);
    for (const side of [1, -1]) {
      b.slab(diamondShape(0.26, 0.36), 0.02, TEAM, { at: [0, 0.74, side * 0.095], rot: [-0.08, 0, 0] });
      for (const s of [1, -1]) b.slab(diamondShape(0.1, 0.14), 0.02, TEAM, { at: [s * 0.25, 0.76 + s * 0.22, side * 0.095 - s * 0.018], rot: [-0.08, 0, 0] });
    }
    b.ball(0.29, SKIN, { at: [0, 1.36, 0.02] }, 12, 7);
    b.ball(0.31, '#8a4b22', { at: [0, 1.38, -0.08], scale: [1.08, 1, 0.9] }, 9, 6);
    face(b, 1.31, 0.29, 0.1, { z: 0.03, up: 0.1, spread: 0.42 });
    b.ball(0.36, TEAM, { at: [0.05, 1.63, -0.05], scale: [1.12, 0.42, 1.05], rot: [-0.1, 0, -0.2] }, 12, 5);
    b.ring(0.28, 0.05, GOLD, { at: [0.0, 1.54, -0.02], rot: [Math.PI / 2 - 0.1, 0, 0] }, 10, 4);
    b.moving(MOVE.soft, [0.3, 1.66, -0.1], () => b.ball(0.24, '#fffdf6', { at: [0.42, 1.8, -0.2], scale: [0.28, 1, 0.5], rot: [-0.5, 0, -0.7] }, 6, 5));
    b.moving(MOVE.tool, [-0.42, 0.95, 0.05], () => {
      hand(b, [-0.52, 0.8, 0.16], 0.1, SKIN);
      b.group({ at: [-0.52, 0.35, 0.05], rot: [0.28, 0, 0.12] }, () => brush(b, 1.0, 0.3));
    });
    b.moving(MOVE.hand, [0.42, 0.95, 0], () => hand(b, [0.52, 0.72, 0.1], 0.1, SKIN));
  },

  // Springer: Schachpferd auf rundem Sockel.
  springer(b) {
    chessBase(b, 0.42, 0.06);
    b.lathe([[0.32, 0.18], [0.29, 0.34], [0.34, 0.42], [0.0, 0.48]], TEAM, {}, 12);
    b.group({ at: [0, 0.44, -0.06] }, () => horseHead(b, 1.12, TEAM, CREAM, CREAM));
    b.ring(0.31, 0.05, GOLD, { at: [0, 0.47, 0], rot: [Math.PI / 2, 0, 0] }, 10, 4);
  },

  // Turmwagen: Schachturm auf Rädern, obenauf ein randvoller Farbeimer.
  turmwagen(b) {
    b.box(1.0, 0.16, 1.12, WOOD, { at: [0, 0.34, 0] });
    for (const x of [0.56, -0.56]) {
      for (const z of [0.36, -0.36]) {
        b.moving(MOVE.wheel, [x, 0.27, z], () => {
          b.tube(0.27, 0.27, 0.12, WOOD_DARK, { at: [x, 0.27, z], rot: [0, 0, Math.PI / 2] }, 10);
          b.box(0.15, 0.4, 0.07, STRAW, { at: [x, 0.27, z] });
          b.box(0.15, 0.07, 0.4, STRAW, { at: [x, 0.27, z] });
        });
      }
    }
    b.lathe([[0.48, 0.42], [0.5, 0.52], [0.4, 0.66], [0.37, 1.1], [0.47, 1.22], [0.5, 1.3]], CREAM, {}, 12);
    b.tube(0.4, 0.43, 0.14, TEAM, { at: [0, 0.68, 0] }, 12, true);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      b.box(0.25, 0.2, 0.12, CREAM, { at: [Math.sin(a) * 0.445, 1.37, Math.cos(a) * 0.445], rot: [0, a, 0] });
    }
    face(b, 0.93, 0.385, 0.125, { up: 0.12, spread: 0.4 });
    b.tube(0.49, 0.47, 0.1, TEAM, { at: [0, 1.24, 0] }, 12, true);
    b.tube(0.31, 0.24, 0.42, '#c3cad6', { at: [0, 1.52, 0] }, 12);
    b.ring(0.31, 0.035, '#8d97a8', { at: [0, 1.73, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
    b.ball(0.285, TEAM, { at: [0, 1.73, 0], scale: [1, 0.22, 1] }, 12, 4);
    for (const [a, l] of [[0.5, 0.26], [-0.7, 0.18], [2.6, 0.3]] as const) b.ball(0.07, TEAM, { at: [Math.sin(a) * 0.305, 1.72 - l / 2, Math.cos(a) * 0.305], scale: [1, l / 0.1, 0.7], rot: [0, a, 0] }, 6, 4);
  },

  // Dame: weites Kleid, Hermelinkragen, goldene Krone.
  dame(b) {
    b.lathe([[0, 0.03], [0.55, 0.03], [0.56, 0.12], [0.44, 0.34], [0.27, 0.66], [0.19, 0.9], [0.24, 1.08], [0.2, 1.18]], TEAM, {}, 14);
    b.ring(0.545, 0.05, GOLD, { at: [0, 0.09, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
    b.slab(polyShape([[-0.05, 0], [0.05, 0], [0.24, -0.86], [-0.24, -0.86]]), 0.05, CREAM, { at: [0, 0.98, 0.215], rot: [-0.36, 0, 0] });
    b.slab(heartShape(0.2), 0.05, RED, { at: [0, 0.52, 0.42], rot: [-0.4, 0, 0] }, 0, 3);
    b.ring(0.225, 0.095, '#ffffff', { at: [0, 1.15, 0], rot: [Math.PI / 2, 0, 0] }, 10, 5);
    b.ball(0.33, '#7a3b1e', { at: [0, 1.46, -0.09], scale: [1.08, 1, 0.92] }, 10, 6);
    b.ball(0.29, SKIN, { at: [0, 1.43, 0.03] }, 12, 7);
    face(b, 1.4, 0.29, 0.1, { z: 0.035, up: 0.1, spread: 0.42 });
    b.group({ rot: [-0.08, 0, 0] }, () => crown(b, 1.66, 0.24, 0.24, 5));
    b.moving(MOVE.tool, [-0.24, 1.05, 0], () => {
      b.ball(0.11, TEAM_LIGHT, { at: [-0.3, 0.98, 0.04], scale: [0.9, 1.5, 0.9], rot: [0, 0, -0.5] }, 6, 4);
      hand(b, [-0.41, 0.8, 0.12], 0.08, SKIN);
    });
    b.moving(MOVE.hand, [0.24, 1.05, 0], () => {
      b.ball(0.11, TEAM_LIGHT, { at: [0.3, 0.98, 0.04], scale: [0.9, 1.5, 0.9], rot: [0, 0, 0.5] }, 6, 4);
      hand(b, [0.41, 0.8, 0.12], 0.08, SKIN);
    });
  },

  // Bäuerchen: kleiner Schachbauer mit Bommelmütze.
  baeuerchen(b) {
    feet(b, 0.12, 0.1, WOOD_DARK, 0.05);
    b.lathe([[0, 0.07], [0.29, 0.07], [0.31, 0.15], [0.24, 0.26], [0.17, 0.4]], TEAM, {}, 10);
    b.ring(0.18, 0.055, CREAM, { at: [0, 0.4, 0], rot: [Math.PI / 2, 0, 0] }, 9, 4);
    b.ball(0.255, SKIN, { at: [0, 0.59, 0] }, 11, 7);
    face(b, 0.555, 0.255, 0.085, { up: 0.06, spread: 0.44 });
    bobbleHat(b, 0.64, 0.255);
    b.moving(MOVE.tool, [-0.2, 0.36, 0], () => hand(b, [-0.29, 0.28, 0.08], 0.075, CREAM));
    b.moving(MOVE.hand, [0.2, 0.36, 0], () => hand(b, [0.29, 0.28, 0.08], 0.075, CREAM));
  },

  // Rosa Rössel: Schachpferd auf zwei Beinen, Rosa mit himbeerroter Mähne, Schal und Schabracke in Teamfarbe.
  roessel(b) {
    const coat = '#ffb3c7';
    const mane = '#c9346b';
    feet(b, 0.2, 0.18, '#7d2a48', 0.05);
    for (const s of [1, -1]) b.tube(0.11, 0.12, 0.3, coat, { at: [s * 0.2, 0.32, 0] }, 7);
    b.lathe([[0, 0.38], [0.36, 0.42], [0.44, 0.62], [0.38, 0.92], [0.27, 1.12], [0, 1.18]], coat, {}, 12);
    // Schabracke mit Goldsaum.
    b.lathe([[0.475, 0.5], [0.48, 0.64], [0.415, 0.93], [0.31, 1.1]], TEAM, { scale: [1, 1, 1] }, 14);
    b.ring(0.475, 0.04, GOLD, { at: [0, 0.51, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
    scarf(b, 1.14, 0.29, 0.125, 0.75, TEAM);
    b.group({ at: [0, 1.12, 0.0] }, () => horseHead(b, 1.2, coat, mane, '#ffeef0'));
    b.moving(MOVE.soft, [0, 0.8, -0.4], () => {
      b.ball(0.17, mane, { at: [0, 0.78, -0.55], scale: [0.9, 1.5, 0.9], rot: [0.7, 0, 0] }, 7, 5);
      b.ball(0.14, mane, { at: [0, 0.52, -0.72], scale: [0.8, 1.4, 0.8], rot: [0.3, 0, 0] }, 6, 4);
    });
    b.moving(MOVE.tool, [-0.36, 1.0, 0], () => {
      b.tube(0.08, 0.1, 0.34, coat, { at: [-0.46, 0.86, 0.1], rot: [-0.4, 0, -0.45] }, 6);
      hand(b, [-0.53, 0.7, 0.19], 0.115, '#7d2a48');
    });
    b.moving(MOVE.hand, [0.36, 1.0, 0], () => {
      b.tube(0.08, 0.1, 0.34, coat, { at: [0.46, 0.86, 0.1], rot: [-0.4, 0, 0.45] }, 6);
      hand(b, [0.53, 0.7, 0.19], 0.115, '#7d2a48');
    });
  },

  // Bruno Turm: stämmiger Schachturm mit Fäustlingen und Bommelmütze.
  bruno(b) {
    const stone = '#d2bfa6';
    const stoneDark = '#a38c73';
    feet(b, 0.28, 0.23, '#5b4a3f', 0.08);
    b.lathe([[0, 0.14], [0.62, 0.14], [0.66, 0.28], [0.55, 0.46], [0.5, 1.2], [0.6, 1.36], [0.64, 1.44]], stone, {}, 14);
    for (const [a, y] of [[0.9, 0.62], [-1.0, 0.72], [2.2, 0.66], [-2.3, 0.95], [3.1, 0.6]] as const) b.box(0.24, 0.13, 0.06, stoneDark, { at: [Math.sin(a) * 0.51, y, Math.cos(a) * 0.51], rot: [0, a, 0] });
    b.tube(0.555, 0.6, 0.16, TEAM, { at: [0, 0.5, 0] }, 14, true);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + Math.PI / 7;
      b.box(0.26, 0.24, 0.15, '#ddd4c8', { at: [Math.sin(a) * 0.57, 1.54, Math.cos(a) * 0.57], rot: [0, a, 0] });
    }
    b.ring(0.6, 0.06, '#ddd4c8', { at: [0, 1.41, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
    b.tube(0.55, 0.55, 0.06, stoneDark, { at: [0, 1.43, 0] }, 12);
    face(b, 1.0, 0.52, 0.185, { up: 0.14, spread: 0.42 });
    b.ball(0.085, '#ff7b5a', { at: [0, 1.0, 0.55] }, 7, 5);
    bobbleHat(b, 1.52, 0.44);
    for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
      b.moving(move, [s * 0.55, 1.15, 0], () => {
        b.tube(0.12, 0.13, 0.36, stone, { at: [s * 0.68, 1.0, 0.08], rot: [-0.3, 0, s * 0.45] }, 7);
        b.ring(0.13, 0.055, CREAM, { at: [s * 0.76, 0.84, 0.14], rot: [Math.PI / 2 - 0.3, 0, 0] }, 8, 4);
        b.ball(0.2, TEAM, { at: [s * 0.8, 0.68, 0.18], scale: [0.95, 1.1, 1] }, 8, 6);
        b.ball(0.085, TEAM, { at: [s * 0.66, 0.74, 0.32] }, 6, 4);
      });
    }
  },

  // Dame Herzeline: Herzdame als Karte mit Kleid, Krone und einem Fächer aus Herzkarten.
  herzeline(b) {
    b.lathe([[0, 0.03], [0.62, 0.03], [0.63, 0.13], [0.5, 0.36], [0.33, 0.7]], TEAM, {}, 14);
    b.ring(0.61, 0.06, '#ffffff', { at: [0, 0.1, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
    b.slab(roundRect(0.92, 0.98, 0.15), 0.12, RED, { at: [0, 0.98, 0], rot: [-0.06, 0, 0] }, 0, 3);
    b.slab(roundRect(0.78, 0.84, 0.11), 0.17, '#fffdf6', { at: [0, 0.98, 0], rot: [-0.06, 0, 0] }, 0, 3);
    for (const side of [1, -1]) {
      b.slab(heartShape(0.42), 0.03, RED, { at: [0, 0.92, side * 0.1], rot: [-0.06, 0, 0] }, 0, 4);
      for (const s of [1, -1]) b.slab(heartShape(0.14), 0.03, RED, { at: [s * 0.28, 1.0 + s * 0.27, side * 0.1 - s * 0.016], rot: [-0.06, 0, 0] }, 0, 3);
    }
    b.ring(0.2, 0.1, '#ffffff', { at: [0, 1.46, 0.01], rot: [Math.PI / 2, 0, 0] }, 10, 5);
    b.ball(0.38, '#b5482a', { at: [0, 1.79, -0.11], scale: [1.12, 1, 0.92] }, 10, 7);
    for (const s of [1, -1]) b.ball(0.17, '#b5482a', { at: [s * 0.38, 1.66, -0.03], scale: [0.85, 1.2, 0.9] }, 7, 5);
    b.ball(0.325, SKIN, { at: [0, 1.75, 0.04] }, 12, 8);
    face(b, 1.71, 0.325, 0.115, { z: 0.045, up: 0.12, spread: 0.42 });
    b.group({ rot: [-0.06, 0, 0] }, () => crown(b, 2.04, 0.26, 0.28, 6));
    b.moving(MOVE.tool, [-0.46, 1.25, 0], () => {
      b.tube(0.08, 0.1, 0.32, TEAM, { at: [-0.58, 1.16, 0.12], rot: [-0.5, 0, -0.6] }, 6);
      hand(b, [-0.7, 1.05, 0.25], 0.1, SKIN);
      for (let i = 0; i < 4; i += 1) {
        const a = (i - 1.5) * 0.36;
        b.group({ at: [-0.72, 1.05, 0.28 - i * 0.02], rot: [-0.35, 0, -a] }, () => {
          b.slab(roundRect(0.27, 0.42, 0.04), 0.025, '#fffdf6', { at: [0, 0.36, 0] }, 0, 1);
          b.slab(heartShape(0.17), 0.03, RED, { at: [0, 0.4, 0.008] }, 0, 2);
        });
      }
    });
    b.moving(MOVE.hand, [0.46, 1.25, 0], () => {
      b.tube(0.08, 0.1, 0.32, TEAM, { at: [0.58, 1.14, 0.08], rot: [-0.3, 0, 0.6] }, 6);
      hand(b, [0.68, 1.0, 0.14], 0.1, SKIN);
    });
  },

  // Till Joker: Schellenkappe mit drei Zipfeln, Zickzackkragen, Schabernack im Blick.
  joker(b) {
    const plum = '#7b3fa0';
    const lime = '#ffd447';
    feet(b, 0.18, 0.16, plum, 0.09);
    for (const s of [1, -1]) {
      b.tube(0.09, 0.1, 0.42, s > 0 ? lime : TEAM, { at: [s * 0.17, 0.36, 0] }, 7);
      b.moving(s > 0 ? MOVE.footL : MOVE.footR, [s * 0.18, 0, 0], () => b.ball(0.06, GOLD, { at: [s * 0.18, 0.2, 0.31] }, 5, 4));
    }
    b.lathe([[0, 0.48], [0.4, 0.5], [0.36, 0.72], [0.24, 1.02], [0.2, 1.16]], TEAM, {}, 12);
    // Rauten auf dem Wams.
    for (const [a, y, c] of [[0, 0.78, lime], [1.3, 0.72, plum], [-1.3, 0.72, plum], [2.6, 0.76, lime], [-2.6, 0.76, lime]] as const) {
      b.slab(diamondShape(0.22, 0.34), 0.05, c, { at: [Math.sin(a) * 0.32, y, Math.cos(a) * 0.32], rot: [-0.33, a, 0] }, 0);
    }
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      b.tube(0, 0.13, 0.34, i % 2 ? lime : '#ffffff', { at: [Math.sin(a) * 0.3, 1.13, Math.cos(a) * 0.3], rot: [Math.PI / 2 + 0.35, 0, -a] }, 4);
    }
    b.ball(0.36, CREAM, { at: [0, 1.46, 0.02] }, 12, 8);
    face(b, 1.41, 0.36, 0.135, { z: 0.02, up: 0.1, spread: 0.42 });
    b.ball(0.065, RED, { at: [0, 1.4, 0.39] }, 6, 4);
    b.dome(0.385, plum, { at: [0, 1.54, -0.02], rot: [-0.25, 0, 0] }, 12, 3);
    // Zipfel: links Team, rechts Gelb, hinten Team – von oben ein Dreistern.
    const horns: [number, Paint][] = [[1.35, TEAM], [-1.35, lime], [Math.PI, TEAM]];
    for (const [a, paint] of horns) {
      b.group({ at: [0, 1.7, -0.04], rot: [0, a, 0] }, () => {
        b.moving(MOVE.soft, [0, 0.1, 0.12], () => {
          b.tube(0.15, 0.22, 0.32, paint, { at: [0, 0.14, 0.2], rot: [0.75, 0, 0] }, 7);
          b.tube(0.07, 0.15, 0.32, paint, { at: [0, 0.2, 0.44], rot: [1.65, 0, 0] }, 7);
          b.ball(0.1, GOLD, { at: [0, 0.12, 0.62] }, 7, 5);
        });
      });
    }
    b.moving(MOVE.tool, [-0.28, 1.05, 0], () => {
      b.tube(0.07, 0.09, 0.36, lime, { at: [-0.4, 0.92, 0.08], rot: [-0.3, 0, -0.6] }, 6);
      hand(b, [-0.52, 0.78, 0.15], 0.095, CREAM);
      b.tube(0.03, 0.03, 0.75, WOOD, { at: [-0.54, 0.98, 0.2], rot: [0.15, 0, 0.12] }, 5);
      b.slab(starShape(5, 0.2, 0.1), 0.08, GOLD, { at: [-0.585, 1.42, 0.26] });
    });
    b.moving(MOVE.hand, [0.28, 1.05, 0], () => {
      b.tube(0.07, 0.09, 0.36, TEAM, { at: [0.4, 0.92, 0.08], rot: [-0.3, 0, 0.6] }, 6);
      hand(b, [0.52, 0.78, 0.15], 0.095, CREAM);
    });
  },

  // Wanda Würfel: ein Würfel mit Armen, Ringelstrümpfen und großer Schleife.
  wuerfel(b) {
    feet(b, 0.22, 0.17, RED, 0.07);
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i += 1) b.tube(0.085, 0.085, 0.13, i % 2 ? '#ffffff' : TEAM, { at: [s * 0.22, 0.24 + i * 0.13, 0] }, 7);
    }
    const c: Vec3 = [0, 1.12, 0];
    const half = 0.55;
    b.group({ at: c, rot: [-0.12, 0, 0] }, () => {
      b.slab(roundRect(half * 2 - 0.16, half * 2 - 0.16, 0.12), half * 2, '#fffaf0', {}, 0.09, 3);
      const pip = (at: Vec3, rot: Vec3, r = 0.1) => b.tube(r, r, 0.025, TEAM_DARK, { at, rot }, 8);
      // Oben die Fünf (von der Kamera aus gesehen das Wichtigste), hinten die Drei, seitlich Zwei und Vier.
      for (const [x, z] of [[0, 0], [0.29, 0.29], [-0.29, 0.29], [0.29, -0.29], [-0.29, -0.29]] as const) if (x || z) pip([x, half + 0.004, z], [0, 0, 0], 0.095);
      for (const k of [-0.28, 0, 0.28]) pip([k, k, -half - 0.004], [Math.PI / 2, 0, 0]);
      for (const k of [-0.24, 0.24]) pip([half + 0.004, k, -k], [0, 0, Math.PI / 2]);
      for (const u of [-0.24, 0.24]) for (const v of [-0.24, 0.24]) pip([-half - 0.004, u, v], [0, 0, Math.PI / 2]);
      // Gesicht auf der Vorderseite.
      for (const s of [1, -1]) {
        b.eye([s * 0.21, 0.12, half + 0.01], 0.155, [-0.1, 0, 0], [-0.12 * s, 0.05, 0]);
        b.ball(0.085, BLUSH, { at: [s * 0.4, -0.1, half], scale: [1, 0.7, 0.3] }, 6, 3);
      }
      b.ring(0.11, 0.028, '#8a3b32', { at: [0, -0.1, half + 0.01], rot: [0, 0, Math.PI] }, 8, 3, Math.PI);
      // Schleife.
      b.group({ at: [0, half + 0.12, 0.02], rot: [-0.25, 0, 0] }, () => {
        for (const s of [1, -1]) b.tube(0.055, 0.2, 0.36, TEAM, { at: [s * 0.21, 0.02, 0], rot: [0, 0, s * Math.PI / 2], scale: [1, 1, 0.7] }, 8);
        b.ball(0.11, TEAM_LIGHT, {}, 7, 5);
      });
    });
    for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
      b.moving(move, [s * 0.58, 1.1, 0], () => {
        b.tube(0.06, 0.06, 0.34, '#fffaf0', { at: [s * 0.67, 0.97, 0.1], rot: [-0.4, 0, s * 0.5] }, 6);
        b.ball(0.13, TEAM, { at: [s * 0.75, 0.81, 0.19] }, 7, 5);
      });
    }
  },

  // Erna Ente: Badeente mit Schwimmreifen und Schal.
  ente(b) {
    const down = '#ffd22e';
    const beak = '#ff8a1f';
    for (const [s, move] of [[1, MOVE.footL], [-1, MOVE.footR]] as const) {
      b.moving(move, [s * 0.2, 0, 0], () => {
        b.tube(0.05, 0.05, 0.2, beak, { at: [s * 0.2, 0.16, 0] }, 5);
        b.ball(0.18, beak, { at: [s * 0.2, 0.06, 0.12], scale: [0.95, 0.35, 1.35] }, 7, 4);
      });
    }
    b.lathe([[0, 0.18], [0.34, 0.24], [0.5, 0.5], [0.44, 0.84], [0.27, 1.08], [0, 1.14]], down, {}, 12);
    b.tube(0, 0.2, 0.4, down, { at: [0, 0.76, -0.52], rot: [-0.95, 0, 0], scale: [1, 1, 0.55] }, 7);
    // Schwimmreifen, abwechselnd Teamfarbe und Weiß.
    for (let i = 0; i < 8; i += 1) b.ring(0.53, 0.155, i % 2 ? '#ffffff' : TEAM, { at: [0, 0.56, 0], rot: [Math.PI / 2, 0, (i * Math.PI) / 4] }, 3, 7, Math.PI / 4);
    scarf(b, 1.1, 0.27, 0.11, 0.6, TEAM);
    b.ball(0.4, down, { at: [0, 1.5, 0] }, 12, 8);
    b.moving(MOVE.soft, [0, 1.88, 0], () => {
      b.ball(0.1, down, { at: [0.02, 1.95, -0.02], scale: [0.6, 1.3, 0.6], rot: [0.3, 0, -0.3] }, 6, 4);
      b.ball(0.08, down, { at: [-0.08, 1.92, -0.08], scale: [0.6, 1.3, 0.6], rot: [-0.4, 0, 0.5] }, 6, 4);
    });
    face(b, 1.52, 0.4, 0.13, { up: 0.16, spread: 0.52, mouth: false });
    b.ball(0.2, beak, { at: [0, 1.42, 0.43], scale: [1.05, 0.42, 1.15], rot: [-0.12, 0, 0] }, 9, 5);
    b.ball(0.17, '#e8700e', { at: [0, 1.36, 0.4], scale: [0.95, 0.4, 1], rot: [0.12, 0, 0] }, 8, 4);
    for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
      b.moving(move, [s * 0.4, 0.98, 0], () => b.ball(0.26, '#ffbf12', { at: [s * 0.58, 0.88, 0.02], scale: [0.42, 0.85, 1], rot: [0.3, 0, s * 0.75] }, 8, 5));
    }
  },
};

/** Rundungen: Heldinnen und Helden sind größer und seltener, sie bekommen mehr Dreiecke. */
const DETAIL: Partial<Record<FigureId, number>> = { springer: 0.78, bube: 0.8, dame: 0.78, turmwagen: 0.84, baeuerchen: 0.9, roessel: 0.9, bruno: 1, herzeline: 0.9, joker: 0.95, wuerfel: 1, ente: 1, ameise: 0.84, waechterin: 0.84, lotte: 0.95, kalle: 0.95, klara: 0.9, balduin: 0.92, nele: 0.92, poldi: 0.92, kunibert: 0.9, frieda: 0.9, meta: 0.9, dora: 0.92, schaf: 0.82, fass: 0.8, stein: 0.9, doppelsechs: 0.9, riese: 0.85, molli: 0.85, benno: 0.9, minna: 0.9, mika: 0.9, konrad: 0.9, bennoturm: 0.75, konradoben: 0.72, huegel: 0.85, loch: 0.85, klotz: 0.85, schneeburg: 0.85, rampe: 0.9, stab: 0.9, schubkugel: 0.85, mutschelmann: 0.7, schneeriese: 0.85 };

export function buildFigure(id: FigureId): BufferGeometry {
  const b = new GeoBuilder(DETAIL[id] ?? 0.86);
  DRAW[id](b);
  return b.build();
}

/*
 * Kenney-Teile der Burg (CC0, `packages/kenney3d`): Zierde über den Kästen aus `map.ts` und die Landschaft unter der
 * Burg. Was die Sicht versperren könnte, ist hier genau in seinen Kasten eingepasst (Kisten, Fässer); alles andere ist
 * flach, dünn oder unerreichbar. Getrennt von der Karte, damit der Server ohne das Kenney-Verzeichnis auskommt.
 */
import { kenneyModelBox, type KenneyPartRef, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { FzBox } from '../map';
import { BURG_LICHTENSTEIN } from './map';

/** Modell genau in einen Kasten gestreckt. */
function fill(ref: KenneyPartRef, b: FzBox): KenneyPlacement {
  const m = kenneyModelBox(ref);
  const scale: [number, number, number] = [b.w / (m.max[0] - m.min[0]), b.h / (m.max[1] - m.min[1]), b.d / (m.max[2] - m.min[2])];
  return { ...ref, pos: [b.x - ((m.min[0] + m.max[0]) / 2) * scale[0], b.y - m.min[1] * scale[1], b.z - ((m.min[2] + m.max[2]) / 2) * scale[2]], scale };
}

const part = (kit: string, model: string, pos: [number, number, number], scale: number | [number, number, number] = 1, rotY = 0): KenneyPlacement => ({
  kit,
  model,
  pos,
  scale,
  rotY,
});

const crates = BURG_LICHTENSTEIN.solids.filter((b) => b.look === 'kiste').map((b) => fill({ kit: 'platformer-kit', model: 'crate' }, b));
const barrels = BURG_LICHTENSTEIN.solids.filter((b) => b.look === 'fass').map((b) => fill({ kit: 'survival-kit', model: 'barrel' }, b));

const roofs = [
  part('castle-kit', 'tower-square-top-roof-high', [-7.2, 7.4, -28.6], 1.9),
  part('castle-kit', 'tower-square-top-roof-high', [7.2, 7.4, -28.6], 1.9),
  part('castle-kit', 'tower-square-top-roof-high', [14.4, 6.4, -0.2], 1.9),
];

const flags = [
  // Banner an Torhaus, Hauptbau und Kapelle (dünn, an der Wand).
  part('castle-kit', 'flag-banner-long', [-2.75, 2.2, 18.42], 1.6, 270),
  part('castle-kit', 'flag-banner-long', [2.75, 2.2, 18.42], 1.6, 270),
  part('castle-kit', 'flag-banner-long', [-2.75, 2.2, 16.58], 1.6, 90),
  part('castle-kit', 'flag-banner-long', [2.75, 2.2, 16.58], 1.6, 90),
  part('castle-kit', 'flag-banner-long', [-4.5, 1.2, -15.98], 1.5, 270),
  part('castle-kit', 'flag-banner-long', [4.5, 1.2, -15.98], 1.5, 270),
  part('castle-kit', 'flag-wide', [-7.2, 9.6, -28.6], 1.4),
  part('castle-kit', 'flag-wide', [7.2, 9.6, -28.6], 1.4),
  part('castle-kit', 'flag-wide', [-3, 6.75, 17.5], 1.6),
  part('castle-kit', 'flag-wide', [3, 6.75, 17.5], 1.6),
];

const plants = [
  // Gebüsch vor den Zugängen zu Stollen und Gängen.
  ...[[-7.6, -30.4], [-3.4, -30.4], [-18.4, -8.6], [-18.4, -4.4], [18.4, -8.6], [-2.4, 18.4], [2.4, 18.4]].map(([x, z]) =>
    part('nature-kit', 'plant_bush', [x!, -4, z!], 3),
  ),
  ...[[-15.8, -9], [15.8, -13], [-9, -12.5], [15.5, 3.8]].map(([x, z]) => part('nature-kit', 'plant_bush', [x!, 0, z!], 2.4)),
];

const lamps = [
  [-1.9, -15.7], [1.9, -15.7], [-2.6, 4.7], [2.6, 4.7],
].map(([x, z]) => part('fantasy-town-kit', 'lantern', [x!, 0, z!], 1.4));

/** Fester Zufall für die Landschaft, damit sie bei allen gleich aussieht. */
function scatter(count: number, salt: number): [number, number, number][] {
  let s = salt;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => [next(), next(), next()]);
}

/** Talboden unter dem Sporn (nur Kulisse). */
export const VALLEY_Y = -30;

const ROCK_TONES = [[140, 130, 118], [125, 116, 108], [152, 142, 128]] as const;

/** Felsnadeln rund um den Sporn. */
const cliffs: KenneyPlacement[] = [
  ...scatter(70, 12345).map(([a, b, c], i) => {
    const side = i % 3;
    const x = side === 0 ? -22 - a * 3 : side === 1 ? 22 + a * 3 : -23 + a * 46;
    const z = side === 2 ? -35 - b * 3 : -34 + b * 62;
    const h = 12 + c * 12;
    return { ...part('nature-kit', i % 2 ? 'rock_tallA' : 'cliff_block_stone', [x, VALLEY_Y - 1, z], [5 + c * 5, h, 5 + a * 5], Math.floor(b * 4) * 90), farbe: ROCK_TONES[i % ROCK_TONES.length]! };
  }),
];

/** Wald im Tal. */
const forest: KenneyPlacement[] = scatter(220, 999).flatMap(([a, b, c]) => {
  const x = -110 + a * 220;
  const z = -130 + b * 220;
  if (Math.abs(x) < 30 && z > -44 && z < 40) return [];
  return [part('nature-kit', 'tree_pineTallA', [x, VALLEY_Y, z], 4 + c * 4)];
});

export const BURG_DECOR: readonly KenneyPlacement[] = [...crates, ...barrels, ...roofs, ...flags, ...plants, ...lamps, ...cliffs, ...forest];

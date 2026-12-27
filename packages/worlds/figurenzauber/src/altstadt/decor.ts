/*
 * Kenney-Teile der Altstadt (CC0): Kästen `k:<paket>/<modell>` aus `map.ts` werden genau gefüllt, dazu Bäume jenseits
 * der Stadtmauer (nur Kulisse). Getrennt von der Karte, damit der Server ohne das Kenney-Verzeichnis auskommt.
 */
import { kenneyModelBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { ALTSTADT } from './map';

const filled: KenneyPlacement[] = ALTSTADT.solids.flatMap((b) => {
  if (!b.look?.startsWith('k:')) return [];
  const [kit, model] = b.look.slice(2).split('/');
  const ref = { kit: kit!, model: model! };
  const m = kenneyModelBox(ref);
  const scale: [number, number, number] = [b.w / (m.max[0] - m.min[0]), b.h / (m.max[1] - m.min[1]), b.d / (m.max[2] - m.min[2])];
  return [{ ...ref, pos: [b.x - ((m.min[0] + m.max[0]) / 2) * scale[0], b.y - m.min[1] * scale[1], b.z - ((m.min[2] + m.max[2]) / 2) * scale[2]], scale }];
});

const tree = (i: number, x: number, z: number): KenneyPlacement => ({ kit: 'nature-kit', model: i % 2 ? 'tree_default' : 'tree_pineTallA', pos: [x, 0, z], scale: 6 });

const trees: KenneyPlacement[] = [
  ...[-22, -14, -6, 6, 14, 22].map((x, i) => tree(i, x, -30)),
  ...[-18, -6, 6, 18].map((z, i) => tree(i + 1, -30, z)),
  ...[-18, -6, 6, 18].map((z, i) => tree(i, 30, z)),
];

export const ALTSTADT_DECOR: readonly KenneyPlacement[] = [...filled, ...trees];

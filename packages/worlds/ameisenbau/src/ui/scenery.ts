import type { KenneyPlacement, KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { AntMap } from '../map';

/* Landschaft aus Ameisensicht: Dieselben Kenney-Teile (CC0) wie draußen, nur riesig. */

const KIT = 'nature-kit';
const LOOK: Readonly<Record<AntMap['obstacles'][number]['what'], readonly [model: string, scale: number][]>> = {
  gras: [['plant_bushLarge', 4.4], ['plant_bush', 4.4]],
  blume: [['flower_redC', 13], ['flower_purpleA', 13], ['flower_yellowB', 14]],
  pilz: [['mushroom_red', 11], ['mushroom_tanGroup', 10]],
  kiesel: [['rock_largeC', 1.9], ['rock_largeE', 1.9]],
};

export function sceneryOf(map: AntMap): KenneyPlacement[] {
  const rotY = (t: number) => ((Math.floor(t * 4) % 4) * 90) as KenneyRotY;
  return map.obstacles.map((o, i) => {
    const list = LOOK[o.what];
    const [model, scale] = list[Math.floor(i / 2) % list.length]!;
    return { kit: KIT, model, pos: [o.x, 0, o.z], rotY: rotY(o.turn), scale };
  });
}

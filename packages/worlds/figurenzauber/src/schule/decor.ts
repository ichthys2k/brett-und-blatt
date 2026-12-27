/*
 * Kenney-Teile der Schule (CC0, `packages/kenney3d`, vor allem das Furniture Kit): Möbel-Kästen `f:<modell>` aus
 * `map.ts` werden genau gefüllt – was die Sicht versperrt, sieht auch so aus. Alles andere ist flach, klein oder hängt
 * an Decke und Wand. Getrennt von der Karte, damit der Server ohne das Kenney-Verzeichnis auskommt.
 */
import { kenneyModelBox, type KenneyPartRef, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { FzBox } from '../map';
import { SCHULE } from './map';

/** Modell genau in einen Kasten gestreckt. */
function fill(ref: KenneyPartRef, b: FzBox): KenneyPlacement {
  const m = kenneyModelBox(ref);
  const scale: [number, number, number] = [b.w / (m.max[0] - m.min[0]), b.h / (m.max[1] - m.min[1]), b.d / (m.max[2] - m.min[2])];
  return { ...ref, pos: [b.x - ((m.min[0] + m.max[0]) / 2) * scale[0], b.y - m.min[1] * scale[1], b.z - ((m.min[2] + m.max[2]) / 2) * scale[2]], scale };
}

/** Kleinteil, mittig auf den Punkt gestellt (die Modelle haben ihren Ursprung in einer Ecke). */
function put(model: string, x: number, y: number, z: number, scale: number, kit = 'furniture-kit'): KenneyPlacement {
  const ref = { kit, model };
  const m = kenneyModelBox(ref);
  return { ...ref, pos: [x - ((m.min[0] + m.max[0]) / 2) * scale, y - m.min[1] * scale, z - ((m.min[2] + m.max[2]) / 2) * scale], scale };
}

const furniture = SCHULE.solids.flatMap((b) => (b.look?.startsWith('f:') ? [fill({ kit: 'furniture-kit', model: b.look.slice(2) }, b)] : []));

const desks = SCHULE.solids.filter((b) => b.look === 'f:kitchenBar');
const onDesks = desks.map((b, i) => put(i % 2 ? 'books' : 'computerScreen', b.x, b.y + b.h, b.z, 1.6));

const small = [
  // Lehrerstühle, Papierkörbe und Pflanzen.
  put('chairDesk', -12, 0, -21.4, 1.3),
  put('chairDesk', 4, 0, -7.3, 1.3),
  ...[[-10.6, -13.8], [-0.6, -13.8], [-19.2, -8.4], [7.2, -8.4]].map(([x, z]) => put('trashcan', x!, 0, z!, 1.4)),
  ...[[-7.4, -2.8], [-0.6, -2.8], [-19.2, -9.6]].map(([x, z]) => put('pottedPlant', x!, 0, z!, 1.8)),
  ...[[-19.2, -13.6], [7.2, -9.6]].map(([x, z]) => put('pottedPlant', x!, 4, z!, 1.8)),
  // Teppiche in Bibliothek und Lehrerzimmer (flach).
  put('rugRectangle', -14, 0.001, -5, 2.4),
  put('rugRectangle', 4, 0.001, -4.6, 1.8),
  // Deckenlampen (hängen über Kopfhöhe).
  ...[[-15, -17.4], [-5, -17.4], [-15, -11], [-4, -11], [4, -11], [-14, -5.6], [-4, -5.6], [4, -5.6]].flatMap(([x, z]) => [
    put('lampSquareCeiling', x!, 3.6 - 0.23 * 1.6, z!, 1.6),
    put('lampSquareCeiling', x!, 7.6 - 0.23 * 1.6, z!, 1.6),
  ]),
];

/** Bänke auf dem Pausenhof (flach und durchsehbar, ohne Kollision). */
const benches = [[-23, -4], [-23, 1], [23, -4], [23, 8]].map(([x, z]) => ({ ...put('bench', x!, 0, z!, 1.8), rotY: 0 }));

/** Bäume außerhalb der Mauer (nur Kulisse). */
const trees: KenneyPlacement[] = [
  ...[-22, -14, -6, 6, 14, 22].map((x, i) => put(i % 2 ? 'tree_default' : 'tree_pineTallA', x, 0, -33, 6, 'nature-kit')),
  ...[-20, -8, 8, 20].map((z, i) => put(i % 2 ? 'tree_pineTallA' : 'tree_default', -29, 0, z, 6, 'nature-kit')),
  ...[-20, -8, 8, 20].map((z, i) => put(i % 2 ? 'tree_default' : 'tree_pineTallA', 29, 0, z, 6, 'nature-kit')),
];

export const SCHULE_DECOR: readonly KenneyPlacement[] = [...furniture, ...onDesks, ...small, ...benches, ...trees];

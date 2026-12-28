/*
 * Die fernen Länder von der Welt aus gesehen: Die Landmodule (`bambus.ts`, `regenwald.ts`, `wueste.ts`) rechnen lokal; hier
 * stehen ihre Bauten und Brücken in Weltkoordinaten (`lage.ts`), Gebiete und Wege in `geo/laender.ts`. Rein, ohne three
 * und DOM. Importiert bewusst keine Biome: Über `grund.ts` landet dieses Modul auch im Spieleserver.
 */
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { HAENGEBRUECKEN, HB, SCHLUCHT, haengeColliders, haengeHoehe, haengeTeile } from './bambus';
import { HIER, LAGEN, dreheGrad, toLokal, toWelt, type Lage } from './lage';
import { REGENBRUECKEN, urwaldColliders, urwaldDeck, urwaldTeile } from './regenwald';
import type { WeltTeil } from './spec';

export { BAMBUS_WELT, FERN_GEBIETE, REGEN_WELT, WUESTE_WELT, bambusWegWelt, urwaldWegWelt, wuestenWegWelt } from './geo/laender';

/** Oberkante von Steg, Treppe, Plattform oder Hängebrücke im Regenwald. */
export const urwaldDeckWelt = (x: number, z: number): number | null => urwaldDeck(...toLokal(LAGEN.regen, x, z));
/** Oberkante einer Hängebrücke der Nebelschlucht. */
export const haengeWelt = (x: number, z: number): number | null => haengeHoehe(...toLokal(LAGEN.bambus, x, z));

/** Liegt `(x, z)` an einem Brückenkopf oder auf einer Brücke der Länder (dort wächst und lebt nichts)? */
export function brueckeNah(x: number, z: number): boolean {
  const [bx, bz] = toLokal(LAGEN.bambus, x, z);
  if (Math.abs(bx - SCHLUCHT.x) < HB.lang + 5 && HAENGEBRUECKEN.some((h) => Math.abs(bz - h) < 6)) return true;
  const [rx, rz] = toLokal(LAGEN.regen, x, z);
  return urwaldDeck(rx, rz) !== null || REGENBRUECKEN.some((b) => Math.abs(rx - b.x) < b.lang + 5 && Math.abs(rz - b.z) < 6);
}

/** Ein Teil aus den Koordinaten eines Lands in die Welt stellen. */
export function teilWelt<T extends Pick<WeltTeil, 'pos' | 'rotY'>>(l: Lage, t: T): T {
  if (l === HIER) return t;
  const [x, z] = toWelt(l, t.pos[0], t.pos[2]);
  return { ...t, pos: [x, t.pos[1], z], rotY: dreheGrad(l, t.rotY ?? 0) as KenneyRotY };
}

function colliderWelt(l: Lage, c: WorldStaticColliderSpec): WorldStaticColliderSpec {
  if (l === HIER || c.kind !== 'cuboid') return c;
  const [x, z] = toWelt(l, c.position[0], c.position[2]);
  const quer = l.q % 2 === 1;
  return { ...c, position: [x, c.position[1], z], half: quer ? [c.half[2], c.half[1], c.half[0]] : c.half };
}

export const haengeTeileWelt = (): WeltTeil[] => haengeTeile().map((t) => teilWelt(LAGEN.bambus, t));
export const urwaldTeileWelt = (): WeltTeil[] => urwaldTeile().map((t) => teilWelt(LAGEN.regen, t));
/** Feste Körper aller Brücken und Bauten in den Ländern. */
export const landColliders = (): WorldStaticColliderSpec[] => [
  ...haengeColliders().map((c) => colliderWelt(LAGEN.bambus, c)),
  ...urwaldColliders().map((c) => colliderWelt(LAGEN.regen, c)),
];

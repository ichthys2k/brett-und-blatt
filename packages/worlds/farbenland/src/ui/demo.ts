import { ActorBook, FLAG_BUILDING, FLAG_MOVING, type ActorRow } from '@brett-und-blatt/strategie/light';
import type { GroundLayer, StageLive } from '@brett-und-blatt/strategie/stage';
import { cellsAround, type Land } from '../land';
import { ACTOR_KINDS, MAP_SIZE, type LandActorKind } from '../types';

/* Hintergrund der Aufstellung: dieselbe Karte mit Häusern, etwas Farbe und ein paar Figuren, ohne Regeln und ohne Nebel. */

export interface Demo {
  book: ActorBook;
  ground: GroundLayer;
  live: StageLive;
}

const kind = (k: LandActorKind): number => ACTOR_KINDS.indexOf(k);

export function demoOf(land: Land): Demo {
  const book = new ActorBook();
  const paint = new Uint8Array(MAP_SIZE * MAP_SIZE);
  for (let i = 0; i < paint.length; i += 1) paint[i] = land.paintable[i] ? 0 : 3;
  const rows: ActorRow[] = land.resources.map((r, i) => ({ id: i + 1, kind: kind(r.kind), team: 0, x: r.x, z: r.z, yaw: 0, dry: 1, flags: FLAG_BUILDING, extra: 255 }));
  for (const team of [1, 2] as const) {
    const [hx, hz] = land.homes[team];
    const to = Math.atan2(-hx, -hz);
    cellsAround(land.map, hx, hz, 9, (i) => {
      if (paint[i] === 0) paint[i] = team;
    });
    const base = team * 1000;
    rows.push({ id: base, kind: kind('haus'), team, x: hx, z: hz, yaw: 0, dry: 1, flags: FLAG_BUILDING, extra: 0 });
    (['bauer', 'laeufer', 'bube', 'springer', 'dame', 'turmwagen'] as const).forEach((k, i) => {
      const a = to + (i - 2.5) * 0.36;
      rows.push({ id: base + 1 + i, kind: kind(k), team, x: hx + Math.sin(a) * 5.4, z: hz + Math.cos(a) * 5.4, yaw: a, dry: 1, flags: i % 2 ? FLAG_MOVING : 0, extra: 0 });
    });
  }
  book.apply(rows, performance.now() - 5000);
  return { book, ground: { paint, fog: null, version: 1 }, live: { selected: new Set(), hovered: null, own: null, aims: [], marks: [] } };
}

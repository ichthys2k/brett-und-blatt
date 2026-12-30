/* Feste Körper der Häuser fürs Gehen, in Metern der offenen Welt. Über Bahnen steigt man hinweg. */
import { BUILDINGS } from '@brett-und-blatt/fabrik';
import { FLAECHE } from './flaeche';
import { hausGeometrie } from './haeuser';
import type { Bau } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

export interface Koerper { x0: number; z0: number; x1: number; z1: number; y1: number; from: string }

/** Unter dieser Höhe ist etwas kein Hindernis (Weichen, flache Beete). */
const FLACH = 0.45;
const masse = new Map<number, { b: number; t: number; h: number }>();

/** So groß, wie das Haus gezeichnet ist, höchstens seine Grundfläche: Zwischen zwei Häusern bleibt jedes freie Feld begehbar. */
function massVon(type: number): { b: number; t: number; h: number } {
  let m = masse.get(type);
  if (!m) {
    const form = hausGeometrie(type, 0);
    form.computeBoundingBox();
    const { min, max } = form.boundingBox!;
    const { width, height } = BUILDINGS[type]!;
    m = { b: Math.min(width / 2, Math.max(-min.x, max.x)), t: Math.min(height / 2, Math.max(-min.z, max.z)), h: max.y };
    form.dispose();
    masse.set(type, m);
  }
  return m;
}

export function koerperVon(bau: Bau): Koerper[] {
  return bau.gebaeude.flatMap(({ type, at }) => {
    const { b, t, h } = massVon(type);
    if (h < FLACH) return [];
    const { width, height, key } = BUILDINGS[type]!;
    const x = FLAECHE.x0 + (at % bau.breite) + width / 2;
    const z = FLAECHE.z0 + Math.floor(at / bau.breite) + height / 2;
    return [{ x0: x - b, x1: x + b, z0: z - t, z1: z + t, y1: h, from: `echazwerk-${key}` }];
  });
}

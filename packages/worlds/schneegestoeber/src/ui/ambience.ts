import type { SoundName } from '@brett-und-blatt/ui';

import { heightAt, type Area } from '../map';
import * as T from '../tuning';
import type { Vec2 } from '../types';
import type { SquadView } from '../view';

/*
 * Dauerklänge der Runde: Kufen, Sturm und Lagerfeuer, jeweils als Lautstärke 0–1 allein aus der eigenen Sicht. Bewusst leise,
 * damit Musik und Sprache hörbar bleiben. Kein React, kein Web Audio.
 */

export const LOOPS = ['sg-schlitten-fahrt', 'sg-sturm', 'sg-lagerfeuer'] as const satisfies readonly SoundName[];
export type LoopName = (typeof LOOPS)[number];
export type LoopLevels = Record<LoopName, number>;

/** Kurze Klänge der Runde, die beim Start geladen werden; die Schleifen kommen erst, wenn sie gebraucht werden. */
export const ROUND_SOUNDS = ['sg-wurf', 'sg-treffer', 'sg-einschneien', 'sg-auftauen', 'sg-warmreiben', 'sg-landen', 'sg-schlitten-stopp'] as const satisfies readonly SoundName[];

/** Ab dieser Entfernung (m) ist ein Lagerfeuer nicht mehr zu hören. */
export const FIRE_HEAR = 25;
/** So weit (m) innerhalb des Rands beginnt der Sturm zu rauschen, so weit draußen ist er am lautesten. */
export const STORM_HEAR = 60;
const STORM_DEEP = 15;
/** Unter diesem Tempo (m/s) schweigen die Kufen. */
export const SLED_QUIET = 0.6;
const FIRE_LEVEL = 0.4;
const STORM_EDGE = 0.3;
const STORM_LEVEL = 0.5;
const SLED_LEVEL = 0.5;

/** Abstand zum Rand der sicheren Zone (m); negativ im Sturm. */
export function stormMargin(view: Pick<SquadView, 'area' | 'storm'>, p: Vec2): number {
  const { area, storm } = view;
  const edge = (a: Area): number => Math.min(a.w / 2 - Math.abs(p.x - a.x), a.d / 2 - Math.abs(p.z - a.z));
  return Math.min(edge(area), storm.r - Math.hypot(p.x - storm.x, p.z - storm.z));
}

/** Lautstärken für die Figur `id`; an Bord, als Eule und nach dem Rundenende ist alles still. */
export function loopLevels(view: SquadView, id: number): LoopLevels {
  const out: LoopLevels = { 'sg-schlitten-fahrt': 0, 'sg-sturm': 0, 'sg-lagerfeuer': 0 };
  const me = view.own.find((f) => f.id === id);
  if (!me || view.phase === 'over' || me.state === 'ship' || me.state === 'out') return out;
  const sled = me.sled >= 0 ? view.sleds.find((s) => s.id === me.sled) : undefined;
  if (sled && sled.v > SLED_QUIET) out['sg-schlitten-fahrt'] = SLED_LEVEL * (0.25 + 0.75 * Math.min(1, sled.v / T.SLED_TOP));
  // Während der Suchzeit zieht noch kein Sturm auf, in der Arena nie.
  if (!view.arena && view.phase === 'play') {
    const margin = stormMargin(view, me);
    out['sg-sturm'] = margin > 0 ? STORM_EDGE * Math.max(0, 1 - margin / STORM_HEAR) ** 2 : STORM_EDGE + (STORM_LEVEL - STORM_EDGE) * Math.min(1, -margin / STORM_DEEP);
  }
  let near = FIRE_HEAR;
  for (const c of view.map.campfires) {
    const flat = Math.hypot(c.x - me.x, c.z - me.z);
    // Die Höhe zählt mit, sonst knisterte es noch hoch oben im Gleitflug.
    if (flat < near) near = Math.min(near, Math.hypot(flat, heightAt(view.map, c.x, c.z) - me.y));
  }
  out['sg-lagerfeuer'] = FIRE_LEVEL * (1 - near / FIRE_HEAR) ** 1.5;
  return out;
}

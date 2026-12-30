import { coverOn, flowGuide, plotOf, toWorld, waterOn, wayOn, type Mark, type Point } from '@brett-und-blatt/anliegen';
import { CELL_M, heightAt } from '@brett-und-blatt/gelaende';
import { giverSpot, jobCentre, placed, type DigWork, type JobSite, type Spot } from '@brett-und-blatt/graben';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { geberVon } from '@brett-und-blatt/figur3d/geber';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, type BufferGeometry as Geo } from 'three';
import { PAVING_HALF_M, around, figureOf, jobNear, jobsOpen, pavingTop, shaftOf } from '../../anliegenBau';
import { klotzFigur } from '../figurenKloetze';
import { GeberFigur3D } from '../GeberFigur3D';
import { netz, type Teil } from '../netz';
import { useChanges } from '../useAnliegen';
import { Zeichen } from '../Zeichen';

/*
 * Die Aufträge der Leute beim Graben: wer fragt, der abgesteckte Platz, bunte Zeichen, wo es noch fehlt, und das Bauwerk danach.
 * Je Auftrag ein Netz; es entsteht nur neu, wenn sich dort etwas geändert hat.
 */

const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, turn = 0): Teil => [new BoxGeometry(w, h, d), color, [x, y, z], [0, turn, 0]];
const [WOOD, DARK, STRAW, STONE, GRASS] = ['#a5713a', '#7a4a24', '#d9b25a', '#cfc8b2', '#6f8a35'];

/** Pfosten mit Fähnchen; der rote zeigt, wo eine Rinne oder ein Weg beginnt. */
const stake = ({ x, z }: Spot, y: number, flag: string): Teil[] => [box(0.09, 1.3, 0.09, '#f4ead0', x, y + 0.65, z), box(0.42, 0.26, 0.04, flag, x + 0.24, y + 1.15, z)];

/** Die Rinne am Boden: blau, so weit das Wasser schon kommt, gelb, wie es zur blauen Fahne weitergehen kann. */
function channelLine(site: JobSite, work: DigWork): Teil[] {
  const plot = plotOf(site.job, site.at, work.sceneOf(site));
  return site.job.needs.flatMap((need): Teil[] => {
    if (need.kind !== 'flow') return [];
    const { wet, ahead } = flowGuide(need, plot);
    const dot = (p: Point, size: number, color: string) => {
      const { x, z } = placed(site.at, p);
      return box(size, 0.08, size, color, x, plot.cm(p) / 100 + 0.14, z);
    };
    return ahead.length === 0 ? [] : [...wet.map((p) => dot(p, 0.9, '#2b8fd8')), ...ahead.map((p) => dot(p, 0.4, '#ffd92e'))];
  });
}

/** Geländer am Weg entlang, einen Schritt neben der Mitte. */
function railing(site: JobSite, work: DigWork): Teil[] {
  const route = wayOn(site.job, site.at, work.sceneOf(site)).map((p) => placed(site.at, p));
  const posts = route.map((p, n) => {
    const [a, b] = [route[Math.max(0, n - 1)]!, route[Math.min(route.length - 1, n + 1)]!];
    const far = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [x, z] = [p.x - ((b.z - a.z) / far) * 0.9, p.z + ((b.x - a.x) / far) * 0.9];
    return { x, z, y: heightAt(work, x, z) };
  });
  return posts.flatMap((p, n): Teil[] => {
    const post = box(0.12, 1.1, 0.12, DARK!, p.x, p.y + 0.5, p.z);
    const q = posts[n + 1];
    if (!q) return [post];
    const flat = Math.hypot(q.x - p.x, q.z - p.z);
    const rail = new BoxGeometry(Math.hypot(flat, q.y - p.y), 0.1, 0.07).rotateZ(Math.atan2(q.y - p.y, flat)).rotateY(Math.atan2(p.z - q.z, q.x - p.x));
    return [post, [rail, WOOD!, [(p.x + q.x) / 2, (p.y + q.y) / 2 + 0.92, (p.z + q.z) / 2]]];
  });
}

/** Was danach dort steht (`leaves`), schlicht wie die übrigen Figuren und Dinge der Geschichten. */
function building(site: JobSite, work: DigWork): Teil[] {
  const mid = jobCentre(site);
  const at = (dx: number, dz: number) => {
    const p = around(site, dx, dz);
    return { ...p, y: heightAt(work, p.x, p.z) };
  };
  const y = heightAt(work, mid.x, mid.z);
  const quarter = (site.at.turn * Math.PI) / 2;
  switch (site.job.id) {
    case 'first-hut': {
      const front = around(site, 0, 2.02);
      const window_ = around(site, 2.02, 0);
      return [
        box(4, 2.5, 4, WOOD, mid.x, y + 1.15, mid.z),
        ...[0.5, 1.1, 1.7, 2.2].map((h) => box(4.08, 0.07, 4.08, DARK, mid.x, y + h, mid.z)),
        [new ConeGeometry(3.5, 1.7, 4), '#8c4a2c', [mid.x, y + 3.2, mid.z], [0, Math.PI / 4, 0]],
        box(1, 1.8, 0.16, '#5a3517', front.x, y + 0.9, front.z, quarter),
        box(0.16, 0.8, 0.9, '#cfe6ef', window_.x, y + 1.4, window_.z, quarter),
      ];
    }
    case 'village-well': {
      const shaft = shaftOf(site, work);
      const top = pavingTop(shaft, work);
      const { x, z } = shaft;
      return [
        box(PAVING_HALF_M * 2, 1.6, PAVING_HALF_M * 2, STONE, x, top - 0.8, z),
        [new CylinderGeometry(1.25, 1.25, 0.9, 14, 1, true), '#b8b09a', [x, top + 0.45, z]],
        [new CylinderGeometry(1, 1, 0.9, 14, 1, true).scale(-1, 1, 1), '#8d8672', [x, top + 0.45, z]],
        [new CylinderGeometry(1, 1, 0.04, 14), '#2f6f86', [x, top + 0.3, z]],
        ...[-1.1, 1.1].map((dx) => box(0.16, 2.6, 0.16, DARK, x + dx, top + 1.3, z)),
        box(2.4, 0.12, 0.12, DARK, x, top + 2, z),
        box(0.36, 0.36, 0.36, WOOD, x + 0.2, top + 1.35, z),
        [new ConeGeometry(2, 0.9, 4), '#8c4a2c', [x, top + 3, z], [0, Math.PI / 4, 0]],
      ];
    }
    case 'dry-feet': {
      const p = at(-5, 0);
      return [box(0.12, 1, 0.12, '#4a4a52', p.x, p.y + 0.5, p.z), box(0.55, 0.45, 0.4, '#e8b923', p.x, p.y + 1.15, p.z), box(0.3, 0.05, 0.42, '#20140c', p.x, p.y + 1.2, p.z)];
    }
    case 'rain-around':
      // Blumen links und rechts, wo keine Rinne ist.
      return [[-6, -8], [-6, 0], [-6, 8], [6, -8], [6, 0], [6, 8]].flatMap(([a, b], n) => {
        const p = at(a!, b!);
        const color = ['#d0483e', '#e8b923', '#8b5fbf'][n % 3]!;
        return [-0.5, 0, 0.5].flatMap((d) => [box(0.06, 0.5, 0.06, GRASS!, p.x + d, p.y + 0.25, p.z + d * 0.6), box(0.24, 0.16, 0.24, color, p.x + d, p.y + 0.55, p.z + d * 0.6)]);
      });
    case 'duck-pond': {
      const water = waterOn(site.job, site.at, work.sceneOf(site));
      const level = (water[0]?.cm ?? work.cm(0, 0)) / 100;
      const ducks = water.slice(0, 7).flatMap(({ at: p }) => {
        const { x, z } = placed(site.at, p);
        return [box(0.42, 0.2, 0.26, '#f3d34a', x, level + 0.1, z), box(0.2, 0.2, 0.2, '#f3d34a', x - 0.18, level + 0.28, z), box(0.12, 0.05, 0.1, '#e8892b', x - 0.33, level + 0.27, z)];
      });
      const reeds = [[-9, -4], [-9, 2], [9, -3], [9, 4], [3, 9], [-4, 9]].flatMap(([a, b]) => {
        const p = at(a!, b!);
        return [0, 0.3, 0.6].map((d) => box(0.07, 1 + d, 0.07, GRASS!, p.x + d, p.y + 0.5, p.z + d * 0.7));
      });
      return [...ducks, ...reeds];
    }
    case 'threshing-floor': {
      const wide = site.at.turn % 2 === 0;
      const hay = at(3, -2);
      return [
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => {
          const p = around(site, a! * 4.5, b! * 3.5);
          return box(0.26, 3.2, 0.26, DARK, p.x, y + 1.5, p.z);
        }),
        [new ConeGeometry(1, 2, 4).rotateY(Math.PI / 4), STRAW, [mid.x, y + 4, mid.z], undefined, wide ? [7.6, 1, 6.2] : [6.2, 1, 7.6]] as Teil,
        box(1.6, 0.8, 0.9, '#e0c06a', hay.x, y + 0.4, hay.z), box(1.1, 0.6, 0.8, '#e0c06a', hay.x, y + 1.1, hay.z),
      ];
    }
    case 'sand-box': {
      const sand = (dx: number, dz: number, r: number, h: number, up = 0): Teil => [new CylinderGeometry(r * 0.85, r, h, 10), '#d8c186', [mid.x + dx, y + up + h / 2, mid.z + dz]];
      return [
        sand(0, 0, 1.1, 0.7), sand(0, 0, 0.55, 0.6, 0.7),
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [sand(a!, b!, 0.4, 0.95), [new ConeGeometry(0.36, 0.4, 10), '#c9ac6a', [mid.x + a!, y + 1.15, mid.z + b!]] as Teil]),
        box(0.05, 0.7, 0.05, DARK, mid.x, y + 1.6, mid.z), box(0.36, 0.22, 0.03, '#d0362b', mid.x + 0.19, y + 1.83, mid.z),
        [new CylinderGeometry(0.24, 0.18, 0.34, 10), '#2b6fd0', [mid.x + 2.2, y + 0.17, mid.z + 1.2]],
      ];
    }
    case 'cart-track':
      // Oben, neben dem Ziel, stehen die Bienenkörbe.
      return [...railing(site, work), ...[-4, -2.6, -1.2].flatMap((dx) => {
        const p = at(dx, -12);
        return [box(1, 0.4, 0.8, DARK, p.x, p.y + 0.2, p.z), [new CylinderGeometry(0.3, 0.45, 0.5, 10), STRAW, [p.x, p.y + 0.65, p.z]] as Teil, [new ConeGeometry(0.32, 0.3, 10), STRAW, [p.x, p.y + 1.05, p.z]] as Teil];
      })];
    case 'wind-hedge':
      return [[-8, 6], [-2, 6], [7, 6]].flatMap(([a, b]) => {
        const p = at(a!, b!);
        return [box(1, 0.6, 0.6, '#f4f0e4', p.x, p.y + 0.65, p.z), box(0.32, 0.32, 0.3, '#3a332c', p.x - 0.6, p.y + 0.85, p.z), ...[[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]].map(([c, d]) => box(0.1, 0.4, 0.1, '#3a332c', p.x + c!, p.y + 0.2, p.z + d!))];
      });
    default:
      return later(site, work);
  }
}

/** Die später dazugekommenen Bauwerke, in Rasterpunkten des Platzes beschrieben. */
function later(site: JobSite, work: DigWork): Teil[] {
  const quarter = (site.at.turn * Math.PI) / 2;
  const [w, h] = site.job.size;
  const pt = (a: number, b: number) => {
    const p = around(site, (a - (w - 1) / 2) * CELL_M, (b - (h - 1) / 2) * CELL_M);
    return { ...p, y: heightAt(work, p.x, p.z) };
  };
  /** Kasten über dem Punkt `(a, b)`; `wide` liegt entlang `x` des Platzes, `up` ist die Höhe seiner Mitte über dem Boden. */
  const on = (a: number, b: number, wide: number, high: number, deep: number, color: string, up = high / 2): Teil => {
    const p = pt(a, b);
    return box(wide, high, deep, color, p.x, p.y + up, p.z, quarter);
  };
  const cone = (a: number, b: number, r: number, high: number, color: string, up: number): Teil => {
    const p = pt(a, b);
    return [new ConeGeometry(r, high, 8), color, [p.x, p.y + up, p.z]];
  };
  /** Bank mit Lehne. */
  const bench = (a: number, b: number): Teil[] => [on(a, b, 2.2, 0.12, 0.6, WOOD!, 0.5), on(a, b - 0.15, 2.2, 0.5, 0.1, WOOD!, 0.85), on(a - 0.45, b, 0.14, 0.45, 0.5, DARK!), on(a + 0.45, b, 0.14, 0.45, 0.5, DARK!)];
  /** Zaun entlang einer Reihe von Punkten. */
  const fence = (from: Point, to: Point): Teil[] => {
    const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
    return Array.from({ length: steps + 1 }, (_, n) => {
      const a = from[0] + ((to[0] - from[0]) * n) / steps;
      const b = from[1] + ((to[1] - from[1]) * n) / steps;
      return [on(a, b, 0.14, 1, 0.14, DARK!), ...(n < steps ? [on(a + (to[0] - from[0]) / steps / 2, b + (to[1] - from[1]) / steps / 2, to[0] !== from[0] ? CELL_M : 0.08, 0.1, to[0] !== from[0] ? 0.08 : CELL_M, WOOD!, 0.75)] : [])];
    }).flat();
  };
  const around4 = (a: number, b: number, c: number, d: number): Teil[] => [...fence([a, b], [c, b]), ...fence([a, d], [c, d]), ...fence([a, b], [a, d]), ...fence([c, b], [c, d])];
  const RED = '#8c4a2c';
  /** Haus mit Tür: `(a, b)` die Mitte, `wide`/`deep` in Metern. */
  const house = (a: number, b: number, wide: number, deep: number, high: number, wall: string, roof = RED): Teil[] => [
    on(a, b, wide, high, deep, wall),
    on(a, b, wide + 0.6, 0.3, deep + 0.6, roof, high + 0.15),
    on(a, b, wide * 0.7, 0.4, deep * 0.6, roof, high + 0.5),
    on(a, b + deep / CELL_M / 2, 0.9, 1.5, 0.12, DARK!, 0.75),
  ];
  /** Lange Tafel entlang `a` mit Bänken davor und dahinter. */
  const feast = (a: number, b: number, length: number): Teil[] => [
    on(a, b, length, 0.12, 1.1, WOOD!, 0.85),
    ...[-0.45, 0.45].map((d) => on(a + (d * length) / CELL_M, b, 0.16, 0.8, 0.9, DARK!)),
    ...[-0.7, 0.7].map((d) => on(a, b + d, length, 0.1, 0.35, WOOD!, 0.45)),
    ...[-0.3, 0, 0.3].map((d) => on(a + (d * length) / CELL_M, b, 0.4, 0.22, 0.4, '#e0b25a', 1.02)),
  ];
  /** Mast mit Fähnchen. */
  const banner = (a: number, b: number, color: string): Teil[] => [on(a, b, 0.12, 2.6, 0.12, DARK!), on(a + 0.35, b, 0.7, 0.45, 0.05, color, 2.3)];
  switch (site.job.id) {
    case 'pancake-feast':
      return [...feast(5.5, 3.5, 7), ...feast(5.5, 6.5, 7)];
    case 'inn-cellar':
      // Stufen hinab in die Grube, oben die Tür.
      return [...[3, 4, 5, 6, 7].map((b, n) => on(5, b, 3, 0.25, 1.9, STONE!, 0.9 - n * 0.18)), on(3, 2.5, 0.3, 2.2, 0.3, STONE!), on(7, 2.5, 0.3, 2.2, 0.3, STONE!), on(5, 2.5, 8.4, 0.3, 0.4, STONE!, 2.3), on(5, 2.5, 3, 2, 0.15, DARK!)];
    case 'crane-base':
      return [on(5, 5, 3, 0.4, 3, STONE!), on(5, 5, 0.4, 5, 0.4, DARK!, 2.9), on(6.2, 5, 5, 0.3, 0.3, WOOD!, 5.3), on(4.4, 5, 1, 0.7, 0.8, STONE!, 5.1), on(7.3, 5, 0.06, 2.4, 0.06, '#d8cfa8', 4), on(7.3, 5, 0.9, 0.8, 0.9, WOOD!, 2.6)];
    case 'fire-pond':
      return [...around4(2, 2, 10, 10), ...[3.5, 4.5, 5.5, 6.5, 7.5, 8.5].map((a) => on(a, 10.8, 0.5, 0.55, 0.5, '#b0503a')), on(6, 10.8, 10.5, 0.1, 0.1, DARK!, 0.8)];
    case 'lookout-path': {
      const top = pt(18, 1);
      return [...railing(site, work), box(2.2, 0.12, 0.6, WOOD!, top.x, top.y + 0.5, top.z, quarter), box(2.2, 0.5, 0.1, WOOD!, top.x, top.y + 0.9, top.z, quarter), box(0.14, 2.4, 0.14, DARK!, top.x + 1.6, top.y + 1.2, top.z)];
    }
    case 'guild-feast':
      return [...feast(6.5, 3.5, 9), ...feast(6.5, 6, 9), ...banner(2, 2, '#d0362b'), ...banner(11, 2, '#2b6fd0'), ...banner(2, 7, '#e8b923'), ...banner(11, 7, '#3f8f4a')];
    case 'glass-garden':
      return [
        ...[2, 5.5, 9].flatMap((a) => [2, 7].map((b) => on(a, b, 0.14, 2.2, 0.14, '#f4f0e4'))),
        ...[2, 7].map((b) => on(5.5, b, 14.2, 0.14, 0.14, '#f4f0e4', 2.2)),
        on(5.5, 4.5, 14.6, 0.1, 10.4, '#bfe3ee', 2.35),
        ...[3, 4.5, 6, 7.5].flatMap((a) => [3.5, 5.5].map((b) => cone(a, b, 0.5, 0.9, '#3f8f4a', 0.45))),
      ];
    case 'smoke-house':
      return [...house(5, 5, 3.6, 3.6, 2.4, '#b0503a', DARK!), on(6, 4, 0.7, 2, 0.7, STONE!, 3.4)];
    case 'jester-hill': {
      const top = pt(7, 7);
      return [
        box(4.6, 0.4, 3.4, WOOD!, top.x, top.y + 0.2, top.z, quarter),
        ...[-2.1, 2.1].map((d): Teil => box(0.16, 2.6, 0.16, DARK!, top.x + d, top.y + 1.5, top.z - 1.4)),
        box(4.4, 1.4, 0.08, '#8a4fa8', top.x, top.y + 1.9, top.z - 1.4),
        [new ConeGeometry(0.35, 0.8, 8), '#e8b923', [top.x, top.y + 3.2, top.z - 1.4]],
      ];
    }
    case 'school-yard':
      // Klettergerüst, Schaukel und eine Bank.
      return [
        ...[3.5, 5.5].flatMap((a) => [3.5, 5.5].map((b) => on(a, b, 0.14, 2, 0.14, '#d0362b'))),
        ...[3.5, 4.5, 5.5].map((b) => on(4.5, b, 4.1, 0.1, 0.1, '#e8b923', 2)),
        ...[7.5, 10].map((a) => on(a, 5, 0.16, 2.4, 0.16, DARK!)),
        on(8.75, 5, 5.2, 0.16, 0.16, DARK!, 2.4),
        ...[8.2, 9.3].flatMap((a) => [on(a, 5, 0.05, 1.8, 0.05, DARK!, 1.45), on(a, 5, 0.7, 0.1, 0.35, WOOD!, 0.55)]),
        ...bench(6.5, 9),
      ];
    case 'reading-garden':
      return [...bench(7, 7.5), ...bench(9, 5.5), on(8, 4.8, 1.8, 1.8, 0.45, DARK!), ...[0.5, 1, 1.5].map((up) => on(8, 4.95, 1.5, 0.35, 0.3, up === 1 ? '#2b6fd0' : '#d0362b', up))];
    case 'three-steps':
      return [3, 8, 13].flatMap((b) => [4, 7.5, 11].flatMap((a) => house(a, b, 4.2, 2.6, 2, b === 8 ? '#f4ead0' : '#e8d3a8')));
    case 'two-gutters':
      return around4(6, 8, 14, 14);
    case 'handcart-ramp':
      return railing(site, work);
    case 'platform':
      return [
        ...[5, 10, 15].map((a) => on(a, 5, 9.6, 0.14, 2, STONE!, 0.07)),
        ...bench(6, 4.5),
        ...bench(14, 4.5),
        on(10, 4.5, 0.18, 3, 0.18, DARK!),
        on(10, 4.5, 0.9, 0.9, 0.3, '#f4f0e4', 3.2),
        on(10, 4.7, 0.08, 0.35, 0.04, DARK!, 3.35),
      ];
    case 'engine-shed':
      return [
        ...[[2.5, 6.5], [13.5, 6.5]].map(([a, b]) => on(a!, b!, 0.5, 4, 18, '#b0503a')),
        on(8, 2.5, 22, 4, 0.5, '#b0503a'),
        on(8, 6.5, 23, 0.4, 19, DARK!, 4.2),
        on(8, 6.5, 18, 0.5, 13, RED, 4.65),
        ...[4, 12].map((a) => on(a, 11, 5.4, 3.6, 0.3, WOOD!)),
        // Fenster in den Seitenwänden und hinten, damit die langen Wände kein Klotz sind.
        ...[4, 6.5, 9].flatMap((b) => [2.3, 13.7].map((a) => on(a, b, 0.12, 1.3, 2.2, '#bfe3ee', 2.4))),
        ...[5, 8, 11].map((a) => on(a, 2.3, 2.2, 1.3, 0.12, '#bfe3ee', 2.4)),
      ];
    case 'engine-water':
      return [...around4(5, 10, 11, 16), on(12, 13, 0.4, 3.6, 0.4, DARK!), on(10.9, 13, 2.4, 0.3, 0.3, DARK!, 3.5), on(9.9, 13, 0.25, 0.9, 0.25, '#5b6b76', 2.9)];
    case 'railway-feast':
      return [...feast(8.5, 6, 11), ...feast(8.5, 9.5, 11), ...[[3, 3, '#d0362b'], [14, 3, '#2b6fd0'], [3, 12, '#e8b923'], [14, 12, '#3f8f4a']].flatMap(([a, b, c]) => banner(a as number, b as number, c as string))];
    case 'shady-bench':
      return bench(5.5, 4.5);
    case 'wash-place':
      return [...[3, 4, 5, 6, 7].map((a) => on(a, 9.6, 1.6, 0.5, 0.8, STONE!)), on(8, 11, 0.9, 0.7, 0.9, STONE!), on(8, 11, 0.5, 0.2, 0.5, '#f4f0e4', 0.8)];
    case 'ditch-bridge': {
      // Ein Steg quer über die Mitte der Rinne.
      const deck = Math.max(pt(8, 2).y, pt(8, 6).y);
      const plank = (b: number): Teil => {
        const p = pt(8, b);
        return box(1.8, 0.14, 1.1, b % 1 === 0 ? WOOD! : DARK!, p.x, deck + 0.1, p.z, quarter);
      };
      return [...[2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6].map(plank), ...[[7.5, 2], [8.5, 2], [7.5, 6], [8.5, 6]].map(([a, b]) => on(a!, b!, 0.14, 1.2, 0.14, DARK!))];
    }
    case 'sheep-wash':
      return around4(1, 1, 10, 10);
    case 'woodpecker-grove':
      return [[2, 2], [9, 7], [15, 3], [5, 12]].flatMap(([a, b]) => [on(a!, b!, 0.16, 1.6, 0.16, DARK!), on(a!, b!, 0.5, 0.6, 0.45, WOOD!, 1.85), on(a!, b!, 0.66, 0.12, 0.6, '#8c4a2c', 2.2)]);
    case 'market-lane':
      return railing(site, work);
    case 'bell-pit':
      return [
        ...[[2.5, 2.5], [7.5, 2.5], [2.5, 7.5], [7.5, 7.5]].map(([a, b]) => on(a!, b!, 0.3, 3.4, 0.3, DARK!)),
        ...[2.5, 7.5].map((b) => on(5, b, 10.2, 0.2, 0.2, WOOD!, 3.4)),
        ...[2.5, 7.5].map((a) => on(a, 5, 0.2, 0.2, 10.2, WOOD!, 3.4)),
      ];
    case 'tanner-water':
      return [...[15, 16.5, 18, 19.5].flatMap((a) => [on(a, 8.5, 0.14, 1.5, 0.14, DARK!), on(a, 8.5, 1.2, 0.8, 0.08, '#b98a5a', 1)]), ...fence([14, 8], [20, 8])];
    case 'clear-water':
      return [...around4(2, 1, 8, 7), ...around4(2, 14, 8, 20)];
    case 'news-hill': {
      const top = pt(20, 1);
      return [...railing(site, work), box(0.14, 1.8, 0.14, DARK!, top.x - 0.8, top.y + 0.9, top.z), box(0.14, 1.8, 0.14, DARK!, top.x + 0.8, top.y + 0.9, top.z), box(1.9, 1, 0.1, WOOD!, top.x, top.y + 1.5, top.z), box(0.5, 0.6, 0.14, '#f4f0e4', top.x - 0.4, top.y + 1.5, top.z), box(0.6, 0.5, 0.14, '#f4f0e4', top.x + 0.4, top.y + 1.55, top.z)];
    }
    case 'sun-dial':
      return [
        on(5, 5, 0.3, 2.2, 0.3, DARK!),
        cone(5, 5, 0.3, 0.5, '#e8b923', 2.45),
        ...Array.from({ length: 12 }, (_, n) => on(5 + Math.cos((n * Math.PI) / 6) * 2.6, 5 + Math.sin((n * Math.PI) / 6) * 2.6, 0.45, 0.25, 0.45, n % 3 === 0 ? '#8c4a2c' : STONE!)),
      ];
    case 'rubble-hill': {
      const top = pt(9.5, 9.5);
      return [
        box(3, 3.4, 3, STONE!, top.x, top.y + 1.7, top.z, quarter),
        box(3.8, 0.3, 3.8, DARK!, top.x, top.y + 3.55, top.z, quarter),
        [new ConeGeometry(2.6, 1.6, 4), '#8c4a2c', [top.x, top.y + 4.5, top.z], [0, Math.PI / 4 + quarter, 0]],
      ];
    }
    default:
      return [];
  }
}

/** Die Figuren sind mit Blick nach −x gebaut: Wer fragt, schaut zum Platz. */
function giverTurn(site: JobSite): number {
  const giver = giverSpot(site);
  const mid = jobCentre(site);
  return Math.atan2(mid.z - giver.z, giver.x - mid.x);
}

function placeParts(site: JobSite, work: DigWork, done: boolean, klotz: boolean): Teil[] {
  const giver = giverSpot(site);
  const parts = klotz || !geberVon(site.job.giver) ? klotzFigur(figureOf(site), { ...giver, y: heightAt(work, giver.x, giver.z) }, giverTurn(site)) : [];
  if (done) return [...parts, ...building(site, work)];
  const [w, h] = site.job.size;
  const post = (p: Point, flag: string) => {
    const { i, j } = toWorld(site.at, p);
    return stake(placed(site.at, p), work.cm(i, j) / 100, flag);
  };
  const corners = ([[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]] as Point[]).flatMap((p) => post(p, '#f0b429'));
  return [...parts, ...corners, ...channelLine(site, work), ...site.job.needs.flatMap((n) => (n.kind === 'flow' || n.kind === 'way' ? [...post(n.from, '#d0362b'), ...post(n.to, '#2b6fd0')] : []))];
}

/** Wasser als ein Netz: je Punkt vier Dreieckspaare, zum nächsten nassen Punkt auf halber Höhe. */
function waterGeometry(site: JobSite, work: DigWork): Geo | null {
  const wet = waterOn(site.job, site.at, work.sceneOf(site)).map(({ at, cm }) => ({ ...toWorld(site.at, at), cm }));
  if (wet.length === 0) return null;
  const level = new Map(wet.map(({ i, j, cm }) => [`${i},${j}`, cm]));
  const out: number[] = [];
  for (const { i, j, cm } of wet) {
    const lean = (di: number, dj: number) => ((level.get(`${i + di},${j + dj}`) ?? cm) - cm) / 2;
    const corner = (a: number, b: number) => [(i + a / 2) * CELL_M, (cm + (a ? lean(a, 0) : 0) + (b ? lean(0, b) : 0)) / 100, (j + b / 2) * CELL_M];
    for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
      const [p, q, r, s] = [corner(a, b), corner(a, b + 1), corner(a + 1, b), corner(a + 1, b + 1)];
      out.push(...p, ...q, ...r, ...r, ...q, ...s);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const SIGN: Readonly<Record<Mark['fix'], (x: number, y: number, z: number) => Teil>> = {
  lower: (x, y, z) => [new ConeGeometry(0.26, 0.6, 6), '#e8742a', [x, y + 0.6, z], [Math.PI, 0, 0]],
  raise: (x, y, z) => [new ConeGeometry(0.26, 0.6, 6), '#2b7fd0', [x, y + 0.6, z]],
  cover: (x, y, z) => [new CylinderGeometry(0.34, 0.34, 0.08, 10), '#f2c813', [x, y + 0.35, z]],
  plant: (x, y, z) => [new ConeGeometry(0.34, 0.9, 6), '#2e9e4f', [x, y + 0.75, z]],
};

/** Je Stelle ein Zeichen, auch wenn dort zweierlei fehlt: Erst die Höhe, dann der Belag. */
function marksGeometry(site: JobSite, work: DigWork): Geo | null {
  const seen = new Set<string>();
  const parts: Teil[] = [];
  const { needs } = work.checkSite(site);
  // Der Belag wird erst gezeigt, wenn die Fläche darunter stimmt.
  const wartet = new Set(needs.flatMap((n) => (n.done ? [] : [coverOn(site.job, n.need)])));
  for (const { at, fix } of needs.flatMap((n) => (n.need.kind === 'cover' && wartet.has(n.need.material) ? [] : n.marks))) {
    const { i, j } = toWorld(site.at, at);
    if (seen.has(`${i},${j}`)) continue;
    seen.add(`${i},${j}`);
    parts.push(SIGN[fix](i * CELL_M, work.cm(i, j) / 100, j * CELL_M));
  }
  return parts.length > 0 ? netz(parts) : null;
}

function useGeometry(make: () => Geo | null, deps: readonly unknown[]): Geo | null {
  const geometry = useMemo(make, deps);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
}

export function JobsLayer({ work, pose, vr }: { work: DigWork; pose: RefObject<AvatarPoseRefState>; vr: boolean }) {
  const changes = useChanges(work);
  const [solid] = useState(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const [signs] = useState(() => new MeshBasicMaterial({ vertexColors: true }));
  const [water] = useState(() => new MeshStandardMaterial({ color: '#3f8fae', roughness: 0.15, transparent: true, opacity: 0.8 }));
  useEffect(() => () => [solid, signs, water].forEach((m) => m.dispose()), [solid, signs, water]);
  if (!jobsOpen(work)) return null;
  const open = work.jobSites.filter(({ job }) => !work.jobRecord(job.id)?.done);
  return (
    <>
      {work.jobSites.map((site) => <Place key={site.job.id} site={site} work={work} solid={solid} water={water} vr={vr} />)}
      <Zeichen stellen={open.map((site) => {
        const { x, z } = giverSpot(site);
        return { id: site.job.id, x, y: heightAt(work, x, z), z, hoehe: 2.4 };
      })} />
      <Marks work={work} pose={pose} sites={open} changes={changes} material={signs} />
    </>
  );
}

function Place({ site, work, solid, water, vr }: { site: JobSite; work: DigWork; solid: MeshStandardMaterial; water: MeshStandardMaterial; vr: boolean }) {
  const done = work.jobRecord(site.job.id)?.done === true;
  // Nur dieser Platz: Anderswo zu graben ändert hier nichts.
  const key = [...Array(site.job.size[1]).keys()].map((y) => [...Array(site.job.size[0]).keys()].reduce((sum, x) => {
    const { i, j } = toWorld(site.at, [x, y]);
    return (sum * 31 + work.cm(i, j)) | 0;
  }, 7)).join();
  const giver = giverSpot(site);
  const parts = useGeometry(() => netz(placeParts(site, work, done, vr)), [site, work, done, key, vr, heightAt(work, giver.x, giver.z)]);
  const wer = vr ? null : geberVon(site.job.giver);
  // Im Teich steht das Wasser schon beim Graben, die Rinne läuft erst, wenn sie fertig ist.
  const wet = useGeometry(() => (done || site.job.needs.some((n) => n.kind === 'pool') ? waterGeometry(site, work) : null), [site, work, done, key]);
  return (
    <>
      <mesh geometry={parts!} material={solid} castShadow receiveShadow />
      {wet && <mesh geometry={wet} material={water} />}
      {wer && <GeberFigur3D wer={wer} x={giver.x} y={heightAt(work, giver.x, giver.z)} z={giver.z} drehung={giverTurn(site)} />}
    </>
  );
}

/** Zeichen nur am nächsten Auftrag. */
function Marks({ work, pose, sites, changes, material }: { work: DigWork; pose: RefObject<AvatarPoseRefState>; sites: readonly JobSite[]; changes: number; material: MeshBasicMaterial }) {
  const [near, setNear] = useState<JobSite | null>(null);
  useEffect(() => {
    const look = () => setNear(jobNear(sites, { x: pose.current.pos[0], z: pose.current.pos[2] }));
    look();
    const timer = window.setInterval(look, 400);
    return () => window.clearInterval(timer);
  }, [pose, sites.length]);
  const site = near && sites.includes(near) ? near : null;
  const geometry = useGeometry(() => (site ? marksGeometry(site, work) : null), [site, work, changes]);
  return geometry && <mesh geometry={geometry} material={material} />;
}

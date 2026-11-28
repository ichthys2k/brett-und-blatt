/**
 * Bewegen in der Taverne (VR-Taverne T2, #909) als reine Rechnung, für alle Plattformen gleich:
 * Hindernisse aus dem Raumplan, Schritt mit Kollision (Kreis gegen Wände, Kamin, Möbel, Tische,
 * Stühle; man gleitet an Kanten entlang), Drehen um den Kopf, Teleport-Bogen und Zielprüfung,
 * Stick-Totzone. Ohne three.js und ohne Physik-Engine – so läuft es auch auf schwachen Handys, und es
 * lässt sich testen.
 */
import { FURNISHINGS, FIREPLACE, GAME_TABLE, ROOM, SIDE_TABLES, TABLES, beforeFireplace, chairPosition } from './world';

/** Halber Körperumfang beim Gehen (Meter). */
export const BODY_RADIUS = 0.18;
/** Gehgeschwindigkeit (m/s) und Drehgeschwindigkeit beim stufenlosen Drehen (rad/s). */
export const WALK_SPEED = 1.4;
export const TURN_SPEED = Math.PI / 2;
/** Schrittweite beim Drehen in Schritten (30°). */
export const SNAP_TURN = Math.PI / 6;
/** Augenhöhe im Browser: am Platz sitzend wie bisher, beim Gehen stehend. */
export const EYE_SEATED = 1.32;
export const EYE_STANDING = 1.6;

/** Ein Hindernis im Grundriss: Kreis oder gedrehtes Rechteck. */
export type Obstacle = { kind: 'circle'; x: number; z: number; r: number } | { kind: 'box'; x: number; z: number; hx: number; hz: number; yaw: number };

/**
 * Hindernisse aus dem Raumplan. Die Stühle am Spieltisch fehlen bewusst: Dort sitzt man, und sie
 * wechseln mit der Zahl der Plätze. Wände kommen aus `ROOM` (siehe `resolve`).
 */
export function obstacles(): Obstacle[] {
  const fp = FIREPLACE;
  // Kaminblock samt Herdplatte davor (nur nach vorn verlängert, hinten steht er an der Wand).
  const fc = beforeFireplace((fp.hearth - fp.depth) / 2);
  const list: Obstacle[] = [
    { kind: 'box', x: fc[0], z: fc[2], hx: fp.width / 2, hz: (fp.depth + fp.hearth) / 2, yaw: fp.yaw },
    ...TABLES.map((t): Obstacle => ({ kind: 'circle', x: t.center[0], z: t.center[2], r: t.radius })),
    ...FURNISHINGS.filter((f) => f.footprint && f.position[1] === 0).map((f): Obstacle => ({ kind: 'box', x: f.position[0], z: f.position[2], hx: f.footprint![0], hz: f.footprint![1], yaw: f.yaw })),
    ...SIDE_TABLES.flatMap((t) => t.chairs.map((a): Obstacle => {
      const c = chairPosition(t, a);
      return { kind: 'circle', x: c[0], z: c[2], r: 0.22 };
    })),
  ];
  return list;
}

const OBSTACLES = obstacles();

/** Wie weit steckt ein Kreis in einem Hindernis, und in welche Richtung muss er heraus? */
function push(o: Obstacle, x: number, z: number, r: number): [number, number] | null {
  if (o.kind === 'circle') {
    const dx = x - o.x;
    const dz = z - o.z;
    const d = Math.hypot(dx, dz);
    const need = o.r + r - d;
    if (need <= 0) return null;
    if (d < 1e-6) return [need, 0];
    return [(dx / d) * need, (dz / d) * need];
  }
  // In das Rechtecksystem drehen (Drehung um die Hochachse wie in three: x' = x cos + z sin).
  const c = Math.cos(o.yaw);
  const s = Math.sin(o.yaw);
  const lx = (x - o.x) * c - (z - o.z) * s;
  const lz = (x - o.x) * s + (z - o.z) * c;
  const cx = Math.max(-o.hx, Math.min(o.hx, lx));
  const cz = Math.max(-o.hz, Math.min(o.hz, lz));
  let px = lx - cx;
  let pz = lz - cz;
  const d = Math.hypot(px, pz);
  let need: number;
  if (d > 1e-6) {
    need = r - d;
    if (need <= 0) return null;
    px = (px / d) * need;
    pz = (pz / d) * need;
  } else {
    // Mittelpunkt im Rechteck: zur nächsten Kante hinaus – aber nur zu einer, hinter der noch Raum ist
    // (eine Bank an der Wand verlässt man nach vorn, nicht in die Wand).
    const exits: [number, number][] = [
      [o.hx - lx + r, 0],
      [-(o.hx + lx + r), 0],
      [0, o.hz - lz + r],
      [0, -(o.hz + lz + r)],
    ];
    exits.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
    const room = (ex: number, ez: number) => {
      const wx = x + ex * c + ez * s;
      const wz = z - ex * s + ez * c;
      return Math.abs(wx) <= ROOM.halfX - r && Math.abs(wz) <= ROOM.halfZ - r;
    };
    const exit = exits.find(([ex, ez]) => room(ex, ez)) ?? exits[0]!;
    px = exit[0];
    pz = exit[1];
  }
  // zurück in Weltkoordinaten
  return [px * c + pz * s, -px * s + pz * c];
}

/** Schiebt einen Punkt aus allen Hindernissen und Wänden heraus (gleitet so an Kanten entlang). */
export function resolve(x: number, z: number, r = BODY_RADIUS, list: Obstacle[] = OBSTACLES): [number, number] {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 10; pass += 1) {
    let moved = false;
    for (const o of list) {
      const p = push(o, px, pz, r);
      if (p) {
        px += p[0];
        pz += p[1];
        moved = true;
      }
    }
    px = Math.max(-ROOM.halfX + r, Math.min(ROOM.halfX - r, px));
    pz = Math.max(-ROOM.halfZ + r, Math.min(ROOM.halfZ - r, pz));
    if (!moved) break;
  }
  if (!blocked(px, pz, r, list)) return [px, pz];
  // Eingeklemmt (z. B. zwischen zwei Sesseln, enger als ein Körper): nächste freie Stelle ringsum suchen.
  for (let ring = 1; ring <= 30; ring += 1) {
    const d = ring * 0.05;
    for (let k = 0; k < 16; k += 1) {
      const a = (k / 16) * Math.PI * 2;
      const qx = x + Math.cos(a) * d;
      const qz = z + Math.sin(a) * d;
      if (!blocked(qx, qz, r, list)) return [qx, qz];
    }
  }
  return [px, pz];
}

/** Steckt ein Punkt in einem Hindernis oder außerhalb des Raums (für Teleport und Abblenden)? */
export function blocked(x: number, z: number, r = BODY_RADIUS, list: Obstacle[] = OBSTACLES): boolean {
  // Kleine Toleranz: Nach `resolve` liegt man genau auf der Kante, Rundungsfehler zählen nicht.
  const rr = r - 1e-6;
  if (Math.abs(x) > ROOM.halfX - rr || Math.abs(z) > ROOM.halfZ - rr) return true;
  return list.some((o) => push(o, x, z, rr) !== null);
}

/**
 * Ein Schritt: Bewegung `move` (vor, seitlich; je −1…1) relativ zur Blickrichtung `yaw` (0 = Blick
 * nach −z, wie die Kamera in three), mit Kollision. Gibt die neue Lage zurück.
 */
export function step(x: number, z: number, yaw: number, move: { forward: number; side: number }, dt: number, speed = WALK_SPEED): [number, number] {
  const len = Math.hypot(move.forward, move.side);
  if (len < 1e-6) return [x, z];
  const k = (Math.min(1, len) / len) * speed * dt;
  // Blick nach −z bei yaw 0; rechts ist +x.
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const nx = x + (fx * move.forward + rx * move.side) * k;
  const nz = z + (fz * move.forward + rz * move.side) * k;
  return resolve(nx, nz);
}

/** Stick mit Totzone: kleine Ausschläge zählen nicht, darüber gleichmäßig bis 1. */
export function deadzone(v: number, dead = 0.18): number {
  const a = Math.abs(v);
  if (a < dead) return 0;
  return (Math.sign(v) * (a - dead)) / (1 - dead);
}

/** Drehen in Schritten: Auslösen ab 0,6 Ausschlag, erst nach Rückkehr unter 0,3 wieder bereit. */
export class SnapTurner {
  private armed = true;
  feed(x: number): number {
    if (this.armed && Math.abs(x) >= 0.6) {
      this.armed = false;
      return x > 0 ? -SNAP_TURN : SNAP_TURN;
    }
    if (Math.abs(x) < 0.3) this.armed = true;
    return 0;
  }
}

/**
 * Drehen um den Kopf: Der Standpunkt (Ursprung der Brille) dreht um `delta`, und zwar so, dass der
 * Kopf an derselben Stelle bleibt. `head` ist die Kopflage im Raum, `origin` der Standpunkt.
 */
export function turnAbout(origin: { x: number; z: number; yaw: number }, head: { x: number; z: number }, delta: number): { x: number; z: number; yaw: number } {
  const c = Math.cos(delta);
  const s = Math.sin(delta);
  const dx = origin.x - head.x;
  const dz = origin.z - head.z;
  return { x: head.x + dx * c + dz * s, z: head.z - dx * s + dz * c, yaw: origin.yaw + delta };
}

/**
 * Teleport-Bogen: Wurfparabel aus Lage und Richtung des Controllers, bis sie den Boden trifft.
 * Gibt die Punkte des Bogens (für die Anzeige) und das Ziel am Boden zurück (oder `null`).
 */
export function teleportArc(from: [number, number, number], dir: [number, number, number], speed = 7, gravity = 9.81, stepT = 0.03, maxT = 2): { points: [number, number, number][]; target: [number, number] | null } {
  const len = Math.hypot(...dir) || 1;
  const v = dir.map((d) => (d / len) * speed) as [number, number, number];
  const points: [number, number, number][] = [from];
  for (let t = stepT; t <= maxT; t += stepT) {
    const p: [number, number, number] = [from[0] + v[0] * t, from[1] + v[1] * t - 0.5 * gravity * t * t, from[2] + v[2] * t];
    if (p[1] <= 0) {
      // genau auf den Boden zurückrechnen
      const prev = points[points.length - 1]!;
      const k = prev[1] / (prev[1] - p[1]);
      const hit: [number, number, number] = [prev[0] + (p[0] - prev[0]) * k, 0, prev[2] + (p[2] - prev[2]) * k];
      points.push(hit);
      return { points, target: [hit[0], hit[2]] };
    }
    if (Math.abs(p[0]) > ROOM.halfX || Math.abs(p[2]) > ROOM.halfZ || p[1] > ROOM.height) return { points, target: null };
    points.push(p);
  }
  return { points, target: null };
}

/** Darf man an diese Stelle springen? Im Raum, nicht in Möbeln, höchstens `max` Meter weit. */
export function teleportOk(target: [number, number] | null, from: [number, number], max = 6): boolean {
  if (!target) return false;
  if (Math.hypot(target[0] - from[0], target[1] - from[1]) > max) return false;
  return !blocked(target[0], target[1]);
}

/** Der eigene Platz am Spieltisch im Browser (wie bisher): Kamera und Blick auf den Tisch. */
export const SEAT_VIEW = { x: 0, z: 0.25, eye: EYE_SEATED, yaw: 0, pitch: Math.atan2(GAME_TABLE.center[1] + 0.12 - EYE_SEATED, 0.25 - (GAME_TABLE.center[2] - 0.15)) };

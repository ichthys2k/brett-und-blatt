import type { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMoveInput } from '@brett-und-blatt/physik3d/character';
import { sampleMovingPlatform } from '@brett-und-blatt/physik3d/light';
import type { PushEvent } from '@brett-und-blatt/physik3d/push';
import { roadHit } from '../src/console/rumpelpfad/kugelbahn';
import {
  PLATFORM_GAP,
  PLATFORM_GAP_X0,
  RUMPEL_BALL_ROADS,
  RUMPEL_PISTONS,
  RUMPEL_PLATFORMS,
  RUMPEL_SWEEPERS,
  RUMPEL_TILES,
  goneTileIds,
  obstacleHitAt,
  surfaceAt,
} from '../src/console/rumpelpfad/rumpelCourse';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';

/*
 * Probeläufer für den Rumpelpfad: läuft in der echten Rapier-Simulation, sieht nur, was auch ein Kind sieht (Lage der
 * Hindernisse jetzt und gleich), und weicht aus, wartet oder springt. Beweist, dass die Strecke zu schaffen ist.
 */
const LANES = [-6.6, -5, -4, -2, 0, 2, 4, 5, 6.6];

export interface Lauf {
  /** Zielzeit in ms oder `null`, wenn das Ziel nicht erreicht wurde. */
  ms: number | null;
  treffer: number;
  stuerze: number;
  x: number;
  kugeltreffer: number;
}

export function laufe(
  sim: WorldPhysicsSimulation,
  { startMs, untilX, maxSec, ausweichen = true, tempo = 6.5 }: { startMs: number; untilX: number; maxSec: number; ausweichen?: boolean; tempo?: number },
): Lauf {
  let ms = startMs;
  let lane = 0;
  let cooldown = 0;
  let treffer = 0;
  let kugeltreffer = 0;
  let stuerze = 0;
  let seq = 0;
  let jump = 0;
  let pause = 0;
  const gesperrt = new Set<string>();
  for (let i = 0; i < maxSec * 60; i += 1) {
    ms += 1000 / 60;
    const st = sim.getState();
    const [x, y, z] = st.pos;
    if (x >= untilX) return { ms: ms - startMs, treffer, stuerze, x, kugeltreffer };
    const weg = new Set(goneTileIds(ms));
    for (const t of RUMPEL_TILES)
      if (weg.has(t.id) !== gesperrt.has(t.id)) {
        sim.setColliderEnabled(t.id, !weg.has(t.id));
        if (weg.has(t.id)) gesperrt.add(t.id);
        else gesperrt.delete(t.id);
      }
    let vor = 1;
    let ziel = lane;
    let hoch = false;
    if (ausweichen) {
      const road = RUMPEL_BALL_ROADS.find((r) => x > r.palisadeX - 6 && x < r.x1 + 5);
      const tor = RUMPEL_BALL_ROADS.some((r) => Math.abs(x - (r.palisadeX - 0.3)) < 2.4);
      if (tor) ziel = Math.round(z / 2) * 2;
      else if (road) {
        // Spur mit der spätesten Berührung in den nächsten 1,8 s; die eigene Spur hat Vorrang.
        let best = -Infinity;
        for (const l of LANES) {
          let frei = 1.8;
          for (let t = 0.1; t < 1.8; t += 0.1) {
            const px = x + tempo * t;
            const pz = z + Math.sign(l - z) * Math.min(Math.abs(l - z), tempo * 0.7 * t);
            if (roadHit(road, ms + t * 1000, [px, surfaceAt(px, pz) ?? y, pz])) {
              frei = t;
              break;
            }
          }
          const wert = frei * 10 - Math.abs(l - z) * 0.12 - Math.abs(l) * 0.05;
          if (wert > best) {
            best = wert;
            ziel = l;
          }
        }
      }
      for (const sw of RUMPEL_SWEEPERS)
        if (Math.abs(x - sw.x) < sw.length / 2 + 2) {
          if (Math.abs(x - sw.x) < 3 && Math.abs(z) < 1.5) ziel = z >= 0 ? 3 : -3;
          for (const t of [0.12, 0.18, 0.24]) if (obstacleHitAt(ms + t * 1000, [x + st.vel[0] * t, sw.bottom, z + st.vel[2] * t])) hoch = true;
        }
      for (const p of RUMPEL_PISTONS)
        if (x < p.x && p.x - x < 3.2) {
          const frei = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].every((t) => !obstacleHitAt(ms + t * 1000, [x + tempo * t, p.y - 0.8, z]));
          if (!frei && p.x - x < 2.4) vor = p.x - x < 1.9 ? -0.4 : 0;
        }
      const vorne = RUMPEL_TILES.filter((t) => t.center[0] - x > 1.45);
      const reihe = vorne.filter((t) => t.row === vorne[0]!.row);
      if (reihe.length && reihe[0]!.center[0] - x < 4.9) {
        // Platte der nächsten Reihe, die beim Ankommen noch mindestens 0,8 s steht.
        const steht = (t: (typeof reihe)[number], bis: number) => [200, 500, 800, 1100, 1300].every((d) => d > bis || !goneTileIds(ms + d).includes(t.id));
        const nah = reihe.filter((t) => steht(t, 1300)).sort((a, b) => Math.abs(a.center[2] - z) - Math.abs(b.center[2] - z))[0];
        const mitte = reihe[0]!.center[0] - 3.3;
        if (nah) ziel = nah.center[2];
        else ziel = z;
        // Quer erst auf der eigenen Platte, dann schräg hinüber.
        vor = nah && Math.abs(nah.center[2] - z) < 2.6 ? 1 : Math.max(-1, Math.min(1, mitte - x));
        if (nah && Math.abs(nah.center[2] - z) > 1.5) hoch = x > mitte + 0.8;
      }
      // Pfeiler der Eisrutsche und Hürden.
      if (x > 158 && x < 180) ziel = 1.9;
      if (x > 183.5 && x < 200) hoch = hoch || [4, 10].some((d) => 183.8 + d - x > 0 && 183.8 + d - x < 1.3);
      // Fahrende Plattformen: auf die nächste warten, mittig mitfahren, drüben absteigen.
      const gx = PLATFORM_GAP_X0;
      if (x > gx - 6 && x < gx + PLATFORM_GAP - 0.2) {
        const lagen = RUMPEL_PLATFORMS.map((p) => ({ jetzt: sampleMovingPlatform(p, ms / 1000), gleich: sampleMovingPlatform(p, ms / 1000 + 0.9) }));
        const p = lagen.sort((a, b) => Math.abs(a.jetzt[2] - z) - Math.abs(b.jetzt[2] - z))[0]!;
        ziel = p.jetzt[2];
        const zurMitte = Math.max(-1, Math.min(1, p.jetzt[0] - x));
        if (x < gx - 0.4 && Math.abs(ziel - z) > 0.6) vor = Math.max(-1, Math.min(1, gx - 2 - x));
        // Mit einem Sprung hinüber, sobald die Plattform gleich vorn am Rand steht.
        else if (x < gx - 0.4) {
          vor = p.gleich[0] < gx + 3.6 && p.jetzt[0] < gx + 5 ? 1 : Math.max(-1, Math.min(1, gx - 2 - x));
          hoch = vor === 1 && x > gx - 1.2;
        }
        else if (p.jetzt[0] > gx + PLATFORM_GAP - 3.4) {
          vor = 1;
          hoch = st.grounded && x > p.jetzt[0] + 1;
        } else vor = zurMitte;
      }
    }
    if (Math.abs(x - PLATFORM_GAP_X0) > 40 || !ausweichen) lane = ziel;
    // Nach einem Sturz etwas versetzt neu anlaufen, sonst wiederholt sich derselbe Takt.
    if (pause > 0) {
      pause -= 1;
      vor = 0;
    }
    if (hoch && st.grounded && jump <= 0) jump = 18;
    const input: CharacterMoveInput = {
      moveX: vor,
      moveZ: Math.max(-0.75, Math.min(0.75, (ziel - z) * 1.6)),
      sprintHeld: tempo > 5,
      jumpHeld: jump > 0,
      jumpPressed: jump === 18,
    };
    jump -= 1;
    cooldown -= FIXED_STEP;
    if (cooldown <= 0 && !st.stagger?.staggerMs && !st.stagger?.recoverMs) {
      const hit = obstacleHitAt(ms, st.pos as Vec3);
      if (hit) {
        treffer += 1;
        if (hit.by.startsWith('kugel')) kugeltreffer += 1;
        seq += 1;
        const push: PushEvent = { fromId: hit.by, toId: 'ich', dir: hit.dir, strength: hit.strength, seq };
        sim.queuePush(push);
        if (hit.lift) sim.bounce(hit.lift);
        cooldown = 0.45;
      }
    }
    const res = sim.step(input, FIXED_STEP, [], ms / 1000);
    if (res.events.some((e) => e.action === 'respawn')) {
      stuerze += 1;
      pause = 40 + (stuerze % 5) * 35;
    }
  }
  return { ms: null, treffer, stuerze, x: sim.getState().pos[0], kugeltreffer };
}

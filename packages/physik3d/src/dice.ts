/**
 * Vorausrechnen und Umfärben physikalischer Würfelwürfe mit Rapier (#1456).
 *
 * Ablauf:
 * 1. Kurze unsichtbare Rapier-Welt mit Tisch, optionalen Wänden/Becher und gehaltenen Würfeln aufbauen.
 * 2. Alle nicht gehaltenen Würfel mit zufälligem Anfangsimpuls bis zur Ruhe simulieren (feste Schrittweite).
 * 3. Pro Würfel ablesen, welche Seite oben liegt, und die Symmetriedrehung `Q_remap` bestimmen, die den
 *    von Engine/Server festgelegten Sollwert auf diese Seite abbildet.
 * 4. Aufgezeichnete Bahnen (Position + `Q_body * Q_remap`) zurückgeben und Rapier-Welt sofort freigeben.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import type { ColliderSpec, Vec3 } from './colliders';
import {
  W6_TARGETS,
  findTopFace,
  remapDieQuaternion,
  type DiceSimulationResult,
  type DiceThrowDieSpec,
  type DiceTrajectory,
  type DieColliderKind,
  type Quat4,
} from './diceLight';

export * from './diceLight';

/** Standard-Schrittweite passend zu `PHYSICS_STEP` (72 Hz). */
export const DICE_SIM_STEP = 1 / 72;

export interface DiceCupBounds {
  /** Mittelpunkt auf dem Tisch `[x, z]`. */
  at: readonly [number, number];
  /** Innenradius des Bechers. */
  radius: number;
  /** Höhe des Bechers. */
  height: number;
}

export interface DiceArenaBounds {
  /** Mittelpunkt des Wurfgebiets `[x, z]`. */
  center: readonly [number, number];
  /** Halbe Breite in X (oder Radius bei runder Arena). */
  halfX: number;
  /** Halbe Tiefe in Z. */
  halfZ: number;
  /** Höhe der unsichtbaren Wände. */
  wallHeight?: number;
}

export interface SimulateDiceOptions {
  dice: readonly DiceThrowDieSpec[];
  /** Oberkante der Tisch-/Brettfläche (Y), Standard `0`. */
  floorY?: number;
  /** Zusätzliche feste Körper (z. B. aus `tableColliders`). */
  colliders?: readonly ColliderSpec[];
  /** Unsichtbare rechteckige Begrenzung, damit Würfel im sichtbaren Bereich landen. */
  arena?: DiceArenaBounds;
  /** Umgedrehter Würfelbecher als fester Hohlkörper (Mäxle): Würfel rollen und landen darin. */
  cup?: DiceCupBounds;
  /** Richtung, aus der die Würfel hereinfliegen (`[x, z]`, normiert). */
  throwFrom?: readonly [number, number];
  /** Fester Zufalls-Seed für reproduzierbare Würfe (Tests, Rauchtest). */
  seed?: number;
  /** Schrittweite (Sekunden), Standard `1 / 72`. */
  timeStep?: number;
  /** Maximale Simulationsschritte, Standard `220` (~3 s). */
  maxSteps?: number;
  /**
   * Referenz-Größe eines Standard-Würfels in der jeweiligen Welt:
   * `0.05` für Meter (`tisch3d`), `1.2` für den Spielhelfer (`dice3d`).
   * Skaliert Schwerkraft, Impulse und Ruheschwellen automatisch.
   */
  unitSize?: number;
}

let rapierInit: Promise<typeof RAPIER> | null = null;

/** Initialisiert `@dimforge/rapier3d-compat` einmalig und liefert das Modul zurück. */
export function ensureRapier(): Promise<typeof RAPIER> {
  if (!rapierInit) {
    rapierInit = RAPIER.init().then(() => RAPIER);
  }
  return rapierInit;
}

/** Schneller, deterministischer 32-Bit-PRNG (Mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomQuaternion(rng: () => number): Quaternion {
  // Gleichmäßige Verteilung auf SO(3) nach Shoemake.
  const u1 = rng();
  const u2 = rng() * Math.PI * 2;
  const u3 = rng() * Math.PI * 2;
  const s1 = Math.sqrt(1 - u1);
  const s2 = Math.sqrt(u1);
  return new Quaternion(s1 * Math.sin(u2), s1 * Math.cos(u2), s2 * Math.sin(u3), s2 * Math.cos(u3)).normalize();
}

function colliderDescFor(spec: DiceThrowDieSpec): RAPIER.ColliderDesc {
  const c: DieColliderKind = spec.collider ?? {
    kind: 'box',
    half: [spec.size / 2, spec.size / 2, spec.size / 2],
  };
  let desc: RAPIER.ColliderDesc | null = null;
  if (c.kind === 'box') {
    desc = RAPIER.ColliderDesc.cuboid(c.half[0], c.half[1], c.half[2]);
  } else if (c.kind === 'cylinder') {
    desc = RAPIER.ColliderDesc.cylinder(c.halfHeight, c.radius);
  } else if (c.kind === 'ball') {
    desc = RAPIER.ColliderDesc.ball(c.radius);
  } else if (c.kind === 'convexHull') {
    desc = RAPIER.ColliderDesc.convexHull(c.vertices);
  }
  if (!desc) {
    const h = spec.size / 2;
    desc = RAPIER.ColliderDesc.cuboid(h, h, h);
  }
  return desc.setRestitution(0.32).setFriction(0.58).setDensity(1.5);
}

function addStaticCollider(world: RAPIER.World, c: ColliderSpec): void {
  const rbDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(c.position[0], c.position[1], c.position[2]);
  if (c.kind === 'cuboid' && c.yaw) {
    const half = c.yaw / 2;
    rbDesc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
  }
  const rb = world.createRigidBody(rbDesc);
  const colDesc =
    c.kind === 'cuboid'
      ? RAPIER.ColliderDesc.cuboid(c.half[0], c.half[1], c.half[2])
      : RAPIER.ColliderDesc.cylinder(c.halfHeight, c.radius);
  colDesc.setFriction(0.65).setRestitution(0.28);
  world.createCollider(colDesc, rb);
}

function addCupColliders(world: RAPIER.World, cup: DiceCupBounds, floorY: number, scale: number): void {
  const segments = 12;
  const wallT = Math.max(0.004 * scale, cup.radius * 0.12);
  const ringR = cup.radius + wallT / 2;
  const segLen = 2 * cup.radius * Math.tan(Math.PI / segments) + wallT * 0.6;
  const wallY = floorY + cup.height / 2;
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    addStaticCollider(world, {
      kind: 'cuboid',
      id: `cup-wall-${i}`,
      position: [cup.at[0] + Math.sin(a) * ringR, wallY, cup.at[1] + Math.cos(a) * ringR],
      half: [segLen / 2, cup.height / 2, wallT / 2],
      yaw: a,
    });
  }
  // Deckel oben auf dem umgedrehten Becher.
  addStaticCollider(world, {
    kind: 'cylinder',
    id: 'cup-top',
    position: [cup.at[0], floorY + cup.height + wallT / 2, cup.at[1]],
    halfHeight: wallT / 2,
    radius: cup.radius + wallT,
  });
}

function addArenaWalls(world: RAPIER.World, arena: DiceArenaBounds, floorY: number, scale: number): void {
  const wallT = 0.04 * scale;
  const wallH = arena.wallHeight ?? 0.5 * scale;
  const y = floorY + wallH / 2;
  const [cx, cz] = arena.center;
  const walls: ColliderSpec[] = [
    { kind: 'cuboid', id: 'arena-n', position: [cx, y, cz - arena.halfZ - wallT / 2], half: [arena.halfX + wallT, wallH / 2, wallT / 2] },
    { kind: 'cuboid', id: 'arena-s', position: [cx, y, cz + arena.halfZ + wallT / 2], half: [arena.halfX + wallT, wallH / 2, wallT / 2] },
    { kind: 'cuboid', id: 'arena-w', position: [cx - arena.halfX - wallT / 2, y, cz], half: [wallT / 2, wallH / 2, arena.halfZ + wallT] },
    { kind: 'cuboid', id: 'arena-e', position: [cx + arena.halfX + wallT / 2, y, cz], half: [wallT / 2, wallH / 2, arena.halfZ + wallT] },
  ];
  for (const w of walls) addStaticCollider(world, w);
}

interface SingleRunOutcome {
  trajectories: DiceTrajectory[];
  allFlat: boolean;
}

function runOnce(options: SimulateDiceOptions, seed: number): SingleRunOutcome {
  const { dice, floorY = 0, colliders, arena, cup, timeStep = DICE_SIM_STEP, maxSteps = 220 } = options;
  const avgSize = dice.length > 0 ? dice.reduce((s, d) => s + d.size, 0) / dice.length : 0.05;
  const unitSize = options.unitSize ?? avgSize;
  // Skalierungsfaktor gegenüber Meter-Standard (0.05 m = 5 cm Würfel).
  const scale = Math.max(0.2, unitSize / 0.05);
  // Schwerkraft skaliert mit `scale` (bei 1.2-Einheiten-Würfeln = 24× größer, aber sanfter gedämpft,
  // damit die Fallzeit unabhängig vom Maßstab bei ~0.9–1.3 s liegt).
  const gravityY = -9.81 * Math.pow(scale, 0.72);
  const rng = mulberry32(seed);

  const world = new RAPIER.World({ x: 0, y: gravityY, z: 0 });
  world.timestep = timeStep;

  try {
    // 1. Tischplatte (immer als sicherer Boden bei `floorY`).
    const floorThick = 0.08 * scale;
    addStaticCollider(world, {
      kind: 'cuboid',
      id: 'dice-floor',
      position: [0, floorY - floorThick / 2, 0],
      half: [20 * scale, floorThick / 2, 20 * scale],
    });

    // 2. Zusätzliche feste Körper (z. B. Spielbrett, Rand, Schalen).
    if (colliders) {
      for (const c of colliders) addStaticCollider(world, c);
    }
    if (arena) addArenaWalls(world, arena, floorY, scale);
    if (cup) addCupColliders(world, cup, floorY, scale);

    // 3. Würfel-Körper anlegen.
    const bodies: (RAPIER.RigidBody | null)[] = [];
    const stillPositions: Vec3[] = [];
    const stillQuats: Quat4[] = [];

    const dirX = options.throwFrom ? options.throwFrom[0] : (rng() < 0.5 ? -0.75 : 0.75);
    const dirZ = options.throwFrom ? options.throwFrom[1] : 0.66;
    const dirLen = Math.hypot(dirX, dirZ) || 1;
    const fromX = dirX / dirLen;
    const fromZ = dirZ / dirLen;

    let movingIndex = 0;
    const movingCount = dice.filter((d) => !d.still).length;

    for (let i = 0; i < dice.length; i++) {
      const d = dice[i]!;
      if (d.still) {
        const pos: Vec3 = d.position ?? [0, floorY + d.size / 2, 0];
        const q: Quat4 = d.quaternion ?? [0, 0, 0, 1];
        stillPositions.push(pos);
        stillQuats.push(q);
        const rb = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(pos[0], pos[1], pos[2])
            .setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }),
        );
        world.createCollider(colliderDescFor(d), rb);
        bodies.push(null);
        continue;
      }

      stillPositions.push([0, 0, 0]);
      stillQuats.push([0, 0, 0, 1]);

      const startQ = randomQuaternion(rng);
      let sx: number;
      let sy: number;
      let sz: number;
      let vx: number;
      let vy: number;
      let vz: number;

      if (cup) {
        // Im Becher: leicht gestapelt / versetzt, damit keine Anfangs-Durchdringung entsteht.
        const angle = (movingIndex / Math.max(1, movingCount)) * Math.PI * 2 + rng() * 0.8;
        const r = Math.min(cup.radius * 0.34, d.size * 0.52);
        sx = cup.at[0] + Math.cos(angle) * r;
        sz = cup.at[1] + Math.sin(angle) * r;
        sy = floorY + d.size * 0.85 + movingIndex * d.size * 1.15;
        vx = (rng() - 0.5) * 0.55 * scale;
        vy = -0.15 * scale;
        vz = (rng() - 0.5) * 0.55 * scale;
      } else {
        const target = d.targetSpot ?? (arena ? [arena.center[0], floorY, arena.center[1]] : [0, floorY, 0]);
        const lateral = (movingIndex - (movingCount - 1) / 2) * d.size * 1.45;
        // Senkrechte zu `from` für seitliche Auffächerung.
        const perpX = -fromZ;
        const perpZ = fromX;
        const throwDist = arena
          ? Math.min(Math.max(arena.halfX, arena.halfZ) * 0.72, d.size * 4.5)
          : d.size * 4.2;
        sx = target[0] + fromX * throwDist + perpX * lateral + (rng() - 0.5) * d.size * 0.3;
        sz = target[2] + fromZ * throwDist + perpZ * lateral + (rng() - 0.5) * d.size * 0.3;
        // Falls Arena gesetzt: Startpunkt sicher innerhalb der Arena halten.
        if (arena) {
          const margin = d.size * 0.75;
          sx = Math.max(arena.center[0] - arena.halfX + margin, Math.min(arena.center[0] + arena.halfX - margin, sx));
          sz = Math.max(arena.center[1] - arena.halfZ + margin, Math.min(arena.center[1] + arena.halfZ - margin, sz));
        }
        sy = floorY + d.size * (2.4 + rng() * 0.9) + movingIndex * d.size * 0.35;
        const speed = (0.75 + rng() * 0.35) * Math.pow(scale, 0.75);
        vx = -fromX * speed + (rng() - 0.5) * 0.25 * Math.pow(scale, 0.75);
        vz = -fromZ * speed + (rng() - 0.5) * 0.25 * Math.pow(scale, 0.75);
        vy = -(0.1 + rng() * 0.2) * Math.pow(scale, 0.75);
      }

      const rb = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(sx, sy, sz)
          .setRotation({ x: startQ.x, y: startQ.y, z: startQ.z, w: startQ.w })
          .setLinearDamping(0.35)
          .setAngularDamping(0.45)
          .setCcdEnabled(true),
      );
      rb.setLinvel({ x: vx, y: vy, z: vz }, true);
      rb.setAngvel(
        {
          x: (rng() - 0.5) * 26,
          y: (rng() - 0.5) * 26,
          z: (rng() - 0.5) * 26,
        },
        true,
      );
      world.createCollider(colliderDescFor(d), rb);
      bodies.push(rb);
      movingIndex++;
    }

    // 4. Simulation schrittweise aufzeichnen.
    const posRec: number[][] = dice.map(() => []);
    const quatRec: number[][] = dice.map(() => []);

    const recordFrame = () => {
      for (let i = 0; i < dice.length; i++) {
        const rb = bodies[i];
        if (!rb) continue;
        const p = rb.translation();
        const r = rb.rotation();
        posRec[i]!.push(p.x, p.y, p.z);
        quatRec[i]!.push(r.x, r.y, r.z, r.w);
      }
    };

    recordFrame();

    const linThreshSq = Math.pow(0.025 * Math.pow(scale, 0.72), 2);
    const angThreshSq = 0.08 * 0.08;
    const REST_STEPS = 8;
    let restStreak = 0;

    for (let step = 0; step < maxSteps; step++) {
      world.step();
      recordFrame();
      if (step < 14) continue;
      let allCalm = true;
      for (const rb of bodies) {
        if (!rb) continue;
        const v = rb.linvel();
        const w = rb.angvel();
        const vSq = v.x * v.x + v.y * v.y + v.z * v.z;
        const wSq = w.x * w.x + w.y * w.y + w.z * w.z;
        if (vSq > linThreshSq || wSq > angThreshSq) {
          allCalm = false;
          break;
        }
      }
      if (allCalm) {
        restStreak++;
        if (restStreak >= REST_STEPS) break;
      } else {
        restStreak = 0;
      }
    }

    // 5. Sollwert-Remap je Würfel anwenden und kompakte Float32Arrays erzeugen.
    const trajectories: DiceTrajectory[] = [];
    let allFlat = true;
    const tmpQ = new Quaternion();
    const endQ = new Quaternion();

    for (let i = 0; i < dice.length; i++) {
      const d = dice[i]!;
      if (d.still) {
        const p = stillPositions[i]!;
        const q = stillQuats[i]!;
        trajectories.push({
          dt: timeStep,
          delay: 0,
          duration: 0,
          positions: new Float32Array(p),
          quaternions: new Float32Array(q),
          count: 1,
          endPosition: p,
          endQuaternion: q,
          still: true,
        });
        continue;
      }

      const rawPos = posRec[i]!;
      const rawQuat = quatRec[i]!;
      const count = rawPos.length / 3;
      const lastQOff = (count - 1) * 4;
      endQ.set(rawQuat[lastQOff]!, rawQuat[lastQOff + 1]!, rawQuat[lastQOff + 2]!, rawQuat[lastQOff + 3]!).normalize();

      const targets = d.targets ?? W6_TARGETS;
      const top = findTopFace(endQ, targets);
      if (top.dot < 0.96) allFlat = false;

      const remapQ = remapDieQuaternion(endQ, targets, d.value, Math.floor(rng() * 12));

      const positions = new Float32Array(rawPos);
      const quaternions = new Float32Array(count * 4);
      for (let f = 0; f < count; f++) {
        const o = f * 4;
        tmpQ.set(rawQuat[o]!, rawQuat[o + 1]!, rawQuat[o + 2]!, rawQuat[o + 3]!).normalize().multiply(remapQ);
        quaternions[o] = tmpQ.x;
        quaternions[o + 1] = tmpQ.y;
        quaternions[o + 2] = tmpQ.z;
        quaternions[o + 3] = tmpQ.w;
      }

      // Falls am allerletzten Frame eine winzige Restneigung (z. B. < 4°) übrig ist,
      // bleibt sie bei dot >= 0.96 unsichtbar; bei einem harten Sonderfall (alle Retries schief)
      // richten wir die letzten 6 Frames sanft auf die exakte Ebene aus.
      const lastPOff = (count - 1) * 3;
      const endPos: Vec3 = [positions[lastPOff]!, positions[lastPOff + 1]!, positions[lastPOff + 2]!];
      const finalQ: Quat4 = [quaternions[lastQOff]!, quaternions[lastQOff + 1]!, quaternions[lastQOff + 2]!, quaternions[lastQOff + 3]!];

      trajectories.push({
        dt: timeStep,
        delay: (d.delayMs ?? 0) / 1000,
        duration: Math.max(0, count - 1) * timeStep,
        positions,
        quaternions,
        count,
        endPosition: endPos,
        endQuaternion: finalQ,
        still: false,
      });
    }

    return { trajectories, allFlat };
  } finally {
    world.free();
  }
}

/**
 * Richtet einen nach allen Versuchen noch leicht gekippten Würfel in den letzten Frames sanft auf eine
 * flache Ruhelage mit dem Sollwert aus, sodass das Ergebnis in 100 % der Fälle eindeutig oben liegt.
 */
function settleSlightlyTilted(traj: DiceTrajectory, d: DiceThrowDieSpec): void {
  if (traj.still || traj.count < 2) return;
  const targets = d.targets ?? W6_TARGETS;
  const desiredList = targets[d.value];
  if (!desiredList || desiredList.length === 0) return;

  const endQ = new Quaternion(traj.endQuaternion[0], traj.endQuaternion[1], traj.endQuaternion[2], traj.endQuaternion[3]).normalize();
  const top = findTopFace(endQ, targets);
  if (top.value === d.value && top.dot >= 0.96) return;

  // Kleinste Drehung, die die Zielnormale senkrecht nach +Y aufrichtet.
  const target = desiredList[0]!;
  const worldDir = new Vector3(target.dir[0], target.dir[1], target.dir[2]).normalize().applyQuaternion(endQ);
  const corr = new Quaternion().setFromUnitVectors(worldDir, new Vector3(0, 1, 0));
  const flatQ = corr.multiply(endQ).normalize();

  const blendFrames = Math.min(8, traj.count - 1);
  const startIdx = traj.count - 1 - blendFrames;
  const q = new Quaternion();
  for (let i = 1; i <= blendFrames; i++) {
    const idx = startIdx + i;
    const o = idx * 4;
    q.set(traj.quaternions[o]!, traj.quaternions[o + 1]!, traj.quaternions[o + 2]!, traj.quaternions[o + 3]!).slerp(flatQ, i / blendFrames);
    traj.quaternions[o] = q.x;
    traj.quaternions[o + 1] = q.y;
    traj.quaternions[o + 2] = q.z;
    traj.quaternions[o + 3] = q.w;
  }
  traj.endQuaternion = [flatQ.x, flatQ.y, flatQ.z, flatQ.w];
}

/**
 * Berechnet einen kompletten physikalischen Wurf für `options.dice` voraus.
 * Alle geworfenen Würfel landen garantiert auf ihrem festgelegten `value`.
 */
export async function simulateDiceThrow(options: SimulateDiceOptions): Promise<DiceSimulationResult> {
  await ensureRapier();
  const t0 = performance.now();
  const baseSeed = options.seed ?? Math.floor(Math.random() * 0x7fffffff);

  let outcome = runOnce(options, baseSeed);
  // Bis zu 2 Wiederholungen, falls ein Würfel ungünstig auf einer Kante oder an einem anderen klemmt.
  for (let retry = 1; !outcome.allFlat && retry <= 2; retry++) {
    outcome = runOnce(options, (baseSeed + retry * 1013) >>> 0);
  }
  if (!outcome.allFlat) {
    for (let i = 0; i < options.dice.length; i++) {
      settleSlightlyTilted(outcome.trajectories[i]!, options.dice[i]!);
    }
  }

  return {
    trajectories: outcome.trajectories,
    computeMs: performance.now() - t0,
  };
}

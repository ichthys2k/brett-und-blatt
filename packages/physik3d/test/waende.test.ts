import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIXED_STEP,
  characterConfigFor,
  createCharacterMotionState,
  stepCharacterVelocity,
  wallContactFromNormal,
  type CharacterEnvironment,
  type CharacterMotionState,
  type WallContact,
  type WallTags,
  type WorldStaticColliderSpec,
} from '../src/characterLight';
import { stepOnFlatGround, type ReplayInput } from '../src/replayLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

/*
 * Wand-Mechaniken des Bewegungskerns (#1761 M2): Wandrutschen, Wandsprung (Steuersperre, Wand-Coyote,
 * Sprungpuffer, Ketten) und Wandlauf (Zeitbudget). Mathe über den festen Schritt, dazu Rapier-Läufe.
 */

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const CFG = characterConfigFor('precise');
const WALL_X_PLUS: WallContact = { normal: [1, 0, 0] }; // Wand links der Figur, Normale zeigt nach +x
const NEUTRAL: ReplayInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

/** Figur in der Luft in 100 m Höhe (keine Bodenebene in Reichweite). */
const air = (vel: [number, number, number] = [0, 0, 0]): CharacterMotionState => ({
  ...createCharacterMotionState([0, 100, 0]),
  vel,
});

/** Ein Schritt in der Luft mit festem Wandkontakt (oder ohne). */
const step = (s: CharacterMotionState, input: Partial<ReplayInput>, wall: WallContact | null) =>
  stepOnFlatGround(s, { ...NEUTRAL, ...input }, CFG, -1000, { wall } as CharacterEnvironment);

describe('Wände: Kontaktnormale', () => {
  it('nur fast senkrechte Flächen sind Wände', () => {
    expect(wallContactFromNormal([1, 0, 0])?.normal).toEqual([1, 0, 0]);
    expect(wallContactFromNormal([0.7, 0.2, 0.7])?.normal[1]).toBe(0);
    expect(wallContactFromNormal([0, 1, 0])).toBeNull();
    expect(wallContactFromNormal([0.6, 0.35, 0])).toBeNull();
    expect(wallContactFromNormal([1, 0, 0], { run: true, noJump: true })).toMatchObject({ run: true, noJump: true });
  });
});

describe('Wände: Rutschen', () => {
  it('Fallgeschwindigkeit an der Wand ist auf 35 % von maxFallSpeed gedeckelt (nur gegen die Wand gesteuert)', () => {
    const cap = CFG.maxFallSpeed * CFG.wallSlideFactor;
    let s = air([0, -20, 0]);
    for (let i = 0; i < 20; i += 1) s = step(s, { moveX: -1 }, WALL_X_PLUS);
    expect(s.vel[1]).toBeCloseTo(-cap, 6);
    expect(s.wall?.mode).toBe('slide');

    // ohne Steuern gegen die Wand: freier Fall bis maxFallSpeed
    let frei = air([0, -20, 0]);
    for (let i = 0; i < 20; i += 1) frei = step(frei, { moveX: 0 }, WALL_X_PLUS);
    expect(frei.vel[1]).toBeLessThan(-cap - 1);
    expect(frei.wall?.mode).toBe('none');
    // von der Wand weg gesteuert: ebenfalls kein Rutschen
    let weg = air([0, -20, 0]);
    for (let i = 0; i < 20; i += 1) weg = step(weg, { moveX: 1 }, WALL_X_PLUS);
    expect(weg.vel[1]).toBeLessThan(-cap - 1);
  });

  it('Aufwärts gedeckelt wird nichts: das Rutschen wirkt nur beim Fallen', () => {
    let s = air([0, 5, 0]);
    s = step(s, { moveX: -1, jumpHeld: true }, WALL_X_PLUS);
    expect(s.vel[1]).toBeGreaterThan(4);
    expect(s.wall?.mode).toBe('none');
  });

  it('an einer noWallJump-Wand wird nicht gerutscht', () => {
    let s = air([0, -20, 0]);
    for (let i = 0; i < 20; i += 1) s = step(s, { moveX: -1 }, { normal: [1, 0, 0], noJump: true });
    expect(s.vel[1]).toBeLessThan(-CFG.maxFallSpeed * CFG.wallSlideFactor - 1);
    expect(s.wall?.mode).toBe('none');
  });
});

describe('Wände: Wandsprung', () => {
  it('stößt entlang der Wandnormale ab und gibt den Aufwärtsimpuls', () => {
    let s = air([0, -3, 0]);
    s = step(s, { moveX: -1 }, WALL_X_PLUS);
    const r = stepCharacterVelocity(s, { ...NEUTRAL, moveX: -1, jumpHeld: true, jumpPressed: true }, FIXED_STEP, CFG, { wall: WALL_X_PLUS });
    expect(r.wallJumped).toBe(true);
    expect(r.state.vel[0]).toBeCloseTo(CFG.wallJumpSpeed, 6);
    expect(r.state.vel[2]).toBeCloseTo(0, 6);
    // Aufwärtsimpuls minus ein Schritt Schwerkraft
    expect(r.state.vel[1]).toBeCloseTo(CFG.wallJumpUpSpeed - CFG.gravity * FIXED_STEP, 6);
    expect(r.state.wall?.lockMs).toBe(CFG.wallJumpLockMs);
  });

  it('Schräge Wand: Abstoß folgt der Normale', () => {
    const n = wallContactFromNormal([0.6, 0, -0.8])!;
    let s = air([0, -3, 0]);
    s = step(s, {}, n);
    const r = stepCharacterVelocity(s, { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, FIXED_STEP, CFG, { wall: n });
    expect(r.state.vel[0]).toBeCloseTo(0.6 * CFG.wallJumpSpeed, 6);
    expect(r.state.vel[2]).toBeCloseTo(-0.8 * CFG.wallJumpSpeed, 6);
  });

  it('Steuersperre (~150 ms): Gegensteuern ändert den Abstoß erst danach', () => {
    let s = air([0, -3, 0]);
    s = step(s, { moveX: -1 }, WALL_X_PLUS);
    s = step(s, { moveX: -1, jumpHeld: true, jumpPressed: true }, WALL_X_PLUS);
    const vx0 = s.vel[0];
    expect(vx0).toBeGreaterThan(6);
    // Während der Sperre bleibt die Geschwindigkeit trotz Gegensteuern (keine Wand mehr).
    let lockSteps = 0;
    while (s.wall!.lockMs > 0 && lockSteps < 30) {
      s = step(s, { moveX: -1, jumpHeld: true }, null);
      lockSteps += 1;
      if (s.wall!.lockMs > 0) expect(s.vel[0]).toBeCloseTo(vx0, 6);
    }
    expect(lockSteps).toBeGreaterThanOrEqual(8);
    expect(lockSteps).toBeLessThanOrEqual(10);
    // Danach lenkt die Eingabe wieder (Luftbeschleunigung 18 m/s²).
    const nach = step(s, { moveX: -1, jumpHeld: true }, null);
    expect(nach.vel[0]).toBeLessThan(s.vel[0] - 0.2);
  });

  it('Wand-Coyote: ~100 ms nach dem Kontakt geht der Wandsprung noch, danach nicht', () => {
    const versuch = (luftSchritte: number) => {
      let s = air([0, -3, 0]);
      s = step(s, { moveX: -1 }, WALL_X_PLUS);
      for (let i = 0; i < luftSchritte; i += 1) s = step(s, {}, null);
      return stepCharacterVelocity(s, { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, FIXED_STEP, CFG, {}).wallJumped;
    };
    expect(versuch(0)).toBe(true);
    expect(versuch(4)).toBe(true); // 4 × 16,7 ms = 67 ms
    expect(versuch(6)).toBe(false); // ≥ 100 ms nach dem Kontakt: vorbei
    expect(versuch(7)).toBe(false);
    expect(versuch(12)).toBe(false);
  });

  it('Wand-Sprungpuffer: früh gedrückter Sprung löst beim Wandkontakt aus', () => {
    let s = air([0, -3, 0]);
    s = step(s, { jumpHeld: true, jumpPressed: true }, null); // noch keine Wand: Sprung wird gepuffert
    expect(s.jumpBufferMs).toBeGreaterThan(0);
    s = step(s, { jumpHeld: true }, null);
    const r = stepCharacterVelocity(s, { ...NEUTRAL, jumpHeld: true }, FIXED_STEP, CFG, { wall: WALL_X_PLUS });
    expect(r.wallJumped).toBe(true);
    // zu früh (Puffer 120 ms abgelaufen): kein Sprung
    let alt = air([0, -3, 0]);
    alt = step(alt, { jumpHeld: true, jumpPressed: true }, null);
    for (let i = 0; i < 9; i += 1) alt = step(alt, { jumpHeld: true }, null);
    expect(stepCharacterVelocity(alt, { ...NEUTRAL, jumpHeld: true }, FIXED_STEP, CFG, { wall: WALL_X_PLUS }).wallJumped).toBe(false);
  });

  it('nach dem Wandsprung gibt es keinen zweiten Sprung ohne neuen Kontakt', () => {
    let s = air([0, -3, 0]);
    s = step(s, {}, WALL_X_PLUS);
    s = step(s, { jumpPressed: true, jumpHeld: true }, WALL_X_PLUS);
    const r = stepCharacterVelocity(s, { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, FIXED_STEP, CFG, {});
    expect(r.wallJumped).toBe(false);
  });

  it('an einer noWallJump-Wand passiert beim Sprungdruck nichts', () => {
    let s = air([0, -3, 0]);
    const wall: WallContact = { normal: [1, 0, 0], noJump: true };
    s = step(s, { moveX: -1 }, wall);
    const r = stepCharacterVelocity(s, { ...NEUTRAL, moveX: -1, jumpPressed: true, jumpHeld: true }, FIXED_STEP, CFG, { wall });
    expect(r.wallJumped).toBe(false);
    expect(r.state.vel[0]).toBeLessThan(0.5);
    expect(r.state.vel[1]).toBeLessThan(0);
  });

  it('Boden-Sprung hat Vorrang vor dem Wandsprung', () => {
    const s: CharacterMotionState = { ...createCharacterMotionState([0, 0, 0]), grounded: true, coyoteMs: CFG.coyoteTimeMs };
    const r = stepCharacterVelocity(s, { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, FIXED_STEP, CFG, { wall: WALL_X_PLUS });
    expect(r.jumped).toBe(true);
    expect(r.wallJumped).toBe(false);
  });
});

describe('Wände: Wandlauf', () => {
  const RUN_WALL: WallContact = { normal: [1, 0, 0], run: true };

  /** Läuft gegen die Wand, bis das Budget verbraucht ist; liefert Schritte im Modus `run` und Höhengewinn. */
  function lauf(wall: WallContact | null) {
    let s = air([0, 4, 0]);
    s = { ...s, pos: [0, 0, 0] };
    let runSteps = 0;
    let maxY = 0;
    for (let i = 0; i < 200; i += 1) {
      s = step(s, { moveX: -1, moveZ: 1, jumpHeld: true }, wall);
      if (s.wall?.mode === 'run') runSteps += 1;
      maxY = Math.max(maxY, s.pos[1]);
    }
    return { s, runSteps, maxY };
  }

  it('läuft rund 1,2 s an der Wand hoch, dann ist das Budget leer und die Figur rutscht', () => {
    const r = lauf(RUN_WALL);
    expect(r.runSteps).toBeGreaterThanOrEqual(70);
    expect(r.runSteps).toBeLessThanOrEqual(73);
    expect(r.s.wall?.runMs).toBe(0);
    expect(r.s.wall?.mode).toBe('slide');
    // gemessen (Start mit 4 m/s nach oben): ≈ 2,7 m Höhe, ohne Wandlauf nur ≈ 0,3 m
    expect(r.maxY).toBeGreaterThan(2.4);
    expect(r.s.vel[1]).toBeCloseTo(-CFG.maxFallSpeed * CFG.wallSlideFactor, 6);
  });

  it('ohne Tag wallRun gibt es keinen Wandlauf', () => {
    const r = lauf({ normal: [1, 0, 0] });
    expect(r.runSteps).toBe(0);
    expect(r.maxY).toBeLessThan(1);
  });

  it('Kontakt-Assist: leichter Druck gegen die Wand, Bewegung entlang der Wand bleibt', () => {
    let s = air([0, 0, 3]);
    for (let i = 0; i < 10; i += 1) s = step(s, { moveX: -1, moveZ: 1 }, RUN_WALL);
    expect(s.vel[0]).toBeLessThanOrEqual(-CFG.wallRunStickSpeed + 1e-6);
    expect(s.vel[2]).toBeGreaterThan(2.5);
  });

  it('das Budget füllt sich erst am Boden wieder', () => {
    let s = lauf(RUN_WALL).s;
    expect(s.wall?.runMs).toBe(0);
    s = { ...s, grounded: true };
    const r = stepCharacterVelocity(s, NEUTRAL, FIXED_STEP, CFG, {});
    expect(r.state.wall?.runMs).toBe(CFG.wallRunBudgetMs);
  });

  it('Wandsprung vom Wandlauf ist möglich', () => {
    let s = air([0, 4, 0]);
    for (let i = 0; i < 10; i += 1) s = step(s, { moveX: -1, jumpHeld: true }, RUN_WALL);
    const r = stepCharacterVelocity(s, { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, FIXED_STEP, CFG, { wall: RUN_WALL });
    expect(r.wallJumped).toBe(true);
  });
});

describe('Wände: Wiederholbarkeit', () => {
  it('dieselbe Eingabefolge mit Wandkontakt ergibt exakt denselben Zustand', () => {
    const lauf = () => {
      let s = air([0, 4, 0]);
      for (let i = 0; i < 150; i += 1) {
        s = step(s, { moveX: i % 40 < 30 ? -1 : 1, jumpHeld: true, jumpPressed: i % 25 === 0 }, i % 3 === 0 ? null : { normal: [1, 0, 0], run: true });
      }
      return s;
    };
    expect(lauf()).toEqual(lauf());
  });
});

/* ---- Rapier ---- */

const WALL_H = 40;
const wand = (id: string, x: number, tags?: WallTags): WorldStaticColliderSpec => ({
  kind: 'cuboid',
  id,
  position: [x, WALL_H / 2, 0],
  half: [0.5, WALL_H / 2, 30],
  ...(tags ? { wall: tags } : {}),
});
const boden: WorldStaticColliderSpec = { kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [10, 0.5, 30] };

/** Eine Kette zwischen zwei parallelen Wänden im Abstand 2,5 m (Innenflächen bei x = ±1,25). */
async function kette(tags: { run?: boolean; noJump?: boolean } | undefined, steps = 420) {
  const sim = await WorldPhysicsSimulation.create({
    spawn: [-0.6, 0.05, 0],
    colliders: [boden, wand('wand-links', -1.75, tags), wand('wand-rechts', 1.75, tags)],
  });
  const sprungHoehen: number[] = [];
  let letzteNormaleX = -1; // erste Wand: links (Figur steuert nach -x)
  let maxY = 0;
  let prevLock = 0;
  for (let i = 0; i < steps; i += 1) {
    const st = sim.getState();
    const w = st.wall;
    const imKontakt = !st.grounded && !!w && w.coyoteMs > 0 && !w.noJump && w.lockMs === 0;
    if (w && w.coyoteMs > 0) letzteNormaleX = Math.sign(w.normal[0]) || letzteNormaleX;
    // Nach Wandkontakt zur Gegenseite steuern, am Boden zunächst zur linken Wand.
    const moveX = st.grounded ? -1 : -letzteNormaleX;
    const press = st.grounded ? i === 5 : imKontakt;
    const next = sim.step({ moveX, moveZ: 0, jumpHeld: true, jumpPressed: press }, FIXED_STEP).state;
    if (next.wall && next.wall.lockMs > prevLock && next.wall.lockMs === CFG.wallJumpLockMs) sprungHoehen.push(next.pos[1]);
    prevLock = next.wall?.lockMs ?? 0;
    maxY = Math.max(maxY, next.pos[1]);
  }
  sim.dispose();
  return { sprungHoehen, maxY };
}

describe('Wände in Rapier', () => {
  it('Wandsprung-Kette zwischen zwei Wänden (2,5 m) steigt über mindestens 3 Sprünge', async () => {
    const r = await kette(undefined);
    // eslint-disable-next-line no-console
    console.log('Kette: Sprunghöhen', r.sprungHoehen.map((h) => h.toFixed(2)).join(' '), 'max', r.maxY.toFixed(2));
    expect(r.sprungHoehen.length).toBeGreaterThanOrEqual(3);
    expect(r.sprungHoehen[2]!).toBeGreaterThan(r.sprungHoehen[0]! + 1);
    for (let i = 1; i < 4; i += 1) expect(r.sprungHoehen[i]!).toBeGreaterThan(r.sprungHoehen[i - 1]!);
    expect(r.maxY).toBeGreaterThan(5);
  });

  it('an noWallJump-Wänden bleibt es bei einem gewöhnlichen Sprung', async () => {
    const r = await kette({ noJump: true });
    expect(r.sprungHoehen.length).toBe(0);
    expect(r.maxY).toBeLessThan(2.2);
  });

  it('Wandlauf nur an Wänden mit Tag: Höhengewinn und Dauer gemessen', async () => {
    const messen = async (tags: { run?: boolean } | undefined) => {
      const sim = await WorldPhysicsSimulation.create({
        spawn: [0, 0.05, -8],
        colliders: [boden, wand('lauf-wand', -1.75, tags)],
      });
      let runSteps = 0;
      let maxY = 0;
      let z0 = 0;
      let z1 = 0;
      for (let i = 0; i < 200; i += 1) {
        const st = sim.getState();
        const press = i === 30 && st.grounded;
        // Anlauf entlang der Wand (+z), dann Sprung gegen die Wand.
        const moveX = i >= 30 ? -1 : 0;
        const s = sim.step({ moveX, moveZ: 1, jumpHeld: i >= 30, jumpPressed: press }, FIXED_STEP).state;
        if (s.wall?.mode === 'run') {
          if (runSteps === 0) z0 = s.pos[2];
          runSteps += 1;
          z1 = s.pos[2];
        }
        maxY = Math.max(maxY, s.pos[1]);
      }
      sim.dispose();
      return { runSteps, maxY, laenge: z1 - z0 };
    };
    const mit = await messen({ run: true });
    const ohne = await messen(undefined);
    // eslint-disable-next-line no-console
    console.log('Wandlauf: Schritte', mit.runSteps, 'Höhe', mit.maxY.toFixed(2), 'Länge', mit.laenge.toFixed(2), '| ohne Tag', ohne.runSteps, ohne.maxY.toFixed(2));
    expect(mit.runSteps).toBeGreaterThan(40);
    expect(mit.runSteps).toBeLessThanOrEqual(73);
    expect(mit.maxY).toBeGreaterThan(ohne.maxY + 1);
    expect(ohne.runSteps).toBe(0);
  });

  it('Wandrutschen in Rapier: Fallgeschwindigkeit bleibt unter dem Deckel', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [-0.6, 20, 0], colliders: [boden, wand('w', -1.75)] });
    let minVy = 0;
    for (let i = 0; i < 90; i += 1) {
      const s = sim.step({ moveX: -1, moveZ: 0, jumpHeld: false, jumpPressed: false }, FIXED_STEP).state;
      if (i > 20) minVy = Math.min(minVy, s.vel[1]);
    }
    sim.dispose();
    expect(minVy).toBeGreaterThanOrEqual(-CFG.maxFallSpeed * CFG.wallSlideFactor - 1e-6);
    expect(minVy).toBeLessThan(-5);
  });

  it('Rapier-Läufe mit Wänden sind wiederholbar', async () => {
    const a = await kette(undefined, 200);
    const b = await kette(undefined, 200);
    expect(a).toEqual(b);
  });
});

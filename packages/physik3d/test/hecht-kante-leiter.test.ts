import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIXED_STEP,
  characterConfigFor,
  createCharacterMotionState,
  isDiving,
  isOnLedge,
  mantlePosition,
  type CharacterEnvironment,
  type CharacterMotionState,
  type LadderContact,
  type LedgeContact,
  type WorldSensorSpec,
  type WorldStaticColliderSpec,
} from '../src/characterLight';
import { diveScript, replayInputs, stepOnFlatGround, type ReplayInput } from '../src/replayLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

/*
 * Hecht, Kante und Leiter des Bewegungskerns (#1762 M3): Mathe über den festen Schritt (Replay-Hilfen,
 * ohne Rapier) und echte Rapier-Läufe (Kante erreichbar, die sonst zu hoch wäre; Leiter hinaufklettern; noLedge).
 */

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const CFG = characterConfigFor('precise');
const NEUTRAL: ReplayInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

/* ---------------- Hecht ---------------- */

describe('Hecht: Weite, Dauer, Abklingzeit', () => {
  /** Strecke zwischen Beginn des Hechts und der ersten Landung (Boden-Hecht, vorwärts gehalten). */
  function groundDive(sprint: boolean) {
    const start = 40;
    const r = replayInputs(diveScript({ idle: start, total: 160, moveZ: 1, sprint }), {});
    let land = -1;
    r.trail.forEach((s, i) => {
      if (land < 0 && i > start + 2 && s.grounded) land = i;
    });
    return { r, start, land, dist: r.trail[land]!.pos[2] - r.trail[start - 1]!.pos[2] };
  }

  it('Boden-Hecht: ≈ 3,5 m in 20 Schritten, unabhängig vom Anlauftempo', () => {
    const walk = groundDive(false);
    const run = groundDive(true);
    expect(walk.dist).toBeGreaterThan(3.3);
    expect(walk.dist).toBeLessThan(3.7);
    expect(walk.land - walk.start).toBe(20);
    expect(run.dist).toBeCloseTo(walk.dist, 2);
    // flacher Hechtsprung: höchstens ≈ 0,4 m hoch
    expect(walk.r.maxHeight).toBeLessThan(0.45);
  });

  it('Hechtphase: 250 ms (15 Schritte) mit festem Tempo, danach Erholung und Abklingzeit', () => {
    const { r, start } = groundDive(false);
    const active = r.trail.map((s, i) => (i >= start && isDiving(s) ? i : -1)).filter((i) => i >= 0);
    expect(active).toHaveLength(15);
    expect(active[0]).toBe(start);
    // In der Hechtphase hält das Tempo 10 m/s (nur die Richtung zählt).
    for (const i of active) expect(Math.hypot(r.trail[i]!.vel[0], r.trail[i]!.vel[2])).toBeCloseTo(CFG.diveSpeed, 6);
    expect(r.trail[start + 15]!.dive!.recoverMs).toBeGreaterThan(0);
    expect(r.trail[start]!.dive!.cooldownMs).toBeCloseTo(CFG.diveCooldownMs, 6);
  });

  it('Luft-Hecht verlängert den Sprung deutlich (Sprint-Sprung ≈ 4,9 m, mit Hecht ≈ 6,5 m)', () => {
    const jumpDist = (dive: boolean, sprint: boolean) => {
      const inputs = diveScript({ idle: dive ? 52 : 9999, total: 220, moveZ: 1, sprint, jumpAt: 40 });
      const r = replayInputs(inputs, {});
      let land = -1;
      r.trail.forEach((s, i) => {
        if (land < 0 && i > 44 && s.grounded) land = i;
      });
      return r.trail[land]!.pos[2] - r.trail[39]!.pos[2];
    };
    expect(jumpDist(false, true)).toBeCloseTo(4.875, 2);
    expect(jumpDist(true, false)).toBeGreaterThan(5.8);
    expect(jumpDist(true, true)).toBeGreaterThan(6.3);
    expect(jumpDist(true, true)).toBeGreaterThan(jumpDist(false, true) + 1.4);
  });

  it('Abklingzeit 0,6 s: ein zweiter Druck davor wirkt nicht, danach wieder', () => {
    const count = (presses: number[]) => {
      const inputs: ReplayInput[] = Array.from({ length: 120 }, (_, i) => ({ ...NEUTRAL, moveZ: 1, actionPressed: presses.includes(i) }));
      const r = replayInputs(inputs, {});
      let starts = 0;
      let prevActive = false;
      for (const s of r.trail) {
        if (isDiving(s) && !prevActive) starts += 1;
        prevActive = isDiving(s);
      }
      return starts;
    };
    expect(count([10])).toBe(1);
    expect(count([10, 30])).toBe(1); // 20 Schritte = 0,33 s: noch in der Abklingzeit
    expect(count([10, 45])).toBe(1); // 35 Schritte = 0,58 s: noch gesperrt
    expect(count([10, 47])).toBe(2); // 37 Schritte = 0,62 s: wieder frei
  });

  it('Erholung: nach der Hechtphase lenkt die Steuerung nur eingeschränkt', () => {
    // Boden-Hecht vorwärts, dann sofort voll zurück gesteuert: mit Erholung bremst die Figur später als ohne Hecht.
    const start = 10;
    const inputs = diveScript({ idle: start, total: 60, moveZ: 1 }).map((inp, i) => (i >= start + 15 ? { ...inp, moveZ: -1 } : inp));
    const r = replayInputs(inputs, {});
    const vzAtEnd = r.trail[start + 15]!.vel[2];
    const vzAfter5 = r.trail[start + 20]!.vel[2];
    // Ohne Einschränkung: airAccel 18 m/s² × 5 Schritte = 1,5 m/s; mit 25 % nur ≈ 0,4 m/s
    expect(vzAtEnd - vzAfter5).toBeLessThan(0.6);
    expect(vzAtEnd - vzAfter5).toBeGreaterThan(0);
  });

  it('wiederholbar: dieselbe Folge ergibt denselben Zustand', () => {
    const lauf = () => replayInputs(diveScript({ idle: 52, total: 200, moveZ: 1, sprint: true, jumpAt: 40 }), {}).final;
    expect(lauf()).toEqual(lauf());
  });

  it('Hecht ohne Richtung (Stand) geht in die zuletzt gelaufene Richtung', () => {
    const inputs: ReplayInput[] = [
      ...Array.from({ length: 20 }, () => ({ ...NEUTRAL, moveX: -1 })),
      ...Array.from({ length: 40 }, (_, i) => ({ ...NEUTRAL, actionPressed: i === 0 })),
    ];
    const r = replayInputs(inputs, {});
    expect(r.trail[22]!.vel[0]).toBeCloseTo(-CFG.diveSpeed, 6);
    expect(r.trail[22]!.vel[2]).toBeCloseTo(0, 6);
  });
});

/* ---------------- Kante (Mathe) ---------------- */

/** Wand bei x = 1 (Normale zeigt nach -x zur Figur), Oberseite in 2,2 m, Kapselachse 0,34 m vor der Wand. */
const LEDGE: LedgeContact = { normal: [-1, 0, 0], top: 2.2, dist: 0.34 };
const fall = (y: number, vy = -1): CharacterMotionState => ({ ...createCharacterMotionState([0, y, 0]), vel: [0, vy, 0] });
const withLedge = (ledge: LedgeContact | null): CharacterEnvironment => ({ ledge });
const stepL = (s: CharacterMotionState, input: Partial<ReplayInput>, ledge: LedgeContact | null = LEDGE) =>
  stepOnFlatGround(s, { ...NEUTRAL, ...input }, CFG, -1000, withLedge(ledge));

describe('Kante: Greifen, Hängen, Hochziehen', () => {
  it('greift fallend im Höhenfenster 0,4 bis 1,3 m über den Füßen', () => {
    expect(stepL(fall(1.0), {}).ledge?.mode).toBe('hang'); // Kante 1,2 m über den Füßen
    expect(stepL(fall(1.8), {}).ledge?.mode).toBe('hang'); // 0,4 m
    expect(stepL(fall(0.85), {}).ledge?.mode).toBe('none'); // 1,35 m: außer Reichweite
    expect(stepL(fall(1.9), {}).ledge?.mode).toBe('none'); // 0,3 m: schon zu tief für die Hüfte
    expect(stepL(fall(1.2), {}, null).ledge?.mode).toBe('none');
  });

  it('greift nicht beim Aufsteigen und nicht, wenn von der Wand weg gesteuert wird', () => {
    expect(stepL(fall(1.2, 5), {}).ledge?.mode).toBe('none');
    expect(stepL(fall(1.2), { moveX: -1 }).ledge?.mode).toBe('none'); // Normale -x: von der Wand weg
    expect(stepL(fall(1.2), { moveX: 1 }).ledge?.mode).toBe('hang');
  });

  it('Hängen: Fußpunkt 1,2 m unter der Oberkante, vor der Wand, ohne Schwerkraft', () => {
    let s = stepL(fall(1.4), {});
    for (let i = 0; i < 10; i += 1) s = stepL(s, {});
    expect(isOnLedge(s)).toBe(true);
    expect(s.ledge!.mode).toBe('hang');
    expect(s.pos[1]).toBeCloseTo(2.2 - CFG.ledgeHangDrop, 6);
    // Kapselachse 0,34 m vor der Wand → Hängeabstand radius + 0,06 = 0,34: schon dort
    expect(s.pos[0]).toBeCloseTo(0, 6);
    expect(s.vel).toEqual([0, 0, 0]);
    expect(s.grounded).toBe(false);
  });

  it('zieht sich nach 30 Schritten (0,5 s) selbst hoch; Hochziehen dauert genau 24 Schritte (0,4 s)', () => {
    let s = stepL(fall(1.4), {});
    const grab = s;
    expect(grab.ledge!.steps).toBe(0);
    let hangSteps = 0;
    while (s.ledge!.mode === 'hang' && hangSteps < 100) {
      s = stepL(s, {});
      hangSteps += 1;
    }
    // 29 reine Hängeschritte, im 30. beginnt das Hochziehen
    expect(hangSteps).toBe(CFG.ledgeAutoSteps);
    expect(s.ledge!.mode).toBe('mantle');
    let mantleSteps = 1;
    while (s.ledge!.mode === 'mantle' && mantleSteps < 100) {
      s = stepL(s, {});
      mantleSteps += 1;
    }
    expect(mantleSteps).toBe(CFG.ledgeMantleSteps); // 24 Schritte, der erste im Schritt des Hochziehen-Beginns
    expect(s.ledge!.mode).toBe('none');
    // Landepunkt: auf der Kante (Oberseite + 3 cm), radius + 0,2 hinter der Wandfläche
    expect(s.pos[1]).toBeCloseTo(2.23, 6);
    expect(s.pos[0]).toBeCloseTo(0.34 + 0.28 + 0.2, 6); // Wandabstand + Radius + 0,2 m
    expect(s.ledge!.cooldownMs).toBe(CFG.ledgeRegrabMs);
  });

  it('Sprungtaste zieht sofort hoch; Verlauf: erst senkrecht (60 %), dann auf die Kante', () => {
    let s = stepL(fall(1.4), {});
    s = stepL(s, { jumpPressed: true, jumpHeld: true });
    expect(s.ledge!.mode).toBe('mantle');
    const from = s.ledge!.from;
    const land = s.ledge!.land;
    const trail: number[][] = [];
    while (s.ledge!.mode === 'mantle') {
      s = stepL(s, {});
      trail.push([...s.pos]);
    }
    // nach 60 % (Schritt 15 von 24) steht die Figur auf Höhe der Kante, aber noch nicht über ihr
    const mid = mantlePosition({ from, land }, 15, CFG.ledgeMantleSteps);
    expect(mid[1]).toBeCloseTo(land[1], 6);
    expect(mantlePosition({ from, land }, 14, CFG.ledgeMantleSteps)[0]).toBeCloseTo(from[0], 6);
    expect(trail[trail.length - 1]![1]).toBeCloseTo(land[1], 6);
  });

  it('Loslassen mit Rückwärts (nach 6 Schritten) oder Aktion; danach 0,4 s Greifsperre', () => {
    let s = stepL(fall(1.4), {});
    // Rückwärts gleich nach dem Greifen zählt noch nicht (Mindesthängezeit)
    s = stepL(s, { moveX: -1 });
    expect(s.ledge!.mode).toBe('hang');
    for (let i = 0; i < 6; i += 1) s = stepL(s, {});
    const released = stepL(s, { moveX: -1 });
    expect(released.ledge!.mode).toBe('none');
    expect(released.ledge!.cooldownMs).toBe(CFG.ledgeRegrabMs);
    // in der Sperre wird nicht wieder gegriffen, obwohl die Kante noch im Fenster liegt
    let f = released;
    for (let i = 0; i < 10; i += 1) f = stepL({ ...f, pos: [0, 1.4, 0], vel: [0, -1, 0] }, {});
    expect(f.ledge!.mode).toBe('none');

    const byAction = stepL(s, { actionPressed: true });
    expect(byAction.ledge!.mode).toBe('none');
    expect(isDiving(byAction)).toBe(false); // Loslassen, kein Hecht
  });

  it('wiederholbar', () => {
    const lauf = () => {
      let s = stepL(fall(1.4), {});
      for (let i = 0; i < 70; i += 1) s = stepL(s, { jumpPressed: i === 5 });
      return s;
    };
    expect(lauf()).toEqual(lauf());
  });
});

/* ---------------- Leiter (Mathe) ---------------- */

const LADDER: LadderContact = { normal: [-1, 0, 0] };
const stepD = (s: CharacterMotionState, input: Partial<ReplayInput>, ladder: LadderContact | null = LADDER) =>
  stepOnFlatGround(s, { ...NEUTRAL, ...input }, CFG, -1000, { ladder });
const hanging = (): CharacterMotionState => ({ ...createCharacterMotionState([0, 10, 0]), vel: [0, 0, 0] });

describe('Leiter: Steigen, Absprung, Verlassen', () => {
  it('Stick vor fasst an und steigt mit 3 m/s ohne Schwerkraft; Stick zurück sinkt; ohne Stick hält sie', () => {
    let s = hanging();
    for (let i = 0; i < 60; i += 1) s = stepD(s, { climbAxis: 1 });
    expect(s.ladder!.active).toBe(true);
    expect(s.pos[1] - 10).toBeCloseTo(CFG.ladderSpeed * 1, 6);
    for (let i = 0; i < 30; i += 1) s = stepD(s, { climbAxis: 0 });
    expect(s.pos[1] - 10).toBeCloseTo(CFG.ladderSpeed, 6);
    for (let i = 0; i < 30; i += 1) s = stepD(s, { climbAxis: -1 });
    expect(s.pos[1] - 10).toBeCloseTo(CFG.ladderSpeed - CFG.ladderSpeed * 0.5, 6);
  });

  it('ohne Zone oder mit kleinem Ausschlag wird nichts angefasst', () => {
    expect(stepD(hanging(), { climbAxis: 1 }, null).ladder!.active).toBe(false);
    expect(stepD(hanging(), { climbAxis: 0.3 }).ladder!.active).toBe(false);
  });

  it('Sprung löst ab: Satz von der Leiter weg und nach oben, danach 0,3 s Sperre', () => {
    let s = hanging();
    for (let i = 0; i < 10; i += 1) s = stepD(s, { climbAxis: 1 });
    const j = stepD(s, { climbAxis: 1, jumpPressed: true, jumpHeld: true });
    expect(j.ladder!.active).toBe(false);
    expect(j.vel[0]).toBeLessThan(-3); // Normale -x: von der Leiterwand weg
    expect(j.vel[1]).toBeGreaterThan(5);
    // gleich wieder Stick vor: in der Sperre kein erneutes Anfassen
    const k = stepD(j, { climbAxis: 1 });
    expect(k.ladder!.active).toBe(false);
    expect(k.vel[1]).toBeLessThan(j.vel[1]);
  });

  it('Aktionstaste lässt los (kein Hecht); oben aus der Zone gibt einen Hüpfer auf die Kante', () => {
    let s = hanging();
    for (let i = 0; i < 10; i += 1) s = stepD(s, { climbAxis: 1 });
    const drop = stepD(s, { climbAxis: 0, actionPressed: true });
    expect(drop.ladder!.active).toBe(false);
    expect(isDiving(drop)).toBe(false);

    const top = stepD(s, { climbAxis: 1 }, null); // Zone verlassen, Stick vor
    expect(top.ladder!.active).toBe(false);
    expect(top.vel[1]).toBeGreaterThan(4);
    expect(top.vel[0]).toBeGreaterThan(1); // zur Wand hin (+x)
  });

  it('Boden: Stick zurück am Fuß der Leiter steigt ab und lässt die Figur stehen', () => {
    let s = createCharacterMotionState([0, 0, 0]);
    s = { ...s, grounded: true };
    s = stepD(s, { climbAxis: 1 });
    expect(s.ladder!.active).toBe(true);
    let t: CharacterMotionState = { ...createCharacterMotionState([0, 0, 0]), grounded: true, ladder: { active: true, normal: [-1, 0, 0] as [number, number, number], cooldownMs: 0 } };
    t = stepOnFlatGround(t, { ...NEUTRAL, climbAxis: -1 }, CFG, 0, { ladder: LADDER });
    expect(t.ladder!.active).toBe(false);
    expect(t.grounded).toBe(true);
  });
});

/* ---------------- Rapier ---------------- */

const FLOOR: WorldStaticColliderSpec = { kind: 'cuboid', id: 'floor', position: [0, -0.5, 0], half: [30, 0.5, 10] };
const block = (height: number, tags: { noLedge?: boolean } = {}): WorldStaticColliderSpec => ({
  kind: 'cuboid',
  id: 'block',
  position: [5, height / 2, 0],
  half: [1.5, height / 2, 5],
  ...(Object.keys(tags).length > 0 ? { wall: tags } : {}),
});

async function settle(sim: WorldPhysicsSimulation) {
  for (let i = 0; i < 10; i += 1) sim.step(NEUTRAL, FIXED_STEP);
}

/** Läuft in +x gegen den Block, springt bei x ≥ 2,9 und hält die Sprungtaste. */
function runUp(sim: WorldPhysicsSimulation, steps: number) {
  let jumped = false;
  let maxY = 0;
  let grabbed = false;
  for (let i = 0; i < steps; i += 1) {
    const st = sim.getState();
    const press = !jumped && st.grounded && st.pos[0] >= 2.9;
    if (press) jumped = true;
    const next = sim.step({ moveX: 1, moveZ: 0, jumpHeld: jumped, jumpPressed: press }, FIXED_STEP).state;
    if (next.ledge?.mode === 'hang') grabbed = true;
    maxY = Math.max(maxY, next.pos[1]);
    // Oben angekommen (nach dem Hochziehen wieder am Boden): fertig, sonst läuft die Figur auf der anderen Seite herunter.
    if (grabbed && next.grounded && next.ledge?.mode === 'none') break;
  }
  return { state: sim.getState(), maxY, grabbed };
}

describe('Kante in Rapier', () => {
  it('erreicht einen 2,2-m-Block, der höher ist als jeder Sprung (≈ 1,7 m), und steht danach darauf', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, block(2.2)] });
    await settle(sim);
    const r = runUp(sim, 200);
    expect(r.grabbed).toBe(true);
    expect(r.state.grounded).toBe(true);
    expect(r.state.pos[1]).toBeGreaterThan(2.1);
    expect(r.state.pos[1]).toBeLessThan(2.3);
    expect(r.state.pos[0]).toBeGreaterThan(3.6);
    sim.dispose();
  });

  it('auch 2,6 m (Kante noch 0,9 m über den Füßen im Scheitel) wird erreicht, 3,2 m nicht', async () => {
    for (const [h, ok] of [
      [2.6, true],
      [3.2, false],
    ] as const) {
      const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, block(h)] });
      await settle(sim);
      const r = runUp(sim, 260);
      expect(r.state.pos[1] > h - 0.2).toBe(ok);
      sim.dispose();
    }
  });

  it('Tag noLedge: dieselbe Höhe, aber keine Kante – die Figur bleibt am Boden', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, block(2.2, { noLedge: true })] });
    await settle(sim);
    const r = runUp(sim, 200);
    expect(r.grabbed).toBe(false);
    expect(r.state.pos[1]).toBeLessThan(0.1);
    expect(r.maxY).toBeLessThan(1.8);
    sim.dispose();
  });

  it('Loslassen mit Rückwärts lässt die Figur an der Wand herunterfallen', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, block(2.2)] });
    await settle(sim);
    let jumped = false;
    let hangAt = -1;
    for (let i = 0; i < 160; i += 1) {
      const st = sim.getState();
      const press = !jumped && st.grounded && st.pos[0] >= 2.9;
      if (press) jumped = true;
      const hang = st.ledge?.mode === 'hang';
      if (hang && hangAt < 0) hangAt = i;
      sim.step({ moveX: hangAt >= 0 && i > hangAt + 8 ? -1 : 1, moveZ: 0, jumpHeld: jumped, jumpPressed: press }, FIXED_STEP);
    }
    expect(hangAt).toBeGreaterThan(0);
    expect(sim.getState().ledge?.mode).not.toBe('hang');
    expect(sim.getState().pos[0]).toBeLessThan(3.3);
    sim.dispose();
  });

  it('Lauf ist wiederholbar', async () => {
    const lauf = async () => {
      const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, block(2.2)] });
      await settle(sim);
      const r = runUp(sim, 200);
      sim.dispose();
      return r.state;
    };
    expect(await lauf()).toEqual(await lauf());
  });
});

describe('Leiter in Rapier', () => {
  const ladderSensor: WorldSensorSpec = { id: 'lad', kind: 'ladder', position: [3.1, 2.25, 0], half: [0.4, 2.25, 2], normal: [-1, 0, 0] };
  const tower: WorldStaticColliderSpec = { kind: 'cuboid', id: 'turm', position: [5, 2, 0], half: [1.5, 2, 5] };

  it('Hinaufklettern mit 3 m/s und oben auf den 4 m hohen Turm hüpfen', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [3, 0.08, 0], colliders: [FLOOR, tower], sensors: [ladderSensor] });
    await settle(sim);
    const ys: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      const s = sim.step({ ...NEUTRAL, climbAxis: i < 150 ? 1 : 0 }, FIXED_STEP).state;
      ys.push(s.pos[1]);
    }
    // Steiggeschwindigkeit ≈ 3 m/s über die ersten 60 Schritte
    expect(ys[59]! - ys[9]!).toBeGreaterThan(CFG.ladderSpeed * (50 / 60) * 0.95);
    expect(ys[59]! - ys[9]!).toBeLessThan(CFG.ladderSpeed * (50 / 60) * 1.05);
    const end = sim.getState();
    expect(end.grounded).toBe(true);
    expect(end.pos[1]).toBeGreaterThan(3.95);
    expect(end.pos[1]).toBeLessThan(4.1);
    expect(end.pos[0]).toBeGreaterThan(3.4);
    sim.dispose();
  });

  it('ohne Stick bleibt die Figur auf halber Höhe hängen, Sprung löst sie von der Wand', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [3, 0.08, 0], colliders: [FLOOR, tower], sensors: [ladderSensor] });
    await settle(sim);
    for (let i = 0; i < 40; i += 1) sim.step({ ...NEUTRAL, climbAxis: 1 }, FIXED_STEP);
    const y0 = sim.getState().pos[1];
    for (let i = 0; i < 40; i += 1) sim.step({ ...NEUTRAL, climbAxis: 0 }, FIXED_STEP);
    expect(sim.getState().pos[1]).toBeCloseTo(y0, 6);
    expect(sim.getState().ladder?.active).toBe(true);
    const x0 = sim.getState().pos[0];
    for (let i = 0; i < 15; i += 1) sim.step({ ...NEUTRAL, jumpPressed: i === 0, jumpHeld: i < 10 }, FIXED_STEP);
    expect(sim.getState().ladder?.active).toBe(false);
    expect(sim.getState().pos[0]).toBeLessThan(x0 - 0.3);
    sim.dispose();
  });
});

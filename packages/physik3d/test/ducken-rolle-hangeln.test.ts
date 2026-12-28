import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIXED_STEP,
  characterConfigFor,
  createCharacterMotionState,
  finishCharacterMotion,
  isDucking,
  isRolling,
  isShimmying,
  stepCharacterVelocity,
  type CharacterEnvironment,
  type CharacterMotionState,
  type WorldStaticColliderSpec,
} from '../src/characterLight';
import { replayInputs, type ReplayInput } from '../src/replayLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

/*
 * Ducken, Kriechen, Rolle, Doppelsprung und Hangeln des Bewegungskerns (#1831): Mathe über den festen Schritt (ohne
 * Rapier), Identität ohne die neuen Felder und Rapier-Läufe (niedrige Decke, Doppelsprung, Hangeln an einer Kante).
 */

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const CFG = characterConfigFor('precise');
const NEUTRAL: ReplayInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };
const rep = (n: number, input: Partial<ReplayInput> = {}): ReplayInput[] => Array.from({ length: n }, () => ({ ...NEUTRAL, ...input }));
const hSpeed = (s: CharacterMotionState): number => Math.hypot(s.vel[0], s.vel[2]);

describe('Identität: ohne die neuen Felder bleibt alles, wie es war', () => {
  it('Läufe mit und ohne ausdrücklich ausgeschaltete Felder sind Schritt für Schritt gleich und tragen kein crouch/doubleJump', () => {
    const inputs: ReplayInput[] = [
      ...rep(30, { moveZ: 1, sprintHeld: true }),
      { ...NEUTRAL, jumpPressed: true, jumpHeld: true, moveZ: 1 },
      ...rep(40, { jumpHeld: true, moveZ: 1 }),
      { ...NEUTRAL, jumpPressed: true, jumpHeld: true, moveZ: 1 }, // zweiter Druck in der Luft: ohne Fähigkeit nichts
      ...rep(80, { moveZ: 1 }),
    ];
    const a = replayInputs(inputs);
    const b = replayInputs(
      inputs.map((i) => ({ ...i, crouchHeld: false })),
      { env: { doubleJump: false, lowCeiling: false } },
    );
    expect(b.trail).toEqual(a.trail);
    for (const s of a.trail) {
      expect('crouch' in s).toBe(false);
      expect('doubleJump' in s).toBe(false);
      expect(s.ledge && 'shimmy' in s.ledge).toBe(false);
    }
  });

  it('der Doppelsprung ist ohne Fähigkeit aus: ein zweiter Druck in der Luft ändert nichts', () => {
    const base: ReplayInput[] = [{ ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(30, { jumpHeld: true })];
    const withSecond = base.map((i, n) => (n === 20 ? { ...i, jumpPressed: true } : i));
    // Der Sprungpuffer merkt sich den Druck (wie bisher); Ort und Geschwindigkeit bleiben gleich.
    const motion = (inputs: ReplayInput[]) => replayInputs(inputs).trail.map((s) => ({ pos: s.pos, vel: s.vel, grounded: s.grounded }));
    expect(motion(withSecond)).toEqual(motion(base));
  });
});

describe('Ducken und Kriechen', () => {
  it('gehaltene Duck-Taste am Boden: Zustand ducking, Tempo höchstens crouchSpeed (auch im Sprint)', () => {
    const r = replayInputs([...rep(5), ...rep(60, { moveZ: 1, sprintHeld: true, crouchHeld: true })]);
    expect(isDucking(r.final)).toBe(true);
    expect(isRolling(r.final)).toBe(false);
    expect(hSpeed(r.final)).toBeCloseTo(CFG.crouchSpeed, 3);
    // Kriechen = geduckt und in Bewegung: das Tempo liegt über der Gehschwelle des Clips (0,15 m/s).
    expect(hSpeed(r.final)).toBeGreaterThan(0.15);
  });

  it('im Stand geduckt, Loslassen stellt auf und entfernt das Feld', () => {
    const r = replayInputs([...rep(5), ...rep(20, { crouchHeld: true }), ...rep(3)]);
    expect(isDucking(r.trail[10]!)).toBe(true);
    expect(hSpeed(r.trail[10]!)).toBeLessThan(0.01);
    expect('crouch' in r.final).toBe(false);
  });

  it('niedrige Decke: ohne Loslassen und beim Loslassen bleibt die Figur geduckt, bis sie frei ist', () => {
    const low: CharacterEnvironment = { lowCeiling: true };
    const r = replayInputs([...rep(10, { crouchHeld: true }), ...rep(20)], { env: (s) => (s.pos[0] >= 0 ? low : {}) });
    expect(isDucking(r.final)).toBe(true);
    const free = replayInputs([...rep(10, { crouchHeld: true }), ...rep(20)]);
    expect(isDucking(free.final)).toBe(false);
  });

  it('in der Luft wird nicht geduckt (Kapsel normal), die Taste puffert nur die Rolle', () => {
    const r = replayInputs([{ ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(10, { jumpHeld: true, crouchHeld: true })]);
    const air = r.trail[6]!;
    expect(air.grounded).toBe(false);
    expect(isDucking(air)).toBe(false);
    expect(air.crouch!.rollBufferMs).toBeGreaterThan(0);
  });
});

describe('Rolle', () => {
  it('im Sprint die Duck-Taste frisch gedrückt: 700 ms Rolle mit Tempoplus, danach Ducken (Taste gehalten)', () => {
    const run = rep(40, { moveZ: 1, sprintHeld: true });
    const before = replayInputs(run).final;
    expect(hSpeed(before)).toBeCloseTo(CFG.sprintSpeed, 2);
    const r = replayInputs([...run, ...rep(80, { moveZ: 1, sprintHeld: true, crouchHeld: true })]);
    const t = r.trail.slice(40);
    expect(isRolling(t[0]!)).toBe(true);
    expect(t[0]!.crouch!.rollMs).toBe(CFG.rollMs);
    expect(hSpeed(t[1]!)).toBeGreaterThan(CFG.sprintSpeed);
    const rollSteps = t.filter(isRolling).length;
    expect(rollSteps).toBe(Math.ceil(CFG.rollMs / (FIXED_STEP * 1000)));
    // Danach: geduckt, nicht schon wieder eine Rolle (die Taste muss neu gedrückt werden).
    expect(isRolling(r.final)).toBe(false);
    expect(isDucking(r.final)).toBe(true);
    expect(hSpeed(r.final)).toBeCloseTo(CFG.crouchSpeed, 2);
  });

  it('beim Gehen (unter dem Mindesttempo) gibt es keine Rolle, nur Ducken', () => {
    const r = replayInputs([...rep(40, { moveZ: 1 }), ...rep(30, { moveZ: 1, crouchHeld: true })]);
    expect(r.trail.some(isRolling)).toBe(false);
    expect(isDucking(r.final)).toBe(true);
  });

  it('Landung mit Duck-Taste kurz davor in Bewegung: Rolle; im Stand nur Ducken', () => {
    const jump = (moveZ: number): ReplayInput[] => [
      ...rep(5),
      { ...NEUTRAL, moveZ, jumpPressed: true, jumpHeld: true },
      ...rep(70, { moveZ, jumpHeld: false, crouchHeld: true }),
    ];
    const moving = replayInputs(jump(1));
    const landIndex = moving.trail.findIndex((s, i) => i > 8 && s.grounded);
    expect(landIndex).toBeGreaterThan(0);
    expect(moving.trail.slice(landIndex).some(isRolling)).toBe(true);
    // Vor der Landung noch keine Rolle.
    expect(moving.trail.slice(0, landIndex).some(isRolling)).toBe(false);
    const still = replayInputs(jump(0));
    expect(still.trail.some(isRolling)).toBe(false);
  });

  it('Taste erst nach der Landung gedrückt ergibt keine Landungs-Rolle', () => {
    const r = replayInputs([...rep(5), { ...NEUTRAL, moveZ: 1, jumpPressed: true, jumpHeld: true }, ...rep(40, { moveZ: 1 }), ...rep(30, { moveZ: 1, crouchHeld: true })]);
    expect(r.trail.some(isRolling)).toBe(false);
  });

  it('Sprung beendet die Rolle (und das Ducken)', () => {
    const r = replayInputs([
      ...rep(40, { moveZ: 1, sprintHeld: true }),
      ...rep(10, { moveZ: 1, sprintHeld: true, crouchHeld: true }),
      { ...NEUTRAL, moveZ: 1, sprintHeld: true, jumpPressed: true, jumpHeld: true },
      ...rep(2, { moveZ: 1, sprintHeld: true, jumpHeld: true }),
    ]);
    const jumpStep = r.trail[50]!;
    expect(jumpStep.vel[1]).toBeGreaterThan(5);
    expect(isRolling(jumpStep)).toBe(false);
    expect(isDucking(jumpStep)).toBe(false);
  });

  it('gleiche Eingaben, gleiche Rolle (wiederholbar) und das weiche Profil rollt ebenfalls', () => {
    const inputs = [...rep(40, { moveZ: 1, sprintHeld: true }), ...rep(60, { moveZ: 1, sprintHeld: true, crouchHeld: true })];
    expect(replayInputs(inputs).trail).toEqual(replayInputs(inputs).trail);
    expect(replayInputs(inputs, { profile: 'soft' }).trail.some(isRolling)).toBe(true);
  });
});

describe('Doppelsprung (Fähigkeit)', () => {
  const env: CharacterEnvironment = { doubleJump: true };
  const script = (secondAt: number | null): ReplayInput[] => [
    ...rep(3),
    { ...NEUTRAL, jumpPressed: true, jumpHeld: true },
    ...Array.from({ length: 90 }, (_, i) => ({ ...NEUTRAL, jumpHeld: true, jumpPressed: secondAt === i })),
  ];

  it('ein zweiter Druck in der Luft springt noch einmal höher; der Zustand trägt die Restzeit', () => {
    const single = replayInputs(script(null), { env });
    const double = replayInputs(script(25), { env });
    expect(double.maxHeight).toBeGreaterThan(single.maxHeight + 1);
    const at = double.trail[4 + 25]!;
    expect(at.vel[1]).toBeGreaterThan(CFG.doubleJumpSpeed - 1);
    expect(at.doubleJump).toEqual({ used: true, ms: CFG.doubleJumpClipMs });
    expect(double.trail[4 + 26]!.doubleJump!.ms).toBeLessThan(CFG.doubleJumpClipMs);
  });

  it('nur einmal je Luftphase, nach der Landung wieder frei, am Boden gibt es kein Feld', () => {
    const r = replayInputs([...script(25).slice(0, 30), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(120), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(20, { jumpHeld: true })], { env });
    const used = r.trail.filter((s) => s.doubleJump?.used && !s.grounded);
    expect(used.length).toBeGreaterThan(0);
    // Der dritte Druck (noch in derselben Luftphase) löst nichts aus: kein weiterer Aufwärts-Impuls.
    expect(r.trail[4 + 26]!.vel[1]).toBeLessThan(CFG.doubleJumpSpeed);
    const landIndex = r.trail.findIndex((s, i) => i > 40 && s.grounded);
    expect('doubleJump' in r.trail[landIndex + 1]!).toBe(false);
    // Letzter Druck am Boden ist ein normaler Sprung, danach (Luft) wäre der Doppelsprung wieder frei.
    expect(r.final.grounded).toBe(false);
    expect(r.final.doubleJump).toBeUndefined();
  });

  it('Bodensprung und Coyote-Sprung gehen vor, Wandsprung vor Doppelsprung', () => {
    const r = replayInputs([...rep(3), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(2, { jumpHeld: true })], { env });
    // Erster Druck am Boden: normaler Sprung, kein Doppelsprung-Zustand.
    expect(r.trail[3]!.doubleJump).toBeUndefined();
    const wall: CharacterEnvironment = { doubleJump: true, wall: { normal: [-1, 0, 0] } };
    const w = replayInputs([...rep(3), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(10, { jumpHeld: true }), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }], { env: wall });
    expect(w.final.vel[0]).toBeLessThan(-3); // Wandsprung (Abstoß entlang der Normale)
    expect(w.final.doubleJump?.used ?? false).toBe(false);
  });

  it('Gleiter-Fähigkeit und Doppelsprung vertragen sich (kein Absturz, Zustand glide bleibt möglich)', () => {
    const r = replayInputs(script(25), { env: { doubleJump: true, glide: true } });
    expect(r.trail.some((s) => s.glide?.mode === 'glide')).toBe(true);
  });
});

describe('Hangeln an der Kante', () => {
  /** Hängender Zustand an einer Wand, die in +z-Richtung liegt (Normale +z), Kante 0,8 m über den Füßen. */
  function hanging(): { state: CharacterMotionState; env: CharacterEnvironment } {
    const env: CharacterEnvironment = { ledge: { normal: [0, 0, 1], top: 1.8, dist: 0.34 } };
    const start: CharacterMotionState = { ...createCharacterMotionState([0, 1, 0.34]), grounded: false, vel: [0, -1, 0] };
    const first = stepCharacterVelocity(start, NEUTRAL, FIXED_STEP, CFG, env);
    expect(first.state.ledge?.mode).toBe('hang');
    return { state: finishCharacterMotion(first.state, [0, first.state.ledge!.anchor[1], first.state.ledge!.anchor[2]], first.desiredDelta, false, false, FIXED_STEP), env };
  }
  const advance = (state: CharacterMotionState, input: Partial<ReplayInput>, env: CharacterEnvironment, n: number): CharacterMotionState => {
    let s = state;
    for (let i = 0; i < n; i += 1) {
      const r = stepCharacterVelocity(s, { ...NEUTRAL, ...input }, FIXED_STEP, CFG, env);
      const pos: [number, number, number] = [s.pos[0] + r.desiredDelta[0], s.pos[1] + r.desiredDelta[1], s.pos[2] + r.desiredDelta[2]];
      s = finishCharacterMotion(r.state, pos, r.desiredDelta, false, false, FIXED_STEP);
    }
    return s;
  };

  it('Stick entlang der Kante verschiebt die Figur mit Hangeltempo; die Zustandsanzeige meldet es', () => {
    const { state, env } = hanging();
    const after = advance(state, { moveX: 1 }, env, 60);
    expect(isShimmying(after)).toBe(true);
    expect(after.ledge!.mode).toBe('hang');
    // Wandnormale +z: Tangente entlang x; der Stick nach +x bewegt in +x (1 s ≈ 1,6 m).
    expect(after.pos[0]).toBeGreaterThan(CFG.ledgeShimmySpeed * 0.9);
    expect(after.pos[0]).toBeLessThan(CFG.ledgeShimmySpeed * 1.1);
    expect(after.pos[1]).toBeCloseTo(state.pos[1], 3);
    const left = advance(state, { moveX: -1 }, env, 30);
    expect(left.pos[0]).toBeLessThan(-0.7);
  });

  it('während des Hangelns zieht sich die Figur nicht von selbst hoch; im Ruhen nach 0,5 s schon', () => {
    const { state, env } = hanging();
    const shimmy = advance(state, { moveX: 1 }, env, CFG.ledgeAutoSteps * 3);
    expect(shimmy.ledge!.mode).toBe('hang');
    const idle = advance(state, {}, env, CFG.ledgeAutoSteps + 2);
    expect(idle.ledge!.mode).toBe('mantle');
  });

  it('ohne weitergehende Kante (keine Kante in der Umgebung) bleibt die Figur stehen, das Feld shimmy fällt weg', () => {
    const { state, env } = hanging();
    const moving = advance(state, { moveX: 1 }, env, 10);
    expect(isShimmying(moving)).toBe(true);
    const end = advance(moving, { moveX: 1 }, {}, 5);
    expect(isShimmying(end)).toBe(false);
    expect(end.ledge && 'shimmy' in end.ledge).toBe(false);
    expect(Math.abs(end.pos[0] - moving.pos[0])).toBeLessThan(0.01);
  });

  it('Landepunkt wandert mit: das Hochziehen führt an die gehangelte Stelle', () => {
    const { state, env } = hanging();
    const moved = advance(state, { moveX: 1 }, env, 60);
    expect(moved.ledge!.land[0]).toBeCloseTo(moved.ledge!.anchor[0], 6);
  });

  it('Stick von der Wand weg lässt los, auch beim Hangeln mit Diagonale nach hinten', () => {
    const { state, env } = hanging();
    const after = advance(state, { moveZ: 1 }, env, CFG.ledgeMinHangSteps + 2);
    expect(after.ledge!.mode).toBe('none');
  });
});

/* ---------------- Rapier ---------------- */

const FLOOR: WorldStaticColliderSpec = { kind: 'cuboid', id: 'floor', position: [0, -0.5, 0], half: [30, 0.5, 10] };

async function settle(sim: WorldPhysicsSimulation) {
  for (let i = 0; i < 10; i += 1) sim.step(NEUTRAL, FIXED_STEP);
}

describe('Ducken und Kriechen in Rapier', () => {
  /** Tunnel: Decke 1,0 m über dem Boden von x = 4 bis x = 10 (die stehende Kapsel ist 1,4 m hoch, die geduckte 0,8 m). */
  const ceiling: WorldStaticColliderSpec = { kind: 'cuboid', id: 'decke', position: [7, 1.5, 0], half: [3, 0.5, 5] };

  it('stehend kommt die Figur nicht unter die Decke, geduckt kriecht sie hindurch und steht dahinter wieder auf', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, ceiling] });
    await settle(sim);
    for (let i = 0; i < 200; i += 1) sim.step({ ...NEUTRAL, moveX: 1 }, FIXED_STEP);
    expect(sim.getState().pos[0]).toBeLessThan(4);
    sim.dispose();

    const crawl = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, ceiling] });
    await settle(crawl);
    let underCeiling = false;
    // Geduckt hinein (Taste gehalten), mitten im Tunnel loslassen: die Figur bleibt geduckt, weil über ihr kein Platz ist.
    for (let i = 0; i < 400; i += 1) {
      const s = crawl.step({ ...NEUTRAL, moveX: 1, crouchHeld: crawl.getState().pos[0] < 6 }, FIXED_STEP).state;
      if (s.pos[0] > 6 && s.pos[0] < 9) {
        underCeiling = true;
        expect(isDucking(s)).toBe(true);
      }
    }
    expect(underCeiling).toBe(true);
    expect(crawl.getState().pos[0]).toBeGreaterThan(9.8);
    // Hinter dem Tunnel (Taste los) steht die Figur wieder auf und läuft normal.
    for (let i = 0; i < 40; i += 1) crawl.step({ ...NEUTRAL, moveX: 1 }, FIXED_STEP);
    expect(isDucking(crawl.getState())).toBe(false);
    expect(hSpeed(crawl.getState())).toBeGreaterThan(CFG.walkSpeed - 0.5);
    expect(crawl.getState().grounded).toBe(true);
    crawl.dispose();
  });

  it('Rolle unter der Decke hindurch und Wiederholbarkeit', async () => {
    const lauf = async () => {
      const sim = await WorldPhysicsSimulation.create({ spawn: [-6, 0.08, 0], colliders: [FLOOR, ceiling] });
      await settle(sim);
      let rolled = false;
      for (let i = 0; i < 300; i += 1) {
        const st = sim.getState();
        const s = sim.step({ ...NEUTRAL, moveX: 1, sprintHeld: true, crouchHeld: i >= 40 && st.pos[0] < 5.5 }, FIXED_STEP).state;
        if (isRolling(s)) rolled = true;
      }
      const end = sim.getState();
      sim.dispose();
      return { end, rolled };
    };
    const a = await lauf();
    expect(a.rolled).toBe(true);
    // Erst gerollt, dann unter der Decke (ab x = 4) weitergekrochen; dort hält die Decke die Figur geduckt.
    expect(a.end.pos[0]).toBeGreaterThan(6);
    expect(isDucking(a.end)).toBe(true);
    expect(await lauf()).toEqual(a);
  });
});

describe('Doppelsprung in Rapier', () => {
  it('Option doubleJump: zweiter Sprung in der Luft steigt höher; ohne Option nicht', async () => {
    const peak = async (doubleJump: boolean) => {
      const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR], doubleJump });
      await settle(sim);
      let maxY = 0;
      for (let i = 0; i < 120; i += 1) {
        const s = sim.step({ ...NEUTRAL, jumpHeld: i < 40, jumpPressed: i === 2 || i === 28 }, FIXED_STEP).state;
        maxY = Math.max(maxY, s.pos[1]);
      }
      sim.dispose();
      return maxY;
    };
    const single = await peak(false);
    const double = await peak(true);
    expect(double).toBeGreaterThan(single + 1);
  });
});

describe('Hangeln in Rapier', () => {
  /** 2,2-m-Block, 3 m breit (x), in z von -5 bis 5: wie in der Kantenprobe, Wand bei x = 3,5. */
  const block: WorldStaticColliderSpec = { kind: 'cuboid', id: 'block', position: [5, 1.1, 0], half: [1.5, 1.1, 5] };

  it('an der Kante hängend seitlich hangeln, bis die Kante endet', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [FLOOR, block] });
    await settle(sim);
    let jumped = false;
    let hung = false;
    for (let i = 0; i < 120 && !hung; i += 1) {
      const st = sim.getState();
      const press = !jumped && st.grounded && st.pos[0] >= 2.9;
      if (press) jumped = true;
      const s = sim.step({ moveX: 1, moveZ: 0, jumpHeld: jumped, jumpPressed: press }, FIXED_STEP).state;
      hung = s.ledge?.mode === 'hang';
    }
    expect(hung).toBe(true);
    const z0 = sim.getState().pos[2];
    let sawShimmy = false;
    let stoppedAt = -1;
    for (let i = 0; i < 400 && stoppedAt < 0; i += 1) {
      const s = sim.step({ ...NEUTRAL, moveZ: 1 }, FIXED_STEP).state;
      expect(s.ledge!.mode).toBe('hang');
      if (isShimmying(s)) sawShimmy = true;
      else if (sawShimmy) stoppedAt = s.pos[2];
    }
    // Das Ende der Kante liegt bei z = 5: dort hört das Hangeln auf (Hängezeit läuft wieder, nach 0,5 s zieht sich die Figur hoch).
    expect(sawShimmy).toBe(true);
    expect(stoppedAt).toBeGreaterThan(z0 + 3);
    expect(stoppedAt).toBeLessThan(5.3);
    sim.dispose();
  });
});

describe('Tempofaktor für feste Wege', () => {
  const tempo = (input: Partial<ReplayInput>) => hSpeed(replayInputs(rep(90, { moveZ: 1, ...input })).final);

  it('ohne Faktor und mit 1 bleibt das Tempo, mit Faktor wachsen Gehen und Rennen', () => {
    expect(tempo({ speedScale: 1 })).toBeCloseTo(tempo({}), 9);
    expect(tempo({ speedScale: 1.25 })).toBeCloseTo(CFG.walkSpeed * 1.25, 3);
    expect(tempo({ sprintHeld: true, speedScale: 1.25 })).toBeCloseTo(CFG.sprintSpeed * 1.25, 3);
  });

  it('das Ducken bleibt langsam, unsinnige Werte werden begrenzt', () => {
    expect(tempo({ crouchHeld: true, speedScale: 1.25 })).toBeCloseTo(tempo({ crouchHeld: true }), 9);
    expect(tempo({ speedScale: 9 })).toBeCloseTo(CFG.walkSpeed * 1.5, 3);
    expect(tempo({ speedScale: Number.NaN })).toBeCloseTo(CFG.walkSpeed, 3);
  });
});

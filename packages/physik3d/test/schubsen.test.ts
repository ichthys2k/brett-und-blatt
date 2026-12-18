import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIXED_STEP,
  characterConfigFor,
  createCharacterMotionState,
  isPushImmune,
  isStaggered,
  type CharacterMotionState,
} from '../src/characterLight';
import {
  DEFAULT_PUSH_CONFIG,
  applyPush,
  clampPushStrength,
  createPushSender,
  detectPushHits,
  separationOffset,
  tickPushSender,
  type PushEvent,
  type PushNeighbor,
} from '../src/pushLight';
import { stepOnFlatGround, type ReplayInput } from '../src/replayLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

/*
 * Schubsen, Stolpern und weiche Spielerkollision (#1763 M4): Mathe über den festen Schritt (ohne Rapier)
 * und ein Rapier-Lauf (Hecht trifft Figur, Stoß wirkt beim Opfer).
 */

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const CFG = characterConfigFor('precise');
const IDLE: ReplayInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

function standing(x = 0, z = 0): CharacterMotionState {
  return { ...createCharacterMotionState([x, 0, z]), grounded: true, coyoteMs: CFG.coyoteTimeMs };
}

function run(state: CharacterMotionState, steps: number, input: ReplayInput = IDLE): CharacterMotionState[] {
  const trail: CharacterMotionState[] = [];
  let s = state;
  for (let i = 0; i < steps; i += 1) {
    s = stepOnFlatGround(s, input, CFG);
    trail.push(s);
  }
  return trail;
}

describe('Stoß anwenden (#1763)', () => {
  it('gibt der Figur einen waagerechten Impuls und setzt Stolpern', () => {
    const r = applyPush(standing(), { dir: [1, 0], strength: 5 });
    expect(r.applied).toBe(true);
    expect(r.state.vel[0]).toBeCloseTo(5, 6);
    expect(r.state.vel[1]).toBe(0);
    expect(isStaggered(r.state)).toBe(true);
    expect(r.state.stagger).toEqual({ staggerMs: DEFAULT_PUSH_CONFIG.staggerMs, recoverMs: DEFAULT_PUSH_CONFIG.recoverMs });
  });

  it('normiert die Richtung und begrenzt die Stärke auf das Maximum', () => {
    const r = applyPush(standing(), { dir: [3, 4], strength: 1000 });
    expect(Math.hypot(r.state.vel[0], r.state.vel[2])).toBeCloseTo(DEFAULT_PUSH_CONFIG.maxStrength, 6);
    expect(r.state.vel[0] / r.state.vel[2]).toBeCloseTo(3 / 4, 6);
    expect(clampPushStrength(-3)).toBe(0);
    expect(clampPushStrength(Number.NaN)).toBe(0);
  });

  it('lehnt ungültige Stöße ab', () => {
    const base = standing();
    expect(applyPush(base, { dir: [0, 0], strength: 5 })).toMatchObject({ applied: false, reason: 'invalid' });
    expect(applyPush(base, { dir: [Number.NaN, 1], strength: 5 })).toMatchObject({ applied: false, reason: 'invalid' });
    expect(applyPush(base, { dir: [1, 0], strength: 0 })).toMatchObject({ applied: false, reason: 'invalid' });
  });

  it('stolpert ~0,6 s mit eingeschränkter Steuerung, danach ~0,4 s Erholung ohne weiteren Stoß', () => {
    const start = applyPush(standing(), { dir: [1, 0], strength: 5 }).state;
    const trail = run(start, 90);
    const staggerSteps = trail.filter((s) => isStaggered(s)).length;
    expect(staggerSteps).toBeGreaterThanOrEqual(35);
    expect(staggerSteps).toBeLessThanOrEqual(37); // 0,6 s = 36 Schritte
    const immuneSteps = trail.filter((s) => isPushImmune(s)).length;
    expect(immuneSteps).toBeGreaterThanOrEqual(59);
    expect(immuneSteps).toBeLessThanOrEqual(61); // 1,0 s = 60 Schritte
    expect(trail[89]!.stagger).toBeUndefined();
    // Während der Erholung wirkt ein zweiter Stoß nicht, danach wieder.
    expect(applyPush(trail[40]!, { dir: [1, 0], strength: 5 })).toMatchObject({ applied: false, reason: 'immune' });
    expect(applyPush(trail[89]!, { dir: [1, 0], strength: 5 }).applied).toBe(true);
  });

  it('sperrt Sprung und Hecht in der Stolperphase, lässt sie danach wieder zu', () => {
    const start = applyPush(standing(), { dir: [0, 1], strength: 2 }).state;
    const jump = run(start, 10, { ...IDLE, jumpPressed: true, jumpHeld: true });
    expect(jump.every((s) => s.grounded)).toBe(true);
    const dive = run(start, 10, { ...IDLE, actionPressed: true });
    expect(dive.some((s) => s.dive?.active)).toBe(false);
    const late = run(start, 50);
    const afterJump = stepOnFlatGround(late[late.length - 1]!, { ...IDLE, jumpPressed: true, jumpHeld: true }, CFG);
    expect(afterJump.grounded).toBe(false);
  });

  it('bremst den Stoß deutlich sanfter als normales Laufen (kleiner Rückstoß, kein Schaden)', () => {
    const trail = run(applyPush(standing(), { dir: [1, 0], strength: 5 }).state, 120);
    const dist = trail[119]!.pos[0];
    expect(dist).toBeGreaterThan(0.5);
    expect(dist).toBeLessThan(2.5);
    expect(trail[119]!.vel[0]).toBeCloseTo(0, 5);
  });

  it('wirkt nicht an Kante oder Leiter und beendet einen laufenden Hecht', () => {
    const hang = { ...standing(), ledge: { ...standing().ledge!, mode: 'hang' as const } };
    expect(applyPush(hang, { dir: [1, 0], strength: 5 })).toMatchObject({ applied: false, reason: 'anchored' });
    const ladder = { ...standing(), ladder: { active: true, normal: [0, 0, 0] as [number, number, number], cooldownMs: 0 } };
    expect(applyPush(ladder, { dir: [1, 0], strength: 5 })).toMatchObject({ applied: false, reason: 'anchored' });
    const diving = run(standing(), 3, { ...IDLE, actionPressed: true })[2]!;
    expect(diving.dive?.active).toBe(true);
    const pushed = applyPush(diving, { dir: [0, 1], strength: 4 }).state;
    expect(pushed.dive?.active).toBe(false);
  });

  it('ist wiederholbar: gleiche Eingaben ergeben gleiche Zustände', () => {
    const go = () => {
      let s = standing();
      const out: CharacterMotionState[] = [];
      for (let i = 0; i < 100; i += 1) {
        if (i === 10) s = applyPush(s, { dir: [0.6, 0.8], strength: 6 }).state;
        if (i === 30) s = applyPush(s, { dir: [-1, 0], strength: 6 }).state; // wirkt nicht (immun)
        if (i === 80) s = applyPush(s, { dir: [-1, 0], strength: 3 }).state;
        s = stepOnFlatGround(s, { ...IDLE, moveX: i % 7 < 3 ? 1 : 0 }, CFG);
        out.push(s);
      }
      return JSON.stringify(out);
    };
    expect(go()).toBe(go());
    expect(FIXED_STEP).toBeCloseTo(1 / 60, 9);
  });
});

describe('Stoß erkennen (#1763)', () => {
  const diver = (): Pick<CharacterMotionState, 'pos' | 'vel' | 'dive'> => run(standing(), 4, { ...IDLE, moveZ: 1, actionPressed: true })[3]!;
  const target = (x: number, z: number, vel: [number, number, number] = [0, 0, 0]): PushNeighbor => ({ id: 'b', pos: [x, 0, z], vel });

  it('aktiver Hecht trifft eine Figur in Reichweite (stark, in Hechtrichtung)', () => {
    const me = diver();
    expect(me.dive?.active).toBe(true);
    const hit = detectPushHits('a', me, [target(me.pos[0], me.pos[2] + 0.9)], createPushSender());
    expect(hit.events).toHaveLength(1);
    expect(hit.events[0]).toMatchObject({ fromId: 'a', toId: 'b', strength: DEFAULT_PUSH_CONFIG.diveStrength, seq: 1 });
    expect(hit.events[0]!.dir[1]).toBeCloseTo(1, 6);
    expect(hit.sender.cooldownMs).toBe(DEFAULT_PUSH_CONFIG.senderCooldownMs);
  });

  it('trifft nicht außerhalb der Reichweite, über/unter der Figur oder ohne Hecht', () => {
    const me = diver();
    expect(detectPushHits('a', me, [target(me.pos[0], me.pos[2] + 3)], createPushSender()).events).toHaveLength(0);
    expect(detectPushHits('a', me, [{ id: 'b', pos: [me.pos[0], me.pos[1] + 3, me.pos[2] + 0.5], vel: [0, 0, 0] }], createPushSender()).events).toHaveLength(0);
    const idle = standing();
    expect(detectPushHits('a', idle, [target(0, 0.5)], createPushSender()).events).toHaveLength(0);
  });

  it('Kontakt beim Rennen stößt schwach, Gehen oder Stehen nicht', () => {
    const sprinting = { pos: [0, 0, 0] as [number, number, number], vel: [0, 0, 6.5] as [number, number, number] };
    const hit = detectPushHits('a', sprinting, [target(0, 0.6)], createPushSender());
    expect(hit.events).toHaveLength(1);
    expect(hit.events[0]!.strength).toBeLessThanOrEqual(DEFAULT_PUSH_CONFIG.contactMaxStrength);
    expect(hit.events[0]!.strength).toBeLessThan(DEFAULT_PUSH_CONFIG.diveStrength);
    const walking = { pos: [0, 0, 0] as [number, number, number], vel: [0, 0, 2] as [number, number, number] };
    expect(detectPushHits('a', walking, [target(0, 0.6)], createPushSender()).events).toHaveLength(0);
    // Wer wegläuft, stößt nicht.
    const away = { pos: [0, 0, 0] as [number, number, number], vel: [0, 0, -6.5] as [number, number, number] };
    expect(detectPushHits('a', away, [target(0, 0.6)], createPushSender()).events).toHaveLength(0);
  });

  it('Abklingzeit des Absenders verhindert Dauerstöße, danach geht es wieder', () => {
    const me = diver();
    const first = detectPushHits('a', me, [target(me.pos[0], me.pos[2] + 0.9)], createPushSender());
    const again = detectPushHits('a', me, [target(me.pos[0], me.pos[2] + 0.9)], first.sender);
    expect(again.events).toHaveLength(0);
    let sender = first.sender;
    for (let i = 0; i < 30; i += 1) sender = tickPushSender(sender, FIXED_STEP * 1000); // 0,5 s
    expect(sender.cooldownMs).toBe(0);
    const later = detectPushHits('a', me, [target(me.pos[0], me.pos[2] + 0.9)], sender);
    expect(later.events[0]!.seq).toBe(2);
  });

  it('Hecht trifft Figur im Ablauf: Opfer stolpert, der Hechtende kann nicht sofort nachstoßen', () => {
    let a = standing(0, 0);
    let b = standing(0, 1.4);
    let sender = createPushSender();
    const events: PushEvent[] = [];
    for (let i = 0; i < 60; i += 1) {
      a = stepOnFlatGround(a, { ...IDLE, moveZ: 1, actionPressed: i === 0 }, CFG);
      const hit = detectPushHits('a', a, [{ id: 'b', pos: b.pos, vel: b.vel }], sender);
      sender = tickPushSender(hit.sender, FIXED_STEP * 1000);
      for (const e of hit.events) {
        events.push(e);
        b = applyPush(b, e).state;
      }
      b = stepOnFlatGround(b, IDLE, CFG);
    }
    expect(events).toHaveLength(1);
    expect(b.pos[2]).toBeGreaterThan(1.9);
    expect(b.pos[0]).toBeCloseTo(0, 3);
  });
});

describe('Weiche Spielerkollision (#1763)', () => {
  it('schiebt überlappende Figuren sanft auseinander, nie schneller als die Obergrenze', () => {
    const [dx, dz] = separationOffset('a', [0, 0, 0], [{ id: 'b', pos: [0.2, 0, 0] }], FIXED_STEP);
    expect(dx).toBeLessThan(0);
    expect(dz).toBeCloseTo(0, 9);
    expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(DEFAULT_PUSH_CONFIG.separationMaxSpeed * FIXED_STEP + 1e-9);
  });

  it('beide Seiten lösen die Überlappung zusammen in unter einer Sekunde auf', () => {
    let a: [number, number, number] = [0, 0, 0];
    let b: [number, number, number] = [0.1, 0, 0.05];
    for (let i = 0; i < 60; i += 1) {
      const da = separationOffset('a', a, [{ id: 'b', pos: b }], FIXED_STEP);
      const db = separationOffset('b', b, [{ id: 'a', pos: a }], FIXED_STEP);
      a = [a[0] + da[0], 0, a[2] + da[1]];
      b = [b[0] + db[0], 0, b[2] + db[1]];
    }
    expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThanOrEqual(DEFAULT_PUSH_CONFIG.bodyRadius * 2 - 1e-6);
  });

  it('wirkt nicht ohne Überlappung, nicht bei großem Höhenunterschied und nicht gegen sich selbst', () => {
    expect(separationOffset('a', [0, 0, 0], [{ id: 'b', pos: [1, 0, 0] }], FIXED_STEP)).toEqual([0, 0]);
    expect(separationOffset('a', [0, 0, 0], [{ id: 'b', pos: [0.1, 3, 0] }], FIXED_STEP)).toEqual([0, 0]);
    expect(separationOffset('a', [0, 0, 0], [{ id: 'a', pos: [0.1, 0, 0] }], FIXED_STEP)).toEqual([0, 0]);
  });

  it('trennt Figuren auf exakt gleicher Stelle deterministisch in entgegengesetzte Richtungen', () => {
    const a = separationOffset('a', [1, 0, 1], [{ id: 'b', pos: [1, 0, 1] }], FIXED_STEP);
    const b = separationOffset('b', [1, 0, 1], [{ id: 'a', pos: [1, 0, 1] }], FIXED_STEP);
    expect(a[0]).toBeGreaterThan(0);
    expect(b[0]).toBeLessThan(0);
  });
});

describe('Rapier-Lauf (#1763)', () => {
  it('erkennt den Hecht-Treffer an einem Nahen, und das Opfer stolpert nach dem Stoß', async () => {
    const attacker = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], selfId: 'a', colliders: [{ kind: 'cuboid', id: 'floor', position: [0, -0.5, 0], half: [20, 0.5, 20] }] });
    const victim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 1.2], selfId: 'b', colliders: [{ kind: 'cuboid', id: 'floor', position: [0, -0.5, 0], half: [20, 0.5, 20] }] });
    const pushes: PushEvent[] = [];
    for (let i = 0; i < 40; i += 1) {
      const nb: PushNeighbor = { id: 'b', pos: victim.getState().pos, vel: victim.getState().vel };
      const res = attacker.step({ moveX: 0, moveZ: 1, jumpHeld: false, jumpPressed: false, actionPressed: i === 2 }, FIXED_STEP, [nb]);
      pushes.push(...res.pushes);
      victim.step(IDLE, FIXED_STEP);
    }
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ fromId: 'a', toId: 'b' });
    victim.queuePush(pushes[0]!);
    const res = victim.step(IDLE, FIXED_STEP);
    expect(isStaggered(res.state)).toBe(true);
    expect(res.state.vel[2]).toBeGreaterThan(1);
    attacker.dispose();
    victim.dispose();
  });

  it('schiebt eine Figur, die in einer anderen steckt, sanft hinaus', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], selfId: 'a', colliders: [{ kind: 'cuboid', id: 'floor', position: [0, -0.5, 0], half: [20, 0.5, 20] }] });
    let last = sim.getState();
    for (let i = 0; i < 40; i += 1) last = sim.step(IDLE, FIXED_STEP, [{ id: 'b', pos: [0.1, 0, 0], vel: [0, 0, 0] }]).state;
    expect(Math.hypot(last.pos[0] - 0.1, last.pos[2])).toBeGreaterThan(DEFAULT_PUSH_CONFIG.bodyRadius * 2 * 0.95);
    sim.dispose();
  });
});


import {
  BLOCK_AIR,
  BLOCK_BAND_OST,
  BLOCK_EIS,
  BLOCK_LEITER,
  BLOCK_PILZ,
  BLOCK_STONE,
  createVoxelCharacterState,
  stepVoxelMotion,
  stepVoxelMotionFrame,
  type VoxelCharacterState,
  type VoxelMotionInput,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

const DT = 1 / 60;
const idle: VoxelMotionInput = { move: [0, 0], sprintHeld: false, jumpPressed: false, jumpHeld: false };

/** Welt: Boden bei y = 0 (Füße auf y = 1); `extra` liefert weitere Blöcke. */
function world(extra: (x: number, y: number, z: number) => number = () => BLOCK_AIR, floor = (x: number) => BLOCK_STONE) {
  return (x: number, y: number, z: number): number => {
    if (y === 0) return floor(x);
    return extra(x, y, z);
  };
}

function run(state: VoxelCharacterState, steps: number, input: (i: number, s: VoxelCharacterState) => VoxelMotionInput, getBlock: ReturnType<typeof world>) {
  let s = state;
  const trace: VoxelCharacterState[] = [];
  for (let i = 0; i < steps; i += 1) {
    s = stepVoxelMotion(s, input(i, s), 0, DT, getBlock).state;
    trace.push(s);
  }
  return { s, trace };
}

const settle = (pos: [number, number, number], gb: ReturnType<typeof world>) => run(createVoxelCharacterState(pos), 20, () => idle, gb).s;
// Kamera-Yaw 0: move [0, 1] (vorwärts) = -Z, move [1, 0] = +X
const east: VoxelMotionInput = { ...idle, move: [1, 0] };

describe('Voxel-Bewegung mit festem Schritt (Welten M7)', () => {
  it('steht still auf dem Boden und rechnet feste 60-Hz-Schritte aus der Bilddauer', () => {
    const gb = world();
    const s = settle([0.5, 1.5, 0.5], gb);
    expect(s.grounded).toBe(true);
    expect(s.pos[1]).toBeCloseTo(1, 3);
    const f = stepVoxelMotionFrame(s, 0, idle, 0, 1 / 30, gb);
    expect(f.steps).toBe(2);
    expect(stepVoxelMotionFrame(s, 0, idle, 0, 0.004, gb).steps).toBe(0);
  });

  it('Coyote-Zeit: kurz nach der Kante geht der Sprung noch, später nicht', () => {
    const gb = world(undefined, (x) => (x < 3 ? BLOCK_STONE : BLOCK_AIR));
    const start = settle([2.5, 1, 0.5], gb);
    // Direkt nach dem Verlassen der Kante: Sprung wirkt (vy springt nach oben)
    let s = start;
    for (let i = 0; i < 60 && s.grounded; i += 1) s = stepVoxelMotion(s, { ...east, sprintHeld: true }, 0, DT, gb).state;
    for (let i = 0; i < 60 && s.pos[0] < 3.35; i += 1) s = stepVoxelMotion(s, { ...east, sprintHeld: true }, 0, DT, gb).state;
    expect(s.grounded).toBe(false);
    const early = stepVoxelMotion(s, { ...east, jumpPressed: true, jumpHeld: true }, 0, DT, gb);
    expect(early.jumped).toBe(true);
    let late = s;
    for (let i = 0; i < 12; i += 1) late = stepVoxelMotion(late, east, 0, DT, gb).state;
    expect(stepVoxelMotion(late, { ...east, jumpPressed: true, jumpHeld: true }, 0, DT, gb).jumped).toBe(false);
  });

  it('Sprungpuffer: kurz vor der Landung gedrückt springt sofort los', () => {
    const gb = world();
    let s = createVoxelCharacterState([0.5, 1.08, 0.5]);
    let jumped = false;
    for (let i = 0; i < 40; i += 1) {
      const r = stepVoxelMotion(s, i === 0 ? { ...idle, jumpPressed: true, jumpHeld: true } : { ...idle, jumpHeld: true }, 0, DT, gb);
      s = r.state;
      jumped ||= r.jumped;
      if (jumped) break;
    }
    expect(jumped).toBe(true);
  });

  it('variable Sprunghöhe: Antippen springt niedriger als Halten', () => {
    const gb = world();
    const height = (hold: number) => {
      let s = settle([0.5, 1, 0.5], gb);
      let top = s.pos[1];
      for (let i = 0; i < 90; i += 1) {
        s = stepVoxelMotion(s, { ...idle, jumpPressed: i === 0, jumpHeld: i < hold }, 0, DT, gb).state;
        top = Math.max(top, s.pos[1]);
      }
      return top - 1;
    };
    const tap = height(2);
    const held = height(60);
    expect(held).toBeGreaterThan(1.3);
    expect(held).toBeLessThan(2.0);
    expect(tap).toBeLessThan(held * 0.6);
  });

  it('Eis: viel längerer Auslauf als auf Stein', () => {
    const slide = (floorId: number) => {
      const gb = world(undefined, () => floorId);
      let s = settle([0.5, 1, 0.5], gb);
      for (let i = 0; i < 40; i += 1) s = stepVoxelMotion(s, east, 0, DT, gb).state;
      const x0 = s.pos[0];
      for (let i = 0; i < 90; i += 1) s = stepVoxelMotion(s, idle, 0, DT, gb).state;
      return s.pos[0] - x0;
    };
    expect(slide(BLOCK_EIS)).toBeGreaterThan(slide(BLOCK_STONE) * 3);
  });

  it('Sprungpilz: federt von oben ab, gedrückte Sprungtaste höher', () => {
    const gb = world(undefined, () => BLOCK_PILZ);
    const peak = (hold: boolean) => {
      let s = createVoxelCharacterState([0.5, 4, 0.5]);
      let bounced = false;
      let top = 0;
      let landed = false;
      for (let i = 0; i < 200; i += 1) {
        const r = stepVoxelMotion(s, { ...idle, jumpHeld: hold }, 0, DT, gb);
        s = r.state;
        bounced ||= r.bounced;
        if (bounced) top = Math.max(top, s.pos[1]);
        landed ||= s.grounded;
      }
      expect(bounced).toBe(true);
      return top - 1;
    };
    expect(peak(false)).toBeGreaterThan(3);
    expect(peak(true)).toBeGreaterThan(peak(false) + 1.5);
  });

  it('Förderband trägt die stehende Figur mit Bandtempo', () => {
    const gb = world(undefined, () => BLOCK_BAND_OST);
    const s0 = settle([0.5, 1, 0.5], gb);
    const { s } = run(s0, 60, () => idle, gb);
    expect(s.pos[0] - s0.pos[0]).toBeGreaterThan(2.3);
    expect(s.pos[0] - s0.pos[0]).toBeLessThan(2.8);
  });

  it('Leiter: nach vorn steuern klettert, oben geht es auf die Kante', () => {
    // Leiterspalte bei (3, 1..4, 0) mit Blick nach -Z? Figur steht bei z = 1.5 vor dem Block z = 0; vorwärts = -Z
    const ladderTop = 5;
    const gb = world((x, y, z) => (x === 3 && z === 0 && y >= 1 && y <= ladderTop ? BLOCK_LEITER : BLOCK_AIR));
    const s0 = settle([3.5, 1, 1.3], gb);
    const climb: VoxelMotionInput = { ...idle, move: [0, 1] };
    let s = s0;
    let climbed = false;
    let done = false;
    for (let i = 0; i < 240 && !done; i += 1) {
      s = stepVoxelMotion(s, climb, 0, DT, gb).state;
      if (s.motion?.ladder?.active) climbed = true;
      done = climbed && !s.motion?.ladder?.active;
    }
    expect(climbed).toBe(true);
    // oben hüpft die Figur auf die Oberkante der Leiterspalte und bleibt dort stehen
    for (let i = 0; i < 60; i += 1) s = stepVoxelMotion(s, idle, 0, DT, gb).state;
    expect(s.grounded).toBe(true);
    expect(s.pos[1]).toBeCloseTo(ladderTop + 1, 2);
    expect(s.pos[2]).toBeLessThan(1);
  });

  it('Hecht: Aktionsflanke trägt weit nach vorn, mit Abklingzeit', () => {
    const gb = world();
    let s = settle([0.5, 1, 0.5], gb);
    const x0 = s.pos[0];
    let dived = 0;
    for (let i = 0; i < 30; i += 1) {
      const r = stepVoxelMotion(s, { ...east, actionPressed: i === 0 || i === 3 }, 0, DT, gb);
      s = r.state;
      if (r.dived) dived += 1;
    }
    expect(dived).toBe(1);
    expect(s.pos[0] - x0).toBeGreaterThan(2.5);
  });

  it('Kante: fallend an einer Zwei-Block-Kante greift die Figur und zieht sich hoch', () => {
    // Block-Mauer 2 hoch bei z = 0, x = 0..8 (Oberkante y = 3); Figur springt von z = 1.3 dagegen
    const gb = world((x, y, z) => (z === 0 && y >= 1 && y <= 2 ? BLOCK_STONE : BLOCK_AIR));
    let s = settle([3.5, 1, 1.3], gb);
    let hung = false;
    let top = false;
    for (let i = 0; i < 150; i += 1) {
      s = stepVoxelMotion(s, { ...idle, move: i < 60 ? [0, 1] : [0, 0], jumpPressed: i === 0, jumpHeld: i < 25 }, 0, DT, gb).state;
      if (s.motion?.ledge?.mode === 'hang') hung = true;
      if (s.grounded && s.pos[1] > 2.9) top = true;
    }
    expect(hung).toBe(true);
    expect(top).toBe(true);
    expect(s.pos[1]).toBeCloseTo(3, 2);
    expect(s.pos[2]).toBeLessThan(0.95);
  });

  it('Wandsprung: an einer hohen Wand springt die Figur ab, Wand zählt als Kontakt', () => {
    const gb = world((x, y) => (x === 4 && y >= 1 && y <= 12 ? BLOCK_STONE : BLOCK_AIR));
    let s = settle([3.7, 1, 0.5], gb);
    for (let i = 0; i < 6; i += 1) s = stepVoxelMotion(s, { ...idle, jumpPressed: i === 0, jumpHeld: true, move: [1, 0] }, 0, DT, gb).state;
    let wallJumped = false;
    for (let i = 0; i < 40 && !wallJumped; i += 1) {
      const r = stepVoxelMotion(s, { ...idle, move: [1, 0], jumpPressed: i > 8, jumpHeld: true }, 0, DT, gb);
      s = r.state;
      wallJumped ||= r.wallJumped;
    }
    expect(wallJumped).toBe(true);
    expect(s.vel[0]).toBeLessThan(0);
  });

  it('alte Stände ohne Bewegungszustand laufen weiter', () => {
    const gb = world();
    const legacy = { pos: [0.5, 1, 0.5] as const, vel: [0, 0, 0] as const, grounded: true, inWater: false, coyoteTimer: 0, jumpBufferTimer: 0 };
    const r = stepVoxelMotion({ pos: [...legacy.pos], vel: [...legacy.vel], grounded: true, inWater: false, coyoteTimer: 0, jumpBufferTimer: 0 }, east, 0, DT, gb);
    expect(r.state.pos[0]).toBeGreaterThan(0.5);
    expect(r.state.motion).toBeDefined();
  });
});

describe('Stufensteigen (Wunsch Cornelius 18.12.2026)', () => {
  const step = (x: number, y: number, z: number) => (y === 1 && x >= 3 ? BLOCK_STONE : BLOCK_AIR);

  it('läuft ohne Sprung auf einen Block von einer Blockhöhe', () => {
    const gb = world(step);
    const start = settle([0.5, 1, 0.5], gb);
    const { s } = run(start, 120, () => east, gb);
    expect(s.pos[0]).toBeGreaterThan(3.5);
    expect(s.pos[1]).toBeCloseTo(2, 1);
    expect(s.grounded).toBe(true);
  });

  it('zwei Blöcke hoch bleiben eine Wand', () => {
    const gb = world((x, y) => (y <= 2 && x >= 3 ? BLOCK_STONE : BLOCK_AIR));
    const start = settle([0.5, 1, 0.5], gb);
    const { s } = run(start, 120, () => east, gb);
    expect(s.pos[0]).toBeLessThan(3);
    expect(s.pos[1]).toBeCloseTo(1, 1);
  });

  it('mit zu niedriger Decke wird nicht gestiegen', () => {
    const gb = world((x, y) => (x >= 3 && (y === 1 || y === 3) ? BLOCK_STONE : BLOCK_AIR));
    const start = settle([0.5, 1, 0.5], gb);
    const { s } = run(start, 120, () => east, gb);
    expect(s.pos[0]).toBeLessThan(3);
  });

  it('stepUp: 0 schaltet es ab', () => {
    const gb = world(step);
    let s = settle([0.5, 1, 0.5], gb);
    for (let i = 0; i < 120; i += 1) s = stepVoxelMotion(s, east, 0, DT, gb, { stepUp: 0 }).state;
    expect(s.pos[0]).toBeLessThan(3);
  });
});

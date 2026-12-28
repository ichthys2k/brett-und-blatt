import {
  BLOCK_AIR,
  BLOCK_BAND_OST,
  BLOCK_EIS,
  BLOCK_LEITER,
  BLOCK_PILZ,
  BLOCK_STONE,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_TREPPE_PLANKEN,
  BLOCK_TUER_HOLZ,
  BLOCK_ZAUN_HOLZ,
  META_OPEN,
  META_TOP,
  createVoxelCharacterState,
  makeMeta,
  type VoxelBlockQuery,
  stepVoxelMotion,
  stepVoxelMotionFrame,
  stepLiftOffset,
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

  const mauer = world((x, y, z) => (z === 0 && y >= 1 && y <= 2 ? BLOCK_STONE : BLOCK_AIR));
  const forward: VoxelMotionInput = { ...idle, move: [0, 1] };

  it('Kante: ohne Sprung wird nie gegriffen, auch nicht beim Fallen an der Wand', () => {
    const { trace } = run(createVoxelCharacterState([3.5, 2.6, 1.3]), 90, () => forward, mauer);
    expect(trace.some((t) => t.motion?.ledge?.mode === 'hang')).toBe(false);
  });

  it('Kante: ohne weiter zur Wand zu steuern bleibt die Figur hängen', () => {
    let hung = false;
    const { s } = run(
      settle([3.5, 1, 1.3], mauer),
      200,
      (i, state) => {
        hung ||= state.motion?.ledge?.mode === 'hang';
        return { ...idle, move: hung ? [0, 0] : [0, 1], jumpPressed: i === 0, jumpHeld: i < 25 };
      },
      mauer,
    );
    expect(s.motion?.ledge?.mode).toBe('hang');
  });

  it('Kante: ein einzelner Block wird nicht gegriffen', () => {
    const block = world((x, y, z) => (z === 0 && y === 1 ? BLOCK_STONE : BLOCK_AIR));
    for (const z of [1.3, 1.6, 2, 2.6]) {
      const { trace } = run(settle([3.5, 1, z], block), 90, (i) => ({ ...forward, jumpPressed: i === 0, jumpHeld: i < 25 }), block);
      expect(trace.some((t) => (t.motion?.ledge?.mode ?? 'none') !== 'none')).toBe(false);
    }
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

  describe('Blockformen (#1843)', () => {
    /** Welt mit Zustand: `blocks` und `metas` je Zelle "x,y,z". */
    function shaped(blocks: Record<string, number>, metas: Record<string, number> = {}): VoxelBlockQuery {
      const q = ((x: number, y: number, z: number) => (y === 0 ? BLOCK_STONE : (blocks[`${x},${y},${z}`] ?? BLOCK_AIR))) as VoxelBlockQuery;
      q.meta = (x, y, z) => metas[`${x},${y},${z}`] ?? 0;
      return q;
    }

    it('Treppe und Halbstufe: ohne Springen hinauf bis auf einen ganzen Block', () => {
      // Nach Osten: x = 2 Halbstufe, x = 3 Treppe (steigt nach Osten an), x = 4 Stein (Oberkante y = 2)
      const blocks: Record<string, number> = { '2,1,0': BLOCK_HALBSTUFE_PLANKEN, '3,1,0': BLOCK_TREPPE_PLANKEN };
      for (let x = 4; x < 12; x += 1) blocks[`${x},1,0`] = BLOCK_STONE;
      const gb = shaped(blocks, { '3,1,0': makeMeta(1) });
      const start = settle([0.5, 1, 0.5], gb);
      const { s, trace } = run(start, 120, () => east, gb);
      expect(trace.some((t) => t.pos[1] > 1.4 && t.pos[1] < 1.6)).toBe(true);
      expect(s.pos[0]).toBeGreaterThan(4.2);
      expect(s.pos[1]).toBeCloseTo(2, 3);
      expect(trace.every((t) => t.vel[1] < 4)).toBe(true); // nie gesprungen
    });

    it('zwei ganze Blöcke bleiben ohne Sprung eine Wand', () => {
      const gb = shaped({ '2,1,0': BLOCK_STONE, '2,2,0': BLOCK_STONE });
      const { s } = run(settle([0.5, 1, 0.5], gb), 90, () => east, gb);
      expect(s.pos[0]).toBeLessThan(2);
      expect(s.pos[1]).toBeCloseTo(1, 3);
    });

    it('obere Halbstufe unter einem Block ist Decke, nicht Stufe', () => {
      const gb = shaped({ '2,1,0': BLOCK_HALBSTUFE_PLANKEN, '2,2,0': BLOCK_STONE }, { '2,1,0': META_TOP });
      const { s } = run(settle([0.5, 1, 0.5], gb), 90, () => east, gb);
      expect(s.pos[0]).toBeLessThan(2);
    });

    it('Zaun hält auf, auch mit Anlauf, Springen und Halten der Sprungtaste', () => {
      const blocks: Record<string, number> = {};
      for (let z = -3; z <= 3; z += 1) blocks[`3,1,${z}`] = BLOCK_ZAUN_HOLZ;
      const gb = shaped(blocks);
      const { s, trace } = run(settle([0.5, 1, 0.5], gb), 240, (i) => ({ ...east, sprintHeld: true, jumpPressed: i % 20 === 0, jumpHeld: true }), gb);
      expect(trace.some((t) => t.pos[1] > 1.8)).toBe(true); // gesprungen
      expect(s.pos[0]).toBeLessThan(3.4);
      expect(trace.every((t) => t.pos[0] < 3 + 6 / 16)).toBe(true);
    });

    it('geschlossene Tür hält auf, offene lässt durch', () => {
      const door = { '2,1,0': BLOCK_TUER_HOLZ, '2,2,0': BLOCK_TUER_HOLZ };
      // Blick nach Osten: Türblatt am Westrand der Zelle
      const closed = shaped(door, { '2,1,0': makeMeta(1), '2,2,0': makeMeta(1, true) });
      expect(run(settle([0.5, 1, 0.5], closed), 90, () => east, closed).s.pos[0]).toBeLessThan(2);
      const open = shaped(door, { '2,1,0': makeMeta(1) | META_OPEN, '2,2,0': makeMeta(1, true) | META_OPEN });
      expect(run(settle([0.5, 1, 0.5], open), 90, () => east, open).s.pos[0]).toBeGreaterThan(3);
    });

    it('wer in einer geschlossenen Tür steht, kommt heraus (klemmt nicht)', () => {
      const door = { '2,1,0': BLOCK_TUER_HOLZ, '2,2,0': BLOCK_TUER_HOLZ };
      const gb = shaped(door, { '2,1,0': makeMeta(1), '2,2,0': makeMeta(1, true) });
      // Mitten im Türblatt (x 2..2,19)
      const { s } = run(createVoxelCharacterState([2.1, 1, 0.5]), 60, () => east, gb);
      expect(s.pos[0]).toBeGreaterThan(2.5);
    });
  });
});

describe('Schwimmen in Fließwasser (Welten-Ausbau 3.B, #1848)', () => {
  /** Rinne entlang +X auf dem Boden (Füße auf y = 1) mit Fließwasser der Stufe `level(x)` in Zeile y = 1. */
  function stream(level: (x: number) => number) {
    const gb = world() as VoxelBlockQuery;
    gb.fluid = (x, y) => (y === 1 || y === 2 ? level(x) : 0);
    return gb;
  }

  it('tiefes Fließwasser gilt als Wasser, die Strömung schiebt waagerecht mit, nie nach unten', () => {
    // Zwei Zeilen fallendes Wasser (16 = fällt): Körper ganz im Wasser, aber ohne Strömung.
    const falling = world() as VoxelBlockQuery;
    falling.fluid = (_x, y) => (y === 1 || y === 2 ? 8 | 16 : 0);
    const f = run(createVoxelCharacterState([0.5, 1.2, 0.5]), 30, () => idle, falling).s;
    expect(f.inWater).toBe(true);
    expect(Math.abs(f.pos[0] - 0.5)).toBeLessThan(1e-6);
    // Gefälle nach +X: Stufe 7 bei x = 0, 6 bei x = 1 …
    const gb = world() as VoxelBlockQuery;
    gb.fluid = (x, y) => (y === 1 ? Math.max(1, 7 - Math.floor(x)) : y === 2 ? 8 | 16 : 0);
    const s0 = createVoxelCharacterState([0.5, 1.2, 0.5]);
    const r = run(s0, 60, () => idle, gb);
    expect(r.s.inWater).toBe(true);
    expect(r.s.pos[0]).toBeGreaterThan(0.9);
    expect(r.s.pos[0]).toBeLessThan(0.5 + 1.2);
    expect(Math.abs(r.s.pos[2] - 0.5)).toBeLessThan(1e-6);
    // Niemand wird hinuntergedrückt: nie schneller nach unten als im stehenden Wasser (Grenze 3,2 m/s).
    for (const t of r.trace) expect(t.vel[1]).toBeGreaterThanOrEqual(-3.2);
  });

  it('knöcheltiefes Fließwasser lässt einen weiter laufen (kein Schwimmen)', () => {
    const gb = stream(() => 1);
    const s = settle([0.5, 1.5, 0.5], gb);
    expect(s.inWater).toBe(false);
    expect(s.grounded).toBe(true);
  });

  it('Auftauchen geht auch im Fließwasser (niemand ertrinkt)', () => {
    const gb = stream(() => 7);
    const up = { ...idle, jumpHeld: true };
    const r = run(createVoxelCharacterState([0.5, 1.0, 0.5]), 40, () => up, gb);
    expect(r.trace.some((t) => t.vel[1] > 1)).toBe(true);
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

  it('die Darstellung steigt gleitend: kein Höhensprung zwischen zwei Schritten', () => {
    const gb = world(step);
    let prev = settle([0.5, 1, 0.5], gb);
    let lift = 0;
    const shown = [prev.pos[1]];
    for (let i = 0; i < 120; i += 1) {
      const next = stepVoxelMotion(prev, east, 0, DT, gb).state;
      lift = stepLiftOffset(lift, prev, next, DT);
      shown.push(next.pos[1] + lift);
      prev = next;
    }
    expect(Math.max(...shown.slice(1).map((y, i) => y - shown[i]!))).toBeLessThan(0.15);
    expect(shown.at(-1)).toBeCloseTo(2, 2);
  });

  it('stepUp: 0 schaltet es ab', () => {
    const gb = world(step);
    let s = settle([0.5, 1, 0.5], gb);
    for (let i = 0; i < 120; i += 1) s = stepVoxelMotion(s, east, 0, DT, gb, { stepUp: 0 }).state;
    expect(s.pos[0]).toBeLessThan(3);
  });
});

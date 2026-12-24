import { describe, expect, it } from 'vitest';
import { emptyWorldInput, decodePushPayload, encodePushPayload, WorldPushGuard, type WorldInput } from '@brett-und-blatt/welt3d/light';
import { COYOTE_TIME_MS, JUMP_BUFFER_MS } from '@brett-und-blatt/physik3d/character';
import {
  ARENA_HALF,
  BAR_HEIGHT,
  BASE_RADIUS,
  CARRY_CAP,
  DROP_LOCK_MS,
  ITEM_TOTAL,
  SAMMEL_CONFIG,
  SAMMEL_STEP,
  adoptBots,
  applyIncomingShove,
  applySammelEvent,
  barAngle,
  beltVelocity,
  buildField,
  buildMechanicBoxes,
  createSammelState,
  gatePosition,
  groundHeightAt,
  hazardPush,
  isAcceptableSammelEvent,
  isSammelPushWire,
  isValidSammelEvent,
  isValidSammelSnapshot,
  itemSpot,
  mergeSammelSnapshot,
  snapshotFromState,
  surfaceAt,
  windAt,
  worldModule,
  type Field,
  type SammelEvent,
  type SammelState,
} from '../src';

const SEED = 'mechanik';
const none = new Map<string, WorldInput>();
const input = (patch: Partial<WorldInput>): ReadonlyMap<string, WorldInput> => new Map([['p0', { ...emptyWorldInput(), ...patch }]]);

function run(state: SammelState, steps: number, inputs: ReadonlyMap<string, WorldInput> | ((i: number, s: SammelState) => ReadonlyMap<string, WorldInput>) = none) {
  let s = state;
  const events: SammelEvent[] = [];
  for (let i = 0; i < steps; i += 1) {
    const r = worldModule.step(s, typeof inputs === 'function' ? inputs(i, s) : inputs, SAMMEL_STEP);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/** Stellt die Figur `id` an eine Stelle (auf den Boden, wenn nichts anderes gesagt wird). */
function place(state: SammelState, id: string, pos: [number, number, number], extra: Record<string, unknown> = {}): SammelState {
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, pos, vel: [0, 0, 0], grounded: pos[1] <= groundHeightAt(buildField(state.seed, state.island), pos[0], pos[2]), ...extra } : p)) };
}

const WINTER = { island: 'winter' };
const winter = (): Field => buildField(SEED, 'winter');
const player = (s: SammelState, id = 'p0') => s.players.find((p) => p.id === id)!;
const field = (): Field => buildField(SEED);
/** Freie, ebene Stelle: Im Miteinander steht an den Teamplätzen nichts; `dx`, `dz` versetzen davon. */
const open = (dx = 0, dz = 0, y = 0): [number, number, number] => [field().bases[0]![0] + dx, y, field().bases[0]![1] + dz];

describe('Sammelfieber: neues Level (Bewegungskern)', () => {
  it('baut Eis, Bänder, Sprungfeld, Aufwind, Balken, Tor und Turm deterministisch aus dem Seed', () => {
    const f = field();
    expect(winter().ice.length).toBeGreaterThan(0);
    expect(winter().gates.length).toBe(2);
    expect(f.belts.length).toBe(2);
    expect(f.pads.length).toBeGreaterThan(0);
    expect(f.winds.length).toBeGreaterThan(0);
    expect(f.bars.length).toBe(2);
    expect(f.podiums.length).toBe(2);
    expect(JSON.stringify(buildField(SEED))).toBe(JSON.stringify(f));
    const frames = new Set<string>();
    for (let i = 0; i < 24; i += 1) {
      const g = buildField(`lage-${i}`);
      frames.add(`${g.rot}/${g.mirror}`);
      expect(g.items).toHaveLength(ITEM_TOTAL);
      // alles liegt auf der Insel
      for (const r of [...g.ice, ...g.belts, ...g.podiums]) {
        expect(Math.abs(r.x) + r.hx).toBeLessThanOrEqual(ARENA_HALF + 1e-6);
        expect(Math.abs(r.z) + r.hz).toBeLessThanOrEqual(ARENA_HALF + 1e-6);
      }
      // Gold auf dem Turm liegt auf der Oberseite, alles andere am Boden
      for (const it of g.items) {
        const top = groundHeightAt(g, it.x, it.z);
        expect(it.y ?? 0).toBe(top);
        if (it.spot !== 'regen') expect(Math.hypot(it.x, it.z)).toBeGreaterThan(BASE_RADIUS);
      }
      expect(g.items.filter((i) => i.spot === 'turm')).toHaveLength(4);
      expect(buildMechanicBoxes(g).every((b) => [...b.at, ...b.size].every(Number.isFinite))).toBe(true);
    }
    expect(frames.size).toBeGreaterThan(3);
  });

  it('liefert Oberflächen und Wind als Funktion der Lage', () => {
    const f = field();
    const ice = winter().ice[0]!;
    expect(surfaceAt(winter(), ice.x, ice.z, 0)?.friction).toBeLessThan(0.3);
    const pad = f.pads[0]!;
    expect(surfaceAt(f, pad.x, pad.z, 0)?.bounce).toBeGreaterThan(8);
    expect(surfaceAt(f, 0, 0, 0)).toBeNull();
    const w = f.winds[0]!;
    expect(windAt(f, w.x, 1, w.z)?.[1]).toBeGreaterThan(24);
    expect(windAt(f, w.x, w.top + 1, w.z)).toBeNull();
    expect(windAt(f, 0, 1, 0)).toBeNull();
  });

  it('Wechselband kehrt im Takt der Spielzeit um, feste Bänder nicht', () => {
    const f = field();
    const wechsel = winter().belts.find((b) => b.periodMs)!;
    const fest = f.belts.find((b) => !b.periodMs)!;
    const a = beltVelocity(wechsel, 100);
    const b = beltVelocity(wechsel, wechsel.periodMs! * 0.75);
    expect(a[0] * b[0] + a[1] * b[1]).toBeLessThan(0);
    expect(beltVelocity(fest, 100)).toEqual(beltVelocity(fest, 7000));
  });
});

describe('Sammelfieber: Spielerbewegung (Profil precise, fester 60-Hz-Schritt)', () => {
  it('zerlegt längere Zeitschritte in feste 1/60-Schritte', () => {
    const s0 = createSammelState(1, {}, SEED);
    const forward = input({ move: [1, 0], sprintHeld: true });
    const a = worldModule.step(s0, forward, 0.05).state;
    const b = run(s0, 3, forward).state;
    expect(player(a).pos[0]).toBeCloseTo(player(b).pos[0], 2);
    expect(player(a).vel[0]).toBeCloseTo(player(b).vel[0], 2);
    expect(a.elapsedMs).toBeCloseTo(b.elapsedMs, 3);
    // gleiche Eingabe, gleiche Folge
    const again = run(s0, 3, forward).state;
    expect(JSON.stringify(again)).toBe(JSON.stringify(b));
  });

  it('Sprint ist schneller als Gehen', () => {
    const s0 = place(createSammelState(1, {}, SEED), 'p0', open(-2));
    const walk = run(s0, 30, input({ move: [1, 0] })).state;
    const sprint = run(s0, 30, input({ move: [1, 0], sprintHeld: true })).state;
    expect(player(sprint).pos[0]).toBeGreaterThan(player(walk).pos[0] + 0.4);
    expect(Math.hypot(...player(walk).vel)).toBeLessThanOrEqual(SAMMEL_CONFIG.walkSpeed + 1e-6);
  });

  it('variable Sprunghöhe: kurz getippt springt niedriger als gehalten', () => {
    const s0 = place(createSammelState(1, {}, SEED), 'p0', open(-2));
    const apex = (hold: number) => {
      let s = s0;
      let top = 0;
      for (let i = 0; i < 90; i += 1) {
        s = worldModule.step(s, i < hold ? input({ jumpHeld: true, jumpPressed: i === 0 }) : none, SAMMEL_STEP).state;
        top = Math.max(top, player(s).pos[1]);
      }
      return top;
    };
    expect(apex(30)).toBeGreaterThan(apex(3) + 0.5);
    expect(apex(30)).toBeGreaterThan(1.2);
  });

  it('Coyote-Zeit: kurz nach dem Verlassen der Kante geht der Sprung noch, danach nicht', () => {
    const f = field();
    const t = f.podiums[0]!;
    // oben am Rand stehend losgehen (+x), dann Sprung nach n Schritten in der Luft
    const jumpAfter = (airSteps: number) => {
      let s = place(createSammelState(1, {}, SEED), 'p0', [t.x + t.hx - 0.05, t.top, t.z]);
      s = run(s, 2).state;
      s = { ...s, camera: 'topdown' };
      // seitlich vom Turm herunter laufen (Weltachse +x)
      let left = -1;
      for (let i = 0; i < 90 && left < 0; i += 1) {
        s = worldModule.step(s, input({ move: [1, 0] }), SAMMEL_STEP).state;
        if (!player(s).grounded) left = i;
      }
      expect(left).toBeGreaterThanOrEqual(0);
      for (let i = 0; i < airSteps; i += 1) s = worldModule.step(s, input({ move: [1, 0] }), SAMMEL_STEP).state;
      const before = player(s).vel[1];
      s = worldModule.step(s, input({ move: [1, 0], jumpPressed: true, jumpHeld: true }), SAMMEL_STEP).state;
      return player(s).vel[1] - before;
    };
    // innerhalb der Coyote-Zeit gibt der Sprung einen Aufwärtsimpuls ...
    expect(jumpAfter(2)).toBeGreaterThan(5);
    // ... weit danach (> 120 ms) nicht mehr
    expect(jumpAfter(Math.ceil((COYOTE_TIME_MS + 150) / (SAMMEL_STEP * 1000)))).toBeLessThan(1);
  });

  it('Sprungpuffer: kurz vor der Landung gedrückt springt sofort wieder ab', () => {
    let s = place(createSammelState(1, {}, SEED), 'p0', open(-2, 0, 3), { grounded: false });
    // im Fall: nach dem Sprungdruck in der Luft landet die Figur und springt im selben Schritt los
    let pressed = false;
    let rebounded = false;
    for (let i = 0; i < 120 && !rebounded; i += 1) {
      const y = player(s).pos[1];
      const press = !pressed && y < 0.6 && player(s).vel[1] < 0;
      if (press) pressed = true;
      s = worldModule.step(s, press ? input({ jumpPressed: true, jumpHeld: true }) : input({ jumpHeld: pressed }), SAMMEL_STEP).state;
      if (pressed && player(s).vel[1] > 5) rebounded = true;
    }
    expect(pressed).toBe(true);
    expect(rebounded).toBe(true);
    expect(JUMP_BUFFER_MS).toBeGreaterThan(50);
  });

  it('Eis: nach dem Loslassen rutscht die Figur deutlich weiter als auf der Wiese', () => {
    const f = winter();
    // Der Rutschgang (ohne Drehbalken), der Länge nach.
    const ice = f.ice.find((i) => i.id === 'eis2')!;
    const alongX = ice.hx > ice.hz;
    const coast = (x: number, z: number, dir: [number, number] = [1, 0], ticks = 60) => {
      let s = place(createSammelState(1, WINTER, SEED), 'p0', [x, 0, z]);
      s = run(s, ticks, input({ move: dir })).state; // laufen und Tempo aufbauen
      const x0 = player(s).pos[0];
      const z0 = player(s).pos[2];
      s = run(s, 90).state; // loslassen
      return Math.hypot(player(s).pos[0] - x0, player(s).pos[2] - z0);
    };
    // Bahnen weit weg von allem anderen: Eis (Mitte) und Wiese (Ecke)
    const onIce = alongX ? coast(ice.x - ice.hx * 0.9, ice.z, [1, 0], 40) : coast(ice.x, ice.z + ice.hz * 0.9, [0, 1], 40);
    const onGrass = coast(f.bases[0]![0] - 3, f.bases[0]![1]);
    expect(onGrass).toBeLessThan(0.6);
    expect(onIce).toBeGreaterThan(onGrass + 0.8);
  });

  it('Förderband trägt eine stehende Figur mit', () => {
    const f = field();
    const belt = f.belts.find((b) => !b.periodMs)!;
    let s = place(createSammelState(1, {}, SEED), 'p0', [belt.x, 0, belt.z]);
    const [vx, vz] = beltVelocity(belt, 0);
    s = run(s, 30).state;
    const moved = Math.hypot(player(s).pos[0] - belt.x, player(s).pos[2] - belt.z);
    expect(moved).toBeGreaterThan(Math.hypot(vx, vz) * 0.5 * 0.8);
    // in Bandrichtung
    const dot = (player(s).pos[0] - belt.x) * vx + (player(s).pos[2] - belt.z) * vz;
    expect(dot).toBeGreaterThan(0);
  });

  it('Sprungfeld: Landung aus der Höhe federt die Figur deutlich hoch (mit Sprungtaste höher)', () => {
    const f = field();
    const pad = f.pads[0]!;
    const bounce = (held: boolean) => {
      let s = place(createSammelState(1, {}, SEED), 'p0', [pad.x, 3, pad.z], { grounded: false });
      let top = 0;
      let bounced = false;
      for (let i = 0; i < 150; i += 1) {
        const r = worldModule.step(s, held ? input({ jumpHeld: true }) : none, SAMMEL_STEP);
        s = r.state;
        if (r.events.some((e) => e.type === 'bounce')) bounced = true;
        if (bounced) top = Math.max(top, player(s).pos[1]);
      }
      return { top, bounced };
    };
    const a = bounce(false);
    const b = bounce(true);
    expect(a.bounced).toBe(true);
    expect(a.top).toBeGreaterThan(2.2);
    expect(b.top).toBeGreaterThan(a.top + 0.8);
  });

  it('Aufwind: in der Windzone steigt die Figur über Körpergröße hinaus und kommt heraus gesteuert wieder herunter', () => {
    const f = field();
    const w = f.winds[0]!;
    let s = place(createSammelState(1, {}, SEED), 'p0', [w.x, 0, w.z]);
    let top = 0;
    for (let i = 0; i < 120; i += 1) {
      s = worldModule.step(s, none, SAMMEL_STEP).state;
      top = Math.max(top, player(s).pos[1]);
    }
    expect(top).toBeGreaterThan(3.5);
    // aus der Säule heraus laufen (auf der Wiese neben Turm und Säule: weg vom Mittelpunkt der Anlage)
    const away = Math.hypot(w.x, w.z) > 0 ? [w.x / Math.hypot(w.x, w.z), -w.z / Math.hypot(w.x, w.z)] : [1, 0];
    for (let i = 0; i < 300; i += 1) s = worldModule.step(s, input({ move: [away[0]!, away[1]!] }), SAMMEL_STEP).state;
    expect(player(s).grounded).toBe(true);
  });
});

describe('Sammelfieber: Podest (Turm), Leiter und Kante', () => {
  it('Wände des Turms halten die Figur draußen, solange sie am Boden ist', () => {
    const f = field();
    const t = f.podiums[0]!;
    let s = place(createSammelState(1, {}, SEED), 'p0', [t.x + t.hx + 2, 0, t.z]);
    s = run(s, 120, input({ move: [-1, 0], sprintHeld: true })).state;
    expect(player(s).pos[1]).toBe(0);
    // nie im Turm
    expect(Math.abs(player(s).pos[0] - t.x) >= t.hx || Math.abs(player(s).pos[2] - t.z) >= t.hz).toBe(true);
  });

  it('Leiter: Stick nach vorn lässt die Figur an der Wand hoch und oben auf die Turmspitze klettern', () => {
    const f = field();
    const t = f.podiums[0]!;
    const l = t.ladder;
    let s = place(createSammelState(1, {}, SEED), 'p0', [l.x, 0, l.z]);
    let reachedTop = false;
    let maxY = 0;
    s = run(s, 360, (_i, st) => {
      if (player(st).pos[1] >= t.top && player(st).grounded) reachedTop = true;
      maxY = Math.max(maxY, player(st).pos[1]);
      // oben (Zone verlassen) den Stick loslassen, sonst läuft die Figur über die Turmspitze hinweg
      return reachedTop || player(st).pos[1] >= t.top + 0.6 ? none : input({ move: [0, 1] });
    }).state;
    expect(maxY).toBeGreaterThanOrEqual(t.top);
    expect(reachedTop).toBe(true);
    expect(player(s).pos[1]).toBeCloseTo(t.top, 1);
  });

  it('Kante: im Fall an der Turmwand greift die Figur zu und zieht sich hinauf', () => {
    const f = field();
    const t = f.podiums[0]!;
    // an der Ostwand (+x), Füße 0,9 m unter der Kante, gerade fallend
    let s = place(createSammelState(1, {}, SEED), 'p0', [t.x + t.hx + 0.35, t.top - 0.9, t.z], { grounded: false });
    s = { ...s, players: s.players.map((p) => (p.id === 'p0' ? { ...p, vel: [0, -1, 0] as [number, number, number] } : p)) };
    let hung = false;
    for (let i = 0; i < 160; i += 1) {
      s = worldModule.step(s, none, SAMMEL_STEP).state;
      if (player(s).motion.ledge.mode !== 'none') hung = true;
    }
    expect(hung).toBe(true);
    expect(player(s).grounded).toBe(true);
    expect(player(s).pos[1]).toBeCloseTo(t.top, 1);
    expect(groundHeightAt(f, player(s).pos[0], player(s).pos[2])).toBe(t.top);
  });

  it('Gold auf dem Turm lässt sich oben einsammeln, nicht vom Boden aus', () => {
    const f = field();
    const t = f.podiums[0]!;
    const gold = f.items.find((i) => i.spot === 'turm')!;
    let s = place(createSammelState(1, {}, SEED), 'p0', [t.x + t.hx + 0.5, 0, t.z]);
    s = run(s, 20).state;
    expect(player(s).carry).toEqual([]);
    s = place(s, 'p0', [gold.x, t.top, gold.z]);
    s = run(s, 2).state;
    expect(player(s).carry).toContain(gold.id);
  });
});

describe('Sammelfieber: zeitgesteuerte Hindernisse (kein Schaden)', () => {
  it('Balken und Tor sind reine Funktionen der Spielzeit', () => {
    const f = winter();
    const bar = f.bars[0]!;
    expect(barAngle(bar, 1234)).toBe(barAngle(bar, 1234));
    expect(barAngle(bar, 0)).not.toBeCloseTo(barAngle(bar, bar.periodMs / 4), 3);
    const gate = f.gates[0]!;
    const p0 = gatePosition(gate, 0);
    const p1 = gatePosition(gate, 3000);
    expect(Math.hypot(p0[0] - p1[0], p0[1] - p1[1])).toBeGreaterThan(1);
  });

  it('Balkenberührung wirft zurück und lässt stolpern; getragene Mutschel liegt wieder auf dem Feld', () => {
    const f = field();
    const bar = f.bars[0]!;
    // Spielzeit 0: Balken liegt im Winkel `barAngle(bar, 0)`; Figur genau auf dem Balken
    const a = barAngle(bar, 0);
    const spot: [number, number, number] = [bar.x + Math.cos(a) * 2, 0, bar.z + Math.sin(a) * 2];
    const carried = f.items.find((i) => i.spot === 'wiese')!.id;
    let s = place(createSammelState(1, {}, SEED), 'p0', spot, { carry: [carried] });
    s = { ...s, items: s.items.map((i) => (i.id === carried ? { ...i, alive: false, respawnAtMs: 14000 } : i)) };
    expect(hazardPush(f, spot[0], 0, spot[2], 0)).not.toBeNull();
    const r = run(s, 2);
    expect(r.events.some((e) => e.type === 'stumble' && e.by === 'p0' && e.from === bar.id)).toBe(true);
    const drop = r.events.find((e) => e.type === 'drop');
    expect(drop).toBeDefined();
    const after = r.state;
    expect(player(after).carry).not.toContain(carried);
    // das Stück liegt wieder auf dem Feld: nichts geht verloren
    const item = after.items.find((i) => i.id === carried)!;
    expect(item.alive).toBe(true);
    expect(item.at).toBeDefined();
    expect(itemSpot(f, item)!.x).toBeCloseTo(item.at![0], 5);
    expect(Math.hypot(player(after).vel[0], player(after).vel[2])).toBeGreaterThan(3);
    // Stolpern und Erholung: sofort danach kein zweiter Stoß, der Spieler bleibt unverletzt
    expect(player(after).motion.stagger).toBeDefined();
    const again = run(after, 10);
    expect(again.events.filter((e) => e.type === 'drop')).toHaveLength(0);
  });

  it('wer über den Balken springt, wird nicht berührt', () => {
    const f = field();
    const bar = f.bars[0]!;
    const a = barAngle(bar, 0);
    const spot: [number, number, number] = [bar.x + Math.cos(a) * 2, BAR_HEIGHT + 0.3, bar.z + Math.sin(a) * 2];
    expect(hazardPush(f, spot[0], spot[1], spot[2], 0)).toBeNull();
  });

  it('Schiebetor stößt ohne Schaden zurück', () => {
    const f = winter();
    const gate = f.gates[0]!;
    const [gx, gz] = gatePosition(gate, 0);
    const hit = hazardPush(f, gx, 0, gz, 0);
    expect(hit?.source).toBe(gate.id);
    expect(hit!.strength).toBeLessThanOrEqual(9);
    const s = run(place(createSammelState(1, WINTER, SEED), 'p0', [gx, 0, gz]), 2);
    expect(s.events.some((e) => e.type === 'stumble')).toBe(true);
    expect(player(s.state).motion.stagger).toBeDefined();
  });
});

describe('Sammelfieber: Schubsen und Stolpern', () => {
  it('Hecht schubst einen Bot um: er stolpert, lässt höchstens eine Mutschel fallen, der Hechtende bleibt heil', () => {
    const f = field();
    const free = f.items.find((i) => i.spot === 'wiese')!;
    let s = adoptBots(createSammelState(1, {}, SEED), [{ id: 'b0' }]);
    // beide auf einer freien Fläche, Bot trägt zwei Brezeln
    const carried = ['i3', 'i4'];
    s = place(s, 'p0', open());
    s = place(s, 'b0', open(1.2), { carry: carried });
    s = { ...s, items: s.items.map((i) => (carried.includes(i.id) ? { ...i, alive: false, respawnAtMs: 14000 } : i)) };
    expect(free).toBeDefined();
    let events: SammelEvent[] = [];
    let cur = s;
    for (let i = 0; i < 20; i += 1) {
      // der Bot steht still, solange wir ihn nicht berühren: nur den Hecht abwarten
      const r = worldModule.step(cur, input({ move: [1, 0], actionPressed: i === 0 }), SAMMEL_STEP);
      cur = r.state;
      events = events.concat(r.events);
    }
    expect(events.some((e) => e.type === 'stumble' && e.by === 'b0' && e.from === 'p0')).toBe(true);
    const drops = events.filter((e) => e.type === 'drop');
    expect(drops).toHaveLength(1);
    // beide Stücke sind noch da: eines getragen, eines liegt auf dem Feld
    const dropId = (drops[0] as Extract<SammelEvent, { type: 'drop' }>).itemId;
    expect(cur.items.find((i) => i.id === dropId)!.alive).toBe(true);
    expect(carried).toContain(dropId);
    expect(player(cur, 'b0').carry).not.toContain(dropId);
    expect(player(cur).motion.stagger).toBeUndefined();
  });

  it('ein Stolpernder ist in Stolper- und Erholungsphase immun (kein Dauer-Stolpern)', () => {
    let s = createSammelState(1, { bots: '1' }, SEED);
    s = place(s, 'p0', open());
    s = place(s, 'b0', open(0, -2));
    const first = applyIncomingShove(s, 'p0', { fromId: 'x', dir: [1, 0], strength: 5 });
    expect(first.applied).toBe(true);
    const second = applyIncomingShove(first.state, 'p0', { fromId: 'y', dir: [1, 0], strength: 5 });
    expect(second.applied).toBe(false);
    // nach Stolpern (0,6 s) und Erholung (0,4 s) wirkt der nächste Stoß wieder
    const later = run(first.state, 70).state;
    expect(applyIncomingShove(later, 'p0', { fromId: 'y', dir: [1, 0], strength: 5 }).applied).toBe(true);
  });

  it('Stoß von einem anderen Gerät: Opfer lässt höchstens eine Mutschel fallen, Ereignis `drop` ist gültig', () => {
    const f = field();
    const id = f.items.find((i) => i.spot === 'wiese')!.id;
    let s = place(createSammelState(1, {}, SEED), 'p0', open(), { carry: [id, 'i4'] });
    s = { ...s, items: s.items.map((i) => (i.id === id || i.id === 'i4' ? { ...i, alive: false, respawnAtMs: 14000 } : i)) };
    const hit = applyIncomingShove(s, 'p0', { fromId: 'm2', dir: [0, 1], strength: 7 });
    expect(hit.applied).toBe(true);
    expect(player(hit.state).carry).toEqual([id]);
    const drop = hit.events.find((e) => e.type === 'drop')!;
    expect(isValidSammelEvent({ ...drop, by: 'm1' })).toBe(true);
    expect(isAcceptableSammelEvent('m1', { ...drop, by: 'm1' }, 'h')).toBe(true);
    expect(isAcceptableSammelEvent('m2', { ...drop, by: 'm1' }, 'h')).toBe(false);
    // die anderen Geräte legen das Stück wieder aufs Feld
    const other = applySammelEvent(createSammelState(1, {}, SEED), { ...(drop as Extract<SammelEvent, { type: 'drop' }>), by: 'm1' }, 'm9');
    const lying = other.items.find((i) => i.id === (drop as Extract<SammelEvent, { type: 'drop' }>).itemId)!;
    expect(lying.alive).toBe(true);
    expect(lying.at).toBeDefined();
    expect(lying.pickAtMs).toBeGreaterThan(0);
  });

  it('ein fallen gelassenes Stück kann der Stolpernde nicht sofort wieder greifen, später aber jeder', () => {
    const f = field();
    const id = f.items.find((i) => i.spot === 'wiese')!.id;
    let s = place(createSammelState(1, {}, SEED), 'p0', open(), { carry: [id] });
    s = { ...s, items: s.items.map((i) => (i.id === id ? { ...i, alive: false, respawnAtMs: 14000 } : i)) };
    s = applyIncomingShove(s, 'p0', { fromId: 'm2', dir: [0, 1], strength: 4 }).state;
    const lock = (DROP_LOCK_MS / 1000) * 60;
    s = run(s, Math.floor(lock * 0.5)).state;
    expect(player(s).carry).toEqual([]);
    // nach dem Wurf hebt es die erste Figur auf, die darüber steht
    const item = s.items.find((i) => i.id === id)!;
    s = place(s, 'p0', [item.at![0], 0, item.at![1]]);
    s = run(s, 60).state;
    expect(player(s).carry).toEqual([id]);
  });

  it('Anrennen und Hecht auf eine Figur eines anderen Geräts erzeugt einen Stoß-Auftrag, mit Abklingzeit', () => {
    let s = createSammelState(1, {}, SEED);
    s = place(s, 'p0', open());
    s = { ...s, neighbors: [{ id: 'm2', pos: open(1.1), vel: [0, 0, 0] }] };
    const shoves: Extract<SammelEvent, { type: 'shove' }>[] = [];
    let cur = s;
    for (let i = 0; i < 30; i += 1) {
      const r = worldModule.step(cur, input({ move: [1, 0], actionPressed: i === 0 }), SAMMEL_STEP);
      cur = r.state;
      for (const e of r.events) if (e.type === 'shove') shoves.push(e);
    }
    expect(shoves.length).toBeGreaterThanOrEqual(1);
    expect(shoves.length).toBeLessThanOrEqual(2);
    expect(shoves[0]!.to).toBe('m2');
    // Weg über das Drahtformat und den Wächter des Opfers
    const wire = encodePushPayload({ toId: 'm2', dir: shoves[0]!.dir, strength: shoves[0]!.strength, seq: shoves[0]!.seq });
    expect(isSammelPushWire(wire)).toBe(true);
    expect(isAcceptableSammelEvent('m1', wire, 'h')).toBe(true);
    const decoded = decodePushPayload(wire)!;
    const verdict = new WorldPushGuard().check('m1', { to: decoded.toId, d: decoded.dir, s: decoded.strength, q: decoded.seq }, {
      localMemberId: 'm2',
      senderPos: open(),
      victimPos: open(1.1),
      nowMs: 1000,
    });
    expect(verdict.ok).toBe(true);
  });

  it('weiche Kollision schiebt zwei übereinanderstehende Figuren auseinander', () => {
    let s = createSammelState(1, { bots: '1' }, SEED);
    s = place(s, 'p0', open());
    s = place(s, 'b0', open());
    const r = run(s, 40).state;
    const d = Math.hypot(player(r).pos[0] - player(r, 'b0').pos[0], player(r).pos[2] - player(r, 'b0').pos[2]);
    expect(d).toBeGreaterThan(0.3);
  });
});

describe('Sammelfieber: Bots und Schrittzeit mit den neuen Mechaniken', () => {
  it('Bots bleiben in Bewegung (kein Hängenbleiben an Turm, Band, Eis, Balken oder Tor) und sammeln weiter', () => {
    for (const seed of ['bots-a', 'bots-b', 'bots-c', 'bots-d']) {
      let s = createSammelState(1, { bots: '7' }, seed);
      const lastMoved = new Map<string, { x: number; z: number; at: number }>();
      let worstIdle = 0;
      for (let i = 0; i < 60 * 70; i += 1) {
        s = worldModule.step(s, none, SAMMEL_STEP).state;
        if (i % 30 !== 0) continue;
        const t = i / 60;
        for (const p of s.players.filter((q) => q.bot)) {
          const prev = lastMoved.get(p.id);
          if (!prev || Math.hypot(p.pos[0] - prev.x, p.pos[2] - prev.z) > 0.8) lastMoved.set(p.id, { x: p.pos[0], z: p.pos[2], at: t });
          else worstIdle = Math.max(worstIdle, t - prev.at);
        }
      }
      expect(worstIdle, `Seed ${seed}`).toBeLessThan(12);
      expect(s.teamScore, `Seed ${seed}`).toBeGreaterThan(8);
      // nichts geht verloren: jedes Stück liegt, wird getragen oder wächst nach
      const carried = new Set(s.players.flatMap((p) => p.carry));
      for (const st of s.items) if (carried.has(st.id)) expect(st.alive).toBe(false);
    }
  });

  it('ein Schritt mit acht Figuren kostet im Mittel wenig Zeit (Bot-Zeitmessung)', () => {
    let s = createSammelState(1, { bots: '7' }, SEED);
    const t0 = performance.now();
    const n = 1200;
    for (let i = 0; i < n; i += 1) s = worldModule.step(s, input({ move: [i % 120 < 60 ? 1 : -1, 0], jumpPressed: i % 50 === 0, jumpHeld: i % 50 < 20, actionPressed: i % 90 === 0 }), SAMMEL_STEP).state;
    const perStep = (performance.now() - t0) / n;
    // Richtwert, großzügig für langsame CI-Läufer: unter 4 ms je Schritt (Budget eines 60-Hz-Bildes: 16 ms)
    expect(perStep).toBeLessThan(4);
  });
});

describe('Sammelfieber: Netzformat der neuen Teile', () => {
  it('Snapshot trägt den Fundort fallen gelassener Stücke', () => {
    const f = field();
    const id = f.items.find((i) => i.spot === 'wiese')!.id;
    let s = place(createSammelState(1, {}, SEED), 'p0', open(), { carry: [id] });
    s = { ...s, items: s.items.map((i) => (i.id === id ? { ...i, alive: false, respawnAtMs: 14000 } : i)) };
    s = applyIncomingShove(s, 'p0', { fromId: 'm2', dir: [0, 1], strength: 4 }).state;
    const snap = snapshotFromState(s, 1);
    expect(isValidSammelSnapshot(snap)).toBe(true);
    expect(JSON.parse(JSON.stringify(snap))).toEqual(snap);
    expect(snap.items.find((r) => r[0] === id)!.length).toBe(6);
    const joined = mergeSammelSnapshot(createSammelState(1, {}, SEED), snap);
    const item = joined.items.find((i) => i.id === id)!;
    expect(item.alive).toBe(true);
    expect(item.at).toEqual(s.items.find((i) => i.id === id)!.at);
    expect(isValidSammelSnapshot({ ...snap, items: [['i0', 1, 0, 999, 0, 0]] })).toBe(false);
  });

  it('lokale Ereignisse (Stolpern, Stoß-Auftrag, Sprungfeld) und fremde Stoßformen sind kein gültiges Weltereignis', () => {
    expect(isValidSammelEvent({ type: 'stumble', by: 'm1', from: 'x' })).toBe(false);
    expect(isValidSammelEvent({ type: 'shove', by: 'm1', to: 'x', dir: [1, 0], strength: 3, seq: 1 })).toBe(false);
    expect(isValidSammelEvent({ type: 'bounce', by: 'm1' })).toBe(false);
    expect(isValidSammelEvent({ type: 'drop', itemId: 'i3', by: 'm1', x: 99, z: 0, y: 0 })).toBe(false);
    expect(isValidSammelEvent({ type: 'drop', itemId: 'i3', by: 'm1', x: 2, z: 0, y: 0 })).toBe(true);
  });

  it('Spielzeit des Weltzustands ist die gemeinsame Uhr: gleicher Stand, gleiche Balkenlage', () => {
    const f = field();
    const a = run(createSammelState(1, {}, SEED), 120).state;
    const b = mergeSammelSnapshot(createSammelState(1, {}, SEED), snapshotFromState(a, 1));
    expect(barAngle(f.bars[0]!, b.elapsedMs)).toBeCloseTo(barAngle(f.bars[0]!, a.elapsedMs), 2);
    expect(CARRY_CAP).toBe(4);
  });
});

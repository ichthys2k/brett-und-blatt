import { BURG_LICHTENSTEIN, FZ_BOT_SAY_GAP_MS, SCHULE, TEST_MAP, mapById, fzSaying, segmentHitsBox, type FzAction, type FzView, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, ROOM_EMOJIS, Room, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

const code = ROOM_EMOJIS.slice(0, 4).join('');

/** Ein Mensch (`m1`, bleibt am Start stehen) und Computerspieler in einem Raum mit Testuhr. */
function setup(bots: number, seed: string, map = 'burg', level: 'easy' | 'medium' | 'hard' = 'medium') {
  let now = 1_000_000;
  const log: { to: string; message: ServerMessage }[] = [];
  let changes = 0;
  const deps: RoomDeps = {
    now: () => now,
    findGame: () => undefined,
    botRunner: {} as RoomDeps['botRunner'],
    randomSeed: () => seed,
    send: (to, message) => void log.push({ to, message: structuredClone(message) }),
    close: () => {},
    changed: () => void (changes += 1),
  };
  let room = new Room(code, deps, false);
  room.makeFigurenzauber(map);
  const send = (c: string, message: ClientMessage) => room.receive(c, JSON.stringify(message));
  const join = (c: string) => {
    room.connect(c);
    room.admit(c);
    send(c, { type: 'hello', token: `token-${c}-0123456789`, name: `Kind ${c}`, avatar: '🦊', protocol: PROTOCOL_VERSION });
  };
  const fz = (c: string, action: FzAction) => send(c, { type: 'figur', action });
  join('m1');
  fz('m1', { act: 'enter' });
  for (let i = 0; i < bots; i += 1) fz('m1', { act: 'addBot', level });
  const state = () => room.snapshot().figur!.state;
  const view = (): FzView => log.filter((e) => e.to === 'm1' && e.message.type === 'figur' && e.message.view).map((e) => (e.message as { view: FzView }).view).at(-1)!;
  const result = () => (log.filter((e) => e.message.type === 'figur' && e.message.result).at(-1)!.message as { result: { ok: boolean; why?: string } }).result;
  const advance = (ms: number) => {
    now += ms;
    room.tick();
  };
  /** Bis zur Auflösung; `each` nach jedem Takt. */
  const run = (each: () => void = () => {}) => {
    for (let i = 0; i < 2000 && !(state().phase === 'end' && state().ending!.revealed); i += 1) {
      advance(250);
      each();
    }
  };
  const restore = () => {
    const snapshot = JSON.parse(JSON.stringify(room.snapshot()));
    room = Room.restore(snapshot, deps);
    // Gleich nach dem Aufwachen steht alles wie gespeichert (Positionen, Gedächtnis, Zufall).
    const { bots, botRng } = room.snapshot().figur!;
    expect({ bots, botRng }).toEqual({ bots: snapshot.figur.bots, botRng: snapshot.figur.botRng });
    room.connect('m1');
    send('m1', { type: 'hello', token: 'token-m1-0123456789', name: 'Kind m1', avatar: '🦊', protocol: PROTOCOL_VERSION });
  };
  const pass = (ms: number) => void (now += ms);
  return { pass, now: () => now, room: () => room, log, fz, send, join, view, state, result, advance, run, restore, changes: () => changes };
}

/** Steckt ein Körper an dieser Stelle in einer Wand? */
const inWall = (p: Vec3, map = BURG_LICHTENSTEIN) => map.solids.find((b) => segmentHitsBox([p[0], p[1] + 0.2, p[2]], [p[0], p[1] + 1.5, p[2]], b));

describe('Figurenzauber mit Computerspielern', () => {
  it('nur die Raumleitung holt sie dazu, nur zwischen den Runden; sie zählen zum Start', () => {
    const g = setup(0, 'a', 'testkarte');
    g.fz('m1', { act: 'start' });
    expect(g.result()).toMatchObject({ ok: false, why: 'players' });
    g.join('m2');
    g.fz('m2', { act: 'enter' });
    g.fz('m2', { act: 'addBot', level: 'easy' });
    expect(g.result()).toMatchObject({ ok: false, why: 'forbidden' });
    g.fz('m1', { act: 'addBot', level: 'easy' });
    g.fz('m1', { act: 'addBot', level: 'hard' });
    expect(g.view().bots).toEqual([{ id: 'b1', level: 'easy' }, { id: 'b2', level: 'hard' }]);
    expect(g.view().present).toBe(4);
    g.fz('m1', { act: 'removeBot', bot: 'b1' });
    expect(g.view().present).toBe(3);
    g.fz('m1', { act: 'addBot', level: 'medium' });
    g.fz('m1', { act: 'start' });
    expect(g.view().phase).toBe('head');
    expect(Object.keys(g.state().players).sort()).toEqual(['b2', 'b3', 'm1', 'm2']);
    g.fz('m1', { act: 'addBot', level: 'easy' });
    expect(g.result()).toMatchObject({ ok: false, why: 'phase' });
  });

  it('ohne Menschen ruhen sie: kein Takt, keine neue Runde', () => {
    const g = setup(3, 'ruhe', 'testkarte');
    g.fz('m1', { act: 'start' });
    g.advance(16_000);
    g.room().disconnect('m1');
    for (let i = 0; i < 30; i += 1) g.advance(20_000);
    expect(g.state().phase).toBe('waiting');
    // Nur noch der Ablauf des Raums steht an.
    expect(g.room().nextWakeup()! - 1_000_000).toBeGreaterThan(600_000);
  });

  it('ein Schritt nur für die Bots speichert nicht, Stand und Gedächtnis überstehen das Aufwachen', () => {
    const g = setup(5, 'wach');
    g.fz('m1', { act: 'start' });
    g.advance(20_000);
    for (let i = 0; i < 20; i += 1) g.advance(250);
    // Wie der Adapter: erst der günstige Weg, sonst `tick`. Ohne Ereignis wird dabei nichts gespeichert.
    let quiet = 0;
    for (let i = 0; i < 40; i += 1) {
      const changes = g.changes();
      const posed = g.log.length;
      g.pass(250);
      if (g.room().botStep()) {
        if (g.changes() === changes && g.log.length > posed) quiet += 1;
      } else g.room().tick();
    }
    expect(quiet).toBeGreaterThan(5);
    expect(g.room().nextWakeup()).toBeLessThanOrEqual(g.now() + 250);
    g.restore();
    g.run();
    expect(g.state().ending!.revealed).toBe(true);
  });

  const rounds = ['burg', 'schule', 'altstadt', 'testkarte'].flatMap((map) => [4, 5, 6, 7, 8, ...(map === 'schule' ? [10, 12] : [])].flatMap((seats) => ['eins', 'zwei', 'drei'].map((seed) => ({ map, seats, seed }))));
  const tally: Record<string, number> = {};

  it.each(rounds)('$map mit $seats Plätzen ($seed): Runde bis zum Ende, ohne Wände und ohne Verrat', ({ map, seats, seed }) => {
    const g = setup(seats - 1, `${seed}-${seats}`, map);
    g.fz('m1', { act: 'start' });
    const solid = mapById(map);
    const stuck: string[] = [];
    g.run(() => {
      for (const [id, p] of Object.entries(g.state().players)) if (id !== 'm1' && p.state === 'alive' && inWall(p.pos, solid)) stuck.push(`${id} ${p.pos.map((v) => v.toFixed(2))}`);
    });
    expect(g.state().ending?.revealed).toBe(true);
    expect(stuck.slice(0, 3)).toEqual([]);
    const ending = g.state().ending!;
    tally[`${map} ${ending.winner} ${ending.reason}`] = (tally[`${map} ${ending.winner} ${ending.reason}`] ?? 0) + 1;
    // Nur der Mensch bekommt etwas, und vor der Auflösung keine fremde Rolle.
    for (const { to, message } of g.log) {
      expect(to).toBe('m1');
      if (message.type !== 'figur' || !message.view) continue;
      const { view } = message;
      const open = view.ending?.guesses !== undefined;
      for (const id of Object.keys(view.revealed)) expect(open || view.players.find((p) => p.id === id)?.state === 'unmasked').toBe(true);
      expect(JSON.stringify({ ...view, you: undefined, revealed: undefined })).not.toMatch(/verwandler|waechter|gast"/);
    }
  });

  it.each(['easy', 'hard'] as const)('auch auf Stufe %s geht eine Runde zu Ende', (level) => {
    const g = setup(5, level, 'burg', level);
    g.fz('m1', { act: 'start' });
    g.run();
    expect(g.state().ending!.revealed).toBe(true);
  });

  it('in der Altstadt sammeln Bots alle Siegel und entkommen auch', () => {
    const outcomes = ['eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'].map((seed) => {
      const g = setup(7, seed, 'altstadt', 'hard');
      g.fz('m1', { act: 'start' });
      let most = 0;
      g.run(() => void (most = Math.max(most, g.state().seals.length)));
      return { most, reason: g.state().ending!.reason };
    });
    expect(Math.max(...outcomes.map((o) => o.most))).toBe(mapById('altstadt').seals.length);
    expect(outcomes.some((o) => o.reason === 'escaped'), JSON.stringify(outcomes)).toBe(true);
  });

  it('in der Schule sammeln Bots alle Siegel und entkommen auch', () => {
    const outcomes = ['eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'].map((seed) => {
      const g = setup(7, seed, 'schule', 'hard');
      g.fz('m1', { act: 'start' });
      let most = 0;
      g.run(() => void (most = Math.max(most, g.state().seals.length)));
      return { most, reason: g.state().ending!.reason };
    });
    expect(Math.max(...outcomes.map((o) => o.most))).toBe(SCHULE.seals.length);
    expect(outcomes.some((o) => o.reason === 'escaped'), JSON.stringify(outcomes)).toBe(true);
  });

  it('in der Schule nutzen Bots Stromschalter, Aufzug und Gittertor und bleiben nirgends stecken (4–12 Plätze)', () => {
    const used = { dark: { verwandler: 0, gast: 0, waechter: 0 }, lift: 0, gate: 0, dach: 0 };
    let longest = { ms: 0, where: '' };
    const { pos: power, radius } = SCHULE.power!;
    for (const seats of [4, 6, 8, 10, 12]) {
      for (const seed of ['a', 'b', 'c', 'd']) {
        const g = setup(seats - 1, `${seed}-${seats}`, 'schule', (['easy', 'medium', 'hard'] as const)[(seats + seed.charCodeAt(0)) % 3]);
        g.fz('m1', { act: 'start' });
        let wasDark = false;
        const still = new Map<string, { pos: string; since: number }>();
        const rode = new Set<string>();
        const passed = new Set<string>();
        g.run(() => {
          const state = g.state();
          if (state.phase !== 'play') return;
          const bots = g.room().snapshot().figur!.bots!;
          if (state.dark && !wasDark) {
            for (const p of Object.values(state.players)) {
              if (p.state === 'alive' && Math.hypot(p.pos[0] - power[0], p.pos[2] - power[2]) <= radius && p.pos[1] < 1) used.dark[p.role] += 1;
            }
          }
          wasDark = !!state.dark;
          for (const { id, mind } of bots) {
            const p = state.players[id]!;
            if (p.state !== 'alive') continue;
            const [x, y, z] = p.pos;
            // Mitten im Aufzugschacht zwischen den Stockwerken bzw. im offenen Gittertor.
            if (x > 5.3 && x < 7.5 && z < -19.3 && y > 1 && y < 7) rode.add(id);
            if (Math.abs(x) < 1.5 && z > 10.5 && z < 11.7 && y < 1) passed.add(id);
            const at = p.pos.join();
            const last = still.get(id);
            // Stehen ist nur ohne Ziel in Ordnung (Winde, Tor, Umschauen).
            if (last?.pos !== at || !mind.path.length) still.set(id, { pos: at, since: g.now() });
            else if (g.now() - last.since > longest.ms) longest = { ms: g.now() - last.since, where: `${seed}-${seats} ${id} ${mind.at} → ${mind.path[0]}` };
          }
        });
        expect(g.state().ending?.revealed).toBe(true);
        used.lift += rode.size;
        used.gate += passed.size;
        if (g.state().seals.includes('dach')) used.dach += 1;
      }
    }
    // Länger als eine Fahrt des Aufzugs abzuwarten, muss niemand.
    expect(longest.ms, longest.where).toBeLessThanOrEqual(SCHULE.lifts![0]!.periodMs);
    expect(used.dark.verwandler, JSON.stringify(used)).toBeGreaterThan(0);
    expect(used.dark.gast, JSON.stringify(used)).toBeGreaterThan(0);
    expect(used.lift, JSON.stringify(used)).toBeGreaterThan(0);
    expect(used.gate, JSON.stringify(used)).toBeGreaterThan(0);
    expect(used.dach, JSON.stringify(used)).toBeGreaterThan(0);
  });

  it('beide Seiten kommen voran', () => {
    expect(Object.keys(tally).some((k) => k.includes('zauber'))).toBe(true);
    expect(Object.keys(tally).some((k) => k.includes('escaped') || k.includes('unmasked'))).toBe(true);
  });

});

describe('Figurenzauber: Computerspieler sagen sparsam etwas', () => {
  it('nur feste Sätze, nur wer sie sieht, je Figur mit Abstand', () => {
    const times = new Map<string, number[]>();
    let total = 0;
    for (const seed of ['a', 'b', 'c']) {
      const g = setup(5, seed);
      g.fz('m1', { act: 'start' });
      g.run(() => {
        for (const e of g.log.splice(0)) {
          const said = e.message.type === 'figur' ? e.message.said : undefined;
          if (!said) continue;
          total += 1;
          const list = times.get(seed + said.from) ?? [];
          list.push(g.now());
          times.set(seed + said.from, list);
          expect(fzSaying(said.say)).not.toBeNull();
        }
      });
    }
    expect(total).toBeGreaterThan(0);
    for (const list of times.values()) for (let i = 1; i < list.length; i += 1) expect(list[i]! - list[i - 1]!).toBeGreaterThanOrEqual(FZ_BOT_SAY_GAP_MS);
  });
});

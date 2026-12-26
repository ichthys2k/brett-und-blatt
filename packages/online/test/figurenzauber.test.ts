import { FZ_SAYINGS, SCHULE, TEST_MAP, fzSayId, type FzAction, type FzRole, type FzView } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, ROOM_EMOJIS, Room, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

const code = ROOM_EMOJIS.slice(0, 4).join('');
type Entry = { to: string; message: ServerMessage; publiclyUnmasked: string[]; revealedAll: boolean; roles: Record<string, FzRole> };

/** Raum mit `n` Mitgliedern (Testkarte, `map` für andere); jede verschickte Nachricht wird mit dem Stand beim Versand festgehalten. */
function setup(n: number, seed = 'saat', enter = true, map = 'testkarte') {
  let now = 1_000_000;
  const log: Entry[] = [];
  let room: Room;
  const state = () => room.snapshot().figur?.state;
  const deps: RoomDeps = {
    now: () => now,
    findGame: () => undefined,
    botRunner: {} as RoomDeps['botRunner'],
    randomSeed: () => seed,
    send: (to, message) => {
      const s = state();
      const roles = Object.fromEntries(Object.entries(s?.players ?? {}).map(([id, p]) => [id, p.role]));
      log.push({ to, message: structuredClone(message), roles, revealedAll: s?.ending?.revealed === true, publiclyUnmasked: Object.entries(s?.players ?? {}).filter(([, p]) => p.state === 'unmasked').map(([id]) => id) });
    },
    close: () => {},
  };
  room = new Room(code, deps, false);
  room.makeFigurenzauber(map);
  const send = (c: string, message: ClientMessage) => room.receive(c, JSON.stringify(message));
  const join = (c: string) => {
    room.connect(c);
    room.admit(c);
    send(c, { type: 'hello', token: `token-${c}-0123456789`, name: `Kind ${c}`, avatar: '🦊', protocol: PROTOCOL_VERSION });
  };
  const fz = (c: string, action: FzAction) => send(c, { type: 'figur', action });
  const conns = Array.from({ length: n }, (_, i) => `m${i + 1}`);
  for (const c of conns) {
    join(c);
    if (enter) fz(c, { act: 'enter' });
  }
  const advance = (ms: number) => {
    now += ms;
    room.tick();
  };
  const pass = (ms: number) => void (now += ms);
  const view = (c: string): FzView => log.filter((e) => e.to === c && e.message.type === 'figur' && e.message.view).map((e) => (e.message as { view: FzView }).view).at(-1)!;
  const players = () => state()!.players;
  const of = (r: FzRole) => Object.keys(players()).filter((id) => players()[id]!.role === r);
  /** Posen in kleinen Schritten bis zum Ziel (die Mitgliedskennung ist hier gleich der Verbindung). */
  const walk = (c: string, to: [number, number, number]) => {
    for (let i = 0; i < 100; i += 1) {
      const from = players()[c]!.pos;
      const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
      const k = Math.min(1, 2 / (d || 1));
      send(c, { type: 'figurPose', round: state()!.round, p: [from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k], yaw: 0 });
      advance(250);
      if (k === 1) return;
    }
  };
  return { room: () => room, deps, log, send, join, fz, advance, pass, view, of, walk, players, state, conns };
}

/** Kein Rollenwort außerhalb der eigenen Rolle und der öffentlich bekannten. */
function assertNoLeaks(log: Entry[]) {
  for (const entry of log) {
    const copy = structuredClone(entry.message) as ServerMessage & { view?: FzView };
    if (copy.type === 'figur' && copy.view) {
      const { view } = copy;
      expect(view.you.id).toBe(entry.to);
      expect(view.you.role).toBe(entry.roles[entry.to] ?? null);
      for (const [id, role] of Object.entries(view.revealed)) {
        expect(entry.revealedAll || entry.publiclyUnmasked.includes(id)).toBe(true);
        expect(role).toBe(entry.roles[id]);
      }
      view.you.role = null;
      view.revealed = {};
    }
    expect(JSON.stringify(copy)).not.toMatch(/verwandler|waechter|gast"/);
  }
}

describe('Figurenzauber im Raum', () => {
  it('eine ganze Runde verrät niemandem fremde Rollen, auch nicht beim Wiederkommen und an Zuschauer', () => {
    const g = setup(5);
    g.fz('m1', { act: 'start' });
    g.join('m6'); // Kommt mitten in der Runde.
    g.fz('m6', { act: 'enter' });
    g.advance(16_000);
    const v = g.of('verwandler')[0]!;
    const [a, b] = g.of('gast');
    g.walk(v, [-8, 0, 10]);
    g.walk(a!, [-7, 0, 10]);
    g.fz(v, { act: 'touch', target: a! });
    expect(g.players()[a!]!.state).toBe('figure');
    g.room().disconnect(b!);
    g.join(b!);
    const w = g.of('waechter')[0]!;
    g.walk(w, [-8, 0, 12]);
    g.fz(w, { act: 'lantern', target: v });
    expect(g.view(a!).phase).toBe('end');
    expect(g.view(a!).revealed).toEqual({ [v]: 'verwandler' });
    g.fz(a!, { act: 'guess', targets: [v] });
    expect(Object.keys(g.view(a!).revealed)).toHaveLength(5);
    assertNoLeaks(g.log);
    expect(g.view('m6').you).toMatchObject({ role: null, state: null });
  });

  it('die Nachrichten eines Zuschauers hängen nicht davon ab, wer welche Rolle hat', () => {
    const seen = ['eins', 'zwei', 'drei', 'vier', 'fünf'].map((seed) => {
      const g = setup(4, seed);
      g.fz('m1', { act: 'start' });
      g.join('m5');
      g.fz('m5', { act: 'enter' });
      g.advance(16_000);
      // Startplätze werden mit gelost: hier auf das Rollenunabhängige beschränken.
      return { roles: g.of('verwandler')[0], seen: g.log.filter((e) => e.to === 'm5' && e.message.type === 'figur').map((e) => JSON.stringify((e.message as { view?: FzView }).view, (k, v) => (k === 'pos' ? undefined : v))) };
    });
    expect(new Set(seen.map((s) => s.roles)).size).toBeGreaterThan(1);
    for (const s of seen) expect(s.seen).toEqual(seen[0]!.seen);
  });

  it('wer einen Zauber nur hört, bekommt Art und ungefähren Ort, ohne wer und nur in Hörweite', () => {
    const g = setup(6);
    g.fz('m1', { act: 'start' });
    g.advance(16_000);
    const v = g.of('verwandler')[0]!;
    const [a, near, far] = g.of('gast');
    // Hinter der Querwand (z = 0): kein Blick, aber in Hörweite; `far` ist zu weit weg.
    const keeper = g.of('waechter')[0]!;
    g.walk(v, [0, 0, 3]);
    g.walk(a!, [1, 0, 3]);
    g.walk(near!, [0, 0, -5]);
    g.walk(keeper, [18, 0, -12]);
    g.walk(far!, [19, 0, -13]);
    for (const id of g.conns) if (![v, a, near, keeper, far].includes(id)) g.walk(id, [18, 0, -13]);
    const before = g.log.length;
    g.fz(v, { act: 'card', target: a! });
    const sent = g.log.slice(before);
    const cues = sent.flatMap((e) => (e.message.type === 'figur' && e.message.cue ? [{ to: e.to, message: e.message }] : []));
    expect(cues.map((c) => c.to)).toContain(near);
    expect(cues.map((c) => c.to)).not.toContain(far);
    expect(cues.map((c) => c.to)).not.toContain(v);
    for (const c of cues) expect(c.message).toEqual({ type: 'figur', now: c.message.now, cue: { kind: 'spell', at: [0, 0, 4] } });
    // Niemand bekommt beides, und wer nichts sieht, keine Wirkung.
    const effects = sent.flatMap((e) => (e.message.type === 'figur' && e.message.effect ? [e.to] : []));
    expect(effects).toContain(v);
    expect(effects).not.toContain(near);
    for (const c of cues) expect(effects).not.toContain(c.to);
    assertNoLeaks(g.log);
  });

  it('Verwandelte bleiben still, und nichts geht am Server vorbei', () => {
    const g = setup(5);
    g.fz('m1', { act: 'start' });
    g.advance(16_000);
    const v = g.of('verwandler')[0]!;
    const a = g.of('gast')[0]!;
    g.walk(v, [-8, 0, 10]);
    g.walk(a, [-7, 0, 10]);
    g.fz(v, { act: 'card', target: a });
    const before = g.log.length;
    for (const message of [{ type: 'react', emoji: '👋' }, { type: 'say', phrase: 'oops' }, { type: 'setName', name: 'Er wars', avatar: '🦊' }] as ClientMessage[]) g.send(a, message);
    g.send(v, { type: 'world', on: true });
    g.send(v, { type: 'worldPose', packet: 'x' });
    g.send(v, { type: 'voice', on: true });
    const after = g.log.slice(before);
    expect(after.map((e) => e.message.type)).toEqual(Array(6).fill('error'));
    // Posen Verwandelter sieht niemand.
    g.send(a, { type: 'figurPose', round: g.state()!.round, p: [-7, 0, 11], yaw: 0 });
    expect(g.log.slice(before + 6)).toEqual([]);
  });

  it('nur die Raumleitung startet, ab vier; Stand übersteht das Aufwachen; der Wecker führt die Phasen', () => {
    const g = setup(3);
    g.fz('m1', { act: 'start' });
    expect(g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'players' } });
    g.join('m4');
    g.fz('m4', { act: 'enter' });
    g.fz('m2', { act: 'start' });
    expect(g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'forbidden' } });
    g.fz('m1', { act: 'start' });
    expect(g.room().nextWakeup()).toBe(g.state()!.until);
    const restored = Room.restore(JSON.parse(JSON.stringify(g.room().snapshot())), g.deps);
    expect(restored.snapshot().figur!.state.players.m1!.role).toBe(g.players().m1!.role);
    g.room().disconnect('m2');
    g.advance(21_000);
    expect(g.players().m2!.state).toBe('gone');
  });

  it('nur in privaten Räumen; anderswo abgelehnt', () => {
    const g = setup(1, 'x', false);
    const open = new Room(code, g.deps, true);
    open.makeFigurenzauber();
    expect(open.snapshot().figur).toBeUndefined();
    open.connect('z');
    open.receive('z', JSON.stringify({ type: 'hello', token: 'token-z-0123456789', name: 'Zoe', avatar: '🦊', protocol: PROTOCOL_VERSION }));
    open.receive('z', JSON.stringify({ type: 'figur', action: { act: 'enter' } }));
    expect(g.log.at(-1)!.message).toMatchObject({ type: 'error', code: 'notAllowed' });
    expect(TEST_MAP.spawns).toHaveLength(32);
  });
});

describe('Figurenzauber: feste Sätze und Gesten', () => {
  const say = (g: ReturnType<typeof setup>, c: string, id = 'komm') => g.fz(c, { act: 'say', say: fzSayId(id) });
  /** Wer seit dem letzten Aufruf einen Satz bekommen hat. */
  const heard = (g: ReturnType<typeof setup>) => g.log.splice(0).filter((e) => e.message.type === 'figur' && 'said' in e.message && e.message.said).map((e) => e.to).sort();
  const why = (g: ReturnType<typeof setup>, c: string) =>
    (g.log.filter((e) => e.to === c && e.message.type === 'figur' && e.message.result).at(-1)!.message as { result: { why?: string } }).result.why;

  it('nur in der Nähe und mit freier Sicht, mit Ratenbegrenzung', () => {
    const g = setup(4);
    g.fz('m1', { act: 'start' });
    g.advance(16_000);
    for (const [c, pos] of [['m1', [-8, 0, 10]], ['m2', [-7, 0, 10]], ['m3', [0, 0, 1]], ['m4', [0, 0, -3]]] as const) g.walk(c, [...pos]);
    g.log.length = 0;
    say(g, 'm1');
    expect(heard(g)).toContain('m1');
    g.advance(2000);
    say(g, 'm1');
    const near = heard(g);
    expect(near).toEqual(expect.arrayContaining(['m1', 'm2']));
    expect(near).not.toContain('m4');
    say(g, 'm1');
    expect(why(g, 'm1')).toBe('cooldown');
    expect(heard(g)).toEqual([]);
    // Hinter der Mauer: auch ganz nah nichts.
    g.advance(2000);
    say(g, 'm3');
    expect(heard(g)).not.toContain('m4');
  });

  it('Verwandelte und Zuschauer bleiben still und hören nichts, gleich welche Rolle spricht', () => {
    const g = setup(5);
    g.fz('m1', { act: 'start' });
    g.join('m6');
    g.fz('m6', { act: 'enter' });
    g.advance(16_000);
    const v = g.of('verwandler')[0]!;
    const [a, b] = g.of('gast');
    g.walk(v, [-8, 0, 10]);
    g.walk(a!, [-7, 0, 10]);
    g.walk(b!, [-7, 0, 11]);
    g.fz(v, { act: 'touch', target: a! });
    g.log.length = 0;
    say(g, a!);
    expect(why(g, a!)).toBe('dead');
    say(g, 'm6');
    expect(why(g, 'm6')).toBe('dead');
    expect(heard(g)).toEqual([]);
    say(g, b!, 'winken');
    const to = heard(g);
    expect(to).toContain(v);
    expect(to).not.toContain(a);
    expect(to).not.toContain('m6');
  });

  it('im Warteraum nach gemeldeter Lage; die Leitung kann abschalten; Melden wirkt, ohne sichtbar zu werden', () => {
    const g = setup(4);
    const at = (c: string, x: number) => g.send(c, { type: 'figurPose', round: 0, p: [x, 0, 10], yaw: 0 });
    at('m1', -8);
    at('m2', -7);
    at('m3', 14);
    g.log.length = 0;
    say(g, 'm1');
    expect(heard(g)).toEqual(['m1', 'm2']);
    g.fz('m2', { act: 'quiet', on: true });
    expect(why(g, 'm2')).toBe('forbidden');
    g.fz('m1', { act: 'quiet', on: true });
    expect(g.view('m2').quiet).toBe(true);
    g.advance(2000);
    say(g, 'm2');
    expect(why(g, 'm2')).toBe('closed');
    g.fz('m1', { act: 'quiet', on: false });
    g.advance(11 * 60_000);
    g.send('m2', { type: 'reportMember', member: 'm1' });
    g.log.length = 0;
    say(g, 'm1');
    expect(heard(g)).toEqual(['m1']);
    g.advance(2000);
    g.send('m3', { type: 'reportMember', member: 'm1' });
    expect(JSON.stringify(g.log.map((e) => e.message))).not.toContain('hiddenUntil');
    g.log.length = 0;
    say(g, 'm1');
    expect(heard(g).filter((to) => to !== 'm1')).toEqual([]);
  });

  it('nur Nummern aus der festen Liste', () => {
    const g = setup(2);
    g.log.length = 0;
    for (const bad of [-1, FZ_SAYINGS.length, 1.5, 'Hallo']) g.send('m1', { type: 'figur', action: { act: 'say', say: bad as number } });
    expect(g.log.every((e) => e.message.type === 'error')).toBe(true);
  });
});

describe('Figurenzauber: die Schule', () => {
  /** Runde läuft; `put` setzt eine Figur ohne Laufweg an eine Stelle (über den gespeicherten Stand). */
  function school() {
    const g = setup(6, 'schule', true, 'schule');
    g.fz('m1', { act: 'start' });
    g.advance(16_000);
    let room = g.room();
    const put = (id: string, pos: [number, number, number]) => {
      const snapshot = JSON.parse(JSON.stringify(room.snapshot()));
      Object.assign(snapshot.figur.state.players[id], { pos });
      room = Room.restore(snapshot, g.deps);
      for (const c of g.conns) {
        room.connect(c);
        room.receive(c, JSON.stringify({ type: 'hello', token: `token-${c}-0123456789`, name: `Kind ${c}`, avatar: '🦊', protocol: PROTOCOL_VERSION }));
      }
    };
    const fz = (c: string, action: FzAction) => room.receive(c, JSON.stringify({ type: 'figur', action }));
    const tick = (ms: number) => {
      g.advance(0);
      for (let t = 0; t < ms; t += 500) {
        g.pass(500);
        room.tick();
      }
    };
    return { g, put, fz, tick, state: () => room.snapshot().figur!.state, room: () => room };
  }
  const cuesSince = (g: ReturnType<typeof setup>, from: number) =>
    g.log.slice(from).flatMap((e) => (e.message.type === 'figur' && e.message.cue ? [{ to: e.to, cue: e.message.cue }] : []));
  const lastView = (g: ReturnType<typeof setup>, c: string) => g.view(c);

  it('nur die Raumleitung wählt die Karte, nur zwischen den Runden', () => {
    const g = setup(4);
    g.fz('m2', { act: 'map', map: 'schule' });
    expect(g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'forbidden' } });
    g.fz('m1', { act: 'map', map: 'schule' });
    expect(g.view('m2').map).toBe('schule');
    expect(Room.restore(JSON.parse(JSON.stringify(g.room().snapshot())), g.deps).snapshot().figur!.map).toBe('schule');
    g.fz('m1', { act: 'start' });
    g.fz('m1', { act: 'map', map: 'burg' });
    expect(g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'phase' } });
    expect(g.view('m1').map).toBe('schule');
    g.send('m1', { type: 'figur', action: { act: 'map', map: 'testkarte' } });
    expect(g.log.at(-1)!.message).toMatchObject({ type: 'error' });
  });

  it('der Stromschalter: für alle dämmrig und befristet, Laternen leuchten, Zurücklegen ist der Konter', () => {
    const s = school();
    const gast = s.g.of('gast')[0]!;
    s.put(gast, SCHULE.power!.pos);
    s.fz(gast, { act: 'power' });
    const dark = s.state().dark!;
    expect(dark.until - dark.from).toBe(SCHULE.power!.darkMs);
    for (const c of s.g.conns) {
      expect(lastView(s.g, c).dark).toEqual(dark);
      expect(lastView(s.g, c).glowing).toEqual(s.g.of('waechter'));
    }
    s.fz(gast, { act: 'power' });
    expect(s.g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'cooldown' } });
    s.tick(4000);
    s.fz(gast, { act: 'power' });
    expect(s.state().dark).toBeNull();
    s.fz(gast, { act: 'power' });
    expect(s.g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'cooldown' } });
    s.tick(SCHULE.power!.cooldownMs);
    s.fz(gast, { act: 'power' });
    expect(s.state().dark).not.toBeNull();
    s.tick(SCHULE.power!.darkMs + 500);
    expect(s.state().dark).toBeNull();
    expect(lastView(s.g, gast).dark).toBeUndefined();
  });

  it('der Zeitschalter hält das Gitter kurz offen, die Trittplatte nur, solange jemand steht', () => {
    const s = school();
    const gast = s.g.of('gast')[0]!;
    const [gitter, geraete] = SCHULE.doors!;
    const pose = (p: readonly number[]) => s.room().receive(gast, JSON.stringify({ type: 'figurPose', round: s.state().round, p, yaw: 0 }));
    s.put(gast, [...geraete!.plate!.pos]);
    pose(geraete!.plate!.pos);
    expect(lastView(s.g, gast).doors).not.toContain('gittertor');
    s.put(gast, [...gitter!.plate!.pos]);
    pose(gitter!.plate!.pos);
    expect(lastView(s.g, gast).doors).toContain('gittertor');
    s.put(gast, [0, 0, 1]);
    s.tick(2000);
    expect(lastView(s.g, gast).doors).toContain('gittertor');
    s.tick(5000);
    expect(lastView(s.g, gast).doors).not.toContain('gittertor');
  });

  it('der Geheimweg: nur für Verwandler, an beiden Enden zu hören, ohne wer', () => {
    const s = school();
    const v = s.g.of('verwandler')[0]!;
    const [gast, far] = s.g.of('gast');
    const secret = SCHULE.secrets![0]!;
    s.put(gast!, [...secret.a]);
    s.fz(gast!, { act: 'sneak' });
    expect(s.g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'role' } });
    s.put(far!, [20, 0, 22]);
    s.put(v, [...secret.a]);
    const before = s.g.log.length;
    s.fz(v, { act: 'sneak' });
    expect(s.state().players[v]!.pos).toEqual(secret.b);
    expect(s.g.log.slice(before).filter((e) => e.message.type === 'figur' && e.message.correct).map((e) => e.to)).toEqual([v]);
    const cues = cuesSince(s.g, before);
    expect(cues.map((c) => c.to)).toContain(gast);
    expect(cues.map((c) => c.to)).not.toContain(far);
    for (const c of cues) expect(Object.keys(c.cue).sort()).toEqual(['at', 'kind', 'noise']);
    s.fz(v, { act: 'sneak' });
    expect(s.g.log.at(-1)!.message).toMatchObject({ result: { ok: false, why: 'cooldown' } });
  });

  it('wer in den Schacht kriecht, ist zu hören', () => {
    const s = school();
    const gast = s.g.of('gast')[0]!;
    s.put(gast, [-3.8, -3.6, -16.9]);
    const before = s.g.log.length;
    s.tick(500);
    s.room().receive(gast, JSON.stringify({ type: 'figurPose', round: s.state().round, p: [-4.8, -3.6, -16.9], yaw: 0 }));
    expect(cuesSince(s.g, before).map((c) => c.cue.noise)).toContain('duct');
  });
});

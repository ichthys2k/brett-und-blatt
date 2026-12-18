import { GROUP_INVITE_TTL_MS, GROUP_MAX, HIGHFIVE_TTL_MS, ROOM_EMOJIS } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { isValidKloetzchenEvent } from '../src/net';
import { MAX_OPEN_INVITES, Zusammen, bandText, groupLook, type Effect, type SocialCtx, type SocialEvent } from '../src/zusammen';

/* Zustandsautomat für Highfive und Gruppen (#1870/#1871): Einladung, Zustimmung, Ablauf, Ausblenden, Ruhemodus. */
const NAMES: Record<string, string> = { a: 'Anna', b: 'Ben', c: 'Cem', d: 'Dora' };
function ctx(own: string, over: Partial<SocialCtx> & { dist?: Record<string, number> } = {}): SocialCtx {
  const { dist = {}, ...rest } = over;
  return {
    now: 1000,
    own,
    hidden: () => false,
    calm: false,
    distance: (id) => dist[id] ?? 2,
    name: (id) => NAMES[id] ?? 'Jemand',
    ...rest,
  };
}
const sends = (fx: Effect[]) => fx.filter((e): e is Extract<Effect, { kind: 'send' }> => e.kind === 'send').map((e) => e.event);
const gestures = (fx: Effect[]) => fx.filter((e) => e.kind === 'gesture');
const room = ROOM_EMOJIS.slice(0, 4).join('');

describe('Highfive', () => {
  it('beide spielen die Geste erst nach Zustimmung beider', () => {
    const a = new Zusammen();
    const b = new Zusammen();
    const inv = a.inviteHighfive('b', ctx('a'));
    expect(inv.ok).toBe(true);
    const ev = sends(inv.ok ? inv.effects : [])[0]!;
    expect(ev).toEqual({ type: 'highfive', to: 'b', by: 'a' });
    expect(gestures(inv.ok ? inv.effects : [])).toHaveLength(0); // noch keine Geste
    const got = b.receive('a', ev, ctx('b'));
    expect(got).toEqual([{ kind: 'notice', text: 'Anna möchte Highfive.' }]);
    const yes = b.acceptHighfive('a', ctx('b'));
    expect(gestures(yes)).toHaveLength(1);
    const back = sends(yes)[0]!;
    expect(back).toEqual({ type: 'highfive-ja', to: 'a', by: 'b' });
    const fin = a.receive('b', back, ctx('a'));
    expect(gestures(fin)).toHaveLength(1);
    // Ein zweites Ja zählt nicht mehr.
    expect(a.receive('b', back, ctx('a'))).toEqual([]);
  });

  it('verlangt höchstens 3 Blöcke Abstand und eine sichtbare Person', () => {
    const a = new Zusammen();
    expect(a.inviteHighfive('b', ctx('a', { dist: { b: 3.5 } })).ok).toBe(false);
    expect(a.inviteHighfive('b', ctx('a', { distance: () => null })).ok).toBe(false);
    expect(a.inviteHighfive('b', ctx('a', { hidden: (id) => id === 'b' })).ok).toBe(false);
    expect(a.inviteHighfive('a', ctx('a')).ok).toBe(false);
  });

  it('läuft nach 6 Sekunden ab', () => {
    const a = new Zusammen();
    const b = new Zusammen();
    a.inviteHighfive('b', ctx('a', { now: 0 }));
    b.receive('a', { type: 'highfive', to: 'b', by: 'a' }, ctx('b', { now: 0 }));
    expect(b.acceptHighfive('a', ctx('b', { now: HIGHFIVE_TTL_MS }))).toEqual([]);
    const yes: SocialEvent = { type: 'highfive-ja', to: 'a', by: 'b' };
    expect(a.receive('b', yes, ctx('a', { now: HIGHFIVE_TTL_MS }))).toEqual([]);
  });

  it('ausgeblendete Personen und der Ruhemodus: keine Einladung wird gezeigt', () => {
    const ev: SocialEvent = { type: 'highfive', to: 'b', by: 'a' };
    const hiddenB = new Zusammen();
    expect(hiddenB.receive('a', ev, ctx('b', { hidden: (id) => id === 'a' }))).toEqual([]);
    expect(hiddenB.highfiveIn.size).toBe(0);
    const calmB = new Zusammen();
    expect(calmB.receive('a', ev, ctx('b', { calm: true }))).toEqual([]);
    expect(calmB.highfiveIn.size).toBe(0);
  });

  it('nimmt keine Zustimmung von jemandem an, den ich nicht eingeladen habe', () => {
    const a = new Zusammen();
    expect(a.receive('c', { type: 'highfive-ja', to: 'a', by: 'c' }, ctx('a'))).toEqual([]);
    a.inviteHighfive('b', ctx('a'));
    expect(a.receive('c', { type: 'highfive-ja', to: 'a', by: 'c' }, ctx('a'))).toEqual([]);
  });

  it('ignoriert Fremdes: falsches Ziel, falscher Absender, zu viele offene Einladungen', () => {
    const b = new Zusammen();
    expect(b.receive('a', { type: 'highfive', to: 'x', by: 'a' }, ctx('b'))).toEqual([]);
    expect(b.receive('a', { type: 'highfive', to: 'b', by: 'z' }, ctx('b'))).toEqual([]);
    expect(b.receive('a', 'Hallo', ctx('b'))).toEqual([]);
    for (const id of ['p1', 'p2', 'p3', 'p4']) b.receive(id, { type: 'highfive', to: 'b', by: id }, ctx('b'));
    expect(b.highfiveIn.size).toBe(MAX_OPEN_INVITES);
  });

  it('nearest wählt die nächste sichtbare Person im Umkreis', () => {
    const a = new Zusammen();
    const c = ctx('a', { dist: { b: 2.5, c: 1.5, d: 9 }, hidden: (id) => id === 'c' });
    expect(a.nearest(['b', 'c', 'd'], c)).toBe('b');
    expect(a.nearest(['d'], c)).toBeNull();
  });
});

/** Baut eine Gruppe aus a (Leitung), b und c auf und gibt die drei Zustände zurück. */
function build() {
  const z = { a: new Zusammen(), b: new Zusammen(), c: new Zusammen() };
  for (const to of ['b', 'c'] as const) {
    const inv = z.a.inviteGroup(to, ctx('a'));
    expect(inv.ok).toBe(true);
    z[to].receive('a', { type: 'group-invite', to, by: 'a' }, ctx(to));
    const yes = sends(z[to].acceptGroup('a', ctx(to)))[0]!;
    const fx = z.a.receive(to, yes, ctx('a'));
    for (const st of sends(fx)) {
      const target = st.to as 'b' | 'c';
      z[target].receive('a', st, ctx(target));
    }
  }
  return z;
}

describe('Gruppe', () => {
  it('entsteht erst mit der Zustimmung und trägt Farbe und Symbol aus festen Listen, keinen Namen', () => {
    const z = build();
    expect(z.a.group?.members).toEqual(['a', 'b', 'c']);
    expect(z.b.group).toEqual(z.a.group);
    expect(z.c.group).toEqual(z.a.group);
    expect(z.a.group).toEqual({ ...groupLook('a'), members: ['a', 'b', 'c'] });
    expect(bandText(z.a.group!)).toMatch(/^\S+ Gruppe \S+$/);
    expect(Object.keys(z.a.group!).sort()).toEqual(['color', 'members', 'symbol']);
  });

  it('nur die Leitung lädt ein; nur Personen im Umkreis; keine Bekannten doppelt', () => {
    const z = build();
    expect(z.b.inviteGroup('d', ctx('b')).ok).toBe(false);
    expect(z.a.inviteGroup('b', ctx('a')).ok).toBe(false); // schon dabei
    expect(new Zusammen().inviteGroup('d', ctx('a', { dist: { d: 11 } })).ok).toBe(false);
    expect(new Zusammen().inviteGroup('d', ctx('a', { hidden: (id) => id === 'd' })).ok).toBe(false);
  });

  it('hat höchstens 8 Mitglieder, offene Einladungen zählen mit', () => {
    const a = new Zusammen();
    let ok = 0;
    for (let i = 0; i < 12; i += 1) if (a.inviteGroup(`p${i}`, ctx('a')).ok) ok += 1;
    expect(ok).toBe(GROUP_MAX - 1);
    // Zusagen füllen die Gruppe, ein neunter kommt nicht mehr hinein.
    for (let i = 0; i < GROUP_MAX - 1; i += 1) a.receive(`p${i}`, { type: 'group-ja', to: 'a', by: `p${i}` }, ctx('a'));
    expect(a.group?.members).toHaveLength(GROUP_MAX);
    expect(a.inviteGroup('q', ctx('a')).ok).toBe(false);
    a.groupOut.set('q', 1e9);
    expect(a.receive('q', { type: 'group-ja', to: 'a', by: 'q' }, ctx('a'))).toEqual([]);
    expect(a.group?.members).toHaveLength(GROUP_MAX);
  });

  it('Einladung läuft nach 30 Sekunden ab; ausgeblendete und Ruhemodus-Einladungen erscheinen nicht', () => {
    const b = new Zusammen();
    b.receive('a', { type: 'group-invite', to: 'b', by: 'a' }, ctx('b', { now: 0 }));
    expect(b.groupIn.size).toBe(1);
    expect(b.acceptGroup('a', ctx('b', { now: GROUP_INVITE_TTL_MS }))).toEqual([]);
    const h = new Zusammen();
    expect(h.receive('a', { type: 'group-invite', to: 'b', by: 'a' }, ctx('b', { hidden: () => true }))).toEqual([]);
    expect(h.groupIn.size).toBe(0);
    const calm = new Zusammen();
    expect(calm.receive('a', { type: 'group-invite', to: 'b', by: 'a' }, ctx('b', { calm: true }))).toEqual([]);
    expect(calm.groupIn.size).toBe(0);
  });

  it('niemand kommt ohne Zustimmung hinein: ein Gruppenstand ohne meine Zusage wird verworfen', () => {
    const c = new Zusammen();
    const forged: SocialEvent = { type: 'group', to: 'c', by: 'a', color: 'rot', symbol: 'dreieck', members: ['a', 'c'] };
    expect(c.receive('a', forged, ctx('c'))).toEqual([]);
    expect(c.group).toBeNull();
    // Auch mit offener Einladung zählt der Stand erst nach meinem Ja.
    c.receive('a', { type: 'group-invite', to: 'c', by: 'a' }, ctx('c'));
    expect(c.receive('a', forged, ctx('c'))).toEqual([]);
    expect(c.group).toBeNull();
  });

  it('ein Mitglied kann niemanden hinzufügen, nur entfernen', () => {
    const z = build();
    const add: SocialEvent = { type: 'group', to: 'c', by: 'b', color: 'rot', symbol: 'kreis', members: ['b', 'a', 'c', 'x'] };
    expect(z.c.receive('b', add, ctx('c'))).toEqual([]);
    expect(z.c.group?.members).toEqual(['a', 'b', 'c']);
  });

  it('Verlassen: alle anderen erfahren es; die Leitung rückt nach; bei einer Person löst sich die Gruppe auf', () => {
    const z = build();
    const out = z.a.leaveGroup(ctx('a'));
    expect(z.a.group).toBeNull();
    const leaves = sends(out);
    expect(leaves.map((e) => e.to).sort()).toEqual(['b', 'c']);
    const fxB = z.b.receive('a', leaves.find((e) => e.to === 'b'), ctx('b'));
    z.c.receive('a', leaves.find((e) => e.to === 'c'), ctx('c'));
    expect(z.b.group?.members).toEqual(['b', 'c']);
    expect(z.c.group?.members).toEqual(['b', 'c']);
    expect(z.b.isLeader('b')).toBe(true);
    expect(fxB.some((e) => e.kind === 'notice' && /leitest/.test(e.text))).toBe(true);
    // b geht auch: c bleibt allein, die Gruppe ist aufgelöst.
    const l2 = sends(z.b.leaveGroup(ctx('b')));
    z.c.receive('b', l2[0], ctx('c'));
    expect(z.c.group).toBeNull();
  });

  it('wer die Welt verlässt, scheidet aus (sync)', () => {
    const z = build();
    z.b.sync(new Set(['a', 'b']), ctx('b'));
    expect(z.b.group?.members).toEqual(['a', 'b']);
    z.a.sync(new Set(['a']), ctx('a'));
    expect(z.a.group).toBeNull();
  });

  it('Raumeinladung: nur an Mitglieder, nur gültige Codes, der Code wird nirgends als Text gespeichert außer im Angebot', () => {
    const z = build();
    expect(z.a.offerRoom('Hallo', ctx('a'))).toEqual([]);
    const fx = sends(z.a.offerRoom(room, ctx('a')));
    expect(fx.map((e) => e.to).sort()).toEqual(['b', 'c']);
    const ev = fx.find((e) => e.to === 'b')!;
    z.b.receive('a', ev, ctx('b'));
    expect(z.b.roomOffer?.code).toBe(room);
    // Fremde (nicht in meiner Gruppe) können kein Angebot machen.
    const x = new Zusammen();
    expect(x.receive('a', { type: 'group-room', to: 'x', by: 'a', code: room }, ctx('x'))).toEqual([]);
    expect(x.roomOffer).toBeNull();
    // Ausgeblendete Mitglieder auch nicht.
    const h = new Zusammen();
    h.group = { ...groupLook('a'), members: ['a', 'h'] };
    expect(h.receive('a', { type: 'group-room', to: 'h', by: 'a', code: room }, ctx('h', { hidden: () => true }))).toEqual([]);
  });
});

describe('Netzprüfung im Client', () => {
  it('lässt soziale Ereignisse nur mit richtigem Absender, Ziel und fester Form zu', () => {
    expect(isValidKloetzchenEvent({ type: 'highfive', to: 'b', by: 'a' }, 'a', 'h', false)).toBe(true);
    expect(isValidKloetzchenEvent({ type: 'highfive', to: 'b', by: 'a' }, 'z', 'h', false)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'highfive', by: 'a' }, 'a', 'h', false)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'group', to: 'b', by: 'a', color: 'Hallo', symbol: 'dreieck', members: ['a', 'b'] }, 'a', 'h', false)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'group-room', to: 'b', by: 'a', code: 'https://x' }, 'a', 'h', false)).toBe(false);
  });
});

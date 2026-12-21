import { describe, expect, it } from 'vitest';
import { GRAB_BREAK_DISTANCE, GRAB_HAND_OFFSET, GRAB_INVITE_MS, GRAB_MAX_MS, GrabLink, grabNoticeText, grabWhyText, type GrabContext, type GrabEffect, type GrabEnv } from '../src/light';

type P = [number, number, number];

/** Zwei Clients „a“ und „b“ mit eigenem Link; Nachrichten gehen nur über `deliver`, wie im Raum. */
function pair(ctxA: GrabContext = { publicWorld: false, groupOf: () => 'raum' }, ctxB: GrabContext = ctxA) {
  const where: Record<string, P> = { a: [0, 0, 0], b: [1, 0, 0] };
  const yaws: Record<string, number> = { a: 0, b: 0 };
  let now = 1000;
  const links = { a: new GrabLink(() => ctxA), b: new GrabLink(() => ctxB) };
  const env = (own: 'a' | 'b'): GrabEnv => ({ now, own, pos: (id) => where[id] ?? null, yaw: (id) => yaws[id] ?? null });
  const log: GrabEffect[] = [];
  const deliver = (from: 'a' | 'b', effects: readonly GrabEffect[]) => {
    for (const e of effects) {
      if (e.kind !== 'send') continue;
      log.push(e);
      const to = e.event.to as 'a' | 'b';
      deliver(to, links[to].receive(from, e.event, env(to)));
    }
  };
  return { links, env, where, yaws, deliver, log, advance: (ms: number) => (now += ms) };
}

describe('GrabLink: Einladung, Annahme, Loslassen', () => {
  it('ohne Annahme entsteht kein Griff, mit Annahme folgt nur der Gefragte', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    expect(r.ok).toBe(true);
    if (r.ok) t.deliver('a', r.effects);
    expect(t.links.b.incoming()).toEqual(['a']);
    expect(t.links.a.grip('a')).toBeNull();
    expect(t.links.b.grip('b')).toBeNull();
    const acc = t.links.b.accept('a', t.env('b'));
    expect(acc.ok).toBe(true);
    if (acc.ok) t.deliver('b', acc.effects);
    expect(t.links.a.grip('a')?.role).toBe('holder');
    expect(t.links.b.grip('b')?.role).toBe('held');
    expect(t.links.b.incoming()).toEqual([]);
  });

  it('Hand-Pose des Gehaltenen: neben dem Halter, im festen Maß', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    const acc = t.links.b.accept('a', t.env('b'));
    if (acc.ok) t.deliver('b', acc.effects);
    t.where.a = [10, 0, 10];
    const pose = t.links.b.followPose(t.env('b'))!;
    expect(Math.hypot(pose.pos[0] - 10, pose.pos[2] - 10)).toBeCloseTo(GRAB_HAND_OFFSET, 5);
    expect(t.links.a.followPose(t.env('a'))).toBeNull();
  });

  it('Ablehnen: Nein kommt an, kurze Pause fürs Neufragen', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    t.deliver('b', t.links.b.decline('a', t.env('b')));
    expect(t.links.a.outgoing()).toEqual([]);
    expect(t.links.b.grip('b')).toBeNull();
    const again = t.links.a.invite('b', t.env('a'));
    expect(again).toEqual({ ok: false, why: 'cooldown' });
  });

  it('beide dürfen jederzeit loslassen, auch der Gehaltene', () => {
    for (const who of ['a', 'b'] as const) {
      const t = pair();
      const r = t.links.a.invite('b', t.env('a'));
      if (r.ok) t.deliver('a', r.effects);
      const acc = t.links.b.accept('a', t.env('b'));
      if (acc.ok) t.deliver('b', acc.effects);
      t.deliver(who, t.links[who].release(t.env(who)));
      expect(t.links.a.grip('a')).toBeNull();
      expect(t.links.b.grip('b')).toBeNull();
    }
  });

  it('Ablauf: unbeantwortete Einladungen verfallen, angenommen nach Ablauf geht nicht', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    t.advance(GRAB_INVITE_MS + 1);
    t.deliver('b', t.links.b.tick(t.env('b')));
    expect(t.links.b.incoming()).toEqual([]);
    expect(t.links.b.accept('a', t.env('b'))).toEqual({ ok: false, why: 'noInvite' });
  });

  it('zu weit auseinander oder zu lange: der Griff endet bei beiden', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    const acc = t.links.b.accept('a', t.env('b'));
    if (acc.ok) t.deliver('b', acc.effects);
    t.where.b = [GRAB_BREAK_DISTANCE + 1, 0, 0];
    t.deliver('a', t.links.a.tick(t.env('a')));
    expect(t.links.a.grip('a')).toBeNull();
    expect(t.links.b.grip('b')).toBeNull();

    const u = pair();
    const r2 = u.links.a.invite('b', u.env('a'));
    if (r2.ok) u.deliver('a', r2.effects);
    const acc2 = u.links.b.accept('a', u.env('b'));
    if (acc2.ok) u.deliver('b', acc2.effects);
    u.advance(GRAB_MAX_MS);
    u.deliver('b', u.links.b.tick(u.env('b')));
    expect(u.links.a.grip('a')).toBeNull();
    expect(u.links.b.grip('b')).toBeNull();
  });
});

describe('GrabLink: Regeln und Vertrauen', () => {
  it('öffentliche Welt: keine Einladung, keine Anzeige beim Gegenüber', () => {
    const pub: GrabContext = { publicWorld: true, groupOf: () => 'raum' };
    const t = pair(pub);
    expect(t.links.a.invite('b', t.env('a'))).toEqual({ ok: false, why: 'public' });
    expect(t.log).toEqual([]);
  });

  it('eine gefälschte Einladung aus einer öffentlichen Sicht wird beim Empfänger still verworfen', () => {
    const t = pair({ publicWorld: false, groupOf: () => 'raum' }, { publicWorld: true, groupOf: () => 'raum' });
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    expect(t.links.b.incoming()).toEqual([]);
  });

  it('Wechsel in eine öffentliche Welt beendet den Griff beim nächsten Takt', () => {
    let pub = false;
    const ctx: GrabContext = { get publicWorld() { return pub; }, groupOf: () => 'raum' };
    const t = pair(ctx);
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    const acc = t.links.b.accept('a', t.env('b'));
    if (acc.ok) t.deliver('b', acc.effects);
    pub = true;
    t.deliver('a', t.links.a.tick(t.env('a')));
    expect(t.links.b.grip('b')).toBeNull();
  });

  it('nicht im selben Kreis und nicht befreundet: nein', () => {
    const t = pair({ publicWorld: false, groupOf: (m) => m });
    expect(t.links.a.invite('b', t.env('a'))).toEqual({ ok: false, why: 'notFriends' });
  });

  it('ein fremdes „ja“ ohne eigene Einladung zwingt niemanden', () => {
    const t = pair();
    t.deliver('b', [{ kind: 'send', event: { type: 'grab', op: 'ja', by: 'b', to: 'a' } }]);
    expect(t.links.a.grip('a')).toBeNull();
  });

  it('ein falscher Absender im Ereignis zählt nicht', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    expect(t.links.b.receive('a', { type: 'grab', op: 'invite', by: 'c', to: 'b' }, t.env('b'))).toEqual([]);
  });

  it('ausgeblendete Personen und der Ruhemodus: keine Einladung wird gezeigt', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    const ev = r.ok ? r.effects.find((e) => e.kind === 'send')! : null;
    const b = new GrabLink(() => ({ publicWorld: false, groupOf: () => 'raum' }));
    if (ev && ev.kind === 'send') {
      expect(b.receive('a', ev.event, { ...t.env('b'), hidden: (id) => id === 'a' })).toEqual([]);
      expect(b.receive('a', ev.event, { ...t.env('b'), calm: true })).toEqual([]);
      expect(b.incoming()).toEqual([]);
      expect(b.receive('a', ev.event, t.env('b')).length).toBe(1);
    }
  });

  it('keine Ketten: wer hält oder gehalten wird, kann nicht weiter einladen', () => {
    const t = pair();
    const r = t.links.a.invite('b', t.env('a'));
    if (r.ok) t.deliver('a', r.effects);
    const acc = t.links.b.accept('a', t.env('b'));
    if (acc.ok) t.deliver('b', acc.effects);
    t.where.c = [0.5, 0, 0.5];
    expect(t.links.b.invite('c', t.env('b'))).toEqual({ ok: false, why: 'busy' });
  });

  it('Hinweistexte sind fest und enthalten nur den Anzeigenamen', () => {
    expect(grabNoticeText('invited', 'Mia')).toContain('Mia');
    expect(grabWhyText('public')).toMatch(/privaten/);
  });
});

import { describe, expect, it } from 'vitest';
import {
  GRAB_BREAK_DISTANCE,
  GRAB_DECLINE_COOLDOWN_MS,
  GRAB_INVITE_MS,
  GRAB_MAX_MS,
  GRAB_REACH,
  GrabHost,
  grabAllowed,
  grabHandPose,
  type GrabContext,
} from '../src/light';

type P = [number, number, number];
const where: Record<string, P> = { a: [0, 0, 0], b: [1, 0, 0], c: [1, 0, 1] };
const pos = (id: string) => where[id] ?? null;
const priv: GrabContext = { publicWorld: false, groupOf: () => 'kreis' };

function host(ctx: GrabContext = priv) {
  return new GrabHost(() => ctx);
}

describe('Zulassung', () => {
  it('öffentliche Welt: nie', () => {
    expect(grabAllowed({ ...priv, publicWorld: true }, 'a', 'b')).toEqual({ ok: false, why: 'public' });
  });
  it('öffentlich, auch wenn befreundet', () => {
    expect(grabAllowed({ publicWorld: true, groupOf: () => null, areFriends: () => true }, 'a', 'b')).toEqual({ ok: false, why: 'public' });
  });
  it('privat, aber weder Kreis noch Freunde: nein', () => {
    expect(grabAllowed({ publicWorld: false, groupOf: (m) => m }, 'a', 'b')).toEqual({ ok: false, why: 'notFriends' });
    expect(grabAllowed({ publicWorld: false, groupOf: () => null }, 'a', 'b')).toEqual({ ok: false, why: 'notFriends' });
  });
  it('privat mit gleichem Kreis oder Freundschaft: ja', () => {
    expect(grabAllowed(priv, 'a', 'b').ok).toBe(true);
    expect(grabAllowed({ publicWorld: false, groupOf: () => null, areFriends: () => true }, 'a', 'b').ok).toBe(true);
  });
  it('sich selbst nicht', () => {
    expect(grabAllowed(priv, 'a', 'a')).toEqual({ ok: false, why: 'self' });
  });
});

describe('Einladung und Zustimmung', () => {
  it('ohne Annehmen entsteht kein Griff', () => {
    const h = host();
    expect(h.invite('a', 'b', pos, 0).ok).toBe(true);
    expect(h.grips()).toHaveLength(0);
    expect(h.accept('b', 'a', pos, 100).ok).toBe(true);
    expect(h.holderOf('b')).toBe('a');
  });
  it('Annehmen ohne Einladung und nach Ablauf scheitert', () => {
    const h = host();
    expect(h.accept('b', 'a', pos, 0)).toEqual({ ok: false, why: 'noInvite' });
    h.invite('a', 'b', pos, 0);
    expect(h.accept('b', 'a', pos, GRAB_INVITE_MS + 1)).toEqual({ ok: false, why: 'noInvite' });
  });
  it('zu weit weg: keine Einladung', () => {
    const h = host();
    where.far = [GRAB_REACH + 1, 0, 0];
    expect(h.invite('a', 'far', pos, 0)).toEqual({ ok: false, why: 'far' });
    delete where.far;
  });
  it('Ablehnen sperrt kurz erneutes Einladen', () => {
    const h = host();
    h.invite('a', 'b', pos, 0);
    h.decline('b', 'a', 10);
    expect(h.invite('a', 'b', pos, 20)).toEqual({ ok: false, why: 'cooldown' });
    expect(h.invite('a', 'b', pos, 10 + GRAB_DECLINE_COOLDOWN_MS).ok).toBe(true);
  });
  it('öffentliche Welt: Einladung scheitert, Griff entsteht nicht', () => {
    const h = host({ ...priv, publicWorld: true });
    expect(h.invite('a', 'b', pos, 0)).toEqual({ ok: false, why: 'public' });
  });
  it('keine Ketten: wer hält oder gehalten wird, ist belegt', () => {
    const h = host();
    h.invite('a', 'b', pos, 0);
    h.accept('b', 'a', pos, 1);
    expect(h.invite('c', 'b', pos, 2)).toEqual({ ok: false, why: 'busy' });
    expect(h.invite('b', 'c', pos, 2)).toEqual({ ok: false, why: 'busy' });
    expect(h.invite('c', 'a', pos, 2)).toEqual({ ok: false, why: 'busy' });
  });
  it('wechselt der Kreis nach der Einladung, gilt die Zustimmung nicht mehr', () => {
    let ctx = priv;
    const h = new GrabHost(() => ctx);
    h.invite('a', 'b', pos, 0);
    ctx = { publicWorld: true, groupOf: () => null };
    expect(h.accept('b', 'a', pos, 1).ok).toBe(false);
    expect(h.grips()).toHaveLength(0);
  });
});

describe('Loslassen und Ende', () => {
  const grip = () => {
    const h = host();
    h.invite('a', 'b', pos, 0);
    h.accept('b', 'a', pos, 0);
    h.drain();
    return h;
  };
  it('beide dürfen sofort loslassen', () => {
    for (const who of ['a', 'b']) {
      const h = grip();
      expect(h.release(who).ok).toBe(true);
      expect(h.grips()).toHaveLength(0);
      expect(h.drain()).toEqual([{ kind: 'ended', holder: 'a', held: 'b', reason: 'release' }]);
    }
  });
  it('Loslassen ohne Griff meldet noGrab', () => {
    expect(host().release('a')).toEqual({ ok: false, why: 'noGrab' });
  });
  it('reißt bei zu großem Abstand', () => {
    const h = grip();
    where.b = [GRAB_BREAK_DISTANCE + 1, 0, 0];
    h.tick(pos, 100);
    where.b = [1, 0, 0];
    expect(h.drain()[0]).toMatchObject({ kind: 'ended', reason: 'far' });
  });
  it('endet nach der Höchstdauer und bei Ausstieg', () => {
    const h = grip();
    h.tick(pos, GRAB_MAX_MS);
    expect(h.drain()[0]).toMatchObject({ reason: 'timeout' });
    const h2 = grip();
    h2.leave('b');
    expect(h2.drain()[0]).toMatchObject({ reason: 'left' });
  });
  it('endet, wenn die Welt öffentlich wird', () => {
    let ctx = priv;
    const h = new GrabHost(() => ctx);
    h.invite('a', 'b', pos, 0);
    h.accept('b', 'a', pos, 0);
    ctx = { publicWorld: true, groupOf: () => null };
    h.tick(pos, 1);
    expect(h.grips()).toHaveLength(0);
  });
});

describe('Handposition', () => {
  it('seitlich rechts vom Halter, gleiche Höhe und Blickrichtung', () => {
    const p = grabHandPose([1, 2, 3], 0);
    expect(p.pos[0]).toBeCloseTo(1.9);
    expect(p.pos[1]).toBe(2);
    expect(p.pos[2]).toBeCloseTo(3);
    expect(p.yaw).toBe(0);
  });
});

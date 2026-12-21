import { describe, expect, it } from 'vitest';
import { GrabLink, type GrabEffect, type GrabEnv } from '@brett-und-blatt/welt3d/light';
import { createStarterKloetzchenDoc } from '../src/storage';
import { applyKloetzchenEvent, isValidKloetzchenEvent } from '../src/net';

/* Mitnehmen an der Hand (#2064): Form im Klötzchenland-Strom und ein Ablauf zwischen zwei Links über diesen Filter. */
describe('Klötzchenland: Mitnehmen im Ereignisstrom', () => {
  const ok = { type: 'grab', op: 'invite', by: 'm1', to: 'm2' };

  it('nimmt feste, gerichtete Ereignisse an und lässt den Spielstand unverändert', () => {
    expect(isValidKloetzchenEvent(ok, 'm1', null, true)).toBe(true);
    const doc = createStarterKloetzchenDoc('x', true, 1);
    expect(applyKloetzchenEvent(doc, ok as never, null)).toBe(doc);
  });

  it('lehnt falschen Absender, falsche Operation und Zusatzfelder ab', () => {
    expect(isValidKloetzchenEvent({ ...ok, by: 'm9' }, 'm1', null, true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ok, op: 'schleudern' }, 'm1', null, true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ok, text: 'Hallo' }, 'm1', null, true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ok, to: 'm1' }, 'm1', null, true)).toBe(false);
  });

  it('ganzer Weg über den Filter: einladen, annehmen, loslassen; öffentlich nie', () => {
    for (const isPublic of [false, true]) {
      const ctx = { publicWorld: isPublic, groupOf: () => 'raum' };
      const links = { m1: new GrabLink(() => ctx), m2: new GrabLink(() => ctx) };
      const where: Record<string, [number, number, number]> = { m1: [0, 0, 0], m2: [1, 0, 0] };
      const env = (own: 'm1' | 'm2'): GrabEnv => ({ now: 5, own, pos: (id) => where[id] ?? null, yaw: () => 0 });
      const wire = (from: 'm1' | 'm2', effects: readonly GrabEffect[]) => {
        for (const e of effects) {
          if (e.kind !== 'send' || !isValidKloetzchenEvent(e.event, from, null, true)) continue;
          const to = e.event.to as 'm1' | 'm2';
          wire(to, links[to].receive(from, e.event, env(to)));
        }
      };
      const r = links.m1.invite('m2', env('m1'));
      if (r.ok) wire('m1', r.effects);
      const acc = links.m2.accept('m1', env('m2'));
      if (acc.ok) wire('m2', acc.effects);
      expect(links.m2.grip('m2') !== null).toBe(!isPublic);
      wire('m2', links.m2.release(env('m2')));
      expect(links.m1.grip('m1')).toBeNull();
    }
  });
});

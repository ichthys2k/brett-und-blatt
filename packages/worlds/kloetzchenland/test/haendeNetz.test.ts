import { describe, expect, it } from 'vitest';
import { ITEMS_MAX_BOXES, ITEMS_MAX_RINGS, MeshHostTransport, type WorldRoomBridge } from '@brett-und-blatt/welt3d';
import type { RoomMessage } from '@brett-und-blatt/online';
import { settleAwaiting, fundFaellt, fundStelle, switchEnabled } from '../src/beute';
import { HAND_MAX_PARTS, REMOTE_HANDS_MAX_PARTS } from '../src/hand';
import { HAND_MIN_MS, HAND_REPEAT_MS, HaendeNetz } from '../src/haendeNetz';
import { applyKloetzchenEvent, isValidKloetzchenEvent, type KloetzchenNetEvent } from '../src/net';
import { createStarterKloetzchenDoc } from '../src/storage';


describe('Werkzeuge bei Mitspielern: Meldung', () => {
  it('nur beim Wechsel, mit Pause; eine leere Hand am Anfang ist keine Meldung', () => {
    const n = new HaendeNetz();
    expect(n.tick(null, 0)).toEqual([]);
    expect(n.tick('axt-stein', 250)).toEqual([{ to: null, i: 'axt-stein' }]);
    expect(n.tick('axt-stein', 5000)).toEqual([]);
    expect(n.tick('schaufel-holz', 5000)).toHaveLength(1);
    // Schnelles Hin und Her: erst nach der Pause, und dann nur der letzte Stand.
    expect(n.tick('axt-stein', 5000 + HAND_MIN_MS - 1)).toEqual([]);
    expect(n.tick('schaufel-holz', 5000 + HAND_MIN_MS)).toEqual([]);
    expect(n.tick(null, 6000)).toEqual([{ to: null, i: '' }]);
    expect(n.tick(null, 6000 + 2 * HAND_REPEAT_MS)).toEqual([]);
  });

  it('Neue erfahren es gezielt, viele zugleich mit einer Meldung; Verlorenes kommt nach', () => {
    const n = new HaendeNetz();
    n.joined('b');
    expect(n.tick(null, 0)).toEqual([]);
    n.tick('axt-stein', 0);
    n.joined('c');
    expect(n.tick('axt-stein', 1000)).toEqual([{ to: 'c', i: 'axt-stein' }]);
    for (const id of ['d', 'e', 'f']) n.joined(id);
    expect(n.tick('axt-stein', 2000)).toEqual([{ to: null, i: 'axt-stein' }]);
    expect(n.tick('axt-stein', 2000 + HAND_REPEAT_MS)).toEqual([{ to: null, i: 'axt-stein' }]);
  });

  it('merkt sich nur bekannte Modelle; wer geht, wird vergessen', () => {
    const n = new HaendeNetz();
    n.receive('b', 'schwert-erz');
    expect(n.hands.get('b')).toBe('schwert-erz');
    n.receive('b', 'zauberstab-gold');
    expect(n.hands.size).toBe(0);
    n.receive('b', 'axt-holz');
    n.left('b');
    expect(n.hands.size).toBe(0);
  });

  it('nimmt nur Kennungen an, nie Text oder fremde Absender, und ändert die Welt nicht', () => {
    const ok = (i: unknown, by = 'b') => isValidKloetzchenEvent({ type: 'hand', i, by }, 'b', 'a', false);
    for (const i of ['axt-stein', '', 'zauberstab-gold']) expect(ok(i)).toBe(true);
    for (const i of ['Hallo du', 'axt', 'axt-stein ', 5, null, undefined, 'a'.repeat(40)]) expect(ok(i)).toBe(false);
    expect(ok('axt-stein', 'c')).toBe(false);
    const doc = createStarterKloetzchenDoc('hand');
    expect(applyKloetzchenEvent(doc, { type: 'hand', i: 'axt-stein', by: 'b' }, 'a')).toBe(doc);
  });

  it('ein Stand, der eine Meldung nicht kennt, übergeht sie still und liest die nächste', () => {
    let deliver: (m: { from: string; payload: string }) => void = () => undefined;
    const sent: unknown[] = [];
    const bridge: WorldRoomBridge = {
      send: (m) => sent.push(m),
      onRtc: () => () => undefined,
      onWorldPose: () => () => undefined,
      onWorldEvent: (h) => {
        deliver = h;
        return () => undefined;
      },
    };
    const t = new MeshHostTransport<KloetzchenNetEvent, unknown>({ bridge, localMemberId: 'a', forceFallback: true, eventFilter: (from, ev, host) => isValidKloetzchenEvent(ev, from, host, true) });
    const member = (id: string) => ({ id, name: id, connected: true, world: true });
    t.syncRoom({ members: [member('a'), member('b')], hostId: 'a', lobby: { isPublic: false } } as unknown as RoomMessage);
    const got: string[] = [];
    t.onEvent((_from, ev) => got.push(ev.type));
    sent.length = 0;
    deliver({ from: 'b', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'kuenftig', i: 'axt-stein', by: 'b' } }) });
    deliver({ from: 'b', payload: JSON.stringify({ k: 'e', s: 2, p: { type: 'emote', id: 'winken', by: 'b' } }) });
    expect(got).toEqual(['emote']);
    expect(sent).toEqual([]);
    t.dispose();
  });

  it('Beute, eigene Hand und fremde Hände bleiben zusammen unter 10 000 Dreiecken', () => {
    expect((ITEMS_MAX_BOXES + HAND_MAX_PARTS + REMOTE_HANDS_MAX_PARTS) * 12 + ITEMS_MAX_RINGS * 24).toBeLessThan(10_000);
  });

  it('lässt sich mit ?haende=0 abschalten', () => {
    expect(switchEnabled('haende', { search: '', hash: '#/welt/kloetzchenland' })).toBe(true);
    expect(switchEnabled('haende', { search: '?haende=0', hash: '' })).toBe(false);
    expect(switchEnabled('haende', { search: '', hash: '#/welt/kloetzchenland?haende=0' })).toBe(false);
  });
});

describe('Beute der Wesen am Boden', () => {
  it('im Raum nur, wo der Server sie annimmt; allein überall', () => {
    expect(fundFaellt(true, [0, 5, 0], [8, 5, 0])).toBe(true);
    expect(fundFaellt(true, [0, 5, 0], [20, 5, 0])).toBe(false);
    expect(fundFaellt(false, [0, 5, 0], [20, 5, 0])).toBe(true);
  });

  it('Funde mehrerer Personen liegen nebeneinander, aber in der Zelle des Wesens', () => {
    const spots = ['m1', 'm2', 'm3'].flatMap((id) => [0, 1].map((i) => fundStelle([-3.1, 5, 8.9], id, i)));
    for (const [x, , z] of spots) expect([Math.floor(x), Math.floor(z)]).toEqual([-4, 8]);
    expect(new Set(spots.map((p) => `${p[0].toFixed(1)},${p[2].toFixed(1)}`)).size).toBe(spots.length);
  });

  it('was der Server auslässt, bleibt offen und kommt in den Beutel', () => {
    const open = [{ item: 'broesel', count: 1, at: 1 }, { item: 'erz', count: 6, at: 1 }, { item: 'broesel', count: 8, at: 2 }];
    expect(settleAwaiting(open, 'broesel', 1)).toEqual(open.slice(1));
    expect(settleAwaiting(open, 'broesel', 3)).toEqual([open[1], { item: 'broesel', count: 6, at: 2 }]);
    expect(settleAwaiting(open, 'broesel', 9)).toEqual([open[1]]);
    expect(settleAwaiting(open, 'erz', 0)).toEqual(open);
  });
});

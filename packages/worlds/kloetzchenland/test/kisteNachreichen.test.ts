import { createSharedClient, createSharedState, hostReceive, receiveShared, submitShared, type PeerIntent } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BEUTEL_ID, KISTE_ID, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from '../src/hud';
import { isValidKisteEvent, parseStoredKiste } from '../src/kiste';

/* Geteilte Kiste: Ein ausgefallener oder ungültiger Umschlag darf keine Gegenstände kosten. */

const start = () => createSharedState(parseStoredKiste(null).containers);
const summe = (s: ReturnType<typeof start>) => s.containers[KISTE_ID]!.slots.reduce((n, x) => n + (x?.count ?? 0), 0);

function zweiZuege() {
  let client = createSharedClient(start());
  const msgs: PeerIntent[] = [];
  for (const count of [5, 3]) {
    const r = submitShared(client, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, 'gast', { type: 'quick', from: { container: BEUTEL_ID, index: 0 } }, [{ item: 'holz', count }], 0);
    if (!('msg' in r)) throw new Error(r.reason);
    client = r.client;
    msgs.push(r.msg);
  }
  return { client, msgs };
}

describe('Nachgereichte und ungültige Umschläge', () => {
  it('ein verlorener erster Umschlag wirkt beim erneuten Senden, und genau einmal', () => {
    const { client, msgs } = zweiZuege();
    const second = hostReceive(start(), KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, 'gast', msgs[1]);
    const after = receiveShared(client, second.sync!, 'gast');
    expect(after.client.pending.map((p) => p.msg.env.seq)).toEqual([1]);
    const first = hostReceive(second.state, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, 'gast', msgs[0]);
    expect(summe(first.state)).toBe(8);
    expect(first.state.seen.gast).toBe(2);
    const again = hostReceive(first.state, KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, 'gast', msgs[0]);
    expect(summe(again.state)).toBe(8);
    expect(receiveShared(after.client, first.sync!, 'gast').client.pending).toHaveLength(0);
  });

  it('ein ungültiger Umschlag wird abgelehnt, das Mitgebrachte kommt zurück', () => {
    const { client, msgs } = zweiZuege();
    const broken = { ...msgs[0]!, carry: [{ item: 'gibtsnicht', count: 1 }] };
    const r = hostReceive(start(), KLOETZCHEN_ITEMS, KLOETZCHEN_HUD, 'gast', broken);
    expect(r.sync?.ack).toMatchObject({ ok: false, invalid: true, give: [] });
    expect(receiveShared(client, r.sync!, 'gast').acks[0]?.give).toEqual([{ item: 'holz', count: 5 }]);
  });

  it('nimmt keinen Bescheid ohne saubere Liste an', () => {
    const state = start();
    const ev = { type: 'kiste', sync: { state, ack: { by: 'gast', seq: 1, ok: true } } };
    expect(isValidKisteEvent(ev, 'chefin', 'chefin')).toBe(false);
  });
});

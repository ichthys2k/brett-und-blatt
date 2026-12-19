import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@brett-und-blatt/online';
import { TAUSCH_RESEND_MS, TauschClient, containerOfTausch, waage } from '../src/tausch';

function setup() {
  const sent: ClientMessage[] = [];
  const credits: [string, number][] = [];
  const store: string[] = [];
  const client = new TauschClient(
    { send: (m) => sent.push(m), credit: (i, c) => credits.push([i, c]), grantLog: { load: () => [...store], save: (l) => store.splice(0, store.length, ...l) } },
    () => 0.5,
  );
  return { client, sent, credits, store };
}
const opOf = (m: ClientMessage) => (m as Extract<ClientMessage, { type: 'worldTrade' }>).op;

describe('TauschClient', () => {
  it('legt zurück, wenn der Server das Angebot ablehnt, und wiederholt unbeantwortete Vorgänge mit derselben Kennung', () => {
    const { client, sent, credits } = setup();
    client.offer('holz', 4, 0);
    client.tick(TAUSCH_RESEND_MS + 1);
    expect(sent).toHaveLength(2);
    expect(opOf(sent[0]!)).toBe(opOf(sent[1]!));
    client.receive({ type: 'worldTrade', now: 1, result: { op: opOf(sent[0]!), ok: false, act: 'offer', why: 'full' } });
    expect(credits).toEqual([['holz', 4]]);
    // Eine zweite (doppelte) Antwort bucht nichts mehr.
    client.receive({ type: 'worldTrade', now: 1, result: { op: opOf(sent[0]!), ok: false, act: 'offer', why: 'full' } });
    expect(credits).toHaveLength(1);
  });

  it('schreibt einen Anteil genau einmal gut und bestätigt ihn jedes Mal', () => {
    const { client, sent, credits, store } = setup();
    const grant = { op: 'yabc', item: 'stein', count: 3 };
    client.receive({ type: 'worldTrade', now: 1, grants: [grant] });
    client.receive({ type: 'worldTrade', now: 2, grants: [grant] });
    expect(credits).toEqual([['stein', 3]]);
    expect(store).toEqual(['yabc']);
    expect(sent.filter((m) => m.type === 'worldTrade' && m.action.act === 'ack')).toHaveLength(2);
    // Nach Neuladen: nur bestätigen.
    const again = new TauschClient({ send: () => undefined, credit: (i, c) => credits.push([i, c]), grantLog: { load: () => [...store], save: () => undefined } });
    again.receive({ type: 'worldTrade', now: 3, grants: [grant] });
    expect(credits).toHaveLength(1);
  });

  it('beim Verlassen gehen unbeantwortete Angebote zurück', () => {
    const { client, credits } = setup();
    client.offer('holz', 2, 0);
    client.withdraw('holz', 1, 0);
    client.dispose();
    expect(credits).toEqual([['holz', 2]]);
  });

  it('zeigt die Ablage als Behälter', () => {
    expect(containerOfTausch([{ item: 'holz', count: 4 }]).slots[0]).toEqual({ item: 'holz', count: 4 });
  });
});

describe('Wertwaage', () => {
  it('warnt nur bei deutlich ungleichem Tausch', () => {
    expect(waage([{ item: 'holz', count: 1 }], [{ item: 'planken', count: 4 }]).level).toBe('gleich');
    expect(waage([{ item: 'erz', count: 10 }], [{ item: 'sand', count: 2 }]).level).toBe('stark');
    expect(waage([{ item: 'holz', count: 5 }], [{ item: 'sand', count: 10 }]).level).toBe('etwas');
  });
});

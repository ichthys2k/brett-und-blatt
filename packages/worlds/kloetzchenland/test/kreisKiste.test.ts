import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@brett-und-blatt/online';
import { beutelToContainer } from '@brett-und-blatt/hud/light';
import { KLOETZCHEN_ITEMS, BEUTEL_ID, KREIS_KISTE_ID } from '../src/hud';
import { KREIS_RESEND_MS, KreisKisteClient, containerOfKreis, debitBeutel, kreisStepOf, type ChestMessage } from '../src/kreisKiste';

const view = (slots: ({ item: string; count: number } | null)[] = []) => ({
  slots: Array.from({ length: 18 }, (_, i) => slots[i] ?? null),
  config: { locked: false, defaultRole: 'take' as const, dropbox: false, takeLimitPerHour: null, newcomerPutOnly: false },
  roles: {},
  log: [],
  you: { put: true, take: true, host: false },
});

function setup() {
  const sent: ClientMessage[] = [];
  const credited: [string, number][] = [];
  const client = new KreisKisteClient({ send: (m) => sent.push(m), credit: (i, c) => credited.push([i, c]) }, () => 0.5);
  const opOf = (n: number) => (sent[n] as Extract<ClientMessage, { type: 'worldChest' }>).op;
  return { client, sent, credited, opOf };
}

describe('Kreiskiste im Client', () => {
  it('Einlegen: bei Ablehnung kommt die Menge zurück, bei ok nicht', () => {
    const { client, credited, opOf } = setup();
    client.put('holz', 5, 0);
    client.put('stein', 2, 0);
    client.receive({ type: 'worldChest', now: 0, result: { op: opOf(0), ok: false, act: 'put', why: 'full' } } as ChestMessage);
    client.receive({ type: 'worldChest', now: 0, result: { op: opOf(1), ok: true, act: 'put', item: 'stein', count: 2 } } as ChestMessage);
    expect(credited).toEqual([['holz', 5]]);
    expect(client.pendingCount).toBe(0);
  });

  it('Entnehmen: genau einmal gutschreiben, Wiederholung und fremde Antworten buchen nichts', () => {
    const { client, credited, opOf } = setup();
    client.take(0, 3, 0);
    const ok = { op: opOf(0), ok: true, act: 'take', item: 'holz', count: 3 };
    client.receive({ type: 'worldChest', now: 0, result: ok } as ChestMessage);
    client.receive({ type: 'worldChest', now: 0, result: { ...ok, repeat: true } } as ChestMessage);
    client.receive({ type: 'worldChest', now: 0, result: { ...ok, op: 'fremd1234' } } as ChestMessage);
    expect(credited).toEqual([['holz', 3]]);
  });

  it('wiederholt unbeantwortete Vorgänge mit derselben Kennung; beim Verlassen kehren Einlagen zurück', () => {
    const { client, sent, credited, opOf } = setup();
    client.put('holz', 5, 0);
    client.tick(KREIS_RESEND_MS - 1);
    expect(sent).toHaveLength(1);
    client.tick(KREIS_RESEND_MS);
    expect(sent).toHaveLength(2);
    expect(opOf(1)).toBe(opOf(0));
    client.dispose();
    expect(credited).toEqual([['holz', 5]]);
  });

  it('Anteile: einmal gutschreiben (auch nach erneutem Anbieten), jedes Mal bestätigen', () => {
    const { client, sent, credited } = setup();
    const msg = { type: 'worldChest', now: 0, grants: [{ op: 'g1', item: 'holz', count: 4 }] } as ChestMessage;
    client.receive(msg);
    client.receive(msg);
    expect(credited).toEqual([['holz', 4]]);
    expect(sent.filter((m) => m.type === 'worldChest' && m.action.act === 'ack')).toHaveLength(2);
  });

  it('merkt gutgeschriebene Anteile über ein Neuladen hinweg', () => {
    let saved: string[] = [];
    const log = { load: () => saved, save: (l: string[]) => (saved = l) };
    const credited: [string, number][] = [];
    const make = () => new KreisKisteClient({ send: () => undefined, credit: (i, c) => credited.push([i, c]), grantLog: log });
    const msg = { type: 'worldChest', now: 0, grants: [{ op: 'g9', item: 'holz', count: 4 }] } as ChestMessage;
    make().receive(msg);
    make().receive(msg);
    expect(credited).toEqual([['holz', 4]]);
  });

  it('begrenzt offene Vorgänge', () => {
    const { client } = setup();
    for (let i = 0; i < 16; i += 1) expect(client.put('holz', 1, 0)).toBe(true);
    expect(client.canSubmit()).toBe(false);
    expect(client.put('holz', 1, 0)).toBe(false);
  });
});

describe('Beutel und Fenster', () => {
  it('debitBeutel nimmt genau die Menge oder nichts', () => {
    expect(debitBeutel({ holz: 5 }, 'holz', 5)).toEqual({});
    expect(debitBeutel({ holz: 5 }, 'holz', 6)).toBeNull();
    expect(debitBeutel({ holz: 5 }, 'unbekannt', 1)).toBeNull();
  });

  it('übersetzt Zugvorschläge in Einlegen und Entnehmen', () => {
    const beutel = beutelToContainer({ holz: 7 }, KLOETZCHEN_ITEMS, { id: BEUTEL_ID });
    const kiste = containerOfKreis(view([{ item: 'stein', count: 4 }]));
    expect(kreisStepOf({ type: 'quick', from: { container: BEUTEL_ID, index: 0 }, count: 3 }, beutel, kiste)).toEqual({ kind: 'put', item: 'holz', count: 3 });
    expect(kreisStepOf({ type: 'quick', from: { container: KREIS_KISTE_ID, index: 0 } }, beutel, kiste)).toEqual({ kind: 'take', slot: 0, count: 4 });
    expect(kreisStepOf({ type: 'sort', container: BEUTEL_ID }, beutel, kiste)).toBeNull();
  });
});

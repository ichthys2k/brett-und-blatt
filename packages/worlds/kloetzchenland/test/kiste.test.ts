import { LoopbackWorldNetHub, WorldMessageBudget } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { createKisteNet, parseStoredKiste, type KisteNet, type KisteNetEvent } from '../src/kiste';
import type { Beutel } from '../src/kreislauf';
import { isValidKloetzchenEvent, isValidKloetzchenSnapshot, snapshotFromKloetzchenDoc, type KloetzchenNetEvent } from '../src/net';
import { createStarterKloetzchenDoc } from '../src/storage';
import { beutelToContainer } from '@brett-und-blatt/hud/light';
import { BEUTEL_ID, KISTE_ID, KLOETZCHEN_ITEMS } from '../src/hud';

/*
 * Gemeinsame Kiste (HUD H4 #1807): zwei Teilnehmer über den Loopback-Transport, Vorhersage beim Gast, Bestätigung durch die
 * Raumleitung und ein Nachzügler, der die Kiste im Snapshot bekommt.
 */

const leer = (): Beutel => ({});

/** Platz eines Fundstücks im Beutel, wie ihn das Fenster zeigt. */
function platz(beutel: Beutel, item: string): number {
  return beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }).slots.findIndex((s) => s?.item === item);
}

function kisteSumme(net: KisteNet, item: string): number {
  return (net.view()?.slots ?? []).reduce((n, s) => n + (s && s.item === item ? s.count : 0), 0);
}

function mitglied(hub: LoopbackWorldNetHub<KloetzchenNetEvent, unknown>, id: string, store?: { raw: string | null }) {
  const transport = hub.connect(id);
  const net = createKisteNet({
    budget: new WorldMessageBudget(8, 12),
    load: () => store?.raw ?? null,
    save: (raw) => {
      if (store) store.raw = raw;
    },
    now: () => 0,
  });
  const gaben: { item: string; count: number }[] = [];
  net.onGive = (stacks) => gaben.push(...stacks);
  transport.onEvent((from, ev) => {
    if (!isValidKloetzchenEvent(ev, from, transport.hostMemberId, true)) return;
    if (ev.type === 'kiste-zug' || ev.type === 'kiste') net.receive(from, ev as KisteNetEvent);
  });
  transport.onHostChange(() => net.hostChanged());
  net.attach(transport as never);
  return { transport, net, gaben };
}

describe('Gemeinsame Kiste über den Welt-Transport (H4 #1807)', () => {
  it('ein Gast legt hinein, die Raumleitung bestätigt, beide sehen denselben Stand', () => {
    const hub = new LoopbackWorldNetHub<KloetzchenNetEvent, unknown>();
    const store = { raw: null as string | null };
    const a = mitglied(hub, 'a', store);
    const b = mitglied(hub, 'b');
    expect(a.transport.isHost).toBe(true);
    expect(a.net.diagnostics().role).toBe('raumleitung');
    expect(b.net.diagnostics().role).toBe('gast');

    const beutel: Beutel = { holz: 5 };
    const r = b.net.submit({ type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'holz') } }, beutel);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.beutel.holz ?? 0).toBe(0);
    expect(kisteSumme(a.net, 'holz')).toBe(5);
    expect(kisteSumme(b.net, 'holz')).toBe(5);
    expect(b.net.diagnostics().pending).toBe(0);
    // Die Raumleitung speichert die Kiste auf ihrem Gerät.
    expect(parseStoredKiste(store.raw).containers[KISTE_ID]!.slots.some((s) => s?.item === 'holz')).toBe(true);

    // Die Raumleitung nimmt zwei Holz heraus: sie landen sofort in ihrem Beutel.
    const take = a.net.submit({ type: 'take', from: KISTE_ID, item: 'holz', count: 2 }, leer());
    expect(take).toMatchObject({ ok: true });
    if (take.ok) expect(take.beutel.holz).toBe(2);
    expect(kisteSumme(b.net, 'holz')).toBe(3);
  });

  it('ein Gast nimmt heraus und bekommt die Dinge mit dem Bescheid', () => {
    const hub = new LoopbackWorldNetHub<KloetzchenNetEvent, unknown>();
    const a = mitglied(hub, 'a');
    const b = mitglied(hub, 'b');
    a.net.submit({ type: 'quick', from: { container: BEUTEL_ID, index: platz({ stein: 4 }, 'stein') } }, { stein: 4 });
    // Herausnehmen per Schnelltransfer vom Kistenplatz (wie Umschalt-Klick im Fenster).
    const index = b.net.view()!.slots.findIndex((s) => s?.item === 'stein');
    const r = b.net.submit({ type: 'quick', from: { container: KISTE_ID, index }, count: 3 }, leer());
    expect(r).toMatchObject({ ok: true });
    expect(b.gaben).toEqual([{ item: 'stein', count: 3 }]);
    expect(kisteSumme(a.net, 'stein')).toBe(1);
  });

  it('ein Nachzügler bekommt die Kiste im Snapshot der Welt', () => {
    const hub = new LoopbackWorldNetHub<KloetzchenNetEvent, unknown>();
    const a = mitglied(hub, 'a');
    mitglied(hub, 'b');
    a.net.submit({ type: 'quick', from: { container: BEUTEL_ID, index: platz({ holz: 7 }, 'holz') } }, { holz: 7 });

    const snap = snapshotFromKloetzchenDoc(createStarterKloetzchenDoc(), a.net.snapshotState());
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    const c = mitglied(hub, 'c');
    expect(kisteSumme(c.net, 'holz')).toBe(0);
    c.net.receiveSnapshot(JSON.parse(JSON.stringify(snap)).kiste);
    expect(kisteSumme(c.net, 'holz')).toBe(7);
  });

  it('weist Kisten-Stände von Nicht-Raumleitungen zurück', () => {
    const state = parseStoredKiste(null);
    expect(isValidKloetzchenEvent({ type: 'kiste', sync: { state }, by: 'b' }, 'b', 'a', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'kiste', sync: { state }, by: 'a' }, 'a', 'a', true)).toBe(true);
    expect(isValidKloetzchenEvent({ type: 'kiste-zug', msg: 'quatsch', by: 'b' }, 'b', 'a', true)).toBe(false);
  });

  it('bleibt nach einem Wechsel der Raumleitung gleich', () => {
    const hub = new LoopbackWorldNetHub<KloetzchenNetEvent, unknown>();
    const a = mitglied(hub, 'a');
    const b = mitglied(hub, 'b');
    b.net.submit({ type: 'quick', from: { container: BEUTEL_ID, index: platz({ holz: 2 }, 'holz') } }, { holz: 2 });
    hub.setHost('b');
    expect(b.net.diagnostics().role).toBe('raumleitung');
    expect(a.net.diagnostics().role).toBe('gast');
    expect(kisteSumme(a.net, 'holz')).toBe(2);
    expect(kisteSumme(b.net, 'holz')).toBe(2);
  });
});

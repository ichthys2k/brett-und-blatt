import { LoopbackWorldNetHub, WorldMessageBudget } from '@brett-und-blatt/welt3d/light';
import { BLOCK_KISTE, isContainerBlock } from '@brett-und-blatt/welt3d/light';
import { beutelToContainer, hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BEUTEL_ID, KISTENBLOCK_ID, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from '../src/hud';
import { createKistenNet, type KistenNet } from '../src/kistenNet';
import type { KisteNetEvent } from '../src/kiste';
import {
  KISTEN_MAX,
  KISTE_NOTICE_FULL,
  applyKistenLocal,
  isValidKisten,
  kisteIsEmpty,
  kistenKey,
  parseKisten,
  withKiste,
  type KistenInhalt,
} from '../src/kisten';
import { craft, createKreislaufState, ITEM_BLOCK, itemKeyOfBlock, type Beutel } from '../src/kreislauf';
import { isValidKloetzchenEvent, isValidKloetzchenSnapshot, mergeKloetzchenSnapshot, snapshotFromKloetzchenDoc, type KloetzchenNetEvent } from '../src/net';
import { createStarterKloetzchenDoc, parseKloetzchenDoc, serializeKloetzchenDoc, withKisteInDoc } from '../src/storage';

/*
 * Kisten als Blöcke (Welten-Ausbau 3.C, #1843): Umlagern allein und im Raum, volle Kiste nicht abbaubar, Host-Autorität,
 * Dokumentformat (v1 lädt, v2 trägt `kisten`).
 */

const KEY = kistenKey(4, 5, 6);
const POS = [4, 5, 6] as const;

function summe(beutel: Beutel, kisten: KistenInhalt | undefined, key: string, item: string): number {
  const inKiste = (kisten?.[key] ?? []).reduce((n, s) => n + (s && s.item === item ? s.count : 0), 0);
  return (beutel[item as keyof Beutel] ?? 0) + inKiste;
}

function platz(beutel: Beutel, item: string): number {
  return beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }).slots.findIndex((s) => s?.item === item);
}

describe('Block Kiste und Rezept', () => {
  it('ist ein Behälterblock mit Fundstück und Rezept 8 Planken → Kiste', () => {
    expect(isContainerBlock(BLOCK_KISTE)).toBe(true);
    expect(itemKeyOfBlock(BLOCK_KISTE)).toBe('kiste');
    expect(ITEM_BLOCK.kiste).toBe(BLOCK_KISTE);
    const s0 = { ...createKreislaufState(), beutel: { planken: 8 } };
    const s1 = craft(s0, 'kiste', []);
    expect(s1?.beutel).toMatchObject({ planken: 0, kiste: 1 });
    expect(craft({ ...createKreislaufState(), beutel: { planken: 7 } }, 'kiste', [])).toBeNull();
  });

  it('der Behälter der Kiste hat 9 Plätze, höchstens 99 je Platz und gehört der Raumleitung', () => {
    const def = KLOETZCHEN_HUD.containers.find((c) => c.id === KISTENBLOCK_ID)!;
    expect(def).toMatchObject({ form: 'grid', size: 9, authority: 'host' });
    expect(KLOETZCHEN_ITEMS.find((i) => i.id === 'kiste')?.maxStack).toBe(99);
  });

  it('besteht die allgemeinen Prüfungen der HUD-Aufstellung', () => {
    for (const check of hudContractChecks(KLOETZCHEN_HUD)) expect(() => check.run(), check.name).not.toThrow();
  });
});

describe('Umlagern allein (authority local, applyIntent)', () => {
  it('Schnellverschieben in die Kiste und zurück: nichts geht verloren, nichts entsteht', () => {
    const beutel: Beutel = { holz: 5, stein: 3 };
    const r1 = applyKistenLocal(undefined, KEY, beutel, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'holz') } });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.beutel.holz ?? 0).toBe(0);
    expect(r1.kisten[KEY]).toEqual([{ item: 'holz', count: 5 }]);
    expect(summe(r1.beutel, r1.kisten, KEY, 'holz')).toBe(5);
    const r2 = applyKistenLocal(r1.kisten, KEY, r1.beutel, { type: 'take', from: KISTENBLOCK_ID, item: 'holz', count: 2 });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.beutel.holz).toBe(2);
    expect(r2.kisten[KEY]).toEqual([{ item: 'holz', count: 3 }]);
    expect(summe(r2.beutel, r2.kisten, KEY, 'holz')).toBe(5);
  });

  it('höchstens 99 je Platz, neun Plätze: mehr bleibt im Beutel', () => {
    let beutel: Beutel = { holz: 150 };
    let kisten: KistenInhalt | undefined;
    const r = applyKistenLocal(kisten, KEY, beutel, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'holz') } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.kisten[KEY]).toEqual([{ item: 'holz', count: 99 }, { item: 'holz', count: 51 }]);
    // Neun verschiedene Arten füllen alle Plätze; die zehnte passt nicht.
    const arten = ['gras', 'erde', 'stein', 'holz', 'pflaster', 'fachwerk', 'dachziegel', 'laub', 'sand'] as const;
    beutel = Object.fromEntries([...arten, 'schnee'].map((a) => [a, 1])) as Beutel;
    kisten = undefined;
    for (const a of arten) {
      const step = applyKistenLocal(kisten, KEY, beutel, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, a) } });
      expect(step.ok).toBe(true);
      if (!step.ok) return;
      kisten = step.kisten;
      beutel = step.beutel;
    }
    const voll = applyKistenLocal(kisten, KEY, beutel, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'schnee') } });
    expect(voll).toEqual({ ok: false, reason: 'full' });
    expect(kisten?.[KEY]).toHaveLength(9);
  });

  it('eine volle Kiste lässt sich nicht abbauen (Erst ausräumen), eine leere schon', () => {
    const beutel: Beutel = { holz: 1 };
    const r = applyKistenLocal(undefined, KEY, beutel, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'holz') } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(kisteIsEmpty(r.kisten[KEY])).toBe(false);
    expect(KISTE_NOTICE_FULL).toContain('Erst ausräumen');
    const net = createKistenNet({ load: (k) => r.kisten[k] });
    expect(net.hasContent(KEY)).toBe(true);
    const leer = applyKistenLocal(r.kisten, KEY, r.beutel, { type: 'take', from: KISTENBLOCK_ID, item: 'holz', count: 1 });
    expect(leer.ok).toBe(true);
    if (!leer.ok) return;
    expect(leer.kisten[KEY]).toBeUndefined();
    expect(createKistenNet({ load: (k) => leer.kisten[k] }).hasContent(KEY)).toBe(false);
  });
});

function mitglied(hub: LoopbackWorldNetHub<KloetzchenNetEvent, unknown>, id: string, docs: { kisten: KistenInhalt }) {
  const transport = hub.connect(id);
  const net: KistenNet = createKistenNet({
    budget: new WorldMessageBudget(8, 12),
    load: (key) => docs.kisten[key],
    onChange: (key, slots) => {
      docs.kisten = withKiste(docs.kisten, key, slots);
    },
    now: () => 0,
  });
  net.onGive = () => undefined;
  transport.onEvent((from, ev) => {
    if (!isValidKloetzchenEvent(ev, from, transport.hostMemberId, true)) return;
    if (ev.type === 'kiste-zug' || ev.type === 'kiste') net.receive(from, ev as KisteNetEvent);
  });
  transport.onHostChange(() => net.hostChanged());
  net.attach(transport as never);
  return { transport, net };
}

describe('Kisten im Raum: die Raumleitung entscheidet', () => {
  it('ein Gast legt hinein, die Raumleitung bestätigt und speichert, beide sehen dasselbe', () => {
    const hub = new LoopbackWorldNetHub<KloetzchenNetEvent, unknown>();
    const hostDoc = { kisten: {} as KistenInhalt };
    const gastDoc = { kisten: {} as KistenInhalt };
    const a = mitglied(hub, 'a', hostDoc);
    const b = mitglied(hub, 'b', gastDoc);
    expect(a.transport.isHost).toBe(true);
    const beutel: Beutel = { holz: 5 };
    const r = b.net.submit(KEY, { type: 'quick', from: { container: BEUTEL_ID, index: platz(beutel, 'holz') } }, beutel);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.beutel.holz ?? 0).toBe(0);
    expect(hostDoc.kisten[KEY]).toEqual([{ item: 'holz', count: 5 }]);
    expect(a.net.view(KEY)?.slots[0]).toEqual({ item: 'holz', count: 5 });
    expect(b.net.view(KEY)?.slots[0]).toEqual({ item: 'holz', count: 5 });
    expect(a.net.hasContent(KEY)).toBe(true);
    expect(b.net.hasContent(KEY)).toBe(true);
    // Zwei Kisten an verschiedenen Orten sind getrennt.
    expect(a.net.view(kistenKey(9, 9, 9))).toBeNull();
    // Die Raumleitung nimmt heraus: es landet sofort bei ihr, die Kiste ist wieder leer und fällt aus der Liste.
    const take = a.net.submit(KEY, { type: 'take', from: KISTENBLOCK_ID, item: 'holz', count: 5 }, {});
    expect(take).toMatchObject({ ok: true });
    if (take.ok) expect(take.beutel.holz).toBe(5);
    expect(hostDoc.kisten[KEY]).toBeUndefined();
    expect(b.net.hasContent(KEY)).toBe(false);
  });

  it('nur die Raumleitung schickt den Stand; Gäste können keinen Inhalt behaupten', () => {
    const state = {
      containers: { [KISTENBLOCK_ID]: { id: KISTENBLOCK_ID, form: 'grid', slots: Array.from({ length: 9 }, () => null), owner: { kind: 'world' }, authority: 'host', rev: 1 } },
      seen: {},
      acks: {},
    };
    const ev = (by: string): KloetzchenNetEvent => ({ type: 'kiste', pos: POS, sync: { state }, by }) as unknown as KloetzchenNetEvent;
    expect(isValidKloetzchenEvent(ev('host'), 'host', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(ev('gast'), 'gast', 'host', true)).toBe(false);
    // Zu viele Plätze, zu viele Stück oder ein fremder Ort werden verworfen.
    const slots = (n: number, count = 1) => Array.from({ length: n }, () => ({ item: 'holz', count }));
    const with_ = (s: unknown[]) => ({ ...state, containers: { [KISTENBLOCK_ID]: { ...state.containers[KISTENBLOCK_ID], slots: s } } });
    expect(isValidKloetzchenEvent({ ...ev('host'), sync: { state: with_(slots(10)) } } as never, 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev('host'), sync: { state: with_(slots(9, 100)) } } as never, 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev('host'), sync: { state: with_(slots(9, 99)) } } as never, 'host', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent({ ...ev('host'), pos: [1, 2] } as never, 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev('host'), pos: [99999, 2, 3] } as never, 'host', 'host', true)).toBe(false);
  });

  it('ein Gast kann nicht verbrauchen oder gewähren (consume, grant) und die Kiste nicht aus nichts füllen', () => {
    const hub = new LoopbackWorldNetHub<KloetzchenNetEvent, unknown>();
    const hostDoc = { kisten: {} as KistenInhalt };
    const a = mitglied(hub, 'a', hostDoc);
    const b = mitglied(hub, 'b', { kisten: {} });
    const r = b.net.submit(KEY, { type: 'grant', to: [KISTENBLOCK_ID], stacks: [{ item: 'holz', count: 50 }] } as never, {});
    expect(r.ok).toBe(false);
    expect(hostDoc.kisten[KEY]).toBeUndefined();
    expect(a.net.hasContent(KEY)).toBe(false);
  });
});

describe('Dokument und Schnappschuss', () => {
  it('ein v1-Dokument lädt weiter, ohne Kisten', () => {
    const v1 = JSON.stringify({ v: 1, rev: 7, seed: 'alt', allowGuestsBuild: true, deltas: [[0, 1, 0, 5, 3]] });
    const doc = parseKloetzchenDoc(v1);
    expect(doc.v).toBe(1);
    expect(doc.kisten).toBeUndefined();
    expect(doc.deltas).toEqual([[0, 1, 0, 5, 3]]);
    // Ohne gefüllte Kisten bleibt es beim Speichern ein v1-Dokument (ältere Geräte lesen es weiter).
    expect(JSON.parse(serializeKloetzchenDoc(doc)).v).toBe(1);
  });

  it('ein v2-Dokument trägt seine Kisten, Unlesbares fällt weg', () => {
    const base = createStarterKloetzchenDoc('x');
    const doc = withKisteInDoc(base, KEY, [{ item: 'holz', count: 5 }, null, { item: 'stein', count: 99 }]);
    expect(doc.v).toBe(2);
    expect(doc.rev).toBe(base.rev + 1);
    const back = parseKloetzchenDoc(serializeKloetzchenDoc(doc));
    expect(back.v).toBe(2);
    expect(back.kisten?.[KEY]).toEqual([{ item: 'holz', count: 5 }, null, { item: 'stein', count: 99 }]);
    // Leere Kiste entfällt, ohne Kisten wird es wieder ein v1-Dokument.
    const leer = withKisteInDoc(doc, KEY, [null, null]);
    expect(leer.v).toBe(1);
    expect(leer.kisten).toBeUndefined();
    const roh = JSON.stringify({
      v: 2,
      rev: 2,
      seed: 'x',
      allowGuestsBuild: true,
      deltas: [],
      kisten: { [KEY]: [{ item: 'holz', count: 100 }], '1,2,3': [{ item: 'Gibt es nicht', count: 1 }], kaputt: [], '7,8,9': [{ item: 'holz', count: 2 }] },
    });
    expect(parseKloetzchenDoc(roh).kisten).toEqual({ '7,8,9': [{ item: 'holz', count: 2 }] });
    expect(parseKisten('kein objekt')).toEqual({});
  });

  it('Baukasten-Änderungen lassen die Kisten stehen; die Zahl der Kisten ist begrenzt', () => {
    const doc = withKisteInDoc(createStarterKloetzchenDoc('x'), KEY, [{ item: 'holz', count: 1 }]);
    const roh: Record<string, unknown> = {};
    for (let i = 0; i < KISTEN_MAX + 5; i += 1) roh[kistenKey(i, 1, 1)] = [{ item: 'holz', count: 1 }];
    expect(Object.keys(parseKisten(roh))).toHaveLength(KISTEN_MAX);
    expect(isValidKisten(roh)).toBe(false);
    expect(doc.kisten?.[KEY]).toHaveLength(1);
  });

  it('der Schnappschuss für Nachzügler trägt die Kisten, auch gültig geprüft und ins Gast-Dokument übernommen', () => {
    const doc = withKisteInDoc(createStarterKloetzchenDoc('x'), KEY, [{ item: 'holz', count: 5 }]);
    const snap = snapshotFromKloetzchenDoc(doc);
    expect(snap.kisten?.[KEY]).toEqual([{ item: 'holz', count: 5 }]);
    expect(isValidKloetzchenSnapshot(JSON.parse(JSON.stringify(snap)))).toBe(true);
    expect(isValidKloetzchenSnapshot({ ...snap, kisten: { [KEY]: [{ item: 'holz', count: 1000 }] } })).toBe(false);
    const gast = mergeKloetzchenSnapshot(createStarterKloetzchenDoc('x'), snap);
    expect(gast.kisten?.[KEY]).toEqual([{ item: 'holz', count: 5 }]);
    expect(gast.v).toBe(2);
    // Eine Welt ohne gefüllte Kisten schickt kein Feld (kleiner Schnappschuss).
    expect(snapshotFromKloetzchenDoc(createStarterKloetzchenDoc('x')).kisten).toBeUndefined();
  });
});

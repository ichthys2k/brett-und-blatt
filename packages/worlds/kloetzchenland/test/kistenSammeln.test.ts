import { beutelToContainer, bulkIntents, type BulkAction, type HudIntent } from '@brett-und-blatt/hud/light';
import { WorldMessageBudget } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { applyEigeneKiste, containerOfEigene } from '../src/eigeneKiste';
import { BEUTEL_ID, KISTENBLOCK_ID, KLOETZCHEN_ITEMS } from '../src/hud';
import type { KisteNetEvent } from '../src/kiste';
import { createKistenNet, type KistenNet } from '../src/kistenNet';
import { containerOfSlots, type KisteSlots } from '../src/kisten';
import { receiveIntoBeutel, createKreislaufState, type Beutel } from '../src/kreislauf';

/*
 * Sammelknöpfe im Raum: Auch bei vollem Beutel, voller Kiste, zwei Leuten an derselben Kiste und zu schnellen Zügen
 * verschwindet nichts. Die Leitung antwortet hier verzögert (Warteschlange), damit sich Züge überholen können.
 */

const POS = '1,2,3';

function raum(start: KisteSlots) {
  let clock = 0;
  const queue: (() => void)[] = [];
  let stored: KisteSlots = start;
  const members = new Map<string, { net: KistenNet; beutel: Beutel }>();
  const join = (id: string, beutel: Beutel) => {
    let doc: KisteSlots = stored;
    const net = createKistenNet({
      budget: new WorldMessageBudget(8, 12),
      load: () => (id === 'leitung' ? stored : doc),
      onChange: (_key, slots) => {
        if (id === 'leitung') stored = slots;
        else doc = slots;
      },
      now: () => clock,
    });
    const me = { net, beutel };
    members.set(id, me);
    net.onGive = (stacks) => {
      me.beutel = receiveIntoBeutel({ ...createKreislaufState(), beutel: me.beutel }, stacks).beutel;
    };
    const deliver = (to: string, ev: KisteNetEvent) => queue.push(() => members.get(to)?.net.receive(id, structuredClone(ev)));
    net.attach({
      isHost: id === 'leitung',
      hostMemberId: 'leitung',
      localMemberId: id,
      sendEvent: (ev) => [...members.keys()].filter((o) => o !== id).forEach((o) => deliver(o, ev)),
      sendEventTo: deliver,
    });
    return me;
  };
  return {
    join,
    stored: () => stored,
    /** Nachrichten zustellen; `je` Millisekunden vergehen vor jeder. */
    flush(je: number | ((i: number) => number) = 0) {
      for (let i = 0; queue.length > 0; i += 1) {
        clock += typeof je === 'number' ? je : je(i);
        queue.shift()!();
      }
    },
    settle() {
      for (let i = 0; i < 40; i += 1) {
        clock += 2000;
        for (const m of members.values()) m.net.tick(clock);
        this.flush(200);
      }
    },
  };
}

type Member = ReturnType<ReturnType<typeof raum>['join']>;

function zug(m: Member, intent: HudIntent): void {
  const r = m.net.submit(POS, intent, m.beutel);
  if (r.ok) m.beutel = r.beutel;
}

function knopf(m: Member, action: BulkAction, chest: KisteSlots): void {
  const bag = beutelToContainer(m.beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID });
  const view = m.net.view(POS) ?? containerOfSlots(chest, 'host');
  for (const intent of bulkIntents(action, bag, view, KLOETZCHEN_ITEMS)) zug(m, intent);
}

function summe(members: Member[], chest: KisteSlots): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of members) for (const [item, n] of Object.entries(m.beutel)) if (n) out[item] = (out[item] ?? 0) + n;
  for (const s of chest) if (s) out[s.item] = (out[s.item] ?? 0) + s.count;
  return out;
}

const voll = (item: string, count: number): KisteSlots => Array.from({ length: 9 }, () => ({ item, count }));
const bunt: KisteSlots = ['holz', 'stein', 'erde', 'glas', 'sand', 'planken', 'pflaster', 'backstein', 'schnee'].map((item) => ({ item, count: 5 }));
const beutelBunt = (): Beutel => Object.fromEntries(bunt.map((s) => [s!.item, 3]));

describe('Sammelknöpfe an einer Kiste im Raum', () => {
  it('zwei nehmen gleichzeitig „alles“: jedes Stück genau einmal', () => {
    const r = raum(bunt);
    const a = r.join('leitung', {});
    const b = r.join('gast', {});
    const vorher = summe([a, b], bunt);
    knopf(b, 'takeAll', bunt);
    knopf(a, 'takeAll', bunt);
    r.settle();
    knopf(b, 'sort', r.stored());
    r.settle();
    expect(summe([a, b], r.stored())).toEqual(vorher);
  });

  it('zwei legen in eine fast volle Kiste ab: der Rest bleibt beim Absender', () => {
    const chest = voll('holz', 97);
    const r = raum(chest);
    const a = r.join('leitung', { holz: 30 });
    const b = r.join('gast', { holz: 30 });
    const vorher = summe([a, b], chest);
    knopf(b, 'deposit', chest);
    knopf(a, 'deposit', chest);
    r.settle();
    expect(summe([a, b], r.stored())).toEqual(vorher);
    expect(r.stored().every((s) => s?.count === 99)).toBe(true);
  });

  it('voller Beutel: „Alles nehmen“ lässt liegen, was nicht hineinpasst', () => {
    const r = raum(bunt);
    const a = r.join('leitung', { holz: 9999 });
    const b = r.join('gast', { holz: 9997 });
    const vorher = summe([a, b], bunt);
    knopf(b, 'takeAll', bunt);
    r.settle();
    knopf(a, 'takeAll', r.stored());
    r.settle();
    expect(summe([a, b], r.stored())).toEqual(vorher);
    expect(r.stored().find((s) => s?.item === 'holz')?.count).toBe(3);
  });

  it('viele Knöpfe kurz hintereinander: die Bremse der Leitung verschluckt nichts', () => {
    // Gleichmäßig oder ruckelnd: Nach der Bremse kommt wieder ein Zug durch, der nach den abgelehnten geschickt wurde.
    for (const je of [() => 0, () => 130, (i: number) => (i === 13 ? 130 : 0), (i: number) => (i === 15 ? 400 : 0)]) {
      const r = raum(bunt);
      const a = r.join('leitung', {});
      const b = r.join('gast', beutelBunt());
      const vorher = summe([a, b], bunt);
      for (let i = 0; i < 8; i += 1) zug(b, { type: 'sort', container: KISTENBLOCK_ID });
      knopf(b, 'deposit', bunt);
      r.flush(je);
      r.settle();
      expect(summe([a, b], r.stored()), String(je)).toEqual(vorher);
    }
  });
});

describe('Sammelknöpfe an der eigenen Kiste', () => {
  it('voller Beutel und volle Kiste: nichts verschwindet', () => {
    let slots: KisteSlots = [{ item: 'holz', count: 99 }, { item: 'stein', count: 99 }];
    let beutel: Beutel = { holz: 9997, stein: 9999 };
    const vorher = summe([{ beutel } as Member], slots);
    for (const action of ['takeAll', 'deposit', 'takeAll', 'sort'] as const) {
      for (const intent of bulkIntents(action, beutelToContainer(beutel, KLOETZCHEN_ITEMS, { id: BEUTEL_ID }), containerOfEigene(slots), KLOETZCHEN_ITEMS)) {
        const r = applyEigeneKiste(slots, beutel, intent);
        if (r.ok) ({ slots, beutel } = r);
      }
      expect(summe([{ beutel } as Member], slots), action).toEqual(vorher);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { HOTBAR_SIZE, SLOT_COUNT, bringToSlot, collectSlot, initialSlots, moveSlot, parseSlots, reconcileSlots, shiftSlot, type ItemDef, type SlotLayout } from '../src/light';

const item = (id: string, maxStack = 99): ItemDef => ({ id, name: id, category: 'a', icon: { kind: 'glyph', name: 'x' }, maxStack });
const DEFS = [item('holz'), item('stein'), item('axt', 1)];
const total = (slots: SlotLayout, id: string) => slots.reduce((n, s) => n + (s?.item === id ? s.count : 0), 0);
const at = (slots: SlotLayout, i: number) => (slots[i] ? `${slots[i]!.item}:${slots[i]!.count}` : '-');

describe('Plätze mit Stapeln über dem Zählbeutel', () => {
  it('erste Aufteilung: Leiste bleibt, der Rest liegt im Beutel, nichts geht verloren', () => {
    const slots = initialSlots(['stein', 'holz', null], { holz: 250, stein: 5, axt: 2 }, DEFS);
    expect(slots).toHaveLength(SLOT_COUNT);
    expect([at(slots, 0), at(slots, 1), at(slots, 2)]).toEqual(['stein:5', 'holz:99', '-']);
    expect(slots.slice(2, HOTBAR_SIZE).every((s) => s === null)).toBe(true);
    for (const [id, n] of Object.entries({ holz: 250, stein: 5, axt: 2 })) expect(total(slots, id)).toBe(n);
  });

  it('Neues füllt erst angebrochene Stapel, dann freie Plätze; Verbrauch nimmt vom gewählten Platz', () => {
    let slots = reconcileSlots([], { holz: 10 }, DEFS);
    expect(at(slots, 0)).toBe('holz:10');
    slots = reconcileSlots(slots, { holz: 120 }, DEFS);
    expect([at(slots, 0), at(slots, 1)]).toEqual(['holz:99', 'holz:21']);
    slots = reconcileSlots(slots, { holz: 119 }, DEFS, { take: 0 });
    expect([at(slots, 0), at(slots, 1)]).toEqual(['holz:98', 'holz:21']);
    slots = reconcileSlots(slots, { holz: 21 }, DEFS, { take: 0, refill: true });
    expect([at(slots, 0), at(slots, 1)]).toEqual(['holz:21', '-']);
  });

  it('nie geht etwas verloren: mehr Stapel als Plätze verlängern den Beutel und schrumpfen wieder', () => {
    const many = reconcileSlots([], { axt: 40 }, DEFS);
    expect(many.length).toBe(45);
    expect(total(many, 'axt')).toBe(40);
    expect(reconcileSlots(many, { axt: 1 }, DEFS)).toHaveLength(SLOT_COUNT);
  });

  it('teilen, tauschen, Umschalt-Klick, sammeln und holen ändern die Mengen nie', () => {
    let slots = reconcileSlots([], { holz: 40, stein: 7 }, DEFS);
    slots = moveSlot(slots, DEFS, 0, 12, 15)!;
    expect([at(slots, 0), at(slots, 12)]).toEqual(['holz:25', 'holz:15']);
    slots = moveSlot(slots, DEFS, 1, 12)!;
    expect([at(slots, 1), at(slots, 12)]).toEqual(['holz:15', 'stein:7']);
    slots = shiftSlot(slots, DEFS, 12);
    expect([at(slots, 2), at(slots, 12)]).toEqual(['stein:7', '-']);
    slots = collectSlot(slots, DEFS, 0);
    expect([at(slots, 0), at(slots, 1)]).toEqual(['holz:40', '-']);
    slots = shiftSlot(slots, DEFS, 0);
    expect(at(slots, HOTBAR_SIZE)).toBe('holz:40');
    expect(at(bringToSlot(slots, DEFS, 'holz', 4), 4)).toBe('holz:40');
  });

  it('eine kleinere Platzzahl gilt als Mindestzahl; Überzähliges bekommt ganze Reihen dazu', () => {
    expect(reconcileSlots([], { holz: 5 }, DEFS, {}, 18)).toHaveLength(18);
    const full = reconcileSlots([], { axt: 20 }, DEFS, {}, 18);
    expect(full).toHaveLength(27);
    expect(total(full, 'axt')).toBe(20);
    expect(reconcileSlots(full, { axt: 1 }, DEFS, {}, 18)).toHaveLength(18);
  });

  it('parseSlots nimmt nur brauchbare Einträge', () => {
    expect(parseSlots('kaputt', DEFS)).toBeNull();
    expect(parseSlots(JSON.stringify([{ item: 'holz', count: 3 }, { item: 'drache', count: 1 }, { item: 'stein', count: -1 }, null]), DEFS)).toEqual([{ item: 'holz', count: 3 }, null, null, null]);
  });
});

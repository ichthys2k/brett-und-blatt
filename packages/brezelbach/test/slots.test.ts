import { describe, expect, it } from 'vitest';
import { SLOT_MAX, buy, buyUpgrade, createBrezelbach, hasUpgrade, mergeBrezelbach, rise, sanitizeBrezelbach, slotCount, slotEligible, slottedUpgrades, toggleSlot, type BrezelbachState } from '../src';

const NOW = new Date(2027, 0, 10, 12).getTime();

/** Reicher Stand mit zwei Gebäuden, damit Verbesserungen gekauft werden können. */
function rich(): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e15, spent: 0, clicks: 100, bought: {}, lastTick: NOW, days: {}, privileges: { 'slot-1': 1 } };
  return s;
}

describe('Dauerhafte Verbesserungsplätze (#984)', () => {
  it('Plätze schalten die Entdeckungen „Ehrenplatz I bis III“ frei', () => {
    expect(slotCount(createBrezelbach())).toBe(0);
    expect(slotCount(rich())).toBe(1);
    const s = rich();
    s.devices.a!.privileges = { 'slot-1': 1, 'slot-2': 1, 'slot-3': 1 };
    expect(slotCount(s)).toBe(SLOT_MAX);
  });

  it('nur gekaufte Klick- und Gebäude-Verbesserungen lassen sich legen', () => {
    let s = buy(rich(), 'a', 'oven', 1);
    expect(slotEligible(s, 'click-1')).toBe(false);
    s = buyUpgrade(s, 'a', 'click-1');
    expect(slotEligible(s, 'click-1')).toBe(true);
    expect(slotEligible(s, 'gibt-es-nicht')).toBe(false);
    // ungekauft: kein Platz
    expect(slottedUpgrades(toggleSlot(s, 'a', 'click-2', NOW))).toEqual([]);
  });

  it('legen und wieder herausnehmen, höchstens so viele wie freigeschaltete Plätze', () => {
    let s = buyUpgrade(buy(rich(), 'a', 'oven', 1), 'a', 'click-1');
    s = toggleSlot(s, 'a', 'click-1', NOW);
    expect(slottedUpgrades(s)).toEqual(['click-1']);
    s = buyUpgrade(s, 'a', 'click-2');
    s = toggleSlot(s, 'a', 'click-2', NOW + 1);
    expect(slottedUpgrades(s)).toEqual(['click-1']);
    s = toggleSlot(s, 'a', 'click-1', NOW + 2);
    expect(slottedUpgrades(s)).toEqual([]);
    s = toggleSlot(s, 'a', 'click-2', NOW + 3);
    expect(slottedUpgrades(s)).toEqual(['click-2']);
  });

  it('eine gelegte Verbesserung überdauert den Aufstieg, eine andere nicht', () => {
    let s = buyUpgrade(buyUpgrade(buy(rich(), 'a', 'oven', 1), 'a', 'click-1'), 'a', 'click-2');
    s = toggleSlot(s, 'a', 'click-1', NOW);
    expect(hasUpgrade(s, 'click-1')).toBe(true);
    expect(hasUpgrade(s, 'click-2')).toBe(true);
    s.devices.a!.earned = 1e15;
    const risen = rise(s, 'a', NOW + 5);
    expect(hasUpgrade(risen, 'click-1')).toBe(true);
    expect(hasUpgrade(risen, 'click-2')).toBe(false);
    // auch nach dem Aufstieg lässt sich die frühere Verbesserung noch legen (sie wurde schon einmal gekauft)
    expect(slotEligible(risen, 'click-2')).toBe(true);
  });

  it('Abgleich: die jüngste Belegung gilt, kommutativ und idempotent', () => {
    const base = buyUpgrade(buy(rich(), 'a', 'oven', 1), 'a', 'click-1');
    const a = toggleSlot(base, 'a', 'click-1', NOW);
    const b = toggleSlot(a, 'a', 'click-1', NOW + 10_000);
    expect(slottedUpgrades(mergeBrezelbach(a, b))).toEqual([]);
    expect(slottedUpgrades(mergeBrezelbach(b, a))).toEqual([]);
    expect(slottedUpgrades(mergeBrezelbach(a, a))).toEqual(['click-1']);
  });

  it('Bereinigung: unbekannte Kennungen fliegen raus, höchstens drei', () => {
    const s = rich();
    const dirty = sanitizeBrezelbach(JSON.parse(JSON.stringify({ ...s, devices: { a: { ...s.devices.a, slots: { ids: ['click-1', 'x', 'click-1', 'click-2', 'click-3', 'click-4'], at: 5 } } } })));
    expect(dirty.devices.a!.slots!.ids.length).toBeLessThanOrEqual(3);
    expect(dirty.devices.a!.slots!.ids).not.toContain('x');
  });
});

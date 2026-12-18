import { applyIntent, beutelToContainer, bindingsFor, hintFor, hudContractChecks, resolveHotbar } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { BEUTEL_ID, KLOETZCHEN_HUD } from '../src/hud';
import { ITEM_KEYS, ITEM_NAMES, RECIPES } from '../src/kreislauf';

describe('HUD-Vertrag von Klötzchenland (#1803)', () => {
  for (const check of hudContractChecks(KLOETZCHEN_HUD, { world: 'kloetzchenland' })) it(check.name, check.run);
});

describe('HudSpec von Klötzchenland', () => {
  it('führt dieselben Fundstücke und Rezepte wie der Kreislauf', () => {
    expect(KLOETZCHEN_HUD.items.map((i) => i.id)).toEqual(ITEM_KEYS);
    for (const i of KLOETZCHEN_HUD.items) expect(i.name).toBe(ITEM_NAMES[i.id as keyof typeof ITEM_NAMES]);
    expect(KLOETZCHEN_HUD.recipes?.map((r) => r.id)).toEqual(RECIPES.map((r) => r.id));
  });

  it('behält den Zählbeutel und erlaubt kein Ablegen in die Welt', () => {
    expect(KLOETZCHEN_HUD.containers).toEqual([expect.objectContaining({ id: BEUTEL_ID, form: 'pouch', authority: 'local' })]);
    expect(KLOETZCHEN_HUD.allowDrop).toBe(false);
    const containers = { [BEUTEL_ID]: beutelToContainer({ holz: 3 }, KLOETZCHEN_HUD.items) };
    const drop = applyIntent(containers, KLOETZCHEN_HUD.items, KLOETZCHEN_HUD, { seq: 1, by: 'ich', base: {}, intent: { type: 'drop', from: { container: BEUTEL_ID, index: 0 }, count: 1 } });
    expect(drop).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('B öffnet den Beutel, R setzt immer, V dreht beim Bauen, G öffnet die Reaktionen (H2 #1805)', () => {
    const laufen = bindingsFor(KLOETZCHEN_HUD, 'laufen', 'keyboard');
    const bauen = bindingsFor(KLOETZCHEN_HUD, 'bauen', 'keyboard');
    expect(laufen.find((b) => b.input === 'key:KeyB')?.action).toBe('bag');
    expect(laufen.find((b) => b.input === 'key:KeyR')?.action).toBe('secondary');
    expect(bauen.filter((b) => b.input === 'key:KeyR').map((b) => b.action)).toEqual(['secondary']);
    expect(bauen.find((b) => b.input === 'key:KeyV')?.action).toBe('drehen');
    expect(laufen.find((b) => b.input === 'key:KeyV')).toBeUndefined();
    expect(laufen.find((b) => b.input === 'key:KeyG')?.action).toBe('radial');
    // Keine Taste ist im selben Modus doppelt belegt.
    for (const list of [laufen, bauen]) {
      const inputs = list.filter((b) => (b.gesture ?? 'press') === 'press').map((b) => b.input);
      expect(new Set(inputs).size, inputs.join()).toBe(inputs.length);
    }
    expect(hintFor(KLOETZCHEN_HUD, 'bag', 'keyboard')).toBe('Drücke B');
    expect(hintFor(KLOETZCHEN_HUD, 'bag', 'gamepad')).toBe('Drücke Y');
    expect(hintFor(KLOETZCHEN_HUD, 'tisch', 'touch')).toBe('Tippe auf „Tischspiel öffnen“');
  });

  it('am Controller bedient das Steuerkreuz das HUD, RT/LT bauen ab und setzen (H2 #1805)', () => {
    const laufen = bindingsFor(KLOETZCHEN_HUD, 'laufen', 'gamepad');
    const bauen = bindingsFor(KLOETZCHEN_HUD, 'bauen', 'gamepad');
    expect(laufen.find((b) => b.input === 'pad:dpad-up')?.action).toBe('mode');
    expect(laufen.find((b) => b.input === 'pad:dpad-down')?.action).toBe('radial');
    expect(laufen.find((b) => b.input === 'pad:dpad-right')?.action).toBe('tisch');
    expect(bauen.find((b) => b.input === 'pad:dpad-left')?.action).toBe('drehen');
    expect(laufen.find((b) => b.input === 'pad:rt')?.action).toBe('use');
    expect(laufen.find((b) => b.input === 'pad:lt')?.action).toBe('secondary');
    expect(laufen.find((b) => b.input === 'pad:y')?.action).toBe('bag');
  });

  it('die Leiste zählt aus dem Beutel und sagt jeden Platz an', () => {
    const containers = { [BEUTEL_ID]: beutelToContainer({ holz: 12, planken: 0 }, KLOETZCHEN_HUD.items) };
    const slots = resolveHotbar(KLOETZCHEN_HUD.hotbars[0]!, containers, KLOETZCHEN_HUD.items, KLOETZCHEN_HUD.actions);
    expect(slots[0]).toMatchObject({ item: 'holz', count: 12, disabled: false, speech: 'Platz 1: Holz, 12 Stück' });
    expect(slots[1]).toMatchObject({ item: 'planken', count: 0, disabled: true });
  });
});

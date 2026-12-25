import { describe, expect, it, vi } from 'vitest';
import { tafelLayout, tafelTargets, smallestTarget } from '../src/light/tafel';
import { xrKeyLines, xrMenuTafel, xrResultTafel, type XrMenuInput } from '../src/light/xrMenu';
import { createXrSlot } from '../src/xrMenuStore';
import { xrResultLines } from '../src/ResultCard';

const people = [
  { id: 'ich', name: 'Ich', you: true },
  { id: 'a', name: 'Anna', canMute: true, canHide: true, canReport: true },
  { id: 'b', name: 'Ben', canReport: true, reported: true },
  { id: 'c', name: 'Cem' },
  { id: 'd', name: 'Dana', canHide: true, hidden: true },
];
const input: XrMenuInput = {
  comfort: [{ id: 'vr-vignette', label: 'VR: Vignette', checked: true }],
  people,
  can: { mute: true, hide: true, report: true },
  map: true,
  keys: ['A: Springen'],
};
const ids = (model: ReturnType<typeof xrMenuTafel>) => tafelTargets(tafelLayout(model)).map((c) => c.id);

describe('gemeinsames VR-Menü', () => {
  it('Menü: Komfort, Karte, Personen, Tasten, VR verlassen', () => {
    expect(ids(xrMenuTafel({ page: 'main' }, input))).toEqual(['set:vr-vignette', 'menu:map', 'menu:people', 'menu:keys', 'menu:close', 'menu:leave']);
    expect(ids(xrMenuTafel({ page: 'main' }, { ...input, people: null, map: null, comfort: [] }))).toEqual(['menu:keys', 'menu:close', 'menu:leave']);
  });

  it('Personen: ohne mich, seitenweise, nur erlaubte Knöpfe, Gemeldete gesperrt', () => {
    const first = ids(xrMenuTafel({ page: 'people', offset: 0 }, input));
    expect(first).toEqual(expect.arrayContaining(['mute:a', 'hide:a', 'report:a', 'people:next']));
    expect(first).not.toContain('report:b');
    expect(first.some((id) => id.endsWith(':ich'))).toBe(false);
    expect(ids(xrMenuTafel({ page: 'people', offset: 9 }, input))).toContain('hide:d');
  });

  it('Melden fragt erst nach', () => {
    expect(ids(xrMenuTafel({ page: 'report', id: 'a', offset: 0 }, input))).toEqual(['report:yes', 'menu:people']);
    // Schon gemeldet oder weg: zurück zur Liste.
    expect(ids(xrMenuTafel({ page: 'report', id: 'b', offset: 0 }, input))).not.toContain('report:yes');
  });

  it('Ziele bleiben groß genug für den Strahl', () => {
    for (const page of [{ page: 'main' }, { page: 'people', offset: 0 }, { page: 'report', id: 'a', offset: 0 }, { page: 'keys' }] as const) {
      expect(smallestTarget(tafelLayout(xrMenuTafel(page, input)))).toBeGreaterThanOrEqual(0.06 - 1e-9);
    }
  });

  it('Tastenhilfe aus der Belegung, höchstens acht Zeilen', () => {
    const lines = xrKeyLines([{ input: 'xr:a', action: 'jump' }, { input: 'xr:a', action: 'x' }, { input: 'xr:y', action: 'bag' }], [{ id: 'jump', label: 'Springen' }, { id: 'bag', label: 'Beutel' }], true);
    expect(lines.join('\n')).toContain('A: Springen   ·   Y: Beutel');
    expect(lines.length).toBeLessThanOrEqual(9);
  });

  it('Ergebnis: Zeilen und Knöpfe', () => {
    const lines = xrResultLines({ title: 'Im Ziel!', timeMs: 61_000, stars: { have: 2, total: 3 } });
    expect(lines).toContain('Sterne: 2 von 3');
    expect(ids(xrResultTafel({ title: 'Im Ziel!', lines, actions: [{ id: 'again', label: 'Nochmal' }, { id: 'back', label: 'Zurück' }] }))).toEqual(['result:again', 'result:back']);
  });

  it('Ablage: nur die eigene Meldung wird entfernt', () => {
    const slot = createXrSlot<number>();
    const fn = vi.fn();
    slot.subscribe(fn);
    slot.publish(1, 1);
    slot.publish(2, 2);
    slot.remove(1);
    expect(slot.get()?.value).toBe(2);
    slot.remove(2);
    expect(slot.get()).toBeNull();
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

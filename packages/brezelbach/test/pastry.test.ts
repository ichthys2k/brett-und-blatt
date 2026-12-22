import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  GOLDEN_EFFECT_INFO,
  PASTRIES,
  UPGRADES,
  DISCOVERIES,
  activePastry,
  balance,
  choosePastry,
  chosenPastry,
  click,
  createBrezelbach,
  importStart,
  mergeBrezelbach,
  pastryById,
  pastryCondition,
  pastryText,
  production,
  sanitizeBrezelbach,
  type BrezelbachState,
} from '../src';

const NOW = 1_700_000_000_000;

function clicked(n: number, device = 'a'): BrezelbachState {
  let state = createBrezelbach();
  for (let i = 0; i < n; i += 1) state = click(state, device, NOW);
  return state;
}

describe('Gebäckwahl', () => {
  it('beginnt mit der Mutschel; alte Stände laden unverändert', () => {
    const old = clicked(3);
    expect(activePastry(createBrezelbach()).id).toBe('mutschel');
    expect(sanitizeBrezelbach(JSON.parse(JSON.stringify(old)))).toEqual(old);
    expect(activePastry(old).id).toBe('mutschel');
  });

  it('Brezel ist sofort wählbar, der Keks erst nach 100 Klicks', () => {
    expect(activePastry(choosePastry(createBrezelbach(), 'a', 'brezel', NOW)).id).toBe('brezel');
    const locked = clicked(99);
    expect(choosePastry(locked, 'a', 'keks', NOW)).toBe(locked);
    expect(pastryCondition(locked, pastryById('keks'))).toContain('100-mal');
    expect(activePastry(choosePastry(clicked(100), 'a', 'keks', NOW)).id).toBe('keks');
  });

  it('ändert weder Vorrat noch Produktion', () => {
    const before = clicked(100);
    const after = choosePastry(before, 'a', 'keks', NOW);
    expect(balance(after)).toBe(balance(before));
    expect(production(after, NOW)).toBe(production(before, NOW));
  });

  it('übersteht Abgleich, Bereinigen und die Übernahme; die jüngste Wahl gilt', () => {
    const a = choosePastry(clicked(100, 'a'), 'a', 'keks', NOW);
    const b = choosePastry(a, 'b', 'brezel', NOW - 1000);
    expect(chosenPastry(b).id).toBe('brezel');
    for (const merged of [mergeBrezelbach(a, b), mergeBrezelbach(b, a)]) expect(activePastry(merged).id).toBe('brezel');
    expect(activePastry(mergeBrezelbach(createBrezelbach(), a)).id).toBe('keks');
    expect(activePastry(sanitizeBrezelbach(JSON.parse(JSON.stringify(b)))).id).toBe('brezel');
    expect(activePastry(importStart(b, 'a', 'ec:1', 50)).id).toBe('brezel');
    const back = choosePastry(b, 'a', 'mutschel', NOW);
    expect(activePastry(mergeBrezelbach(b, back)).id).toBe('mutschel');
  });

  it('verwirft Unbekanntes', () => {
    const raw = JSON.parse(JSON.stringify(clicked(1))) as BrezelbachState;
    raw.devices.a!.pastry = { id: 'torte', at: NOW };
    expect(sanitizeBrezelbach(raw).devices.a!.pastry).toBeUndefined();
  });

  it('passt Sätze grammatisch an und lässt Namen stehen', () => {
    const keks = pastryById('keks');
    const brezel = pastryById('brezel');
    expect(pastryText('Eine goldene Mutschel liegt in der Backstube.', keks)).toBe('Ein goldener Keks liegt in der Backstube.');
    expect(pastryText('Eine goldene Mutschel liegt in der Backstube.', brezel)).toBe('Eine goldene Brezel liegt in der Backstube.');
    expect(pastryText('Jede geschlungene Mutschel zählt doppelt.', keks)).toBe('Jeder ausgestochene Keks zählt doppelt.');
    expect(pastryText('Die erste goldene Mutschel gefunden.', keks)).toBe('Den ersten goldenen Keks gefunden.');
    expect(pastryText('Ab 5 gebackenen Mutscheln, Festmutscheln, Mutschelregen', keks)).toBe('Ab 5 gebackenen Keksen, Festkekse, Keksregen');
    expect(pastryText('Mutschelland, Mutschelstube, Mutscheltag, Mutschelstern', keks)).toBe('Mutschelland, Mutschelstube, Mutscheltag, Mutschelstern');
    expect(pastryText('Jede Mutschel', pastryById('mutschel'))).toBe('Jede Mutschel');
  });

  it('lässt in Klick- und Goldtexten keine Mutschel zurück', () => {
    const texts = [
      ...Object.values(GOLDEN_EFFECT_INFO).flatMap((i) => [i.name, i.text]),
      ...UPGRADES.flatMap((u) => [u.name, u.text]),
      ...ACHIEVEMENTS.flatMap((a) => [a.name, a.text]),
      ...DISCOVERIES.flatMap((d) => [d.name, d.text]),
    ];
    for (const p of PASTRIES.filter((x) => x.id !== 'mutschel')) {
      for (const text of texts) expect(pastryText(text, p)).not.toMatch(/\bMutscheln?\b|Festmutschel/);
    }
  });
});

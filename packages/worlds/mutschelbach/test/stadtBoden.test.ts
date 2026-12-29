/* Der gemeinsame Boden einer Stadt, wie ihn der Spieleserver lädt. */
import { Journal, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import type * as Declared from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it } from 'vitest';
import { DIG_VERSIONS } from '../src/graben';
import * as boden from '../src/stadtBoden';

describe('Boden der gemeinsamen Stadt', () => {
  it('hält, was die Typen für den Server versprechen, und kommt unverändert wieder aus der Ablage', () => {
    const { firstCity, buildCity, CITY_RULES }: typeof Declared = boden;
    expect(CITY_RULES).toMatch(/^\d+\.\d+\.\d+$/);
    const entries = saveWorksite(firstCity('stadt'));
    const start = { seq: 0, tick: 0, ms: 1_800_000_000_000 };
    const city = buildCity(entries, start, new Journal());
    for (let k = 1; k <= 20; k++) city.tick(start.ms + k * 50);
    const saved = saveWorksite(city.snapshot(start));
    expect(loadWorksite(saved, DIG_VERSIONS).ok).toBe(true);
    const ground = (from: Record<string, string>) => Object.entries(from).filter(([key]) => key.startsWith('gebiet:'));
    expect(ground(saved)).toEqual(ground(entries));
  });
});

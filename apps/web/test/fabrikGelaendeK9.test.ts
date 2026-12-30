/*
 * Ein gespeicherter Stand der Fabrik im Gelände aus Kernfassung 9 (Katalog 9): Häuser, Steinbrüche, halb abgebaute Grube,
 * zweiter Platz mit Linie, Waren auf den Bahnen. Er muss auf jedem neueren Kern genauso laden und weiterrechnen.
 * Die Prüfsummen hat die Fassung 9 selbst gerechnet. Nie anpassen, damit ein Lauf grün wird.
 */
import { createHash } from 'node:crypto';
import { siteImage } from '@brett-und-blatt/fabrik';
import { loadWorksite, type SavedWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import type { Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { restoreWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import stand from './fixtures/fabrik-gelaende-k9.json';

const ground: Ground = digPlace(holeSpielWelt());
/** Uhrzeit, mit der der Stand gesichert wurde. */
const GESICHERT = 1_800_000_000_000;

/** Prüfsumme ohne leere Einträge, damit neue Waren im Katalog sie nicht ändern. Die Grube zählt mit. */
function summe(works: Works): string {
  const zustand = works.hills.map((hill) => {
    const boden = hill.pitState().columns;
    const { stock, delivered, produced, consumed, ...rest } = siteImage(hill.site);
    return [rest, boden, [stock, delivered, produced, consumed].map((liste) => liste.flatMap((n, ware) => (n ? [[ware, n]] : [])))];
  });
  return createHash('sha1').update(JSON.stringify(zustand)).digest('hex').slice(0, 16);
}

function laden(now?: number): Works {
  const read = loadWorksite(stand as SavedWorksite, DIG_VERSIONS);
  if (!read.ok) throw new Error(read.reason);
  const r = restoreWorks(read.worksite, ground, DIG_VERSIONS, now);
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.works;
}

describe('Fabrik im Gelände: Stand der Kernfassung 9', () => {
  it('lädt unverändert', () => {
    expect(summe(laden())).toBe('de1d29e78dc97d6b');
  });

  it('rechnet zehn Minuten wie zuvor', () => {
    const works = laden();
    works.skip(12_000);
    expect(summe(works)).toBe('b857eb63f4ff09d1');
  });

  it('holt acht Stunden wie zuvor nach', () => {
    expect(summe(laden(GESICHERT + 8 * 3_600_000))).toBe('0088671dacd21323');
  });
});

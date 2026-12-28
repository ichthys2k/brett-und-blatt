/*
 * Alte Stände auf dem heutigen Rechenkern: Jeder gesicherte Stand muss weiter laden und auf ebenem Grund genauso laufen wie auf
 * der Kernfassung 3. Die Prüfsummen hat diese Fassung selbst gerechnet; sie ändern sich nur, wenn sich eine Rechenregel ändert.
 */
import { createHash } from 'node:crypto';
import { WORK_SITES, advanceFactory, loadFactory, siteImage, type Factory, type SavedFactory } from '@brett-und-blatt/fabrik';
import { describe, expect, it } from 'vitest';
import stufe1 from './fixtures/echazwerk-stufe1.json';
import stufe3 from './fixtures/echazwerk-stufe3.json';
import stufe4 from './fixtures/echazwerk-stufe4.json';
import stufe5 from './fixtures/echazwerk-stufe5.json';
import stufe6 from './fixtures/echazwerk-stufe6.json';
// Gesichert von der Kernfassung 3 mit Katalog 4: beide Werkorte, Güterbahn unterwegs.
import stufe7 from './fixtures/echazwerk-stufe7.json';

/** Prüfsumme ohne leere Einträge, damit neue Waren im Katalog sie nicht ändern. */
function summe(factory: Factory): string {
  const zustand = factory.sites.map((site) => {
    const { stock, delivered, produced, consumed, ...rest } = siteImage(site);
    return [rest, [stock, delivered, produced, consumed].map((liste) => liste.flatMap((n, ware) => (n ? [[ware, n]] : [])))];
  });
  return createHash('sha1').update(JSON.stringify(zustand)).digest('hex').slice(0, 16);
}

describe('Echazwerk: alte Stände auf dem neuen Kern', () => {
  it.each([
    ['Stufe 1', stufe1.stand, '6aafe4ce2ee58a88', '0b2aed82d7bd3a94'],
    ['Stufe 3', stufe3.stand, '40562023ee9e7d3d', '64c5b13c153c7763'],
    ['Stufe 4', stufe4.stand, '6a7b9922acd22ad6', '726d3c3ee54d3549'],
    ['Stufe 5', stufe5.stand, '06d1a847b290df2e', '94cd13e2d742e0f3'],
    ['Stufe 6', stufe6.stand, '60516b1d8b0211ee', '2c59676ddde235ae'],
    ['Stufe 7', stufe7.stand, '74dcabdcea058abb', '1d344907f956fcdb'],
  ] as [string, SavedFactory, string, string][])('%s lädt unverändert und rechnet zehn Minuten wie zuvor', (_, stand, geladen, danach) => {
    const r = loadFactory(WORK_SITES, stand);
    if (!r.ok) throw new Error(r.reason);
    expect(r.emptied).toEqual([]);
    const vorher = summe(r.factory);
    advanceFactory(r.factory, Math.max(...r.factory.sites.map((s) => s.tick)) + 12_000);
    expect([vorher, summe(r.factory)]).toEqual([geladen, danach]);
  });
});

/*
 * Alle Schilder der Stadt haben Platz auf den Atlas-Seiten (je höchstens 2048 × 4096 Pixel, Texturgrenze alter Tablets),
 * neue und alte (`stadt=alt`): dieselbe Sammlung wie in der Bühne, gezeichnet auf eine Leinwand ohne Bild.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';

/** Zeichenfläche, die jeden Aufruf annimmt. */
const pinsel: unknown = new Proxy({} as Record<string | symbol, unknown>, {
  get: (ziel, name) => (name === 'measureText' ? () => ({ width: 0 }) : (ziel[name] ?? (() => undefined))),
});

afterAll(() => vi.unstubAllGlobals());

describe.each([
  ['der neuen (ohne Zusatz)', ''],
  ['der alten (stadt=alt)', '#/welt/mutschelbach?stadt=alt'],
])('Schilderatlas der Stadt %s', (_name, hash) => {
  it('hat Platz für jedes Schild', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { hash });
    vi.stubGlobal('Path2D', class {});
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pinsel }) });

    const { baueSchilderNetz } = await import('../src/ui/Schilder');
    const { holeSpielWelt } = await import('../src/welt');
    const { mitNeuerStadt } = await import('../src/stadtNeu/viertel');
    const { STADT_NEU } = await import('../src/stadtNeu/an');
    const { baueBiome } = await import('../src/biome');
    const { BIOME } = await import('../src/biome/index');
    const { fernOrte } = await import('../src/fernKacheln');
    const { baueNebenTore } = await import('../src/nebenwelt/tore');
    const { gasthof } = await import('../src/gasthof');
    const { AMMER_SCHILDER } = await import('../src/ammerauen');
    const { ORTE } = await import('../src/orte');
    const { SCHILDER } = await import('../src/schilder');

    expect(STADT_NEU).toBe(!hash.includes('stadt=alt'));
    const welt = mitNeuerStadt(holeSpielWelt(), STADT_NEU);
    const weitere = [...baueBiome(welt, BIOME).schilder, ...fernOrte(welt).schilder, ...baueNebenTore(welt).schilder, ...(gasthof(welt)?.schilder ?? []), ...AMMER_SCHILDER, ...(welt.wegweiser ?? [])];
    // Lange, verschiedene Namen: die ungünstigsten Tischschilder.
    const tische = ORTE.filter((o) => o.art === 'tisch').map((o, i) => ({ o, name: `Mensch ärgere dich nicht ${i}` }));
    const seiten = baueSchilderNetz(tische, () => 0, weitere);

    // Zwei Seiten genügen; jede weitere wäre ein weiterer Zeichenaufruf.
    expect(seiten.length).toBeLessThanOrEqual(2);
    let ecken = 0;
    for (const { canvas, geo } of seiten) {
      expect(canvas.width).toBe(2048);
      expect(canvas.height).toBeLessThanOrEqual(4096);
      const uv = geo.getAttribute('uv').array;
      for (const wert of uv) expect(wert >= 0 && wert <= 1).toBe(true);
      ecken += uv.length / 2;
    }
    // Jedes Schild mit allen Flächen: Wegweiser-Bretter haben fünf Ecken, alle anderen vier.
    const soll = [...SCHILDER, ...weitere].reduce((n, s) => n + (s.pfeil ? 5 : 4) * (s.einseitig ? 1 : 2), tische.length * 8);
    expect(ecken).toBe(soll);
  }, 60_000);
});

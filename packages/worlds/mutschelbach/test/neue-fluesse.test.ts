import { beforeAll, describe, expect, it, vi } from 'vitest';

/*
 * Flüsse als Grenzen der Heimat hinter dem Schalter `landschaft=neu` (Masterplan C3): Neckar im Norden und Westen, Erms im
 * Osten, Wiesaz im Südwesten, dazu Brücken und Furten.
 */

async function lade() {
  vi.stubEnv('MUTSCHEL_LANDSCHAFT', 'neu');
  vi.resetModules();
  const geladen = {
    geo: await import('../src/geo'),
    bruecke: await import('../src/bruecke'),
    welt: (await import('../src/welt')).buildWelt(),
  };
  vi.unstubAllEnvs();
  return geladen;
}

let m: Awaited<ReturnType<typeof lade>>;
beforeAll(async () => {
  m = await lade();
}, 60_000);

/** Punkte alle `schritt` Meter auf einer Linie. */
function* entlang(linie: readonly (readonly [number, number])[], schritt: number): Generator<[number, number]> {
  for (let i = 0; i + 1 < linie.length; i += 1) {
    const [[ax, az], [bx, bz]] = [linie[i]!, linie[i + 1]!];
    const lang = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < lang; s += schritt) yield [ax + ((bx - ax) * s) / lang, az + ((bz - az) * s) / lang];
  }
}

describe('Flüsse der neuen Landschaft', () => {
  it('führen auf ganzer Länge Wasser', () => {
    const { relief } = m.welt;
    for (const [name, linie] of Object.entries({ neckar: m.geo.NECKAR, erms: m.geo.ERMS, wiesaz: m.geo.WIESAZ })) {
      for (const [x, z] of entlang(linie, 6)) expect(relief.y(x, z), `${name} ${x.toFixed(0)}/${z.toFixed(0)}`).toBeLessThan(m.geo.WASSER_Y - 0.25);
    }
  });

  it('lassen sich auf den Brücken trocken überqueren', () => {
    const wege = { 'neckar-west': [-1076, -976], erms: [1050, 1130] } as const;
    for (const [id, [von, bis]] of Object.entries(wege)) {
      const b = m.geo.BRUECKEN.find((k) => k.id === id)!;
      let vorher = m.bruecke.standHoehe(m.welt.relief, von, b.z);
      for (let x = von; x <= bis; x += 0.5) {
        const y = m.bruecke.standHoehe(m.welt.relief, x, b.z);
        expect(y, `${id} ${x}`).toBeGreaterThan(-0.3);
        expect(Math.abs(y - vorher), `${id} ${x}`).toBeLessThan(0.5);
        vorher = y;
      }
    }
  });

  it('haben die Brücken dort, wo die Wege ankommen', () => {
    for (const [id, land] of [['neckar-west', m.geo.bambusWegWelt], ['erms', m.geo.wuestenWegWelt]] as const) {
      const b = m.geo.BRUECKEN.find((k) => k.id === id)!;
      for (const d of [-20, 20]) expect(Math.min(m.geo.landwegDistance(b.x + d, b.z), land(b.x + d, b.z)), `${id} ${d}`).toBeLessThan(4);
    }
  });

  it('haben Furten, durch die man waten kann', () => {
    for (const { x, z, laengs } of m.geo.FURTEN) {
      const [qx, qz] = [-laengs[1], laengs[0]];
      let nass = false;
      for (let d = -24; d <= 24; d += 0.5) {
        const y = m.welt.relief.y(x + qx * d, z + qz * d);
        nass ||= y < m.geo.WASSER_Y;
        expect(y, `${x}/${z} ${d}`).toBeGreaterThan(m.geo.WASSER_Y - 0.4);
        expect(m.welt.relief.steigung(x + qx * d, z + qz * d), `${x}/${z} ${d}`).toBeLessThan(m.geo.MAX_STEIGUNG);
      }
      expect(nass, `${x}/${z}`).toBe(true);
    }
  });

  it('berühren keine Bauten und Orte', () => {
    const nah = (x: number, z: number): boolean => [m.geo.ERMS, m.geo.WIESAZ].some((l) => [...entlang(l, 4)].some(([a, b]) => Math.hypot(a - x, b - z) < 16));
    for (const t of m.welt.teile) if (t.from !== 'wald' && !m.bruecke.istFerne(t)) expect(nah(t.pos[0], t.pos[2]), `${t.from} ${t.pos}`).toBe(false);
  });

  it('ersetzen den Gratring: Nach Norden, Westen und Nordosten ist das Land offen', () => {
    const { relief } = m.welt;
    for (const [x, z] of [[-1000, -300], [-1100, 0], [-1000, 200], [-760, -760], [-300, -1060], [300, -1060], [900, -650], [1030, -350]] as const) expect(relief.y(x, z), `${x}/${z}`).toBeLessThan(32);
  });
});

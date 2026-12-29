import { beforeAll, describe, expect, it, vi } from 'vitest';

/*
 * Flüsse als Grenzen der Heimat (Masterplan C3): Neckar im Norden und Westen, Erms im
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
    for (const [name, linie] of Object.entries({ neckar: m.geo.NECKAR, erms: m.geo.ERMS, wiesaz: m.geo.WIESAZ, donau: m.geo.DONAU })) {
      for (const [x, z] of entlang(linie, 6)) expect(relief.y(x, z), `${name} ${x.toFixed(0)}/${z.toFixed(0)}`).toBeLessThan(m.geo.WASSER_Y - 0.25);
    }
  });

  it('lassen sich auf den Brücken trocken überqueren', () => {
    const wege = { 'neckar-west': [-1076, -976], erms: [1050, 1130], donau: [1720, 1816] } as const;
    for (const [id, [von, bis]] of Object.entries(wege)) {
      const b = m.geo.BRUECKEN.find((k) => k.id === id)!;
      const stand = (s: number): number => (b.achse === 'x' ? m.bruecke.standHoehe(m.welt.relief, s, b.z) : m.bruecke.standHoehe(m.welt.relief, b.x, s));
      let vorher = stand(von);
      for (let x = von; x <= bis; x += 0.5) {
        const y = stand(x);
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

  it('macht die Donau zum größten Fluss, vom See unter der Hochalb bis ins Meer', () => {
    const breite = (x: number, z: number, [qx, qz]: readonly [number, number]): number => {
      let n = 0;
      for (let d = -60; d <= 60; d += 0.5) if (m.welt.relief.y(x + qx * d, z + qz * d) < m.geo.WASSER_Y) n += 0.5;
      return n;
    };
    for (let x = -700; x <= 1100; x += 100) expect(breite(x, m.geo.donauZ(x), [0, 1]), `Donau ${x}`).toBeGreaterThan(32);
    expect(breite(-1026, -237, [1, 0])).toBeLessThan(30);
    expect(m.welt.relief.y(...m.geo.DONAU[0]!)).toBeLessThan(m.geo.WASSER_Y);
    const [x, z] = m.geo.DONAU.at(-1)!;
    expect(m.welt.relief.y(x + 60, z + 40)).toBeLessThan(m.geo.WASSER_Y);
    expect(m.geo.albwegDistance(-200, 1768)).toBeLessThan(1);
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

import { HANG_SITE } from '@brett-und-blatt/fabrik';
import { beforeAll, describe, expect, it, vi } from 'vitest';

/*
 * Die neue Landschaft, seit dem 28.12.2026 für alle; die frühere zeigt `landschaft=alt` (Masterplan C2): Albhochfläche statt Grat. Geladen werden beide
 * Fassungen nebeneinander, damit sich zeigt, was sich ändert und was im Tal bleiben muss.
 */

async function lade(fassung: 'alt' | 'neu') {
  vi.stubEnv('MUTSCHEL_LANDSCHAFT', fassung);
  vi.resetModules();
  return {
    geo: await import('../src/geo'),
    welt: (await import('../src/welt')).buildWelt(),
    trauf: await import('../src/trauf'),
    tore: await import('../src/nebenwelt/tore'),
    fern: await import('../src/fernKacheln'),
    orte: await import('../src/felsen/landmarken'),
    abbau: await import('../src/abbau'),
    vorkommen: await import('../src/vorkommen'),
  };
}

type Fassung = Awaited<ReturnType<typeof lade>>;
let alt: Fassung;
let neu: Fassung;

beforeAll(async () => {
  alt = await lade('alt');
  neu = await lade('neu');
  vi.unstubAllEnvs();
}, 60_000);

describe('Neue Landschaft', () => {
  it('hat eine eigene Höhenfassung', () => {
    expect([alt.geo.HEIGHT_VERSION, neu.geo.HEIGHT_VERSION]).toEqual([1, 10]);
  });

  it('legt im Süden und Osten eine breite Hochfläche an', () => {
    const { y } = neu.welt.relief;
    let flaeche = 0;
    for (let x = -700; x <= 1200; x += 20) {
      for (let z = -200; z <= 1080; z += 20) {
        // Weiter östlich formt die Wüste mit.
        if ((x > 900 && z < 440) || neu.geo.kantenAbstand(x, z) < 45 || neu.geo.hochwegDistance(x, z) < 30) continue;
        flaeche += 1;
        expect(y(x, z), `${x}/${z}`).toBeGreaterThan(55);
      }
    }
    // Mindestens 50 Hektar.
    expect((flaeche * 400) / 10_000).toBeGreaterThan(50);
  });

  it('fällt im Süden wie die echte Alb sanft bis zur Donau ab, ohne Wand und ohne Pass', () => {
    const { relief } = neu.welt;
    const { suedKante, hochwegDistance, albGilt, kantenAbstand } = neu.geo;
    // Mittlere Höhe je Streifen: von oben nach unten immer niedriger.
    const streifen = [1160, 1260, 1360, 1460, 1560, 1660].map((z) => {
      const hoehen = Array.from({ length: 60 }, (_, i) => -600 + i * 20).filter((x) => albGilt(x, z) === 1 && kantenAbstand(x, z) > 40).map((x) => relief.y(x, z));
      return hoehen.reduce((a, b) => a + b, 0) / hoehen.length;
    });
    for (let i = 1; i < streifen.length; i += 1) expect(streifen[i]!, `Streifen ${i}: ${streifen.map(Math.round)}`).toBeLessThan(streifen[i - 1]! - 3);
    expect(streifen[0]).toBeGreaterThan(75);
    expect(streifen.at(-1)).toBeLessThan(18);
    // Nirgends steil: überall kommt man bequem zu Fuß hinunter.
    let steil = 0;
    let n = 0;
    for (let x = -600; x <= 560; x += 10) {
      for (let z = 1160; z < suedKante(x); z += 10) {
        if (hochwegDistance(x, z) < 30) continue;
        n += 1;
        const s = relief.steigung(x, z);
        if (s > 0.35) steil += 1;
        expect(s, `${x}/${z}`).toBeLessThan(0.7);
      }
    }
    expect(steil / n).toBeLessThan(0.05);
  });

  it('lässt den Kalkhang der Fabrik, wie er in Spielständen festgeschrieben ist', () => {
    const { abdachung, kuppenAnteil, trockental } = neu.geo;
    for (let x = HANG_SITE.tx * 64; x <= (HANG_SITE.tx + HANG_SITE.tw) * 64; x += 8) {
      const z = (HANG_SITE.tz + HANG_SITE.th) * 64;
      expect([abdachung(x, z), kuppenAnteil(x, z), trockental(x, z)]).toEqual([1, 1, 0]);
    }
  });

  it('beginnt mit der Savanne erst jenseits der Donau', () => {
    const { donauZ, toWelt, LAGEN } = neu.geo;
    expect(toWelt(LAGEN.savanne, -178, 2118)[1]).toBeGreaterThan(donauZ(-178) + 100);
    for (let x = -600; x <= 200; x += 100) expect(neu.welt.relief.y(x, donauZ(x) + 80), `Südufer ${x}`).toBeLessThan(8);
  });

  it('legt unter die Hochalb Erz statt Kalk, in der heutigen Landschaft bleibt es beim Alten', () => {
    const unten = (f: Fassung, x: number, z: number): number[] => f.abbau.HOME_STRATA.bands(x / 2, z / 2, Math.round(f.welt.relief.y(x, z) * 100)).map((b) => b.material);
    expect(unten(neu, -1540, 1300)).toEqual([1, 2, 6]);
    expect(unten(alt, -1540, 1300)).toEqual([1, 2, 4, 5]);
    // Die Alb ist vom Tal bis zur Hochfläche durchgehend Kalk, im Tal davor bleibt Ölschiefer.
    let hang = 0;
    for (let x = -600; x <= 700; x += 50) {
      for (let z = 300; z <= 1300; z += 10) {
        const d = neu.geo.kantenAbstand(x, z);
        // Wo ein Lager liegt, prüft `vorkommen.test.ts`.
        if (d > -neu.geo.ALB_FUSS && !neu.vorkommen.bodenschatzAn(x, z)) expect(unten(neu, x, z), `${x}/${z}`).toEqual([1, 2, 4]);
        if (d > -neu.geo.ALB_FUSS && neu.welt.relief.y(x, z) < 30) hang += 1;
      }
    }
    expect(hang).toBeGreaterThan(20);
    expect(unten(neu, 0, 200)).toEqual([1, 2, 5]);
    expect([alt.abbau.HOME_STRATA.version, neu.abbau.HOME_STRATA.version]).toEqual([1, 9]);
  });

  it('lässt Bauten, Orte, Tore und Flüsse auf ihrer Höhe', () => {
    const anders = (x: number, z: number): number => Math.abs(alt.welt.relief.y(x, z) - neu.welt.relief.y(x, z));
    // Bäume wachsen neu auf den Hang; alles Gebaute steht wie zuvor.
    for (const t of alt.welt.teile) if (t.from !== 'wald') expect(anders(t.pos[0], t.pos[2]), `${t.model} ${t.from} ${t.pos}`).toBeLessThan(0.3);
    for (const o of neu.geo.ORTSCHAFTEN) for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) expect(anders(o.x + dx! * o.halb, o.z + dz! * o.halb), o.id).toBeLessThan(0.3);
    for (const p of Object.values(neu.tore.TOR_PLAETZE).flat()) expect(anders(p[0], p[1]), `Tor ${p}`).toBeLessThan(0.3);
    for (const [x, z] of [...neu.geo.ECHAZ, ...neu.geo.NECKAR]) if (Math.hypot(x, z) < 940) expect(anders(x, z), `Fluss ${x}/${z}`).toBeLessThan(0.3);
  });

  it('führt zu Fuß hinauf: ein großer Teil der Hochfläche ist von der Stadt aus begehbar', () => {
    const [n, s, x0, z0] = [480, 5, -1000, -900];
    const h = Float64Array.from({ length: n * n }, (_, p) => neu.welt.relief.y(x0 + (p % n) * s, z0 + Math.floor(p / n) * s));
    const da = new Uint8Array(n * n);
    const offen = [((60 - z0) / s) * n + (0 - x0) / s];
    da[offen[0]!] = 1;
    while (offen.length > 0) {
      const p = offen.pop()!;
      for (const q of [p - 1, p + 1, p - n, p + n]) {
        if (q < 0 || q >= n * n || da[q] || Math.abs(h[q]! - h[p]!) > 0.9 * s) continue;
        da[q] = 1;
        offen.push(q);
      }
    }
    const an = (x: number, z: number): number => da[Math.round((z - z0) / s) * n + Math.round((x - x0) / s)]!;
    for (const [x, z] of [[830, 200], [775, 10], [600, 600], [-60, 900], [560, 1000]] as const) {
      expect(neu.geo.kantenAbstand(x, z), `${x}/${z} liegt oben`).toBeGreaterThan(20);
      expect(an(x, z), `${x}/${z}`).toBe(1);
    }
    // Der Albweg steigt in seinem Tal sanft.
    const weg = neu.geo.ALBWEG;
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [[ax, az], [bx, bz]] = [weg[i]!, weg[i + 1]!];
      const lang = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < lang; s += 3) {
        const [x, z] = [ax + ((bx - ax) * s) / lang, az + ((bz - az) * s) / lang];
        if (z > 330) expect(neu.welt.relief.steigung(x, z), `Albweg ${x}/${z}`).toBeLessThan(0.75);
      }
    }
    // Und zwar auch ohne den Umweg über den Albweg: Jede Steige ist für sich begehbar.
    for (const [x, z] of neu.geo.ALB_STEIGEN) {
      for (let d = -80; d < 40; d += 4) {
        expect(neu.welt.relief.steigung(x, z + d), `Steige ${x}/${z + d}`).toBeLessThan(neu.geo.MAX_STEIGUNG);
      }
    }
  });

  it('stellt Wald, Felsen und Orte an die neue Kante, überall gleich', () => {
    const wald = neu.trauf.traufWald();
    expect(wald.length).toBeLessThan(9000);
    expect(neu.trauf.traufWald()).toEqual(wald);
    const { y } = neu.welt.relief;
    const felsen = neu.trauf.traufFelsen().filter((f) => f.x > -700);
    expect(felsen.length).toBeGreaterThan(80);
    // Die allermeisten: In engen Tälern liegt gegenüber schon der nächste Hang.
    const richtig = felsen.filter((f) => y(f.x - f.vor[0] * 18, f.z - f.vor[1] * 18) > y(f.x + f.vor[0] * 25, f.z + f.vor[1] * 25) + 10);
    expect(richtig.length / felsen.length).toBeGreaterThan(0.9);
    const ids = neu.fern.fernOrte(neu.welt).gross.map((t) => t.id);
    for (const ort of neu.orte.TRAUF_ORTE) expect(ids.some((id) => id.startsWith(`biom-albweg-${ort.id}-`)), ort.id).toBe(true);
  });

  it('zeigt den Wald aus der Ferne als einfaches Dach mit wenigen Dreiecken', () => {
    const wald = neu.trauf.traufWald();
    const { y } = neu.welt.relief;
    const dach = neu.trauf.waldDach(wald, y);
    const dreiecke = dach.reduce((n, d) => n + d.indices.length / 3, 0);
    // Ein Baum hat 32 Dreiecke.
    expect(dreiecke).toBeLessThan((wald.length * 32) / 12);
    expect(dach.length).toBeLessThan(40);
    for (const d of dach) {
      expect(Math.max(...d.indices)).toBeLessThan(d.krone.length);
      for (let i = 0; i < d.positions.length; i += 3) expect(Math.abs(d.positions[i + 1]! - y(d.positions[i]!, d.positions[i + 2]!))).toBeLessThan(25);
    }
  });

  it('hebt den Stausee auf die Alb, das Unterbecken bleibt im Tal', () => {
    const { SEE, SEEWEG, KRONE_Y, GRUND_Y, UNTERBECKEN, imStausee, seewegAbstand, WASSER_Y } = neu.geo;
    const { y } = neu.welt.relief;
    for (let grad = 0; grad < 360; grad += 15) {
      const w = (grad * Math.PI) / 180;
      expect(neu.geo.kantenAbstand(SEE.x + Math.cos(w) * 70, SEE.z + Math.sin(w) * 70), `${grad}`).toBeGreaterThan(5);
    }
    expect(y(SEE.x, SEE.z)).toBeCloseTo(GRUND_Y);
    expect(y(UNTERBECKEN.x, UNTERBECKEN.z)).toBeLessThan(WASSER_Y - 1);
    // Von Glems die Steige hinauf bis an die Krone, ohne Bäume im Weg.
    for (let i = 0; i + 1 < SEEWEG.length; i += 1) {
      const [[ax, az], [bx, bz]] = [SEEWEG[i]!, SEEWEG[i + 1]!];
      const lang = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s + 2 <= lang; s += 2) {
        const h = (t: number): number => y(ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang);
        expect(Math.abs(h(s + 2) - h(s)), `Seeweg ${i} ${s}`).toBeLessThan(1.8);
      }
    }
    expect(y(...SEEWEG.at(-1)!)).toBeGreaterThan(KRONE_Y - 9);
    for (const k of neu.trauf.traufWald()) expect(seewegAbstand(k.x, k.z) < 7 || imStausee(k.x, k.z, 4), `${k.x}/${k.z}`).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { schlittenBahn } from '../src/relief';
import { punktBei, weltOrt } from '../src/schlitten/bahn';
import { TAKT, schritt, startSchlitten, type Schlitten } from '../src/schlitten/fahrt';
import { dazwischen, rennKamera, sicht, type Kamera, type Sicht } from '../src/schlitten/kamera';

const bahn = schlittenBahn();

/** Ruck des Schlittens im Kamerabild (°/s Änderung von Bild zu Bild), 95. Perzentil: [quer, hoch]. */
function ruck(hz: number, streu: number): [number, number] {
  const f: Schlitten = startSchlitten(bahn);
  let [rest, saat, vorDt] = [0, 1, 1 / hz];
  let alt: Sicht = sicht(f);
  let zeig: Sicht = sicht(f);
  let kam: Kamera | null = null;
  const bild: [number, number][] = [];
  const zeiten: number[] = [];
  for (let n = 0; n < hz * 40; n += 1) {
    saat = (saat * 16807) % 2147483647;
    const dt = 1 / hz + ((saat / 2147483647) * 2 - 1) * streu;
    rest += dt;
    while (rest >= TAKT) {
      rest -= TAKT;
      alt = sicht(f);
      const seite = Math.max(-1, Math.min(1, -f.d * 0.25 - f.quer * 0.2 + f.v * f.v * punktBei(bahn, f.s).k * 0.05));
      schritt(bahn, f, { seite, ducken: false, bremsen: false, sprung: false });
    }
    const gezeigt = zeig;
    zeig = dazwischen(alt, sicht(f), rest / TAKT);
    const b = rennKamera(bahn, kam, gezeigt, vorDt);
    kam = b.kamera;
    const [x, z] = weltOrt(bahn, gezeigt.s, gezeigt.d);
    const winkel = (dx: number, dy: number, dz: number) => [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))] as const;
    const blick = winkel(b.ziel[0] - b.pos[0], b.ziel[1] - b.pos[1], b.ziel[2] - b.pos[2]);
    const hin = winkel(x - b.pos[0], gezeigt.y - b.pos[1], z - b.pos[2]);
    const quer = Math.atan2(Math.sin(hin[0] - blick[0]), Math.cos(hin[0] - blick[0]));
    bild.push([(quer * 180) / Math.PI, ((hin[1] - blick[1]) * 180) / Math.PI]);
    zeiten.push(vorDt);
    vorDt = dt;
  }
  return [0, 1].map((a) => {
    const q = bild.slice(60).map((_, j) => {
      const i = j + 60;
      return Math.abs((bild[i]![a]! - bild[i - 1]![a]!) / zeiten[i]! - (bild[i - 1]![a]! - bild[i - 2]![a]!) / zeiten[i - 1]!);
    });
    q.sort((x, y) => x - y);
    return q[Math.floor(q.length * 0.95)]!;
  }) as [number, number];
}

describe('Rennkamera', () => {
  // Ohne Zwischenwerte lag der Wert bei 120 Bildern in der Sekunde quer bei 12 und hoch bei 40.
  it.each([
    [60, 0],
    [60, 0.0015],
    [120, 0],
    [120, 0.001],
  ])('hält den Schlitten ruhig im Bild (%i Hz, Streuung %f s)', (hz, streu) => {
    const [quer, hoch] = ruck(hz, streu);
    expect(quer).toBeLessThan(5);
    expect(hoch).toBeLessThan(2);
  });
});

/** Abstand eines Punkts zu einem Linienzug in Metern (x nach Osten, z nach Süden). */
type Linie = readonly (readonly [number, number])[];

/** Abschnitte je Bündel: ein Bündel, dessen Kasten weiter weg ist als der beste Abschnitt, wird ganz übersprungen. */
const BUENDEL = 6;

interface Kaesten {
  laenge: number;
  /** Je Bündel `x0, z0, x1, z1`. */
  ecken: Float64Array;
}

const gemerkt = new WeakMap<Linie, Kaesten>();

/** Die Linien stehen fest; wächst eine noch, entstehen ihre Kästen neu. */
function kaesten(linie: Linie): Kaesten {
  const da = gemerkt.get(linie);
  if (da && da.laenge === linie.length) return da;
  const anzahl = Math.ceil((linie.length - 1) / BUENDEL);
  const ecken = new Float64Array(anzahl * 4);
  for (let b = 0; b < anzahl; b += 1) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = b * BUENDEL; i <= (b + 1) * BUENDEL && i < linie.length; i += 1) {
      const [x, z] = linie[i]!;
      x0 = Math.min(x0, x);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
    }
    ecken.set([x0, z0, x1, z1], b * 4);
  }
  const neu = { laenge: linie.length, ecken };
  gemerkt.set(linie, neu);
  return neu;
}

export function linienAbstand(px: number, pz: number, linie: Linie): number {
  // Verglichen wird in Quadraten: `Math.hypot` je Abschnitt ist teuer, und diese Funktion läuft je Bodenpunkt.
  let best = Infinity;
  let wx = Infinity;
  let wz = Infinity;
  const ende = linie.length - 1;
  if (ende < 1) return Infinity;
  const { ecken } = kaesten(linie);
  for (let b = 0, erster = 0; erster < ende; b += 4, erster += BUENDEL) {
    const lx = px < ecken[b]! ? ecken[b]! - px : px > ecken[b + 2]! ? px - ecken[b + 2]! : 0;
    const lz = pz < ecken[b + 1]! ? ecken[b + 1]! - pz : pz > ecken[b + 3]! ? pz - ecken[b + 3]! : 0;
    // Der kleine Zuschlag deckt Rundungsfehler: übersprungen wird nur, was sicher nicht näher liegt.
    if (lx * lx + lz * lz > best + 1e-6) continue;
    const bis = Math.min(ende, erster + BUENDEL);
    for (let i = erster; i < bis; i += 1) {
      const a = linie[i]!;
      const z = linie[i + 1]!;
      const ax = a[0];
      const az = a[1];
      const dx = z[0] - ax;
      const dz = z[1] - az;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
      const ux = px - (ax + t * dx);
      const uz = pz - (az + t * dz);
      const q = ux * ux + uz * uz;
      if (q < best) {
        best = q;
        wx = ux;
        wz = uz;
      }
    }
  }
  return Math.hypot(wx, wz);
}

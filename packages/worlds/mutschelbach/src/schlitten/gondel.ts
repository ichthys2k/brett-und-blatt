/* Die Seilbahn von der Talstation zur Bergstation: Trasse, Stützen und Ort der Kabine. Rein, ohne three und DOM. */

export const TAL: readonly [x: number, z: number] = [-968, 966];
export const BERG: readonly [x: number, z: number] = [-1522, 1374];
/** Meter je Sekunde; unter der Grenze, ab der der Spieleserver Bewegungen ablehnt. */
export const GONDEL_TEMPO = 14;
/** So tief hängt die Kabine (Boden) unter dem Seil. */
export const KABINE_TIEF = 3.2;
/** Lage der Stationen (0 und 1) und der Stützen dazwischen; je eine steht dicht vor den Stationen. */
const LAGE = [0, 0.04, 0.18, 0.33, 0.49, 0.65, 0.81, 0.95, 1];
/** Höhe der Seilrollen über den Stationen und mindestens über dem Berg. */
const STATION_HOCH = 5;
const FREI = 9;

export interface Trasse {
  /** Seilpunkte von unten nach oben (Stationen und Stützen). */
  punkte: readonly { x: number; z: number; seil: number; boden: number }[];
  laenge: number;
}

export function trasse(boden: (x: number, z: number) => number): Trasse {
  const bei = (t: number): [number, number] => [TAL[0] + (BERG[0] - TAL[0]) * t, TAL[1] + (BERG[1] - TAL[1]) * t];
  const n = LAGE.length - 1;
  const punkte = LAGE.map((t, i) => {
    const [x, z] = bei(t);
    const h = boden(x, z);
    return { x, z, boden: h, seil: h + (i === 0 || i === n ? STATION_HOCH : 14) };
  });
  // Die Stützen so weit anheben, dass auch die Kabine dazwischen über dem Berg bleibt.
  for (let lauf = 0; lauf < 60; lauf += 1) {
    for (let i = 0; i < n; i += 1) {
      const [a, b] = [punkte[i]!, punkte[i + 1]!];
      for (let k = 1; k < 16; k += 1) {
        const t = k / 16;
        const lage = LAGE[i]! + (LAGE[i + 1]! - LAGE[i]!) * t;
        const [x, z] = bei(lage);
        // Nahe den Stationen darf die Kabine tief hängen.
        const nah = Math.min(1, Math.min(lage, 1 - lage) / 0.08);
        const fehlt = boden(x, z) + FREI * nah + 0.6 - (a.seil + (b.seil - a.seil) * t - KABINE_TIEF);
        if (fehlt <= 0) continue;
        if (i > 0) a.seil += fehlt * (i + 1 < n ? 1 - t : 1) * 0.6;
        if (i + 1 < n) b.seil += fehlt * (i > 0 ? t : 1) * 0.6;
      }
    }
  }
  const laenge = punkte.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - punkte[i]!.x, p.z - punkte[i]!.z, p.seil - punkte[i]!.seil), 0);
  return { punkte, laenge };
}

/** Ort am Seil nach `weg` Metern ab der Talstation. */
export function amSeil(t: Trasse, weg: number): { x: number; y: number; z: number; dreh: number } {
  let rest = Math.max(0, Math.min(t.laenge, weg));
  let i = 0;
  let l = 0;
  for (; i + 1 < t.punkte.length; i += 1) {
    const [a, b] = [t.punkte[i]!, t.punkte[i + 1]!];
    l = Math.hypot(b.x - a.x, b.z - a.z, b.seil - a.seil);
    if (rest <= l || i + 2 === t.punkte.length) break;
    rest -= l;
  }
  const [a, b] = [t.punkte[i]!, t.punkte[i + 1]!];
  const f = l === 0 ? 0 : Math.min(1, rest / l);
  return { x: a.x + (b.x - a.x) * f, y: a.seil + (b.seil - a.seil) * f, z: a.z + (b.z - a.z) * f, dreh: Math.atan2(b.x - a.x, b.z - a.z) };
}

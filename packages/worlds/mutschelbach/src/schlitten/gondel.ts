/* Die Seilbahn von der Talstation zur Bergstation: Trasse, Stützen und Ort der Kabine. Rein, ohne three und DOM. */

export const TAL: readonly [x: number, z: number] = [-968, 966];
export const BERG: readonly [x: number, z: number] = [-1522, 1374];
/** Meter je Sekunde; unter der Grenze, ab der der Spieleserver Bewegungen ablehnt. */
export const GONDEL_TEMPO = 14;
/** So tief hängt die Kabine (Boden) unter dem Seil. */
export const KABINE_TIEF = 3.2;
/** Abstand der beiden Seile (auf- und abwärts) von der Mitte, zugleich der Halbmesser der Umlaufräder. */
export const SPUR = 2.6;
/** Plätze in der Kabine (quer, über dem Boden, längs; +z ist die Fahrt bergauf): Figur auf der Bank, Begleiter daneben. */
export const SITZ_FIGUR = [-0.45, 0.12, -0.55] as const;
export const SITZ_TIER = [0.48, 0.5, -0.55] as const;
/** Lage der Stationen (0 und 1) und der Stützen dazwischen; je eine steht dicht vor den Stationen. */
const LAGE = [0, 0.04, 0.18, 0.33, 0.49, 0.65, 0.81, 0.95, 1];
/** In der Station schwebt der Kabinenboden knapp über den Bohlen; über dem Berg hält die Kabine Abstand. */
const STATION_HOCH = KABINE_TIEF + 0.35;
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

export interface Lage {
  x: number;
  /** Höhe des Seils. */
  y: number;
  z: number;
  /** Drehung der Kabine; ihr lokales +x zeigt immer von der Bahnmitte weg. */
  dreh: number;
}

/** Richtung der Bahn von unten nach oben (0 = +z). */
export function bahnDreh(t: Trasse): number {
  const [a, b] = [t.punkte[0]!, t.punkte[t.punkte.length - 1]!];
  return Math.atan2(b.x - a.x, b.z - a.z);
}

export const umlaufLaenge = (t: Trasse): number => 2 * t.laenge + 2 * Math.PI * SPUR;

/** Ort im Umlauf: auf der einen Spur hinauf, oben ums Rad, auf der anderen hinab, unten wieder herum. */
export function imUmlauf(t: Trasse, weg: number): Lage {
  const ganz = umlaufLaenge(t);
  let w = ((weg % ganz) + ganz) % ganz;
  const d = bahnDreh(t);
  const bei = (meter: number, quer: number, laengs: number, dreh: number): Lage => {
    const o = amSeil(t, meter);
    return { x: o.x + Math.cos(d) * quer + Math.sin(d) * laengs, y: o.y, z: o.z - Math.sin(d) * quer + Math.cos(d) * laengs, dreh };
  };
  const bogen = Math.PI * SPUR;
  if (w < t.laenge) return bei(w, SPUR, 0, d);
  w -= t.laenge;
  if (w < bogen) return bei(t.laenge, SPUR * Math.cos(w / SPUR), SPUR * Math.sin(w / SPUR), d - w / SPUR);
  w -= bogen;
  if (w < t.laenge) return bei(t.laenge - w, -SPUR, 0, d + Math.PI);
  w -= t.laenge;
  return bei(0, -SPUR * Math.cos(w / SPUR), -SPUR * Math.sin(w / SPUR), d + Math.PI - w / SPUR);
}

/** Ein Punkt in der Kabine (quer, über dem Boden, längs) in Weltmaßen. */
export function inKabine(k: Lage, [x, y, z]: readonly [number, number, number]): [number, number, number] {
  return [k.x + Math.cos(k.dreh) * x + Math.sin(k.dreh) * z, k.y - KABINE_TIEF + y, k.z - Math.sin(k.dreh) * x + Math.cos(k.dreh) * z];
}

/** Die Kabine zu einer sitzenden Figur an diesem Ort (für Mitspieler), sonst `null`. */
export function kabineZu(t: Trasse, pos: readonly [number, number, number]): Lage | null {
  const d = bahnDreh(t);
  const tal = t.punkte[0]!;
  const berg = t.punkte[t.punkte.length - 1]!;
  const null_ = inKabine({ x: 0, y: KABINE_TIEF, z: 0, dreh: d }, SITZ_FIGUR);
  const [x, y, z] = [pos[0] - null_[0], pos[1] - null_[1], pos[2] - null_[2]];
  const lang = Math.hypot(berg.x - tal.x, berg.z - tal.z);
  const laengs = (x - tal.x) * Math.sin(d) + (z - tal.z) * Math.cos(d);
  const quer = (x - tal.x) * Math.cos(d) - (z - tal.z) * Math.sin(d);
  if (laengs < -1 || laengs > lang + 1 || Math.abs(quer - SPUR) > 1.5) return null;
  // Weg am Seil zu dieser Stelle über Grund.
  let rest = Math.max(0, laengs);
  let weg = 0;
  for (let i = 0; i + 1 < t.punkte.length; i += 1) {
    const [a, b] = [t.punkte[i]!, t.punkte[i + 1]!];
    const flach = Math.hypot(b.x - a.x, b.z - a.z);
    const schraeg = Math.hypot(flach, b.seil - a.seil);
    if (rest <= flach || i + 2 === t.punkte.length) {
      weg += schraeg * Math.min(1, rest / flach);
      break;
    }
    rest -= flach;
    weg += schraeg;
  }
  const k = imUmlauf(t, Math.min(weg, t.laenge - 0.01));
  return Math.abs(k.y - KABINE_TIEF - y) > 1.5 ? null : k;
}

/** Wie viele Stützen die Kabine nach `weg` Metern schon überfahren hat. */
export function stuetzenBis(t: Trasse, weg: number): number {
  let lang = 0;
  let n = 0;
  for (let i = 1; i + 1 < t.punkte.length; i += 1) {
    const [a, b] = [t.punkte[i - 1]!, t.punkte[i]!];
    lang += Math.hypot(b.x - a.x, b.z - a.z, b.seil - a.seil);
    if (weg >= lang) n += 1;
  }
  return n;
}

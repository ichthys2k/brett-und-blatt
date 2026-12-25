import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';

/*
 * Sitzen auf den Bänken (#2161), ohne three, React und DOM. Die Plätze kommen aus den Bank-Teilen der gerade gültigen Welt:
 * Wer im Welt-Editor eine Bank verschiebt, dreht oder entfernt, verschiebt, dreht oder entfernt damit auch die Plätze.
 */

/** Bank-Modell der Kenney-Stadt (Längsachse entlang z bei Drehung 0, ohne Lehne). */
const BANK = { kit: 'fantasy-town-kit', model: 'stall-bench' };
/** Zwei Plätze je Bank, so weit von der Mitte entfernt (Anteil der Skalierung). */
const PLATZ_ABSTAND = 0.24;
/** So nah (Meter) muss man stehen, um sich setzen zu können. */
export const SITZ_REICHWEITE = 1.4;
/** Höhe der Figur über dem Boden beim Sitzen (Sitzfläche der Bank). */
export const SITZ_HOEHE = 0.12;
/** Näher als das an einem Platz sitzt schon jemand. */
const BESETZT = 0.4;

export interface Sitzplatz {
  x: number;
  z: number;
  /** Blickrichtung quer zur Bank (Bogenmaß, 0 = +z); die Gegenrichtung ist `yaw + π`. */
  yaw: number;
}

export function sitzplaetze(teile: readonly KenneyPlacement[]): Sitzplatz[] {
  const out: Sitzplatz[] = [];
  for (const t of teile) {
    if (t.kit !== BANK.kit || t.model !== BANK.model) continue;
    const skala = typeof t.scale === 'number' ? t.scale : (t.scale?.[2] ?? 1);
    const r = ((t.rotY ?? 0) * Math.PI) / 180;
    for (const s of [-1, 1]) {
      const d = s * PLATZ_ABSTAND * skala;
      out.push({ x: t.pos[0] + Math.sin(r) * d, z: t.pos[2] + Math.cos(r) * d, yaw: r + Math.PI / 2 });
    }
  }
  return out;
}

/**
 * Der nächste freie Platz in Reichweite, mit Blick zu der Seite, von der man kommt. `besetzt` sind die Lagen der anderen
 * Figuren (x, z).
 */
export function freierSitz(plaetze: readonly Sitzplatz[], x: number, z: number, besetzt: readonly (readonly [number, number])[] = []): Sitzplatz | null {
  let best: Sitzplatz | null = null;
  let d = SITZ_REICHWEITE;
  for (const p of plaetze) {
    const e = Math.hypot(p.x - x, p.z - z);
    if (e > d || besetzt.some(([bx, bz]) => Math.hypot(p.x - bx, p.z - bz) < BESETZT)) continue;
    best = p;
    d = e;
  }
  if (!best) return null;
  const vorn = Math.sin(best.yaw) * (x - best.x) + Math.cos(best.yaw) * (z - best.z);
  return vorn >= 0 ? best : { ...best, yaw: best.yaw + Math.PI };
}

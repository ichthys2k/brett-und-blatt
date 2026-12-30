/*
 * Questgeber bummeln um ihren Platz (Cornelius, 30.12.2026): ein paar Schritte, eine Pause, weiter. Kommt jemand näher,
 * gehen sie nach Hause zurück, denn angesprochen wird am festen Platz (Reichweite 1,5 m). Rein, ohne three und DOM.
 */

/** So weit gehen sie höchstens weg. */
export const BUMMEL_RADIUS = 2.5;
/** Ab diesem Abstand zum Platz bleibt die Person daheim. */
export const BUMMEL_HEIM = 10;
const SCHRITT = 0.7;
const EILIG = 1.6;

export interface Bummel {
  x: number;
  z: number;
  zielX: number;
  zielZ: number;
  /** Sekunden bis zum nächsten Ziel. */
  pause: number;
}

export const bummelStart = (x: number, z: number): Bummel => ({ x, z, zielX: x, zielZ: z, pause: 2 });

/** Ein Zeitschritt. `daheim` ist der feste Platz, `abstand` der Abstand des Auges dazu. Gibt die Gehrichtung zurück, sonst `null`. */
export function bummelSchritt(
  b: Bummel,
  daheim: readonly [number, number],
  abstand: number,
  dt: number,
  frei: (x: number, z: number) => boolean,
  zufall: () => number = Math.random,
): number | null {
  const [hx, hz] = daheim;
  const gerufen = abstand < BUMMEL_HEIM;
  if (gerufen) {
    b.zielX = hx;
    b.zielZ = hz;
  }
  const dx = b.zielX - b.x;
  const dz = b.zielZ - b.z;
  const weg = Math.hypot(dx, dz);
  if (weg < 0.05) {
    b.pause -= dt;
    if (!gerufen && b.pause <= 0) {
      const winkel = zufall() * Math.PI * 2;
      const r = 1 + zufall() * (BUMMEL_RADIUS - 1);
      const x = hx + Math.cos(winkel) * r;
      const z = hz + Math.sin(winkel) * r;
      // Der ganze Weg muss frei sein, nicht nur das Ziel.
      if ([0.25, 0.5, 0.75, 1].every((a) => frei(b.x + (x - b.x) * a, b.z + (z - b.z) * a))) {
        b.zielX = x;
        b.zielZ = z;
      }
      b.pause = 2 + zufall() * 5;
    }
    return null;
  }
  const s = Math.min(weg, (gerufen ? EILIG : SCHRITT) * dt);
  b.x += (dx / weg) * s;
  b.z += (dz / weg) * s;
  return Math.atan2(dx, dz);
}

/*
 * Die Hochalb (Entwurf): ein Hochgebirge im Südwesten, zwischen Bambusbergen und Savanne. Gipfel und Grate als Formeln,
 * ebene Plätze für Stationen und Quests, Wege mit begrenzter Steigung, Schneegrenze. Rein, ohne three und DOM.
 */
import { inDenAlpen } from './geo/bodensee';
import { HOCHALB_GEBIET, PLAETZE, STUFE_H, ausserhalb, hochwegDistance, massiv } from './geo/hochalb';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { valueNoise } from './rng';

/* Gipfel, Plätze, Wege und Höhen stehen in `geo/hochalb.ts`. */
export { GIPFEL, HOCHALB_GEBIET, PLAETZE, WEGE, WEG_STEIGUNG, bergHoehe, gebirgsHoehe, hochwegDistance, inHochalb, massiv, type Gipfel, type Kreuzung, type Platz } from './geo/hochalb';

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Fels der Hochalb (sRGB): in der neuen Landschaft rostbrauner Eisenstein, der ganz aus Erz besteht (Vorbild: Brauner Jura),
 * sonst heller Kalk. Die Schichten darunter stehen in `abbau.ts`.
 */
export const HOCHALB_FELS: readonly [number, number, number] = NEUE_LANDSCHAFT ? [0x9a, 0x62, 0x46] : [0xdc, 0xd6, 0xc0];

/** Fels schaut heraus: an steilen Flanken und als Bänder rund um die Berge. */
export function kalkFrei(seed: number, x: number, z: number, h: number, steil: number): boolean {
  if (steil > 0.85) return true;
  if (steil < 0.45 || h < 45) return false;
  const band = h / STUFE_H + (valueNoise(seed + 137, x, z, 210) - 0.5) * 0.5;
  return band - Math.floor(band) > 0.55;
}

export interface Zinne {
  x: number;
  z: number;
  breite: number;
  hoehe: number;
  dreh: number;
  variante: number;
}

/** Freistehende Felsen an den Flanken, mit Abstand zu Wegen und Plätzen; `hoehe` ist die Geländehöhe des Spiels. */
export function hochalbZinnen(seed: number, hoehe: (x: number, z: number) => number, raster = 70): Zinne[] {
  const out: Zinne[] = [];
  const { x0, z0, x1, z1 } = HOCHALB_GEBIET;
  for (let i = 0; x0 + i * raster < x1; i += 1) {
    for (let j = 0; z0 + j * raster < z1; j += 1) {
      const w = (k: number): number => Math.abs(Math.sin((i * 127.1 + j * 311.7 + k * 74.7) * 0.9898) * 43758.5453) % 1;
      const [x, z] = [x0 + (i + w(1)) * raster, z0 + (j + w(2)) * raster];
      if (w(3) > 0.55 || massiv(seed, x, z) < 45 || hochwegDistance(x, z) < 22) continue;
      if (PLAETZE.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 20)) continue;
      const steil = Math.hypot(hoehe(x + 4, z) - hoehe(x - 4, z), hoehe(x, z + 4) - hoehe(x, z - 4)) / 8;
      if (steil < 0.6) continue;
      // Die Breitseite zeigt hangabwärts.
      const dreh = Math.atan2(hoehe(x - 4, z) - hoehe(x + 4, z), hoehe(x, z - 4) - hoehe(x, z + 4));
      out.push({ x, z, breite: 10 + w(4) * 16, hoehe: 10 + w(5) * 22, dreh, variante: Math.floor(w(6) * 4) });
    }
  }
  return out;
}

/** Ab hier etwa liegt Schnee (Meter), mit ausgefranstem Rand. */
export const SCHNEEGRENZE = 160;

/** Schneegrenze der Alpen-Kulisse (Meter). */
const ALPEN_SCHNEE = 150;

/** Schneedecke 0..1: oben geschlossen, an sehr steilen Wänden schaut der Fels heraus. */
export function schneeAnteil(x: number, z: number, h: number, steil = 0): number {
  // Die Alpen hinter dem Bodensee tragen schon tiefer Schnee.
  if (inDenAlpen(x, z)) return smooth(ALPEN_SCHNEE - 18, ALPEN_SCHNEE + 18, h + (valueNoise(4721, x, z, 70) - 0.5) * 60) * (1 - 0.7 * smooth(1.35, 2.4, steil));
  if (h < SCHNEEGRENZE - 50 || ausserhalb(x, z)) return 0;
  const grenze = SCHNEEGRENZE + (valueNoise(4721, x, z, 70) - 0.5) * 60 + (valueNoise(4722, x, z, 21) - 0.5) * 18;
  return smooth(grenze - 18, grenze + 18, h) * (1 - 0.85 * smooth(1.35, 2.4, steil));
}

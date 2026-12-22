import { Bau } from './bau';
import { Kollision } from './kollision';
import { buildRelief, MAX_STEIGUNG, type Relief } from './relief';
import { WELT_R, WELT_SEED, type Blocker, type WeltTeil } from './spec';
import { baueOrte } from './orte';
import { baueSchmuck } from './schmuck';
import { baueFuellung } from './fuellung';
import { baueHaeuser, baueMarkt, baueMauer, baueStrassen } from './stadt';
import { buildUmland } from './umland';
import { baueBurg, baueWahrzeichen } from './wahrzeichen';

export interface Welt {
  teile: WeltTeil[];
  blocker: Blocker[];
  kollision: Kollision;
  relief: Relief;
  /** Geht von `(x, z)` um `(dx, dz)`: gleitet an Hindernissen entlang und bleibt vor zu steilen Hängen stehen. */
  gehe(x: number, z: number, dx: number, dz: number, radius: number): [number, number];
  haeuser: number;
  baeume: number;
}

/** Baut die ganze Welt: Stadt, Wahrzeichen, Umland und Burg. Deterministisch je Seed. */
export function buildWelt(seed = WELT_SEED, radius = WELT_R): Welt {
  const b = new Bau();
  baueMauer(b);
  baueStrassen(b);
  const markt = baueMarkt(b);
  const wahrzeichen = baueWahrzeichen(b);
  const orte = baueOrte(b);
  const sperren = [markt, ...wahrzeichen, ...orte];
  const haeuser = baueHaeuser(b, sperren, seed, orte);
  baueFuellung(b, [markt, wahrzeichen[0]!, ...orte], seed);
  baueSchmuck(b, seed);
  baueBurg(b);
  const relief = buildRelief(seed);
  const u = buildUmland(seed, radius, relief);
  const teile = [...b.teile, ...u.teile];
  const blocker = [...b.blocker, ...u.blocker];
  const kollision = new Kollision(blocker);
  const gehe = baueGehe(kollision, relief);
  return { teile, blocker, kollision, relief, gehe, haeuser, baeume: u.baeume };
}

/**
 * Tempo am Hang: bergauf wird der Schritt kürzer (bei Steigung 1 nur noch ein Drittel), bergab etwas länger (höchstens 1,25-fach).
 * Das Gefühl entsteht, ohne dass die Eingabe etwas davon weiß.
 */
export function hangTempo(relief: Relief, x: number, z: number, dx: number, dz: number): [number, number] {
  const weg = Math.hypot(dx, dz);
  if (weg < 1e-9) return [dx, dz];
  const s = (relief.y(x + dx, z + dz) - relief.y(x, z)) / weg;
  const faktor = s > 0 ? Math.max(0.33, 1 - 0.67 * Math.min(1, s)) : Math.min(1.25, 1 - 0.3 * Math.max(-1, s));
  return [dx * faktor, dz * faktor];
}

/** Gehen auf dem Relief: gleitet an Hindernissen entlang und bleibt vor zu steilen Hängen stehen. */
function baueGehe(kollision: Kollision, relief: Relief): Welt['gehe'] {
  return (x, z, dx0, dz0, radius) => {
    const y0 = relief.y(x, z);
    const [dx, dz] = hangTempo(relief, x, z, dx0, dz0);
    const zuSteil = (nx: number, nz: number): boolean => {
      const weg = Math.hypot(nx - x, nz - z);
      return weg > 1e-6 && (relief.y(nx, nz) - y0) / weg > MAX_STEIGUNG;
    };
    const voll = kollision.move(x, z, dx, dz, radius);
    if (!zuSteil(voll[0], voll[1])) return voll;
    // Zu steil: an der Fallinie entlang rutschen, indem nur eine Achse versucht wird.
    for (const [ax, az] of [[dx, 0], [0, dz]] as const) {
      const teil = kollision.move(x, z, ax, az, radius);
      if (!zuSteil(teil[0], teil[1])) return teil;
    }
    return [x, z];
  };
}

/** Dieselbe Welt mit anderem Relief (Terraforming im Welt-Editor): Gehen und Steigungsgrenze folgen dem neuen Boden. */
export function mitRelief(welt: Welt, relief: Relief): Welt {
  return { ...welt, relief, gehe: baueGehe(welt.kollision, relief) };
}

/** Dieselbe Welt mit anderen Blockern (etwa nach Änderungen im Welt-Editor): Kollision und Gehen neu gebaut. */
export function mitBlockern(welt: Welt, blocker: Blocker[]): Welt {
  const kollision = new Kollision(blocker);
  return { ...welt, blocker, kollision, gehe: baueGehe(kollision, welt.relief) };
}

/**
 * Haken für den Welt-Editor (#2116): Die Web-App setzt hier eine Funktion, die aus der erzeugten Welt die bearbeitete macht
 * (das Paket der Welt kennt den Editor nicht). Ohne Haken bleibt die Welt, wie sie erzeugt wurde.
 */
let bearbeiter: ((welt: Welt) => Welt) | null = null;

export function setzeWeltBearbeiter(fn: ((welt: Welt) => Welt) | null): void {
  bearbeiter = fn;
}

/** Die Welt, die gespielt wird: erzeugt und, falls ein Bearbeiter gesetzt ist, mit den Änderungen des Editors. */
export function holeSpielWelt(seed = WELT_SEED, radius = WELT_R): Welt {
  const w = buildWelt(seed, radius);
  return bearbeiter ? bearbeiter(w) : w;
}

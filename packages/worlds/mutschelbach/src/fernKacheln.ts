import type { AuenWelt } from './auen';
import { baueBiome, namensSchild, type BiomInhalt, type BiomTeil } from './biome';
import { FERNE_BIOME, landschaftWelt } from './biome/index';
import type { Rechteck } from './ferne';
import { Kollision } from './kollision';
import { FERN_GEBIETE } from './lande';
import { ABSCHNITT } from './physik';
import type { Schild } from './schilder';
import type { Blocker } from './spec';

/*
 * Pflanzen des fernen Landes in Kacheln (#2257): Beim Start entstehen nur Orte, Schilder und Tiere. Gras, Bäume und Felsen
 * rechnet jede Kachel (so groß wie ein Physik-Abschnitt) erst, wenn Zeichnung oder Physik sie braucht; behalten werden
 * höchstens `KACHELN_MAX`. Dieselbe Kachel ergibt immer dieselben Teile. Rein, ohne three und DOM.
 */

export interface FernKachel {
  key: string;
  gross: BiomTeil[];
  klein: BiomTeil[];
  blocker: Blocker[];
}

export const KACHELN_MAX = 72;

/** Wegweiser am Albweg in der alten Welt; steht dort etwas, fallen sie weg. */
const WEGWEISER: readonly Schild[] = [
  namensSchild('wegweiser-savanne', 'Savanne', 'Dem Albweg folgen', 8, 309, 180),
  namensSchild('wegweiser-alb', 'Savanne', 'Über die Alb zum Pass', -172, 812, 180),
  namensSchild('wegweiser-hochflaeche', 'Savanne', 'Geradeaus zum Pass', -226, 1040, 180),
  // Aus der Savanne in die Bambusberge (#2385): beim Rastlager und am Westrand des Kessels.
  namensSchild('wegweiser-bambus', 'Bambusberge', 'Nach Westen durch die Schlucht', -190, 2128, 0),
  namensSchild('wegweiser-westschlucht', 'Bambusberge', 'Durch die Westschlucht hinauf', -534, 2408, 90),
  // Aus der Savanne in den Regenwald (#2392): beim Rastlager und am Ostrand des Kessels.
  namensSchild('wegweiser-regenwald', 'Regenwald', 'Nach Osten durch die Schlucht', -146, 2104, 0),
  namensSchild('wegweiser-ostschlucht', 'Regenwald', 'Durch die Ostschlucht', 152, 2408, 270),
  // Aus dem Regenwald in die Wüste (#2402): beim Forscherlager und beim Aussichtsbaum.
  namensSchild('wegweiser-wueste', 'Wüste', 'Hinter dem Aussichtsbaum', 532, 2432, 270),
  namensSchild('wegweiser-sandschlucht', 'Wüste', 'Durch die Sandschlucht', 961, 2292, 270),
];

/** Orte, Schilder, Wirkungen und Tiere des fernen Landes samt Wegweisern. */
export function fernOrte(welt: AuenWelt): BiomInhalt {
  const orte = baueBiome(welt, FERNE_BIOME, { ohneStreuung: true, gebaut: new Kollision([]) });
  const gebiet = { x0: -240, z0: 300, x1: 20, z1: 1050 };
  const weg = baueBiome(welt, [{ landschaft: { id: 'albweg', name: 'Albweg', gebiet, rand: 0 }, boden: { farbe: [0, 0, 0], staerke: 0 }, schichten: [], orte: [], schilder: WEGWEISER, wirkungen: [], wesen: [] }]);
  return { gross: [...orte.gross, ...weg.gross], klein: orte.klein, blocker: [...orte.blocker, ...weg.blocker], wirkungen: orte.wirkungen, wesen: orte.wesen, schilder: [...orte.schilder, ...weg.schilder] };
}

const schneidet = (a: Rechteck, b: Rechteck): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

export class FernKacheln {
  private readonly kacheln = new Map<string, FernKachel>();
  /** So weit im Süden kann nichts gebaut sein. */
  private readonly leer = new Kollision([]);

  constructor(private readonly welt: AuenWelt) {}

  /** Die Kachel, oder `null`, wo keine Landschaft liegt. */
  at(ix: number, iz: number): FernKachel | null {
    const key = `${ix},${iz}`;
    const da = this.kacheln.get(key);
    if (da) {
      this.kacheln.delete(key);
      this.kacheln.set(key, da);
      return da;
    }
    const ausschnitt = { x0: ix * ABSCHNITT, z0: iz * ABSCHNITT, x1: (ix + 1) * ABSCHNITT, z1: (iz + 1) * ABSCHNITT };
    const biome = FERNE_BIOME.filter((b) => schneidet(landschaftWelt(b).gebiet, ausschnitt));
    if (biome.length === 0) return null;
    const { gross, klein, blocker } = baueBiome(this.welt, biome, { ausschnitt, gebaut: this.leer });
    const neu = { key, gross, klein, blocker };
    this.kacheln.set(key, neu);
    if (this.kacheln.size > KACHELN_MAX) this.kacheln.delete(this.kacheln.keys().next().value!);
    return neu;
  }

  /** Steht bei `(x, z)` ein Stamm oder Felsen? */
  belegt(x: number, z: number, radius: number): boolean {
    const k = this.at(Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT));
    return Boolean(k?.blocker.some((b) => x > b.x0 - radius && x < b.x1 + radius && z > b.z0 - radius && z < b.z1 + radius));
  }

  get anzahl(): number {
    return this.kacheln.size;
  }
}

/** Kacheln, deren Rand näher als `weite` liegt, die nächsten zuerst. */
export function kachelnUm(x: number, z: number, weite: number): [ix: number, iz: number, abstand: number][] {
  // Fern aller Länder gibt es nichts zu rechnen.
  if (!FERN_GEBIETE.some((r) => x + weite > r.x0 - ABSCHNITT && x - weite < r.x1 + ABSCHNITT && z + weite > r.z0 && z - weite < r.z1 + ABSCHNITT)) return [];
  const out: [number, number, number][] = [];
  for (let ix = Math.floor((x - weite) / ABSCHNITT); ix <= Math.floor((x + weite) / ABSCHNITT); ix += 1) {
    for (let iz = Math.floor((z - weite) / ABSCHNITT); iz <= Math.floor((z + weite) / ABSCHNITT); iz += 1) {
      const dx = Math.max(ix * ABSCHNITT - x, 0, x - (ix + 1) * ABSCHNITT);
      const dz = Math.max(iz * ABSCHNITT - z, 0, z - (iz + 1) * ABSCHNITT);
      const d = Math.hypot(dx, dz);
      if (d < weite) out.push([ix, iz, d]);
    }
  }
  return out.sort((a, b) => a[2] - b[2]);
}

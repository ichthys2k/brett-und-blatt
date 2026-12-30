import { LIMITS } from '@brett-und-blatt/weltbau';
import { belegt, type AuenWelt } from './auen';
import { FELSKRANZ, MASSIVE, TRAUF_ORTE } from './felsen/landmarken';
import { baueBiome, namensSchild, type BiomInhalt, type BiomTeil } from './biome';
import { FERNE_BIOME, UEBERGANG, landschaftWelt } from './biome/index';
import { NORDWESTWIESE } from './biome/wiese';
import type { Rechteck } from './ferne';
import { Kollision } from './kollision';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { regenwaldTiefe } from './geo/tuebingen';
import { HEIM_R } from './kranz';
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

/** Wegweiser am Albweg und an den Wegen zu den Ländern (`kranz.ts`); steht dort etwas, fallen sie weg. */
const WEGWEISER: readonly Schild[] = [
  namensSchild('wegweiser-savanne', 'Savanne', 'Dem Albweg folgen', 8, 309, 180),
  namensSchild('wegweiser-alb', 'Savanne', 'Über die Alb zur Donau', -172, 812, 180),
  namensSchild('wegweiser-hochflaeche', 'Savanne', 'Geradeaus zur Donau', -226, 1040, 180),
  // Vor dem Nordtor, am Ende der Landstraße, und je am Pass: Bambusberge (Westen) und Regenwald (Norden).
  namensSchild('wegweiser-bambus', 'Bambusberge', 'Dem Weg nach Westen folgen', -7, -274, 0),
  namensSchild('wegweiser-westschlucht', 'Bambusberge', 'Durch die Westschlucht hinauf', -900, -228, 90),
  ...(NEUE_LANDSCHAFT
    ? [
        // Hinter der Steinlachbrücke, an der Neckarbrücke und in der Altstadt.
        namensSchild('wegweiser-tuebingen', 'Tübingen', 'Dem Weg nach Norden folgen', -1084, -250, 90),
        namensSchild('wegweiser-neckarbruecke', 'Tübingen', 'Über die Neckarbrücke', -1181, -836, 90),
        namensSchild('wegweiser-schlossberg', 'Schlossberg', 'Hinauf zur Aussicht', -1040, -925, 0),
      ]
    : []),
  namensSchild('wegweiser-regenwald', 'Regenwald', 'Geradeaus nach Norden', 7, -284, 0),
  namensSchild('wegweiser-ostschlucht', 'Regenwald', 'Durch den Pass', 47, -930, 0),
  // Vor dem Gartentor und am Pass: Wüste (Osten).
  namensSchild('wegweiser-wueste', 'Wüste', 'Dem Weg nach Osten folgen', 286, -8, 270),
  namensSchild('wegweiser-sandschlucht', 'Wüste', 'Durch die Sandschlucht', 905, -255, 270),
];

/** Gebautes in Reichweite des Welt-Editors. */
const gebautBis = (welt: AuenWelt): Kollision => belegt(welt, { x0: -LIMITS.radius, z0: -LIMITS.radius, x1: LIMITS.radius, z1: LIMITS.radius });

/** Orte, Schilder, Wirkungen und Tiere des fernen Landes samt Wegweisern und der Wiese vor dem Nordwestgrat. */
export function fernOrte(welt: AuenWelt): BiomInhalt {
  const orte = baueBiome(welt, [...FERNE_BIOME, UEBERGANG], { ohneStreuung: true, gebaut: gebautBis(welt) });
  const gebiet = { x0: -1250, z0: -1050, x1: 910, z1: 1050 };
  const weg = baueBiome(welt, [{ landschaft: { id: 'albweg', name: 'Wege', gebiet, rand: 0 }, boden: { farbe: [0, 0, 0], staerke: 0 }, schichten: [], orte: [...FELSKRANZ, ...MASSIVE, ...TRAUF_ORTE], schilder: WEGWEISER, wirkungen: [], wesen: [] }, NORDWESTWIESE]);
  return { gross: [...orte.gross, ...weg.gross], klein: [...orte.klein, ...weg.klein], blocker: [...orte.blocker, ...weg.blocker], wirkungen: orte.wirkungen, wesen: orte.wesen, schilder: [...orte.schilder, ...weg.schilder] };
}

const schneidet = (a: Rechteck, b: Rechteck): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** Am Nordufer des Neckars reicht der Regenwald in den Kreis der Heimat hinein. */
const REGEN_AB = 600;
const amNeckar = (r: Rechteck): boolean => {
  for (let x = r.x0; x <= r.x1; x += ABSCHNITT / 4) for (let z = r.z0; z <= r.z1; z += ABSCHNITT / 4) if (regenwaldTiefe(x, z) > 0) return true;
  return false;
};

export class FernKacheln {
  private readonly kacheln = new Map<string, FernKachel>();
  /** Außerhalb der Reichweite des Welt-Editors kann nichts gebaut sein. */
  private readonly leer = new Kollision([]);
  private nah: Kollision | null = null;

  /** `frei`: Flächen, auf denen nichts Fernes wächst (Bauplätze der Web-App, etwa die Fabrik). */
  /** `vorher`: Kacheln, die von den neuen Flächen unberührt bleiben, werden übernommen statt neu bepflanzt. */
  constructor(private readonly welt: AuenWelt, private readonly frei: readonly Rechteck[] = [], vorher?: FernKacheln | null) {
    if (!vorher || vorher.welt !== welt) return;
    const gleich = (a: Rechteck, b: Rechteck) => a.x0 === b.x0 && a.z0 === b.z0 && a.x1 === b.x1 && a.z1 === b.z1;
    const anders = [...frei.filter((r) => !vorher.frei.some((s) => gleich(r, s))), ...vorher.frei.filter((r) => !frei.some((s) => gleich(r, s)))];
    for (const [key, kachel] of vorher.kacheln) {
      const [ix, iz] = key.split(',').map(Number) as [number, number];
      if (!anders.some((r) => schneidet(r, { x0: ix * ABSCHNITT, z0: iz * ABSCHNITT, x1: (ix + 1) * ABSCHNITT, z1: (iz + 1) * ABSCHNITT }))) this.kacheln.set(key, kachel);
    }
  }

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
    // In der Heimat wächst nichts Fernes; außerhalb pflanzt auch der Übergang zwischen den Ländern.
    if (Math.hypot(Math.max(-ausschnitt.x0, ausschnitt.x1), Math.max(-ausschnitt.z0, ausschnitt.z1)) < HEIM_R && !amNeckar(ausschnitt)) return null;
    const biome = [...FERNE_BIOME, UEBERGANG].filter((b) => schneidet(landschaftWelt(b).gebiet, ausschnitt));
    if (biome.length === 0) return null;
    // Albpass und Albhochland liegen noch in Reichweite des Welt-Editors: Dort hat Gebautes Vorrang.
    const inReichweite = Math.hypot(Math.max(ausschnitt.x0, 0, -ausschnitt.x1), Math.max(ausschnitt.z0, 0, -ausschnitt.z1)) <= LIMITS.radius + ABSCHNITT;
    const gebaut = inReichweite ? (this.nah ??= gebautBis(this.welt)) : this.leer;
    let { gross, klein, blocker } = baueBiome(this.welt, biome, { ausschnitt, gebaut });
    const flaechen = this.frei.filter((r) => schneidet(r, ausschnitt));
    if (flaechen.length) {
      const bleibt = (teil: BiomTeil) => !flaechen.some((r) => teil.pos[0] > r.x0 && teil.pos[0] < r.x1 && teil.pos[2] > r.z0 && teil.pos[2] < r.z1);
      [gross, klein, blocker] = [gross.filter(bleibt), klein.filter(bleibt), blocker.filter((b) => !flaechen.some((r) => schneidet(r, b)))];
    }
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
  // Tief in der Heimat gibt es nichts zu rechnen.
  if (Math.hypot(x, z) + weite < (NEUE_LANDSCHAFT && z < 0 ? REGEN_AB : HEIM_R)) return [];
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

import type { WorldColliderSections } from '@brett-und-blatt/physik3d';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { brueckenColliders } from './bruecke';
import { uferColliders } from './stocherkahn/ufer';
import { bodenFehlt } from './abbau';
import type { Rechteck } from './ferne';
import { FERN_GEBIETE, landColliders } from './lande';
import { seeColliders, unterDemBecken } from './stausee/netz';
import type { LiveSolids } from './grabenFest';
import type { Welt } from './welt';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { KACHEL } from './gelaende';
import type { Abbau, Relief } from './relief';
import { WELT_ALT, WELT_R, WELT_SUED, type Blocker } from './spec';
import type { WildSource } from './wildwald';

/*
 * Boden und feste Körper von Mutschelbach für die Rapier-Physik der Welten (Springen, Ducken, Klettern, Kantengriff).
 * Der Boden ist ein Höhenfeld aus dem Relief (alle 4 m ein Messpunkt, in offenen Abbaugebieten alle 2 m), jeder feste Block aus `Bau` und jeder Baum ein
 * Quader mit seiner Höhe. In der Bühne laden Boden und Blöcke in Abschnitten von 128 m rund um die Figur
 * (`weltAbschnitte`, #2250). Reine Daten ohne three und Rapier; die Physik baut daraus ihre Collider.
 */

/** Abstand der Messpunkte des Bodens in Metern. */
export const BODEN_SCHRITT = 4;
/** Fehlt einem Block die Höhe (reiner Blocker), ragt er so weit über den Boden. */
const STANDARD_HOEHE = 3;

/** Höhenfeld des Bodens um die Stadt, ohne das ferne Land (Rand eine Zelle größer als `WELT_ALT`). */
export function bodenHoehenfeld(welt: Pick<Welt, 'relief'>, radius = WELT_ALT): WorldStaticColliderSpec {
  const n = Math.ceil((radius * 2) / BODEN_SCHRITT) + 2;
  const x0 = -(n * BODEN_SCHRITT) / 2;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let iz = 0; iz <= n; iz += 1) {
    for (let ix = 0; ix <= n; ix += 1) {
      const [x, z] = [x0 + ix * BODEN_SCHRITT, x0 + iz * BODEN_SCHRITT];
      heights[ix + iz * (n + 1)] = unterDemBecken(x, z, welt.relief.y(x, z));
    }
  }
  return { kind: 'heightfield', id: 'boden', nx: n, nz: n, step: BODEN_SCHRITT, x0, z0: x0, heights };
}

/** Quader für jeden festen Block; sie reichen vom Boden (oder ihrer Unterkante) bis zur Oberkante. */
export function blockColliders(welt: Pick<Welt, 'relief'> & { blocker: readonly Blocker[] }, kennung = 'block'): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [];
  welt.blocker.forEach((b, i) => {
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    const grund = welt.relief.y(cx, cz);
    // Von der Unterkante bis zur Oberkante; tief genug, dass man nicht unter einem Haus auf Hängen durchschlüpft.
    const unten = Math.min(b.y0 ?? grund, grund) - 0.5;
    const oben = Math.max(b.y1 ?? grund + STANDARD_HOEHE, unten + 0.5);
    out.push({
      kind: 'cuboid',
      id: `${kennung}-${i}`,
      position: [cx, (unten + oben) / 2, cz],
      half: [Math.max(0.05, (b.x1 - b.x0) / 2), (oben - unten) / 2, Math.max(0.05, (b.z1 - b.z0) / 2)],
    });
  });
  return out;
}

/** Grundriss `[x0, z0, x1, z1]` eines Quaders oder Netzes. */
function grundriss(c: WorldStaticColliderSpec): [number, number, number, number] {
  if (c.kind === 'cuboid') return [c.position[0] - c.half[0], c.position[2] - c.half[2], c.position[0] + c.half[0], c.position[2] + c.half[2]];
  const r: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  if (c.kind === 'trimesh') {
    for (let k = 0; k < c.vertices.length; k += 3) {
      r[0] = Math.min(r[0], c.vertices[k]!);
      r[1] = Math.min(r[1], c.vertices[k + 2]!);
      r[2] = Math.max(r[2], c.vertices[k]!);
      r[3] = Math.max(r[3], c.vertices[k + 2]!);
    }
  }
  return r;
}

/** Höhenfeld einer Kante von `kante` Metern ab `(x0, z0)` mit Messpunkten alle `schritt` Meter. */
function bodenStueck(relief: Pick<Relief, 'y'>, id: string, x0: number, z0: number, kante: number, schritt: number): WorldStaticColliderSpec {
  const n = kante / schritt;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      const [x, z] = [x0 + i * schritt, z0 + j * schritt];
      heights[i + j * (n + 1)] = unterDemBecken(x, z, relief.y(x, z));
    }
  }
  return { kind: 'heightfield', id, nx: n, nz: n, step: schritt, x0, z0, heights };
}

/**
 * Boden eines Abschnitts mit offenen Abbaugebieten: je Kachel ein eigenes Höhenfeld, in den Gebieten auf dem Abbauraster (2 m), damit
 * die Figur genau auf dem gezeichneten Gelände steht. Unveränderte Kacheln behalten dieselbe Beschreibung und werden nicht getauscht.
 */
function abbauBoden(relief: Relief, abbau: Abbau): NonNullable<WorldColliderSections['live']> & { offen(ix: number, iz: number): boolean } {
  const je = ABSCHNITT / KACHEL;
  const kacheln = (ix: number, iz: number) => Array.from({ length: je * je }, (_, k) => [ix * je + (k % je), iz * je + Math.floor(k / je)] as const);
  const gemerkt = new Map<string, { stand: number; spec: WorldStaticColliderSpec }>();
  return {
    offen: (ix, iz) => kacheln(ix, iz).some(([tx, tz]) => abbau.offen(tx, tz)),
    revision: (ix, iz) => kacheln(ix, iz).reduce((n, [tx, tz]) => n + abbau.stand(tx, tz), 0),
    at: (ix, iz) =>
      kacheln(ix, iz).map(([tx, tz]) => {
        const id = `boden-kachel-${tx},${tz}`;
        const stand = abbau.stand(tx, tz);
        const alt = gemerkt.get(id);
        if (alt?.stand === stand) return alt.spec;
        const spec = bodenStueck(relief, id, tx * KACHEL, tz * KACHEL, KACHEL, abbau.offen(tx, tz) ? CELL_M : BODEN_SCHRITT);
        gemerkt.set(id, { stand, spec });
        return spec;
      }),
  };
}

const mitte = (b: Blocker): [x: number, z: number] => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];

/** Kantenlänge eines Abschnitts in Metern (Vielfaches von `BODEN_SCHRITT`, damit die Ränder dieselben Messpunkte haben). */
export const ABSCHNITT = 128;

/**
 * Boden und Blöcke abschnittsweise: Das Höhenfeld eines Abschnitts entsteht erst beim Laden, die Blöcke sind vorab
 * einsortiert (ein Block über eine Grenze steht in beiden Abschnitten). `fern` liefert die Blöcke des fernen Landes, die
 * ebenfalls erst beim Laden entstehen (`fernKacheln.ts`); die Kacheln entscheiden selbst, wo etwas wächst (auch in den
 * Übergängen zwischen den Ländern). `weitere` sind fertige Körper wie Dächer (`festigkeit.ts`), `solids` die Hindernisse im
 * Grabungsgebiet, die sich beim Spielen ändern. Mit `wild` fehlen die Stämme gefällter Bäume.
 */
export function weltAbschnitte(welt: Pick<Welt, 'relief' | 'blocker'>, radius = WELT_R, fern?: (ix: number, iz: number) => readonly Blocker[], weitere: readonly WorldStaticColliderSpec[] = [], solids?: LiveSolids, wild?: Pick<WildSource, 'has' | 'revision'>): WorldColliderSections {
  const bloecke = new Map<string, WorldStaticColliderSpec[]>();
  const imAbbau = welt.relief.abbau && abbauBoden(welt.relief, welt.relief.abbau);
  // Was gefällt werden kann, steht im veränderlichen Teil, alles andere fest.
  const lebt = (b: Blocker) => Boolean(imAbbau && wild) && (b.from === 'baum' || b.from === 'biom');
  const staemme = new Map<string, { b: Blocker; c: WorldStaticColliderSpec }[]>();
  const fertig = blockColliders(welt);
  welt.blocker.forEach((b, n) => {
    if (!lebt(b)) return;
    // Ein Stamm über einer Grenze gehört ganz zu dem Abschnitt, in dem seine Mitte steht.
    const key = `${Math.floor((b.x0 + b.x1) / 2 / ABSCHNITT)},${Math.floor((b.z0 + b.z1) / 2 / ABSCHNITT)}`;
    staemme.set(key, [...(staemme.get(key) ?? []), { b, c: fertig[n]! }]);
  });
  for (const c of [...fertig.filter((_, n) => !lebt(welt.blocker[n]!)), ...weitere]) {
    const [x0, z0, x1, z1] = grundriss(c);
    for (let ix = Math.floor(x0 / ABSCHNITT); ix <= Math.floor(x1 / ABSCHNITT); ix += 1) {
      for (let iz = Math.floor(z0 / ABSCHNITT); iz <= Math.floor(z1 / ABSCHNITT); iz += 1) {
        const key = `${ix},${iz}`;
        const liste = bloecke.get(key);
        if (liste) liste.push(c);
        else bloecke.set(key, [c]);
      }
    }
  }
  // Boden nur dort, wo er die Welt berührt.
  const inWelt = (i: number) => i * ABSCHNITT < radius && (i + 1) * ABSCHNITT > -radius;
  // Nach Süden reicht die Welt bis `WELT_SUED` (Bodensee).
  const sued = Math.max(radius, WELT_SUED);
  const bisSued = (i: number) => i * ABSCHNITT < sued && (i + 1) * ABSCHNITT > -radius;
  const schneidet = (r: Rechteck, ix: number, iz: number) => ix * ABSCHNITT < r.x1 + 20 && (ix + 1) * ABSCHNITT > r.x0 - 20 && iz * ABSCHNITT < r.z1 + 20 && (iz + 1) * ABSCHNITT > r.z0;
  const hatBoden = (ix: number, iz: number) => FERN_GEBIETE.some((r) => schneidet(r, ix, iz)) || (inWelt(ix) && bisSued(iz));
  const boden = (ix: number, iz: number) => bodenStueck(welt.relief, `boden-${ix},${iz}`, ix * ABSCHNITT, iz * ABSCHNITT, ABSCHNITT, BODEN_SCHRITT);
  /** Pflanzen und Felsen des fernen Landes, außer wo unter ihnen abgetragen ist. */
  const weit = (ix: number, iz: number): WorldStaticColliderSpec[] => {
    const blocker = fern?.(ix, iz) ?? [];
    if (blocker.length === 0) return [];
    const alle = blockColliders({ relief: welt.relief.abbau?.grund ?? welt.relief, blocker }, `fern-${ix},${iz}`);
    return imAbbau?.offen(ix, iz) ? alle.filter((_, n) => !bodenFehlt(welt.relief, ...mitte(blocker[n]!))) : alle;
  };
  /** Bei gleichem Boden immer dieselbe Beschreibung, damit die Physik beim Fällen nur den Stamm tauscht. */
  const gemerkt = new Map<string, { stand: number; boden: readonly WorldStaticColliderSpec[]; staemme: { x: number; z: number; c: WorldStaticColliderSpec }[] }>();
  const lebendig = (ix: number, iz: number) => {
    const key = `${ix},${iz}`;
    const stand = imAbbau!.revision(ix, iz);
    let da = gemerkt.get(key);
    if (!da || da.stand !== stand) {
      const offen = imAbbau!.offen(ix, iz);
      const weite = wild || offen ? weit(ix, iz) : [];
      da = {
        stand,
        boden: !hatBoden(ix, iz) ? [] : offen ? imAbbau!.at(ix, iz) : [boden(ix, iz)],
        staemme: [...(staemme.get(key) ?? []).map(({ b, c }) => ({ c, x: mitte(b)[0], z: mitte(b)[1] })), ...weite.map((c) => ({ c, x: c.kind === 'cuboid' ? c.position[0] : 0, z: c.kind === 'cuboid' ? c.position[2] : 0 }))],
      };
      gemerkt.set(key, da);
      // Nur die Umgebung der Figur ist geladen: Mehr muss niemand behalten.
      if (gemerkt.size > 32) gemerkt.delete(gemerkt.keys().next().value!);
    }
    return [...da.boden, ...da.staemme.filter((s) => !wild?.has(s.x, s.z)).map((s) => s.c)];
  };
  return {
    size: ABSCHNITT,
    radius: 96,
    near: 32,
    keep: 160,
    at(ix, iz) {
      const nah = bloecke.get(`${ix},${iz}`) ?? [];
      // Im Abbaugebiet kommen die fernen Blöcke aus `live`, weil sie mit dem Boden verschwinden.
      const fest = imAbbau && (wild || imAbbau.offen(ix, iz)) ? nah : [...nah, ...weit(ix, iz)];
      // Mit Abbaugebieten kommt der Boden aus `live`, weil er sich ändern kann.
      return !imAbbau && hatBoden(ix, iz) ? [boden(ix, iz), ...fest] : fest;
    },
    ...(imAbbau
      ? {
          live: {
            revision: (ix: number, iz: number) => imAbbau.revision(ix, iz) + (solids?.revision(ix, iz) ?? 0) + (wild?.revision(ix, iz) ?? 0),
            at: (ix: number, iz: number) => [...lebendig(ix, iz), ...(solids?.at(ix, iz) ?? [])],
          },
        }
      : {}),
  };
}

/** Abstand der unsichtbaren Randwände von der Mitte (innere Fläche knapp außerhalb der begehbaren Grenze `WELT_R - 20`). */
export const RAND = WELT_R - 19.5;

/** Unsichtbare Wände um die Welt, damit niemand über den Rand des Bodens hinaus kommt. */
export function randColliders(): WorldStaticColliderSpec[] {
  // Innenfläche der Wand liegt auf der genannten Linie.
  const wand = (id: string, x0: number, z0: number, x1: number, z1: number): WorldStaticColliderSpec => ({
    kind: 'cuboid',
    id,
    position: [(x0 + x1) / 2, 190, (z0 + z1) / 2],
    half: [(x1 - x0) / 2, 210, (z1 - z0) / 2],
    wall: { noJump: true, noLedge: true },
  });
  const m = RAND + 4;
  const sued = WELT_SUED - 19.5;
  return [wand('rand-o', RAND, -m, m, sued + 4), wand('rand-w', -m, -m, -RAND, sued + 4), wand('rand-n', -m, -m, m, -RAND), wand('rand-s', -m, sued, m, sued + 4)];
}

/** Immer geladene Körper neben den Abschnitten: Brücke, Stausee und Rand. */
export function dauerColliders(welt: Pick<Welt, 'relief'>): WorldStaticColliderSpec[] {
  return [...brueckenColliders(), ...landColliders(), ...seeColliders(welt.relief.y), ...randColliders(), ...uferColliders()];
}

/** Alle statischen Collider der Welt auf einmal (Tests, Vergleich): erst der Boden, dann die Blöcke, die Brücke und zuletzt der Rand. */
export function weltColliders(welt: Pick<Welt, 'relief' | 'blocker'>): WorldStaticColliderSpec[] {
  return [bodenHoehenfeld(welt), ...blockColliders(welt), ...dauerColliders(welt)];
}

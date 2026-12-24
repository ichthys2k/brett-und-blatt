import type { WorldColliderSections } from '@brett-und-blatt/physik3d';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { brueckenColliders } from './bruecke';
import { BAMBUS_GEBIET, haengeColliders } from './bambus';
import { REGEN_GEBIET, urwaldColliders } from './regenwald';
import { FERN_GEBIET, FERN_GEBIETE, type Rechteck } from './ferne';
import { WUESTE_GEBIET } from './wueste';
import type { Welt } from './welt';
import { WELT_R, type Blocker } from './spec';

/*
 * Boden und feste Körper von Mutschelbach für die Rapier-Physik der Welten (Springen, Ducken, Klettern, Kantengriff).
 * Der Boden ist ein Höhenfeld aus dem Relief (alle 4 m ein Messpunkt), jeder feste Block aus `Bau` und jeder Baum ein
 * Quader mit seiner Höhe. In der Bühne laden Boden und Blöcke in Abschnitten von 128 m rund um die Figur
 * (`weltAbschnitte`, #2250). Reine Daten ohne three und Rapier; die Physik baut daraus ihre Collider.
 */

/** Abstand der Messpunkte des Bodens in Metern. */
export const BODEN_SCHRITT = 4;
/** Fehlt einem Block die Höhe (reiner Blocker), ragt er so weit über den Boden. */
const STANDARD_HOEHE = 3;

/** Höhenfeld des Bodens über die ganze alte Welt, ohne das ferne Land (Rand eine Zelle größer als `WELT_R`). */
export function bodenHoehenfeld(welt: Pick<Welt, 'relief'>, radius = WELT_R): WorldStaticColliderSpec {
  const n = Math.ceil((radius * 2) / BODEN_SCHRITT) + 2;
  const x0 = -(n * BODEN_SCHRITT) / 2;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let iz = 0; iz <= n; iz += 1) {
    for (let ix = 0; ix <= n; ix += 1) heights[ix + iz * (n + 1)] = welt.relief.y(x0 + ix * BODEN_SCHRITT, x0 + iz * BODEN_SCHRITT);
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

/** Kantenlänge eines Abschnitts in Metern (Vielfaches von `BODEN_SCHRITT`, damit die Ränder dieselben Messpunkte haben). */
export const ABSCHNITT = 128;

/**
 * Boden und Blöcke abschnittsweise: Das Höhenfeld eines Abschnitts entsteht erst beim Laden, die Blöcke sind vorab
 * einsortiert (ein Block über eine Grenze steht in beiden Abschnitten). `fern` liefert die Blöcke des fernen Landes, die
 * ebenfalls erst beim Laden entstehen (`fernKacheln.ts`).
 */
export function weltAbschnitte(welt: Pick<Welt, 'relief' | 'blocker'>, radius = WELT_R, fern?: (ix: number, iz: number) => readonly Blocker[]): WorldColliderSections {
  const bloecke = new Map<string, WorldStaticColliderSpec[]>();
  blockColliders(welt).forEach((c) => {
    if (c.kind !== 'cuboid') return;
    const [x, , z] = c.position;
    const [hx, , hz] = c.half;
    for (let ix = Math.floor((x - hx) / ABSCHNITT); ix <= Math.floor((x + hx) / ABSCHNITT); ix += 1) {
      for (let iz = Math.floor((z - hz) / ABSCHNITT); iz <= Math.floor((z + hz) / ABSCHNITT); iz += 1) {
        const key = `${ix},${iz}`;
        const liste = bloecke.get(key);
        if (liste) liste.push(c);
        else bloecke.set(key, [c]);
      }
    }
  });
  const n = ABSCHNITT / BODEN_SCHRITT;
  // Boden nur dort, wo er die Welt berührt.
  const inWelt = (i: number) => i * ABSCHNITT < radius && (i + 1) * ABSCHNITT > -radius;
  const schneidet = (r: Rechteck, ix: number, iz: number) => ix * ABSCHNITT < r.x1 + 20 && (ix + 1) * ABSCHNITT > r.x0 - 20 && iz * ABSCHNITT < r.z1 + 20 && (iz + 1) * ABSCHNITT > r.z0;
  return {
    size: ABSCHNITT,
    radius: 96,
    near: 32,
    keep: 160,
    at(ix, iz) {
      const nah = bloecke.get(`${ix},${iz}`) ?? [];
      const ferne = FERN_GEBIETE.some((r) => schneidet(r, ix, iz));
      const weit = ferne ? fern?.(ix, iz) : undefined;
      const fest = weit?.length ? [...nah, ...blockColliders({ relief: welt.relief, blocker: weit }, `fern-${ix},${iz}`)] : nah;
      if (!ferne && (!inWelt(ix) || !inWelt(iz))) return fest;
      const x0 = ix * ABSCHNITT;
      const z0 = iz * ABSCHNITT;
      const heights = new Float32Array((n + 1) * (n + 1));
      for (let j = 0; j <= n; j += 1) {
        for (let i = 0; i <= n; i += 1) heights[i + j * (n + 1)] = welt.relief.y(x0 + i * BODEN_SCHRITT, z0 + j * BODEN_SCHRITT);
      }
      return [{ kind: 'heightfield', id: `boden-${ix},${iz}`, nx: n, nz: n, step: BODEN_SCHRITT, x0, z0, heights }, ...fest];
    },
  };
}

/** Abstand der unsichtbaren Randwände von der Mitte (innere Fläche knapp außerhalb der begehbaren Grenze `WELT_R - 20`). */
export const RAND = WELT_R - 19.5;

/** Unsichtbare Wände um die Welt, damit niemand über den Rand des Bodens hinaus kommt; im Süden offen zum fernen Land. */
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
  const f = { x0: FERN_GEBIET.x0 - 0.5, x1: FERN_GEBIET.x1 + 0.5, z1: FERN_GEBIET.z1 + 0.5 };
  // Die Bambusberge (#2385) schließen westlich an; dort ist die Westwand offen.
  const bg = { x0: BAMBUS_GEBIET.x0 - 0.5, z0: BAMBUS_GEBIET.z0 - 0.5, z1: BAMBUS_GEBIET.z1 + 0.5 };
  // Der Regenwald (#2392) schließt östlich an; dort ist die Ostwand offen.
  const rg = { x1: REGEN_GEBIET.x1 + 0.5, z0: REGEN_GEBIET.z0 - 0.5, z1: REGEN_GEBIET.z1 + 0.5 };
  // Die Wüste (#2402) schließt östlich an den Regenwald an; dazwischen steht keine Wand.
  const wg = { x1: WUESTE_GEBIET.x1 + 0.5, z0: WUESTE_GEBIET.z0 - 0.5, z1: WUESTE_GEBIET.z1 + 0.5 };
  return [
    wand('rand-o', RAND, -m, m, m),
    wand('rand-w', -m, -m, -RAND, m),
    wand('rand-n', -m, -m, m, -RAND),
    wand('rand-s-west', -m, RAND, f.x0, m),
    wand('rand-s-ost', f.x1, RAND, m, m),
    wand('rand-fern-w', f.x0 - 4, RAND, f.x0, bg.z0),
    wand('rand-fern-w-sued', f.x0 - 4, bg.z1, f.x0, f.z1 + 4),
    wand('rand-fern-o', f.x1, RAND, f.x1 + 4, rg.z0),
    wand('rand-fern-o-sued', f.x1, rg.z1, f.x1 + 4, f.z1 + 4),
    wand('rand-regen-n', f.x1, rg.z0 - 4, rg.x1 + 4, rg.z0),
    wand('rand-regen-s', f.x1, rg.z1, rg.x1 + 4, rg.z1 + 4),
    wand('rand-wueste-n', rg.x1, wg.z0 - 4, wg.x1 + 4, wg.z0),
    wand('rand-wueste-s', rg.x1, wg.z1, wg.x1 + 4, wg.z1 + 4),
    wand('rand-wueste-o', wg.x1, wg.z0 - 4, wg.x1 + 4, wg.z1 + 4),
    wand('rand-fern-s', f.x0 - 4, f.z1, f.x1 + 4, f.z1 + 4),
    wand('rand-bambus-n', bg.x0 - 4, bg.z0 - 4, f.x0, bg.z0),
    wand('rand-bambus-s', bg.x0 - 4, bg.z1, f.x0, bg.z1 + 4),
    wand('rand-bambus-w', bg.x0 - 4, bg.z0 - 4, bg.x0, bg.z1 + 4),
  ];
}

/** Immer geladene Körper neben den Abschnitten: Brücke und Rand. */
export function dauerColliders(welt: Pick<Welt, 'relief'>): WorldStaticColliderSpec[] {
  return [...(welt.relief.ohneBruecke ? [] : brueckenColliders()), ...haengeColliders(), ...urwaldColliders(), ...randColliders()];
}

/** Alle statischen Collider der Welt auf einmal (Tests, Vergleich): erst der Boden, dann die Blöcke, die Brücke und zuletzt der Rand. */
export function weltColliders(welt: Pick<Welt, 'relief' | 'blocker'>): WorldStaticColliderSpec[] {
  return [bodenHoehenfeld(welt), ...blockColliders(welt), ...dauerColliders(welt)];
}

/*
 * Bänder über den Rand (#2577, E4) als durchgehendes Band: beide Übergaben und dazwischen der Streifen, auf dem kein Bauplatz
 * liegt. Dieselbe Form und derselbe Belag wie auf den Plätzen (`belts.ts`), für alle zusammen ein Zeichenaufruf. Die Waren laufen
 * als Punkte in ihrer Farbe mit; wo jede einzelne gerade ist, weiß der Kern hier nicht.
 */
import { heightOf } from '@brett-und-blatt/fabrik';
import { GAP, MAX_BANDS, bandsOf, beyond, jammed, stuckWare, type Band } from '@brett-und-blatt/fabrik-gelaende/uebergabe';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { Color, Group, Matrix4 } from 'three';
import { warenfarbe } from '../echazwerk/haeuser';
import { BED_Y, EMPTY, FLOWS, STUCK, beltMaterial } from './belts';
import { BeltSet } from './scene';

/** Felder je Band: der Streifen und an jedem Ende die Übergabe. */
export const BAND_CELLS = GAP + 2;
const SPEED = 0.1;

export interface BandTile {
  /** Mitte des Felds in Metern der Welt. */
  x: number;
  z: number;
  /** Höhe des Belags an Anfang, Mitte und Ende des Felds. */
  ramp: [number, number, number];
}

/** Lage und Höhen der Felder eines Bands; `heading`: Drehung um die Hochachse, 0 läuft nach +x. */
export function bandTiles(works: Works, { area, from, to }: Band): { heading: number; tiles: BandTile[] } {
  const { site, area: here } = works.hills[area]!;
  const there = beyond(here, from.at)!;
  const start = { x: here.corner.x + (from.at % here.side), z: here.corner.z + Math.floor(from.at / here.side) };
  const [dx, dz] = [Math.sign(there.x - start.x), Math.sign(there.z - start.z)];
  const last = BAND_CELLS - 1;
  const [first, end] = [heightOf(site, from.at) / 100, heightOf(works.hills[to.area]!.site, to.b.at) / 100];
  // Halbe Felder: gerade Zahlen sind Kanten. Auf den Übergaben zählt der Boden des Kerns, dazwischen die Landschaft.
  const height = (half: number): number => {
    if (half <= 1) return first;
    if (half >= last * 2 + 1) return end;
    const way = half / 2 - 0.5;
    return works.heightAt(start.x + 0.5 + dx * way, start.z + 0.5 + dz * way);
  };
  return {
    heading: Math.atan2(-dz, dx),
    tiles: Array.from({ length: BAND_CELLS }, (_, n): BandTile => ({
      x: start.x + 0.5 + dx * n, z: start.z + 0.5 + dz * n, ramp: [height(n * 2) + BED_Y, height(n * 2 + 1) + BED_Y, height(n * 2 + 2) + BED_Y],
    })),
  };
}

/** Was das Band gerade zeigt: leer, es läuft oder es staut sich. */
export function bandState(works: Works, band: Band): typeof EMPTY | typeof FLOWS | typeof STUCK {
  if (stuckWare(band.from) >= 0 || jammed(works.hills, band)) return STUCK;
  const own = works.hills[band.area]!.site.id;
  return works.hills[band.to.area]!.site.inbox.some((m) => m.owner === own && m.route === band.route.id) ? FLOWS : EMPTY;
}

export class BandScene {
  readonly root = new Group();
  private readonly clock = { value: 0 };
  private readonly stuff = beltMaterial(this.clock);
  private readonly belts = new BeltSet(0, true, this.stuff, MAX_BANDS * BAND_CELLS);
  private placed = '';
  private painted = '';

  /** `near`: Wird dieser Platz gerade gezeichnet? Nur dann ist auch sein Band zu sehen. */
  constructor(private readonly works: Works, private readonly near: (area: number) => boolean = () => true) {
    this.root.add(this.belts.mesh);
  }

  /** Einmal je Bild. */
  update(tick: number, still: boolean): void {
    const { works, belts } = this;
    this.clock.value = still ? 0 : tick % 10;
    const bands = bandsOf(works.hills).filter(({ area, to }) => this.near(area) || this.near(to.area)).slice(0, MAX_BANDS);
    const placed = bands.map(({ area, from, to }) => `${area}:${from.at}:${works.hills[area]!.groundVersion}:${to.area}:${works.hills[to.area]!.groundVersion}`).join('|');
    if (placed !== this.placed) {
      this.placed = placed;
      this.painted = '';
      belts.clear();
      bands.forEach((band, strand) => {
        const { heading, tiles } = bandTiles(works, band);
        // Negatives Tempo hieße: Hier liegen die Waren einzeln.
        for (const { x, z, ramp } of tiles) belts.add({ chunk: 0, strand, bend: 0, ramp, speed: -SPEED, matrix: new Matrix4().makeRotationY(heading).setPosition(x, 0, z) });
      });
      belts.upload();
    }
    const states = bands.map((band) => bandState(works, band));
    const painted = bands.map(({ route }, n) => `${route.ware}:${states[n]}`).join('|');
    if (painted === this.painted) return;
    this.painted = painted;
    const color = new Color();
    belts.tiles.forEach(({ strand }, n) => {
      color.set(warenfarbe(bands[strand]!.route.ware));
      belts.state.setXYZW(n, color.r, color.g, color.b, states[strand]!);
    });
    belts.state.needsUpdate = true;
  }

  dispose(): void {
    this.belts.dispose();
    this.stuff.dispose();
  }
}

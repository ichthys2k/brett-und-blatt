/*
 * Kenney-Baukasten (#1851), leichter Teil ohne three und React: Typen für Platzierungen, Manifest der übernommenen
 * Kenney-Pakete (CC0, `src/kits.json`, gepflegt von `scripts/3d/kenney-uebernehmen.mjs`) und reine Box-Rechnung für
 * Kollision. Welten beschreiben ihre Strecken als Liste von Platzierungen; der React-Teil (`.`) zeichnet sie instanziert.
 */
import manifest from './kits.json';
import { WERK_KIT, hatWerk, werkNetz } from './werke';

export { WERK_KIT, WERK_NAMEN } from './werke';

export type KenneyVec3 = readonly [number, number, number];

/** Drehung um die Hochachse in Grad (nur rechte Winkel, damit Boxen achsparallel bleiben). */
/** Drehung um die Hochachse in Grad (0 bis unter 360); erzeugte Welten nutzen Vierteldrehungen, der Welt-Editor jeden Winkel. */
export type KenneyRotY = number;

/** Verweis auf ein Modell eines übernommenen Pakets, z. B. `{ kit: 'platformer-kit', model: 'block-grass' }`. */
export interface KenneyPartRef {
  kit: string;
  model: string;
  /** Nur dieser Knoten des Modells, z. B. die Flügel (`blades`) der Windmühle, damit sie sich drehen können. */
  nur?: string;
  /** Das Modell ohne diesen Knoten. */
  ohne?: string;
}

/** Ein platziertes Kenney-Teil: Ursprung des Modells (bei Kenney meist Mitte unten) an `pos`. */
export interface KenneyPlacement extends KenneyPartRef {
  pos: KenneyVec3;
  rotY?: KenneyRotY;
  /** Gleichmäßig (Zahl) oder je Achse im Modellraum (vor der Drehung). */
  scale?: number | KenneyVec3;
  /** Einfarbig in diesem Ton (RGB 0..255) statt in den Farben des Modells, etwa trockenes Gras; nur `KenneyMerged`. */
  farbe?: readonly [number, number, number];
  /** Alles Steinfarbene (Grau und Weiß) als verwittertes Kalksteinmauerwerk zeichnen; nur `KenneyMerged`. */
  stoff?: 'kalk' | 'filz';
}

/** Achsparallele Box (min/max). */
export interface KenneyBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface KenneyModelEntry {
  min: [number, number, number];
  max: [number, number, number];
  bytes: number;
}

export interface KenneyKitEntry {
  name: string;
  version?: string;
  source: string;
  license: string;
  author: string;
  retrieved: string;
  textures: string[];
  models: Record<string, KenneyModelEntry>;
}

export interface KenneyManifest {
  kits: Record<string, KenneyKitEntry>;
}

export const KENNEY_MANIFEST: KenneyManifest = manifest as unknown as KenneyManifest;

export function kenneyKit(kit: string): KenneyKitEntry | undefined {
  return Object.prototype.hasOwnProperty.call(KENNEY_MANIFEST.kits, kit) ? KENNEY_MANIFEST.kits[kit] : undefined;
}

export function hasKenneyModel(ref: KenneyPartRef): boolean {
  if (ref.kit === WERK_KIT) return hatWerk(ref.model);
  const kit = kenneyKit(ref.kit);
  return !!kit && Object.prototype.hasOwnProperty.call(kit.models, ref.model);
}

/** Modellbox aus dem Manifest; wirft bei unbekanntem Teil (Tippfehler sollen in Tests auffallen). */
export function kenneyModelBox(ref: KenneyPartRef): KenneyBox {
  if (!hasKenneyModel(ref)) throw new Error(`Unbekanntes Kenney-Teil ${ref.kit}/${ref.model}`);
  const m = ref.kit === WERK_KIT ? werkNetz(ref.model) : KENNEY_MANIFEST.kits[ref.kit]!.models[ref.model]!;
  return { min: [...m.min], max: [...m.max] };
}

export function kenneyScale(p: Pick<KenneyPlacement, 'scale'>): [number, number, number] {
  const s = p.scale ?? 1;
  return typeof s === 'number' ? [s, s, s] : [s[0], s[1], s[2]];
}

/**
 * Dreht eine Box um die Hochachse wie three.js (`rotation.y`, gegen den Uhrzeigersinn von oben gesehen):
 * 90° bildet (x, z) auf (z, −x) ab.
 */
export function rotateBoxY(box: KenneyBox, rotY: KenneyRotY = 0): KenneyBox {
  const [x0, y0, z0] = box.min;
  const [x1, y1, z1] = box.max;
  switch (rotY) {
    case 90:
      return { min: [z0, y0, -x1], max: [z1, y1, -x0] };
    case 180:
      return { min: [-x1, y0, -z1], max: [-x0, y1, -z0] };
    case 270:
      return { min: [-z1, y0, x0], max: [-z0, y1, x1] };
    case 0:
      return { min: [x0, y0, z0], max: [x1, y1, z1] };
    default: {
      // Beliebiger Winkel: die achsparallele Box um die vier gedrehten Ecken.
      const c = Math.cos((rotY * Math.PI) / 180);
      const s = Math.sin((rotY * Math.PI) / 180);
      const xs = [x0 * c + z0 * s, x0 * c + z1 * s, x1 * c + z0 * s, x1 * c + z1 * s];
      const zs = [z0 * c - x0 * s, z1 * c - x0 * s, z0 * c - x1 * s, z1 * c - x1 * s];
      return { min: [Math.min(...xs), y0, Math.min(...zs)], max: [Math.max(...xs), y1, Math.max(...zs)] };
    }
  }
}

/** Weltbox einer Platzierung: skalieren, um Y drehen, verschieben (gleiche Reihenfolge wie die Darstellung). */
export function placementBox(p: KenneyPlacement, model: KenneyBox = kenneyModelBox(p)): KenneyBox {
  const s = kenneyScale(p);
  const lo: [number, number, number] = [0, 0, 0];
  const hi: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k += 1) {
    const a = model.min[k]! * s[k]!;
    const b = model.max[k]! * s[k]!;
    lo[k] = Math.min(a, b);
    hi[k] = Math.max(a, b);
  }
  const r = rotateBoxY({ min: lo, max: hi }, p.rotY ?? 0);
  const round = (v: number) => Math.round(v * 10000) / 10000 || 0;
  return {
    min: [round(r.min[0] + p.pos[0]), round(r.min[1] + p.pos[1]), round(r.min[2] + p.pos[2])],
    max: [round(r.max[0] + p.pos[0]), round(r.max[1] + p.pos[1]), round(r.max[2] + p.pos[2])],
  };
}

export function placementBoxes(list: readonly KenneyPlacement[]): KenneyBox[] {
  return list.map((p) => placementBox(p));
}

/** Mittelpunkt und Abmessungen einer Box (für Cuboid-Collider). */
export function boxCenterSize(box: KenneyBox): { center: [number, number, number]; size: [number, number, number] } {
  return {
    center: [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2],
    size: [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]],
  };
}

export function unionBox(boxes: readonly KenneyBox[]): KenneyBox | null {
  if (boxes.length === 0) return null;
  const out: KenneyBox = { min: [...boxes[0]!.min], max: [...boxes[0]!.max] };
  for (const b of boxes) {
    for (let k = 0; k < 3; k += 1) {
      out.min[k] = Math.min(out.min[k]!, b.min[k]!);
      out.max[k] = Math.max(out.max[k]!, b.max[k]!);
    }
  }
  return out;
}

const EPS = 1e-4;
const same = (a: number, b: number) => Math.abs(a - b) < EPS;

/**
 * Fasst Boxen mit gleicher Höhe und Tiefe zusammen, die sich entlang x berühren oder überlappen (eine Reihe Blöcke wird
 * ein Collider). So entstehen keine inneren Kanten, an denen die Spielfigur hängen bleibt, und weniger Collider.
 */
export function mergeBoxesAlongX(boxes: readonly KenneyBox[]): KenneyBox[] {
  const sorted = boxes.map((b) => ({ min: [...b.min], max: [...b.max] }) as KenneyBox).sort((a, b) => a.min[0] - b.min[0]);
  const out: KenneyBox[] = [];
  for (const b of sorted) {
    const hit = out.find(
      (o) =>
        same(o.min[1], b.min[1]) &&
        same(o.max[1], b.max[1]) &&
        same(o.min[2], b.min[2]) &&
        same(o.max[2], b.max[2]) &&
        b.min[0] <= o.max[0] + EPS &&
        b.max[0] >= o.min[0] - EPS,
    );
    if (hit) {
      hit.min[0] = Math.min(hit.min[0], b.min[0]);
      hit.max[0] = Math.max(hit.max[0], b.max[0]);
    } else out.push(b);
  }
  return out;
}

/** Schlüssel eines Modells (`kit/model`), z. B. für Gruppierung beim Instanzieren. */
export function kenneyKey(ref: KenneyPartRef): string {
  return `${ref.kit}/${ref.model}${ref.nur ? `#${ref.nur}` : ''}${ref.ohne ? `~${ref.ohne}` : ''}`;
}

/** Gruppiert Platzierungen nach Modell (Reihenfolge der ersten Nennung bleibt). */
export function groupPlacements<T extends KenneyPlacement>(list: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const p of list) {
    const key = kenneyKey(p);
    const arr = out.get(key);
    if (arr) arr.push(p);
    else out.set(key, [p]);
  }
  return out;
}

/** Zelle eines Rasters (Kantenlänge `cellSize` in Metern) für die Lage `x`, `z`. */
export function kenneyCellOf(x: number, z: number, cellSize: number): [number, number] {
  return [Math.floor(x / cellSize), Math.floor(z / cellSize)];
}

/** Platzierungen einer Rasterzelle (K4 #1851): `cx`, `cz` sind Zellindizes, `list` in der Reihenfolge der Eingabe. */
export interface KenneyCell<T extends KenneyPlacement = KenneyPlacement> {
  key: string;
  cx: number;
  cz: number;
  list: T[];
}

/**
 * Teilt Platzierungen nach ihrer Lage (`pos`) in Rasterzellen. Der zusammengefasste Renderer (`KenneyMerged`) baut je
 * Zelle ein Netz, damit weit entfernte oder nicht sichtbare Zellen ganz wegfallen.
 */
export function groupPlacementsByCell<T extends KenneyPlacement>(list: readonly T[], cellSize: number): KenneyCell<T>[] {
  const out = new Map<string, KenneyCell<T>>();
  for (const p of list) {
    const [cx, cz] = kenneyCellOf(p.pos[0], p.pos[2], cellSize);
    const key = `${cx},${cz}`;
    const cell = out.get(key);
    if (cell) cell.list.push(p);
    else out.set(key, { key, cx, cz, list: [p] });
  }
  return [...out.values()];
}

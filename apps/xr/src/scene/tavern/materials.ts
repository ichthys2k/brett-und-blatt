/**
 * Materialien der Taverne (T1, #908): Kacheltexturen aus `apps/xr/public/texturen/` (CC0, über
 * `scripts/xr/textur-uebernehmen.mjs`) und Geometrie-Helfer mit UVs in Metern, damit eine Textur
 * auf großen und kleinen Flächen gleich groß wirkt.
 */
import { BoxGeometry, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';

const loader = new TextureLoader();
const cache = new Map<string, Texture>();

/**
 * Eine Textur je Datei und Kachelgröße. Bewusst eigene Ladevorgänge statt `clone()`: Eine Kopie,
 * die vor dem Laden entsteht, bekäme das spätere „needsUpdate“ des Originals nicht mit.
 */
function texture(url: string, color: boolean, tile: number): Texture {
  const key = `${url}@${tile}`;
  let t = cache.get(key);
  if (!t) {
    t = loader.load(url);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 4;
    if (color) t.colorSpace = SRGBColorSpace;
    t.repeat.set(1 / tile, 1 / tile);
    cache.set(key, t);
  }
  return t;
}

/** Name einer Kacheltextur (Dateien `<name>-farbe|normal|arm.webp`). */
export type TileName = 'dielen' | 'putz' | 'kaminstein' | 'balken' | 'deckenbretter';

/**
 * Material aus einer Kacheltextur. `tile` ist die Kantenlänge einer Kachel in Metern; die UVs der
 * Geometrie sind in Metern (`meterBox`, `meterPlane`), so dass `repeat = 1 / tile` passt.
 * ARM-Karte: Rot = Umgebungsverdeckung, Grün = Rauheit, Blau = Metall.
 */
export function tileMaterial(name: TileName, tile: number, options: { color?: string; roughness?: number; emissive?: string } = {}): MeshStandardMaterial {
  const base = `${import.meta.env.BASE_URL}texturen/${name}`;
  const maps = { map: texture(`${base}-farbe.webp`, true, tile), normalMap: texture(`${base}-normal.webp`, false, tile), arm: texture(`${base}-arm.webp`, false, tile) };
  return new MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    aoMap: maps.arm,
    aoMapIntensity: 0.8,
    roughnessMap: maps.arm,
    metalnessMap: maps.arm,
    metalness: 1,
    roughness: options.roughness ?? 1,
    color: options.color ?? '#ffffff',
    emissive: options.emissive ?? '#000000',
  });
}

/** Quader mit UVs in Metern auf jeder Seite (Kacheln laufen über Kanten gleich groß weiter). */
export function meterBox(w: number, h: number, d: number): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.attributes.uv!;
  // Reihenfolge der Seiten in three: +x, −x, +y, −y, +z, −z, je 4 Ecken.
  const size: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face += 1)
    for (let i = 0; i < 4; i += 1) {
      const k = face * 4 + i;
      uv.setXY(k, uv.getX(k) * size[face]![0], uv.getY(k) * size[face]![1]);
    }
  uv.needsUpdate = true;
  return g;
}

/** Rechteck mit UVs in Metern. */
export function meterPlane(w: number, h: number): PlaneGeometry {
  const g = new PlaneGeometry(w, h);
  const uv = g.attributes.uv!;
  for (let k = 0; k < uv.count; k += 1) uv.setXY(k, uv.getX(k) * w, uv.getY(k) * h);
  uv.needsUpdate = true;
  return g;
}

import { useMemo } from 'react';
import { BoxGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, type Texture } from 'three';

interface SurfaceDef {
  map: string;
  normalMap: string;
  roughnessMap?: string;
  repeat: number;
  relief: number;
}

/**
 * Oberflächen aus MaterialCraft (Projektdateien und Originale im privaten Grafik-Repo, CC0): Eiche (#1549) und
 * Spielfilz (#1550) für Tischplatten; Ahorn, Nussbaum und Stein für Brettfelder, Rahmen und Ränder (#1557, #1559);
 * Dielen, Putz und Tuch für die Kulissen (#1562). Ahorn, Nussbaum, Stein, Putz und Tuch sind nahezu farblos und
 * werden über die Materialfarbe eingefärbt, so bleiben Markierungen auf Feldern lesbar.
 */
const SURFACES: Record<'eiche' | 'filz' | 'ahorn' | 'nussbaum' | 'stein' | 'dielen' | 'putz' | 'tuch', SurfaceDef> = {
  eiche: {
    map: new URL('../../texturen/eiche-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/eiche-normal.webp', import.meta.url).href,
    roughnessMap: new URL('../../texturen/eiche-rauheit.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.6,
  },
  filz: {
    map: new URL('../../texturen/filz-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/filz-normal.webp', import.meta.url).href,
    roughnessMap: new URL('../../texturen/filz-rauheit.webp', import.meta.url).href,
    repeat: 3,
    relief: 0.5,
  },
  ahorn: {
    map: new URL('../../texturen/ahorn-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/ahorn-normal.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.5,
  },
  nussbaum: {
    map: new URL('../../texturen/nussbaum-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/nussbaum-normal.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.5,
  },
  stein: {
    map: new URL('../../texturen/stein-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/stein-normal.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.6,
  },
  dielen: {
    map: new URL('../../texturen/dielen-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/dielen-normal.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.6,
  },
  putz: {
    map: new URL('../../texturen/putz-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/putz-normal.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.8,
  },
  tuch: {
    map: new URL('../../texturen/tuch-farbe.webp', import.meta.url).href,
    normalMap: new URL('../../texturen/tuch-normal.webp', import.meta.url).href,
    repeat: 1,
    relief: 0.25,
  },
};

export type SurfaceId = keyof typeof SURFACES;

interface SurfaceMaps {
  map: Texture;
  normalMap: Texture;
  roughnessMap?: Texture;
  normalScale: Vector2;
}

const cache = new Map<string, SurfaceMaps>();

/** Lädt eine Oberfläche; `repeat` (waagrecht, senkrecht) überschreibt die Wiederholung der Vorgabe. */
function loadSurface(id: SurfaceId, repeat?: readonly [number, number]): SurfaceMaps {
  const def = SURFACES[id];
  const [ru, rv] = repeat ?? [def.repeat, def.repeat];
  const key = `${id}|${ru}|${rv}`;
  const known = cache.get(key);
  if (known) return known;
  const loader = new TextureLoader();
  const load = (url: string) => {
    const texture = loader.load(url);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(ru, rv);
    texture.anisotropy = 8;
    return texture;
  };
  const maps: SurfaceMaps = { map: load(def.map), normalMap: load(def.normalMap), normalScale: new Vector2(def.relief, def.relief) };
  if (def.roughnessMap) maps.roughnessMap = load(def.roughnessMap);
  maps.map.colorSpace = SRGBColorSpace;
  cache.set(key, maps);
  return maps;
}

export function useSurfaceMaps(id: SurfaceId, repeatU?: number, repeatV?: number): SurfaceMaps | null {
  return useMemo(() => (typeof document === 'undefined' ? null : loadSurface(id, repeatU === undefined ? undefined : [repeatU, repeatV ?? repeatU])), [id, repeatU, repeatV]);
}

/** Wie viele verschiedene Ausschnitte `squareGeometries` liefert. */
export const SQUARE_VARIANTS = 8;

/**
 * Quader für Brettfelder mit Holzmaserung (#1557): acht Ausschnitte (je ein Viertel der Textur), damit
 * benachbarte Felder nicht gleich aussehen; `turned` dreht die Maserung um 90°, wie bei echten Schachbrettern.
 */
export function squareGeometries(width: number, height: number, depth: number, turned = false): BoxGeometry[] {
  return Array.from({ length: SQUARE_VARIANTS }, (_, i) => {
    const geometry = new BoxGeometry(width, height, depth);
    const uv = geometry.getAttribute('uv');
    const du = (i % 2) * 0.5 + (i >= 4 ? 0.25 : 0);
    const dv = (Math.floor(i / 2) % 2) * 0.5 + (i >= 4 ? 0.25 : 0);
    for (let k = 0; k < uv.count; k++) {
      const u = uv.getX(k) * 0.5 + du;
      const v = uv.getY(k) * 0.5 + dv;
      uv.setXY(k, turned ? v : u, turned ? u : v);
    }
    return geometry;
  });
}

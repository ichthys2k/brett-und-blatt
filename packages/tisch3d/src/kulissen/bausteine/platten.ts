import { useMemo } from 'react';
import { RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, type Texture } from 'three';

/**
 * Oberflächen der Tischplatten: Eiche (#1549) und Spielfilz (#1550), beide Versuche aus MaterialCraft
 * (Projektdateien und Originale im privaten Grafik-Repo).
 */
const SURFACES = {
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
};

export type SurfaceId = keyof typeof SURFACES;

interface SurfaceMaps {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
  normalScale: Vector2;
}

const cache = new Map<SurfaceId, SurfaceMaps>();

function loadSurface(id: SurfaceId): SurfaceMaps {
  const known = cache.get(id);
  if (known) return known;
  const { repeat, relief, ...urls } = SURFACES[id];
  const loader = new TextureLoader();
  const load = (url: string) => {
    const texture = loader.load(url);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.anisotropy = 8;
    return texture;
  };
  const maps = { map: load(urls.map), normalMap: load(urls.normalMap), roughnessMap: load(urls.roughnessMap), normalScale: new Vector2(relief, relief) };
  maps.map.colorSpace = SRGBColorSpace;
  cache.set(id, maps);
  return maps;
}

export function useSurfaceMaps(id: SurfaceId): SurfaceMaps | null {
  return useMemo(() => (typeof document === 'undefined' ? null : loadSurface(id)), [id]);
}

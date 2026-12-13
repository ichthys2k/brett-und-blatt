import { useMemo } from 'react';
import { RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, type Texture } from 'three';

/**
 * Eichenplatte für die Tische (#1549, Versuch): Farbe, Normalen und Rauheit aus MaterialCraft
 * (Projektdatei und Originale im privaten Grafik-Repo).
 */
const MAPS = {
  map: new URL('../../texturen/eiche-farbe.webp', import.meta.url).href,
  normalMap: new URL('../../texturen/eiche-normal.webp', import.meta.url).href,
  roughnessMap: new URL('../../texturen/eiche-rauheit.webp', import.meta.url).href,
};

let cached: { map: Texture; normalMap: Texture; roughnessMap: Texture; normalScale: Vector2 } | null = null;

export function useWoodMaps() {
  return useMemo(() => {
    if (cached || typeof document === 'undefined') return cached;
    const loader = new TextureLoader();
    const load = (url: string) => {
      const texture = loader.load(url);
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      return texture;
    };
    const map = load(MAPS.map);
    map.colorSpace = SRGBColorSpace;
    cached = { map, normalMap: load(MAPS.normalMap), roughnessMap: load(MAPS.roughnessMap), normalScale: new Vector2(0.6, 0.6) };
    return cached;
  }, []);
}

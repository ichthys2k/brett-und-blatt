import { CanvasTexture, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import type { LabelStyle } from './shapes';
import type { DiceSet } from './sets';

/*
 * Zeichnungen für Zahlen, Augen und Oberflächen (#811) – nur im Browser, auf einer Leinwand.
 * Texturen werden zwischengespeichert, damit zehn W20 nicht 200 Leinwände anlegen.
 */

const cache = new Map<string, Texture>();

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

/** Zahl oder Augen als durchsichtige Textur in der Schriftfarbe des Sets. */
export function labelTexture(text: string, style: LabelStyle, set: DiceSet): Texture {
  const key = `${set.id}|${style}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 128;
  const [c, ctx] = canvas(size);
  if (style === 'pips') {
    for (const [x, y] of PIPS[Number(text)] ?? []) {
      ctx.beginPath();
      ctx.arc(x * size, y * size, size * 0.095, 0, Math.PI * 2);
      ctx.fillStyle = set.ink;
      ctx.shadowColor = set.inkEdge;
      ctx.shadowBlur = 4;
      ctx.fill();
    }
  } else {
    const digits = text.replace('.', '').length;
    const fontSize = size * (digits >= 3 ? 0.42 : digits === 2 ? 0.56 : 0.7);
    ctx.font = `800 ${fontSize}px system-ui, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.05;
    ctx.strokeStyle = set.inkEdge;
    ctx.strokeText(text, size / 2, size / 2 + fontSize * 0.04);
    ctx.fillStyle = set.ink;
    ctx.fillText(text, size / 2, size / 2 + fontSize * 0.04);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** Oberfläche des Würfelkörpers: Maserung (Holz), Sprenkel (Drachenei), Poren (Knochen) – sonst keine. */
export function surfaceTexture(set: DiceSet): Texture | null {
  if (set.look === 'plain') return null;
  const key = `surface|${set.id}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 256;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = set.color;
  ctx.fillRect(0, 0, size, size);
  // Fester Startwert: Muster bei jedem Laden gleich.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  if (set.look === 'wood') {
    for (let i = 0; i < 46; i++) {
      const y = rnd() * size;
      ctx.strokeStyle = `rgba(60, 30, 10, ${0.12 + rnd() * 0.25})`;
      ctx.lineWidth = 1 + rnd() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 16) ctx.lineTo(x, y + Math.sin(x / 30 + i) * 4 * rnd());
      ctx.stroke();
    }
  } else if (set.look === 'speckle') {
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255, 210, 90, ${0.35 + rnd() * 0.4})` : `rgba(5, 40, 25, ${0.3 + rnd() * 0.4})`;
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, 1 + rnd() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = `rgba(120, 95, 60, ${0.08 + rnd() * 0.15})`;
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, 0.6 + rnd() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  cache.set(key, tex);
  return tex;
}

/** Filz und Leder des Tischs aus MaterialCraft (#1558, CC0): nahezu farblos, die Materialfarbe färbt sie ein. */
const SURFACES = {
  filz: { map: new URL('./texturen/filz-farbe.webp', import.meta.url).href, normalMap: new URL('./texturen/filz-normal.webp', import.meta.url).href },
  leder: { map: new URL('./texturen/leder-farbe.webp', import.meta.url).href, normalMap: new URL('./texturen/leder-normal.webp', import.meta.url).href },
};

const surfaces = new Map<string, { map: Texture; normalMap: Texture }>();

/** Geladene Oberfläche; `onLoad` meldet sich, sobald ein Bild da ist (der Tisch zeichnet nur bei Bedarf). */
export function tableSurface(id: keyof typeof SURFACES, repeat: number, onLoad: () => void): { map: Texture; normalMap: Texture } {
  const key = `${id}|${repeat}`;
  const hit = surfaces.get(key);
  if (hit) return hit;
  const loader = new TextureLoader();
  const load = (url: string) => {
    const tex = loader.load(url, onLoad);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 4;
    return tex;
  };
  const maps = { map: load(SURFACES[id].map), normalMap: load(SURFACES[id].normalMap) };
  maps.map.colorSpace = SRGBColorSpace;
  surfaces.set(key, maps);
  return maps;
}

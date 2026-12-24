import type { ItemPart, ItemTileRect } from './WorldItemsFx';

/*
 * Symbolbilder der Gegenstände (#2451 ff., Plan „Inventar und Crafting“, Etappe 1): dieselben Quadermodelle wie die Beute am
 * Boden, schräg von oben auf eine 2D-Leinwand gezeichnet. So sieht ein Ding in Leiste, Beutel, Rezept und Welt gleich aus.
 * Kein three und kein WebGL: je sichtbarer Fläche ein verzerrtes Rechteck mit Kachel aus dem Block-Atlas.
 */

/** Adresse des Block-Atlas (dieselbe Datei wie in der Welt). */
export const BLOCK_ATLAS_URL = new URL('../voxel/block-atlas.webp', import.meta.url).href;

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;

type Vec = readonly [number, number, number];
type Point = readonly [number, number];

const project = ([x, y, z]: Vec): Point => [(x - z) * COS, (x + z) * SIN - y];

/** Lineare Anteile (Modellfarbe) mit Helligkeit als CSS-Farbe in sRGB. */
function css(color: Vec, shade: number): string {
  const one = (v: number): number => {
    const l = Math.max(0, Math.min(1, v * shade));
    return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
  };
  return `rgb(${one(color[0])} ${one(color[1])} ${one(color[2])})`;
}

interface Face {
  /** Ecke links oben der Fläche, Kante nach rechts und Kante nach unten (Modellmaße). */
  origin: Vec;
  u: Vec;
  v: Vec;
  color: Vec;
  shade: number;
  tile: ItemTileRect | undefined;
  /** Genutzter Teil der Kachel (Breite, Höhe) in Blöcken. */
  cut: Point;
  depth: number;
}

function facesOf(part: ItemPart): Face[] {
  const [px, py, pz] = part.pos;
  const [w, h, d] = part.size;
  const [cw, ch, cd] = part.cut ?? [1, 1, 1];
  const x0 = px - w / 2;
  const x1 = px + w / 2;
  const y1 = py + h / 2;
  const z0 = pz - d / 2;
  const z1 = pz + d / 2;
  const depth = px + py + pz;
  return [
    // Oben, links (+z) und rechts (+x): mehr sieht man aus dieser Richtung nicht.
    { origin: [x0, y1, z0], u: [w, 0, 0], v: [0, 0, d], color: part.topColor ?? part.color, shade: 1.08, tile: part.top, cut: [cw, cd], depth },
    { origin: [x0, y1, z1], u: [w, 0, 0], v: [0, -h, 0], color: part.color, shade: 0.82, tile: part.side, cut: [cw, ch], depth },
    { origin: [x1, y1, z1], u: [0, 0, -d], v: [0, -h, 0], color: part.color, shade: 0.62, tile: part.side, cut: [cd, ch], depth },
  ];
}

/**
 * Zeichnet ein Modell mittig in ein Quadrat von `size` Pixeln und gibt es als Daten-Adresse zurück; `null`, wenn der
 * Browser keine Leinwand hergibt. `atlas` fehlt, solange die Kacheln laden: dann nur die Farben.
 */
export function renderItemIcon(parts: readonly ItemPart[], atlas: CanvasImageSource & { width: number; height: number } | null, size = 96): string | null {
  if (typeof document === 'undefined' || parts.length === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const scratch = document.createElement('canvas');
  scratch.width = scratch.height = 64;
  const tint = scratch.getContext('2d');
  if (!ctx || !tint) return null;

  const faces = parts.flatMap(facesOf).sort((a, b) => a.depth - b.depth);
  const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const corners = faces.flatMap((f) => [f.origin, add(f.origin, f.u), add(f.origin, f.v), add(add(f.origin, f.u), f.v)].map(project));
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY);
  const margin = size * 0.06;
  const k = (size - 2 * margin) / span;
  const offX = (size - (Math.max(...xs) - minX) * k) / 2 - minX * k;
  const offY = (size - (Math.max(...ys) - minY) * k) / 2 - minY * k;

  for (const face of faces) {
    tint.globalCompositeOperation = 'source-over';
    tint.clearRect(0, 0, 64, 64);
    tint.imageSmoothingEnabled = false;
    if (face.tile && atlas && face.tile[2] > 0) {
      const [u, v, w, h] = face.tile;
      const cw = Math.min(1, face.cut[0]);
      const ch = Math.min(1, face.cut[1]);
      const sx = u * atlas.width;
      const sy = (1 - v - h * ch) * atlas.height;
      tint.drawImage(atlas, sx, sy, w * atlas.width * cw, h * atlas.height * ch, 0, 0, 64, 64);
      tint.globalCompositeOperation = 'multiply';
      tint.fillStyle = css(face.color, face.shade);
      tint.fillRect(0, 0, 64, 64);
      tint.globalCompositeOperation = 'destination-in';
      tint.drawImage(atlas, sx, sy, w * atlas.width * cw, h * atlas.height * ch, 0, 0, 64, 64);
    } else {
      tint.fillStyle = css(face.color, face.shade);
      tint.fillRect(0, 0, 64, 64);
    }
    const o = project(face.origin);
    const a = project(add(face.origin, face.u));
    const b = project(add(face.origin, face.v));
    ctx.setTransform((a[0] - o[0]) * k, (a[1] - o[1]) * k, (b[0] - o[0]) * k, (b[1] - o[1]) * k, o[0] * k + offX, o[1] * k + offY);
    ctx.imageSmoothingEnabled = false;
    // Ein Hauch größer, damit zwischen den Flächen keine hellen Nähte bleiben.
    ctx.drawImage(scratch, 0, 0, 64, 64, 0, 0, 1.015, 1.015);
  }
  return canvas.toDataURL('image/png');
}

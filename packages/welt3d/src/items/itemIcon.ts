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

const turnY = ([x, y, z]: Vec, yaw: number): Vec => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c + z * s, y, z * c - x * s];
};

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

function facesOf(part: ItemPart, yaw: number): Face[] {
  const [px, py, pz] = part.pos;
  const [w, h, d] = part.size;
  const [cw, ch, cd] = part.cut ?? [1, 1, 1];
  const x0 = px - w / 2;
  const x1 = px + w / 2;
  const y1 = py + h / 2;
  const z0 = pz - d / 2;
  const z1 = pz + d / 2;
  const [cx, , cz] = turnY([px, 0, pz], yaw);
  const depth = cx + py + cz;
  const top: Face = { origin: turnY([x0, y1, z0], yaw), u: turnY([w, 0, 0], yaw), v: turnY([0, 0, d], yaw), color: part.topColor ?? part.color, shade: 1.08, tile: part.top, cut: [cw, cd], depth };
  // Vier Seiten mit Außenrichtung; zu sehen sind nur die, die nach dem Drehen zum Betrachter zeigen.
  const sides: { normal: Vec; origin: Vec; u: Vec; width: number }[] = [
    { normal: [0, 0, 1], origin: [x0, y1, z1], u: [w, 0, 0], width: cw },
    { normal: [1, 0, 0], origin: [x1, y1, z1], u: [0, 0, -d], width: cd },
    { normal: [0, 0, -1], origin: [x1, y1, z0], u: [-w, 0, 0], width: cw },
    { normal: [-1, 0, 0], origin: [x0, y1, z0], u: [0, 0, d], width: cd },
  ];
  const visible = sides.flatMap((side): Face[] => {
    const [nx, , nz] = turnY(side.normal, yaw);
    if (nx + nz <= 1e-6) return [];
    // Licht bleibt stehen: links vorn heller als rechts vorn.
    const shade = (0.82 * Math.max(0, nz) ** 2 + 0.62 * Math.max(0, nx) ** 2) / (Math.max(0, nz) ** 2 + Math.max(0, nx) ** 2);
    return [{ origin: turnY(side.origin, yaw), u: turnY(side.u, yaw), v: [0, -h, 0], color: part.color, shade, tile: part.side, cut: [side.width, ch], depth }];
  });
  return [top, ...visible];
}

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Ausschnitt der Zeichenebene (kleinste und größte Werte). */
type Bounds = readonly [number, number, number, number];

function boundsOf(faces: readonly Face[]): Bounds {
  const corners = faces.flatMap((f) => [f.origin, add(f.origin, f.u), add(f.origin, f.v), add(add(f.origin, f.u), f.v)].map(project));
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

type Atlas = CanvasImageSource & { width: number; height: number };

function draw(faces: Face[], [minX, minY, maxX, maxY]: Bounds, atlas: Atlas | null, size: number): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const scratch = document.createElement('canvas');
  scratch.width = scratch.height = 64;
  const tint = scratch.getContext('2d');
  if (!ctx || !tint) return null;

  faces.sort((a, b) => a.depth - b.depth);
  const span = Math.max(maxX - minX, maxY - minY);
  const margin = size * 0.06;
  const k = (size - 2 * margin) / span;
  const offX = (size - (maxX - minX) * k) / 2 - minX * k;
  const offY = (size - (maxY - minY) * k) / 2 - minY * k;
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

/**
 * Zeichnet ein Modell mittig in ein Quadrat von `size` Pixeln und gibt es als Daten-Adresse zurück; `null`, wenn der
 * Browser keine Leinwand hergibt. `atlas` fehlt, solange die Kacheln laden: dann nur die Farben.
 */
export function renderItemIcon(parts: readonly ItemPart[], atlas: Atlas | null, size = 96): string | null {
  if (typeof document === 'undefined' || parts.length === 0) return null;
  const faces = parts.flatMap((part) => facesOf(part, 0));
  return draw(faces, boundsOf(faces), atlas, size);
}

/** Eine volle Drehung in `count` Bildern (gleicher Maßstab in allen, das erste wie `renderItemIcon` gedreht); leer ohne Leinwand. */
export function renderItemTurn(parts: readonly ItemPart[], atlas: Atlas | null, count = 24, size = 96): string[] {
  if (typeof document === 'undefined' || parts.length === 0) return [];
  const turns = Array.from({ length: count }, (_, i) => parts.flatMap((part) => facesOf(part, (i / count) * 2 * Math.PI)));
  const all = boundsOf(turns.flat());
  return turns.flatMap((faces) => draw(faces, all, atlas, size) ?? []);
}

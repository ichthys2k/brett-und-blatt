/*
 * Zusammengefasste Kenney-Teile (K4 #1851): Für große, feste Szenen (das Dorf) baut dieser Renderer je Rasterzelle EIN
 * Netz aus allen Platzierungen der Zelle, gleich aus welchem Paket. Die Farbtafeln der Kenney-Pakete sind Paletten; ihre
 * Farbe wird beim Zusammenfassen je Ecke als Vertex-Farbe übernommen, deshalb genügt ein einziges Material für alle Pakete.
 * So kostet eine Zelle einen Zeichenaufruf, und Zellen außerhalb der Sichtweite (`focusRef`, `maxDistance`) fallen weg.
 * Für bewegte oder wenige Teile bleibt `KenneyParts` (instanziert) der richtige Weg.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState, type RefObject, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  LinearSRGBColorSpace,
  Vector3,
  type Material,
  type Texture,
  Vector2,
  MeshDepthMaterial,
} from 'three';
import { BLENDE_BREITE, mitBlende } from './blende';
import { mitBodenDetail } from './bodenDetail';
import { mitFels } from './fels';
import { mitWetter } from './wetter';
import { mitWind, wiegenVon } from './wind';

import { groupPlacementsByCell, kenneyKey, type KenneyPlacement } from './light';
import { loadKenneyModel, placementMatrix, type KenneyModelData } from './KenneyParts';
import { mitLoch, type KenneyErsatz, type KenneyErsatzTeil } from './ersatz';

/** Ein Teilnetz, fertig in Modellraum gerechnet: Lage, Normale, Farbe je Ecke und Dreiecke. */
interface BakedPart {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  /** Fels: eigene Gesteinsstruktur im Shader (`fels.ts`). */
  fels?: boolean;
}

const bakedCache = new Map<string, BakedPart[]>();
const pixelCache = new WeakMap<object, { data: Uint8ClampedArray; width: number; height: number } | null>();

/** Bildpunkte einer Farbtafel (einmal je Bild); `null`, wenn das Bild sich nicht lesen lässt. */
function texturePixels(tex: Texture | null | undefined): { data: Uint8ClampedArray; width: number; height: number } | null {
  const image = tex?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!image || !image.width || !image.height) return null;
  const known = pixelCache.get(image);
  if (known !== undefined) return known;
  let out: { data: Uint8ClampedArray; width: number; height: number } | null = null;
  try {
    const canvas =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(image.width, image.height) : Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (ctx) {
      ctx.drawImage(image, 0, 0);
      out = { data: ctx.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height };
    }
  } catch {
    out = null;
  }
  pixelCache.set(image, out);
  return out;
}

const tmpColor = new Color();
const massCache = new Map<string, { unten: number; hoch: number; breit: number }>();

/** Fuß, Höhe und größter Abstand von der Achse eines Modells (Modellraum), je Modell einmal gerechnet. */
function modellMass(key: string, parts: readonly BakedPart[]) {
  let mass = massCache.get(key);
  if (mass) return mass;
  let [unten, oben, breit] = [Infinity, -Infinity, 0];
  for (const { positions } of parts) {
    for (let i = 0; i < positions.length; i += 3) {
      unten = Math.min(unten, positions[i + 1]!);
      oben = Math.max(oben, positions[i + 1]!);
      breit = Math.max(breit, Math.hypot(positions[i]!, positions[i + 2]!));
    }
  }
  mass = { unten, hoch: oben - unten, breit };
  if (parts.length > 0) massCache.set(key, mass);
  return mass;
}

/** Ausschlag im Wind für eine Ecke im Modellraum; `null`, wenn das Modell still steht. */
function wiegeEcken(p: KenneyPlacement, parts: readonly BakedPart[], world: Matrix4): ((x: number, y: number, z: number) => number) | null {
  const w = wiegenVon(p.model);
  if (!w) return null;
  const { unten, hoch, breit } = modellMass(kenneyKey(p), parts);
  if (!(hoch > 0)) return null;
  const e = world.elements;
  const hochWelt = hoch * Math.hypot(e[4]!, e[5]!, e[6]!);
  const spitze = Math.min(w.hoechstens, hochWelt * w.anteil);
  if (w.tuch) return (x, y, z) => (breit > 0 && y - unten > hoch * 0.5 ? spitze * (Math.hypot(x, z) / breit) ** 2 : 0);
  return (_x, y) => spitze * ((y - unten) / hoch) ** 2;
}

/** Rechnet ein geladenes Modell einmal in Modellraum-Teilnetze mit Vertex-Farben um. */
function bakeModel(key: string, data: KenneyModelData): BakedPart[] {
  const known = bakedCache.get(key);
  if (known) return known;
  const parts: BakedPart[] = [];
  const v = new Vector3();
  const nrm = new Matrix3();
  for (const part of data.parts) {
    const geo = part.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) continue;
    const normal = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const mat = part.material as Material & { map?: Texture | null; color?: Color };
    const pixels = texturePixels(mat.map);
    const base = mat.color ?? new Color(1, 1, 1);
    const n = pos.count;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    nrm.getNormalMatrix(part.matrix);
    for (let i = 0; i < n; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
      positions.set([v.x, v.y, v.z], i * 3);
      if (normal) v.fromBufferAttribute(normal, i).applyMatrix3(nrm).normalize();
      else v.set(0, 1, 0);
      normals.set([v.x, v.y, v.z], i * 3);
      if (pixels && uv) {
        const u = uv.getX(i);
        const w = uv.getY(i);
        const px = Math.min(pixels.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * pixels.width)));
        const py = Math.min(pixels.height - 1, Math.max(0, Math.floor((w - Math.floor(w)) * pixels.height)));
        const o = (py * pixels.width + px) * 4;
        tmpColor.setRGB(pixels.data[o]! / 255, pixels.data[o + 1]! / 255, pixels.data[o + 2]! / 255, SRGBColorSpace);
      } else tmpColor.setRGB(1, 1, 1);
      tmpColor.multiply(base);
      // Erzeugte Modelle bringen ihre Farbe je Ecke mit (sRGB).
      const ecke = part.geometry.userData.fels || part.geometry.userData.eckFarben ? geo.getAttribute('color') : null;
      // Felsen nennen sRGB, Werke liefern schon linear.
      if (ecke) tmpColor.setRGB(ecke.getX(i), ecke.getY(i), ecke.getZ(i), part.geometry.userData.fels ? SRGBColorSpace : LinearSRGBColorSpace);
      colors.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    }
    const index = geo.getIndex();
    const indices = index ? Uint32Array.from({ length: index.count }, (_, k) => index.getX(k)) : Uint32Array.from({ length: n }, (_, k) => k);
    parts.push({ positions, normals, colors, indices, ...(geo.userData.fels ? { fels: true } : {}) });
  }
  bakedCache.set(key, parts);
  return parts;
}

/** Mauerwerk statt Dach, Fahne oder Glas? Die Farbe kommt linear an und wird grob nach sRGB zurückgerechnet. */
export function istMauerFarbe(lr: number, lg: number, lb: number): boolean {
  const [r, g, b] = [lr ** (1 / 2.2), lg ** (1 / 2.2), lb ** (1 / 2.2)];
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  // Braune und beige Wände, dazu mattes Blaugrau; rote und blaue Dächer und grüne Fahnen nicht.
  return (r > 0.3 && g > r * 0.55 && g < r * 1.15 && b < r * 1.2) || (max > 0.3 && (max - min) / max < 0.33);
}

/** Rollfläche der Minigolf-Teile (linear): deutlich grün, keine braune Bande, kein graues Holz. */
export function istFilzFarbe(r: number, g: number, b: number): boolean {
  return g > r * 1.25 && g > b * 1.05;
}

/** Blendet einzelne Teile aus, ohne Netze neu zu bauen: `version` steigt, sobald `has` an einer Stelle (Meter) anders antwortet. */
export interface KenneyGone {
  readonly version: number;
  has(x: number, z: number): boolean;
}

/**
 * Lässt ganze Blöcke eines Netzes weg, die man vom Standort aus nicht sehen kann: `hidden` bekommt den Kasten
 * `[x0, y0, z0, x1, y1, z1]` eines Blocks (dasselbe Feld je Block, so lässt sich die Antwort merken); `version` steigt,
 * sobald die Antworten sich ändern.
 */
export interface KenneySieve {
  readonly version: number;
  hidden(box: readonly [number, number, number, number, number, number]): boolean;
}

/** Kantenlänge der Blöcke eines Siebs in Metern; größere Teile bilden je einen eigenen. */
const SIEB_BLOCK = 8;

interface Block {
  box: [number, number, number, number, number, number];
  spans: Span[];
}

/** Die Teile eines Netzes, nach Blöcken gebündelt (einmal je Netz gerechnet). */
function siebBloecke(geo: BufferGeometry, spans: readonly Span[], index: Uint32Array | Uint16Array): Block[] {
  const pos = geo.getAttribute('position').array;
  const out = new Map<string, Block>();
  spans.forEach((s, n) => {
    const box: Block['box'] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = s.from; i < s.from + s.count; i += 1) {
      for (let a = 0; a < 3; a += 1) {
        const v = pos[index[i]! * 3 + a]!;
        if (v < box[a]!) box[a] = v;
        if (v > box[a + 3]!) box[a + 3] = v;
      }
    }
    const gross = box[3] - box[0] > SIEB_BLOCK || box[5] - box[2] > SIEB_BLOCK;
    const key = gross ? `g${n}` : `${Math.floor(s.x / SIEB_BLOCK)},${Math.floor(s.z / SIEB_BLOCK)}`;
    const block = out.get(key);
    if (!block) out.set(key, { box, spans: [s] });
    else {
      block.spans.push(s);
      for (let a = 0; a < 3; a += 1) {
        block.box[a] = Math.min(block.box[a]!, box[a]!);
        block.box[a + 3] = Math.max(block.box[a + 3]!, box[a + 3]!);
      }
    }
  });
  return [...out.values()];
}

/** Schreibt nur die sichtbaren Teile an den Anfang des Index; die Zeichenmenge schrumpft mit. */
function applySieve(mesh: Mesh, sieve: KenneySieve, gone: KenneyGone | undefined): void {
  const geo = mesh.geometry;
  const index = geo.getIndex()!;
  const array = index.array as Uint32Array;
  const full = (geo.userData.full ??= array.slice()) as Uint32Array;
  const blocks = (geo.userData.blocks ??= siebBloecke(geo, geo.userData.spans as Span[], full)) as Block[];
  let n = 0;
  for (const block of blocks) {
    if (sieve.hidden(block.box)) continue;
    for (const s of block.spans) {
      if (gone?.has(s.x, s.z)) continue;
      array.set(full.subarray(s.from, s.from + s.count), n);
      n += s.count;
    }
  }
  geo.setDrawRange(0, n);
  index.needsUpdate = true;
  mesh.visible = n > 0;
}

/** Wo ein Teil im Netz seiner Zelle liegt: erste Zahl und Anzahl im Index; `kept` hält, was dort stand. */
interface Span {
  x: number;
  z: number;
  from: number;
  count: number;
  kept?: Uint32Array;
}

/** Nimmt gefällte Teile aus einem Netz und stellt sie wieder her. */
function applyGone(spans: readonly Span[], gone: KenneyGone, target: { array: ArrayLike<number>; addUpdateRange(from: number, count: number): void; needsUpdate: boolean }): void {
  const array = target.array as Uint32Array;
  for (const s of spans) {
    const away = gone.has(s.x, s.z);
    if (away === (s.kept !== undefined)) continue;
    if (away) {
      s.kept = array.slice(s.from, s.from + s.count);
      array.fill(0, s.from, s.from + s.count);
    } else {
      array.set(s.kept!, s.from);
      delete s.kept;
    }
    target.addUpdateRange(s.from, s.count);
    target.needsUpdate = true;
  }
}

/** Ein einzelnes Teil als eigenes Netz mit Farben je Ecke, um seinen Fußpunkt gerechnet; `null`, wenn das Modell fehlt. */
export async function kenneyPartGeometry(p: KenneyPlacement): Promise<BufferGeometry | null> {
  const key = kenneyKey(p);
  return mergeCell([{ ...p, pos: [0, 0, 0] }], new Map([[key, bakeModel(key, await loadKenneyModel(p))]]));
}

/** Fasst die Platzierungen einer Zelle zu einem Netz zusammen (gespiegelte Platzierungen bekommen gewendete Dreiecke). */
function mergeCell(list: readonly KenneyPlacement[], baked: ReadonlyMap<string, BakedPart[]>, ersatz?: KenneyErsatz): BufferGeometry | null {
  let vertexCount = 0;
  let indexCount = 0;
  // Je Platzierung die gezeichneten Teile: die des Modells oder ein Ersatz (`ersatz.ts`).
  const neu: (KenneyErsatzTeil | null)[] = [];
  const teileVon = list.map((p): readonly BakedPart[] => {
    const original = baked.get(kenneyKey(p)) ?? [];
    const teil = (original.length > 0 && ersatz?.teil(p, original.reduce((n, t) => n + t.indices.length / 3, 0))) || null;
    neu.push(teil);
    return teil ? [teil] : original;
  });
  for (const teile of teileVon) {
    for (const part of teile) {
      vertexCount += part.positions.length / 3;
      indexCount += part.indices.length;
    }
  }
  if (vertexCount === 0) return null;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  const wiegen = list.some((p) => wiegenVon(p.model)) ? new Float32Array(vertexCount) : null;
  const fels = list.some((p) => p.stoff || baked.get(kenneyKey(p))?.some((t) => t.fels)) ? new Float32Array(vertexCount) : null;
  const loch = ersatz?.loch && neu.some((t) => t?.merke !== undefined) ? new Float32Array(vertexCount * 3) : null;
  const merke: unknown[] = [];
  const world = new Matrix4();
  const nrm = new Matrix3();
  const v = new Vector3();
  let vo = 0;
  let io = 0;
  const spans: Span[] = [];
  for (const [nr, p] of list.entries()) {
    const from = io;
    const ersetzt = neu[nr];
    placementMatrix(p, world);
    nrm.getNormalMatrix(world);
    const flip = world.determinant() < 0;
    const wiege = wiegen ? wiegeEcken(p, baked.get(kenneyKey(p)) ?? [], world) : null;
    if (ersetzt?.merke !== undefined) merke.push(ersetzt.merke);
    for (const part of teileVon[nr]!) {
      const n = part.positions.length / 3;
      for (let i = 0; i < n; i += 1) {
        if (wiege) wiegen![vo + i] = wiege(part.positions[i * 3]!, part.positions[i * 3 + 1]!, part.positions[i * 3 + 2]!);
        if (loch && ersetzt?.merke !== undefined) loch.set([p.pos[0], p.pos[2], 1], (vo + i) * 3);
        v.fromArray(part.positions, i * 3).applyMatrix4(world);
        v.toArray(positions, (vo + i) * 3);
        v.fromArray(part.normals, i * 3).applyMatrix3(nrm).normalize();
        v.toArray(normals, (vo + i) * 3);
      }
      // Ein Ersatz bringt seine Farben selbst mit.
      if (p.farbe && !ersetzt) {
        tmpColor.setRGB(p.farbe[0] / 255, p.farbe[1] / 255, p.farbe[2] / 255, SRGBColorSpace);
        for (let i = 0; i < n; i += 1) tmpColor.toArray(colors, (vo + i) * 3);
      } else colors.set(part.colors, vo * 3);
      for (let k = 0; k < part.indices.length; k += 3) {
        const a = part.indices[k]! + vo;
        const b = part.indices[k + 1]! + vo;
        const c = part.indices[k + 2]! + vo;
        indices[io + k] = a;
        indices[io + k + 1] = flip ? c : b;
        indices[io + k + 2] = flip ? b : c;
      }
      if (part.fels) fels!.fill(1, vo, vo + n);
      // Kalkstein: alles Mauerfarbene, auch die braunen Wände der Burgteile; Dächer, Fahnen und Fenster behalten ihre Farbe.
      if (p.stoff === 'kalk' && !part.fels && !ersetzt) {
        for (let i = 0; i < n; i += 1) {
          if (istMauerFarbe(part.colors[i * 3]!, part.colors[i * 3 + 1]!, part.colors[i * 3 + 2]!)) fels![vo + i] = 2;
        }
      }
      // Golffilz: alles Grüne bekommt Schnittstreifen und Korn und bleibt von Schnee freigefegt.
      if (p.stoff === 'filz' && !part.fels) {
        for (let i = 0; i < n; i += 1) {
          if (istFilzFarbe(colors[(vo + i) * 3]!, colors[(vo + i) * 3 + 1]!, colors[(vo + i) * 3 + 2]!)) fels![vo + i] = 3;
        }
      }
      vo += n;
      io += part.indices.length;
    }
    spans.push({ x: p.pos[0], z: p.pos[2], from, count: io - from });
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  if (fels) geo.setAttribute('aFels', new BufferAttribute(fels, 1));
  if (wiegen) geo.setAttribute('aWiegen', new BufferAttribute(wiegen, 1));
  if (loch) geo.setAttribute('aLoch', new BufferAttribute(loch, 3));
  if (merke.length) geo.userData.ersatz = merke;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  geo.userData.spans = spans;
  return geo;
}

export interface KenneyMergedProps {
  placements: readonly KenneyPlacement[];
  /** Kantenlänge der Rasterzellen in Metern (Standard 32, zwei Voxel-Chunks). */
  cellSize?: number;
  /** Mitte der Sichtweite (meist die eigene Figur); ohne Angabe zeichnet jede Zelle, die im Blickfeld liegt. */
  focusRef?: RefObject<{ pos: readonly [number, number, number] } | null>;
  /** Sichtweite in Metern um `focusRef` (Zahl oder Abfrage je Bild). */
  maxDistance?: number | (() => number);
  /** Schatten werfen und empfangen (nur sinnvoll, wenn die Szene Schatten zeichnet). */
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Meldet einmal, wenn alle Zellen gebaut sind (Zellen, Dreiecke). */
  onReady?: (info: { cells: number; triangles: number }) => void;
  /** Pflaster, Gras und Korn auf den Flächen (`mitBodenDetail`); in VR weglassen. */
  detail?: boolean;
  /** An `maxDistance` weich im Raster ausblenden (`blende.ts`), statt ganze Zellen hart wegzuschalten. */
  blenden?: boolean;
  /** Teile, die gerade fehlen (gefällte Bäume). Muss stabil bleiben. */
  gone?: KenneyGone;
  /** Blöcke, die vom Standort aus verdeckt sind. Muss stabil bleiben. */
  sieve?: KenneySieve | undefined;
  /** Zeichnet für manche Teile eigene Formen (Comic-Bäume). Muss stabil bleiben. */
  ersatz?: KenneyErsatz | undefined;
}

let imBau = 0;

/** So viele Schichten bauen gerade noch ihre Netze (für Ladebildschirme: erst bei 0 steht die Welt). */
export function kenneyImBau(): number {
  return imBau;
}

/** Zeichnet viele feste Kenney-Teile, je Rasterzelle ein Netz mit einem gemeinsamen Material. */
export function KenneyMerged({ placements, cellSize = 32, focusRef, maxDistance, castShadow, receiveShadow, onReady, detail = false, blenden = false, gone, sieve, ersatz }: KenneyMergedProps) {
  const [group, setGroup] = useState<Group | null>(null);
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    const fertig = mitWetter(mitFels(mitWind(detail ? mitBodenDetail(m) : m)));
    return ersatz?.loch ? mitLoch(fertig, ersatz.loch) : fertig;
  }, [detail, ersatz]);
  // Nur Zellen am Rand bekommen das Material mit Raster: In der Nähe bleibt alles wie ohne.
  const rand = useMemo(() => {
    if (!blenden) return null;
    const blende = { fokus: { value: new Vector2() }, grenze: { value: 0 } };
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    const fertig = mitWetter(mitFels(mitBlende(mitWind(detail ? mitBodenDetail(m) : m), blende)));
    return { blende, material: ersatz?.loch ? mitLoch(fertig, ersatz.loch) : fertig };
  }, [blenden, detail, ersatz]);
  useEffect(() => () => rand?.material.dispose(), [rand]);
  // Fertige Netze je Zelle: ändert sich nur wenig (gemeinsames Bauen), werden nur die betroffenen Zellen neu gebaut.
  const netze = useRef(new Map<string, { sig: string; geo: NonNullable<ReturnType<typeof mergeCell>> }>());
  useEffect(
    () => () => {
      netze.current.forEach((n) => n.geo.dispose());
      netze.current.clear();
    },
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  // Schatten wiegen mit: eigener Tiefen-Stoff für Netze, die sich im Wind bewegen (wirkt nur, wo Schatten gezeichnet werden).
  const tiefe = useMemo(() => mitWind(new MeshDepthMaterial()), []);
  useEffect(() => () => tiefe.dispose(), [tiefe]);

  useEffect(() => {
    let alive = true;
    let offen = true;
    imBau += 1;
    const fertig = () => {
      if (offen) imBau -= 1;
      offen = false;
    };
    const keys = new Map<string, KenneyPlacement>();
    for (const p of placements) keys.set(kenneyKey(p), p);
    Promise.all(
      [...keys.entries()].map(([key, ref]) =>
        loadKenneyModel(ref).then(
          (data) => [key, bakeModel(key, data)] as const,
          (err: unknown) => {
            console.warn('Kenney-Modell fehlt', key, err);
            return [key, [] as BakedPart[]] as const;
          },
        ),
      ),
    ).then((entries) => {
      if (!alive) return;
      const baked = new Map(entries);
      const g = new Group();
      g.name = 'kenney-merged';
      let triangles = 0;
      const neu: typeof netze.current = new Map();
      for (const cell of groupPlacementsByCell(placements, cellSize)) {
        const sig = `${cellSize}|${ersatz?.id ?? ''}|${JSON.stringify(cell.list)}`;
        const alt = netze.current.get(cell.key);
        const geo = alt?.sig === sig ? alt.geo : mergeCell(cell.list, baked, ersatz);
        if (!geo) continue;
        neu.set(cell.key, { sig, geo });
        triangles += (geo.getIndex()?.count ?? 0) / 3;
        const mesh = new Mesh(geo, material);
        mesh.name = `kenney-zelle-${cell.key}`;
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = !!castShadow;
        mesh.receiveShadow = !!receiveShadow;
        if (geo.getAttribute('aWiegen')) mesh.customDepthMaterial = tiefe;
        mesh.userData.cellCenter = [(cell.cx + 0.5) * cellSize, (cell.cz + 0.5) * cellSize];
        g.add(mesh);
      }
      for (const [key, n] of netze.current) if (neu.get(key)?.geo !== n.geo) n.geo.dispose();
      netze.current = neu;
      setGroup(g);
      onReady?.({ cells: neu.size, triangles });
    }).finally(fertig);
    return () => {
      alive = false;
      fertig();
    };
    // `onReady` ist nur eine Meldung; neu gebaut wird bei anderen Platzierungen oder Zellen.
  }, [placements, cellSize, material, castShadow, receiveShadow, ersatz]);

  useEffect(() => (group ? ersatz?.gebaut?.(group) : undefined), [group, ersatz]);

  const applied = useRef<{ group: Group | null; version: number }>({ group: null, version: 0 });
  const gesiebt = useRef<{ group: Group | null; version: string }>({ group: null, version: '' });
  useFrame(() => {
    if (group && sieve) {
      const version = `${sieve.version}|${gone?.version ?? 0}`;
      if (gesiebt.current.group === group && gesiebt.current.version === version) return;
      gesiebt.current = { group, version };
      for (const child of group.children) applySieve(child as Mesh, sieve, gone);
      return;
    }
    if (!group || !gone || (applied.current.group === group && applied.current.version === gone.version)) return;
    applied.current = { group, version: gone.version };
    for (const child of group.children) {
      const geo = (child as Mesh).geometry;
      applyGone(geo.userData.spans as Span[], gone, geo.getIndex()!);
    }
  });

  useFrame(() => {
    if (!group || !focusRef?.current || maxDistance === undefined) return;
    const [fx, , fz] = focusRef.current.pos;
    const grenze = typeof maxDistance === 'function' ? maxDistance() : maxDistance;
    const reach = grenze + cellSize * 0.71;
    const reach2 = reach * reach;
    rand?.blende.fokus.value.set(fx, fz);
    if (rand) rand.blende.grenze.value = grenze;
    const innen = Math.max(0, grenze - BLENDE_BREITE - cellSize * 0.71);
    for (const child of group.children) {
      const [cx, cz] = child.userData.cellCenter as [number, number];
      const d2 = (cx - fx) ** 2 + (cz - fz) ** 2;
      child.visible = d2 <= reach2 && (child as Mesh).geometry.drawRange.count !== 0;
      if (rand) (child as Mesh).material = d2 > innen * innen ? rand.material : material;
    }
  });

  return group ? <primitive object={group} /> : null;
}

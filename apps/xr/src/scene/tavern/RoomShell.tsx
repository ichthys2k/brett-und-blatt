/**
 * Die Hülle des Schankraums (T1, #908): Dielenboden, verputzte Wände mit Holzverkleidung unten,
 * Bretterdecke mit Balken, Fenster mit Nachthimmel und der gemauerte Kamin. Alles nach Material
 * zu je einem Körper zusammengefasst (sieben Zeichenaufrufe je Auge für den ganzen Raum).
 * Maße aus `world.ts`; Texturen CC0 von Poly Haven (siehe `apps/xr/texturen.json`).
 */
import { useEffect, useMemo } from 'react';
import { BoxGeometry, CanvasTexture, Euler, Float32BufferAttribute, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type BufferGeometry, type Texture } from 'three';
import { lightmapUV } from '../../lightmap';
import licht from '../../licht.json';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIREPLACE, ROOM, WINDOWS, type Vec3 } from '../../world';
import { meterBox, meterPlane, tileMaterial } from './materials';

/** Höhe der Holzverkleidung an den Wänden. */
export const WAINSCOT = 1.0;

/** Geometrie an ihren Platz legen (Drehung erst um x, dann um y). */
function put(g: BufferGeometry, at: Vec3, yaw = 0, pitch = 0): BufferGeometry {
  const q = new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'));
  return g.applyMatrix4(new Matrix4().compose(new Vector3(...at), q, new Vector3(1, 1, 1)));
}

/** Ein Punkt im Kaminsystem (x seitlich, z nach vorn ab der Rückseite) in Weltkoordinaten. */
function inFireplace(x: number, y: number, z: number): Vec3 {
  const f = FIREPLACE;
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  return [f.position[0] + x * c + z * s, y, f.position[2] - x * s + z * c];
}

/** Nachthimmel für die Fenster: Verlauf von Tiefblau nach Violett, einige Sterne und Sprossen. */
function nightTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#0b1230');
  g.addColorStop(0.7, '#1d2350');
  g.addColorStop(1, '#3a2a4a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Sterne an festen Stellen (kein Zufall: jedes Gerät zeigt denselben Himmel).
  ctx.fillStyle = '#f6ead2';
  for (let i = 0; i < 24; i += 1) {
    const x = (i * 53) % canvas.width;
    const y = (i * 37) % (canvas.height * 0.7);
    ctx.globalAlpha = 0.4 + ((i * 7) % 5) / 8;
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
  // Fenstersprossen
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(canvas.width / 2 - 3, 0, 6, canvas.height);
  ctx.fillRect(0, canvas.height / 2 - 3, canvas.width, 6);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Lage und Drehung eines Fensters: Mitte knapp vor der Wand, Blick in den Raum. */
function windowPose(w: (typeof WINDOWS)[number], inset: number): { at: Vec3; yaw: number } {
  const [x, y, z] = w.center;
  switch (w.wall) {
    case 'rechts':
      return { at: [x - inset, y, z], yaw: -Math.PI / 2 };
    case 'links':
      return { at: [x + inset, y, z], yaw: Math.PI / 2 };
    case 'hinten':
      return { at: [x, y, z + inset], yaw: 0 };
    case 'vorn':
      return { at: [x, y, z - inset], yaw: Math.PI };
  }
}

/** `uv1` aus der Lage jedes Eckpunkts im Raum (gleiche Rechnung wie beim Backen, `lightmap.ts`). */
function addLightmapUV(g: BufferGeometry): void {
  const pos = g.attributes.position!;
  const nor = g.attributes.normal!;
  const uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const [u, v] = lightmapUV([pos.getX(i), pos.getY(i), pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)]);
    uv1[i * 2] = u;
    uv1[i * 2 + 1] = v;
  }
  g.setAttribute('uv1', new Float32BufferAttribute(uv1, 2));
}

let atlas: Texture | null = null;
/** Lichtatlas aus `public/licht/taverne.webp` (Blender, `scripts/xr/licht-backen.py`), einmal geladen. */
function lightmapTexture(): Texture {
  if (!atlas) {
    atlas = new TextureLoader().load(`${import.meta.env.BASE_URL}licht/taverne.webp`);
    atlas.channel = 1;
    atlas.colorSpace = SRGBColorSpace;
  }
  return atlas;
}

/**
 * Gebackenes Licht auf ein Material legen. Blender liefert die Lichtmenge ohne Eigenfarbe, im Bild
 * auf 0…1 gebracht (`faktor` in `licht.json`); three teilt das Streulicht durch π, daher × π.
 * `LIGHTMAP_GAIN` gleicht Blender-Watt und three-Lichter aus (nach Augenmaß, siehe docs/vr.md).
 */
export const LIGHTMAP_GAIN = 1.5;
function withLightmap(m: MeshStandardMaterial): MeshStandardMaterial {
  m.lightMap = lightmapTexture();
  m.lightMapIntensity = licht.faktor * Math.PI * LIGHTMAP_GAIN;
  return m;
}

export function RoomShell() {
  const parts = useMemo(() => {
    const { halfX, halfZ, height } = ROOM;
    const floor = [put(meterPlane(halfX * 2, halfZ * 2), [0, 0, 0], 0, -Math.PI / 2)];
    const plaster: BufferGeometry[] = [];
    const boards: BufferGeometry[] = [put(meterPlane(halfX * 2, halfZ * 2), [0, height, 0], 0, Math.PI / 2)];
    const beams: BufferGeometry[] = [];
    // Wände: oben Putz, unten Holzverkleidung, dazwischen eine Leiste.
    const walls: { at: [number, number]; yaw: number; length: number }[] = [
      { at: [0, -halfZ], yaw: 0, length: halfX * 2 },
      { at: [0, halfZ], yaw: Math.PI, length: halfX * 2 },
      { at: [-halfX, 0], yaw: Math.PI / 2, length: halfZ * 2 },
      { at: [halfX, 0], yaw: -Math.PI / 2, length: halfZ * 2 },
    ];
    for (const w of walls) {
      const n: [number, number] = [Math.sin(w.yaw), Math.cos(w.yaw)];
      plaster.push(put(meterPlane(w.length, height - WAINSCOT), [w.at[0], WAINSCOT + (height - WAINSCOT) / 2, w.at[1]], w.yaw));
      boards.push(put(meterPlane(w.length, WAINSCOT), [w.at[0] + n[0] * 0.02, WAINSCOT / 2, w.at[1] + n[1] * 0.02], w.yaw));
      beams.push(put(meterBox(w.length, 0.06, 0.05), [w.at[0] + n[0] * 0.04, WAINSCOT, w.at[1] + n[1] * 0.04], w.yaw));
      beams.push(put(meterBox(w.length, 0.12, 0.04), [w.at[0] + n[0] * 0.04, 0.06, w.at[1] + n[1] * 0.04], w.yaw));
      beams.push(put(meterBox(w.length, 0.18, 0.1), [w.at[0] + n[0] * 0.05, height - 0.09, w.at[1] + n[1] * 0.05], w.yaw));
    }
    // Deckenbalken quer zum Raum.
    for (const z of [-2.6, -0.9, 0.8, 2.5]) beams.push(put(meterBox(halfX * 2, 0.22, 0.2), [0, height - 0.11, z]));
    // Fenster: Rahmen aus Balkenholz, Scheibe mit Nachthimmel.
    const glass: BufferGeometry[] = [];
    for (const w of WINDOWS) {
      const { at, yaw } = windowPose(w, 0.03);
      const frame = 0.08;
      const local = (x: number, y: number): Vec3 => [at[0] + Math.cos(yaw) * x, at[1] + y, at[2] - Math.sin(yaw) * x];
      beams.push(put(meterBox(w.width + frame * 2, frame, 0.08), local(0, w.height / 2 + frame / 2), yaw));
      beams.push(put(meterBox(w.width + frame * 2, frame * 1.5, 0.14), local(0, -w.height / 2 - frame * 0.75), yaw));
      beams.push(put(meterBox(frame, w.height, 0.08), local(-w.width / 2 - frame / 2, 0), yaw));
      beams.push(put(meterBox(frame, w.height, 0.08), local(w.width / 2 + frame / 2, 0), yaw));
      glass.push(put(new BoxGeometry(w.width, w.height, 0.01), windowPose(w, 0.005).at, yaw));
    }
    // Kamin: Pfeiler, Sturz bis zur Decke, Herdplatte; innen dunkel; Kaminsims aus Balkenholz.
    const f = FIREPLACE;
    const o = f.opening;
    const stone: BufferGeometry[] = [];
    const pillar = (f.width - o.width) / 2;
    const yaw = f.yaw;
    stone.push(put(meterBox(pillar, o.height, f.depth), inFireplace(-(o.width + pillar) / 2, o.height / 2, f.depth / 2), yaw));
    stone.push(put(meterBox(pillar, o.height, f.depth), inFireplace((o.width + pillar) / 2, o.height / 2, f.depth / 2), yaw));
    stone.push(put(meterBox(f.width, f.height - o.height, f.depth), inFireplace(0, o.height + (f.height - o.height) / 2, f.depth / 2), yaw));
    // Mauerwerk hinter der Öffnung und Boden der Feuerstelle.
    stone.push(put(meterBox(o.width, o.height, f.depth - o.depth), inFireplace(0, o.height / 2, (f.depth - o.depth) / 2), yaw));
    stone.push(put(meterBox(o.width, 0.04, o.depth), inFireplace(0, 0.02, f.depth - o.depth / 2), yaw));
    stone.push(put(meterBox(f.width + 0.2, 0.08, f.hearth + 0.2), inFireplace(0, 0.04, f.depth + f.hearth / 2 - 0.1), yaw));
    beams.push(put(meterBox(f.width + 0.25, 0.14, 0.24), inFireplace(0, o.height + 0.3, f.depth + 0.08), yaw));
    const soot = [put(new BoxGeometry(o.width, o.height, 0.02), inFireplace(0, o.height / 2, f.depth - o.depth), yaw)];
    soot.push(put(new BoxGeometry(o.width, 0.02, o.depth), inFireplace(0, o.height, f.depth - o.depth / 2), yaw));
    soot.push(put(new BoxGeometry(0.02, o.height, o.depth), inFireplace(-o.width / 2, o.height / 2, f.depth - o.depth / 2), yaw));
    soot.push(put(new BoxGeometry(0.02, o.height, o.depth), inFireplace(o.width / 2, o.height / 2, f.depth - o.depth / 2), yaw));
    const merge = (list: BufferGeometry[]) => {
      const merged = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
      list.forEach((g) => g.dispose());
      return merged;
    };
    const result = { floor: merge(floor), plaster: merge(plaster), boards: merge(boards), beams: merge(beams), stone: merge(stone), soot: merge(soot), glass: merge(glass) };
    // Zweite Texturkoordinate für den Lichtatlas (gebackenes Licht) auf Boden, Wänden, Verkleidung und Balken.
    for (const g of [result.floor, result.plaster, result.boards, result.beams]) addLightmapUV(g);
    return result;
  }, []);
  const materials = useMemo(
    () => ({
      floor: withLightmap(tileMaterial('dielen', 2.0, { color: '#c8a88a' })),
      plaster: withLightmap(tileMaterial('putz', 2.5, { color: '#e8d6bc' })),
      boards: withLightmap(tileMaterial('deckenbretter', 1.5, { color: '#b08a66' })),
      beams: withLightmap(tileMaterial('balken', 1.2, { color: '#a07a58' })),
      stone: tileMaterial('kaminstein', 1.6, { color: '#d8c8b4' }),
      soot: new MeshStandardMaterial({ color: '#060302', roughness: 1 }),
      glass: new MeshBasicMaterial({ map: nightTexture(), toneMapped: false }),
    }),
    [],
  );
  useEffect(
    () => () => {
      Object.values(parts).forEach((g) => g.dispose());
      materials.glass.map?.dispose();
      Object.values(materials).forEach((m) => m.dispose());
    },
    [parts, materials],
  );
  return (
    <group>
      <mesh geometry={parts.floor} material={materials.floor} receiveShadow />
      <mesh geometry={parts.plaster} material={materials.plaster} />
      <mesh geometry={parts.boards} material={materials.boards} />
      <mesh geometry={parts.beams} material={materials.beams} />
      <mesh geometry={parts.stone} material={materials.stone} />
      <mesh geometry={parts.soot} material={materials.soot} />
      <mesh geometry={parts.glass} material={materials.glass} />
    </group>
  );
}

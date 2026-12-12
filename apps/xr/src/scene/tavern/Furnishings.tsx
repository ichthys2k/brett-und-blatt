/**
 * Einrichtung der Taverne (T1, #908; #1498): Nebentische, Sessel, Spieleregal, Laternen und Bild aus
 * der Modell-Leitung (Poly Haven, CC0); Stühle, Tresen, Vorratsregal, Katze, Fässer und Leuchter sind
 * die eigenen Modelle der Wirtsstube aus dem Figurenkatalog (CC BY-SA 4.0). Alles als Instanzen;
 * nachgeladen (GLTF-Lader nicht im Hauptpaket).
 */
import { getFigureModel } from '@brett-und-blatt/tisch3d';
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, Color, Euler, Float32BufferAttribute, Matrix4, MeshStandardMaterial, Quaternion, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import ruebezahl from '../../../../../packages/ui/src/stammtisch/portraits/mst-ruebezahl.webp';
import { FURNISHINGS, GAME_TABLE, INN_DECOR, PICTURE, PORTRAIT, SIDE_TABLES, chairPosition, type Furnishing, type Vec3 } from '../../world';
import { ContactShadows, ModelInstances, type Placement } from './Instances';

/** Holzfarbe für die weiß lackierten Hocker (Farbe × Textur). */
const PAINT = '#9a7452';

/** Stuhlmodell schaut entlang +z; am Tisch soll es zur Tischmitte schauen. */
const facingTable = (angle: number) => angle + Math.PI;

function sideSeats(stools: boolean): Placement[] {
  return SIDE_TABLES.filter((t) => Boolean(t.stools) === stools).flatMap((t) => t.chairs.map((a) => ({ position: chairPosition(t, a), yaw: facingTable(a) })));
}

function byModel(model: string): Placement[] {
  return FURNISHINGS.filter((f) => f.model === model).map((f) => ({ position: f.position, yaw: f.yaw }));
}

const SHADOWS: { at: Vec3; half: [number, number]; yaw: number }[] = [
  ...SIDE_TABLES.map((t) => ({ at: t.center, half: [t.radius * 0.9, t.radius * 0.9] as [number, number], yaw: 0 })),
  ...SIDE_TABLES.flatMap((t) => t.chairs.map((a) => ({ at: chairPosition(t, a), half: [0.24, 0.26] as [number, number], yaw: a }))),
  ...FURNISHINGS.filter((f) => f.footprint).map((f) => ({ at: f.position, half: f.footprint!, yaw: f.yaw })),
  { at: GAME_TABLE.center, half: [0.55, 0.55], yaw: 0 },
];

/** Alles Feste im Schankraum (nicht in Mixed Reality). */
export default function Furnishings() {
  return (
    <group>
      <ModelInstances name="tisch-rund" items={SIDE_TABLES.map((t) => ({ position: [t.center[0], 0, t.center[2]], yaw: 0 }))} />
      <InnChairs items={sideSeats(false)} />
      <ModelInstances name="hocker-holz" items={sideSeats(true)} tint={PAINT} />
      {['sessel', 'regal', 'eimer', 'teller', 'schale'].map((m) => (
        <ModelInstances key={m} name={m} items={byModel(m)} />
      ))}
      <ShelfGames />
      <ModelInstances name="laterne" items={byModel('laterne')} glow />
      {catalogGroups([...FURNISHINGS, ...INN_DECOR]).map(({ key, url, first, items }) => (
        <ModelInstances key={key} url={url} fit={first.size} turn={first.turn} items={items} />
      ))}
      <ModelInstances name="bilderrahmen" items={[{ position: PICTURE, yaw: 0 }]} />
      <Portrait />
      <ContactShadows spots={SHADOWS} />
    </group>
  );
}

/** Rübezahl im Bilderrahmen (dasselbe Bild wie am Märchenstammtisch beim Poker), seitlich passend beschnitten. */
function Portrait() {
  const loaded = useLoader(TextureLoader, ruebezahl);
  const map = useMemo(() => {
    const t = loaded.clone();
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    const image = t.image as { width: number; height: number };
    const cut = Math.min(1, PORTRAIT.size[0] / PORTRAIT.size[1] / (image.width / image.height));
    t.repeat.set(cut, 1);
    t.offset.set((1 - cut) / 2, 0);
    return t;
  }, [loaded]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[PICTURE[0], PICTURE[1], PICTURE[2] + PORTRAIT.ahead]} name="Rübezahl">
      <planeGeometry args={[...PORTRAIT.size]} />
      <meshStandardMaterial map={map} roughness={0.8} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} />
    </mesh>
  );
}

/** Stühle am Spieltisch an den Winkeln der übrigen Plätze (im Tischsystem, dreht mit dem Tisch). */
export function GameChairs({ angles }: { angles: number[] }) {
  return <InnChairs items={angles.map((a) => ({ position: chairPosition(GAME_TABLE, a), yaw: facingTable(a) }))} />;
}

/** Wirtshausstühle mit Herzlehne; in der leichten Fassung, weil viele im Raum stehen. */
function InnChairs({ items }: { items: Placement[] }) {
  const spec = getFigureModel('wirtsstube.stuhl');
  return spec ? <ModelInstances url={spec.lod1Url ?? spec.url} fit={CHAIR_SIZE} items={items} /> : null;
}

const CHAIR_SIZE = { height: 0.95, width: 0.55 };

/** Katalogmodelle, je Modell und Größe zu einer Instanzgruppe zusammengefasst. */
function catalogGroups(list: Furnishing[]) {
  const groups = new Map<string, { key: string; url: string; first: Furnishing; items: Placement[] }>();
  for (const f of list) {
    const spec = f.model.includes('.') ? getFigureModel(f.model) : null;
    if (!spec) continue;
    const key = `${f.model}:${f.size?.height}:${f.size?.width}:${f.turn ?? 0}`;
    const group = groups.get(key) ?? { key, url: spec.url, first: f, items: [] };
    group.items.push({ position: f.position, yaw: f.yaw });
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Höhen der Regalböden im Modell „regal“ (aus dem Modell ausgelesen) und Farben der Schachteln (Stilbibel). */
const SHELF_LEVELS = [0.38, 0.65, 0.95, 1.26, 1.65];
const BOX_COLORS = ['#a32a1c', '#2f5d3a', '#e6b450', '#3a4f7a', '#7a3a5a', '#c9772f', '#efe3c8', '#5a3b22'];

/**
 * Spieleschachteln im Regal: stehende Schachteln wie Bücher und liegende Stapel, feste Abfolge
 * (kein Zufall), zu einem Körper mit Eckfarben zusammengefasst – ein Zeichenaufruf.
 */
function ShelfGames() {
  const shelf = FURNISHINGS.find((f) => f.model === 'regal');
  const geometry = useMemo(() => {
    if (!shelf) return null;
    const parts = [];
    const q = new Quaternion().setFromEuler(new Euler(0, shelf.yaw, 0));
    let n = 0;
    for (const [row, y] of SHELF_LEVELS.entries()) {
      let x = -0.6;
      while (x < 0.58) {
        n += 1;
        const pattern = (n * 7 + row * 3) % 10;
        const color = new Color(BOX_COLORS[(n * 5 + row) % BOX_COLORS.length]!);
        if (pattern < 2) {
          // Lücke
          x += 0.08;
          continue;
        }
        if (pattern === 9 && row < 4) {
          // liegender Stapel aus drei flachen Schachteln
          const w = 0.26;
          if (x + w > 0.6) break;
          for (let k = 0; k < 3; k += 1) {
            const c = new Color(BOX_COLORS[(n + k * 3) % BOX_COLORS.length]!);
            parts.push(box(w - k * 0.02, 0.05, 0.22, [x + w / 2, y + 0.025 + k * 0.05, 0.02], c));
          }
          x += w + 0.02;
          continue;
        }
        const w = 0.04 + (pattern % 3) * 0.015;
        const h = 0.16 + (pattern % 4) * 0.02;
        if (x + w > 0.6) break;
        parts.push(box(w, h, 0.2 + (pattern % 2) * 0.03, [x + w / 2, y + h / 2, 0.02], color));
        x += w + 0.004;
      }
    }
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    merged.applyMatrix4(new Matrix4().compose(new Vector3(...shelf.position), q, new Vector3(1, 1, 1)));
    return merged;
  }, [shelf]);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), []);
  useEffect(
    () => () => {
      geometry?.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  if (!geometry) return null;
  return <mesh geometry={geometry} material={material} />;
}

function box(w: number, h: number, d: number, at: Vec3, color: Color) {
  const g = new BoxGeometry(w, h, d).toNonIndexed();
  g.translate(...at);
  const colors = new Float32Array(g.attributes.position!.count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = color.r;
    colors[i + 1] = color.g;
    colors[i + 2] = color.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

/**
 * Wertige Bretter und Steine im 3D-Tisch (Pilot Mühle und Nicht ärgern!, #2498): gemaltes Holzbrett mit
 * Intarsien und gravierten Linien, gefaste Kanten, gedrechselte Steine, weiche Kontaktschatten und eine
 * Spiegelung nur auf diesen Materialien. Alles wird im Code erzeugt, ohne Bilddateien; die Kulisse drumherum
 * bleibt unberührt. Ein Spiel schaltet das über `PointsZone.finish` und `PieceLook.turned` ein.
 */
import type { PointsZone } from '@brett-und-blatt/engine';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, LatheGeometry, PMREMGenerator, SRGBColorSpace, Vector2, type BufferGeometry, type Texture, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOARD_TOP } from './layout';

/** Spiegelung eines neutralen Raums, einmal je Zeichner berechnet (lackiertes Holz wirkt sonst stumpf). */
const environments = new WeakMap<WebGLRenderer, Texture>();
function useGloss(): Texture {
  const gl = useThree((s) => s.gl);
  return useMemo(() => {
    let env = environments.get(gl);
    if (!env) {
      const pmrem = new PMREMGenerator(gl);
      env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
      environments.set(gl, env);
    }
    return env;
  }, [gl]);
}

/** Wiederholbarer Zufall, damit jedes Brett und jeder Stein bei jedem Laden gleich aussieht. */
function random(seed: number): () => number {
  let s = (seed % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const hash = (text: string): number => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7);

/** Holzmaserung: Grundton, viele feine gewellte Fasern, dazu auf Wunsch einige dunkle Adern. */
function grain(g: CanvasRenderingContext2D, size: number, rnd: () => number, base: string, dark: string, fibres: number, veins: number) {
  const px = size / 1024;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = dark;
  const fibre = (width: number, alpha: number, sway: number) => {
    const y = rnd() * size;
    const f = (0.006 + rnd() * 0.012) / px;
    const p = rnd() * 6;
    g.globalAlpha = alpha;
    g.lineWidth = width * px;
    g.beginPath();
    for (let x = 0; x <= size; x += size / 96) g.lineTo(x, y + Math.sin(x * f + p) * sway * px + Math.sin(x * f * 3.1) * px);
    g.stroke();
  };
  for (let i = 0; i < fibres; i++) fibre(0.3 + rnd() * rnd() * 4, 0.03 + rnd() * 0.1, 1 + rnd() * 5);
  for (let i = 0; i < veins; i++) fibre(0.5 + rnd() * 1.5, 0.4, 4 + rnd() * 6);
  g.globalAlpha = 1;
}

function canvasTexture(size: number, paint: (g: CanvasRenderingContext2D) => void): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  paint(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Auf Touch-Geräten die halbe Auflösung: spart Grafikspeicher auf Handys. */
const faceSize = () => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 1024 : 2048);

/** Die Oberseite eines Bretts: Maserung, Rand-Intarsien, gravierte Linien, Mulden bzw. eingelassene Felder. */
function paintFace(g: CanvasRenderingContext2D, size: number, zone: PointsZone, width: number, depth: number, round: boolean) {
  const X = (x: number) => (x / width + 0.5) * size;
  const Z = (z: number) => (z / depth + 0.5) * size;
  const L = (m: number) => (m / width) * size;
  const px = size / 2048;
  const circle = (x: number, y: number, r: number) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
  };
  grain(g, size, random(11), '#b89166', '#45260b', 340, 0);
  // Intarsienrand: dunkles Band, helle und dunkle Ader.
  for (const [inset, line, color] of [[0.045, 0.022, '#4a2a16'], [0.064, 0.004, '#f2d9ac'], [0.072, 0.003, '#4a2a16']] as const) {
    g.strokeStyle = color;
    g.lineWidth = size * line;
    if (round) {
      circle(size / 2, size / 2, size * (0.5 - inset));
      g.stroke();
    } else g.strokeRect(size * inset, size * inset, size * (1 - 2 * inset), size * (1 - 2 * inset));
  }
  const finish = zone.finish!;
  // Gravierte Linien: helle Unterkante, darüber die dunkle Rille.
  g.lineCap = 'round';
  g.lineWidth = L(0.0037);
  for (const [color, dy] of [['rgba(255,232,190,0.9)', 4 * px], ['#3b2112', 0]] as const) {
    g.strokeStyle = color;
    for (const [a, b] of zone.lines) {
      g.beginPath();
      g.moveTo(X(zone.points[a]![0]), Z(zone.points[a]![1]) + dy);
      g.lineTo(X(zone.points[b]![0]), Z(zone.points[b]![1]) + dy);
      g.stroke();
    }
  }
  // Farbige Höfe (Häuser) und die Laufbahn liegen unter den Feldern.
  for (const patch of finish.patches ?? []) {
    circle(X(patch.at[0]), Z(patch.at[1]), L(patch.radius));
    g.fillStyle = '#4a2a16';
    g.fill();
    circle(X(patch.at[0]), Z(patch.at[1]), L(patch.radius) - 8 * px);
    g.fillStyle = patch.color;
    g.globalAlpha = 0.8;
    g.fill();
    g.globalAlpha = 1;
    // Gedämpft, damit die Steine derselben Farbe davor stehen bleiben.
    g.fillStyle = 'rgba(30,14,4,0.55)';
    g.fill();
  }
  if (finish.track) {
    g.strokeStyle = 'rgba(74,42,22,0.55)';
    g.lineWidth = L(0.006);
    circle(X(0), Z(0), L(finish.track));
    g.stroke();
  }
  if (finish.rose) {
    // Kompassstern in der Mitte.
    g.globalAlpha = 0.75;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const r = size * (k % 2 ? 0.1 : 0.17);
      const at = (angle: number, radius: number): [number, number] => [size / 2 + Math.cos(angle) * radius, size / 2 + Math.sin(angle) * radius];
      g.fillStyle = k % 2 ? '#7a4a26' : '#4a2a16';
      g.beginPath();
      g.moveTo(size / 2, size / 2);
      g.lineTo(...at(a - 0.2, r * 0.4));
      g.lineTo(...at(a, r));
      g.lineTo(...at(a + 0.2, r * 0.4));
      g.fill();
    }
    g.globalAlpha = 1;
  }
  zone.points.forEach(([x, z], i) => {
    const spot = zone.spots?.[i];
    if (zone.spots && !spot) return;
    if (!spot) {
      // Mulde für den Stein.
      const r = L(0.008);
      circle(X(x), Z(z) + 3 * px, r + 4 * px);
      g.fillStyle = 'rgba(255,232,190,0.85)';
      g.fill();
      const shade = g.createRadialGradient(X(x), Z(z) + r * 0.35, r * 0.2, X(x), Z(z), r);
      shade.addColorStop(0, '#7a4a26');
      shade.addColorStop(1, '#2c180c');
      circle(X(x), Z(z), r);
      g.fillStyle = shade;
      g.fill();
      return;
    }
    // Eingelassenes Feld: dunkle Fassung, Farbe, angedeutete Vertiefung; Zielfelder (`ring`) nur als Reif.
    circle(X(x), Z(z), L(0.0125));
    g.fillStyle = '#4a2a16';
    g.fill();
    circle(X(x), Z(z), L(0.0105));
    g.fillStyle = spot.color;
    g.fill();
    circle(X(x), Z(z), L(spot.ring ? 0.0065 : 0.006));
    g.fillStyle = spot.ring ? '#c8a676' : 'rgba(60,30,10,0.28)';
    g.fill();
  });
}

let woodCache: { light: Texture | null; dark: Texture | null } | null = null;
function woods() {
  const make = (base: string, dark: string, seed: number) => canvasTexture(256, (g) => grain(g, 256, random(seed), base, dark, 110, 14));
  return (woodCache ??= { light: make('#f6e2b8', '#a8763c', 3), dark: make('#5c2e14', '#120602', 5) });
}

let blobTexture: CanvasTexture | null = null;
/** Weicher Kontaktschatten, leicht zur dem Licht abgewandten Seite versetzt. */
export function ContactShadow({ radius, y = 0.0006, opacity = 0.7 }: { radius: number; y?: number; opacity?: number }) {
  blobTexture ??= canvasTexture(128, (g) => {
    const shade = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    shade.addColorStop(0, 'rgba(0,0,0,1)');
    shade.addColorStop(0.55, 'rgba(0,0,0,0.6)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 128, 128);
  });
  return (
    <mesh position={[radius * 0.16, y, radius * 0.2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[radius * 2.7, radius * 2.7]} />
      <meshBasicMaterial map={blobTexture} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/** Das Brett eines Punktfelds mit `finish`: Körper mit gefaster Kante, bemalte Oberseite, Schatten darunter. */
export function FinishedBoard({ zone }: { zone: PointsZone }) {
  const round = zone.shape === 'round';
  const width = zone.plate[0];
  const depth = round ? width : zone.plate[1];
  // Die Zone ist bei jedem Zug ein neues Objekt: nur neu malen, wenn sich ihr Aussehen ändert.
  const version = JSON.stringify([zone.points, zone.lines, zone.spots, zone.finish, zone.plate, zone.shape]);
  const face = useMemo(() => canvasTexture(faceSize(), (g) => paintFace(g, g.canvas.width, zone, width, depth, round)), [version]);
  useEffect(() => () => face?.dispose(), [face]);
  const body = useMemo<BufferGeometry>(() => {
    if (!round) return new RoundedBoxGeometry(width + 0.03, BOARD_TOP - 0.0002, depth + 0.03, 3, 0.005);
    const r = width / 2 + 0.018;
    const h = (BOARD_TOP - 0.0002) / 2;
    const profile: [number, number][] = [[0, -h], [r - 0.004, -h], [r, -h / 2], [r, 0.003], [r - 0.004, h - 0.0004], [r - 0.012, h], [0, h]];
    return new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 72);
  }, [width, depth, round]);
  useEffect(() => () => body.dispose(), [body]);
  const env = useGloss();
  const wood = woods().dark;
  return (
    <group>
      <ContactShadow radius={width * 0.6} y={0.0004} opacity={0.6} />
      <mesh position={[0, (BOARD_TOP - 0.0002) / 2, 0]} geometry={body}>
        <meshStandardMaterial map={wood} color="#c8c8c8" roughness={0.35} envMap={env} envMapIntensity={0.3} />
      </mesh>
      <mesh position={[0, BOARD_TOP + 0.0002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        {round ? <circleGeometry args={[width / 2, 72]} /> : <planeGeometry args={[width, depth]} />}
        <meshStandardMaterial map={face} color={round ? '#ffffff' : '#d4d4d4'} emissiveMap={face} emissive={round ? '#1c1c1c' : '#000000'} bumpMap={face} bumpScale={0.6} roughness={0.5} envMap={env} envMapIntensity={0.12} />
      </mesh>
    </group>
  );
}

/** Umrisse (Radius, Höhe in m) eines flachen Steins und einer Kegelfigur, gebaut für ein Feld von 30 mm. */
const PROFILES: Record<'disc' | 'pawn', [number, number][]> = {
  disc: [[0, 0], [0.0108, 0], [0.012, 0.0012], [0.012, 0.0045], [0.0112, 0.0062], [0.0098, 0.0068], [0.009, 0.0056], [0.0078, 0.0054], [0.0068, 0.0068], [0.0045, 0.0062], [0.0035, 0.0054], [0.0022, 0.0066], [0, 0.007]],
  pawn: [[0, 0], [0.0092, 0], [0.0102, 0.0016], [0.0096, 0.0036], [0.0066, 0.0058], [0.0044, 0.012], [0.0034, 0.0178], [0.0058, 0.019], [0.0034, 0.0206], [0.0056, 0.0232], [0.0064, 0.0264], [0.0056, 0.0298], [0.0032, 0.0318], [0, 0.0324]],
};
const geometries = new Map<string, LatheGeometry>();

/**
 * Gedrechselter, lackierter Stein. `wood` wählt helles oder dunkles Holz, sonst lackiert in `color`.
 * `seed` (Kennung des Steins) dreht und verschiebt ihn um eine Spur, wie von Hand hingelegt.
 */
export function TurnedPiece({ profile, color, wood, size, glow, seed }: { profile: 'disc' | 'pawn'; color: string; wood: 'light' | 'dark' | null; size: number; glow: boolean; seed: string }) {
  let geometry = geometries.get(profile);
  if (!geometry) geometries.set(profile, (geometry = new LatheGeometry(PROFILES[profile].map(([x, y]) => new Vector2(x, y)), 36)));
  // Flache Steine füllen wie bisher rund 85 % der Feldgröße, Kegel passen mit 1,15 aufs Feld.
  const scale = profile === 'pawn' ? (size / 0.03) * 1.15 : (size * 0.43) / 0.012;
  const rnd = random(hash(seed));
  const turn = rnd() * Math.PI * 2;
  const shift: [number, number] = [(rnd() - 0.5) * 0.0012, (rnd() - 0.5) * 0.0012];
  const env = useGloss();
  const map = wood ? woods()[wood] : null;
  // Etwas satter als die Palette: Lack und warmes Kulissenlicht hellen die Spielerfarben sonst aus.
  const tone = useMemo(() => new Color(color).multiplyScalar(0.85), [color]);
  return (
    <group position={[shift[0], 0, shift[1]]}>
      <ContactShadow radius={0.012 * scale} />
      <mesh geometry={geometry} scale={scale} rotation={[0, turn, 0]}>
        <meshStandardMaterial key={map ? 'holz' : 'lack'} map={map} color={map ? '#ffffff' : tone} roughness={0.3} envMap={env} envMapIntensity={0.18} emissive={glow ? '#e6b450' : map ? '#000000' : tone} emissiveIntensity={glow ? 0.35 : 0.14} />
      </mesh>
    </group>
  );
}

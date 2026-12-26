/**
 * Wertige Bretter und Steine im 3D-Tisch (Pilot Mühle und Nicht ärgern!, #2498): gemaltes Holzbrett mit
 * Intarsien und gravierten Linien, gefaste Kanten, gedrechselte Steine, weiche Kontaktschatten und eine
 * Spiegelung nur auf diesen Materialien. Alles wird im Code erzeugt, ohne Bilddateien; die Kulisse drumherum
 * bleibt unberührt. Ein Spiel schaltet das über `PointsZone.finish` und `PieceLook.turned` ein.
 */
import type { GridZone, PointsZone, RackZone } from '@brett-und-blatt/engine';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, LatheGeometry, PMREMGenerator, SRGBColorSpace, Vector2, type BufferGeometry, type Texture, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOARD_TOP, RACK_BASE, gridCell, spotPosition } from './layout';

/** Spiegelung eines neutralen Raums, einmal je Zeichner berechnet (lackiertes Holz wirkt sonst stumpf). */
const environments = new WeakMap<WebGLRenderer, Texture>();
export function useGloss(): Texture {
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
export function random(seed: number): () => number {
  let s = (seed % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const hash = (text: string): number => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7);

/** Holzmaserung: Grundton, viele feine gewellte Fasern, dazu auf Wunsch einige dunkle Adern. */
export function grain(g: CanvasRenderingContext2D, size: number, rnd: () => number, base: string, dark: string, fibres: number, veins: number) {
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

export function canvasTexture(size: number, paint: (g: CanvasRenderingContext2D) => void): CanvasTexture | null {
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
export const faceSize = () => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 1024 : 2048);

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
  if (zone.shape !== 'hex') for (const [inset, line, color] of [[0.045, 0.022, '#4a2a16'], [0.064, 0.004, '#f2d9ac'], [0.072, 0.003, '#4a2a16']] as const) {
    g.strokeStyle = color;
    g.lineWidth = size * line;
    if (round) {
      circle(size / 2, size / 2, size * (0.5 - inset));
      g.stroke();
    } else g.strokeRect(size * inset, size * inset, size * (1 - 2 * inset), size * (1 - 2 * inset));
  }
  const finish = zone.finish!;
  if (finish.felt && zone.color) {
    // Bespielte Fläche in der Farbe des Spiels (Wiese, Acker), innerhalb des Intarsienrands.
    const felt = random(41);
    g.save();
    g.beginPath();
    if (round) g.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
    else g.rect(size * 0.08, size * 0.08, size * 0.84, size * 0.84);
    g.clip();
    g.fillStyle = zone.color;
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 30000; i++) {
      g.fillStyle = felt() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(230,255,210,0.08)';
      g.fillRect(felt() * size, felt() * size, 2 * px + felt() * 3 * px, 2 * px);
    }
    g.restore();
  }
  if (zone.shape === 'hex') {
    // Sechseckiger Rahmen statt des runden.
    g.strokeStyle = '#4a2a16';
    g.lineWidth = size * 0.012;
    g.beginPath();
    for (let k = 0; k <= 6; k++) {
      const a = (k * Math.PI) / 3;
      const r = size * 0.47;
      g.lineTo(size / 2 + Math.sin(a) * r, size / 2 + Math.cos(a) * r);
    }
    g.stroke();
  }
  if (zone.holes) {
    // Stern als helle Intarsie: zwei Dreiecke durch die sechs äußersten Mulden.
    const far = Math.max(...zone.points.map(([x, z]) => Math.hypot(x, z)));
    const tips = zone.points.filter(([x, z]) => Math.hypot(x, z) > far * 0.99).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    if (tips.length === 6)
      for (const corners of [[0, 2, 4], [1, 3, 5]]) {
        g.beginPath();
        for (const k of corners) g.lineTo(X(tips[k]![0] * 1.09), Z(tips[k]![1] * 1.09));
        g.closePath();
        g.fillStyle = 'rgba(245,218,170,0.3)';
        g.fill();
        g.strokeStyle = '#4a2a16';
        g.lineWidth = 6 * px;
        g.stroke();
      }
  }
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
      const r = L(zone.holes && zone.cell ? zone.cell * 0.34 : 0.008);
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

/** Oberseite eines Feldrasters: Holzintarsien (Schachbrettmuster), Filz oder gravierte Linien. */
function paintGrid(g: CanvasRenderingContext2D, size: number, zone: GridZone) {
  const [width, depth] = zone.plate;
  const X = (x: number) => (x / width + 0.5) * size;
  const Z = (z: number) => (z / depth + 0.5) * size;
  const L = (m: number) => (m / width) * size;
  const px = size / 2048;
  const field: [number, number] = [L(zone.cols * zone.cell), (zone.rows * zone.cell * size) / depth];
  const origin: [number, number] = [(size - field[0]) / 2, (size - field[1]) / 2];
  grain(g, size, random(11), '#b89166', '#45260b', 340, 0);
  if (zone.checkered) {
    // Jedes Feld ein eigener Ausschnitt, die dunklen Fasern quer wie bei eingelegten Brettern.
    const woodsFor = zone.checkered.map((color, odd) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 1024;
      grain(tile.getContext('2d')!, 1024, random(23 + odd), color, odd ? '#1e0e04' : '#7a5326', 220, odd ? 8 : 4);
      return tile;
    });
    const rnd = random(31);
    const side = L(zone.cell);
    for (let i = 0; i < zone.cols * zone.rows; i++) {
      const [x, z] = gridCell(zone.cols, zone.rows, zone.cell, i);
      const odd = ((i % zone.cols) + Math.floor(i / zone.cols)) % 2;
      g.save();
      g.translate(X(x), Z(z));
      g.rotate(odd ? Math.PI / 2 : 0);
      g.drawImage(woodsFor[odd]!, rnd() * 700, rnd() * 700, 300, 300, -side / 2, -side / 2, side, side);
      g.restore();
    }
  }
  // Lücken (Viererschach) als dunkler Rahmen, eingefärbte Felder lasiert, damit das Holz durchscheint.
  for (const i of zone.holes ?? []) {
    const [x, z] = gridCell(zone.cols, zone.rows, zone.cell, i);
    g.fillStyle = '#3f2412';
    g.fillRect(X(x) - L(zone.cell) / 2 - 1, Z(z) - L(zone.cell) / 2 - 1, L(zone.cell) + 2, L(zone.cell) + 2);
  }
  for (const [key, color] of Object.entries(zone.tints ?? {})) {
    const [x, z] = gridCell(zone.cols, zone.rows, zone.cell, Number(key));
    g.globalAlpha = 0.72;
    g.fillStyle = color;
    g.fillRect(X(x) - L(zone.cell) * 0.46, Z(z) - L(zone.cell) * 0.46, L(zone.cell) * 0.92, L(zone.cell) * 0.92);
    g.globalAlpha = 1;
  }
  if (zone.finish!.felt) {
    g.fillStyle = zone.color ?? '#2f5d3a';
    g.fillRect(origin[0], origin[1], field[0], field[1]);
    const rnd = random(41);
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(220,255,220,0.07)';
      g.fillRect(origin[0] + rnd() * field[0], origin[1] + rnd() * field[1], 2 * px + rnd() * 3 * px, 2 * px);
    }
  }
  if (zone.lines === 'points') {
    const first = gridCell(zone.cols, zone.rows, zone.cell, 0);
    g.strokeStyle = zone.lineColor ?? '#3b2112';
    g.lineWidth = L(Math.min(0.0018, zone.cell * 0.05));
    g.lineCap = 'square';
    g.beginPath();
    for (let i = 0; i < zone.cols; i++) {
      g.moveTo(X(first[0] + i * zone.cell), Z(first[1]));
      g.lineTo(X(first[0] + i * zone.cell), Z(-first[1]));
    }
    for (let i = 0; i < zone.rows; i++) {
      g.moveTo(X(first[0]), Z(first[1] + i * zone.cell));
      g.lineTo(X(-first[0]), Z(first[1] + i * zone.cell));
    }
    g.stroke();
    // Sternpunkte wie auf Go-Brettern.
    if (zone.cols >= 9 && zone.cols === zone.rows) {
      const edge = zone.cols >= 13 ? 3 : 2;
      const marks = [edge, (zone.cols - 1) / 2, zone.cols - 1 - edge];
      g.fillStyle = g.strokeStyle;
      for (const col of marks)
        for (const row of marks) {
          g.beginPath();
          g.arc(X(first[0] + col * zone.cell), Z(first[1] + row * zone.cell), L(zone.cell * 0.11), 0, Math.PI * 2);
          g.fill();
        }
    }
  } else if (zone.lines) {
    g.strokeStyle = zone.lineColor ?? '#2f1f12';
    const stroke = (i: number, vertical: boolean) => {
      g.lineWidth = L(zone.cell * (zone.blocks && i % zone.blocks === 0 ? 0.13 : 0.05));
      g.beginPath();
      if (vertical) {
        g.moveTo(origin[0] + (i * field[0]) / zone.cols, origin[1]);
        g.lineTo(origin[0] + (i * field[0]) / zone.cols, origin[1] + field[1]);
      } else {
        g.moveTo(origin[0], origin[1] + (i * field[1]) / zone.rows);
        g.lineTo(origin[0] + field[0], origin[1] + (i * field[1]) / zone.rows);
      }
      g.stroke();
    };
    for (let i = 0; i <= zone.cols; i++) stroke(i, true);
    for (let i = 0; i <= zone.rows; i++) stroke(i, false);
  }
  if (zone.checkered || zone.finish!.felt) {
    // Eingelegte Adern um das Spielfeld.
    for (const [grow, line, color] of [[3, 5, '#f2d9ac'], [11, 10, '#35190a']] as const) {
      g.strokeStyle = color;
      g.lineWidth = line * px;
      g.strokeRect(origin[0] - grow * px, origin[1] - grow * px, field[0] + 2 * grow * px, field[1] + 2 * grow * px);
    }
  }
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

/** Brettkörper mit gefaster Kante, bemalte Oberseite, Schatten darunter. */
function Slab({ width, depth, shape, face }: { width: number; depth: number; shape: 'rect' | 'round' | 'hex'; face: Texture | null }) {
  const body = useMemo<BufferGeometry>(() => {
    if (shape === 'rect') return new RoundedBoxGeometry(width + 0.03, BOARD_TOP - 0.0002, depth + 0.03, 3, 0.005);
    const r = width / 2 + (shape === 'hex' ? 0.008 : 0.018);
    const h = (BOARD_TOP - 0.0002) / 2;
    const profile: [number, number][] = [[0, -h], [r - 0.004, -h], [r, -h / 2], [r, 0.003], [r - 0.004, h - 0.0004], [r - 0.012, h], [0, h]];
    return new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), shape === 'hex' ? 6 : 72);
  }, [width, depth, shape]);
  useEffect(() => () => body.dispose(), [body]);
  const env = useGloss();
  const wood = woods().dark;
  const flat = shape !== 'rect';
  return (
    <group>
      <ContactShadow radius={width * 0.6} y={0.0004} opacity={0.6} />
      <mesh position={[0, (BOARD_TOP - 0.0002) / 2, 0]} geometry={body}>
        <meshStandardMaterial map={wood} color="#c8c8c8" roughness={0.35} envMap={env} envMapIntensity={0.3} flatShading={shape === 'hex'} />
      </mesh>
      <mesh position={[0, BOARD_TOP + 0.0002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        {shape === 'rect' ? <planeGeometry args={[width, depth]} /> : <circleGeometry args={[width / 2, shape === 'hex' ? 6 : 72, -Math.PI / 2]} />}
        <meshStandardMaterial map={face} color={flat ? '#ffffff' : '#d4d4d4'} emissiveMap={face} emissive={flat ? '#1c1c1c' : '#000000'} bumpMap={face} bumpScale={0.6} roughness={0.5} envMap={env} envMapIntensity={0.12} />
      </mesh>
    </group>
  );
}

/** Gemalte Oberseite; neu nur, wenn sich `version` ändert (die Zone ist bei jedem Zug ein neues Objekt). */
function useFace(version: string, paint: (g: CanvasRenderingContext2D, size: number) => void): Texture | null {
  const face = useMemo(() => canvasTexture(faceSize(), (g) => paint(g, g.canvas.width)), [version]);
  useEffect(() => () => face?.dispose(), [face]);
  return face;
}

/** Das Brett eines Punktfelds oder Feldrasters mit `finish`. */
export function FinishedBoard({ zone }: { zone: PointsZone | GridZone }) {
  const shape = zone.kind === 'points' ? (zone.shape ?? 'rect') : 'rect';
  const width = zone.plate[0];
  const depth = shape === 'rect' ? zone.plate[1] : width;
  const version =
    zone.kind === 'points'
      ? JSON.stringify([zone.points, zone.lines, zone.spots, zone.finish, zone.plate, zone.shape, zone.holes])
      : JSON.stringify([zone.cols, zone.rows, zone.cell, zone.plate, zone.lines, zone.checkered, zone.color, zone.lineColor, zone.finish, zone.holes, zone.tints, zone.blocks]);
  const face = useFace(version, (g, size) => (zone.kind === 'points' ? paintFace(g, size, zone, width, depth, shape !== 'rect') : paintGrid(g, size, zone)));
  return <Slab width={width} depth={depth} shape={shape} face={face} />;
}

/** Holzgestell mit gefassten Löchern (Vier in einer Reihe); die Scheiben liegen davor. */
export function FinishedRack({ zone }: { zone: RackZone }) {
  const width = zone.cols * zone.cell;
  const height = zone.rows * zone.cell;
  const geometries = useMemo(
    () => ({
      back: new RoundedBoxGeometry(width + 0.03, height + 0.03, 0.012, 3, 0.005),
      post: new RoundedBoxGeometry(0.026, height + 0.06, 0.03, 3, 0.008),
      base: new RoundedBoxGeometry(width + 0.11, 0.03, 0.11, 3, 0.008),
    }),
    [width, height],
  );
  useEffect(() => () => Object.values(geometries).forEach((g) => g.dispose()), [geometries]);
  const env = useGloss();
  const { dark, light } = woods();
  const wood = (map: Texture | null, color: string) => <meshStandardMaterial map={map} color={color} roughness={0.35} envMap={env} envMapIntensity={0.3} />;
  return (
    <group>
      <ContactShadow radius={width * 0.55} y={0.0022} opacity={0.5} />
      <mesh position={[0, RACK_BASE + height / 2, -0.012]} geometry={geometries.back}>
        {wood(light, '#a8845c')}
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 + 0.024), (height + 0.06) / 2, -0.004]} geometry={geometries.post}>
          {wood(dark, '#d0d0d0')}
        </mesh>
      ))}
      <mesh position={[0, 0.015, 0]} geometry={geometries.base}>
        {wood(dark, '#d0d0d0')}
      </mesh>
      {Array.from({ length: zone.cols * zone.rows }, (_, i) => {
        const p = spotPosition(zone, i);
        return (
          <group key={i} position={[p[0], p[1], -0.0055]}>
            <mesh>
              <circleGeometry args={[zone.cell * 0.42, 32]} />
              <meshStandardMaterial color="#160d07" roughness={0.9} />
            </mesh>
            <mesh>
              <torusGeometry args={[zone.cell * 0.43, zone.cell * 0.035, 8, 40]} />
              {wood(dark, '#ffffff')}
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Umrisse (Radius, Höhe in m) der Steine, jeweils für den Grundradius in `BASE`. */
const PROFILES = {
  disc: [[0, 0], [0.0108, 0], [0.012, 0.0012], [0.012, 0.0045], [0.0112, 0.0062], [0.0098, 0.0068], [0.009, 0.0056], [0.0078, 0.0054], [0.0068, 0.0068], [0.0045, 0.0062], [0.0035, 0.0054], [0.0022, 0.0066], [0, 0.007]],
  pawn: [[0, 0], [0.0092, 0], [0.0102, 0.0016], [0.0096, 0.0036], [0.0066, 0.0058], [0.0044, 0.012], [0.0034, 0.0178], [0.0058, 0.019], [0.0034, 0.0206], [0.0056, 0.0232], [0.0064, 0.0264], [0.0056, 0.0298], [0.0032, 0.0318], [0, 0.0324]],
  lens: [[0, 0], [0.005, 0.0003], [0.0092, 0.0015], [0.0116, 0.0033], [0.012, 0.0045], [0.0116, 0.0057], [0.0092, 0.0075], [0.005, 0.0087], [0, 0.009]],
  ball: Array.from({ length: 17 }, (_, i): [number, number] => [Math.sin((i * Math.PI) / 16) * 0.012, 0.012 - Math.cos((i * Math.PI) / 16) * 0.012]),
} satisfies Record<string, number[][]>;
const BASE: Record<keyof typeof PROFILES, number> = { disc: 0.012, pawn: 0.0102, lens: 0.012, ball: 0.012 };
const geometries = new Map<string, LatheGeometry>();

/**
 * Gedrechselter, polierter Stein mit Radius `radius`. `wood` wählt helles oder dunkles Holz, sonst lackiert in
 * `color`. `seed` (Kennung des Steins) dreht und verschiebt ihn um eine Spur, wie von Hand hingelegt.
 * `upright`: Scheibe im Gestell (Fläche nach vorn, um den Mittelpunkt, ohne Schatten).
 */
export function TurnedPiece({ profile, color, wood, radius, glow, seed, upright = false }: { profile: keyof typeof PROFILES; color: string; wood: 'light' | 'dark' | null; radius: number; glow: boolean; seed: string; upright?: boolean }) {
  let geometry = geometries.get(profile);
  if (!geometry) geometries.set(profile, (geometry = new LatheGeometry(PROFILES[profile].map(([x, y]) => new Vector2(x, y)), 36)));
  const scale = radius / BASE[profile];
  const rnd = random(hash(seed));
  const turn = rnd() * Math.PI * 2;
  const shift: [number, number] = upright ? [0, 0] : [(rnd() - 0.5) * 0.0012, (rnd() - 0.5) * 0.0012];
  const env = useGloss();
  const map = wood ? woods()[wood] : null;
  // Etwas satter als die Palette: Lack und warmes Kulissenlicht hellen die Spielerfarben sonst aus.
  const tone = useMemo(() => new Color(color).multiplyScalar(0.85), [color]);
  const material = (
    <meshStandardMaterial key={map ? 'holz' : 'lack'} map={map} color={map ? '#ffffff' : tone} roughness={profile === 'ball' ? 0.08 : 0.3} envMap={env} envMapIntensity={profile === 'ball' ? 0.5 : 0.18} emissive={glow ? '#e6b450' : map ? '#000000' : tone} emissiveIntensity={glow ? 0.35 : 0.14} />
  );
  if (upright) {
    return (
      <group rotation={[Math.PI / 2, turn, 0, 'XYZ']}>
        <mesh geometry={geometry} scale={scale} position={[0, -0.0035 * scale, 0]}>
          {material}
        </mesh>
      </group>
    );
  }
  return (
    <group position={[shift[0], 0, shift[1]]}>
      <ContactShadow radius={radius} />
      <mesh geometry={geometry} scale={scale} rotation={[0, turn, 0]}>
        {material}
      </mesh>
    </group>
  );
}

/**
 * Plättchen im Tisch-Baukasten (S3d, #966): quadratische Zahl- und Buchstabenplättchen, Sechsecke mit Landschaft
 * (Besitzer als farbiger Rand) und die Bank vor dem eigenen Platz. Lage-Rechnung rein (`benchSlot`).
 */
import type { TileObject } from '@brett-und-blatt/engine';
import { KenneyParts, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { CanvasTexture, SRGBColorSpace, type Group } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ContactShadow } from './boards';
import { MemoryCard } from './memoryCard';
import type { Vec3 } from './layout';
import { mathToPlain } from '@brett-und-blatt/engine';
import { Stoff } from './stoff';

const GOLD = '#e6b450';
export const BENCH_Z = 0.4;
export const BENCH_STEP = 0.09;
/** Dauer, in der ein Plättchen an seinen neuen Platz gleitet (s). */
const GLIDE_S = 0.35;
const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plättchen i von n in der Bank (Tischkoordinaten) und seine Neigung. */
export function benchSlot(i: number, n: number): { position: Vec3; rotation: Vec3 } {
  return { position: [(i - (n - 1) / 2) * BENCH_STEP, 0.07, BENCH_Z], rotation: [0.7, 0, 0] };
}

const textures = new Map<string, CanvasTexture>();

const slabs = new Map<string, RoundedBoxGeometry>();

/** Plättchen mit abgerundeten Kanten. */
function slab(width: number, height: number, depth: number): RoundedBoxGeometry {
  const key = `${width}:${height}:${depth}`;
  let geometry = slabs.get(key);
  if (!geometry) slabs.set(key, (geometry = new RoundedBoxGeometry(width, height, depth, 3, Math.min(width, height, depth) * 0.3)));
  return geometry;
}

/** Schimmer von oben links und feine Fase am Rand, damit ein Plättchen nicht wie Papier wirkt. */
function bevel(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sheen = ctx.createLinearGradient(0, 0, w * 0.6, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(50,25,0,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(3, h - 3);
  ctx.lineTo(3, 3);
  ctx.lineTo(w - 3, 3);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,20,0,0.3)';
  ctx.beginPath();
  ctx.moveTo(3, h - 3);
  ctx.lineTo(w - 3, h - 3);
  ctx.lineTo(w - 3, 3);
  ctx.stroke();
}

function labelTexture(label: string, background: string | null, color: string, points?: number): CanvasTexture {
  const key = `${label}|${background}|${color}|${points ?? ''}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 128, 128);
    bevel(ctx, 128, 128);
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Formeln aus Lernstoff als lesbarer Text (#1181); in eine Textur passt kein KaTeX.
  label = mathToPlain(label);
  const chars = [...label].length;
  ctx.font = `700 ${chars > 2 ? 40 : chars === 2 ? 62 : 84}px system-ui, "Noto Color Emoji", sans-serif`;
  ctx.fillText(label, 64, 70);
  if (points !== undefined) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText(String(points), 120, 118);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (textures.size > 300) {
    for (const old of textures.values()) old.dispose();
    textures.clear();
  }
  textures.set(key, texture);
  return texture;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
};

/** Dominostein: zwei Hälften mit Augen (bis 6), darüber nur die Zahl. Breite 2 : 1. */
function dominoTexture(a: number, b: number): CanvasTexture {
  const key = `domino:${a}:${b}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fbf5e6';
  ctx.fillRect(0, 0, 256, 128);
  bevel(ctx, 256, 128);
  ctx.fillStyle = '#7a6a55';
  ctx.fillRect(126, 14, 4, 100);
  // Messingstift in der Mitte wie bei echten Dominosteinen.
  ctx.fillStyle = '#b8903c';
  ctx.beginPath();
  ctx.arc(128, 64, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1510';
  [a, b].forEach((n, half) => {
    const pips = PIPS[n];
    if (pips)
      for (const [x, y] of pips) {
        ctx.beginPath();
        ctx.arc(half * 128 + x * 128, y * 128, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 64px system-ui, sans-serif';
      ctx.fillText(String(n), half * 128 + 64, 68);
    }
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

/** Anteil der Plättchenbreite im Raster, den das Modell ausfüllt; der Rest ist der Rand mit der Besitzerfarbe. */
export const MODEL_FILL = 0.93;
const PLATE_H = 0.006;

/** Kenney-Sechsecke sind 1 breit (Kante zu Kante); Rastermaß der Mitten ist `size`·√3/1,8 (Sechseck mit Umkreis `size`/1,8). */
export function modelTileScale(size: number): number {
  return ((size * Math.sqrt(3)) / 1.8) * MODEL_FILL;
}

/**
 * Modell-Plättchen: Grundplatte in Besitzer- oder Landfarbe (trägt Berührung, Leuchten und den Besitzerrand),
 * darauf die Kenney-Teile. Jedes Teil sitzt in einer eigenen Gruppe: `rotY` in 60°-Schritten (Kenney-Platzierungen
 * kennen nur rechte Winkel) und `offset` in Plättchenbreiten.
 */
function ModelTile({ tile, size, glow }: { tile: TileObject; size: number; glow: boolean }) {
  const scale = modelTileScale(size);
  const plateRadius = (size * Math.sqrt(3)) / 1.8 / Math.sqrt(3);
  const parts = useMemo(
    () =>
      (tile.model ?? []).map((p) => {
        const [ox, oy, oz] = p.offset ?? [0, 0, 0];
        return {
          key: `${p.kit}/${p.model}/${p.rotY ?? 0}/${ox},${oy},${oz}`,
          rotation: [0, ((p.rotY ?? 0) * Math.PI) / 180, 0] as Vec3,
          position: [ox * scale, PLATE_H + oy * scale, oz * scale] as Vec3,
          placements: [{ kit: p.kit, model: p.model, pos: [0, 0, 0], scale }] as KenneyPlacement[],
        };
      }),
    [tile.model, scale],
  );
  return (
    <>
      <mesh position={[0, PLATE_H / 2, 0]}>
        <cylinderGeometry args={[plateRadius, plateRadius, PLATE_H, 6]} />
        <Stoff color={glow ? GOLD : (tile.ring ?? tile.background)} roughness={0.7} />
      </mesh>
      {parts.map((p) => (
        <group key={p.key} position={p.position} rotation={p.rotation}>
          <KenneyParts placements={p.placements} castShadow receiveShadow />
        </group>
      ))}
    </>
  );
}

/** Ring unter einem Stein oder Plättchen: „Hier war der letzte Zug.“ */
export function LastMark({ size, y = 0.0008 }: { size: number; y?: number }) {
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[size * 0.5, size * 0.66, 32]} />
      <meshBasicMaterial color="#7fd1ff" transparent opacity={0.85} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

/**
 * Ein Plättchen, dessen Platz sich ändert, gleitet im flachen Bogen dorthin statt zu springen. Die Lage setzt
 * nur diese Bewegung, damit ein neues Zeichnen sie nicht überschreibt.
 */
function useGlide(target: Vec3) {
  const ref = useRef<Group>(null);
  const start = useRef<Vec3>(target).current;
  const from = useRef<Vec3>(target);
  const to = useRef<Vec3>(target);
  const k = useRef(1);
  useFrame((_, delta) => {
    const g = ref.current;
    if (!g) return;
    if (to.current[0] !== target[0] || to.current[1] !== target[1] || to.current[2] !== target[2]) {
      from.current = [g.position.x, g.position.y, g.position.z];
      to.current = target;
      k.current = reducedMotion() ? 1 : 0;
      if (k.current === 1) g.position.set(...target);
    }
    if (k.current >= 1) return;
    k.current = Math.min(1, k.current + Math.min(delta, 0.1) / GLIDE_S);
    const ease = 1 - Math.pow(1 - k.current, 3);
    const [a, b] = [from.current, to.current];
    g.position.set(a[0] + (b[0] - a[0]) * ease, a[1] + (b[1] - a[1]) * ease + Math.sin(ease * Math.PI) * 0.025, a[2] + (b[2] - a[2]) * ease);
  });
  return { ref, start };
}

/** Ein Plättchen flach in der Ebene; Unterkante bei y = 0. `size`: Kantenlänge bzw. Durchmesser. */
export function TileMesh(props: { tile: TileObject; size: number; position: Vec3; rotation?: Vec3; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  // Gestaltete Spielkarten (Memory) drehen sich und haben ihr eigenes Bild.
  return props.tile.shape === 'card' ? <MemoryCard {...props} /> : <FlatTile {...props} />;
}

function FlatTile({ tile, size, position, rotation, lit = false, selected = false, onPress, hover }: Parameters<typeof TileMesh>[0]) {
  const [on, setOn] = useState(false);
  const hex = tile.shape === 'hex';
  const domino = tile.shape === 'domino';
  const glow = lit || on || selected || tile.mark === 'win';
  const r = size / 2;
  const glide = useGlide(position);
  return (
    <group
      ref={glide.ref}
      position={glide.start}
      rotation={rotation}
      scale={on && onPress ? 1.08 : 1}
      onClick={
        onPress
          ? (e) => {
              e.stopPropagation();
              onPress();
            }
          : undefined
      }
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: tile.description ?? tile.label }}
    >
      {tile.mark === 'last' && <LastMark size={size} />}
      {!(hex && tile.model) && <ContactShadow radius={size * (domino ? 0.55 : hex ? 0.58 : 0.66)} opacity={0.45} />}
      {hex && tile.model ? (
        <ModelTile tile={tile} size={size} glow={glow} />
      ) : hex ? (
        <mesh position={[0, 0.006, 0]} rotation={[0, Math.PI / 6, 0]}>
          <cylinderGeometry args={[r, r, 0.012, 6]} />
          <Stoff color={glow ? GOLD : tile.background} roughness={0.8} />
        </mesh>
      ) : domino ? (
        <mesh position={[0, 0.006, 0]} geometry={slab(size * 0.96, 0.012, size * 0.48)}>
          <Stoff color={selected ? '#2f5d3a' : glow ? GOLD : '#fbf5e6'} roughness={0.5} />
        </mesh>
      ) : (
        <mesh position={[0, 0.006, 0]} geometry={slab(size * 0.92, 0.012, size * 0.92)}>
          <Stoff color={selected ? '#2f5d3a' : glow ? GOLD : tile.background} roughness={0.6} />
        </mesh>
      )}
      {!(hex && tile.model) && (
      <mesh position={[0, 0.0125, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={domino ? [size * 0.92, size * 0.46] : [size * 0.8, size * 0.8]} />
        <meshBasicMaterial map={domino && tile.halves ? dominoTexture(tile.halves[0], tile.halves[1]) : labelTexture(tile.label, hex ? null : tile.background, tile.color ?? '#1d1510', tile.points)} transparent={hex} toneMapped={false} />
      </mesh>
      )}
      {tile.ring && !(hex && tile.model) && (
        <mesh position={[0, 0.0128, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r * 0.78, r * 0.92, hex ? 6 : 4, 1, hex ? Math.PI / 6 : Math.PI / 4]} />
          <meshBasicMaterial color={tile.ring} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Bricht eine Schildzeile an Wortgrenzen um (etwa 34 Zeichen je Zeile). */
export function wrapSignLine(line: string, max = 34): string[] {
  const out: string[] = [];
  for (const word of line.split(' ')) {
    const last = out[out.length - 1];
    if (last !== undefined && [...last].length + 1 + [...word].length <= max) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** Schild mit Text (Frage, Wort, Hinweis): aufrechte Holztafel, Zeilen in gleicher Größe. */
export function SignMesh({ lines: raw, position, width = 0.5 }: { lines: readonly string[]; position: Vec3; width?: number }) {
  // Lange Zeilen werden umbrochen statt winzig geschrieben oder abgeschnitten.
  const lines = raw.flatMap((line) => wrapSignLine(mathToPlain(line)));
  const rows = Math.max(1, lines.length);
  // Rand über und unter dem Text, damit der Holzrahmen nichts verdeckt.
  const height = 0.048 + rows * 0.034;
  const texture = (() => {
    const key = `schild:${lines.join('\n')}`;
    const hit = textures.get(key);
    if (hit) return hit;
    const w = 512;
    const h = Math.round((w * height) / width);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    // Pergament mit dunkleren Rändern und feinen Fasern.
    ctx.fillStyle = '#f2e3bf';
    ctx.fillRect(0, 0, w, h);
    const age = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, w * 0.62);
    age.addColorStop(0, 'rgba(255,252,235,0.55)');
    age.addColorStop(1, 'rgba(150,100,40,0.3)');
    ctx.fillStyle = age;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(120,80,30,0.09)' : 'rgba(255,255,255,0.14)';
      ctx.fillRect((i * 97) % w, (i * 53) % h, 6, 1);
    }
    ctx.strokeStyle = 'rgba(122,82,32,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = '#2b1b0c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pad = (h * 0.018) / height;
    const rowH = (h - 2 * pad) / rows;
    const size = Math.min(44, Math.floor(rowH * 0.74));
    ctx.font = `600 ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    lines.forEach((line, i) => {
      let fit = size;
      while (ctx.measureText(line).width > w - 30 && fit > 14) {
        fit -= 2;
        ctx.font = `600 ${fit}px system-ui, "Noto Color Emoji", sans-serif`;
      }
      ctx.fillText(line, w / 2, pad + (i + 0.5) * rowH);
      ctx.font = `600 ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    });
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    if (textures.size > 300) {
    for (const old of textures.values()) old.dispose();
    textures.clear();
  }
    textures.set(key, t);
    return t;
  })();
  const frame = 0.012;
  return (
    <group position={[position[0], position[1], position[2]]}>
      <ContactShadow radius={width * 0.55} opacity={0.4} />
      {/* Zwei Standfüße */}
      {[-0.38, 0.38].map((x) => (
        <mesh key={x} position={[x * width, 0.012, -0.008]} geometry={slab(0.022, 0.024, 0.05)}>
          <Stoff color="#5a3720" roughness={0.45} />
        </mesh>
      ))}
      <group position={[0, 0.02 + height / 2, 0]} rotation={[-0.2, 0, 0]}>
        <mesh position={[0, 0, -0.007]} geometry={slab(width + 2 * frame, height + 2 * frame, 0.012)}>
          <Stoff color="#6b4226" roughness={0.4} />
        </mesh>
        <mesh>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
        {/* Messingnägel in den Ecken */}
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((y) => (
            <mesh key={`${x}${y}`} position={[x * (width / 2 + frame / 2), y * (height / 2 + frame / 2), -0.0006]}>
              <sphereGeometry args={[0.004, 10, 8]} />
              <Stoff color="#d8ac52" metalness={0.8} roughness={0.3} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

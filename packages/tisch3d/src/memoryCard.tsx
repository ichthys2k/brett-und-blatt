/**
 * Gestaltete Memory-Karte (`TileObject.shape === 'card'`): dicker Karton mit runden Ecken, gemaltes Motiv ganz
 * sichtbar mit Namen darunter, Rückseite in Weinrot mit Goldstern. Beim Auf- und Zudecken dreht sie sich.
 */
import { hasMath, mathToPlain, type TileObject } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { CanvasTexture, ExtrudeGeometry, Shape, SRGBColorSpace, type Group } from 'three';
import { ContactShadow } from './boards';
import { tableFormula, tableImage } from './images';
import type { Vec3 } from './layout';
import { drawMotif } from './motif';
import { Stoff } from './stoff';

const GOLD = '#e6b450';
const PX = 512;
const FLIP_S = 0.42;
/** Anteil der Karte am Rasterfeld und ihre Dicke (Anteil der Kantenlänge). */
export const CARD_FILL = 0.92;
const THICK = 0.055;
const CORNER = 0.08;

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const textures = new Map<string, CanvasTexture>();

function remember(key: string, texture: CanvasTexture): CanvasTexture {
  if (textures.size > 120) {
    for (const old of textures.values()) old.dispose();
    textures.clear();
  }
  textures.set(key, texture);
  return texture;
}

function makeTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function roundPath(ctx: CanvasRenderingContext2D, inset: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(inset, inset, PX - 2 * inset, PX - 2 * inset, radius);
}

/** Zeilen an Wortgrenzen, passend zur Breite. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= max) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** Größte Schrift, mit der der Text in höchstens `lines` Zeilen ins Feld passt. */
function fitText(ctx: CanvasRenderingContext2D, text: string, width: number, height: number, lines: number, start: number): { size: number; rows: string[] } {
  let size = start;
  for (;;) {
    // Die Emoji-Schrift zuletzt: Ihre Ziffern und Leerzeichen sind sehr breit.
    ctx.font = `700 ${size}px Georgia, "Noto Serif", serif, "Noto Color Emoji"`;
    const rows = wrap(ctx, text, width);
    if ((rows.length <= lines && rows.length * size * 1.12 <= height && rows.every((r) => ctx.measureText(r).width <= width)) || size <= 20) return { size, rows };
    size -= 4;
  }
}

function writeCentered(ctx: CanvasRenderingContext2D, text: string, cy: number, width: number, height: number, lines: number, start: number) {
  const { size, rows } = fitText(ctx, mathToPlain(text), width, height, lines, start);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  rows.forEach((row, i) => ctx.fillText(row, PX / 2, cy + (i - (rows.length - 1) / 2) * size * 1.12));
}

interface Front {
  label: string;
  image?: string;
  caption?: string;
  background: string;
  color: string;
  ring?: string;
}

function drawFront(canvas: HTMLCanvasElement, front: Front, onReady: () => void) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, PX, PX);
  roundPath(ctx, 0, PX * CORNER);
  ctx.fillStyle = front.background;
  ctx.fill();
  const age = ctx.createRadialGradient(PX / 2, PX * 0.42, PX * 0.2, PX / 2, PX / 2, PX * 0.72);
  age.addColorStop(0, 'rgba(255,255,250,0.5)');
  age.addColorStop(1, 'rgba(150,100,40,0.24)');
  ctx.fillStyle = age;
  ctx.fill();
  const motif = tableImage(front.image, onReady);
  const band = front.caption ? 84 : 0;
  if (motif) drawMotif(ctx, motif, { x: 24, y: 24, w: PX - 48, h: PX - 48 - band }, 26);
  ctx.fillStyle = front.color;
  if (front.caption) {
    // Solange das Bild fehlt, steht der Name groß in der Mitte.
    if (motif) writeCentered(ctx, front.caption, PX - 24 - band / 2 + 4, PX - 60, band - 8, 2, 50);
    else writeCentered(ctx, front.caption, PX / 2, PX - 80, PX - 160, 4, 76);
  } else if (!motif) {
    // Formeln setzt die App; bis sie da sind (oder ohne sie) steht die lesbare Schreibweise auf der Karte.
    const formula = hasMath(front.label) ? tableFormula(front.label, PX - 72, PX - 72, front.color, onReady) : null;
    if (formula) ctx.drawImage(formula, 36, 36);
    else writeCentered(ctx, front.label, PX / 2, PX - 80, PX - 140, 4, [...front.label].length <= 3 ? 250 : 130);
  }
  // Rahmen: außen dunkles Holz, innen feine Goldlinie; gewonnene Paare tragen die Farbe des Platzes.
  ctx.strokeStyle = front.ring ?? '#6b4a26';
  ctx.lineWidth = front.ring ? 30 : 10;
  roundPath(ctx, front.ring ? 15 : 5, PX * CORNER - 6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,145,60,0.85)';
  ctx.lineWidth = 3;
  roundPath(ctx, front.ring ? 34 : 15, PX * CORNER - 18);
  ctx.stroke();
}

function frontTexture(front: Front): CanvasTexture {
  const key = `vorn:${JSON.stringify(front)}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PX;
  const texture: CanvasTexture = makeTexture(canvas);
  const draw = () => {
    drawFront(canvas, front, () => {
      draw();
      texture.needsUpdate = true;
    });
  };
  draw();
  return remember(key, texture);
}

function backTexture(): CanvasTexture {
  const hit = textures.get('rücken');
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PX;
  const ctx = canvas.getContext('2d')!;
  roundPath(ctx, 0, PX * CORNER);
  const red = ctx.createRadialGradient(PX / 2, PX / 2, 40, PX / 2, PX / 2, PX * 0.72);
  red.addColorStop(0, '#9a2c22');
  red.addColorStop(1, '#561410');
  ctx.fillStyle = red;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Rautengitter
  ctx.strokeStyle = 'rgba(230,180,80,0.28)';
  ctx.lineWidth = 3;
  for (let i = -PX; i <= PX; i += 52) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + PX, PX);
    ctx.moveTo(i + PX, 0);
    ctx.lineTo(i, PX);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 12;
  roundPath(ctx, 24, PX * CORNER - 16);
  ctx.stroke();
  ctx.lineWidth = 3;
  roundPath(ctx, 44, PX * CORNER - 28);
  ctx.stroke();
  // Medaillon mit achtzackigem Stern
  const c = PX / 2;
  ctx.beginPath();
  ctx.arc(c, c, 118, 0, Math.PI * 2);
  ctx.fillStyle = '#4a100d';
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const r = i % 2 ? 40 : i % 4 ? 70 : 98;
    ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c, 20, 0, Math.PI * 2);
  ctx.fillStyle = '#fbf0cf';
  ctx.fill();
  return remember('rücken', makeTexture(canvas));
}

const bodies = new Map<number, ExtrudeGeometry>();

/** Kartonkörper mit runden Ecken, Unterseite bei y = 0. */
function body(edge: number): ExtrudeGeometry {
  const hit = bodies.get(edge);
  if (hit) return hit;
  const h = edge / 2;
  const r = edge * CORNER;
  const shape = new Shape();
  shape.moveTo(-h + r, -h);
  shape.lineTo(h - r, -h);
  shape.quadraticCurveTo(h, -h, h, -h + r);
  shape.lineTo(h, h - r);
  shape.quadraticCurveTo(h, h, h - r, h);
  shape.lineTo(-h + r, h);
  shape.quadraticCurveTo(-h, h, -h, h - r);
  shape.lineTo(-h, -h + r);
  shape.quadraticCurveTo(-h, -h, -h + r, -h);
  const geometry = new ExtrudeGeometry(shape, { depth: edge * THICK, bevelEnabled: false, curveSegments: 6 });
  geometry.rotateX(-Math.PI / 2);
  bodies.set(edge, geometry);
  return geometry;
}

export function MemoryCard({ tile, size, position, lit = false, selected = false, onPress, hover }: { tile: TileObject; size: number; position: Vec3; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const edge = size * CARD_FILL;
  const thick = edge * THICK;
  const down = Boolean(tile.down);
  // Beim Zudecken ist die Vorderseite nicht mehr in der Sicht: die zuletzt gesehene dreht sich weg.
  const seen = useRef<Front | null>(null);
  if (!down) seen.current = { label: tile.label, image: tile.image, caption: tile.caption, background: tile.background, color: tile.color ?? '#2b1b0c', ring: tile.ring };
  const front = useMemo(() => (seen.current ? frontTexture(seen.current) : backTexture()), [down, tile.label, tile.image, tile.caption, tile.ring, tile.background, tile.color]);
  const turn = useRef<Group>(null);
  const lift = useRef<Group>(null);
  const [startAngle] = useState(down ? Math.PI : 0);
  const won = useRef(Boolean(tile.ring));
  const hop = useRef(0);
  if (!won.current && tile.ring) {
    won.current = true;
    hop.current = 1;
  }
  useFrame((_, delta) => {
    const card = turn.current;
    const group = lift.current;
    if (!card || !group) return;
    const dt = Math.min(delta, 0.1);
    const target = down ? Math.PI : 0;
    const still = reducedMotion();
    const step = still ? Math.PI : (Math.PI * dt) / FLIP_S;
    const rest = target - card.rotation.z;
    card.rotation.z += Math.sign(rest) * Math.min(Math.abs(rest), step);
    hop.current = still ? 0 : Math.max(0, hop.current - dt / 0.6);
    group.position.y = Math.sin(card.rotation.z) * edge * 0.55 + Math.sin(hop.current * Math.PI) * edge * 0.3 + (on && onPress ? edge * 0.07 : 0);
  });
  const glow = on || selected || lit;
  return (
    <group
      position={position}
      scale={on && onPress ? 1.04 : 1}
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
      <ContactShadow radius={size * 0.66} opacity={0.4} />
      <group ref={lift}>
        {/* Dreht um die Mitte des Kartons. */}
        <group ref={turn} position={[0, thick / 2, 0]} rotation={[0, 0, startAngle]}>
          <mesh position={[0, -thick / 2, 0]} geometry={body(edge)}>
            <Stoff color={glow ? GOLD : '#e9dcbb'} roughness={0.8} />
          </mesh>
          <mesh position={[0, thick / 2 + 0.0002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[edge, edge]} />
            <meshBasicMaterial map={front} alphaTest={0.5} toneMapped={false} />
          </mesh>
          {/* Nach der halben Drehung um z liegt diese Fläche oben. */}
          <mesh position={[0, -thick / 2 - 0.0002, 0]} rotation={[Math.PI / 2, 0, Math.PI]}>
            <planeGeometry args={[edge, edge]} />
            <meshBasicMaterial map={backTexture()} alphaTest={0.5} color={glow ? '#ffe9b0' : '#ffffff'} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

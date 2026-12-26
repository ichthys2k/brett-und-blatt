/**
 * Karten im Tisch-Baukasten (S4, #967): Kartenbild, eigene Hand, offene und verdeckte Stapel, Reihen und
 * die Hände der anderen Plätze. Lage-Rechnung in `cardLayout` (rein, getestet in `test/cards.test.ts`).
 * Bild und Rückseite wie in der VR-App (Weinrot mit Goldrahmen).
 */
import type { CardFace, TableSpec, Zone } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { CanvasTexture, SRGBColorSpace, TextureLoader, Vector2, type Group, type Texture } from 'three';
import { useSurfaceMaps } from './kulissen/bausteine/platten';
import type { Vec3 } from './layout';
import { benchSlot } from './tiles';
import { mathToPlain } from '@brett-und-blatt/engine';

export const CARD_W = 0.064;
export const CARD_H = 0.096;
const GOLD = '#e6b450';

const faceCache = new Map<string, CanvasTexture>();

/** Gemalte Kartenseite (Vorder- oder Rückseite); gleiche Bilder teilen sich eine Textur. */
const keyOf = (face: CardFace | null) => (face ? JSON.stringify(face) : 'rücken');
const imageCache = new Map<string, string>();

/** Das Bild einer Karte bzw. ihres Rückens als Canvas. */
function cardCanvas(face: CardFace | null): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const round = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };
  if (!face) {
    ctx.fillStyle = '#7a1f1a';
    round(0, 0, 256, 384, 22);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 8;
    round(14, 14, 228, 356, 16);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230, 180, 80, 0.35)';
    ctx.lineWidth = 3;
    for (let i = -400; i < 400; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 384, 384);
      ctx.moveTo(i + 384, 0);
      ctx.lineTo(i, 384);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = face.background;
    round(0, 0, 256, 384, 22);
    ctx.fill();
    ctx.strokeStyle = '#3f2a18';
    ctx.lineWidth = 4;
    round(3, 3, 250, 378, 20);
    ctx.stroke();
    ctx.fillStyle = face.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 54px system-ui, "Noto Color Emoji", sans-serif';
    ctx.fillText(mathToPlain(face.corner), 18, 16);
    // Unten rechts dasselbe auf dem Kopf, wie bei echten Karten (nicht, wenn dort Text steht).
    if (!face.caption && !face.text) {
      ctx.save();
      ctx.translate(256, 384);
      ctx.rotate(Math.PI);
      ctx.fillText(mathToPlain(face.corner), 18, 16);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 120;
    ctx.font = `700 ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    // Formeln aus Lernstoff als lesbarer Text (#1181)
    const center = mathToPlain(face.center);
    while (ctx.measureText(center).width > 220 && size > 40) {
      size -= 6;
      ctx.font = `700 ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    }
    ctx.fillText(center, 128, 190);
    if (face.caption || face.text) {
      const wrap = (text: string, font: string, max: number, lines: number): string[] => {
        ctx.font = font;
        const out: string[] = [];
        let line = '';
        for (const word of text.split(/\s+/)) {
          const next = line ? `${line} ${word}` : word;
          if (ctx.measureText(next).width > max && line) {
            out.push(line);
            line = word;
          } else line = next;
        }
        if (line) out.push(line);
        return out.slice(0, lines);
      };
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let y = 262;
      if (face.caption) {
        for (const l of wrap(mathToPlain(face.caption), '800 26px system-ui, sans-serif', 226, 2)) {
          ctx.font = '800 26px system-ui, sans-serif';
          ctx.fillText(l, 128, y);
          y += 28;
        }
      }
      if (face.text) {
        for (const l of wrap(mathToPlain(face.text), '500 20px system-ui, sans-serif', 228, 3)) {
          ctx.font = '500 20px system-ui, sans-serif';
          ctx.fillText(l, 128, y + 2);
          y += 22;
        }
      }
    }
  }
  return canvas;
}

/** Dasselbe Bild für Flächen außerhalb der 3D-Szene (2D-Hand unter dem Tisch). */
export function cardImage(face: CardFace | null): string {
  const key = keyOf(face);
  let url = imageCache.get(key);
  if (!url) {
    if (imageCache.size > 200) imageCache.clear();
    url = cardCanvas(face).toDataURL();
    imageCache.set(key, url);
  }
  return url;
}

export function cardTexture(face: CardFace | null): CanvasTexture {
  const key = keyOf(face);
  const hit = faceCache.get(key);
  if (hit) return hit;
  const texture = new CanvasTexture(cardCanvas(face));
  texture.colorSpace = SRGBColorSpace;
  if (faceCache.size > 200) {
    // Grafikspeicher freigeben; eine noch sichtbare Textur lädt three.js beim nächsten Bild neu hoch.
    for (const old of faceCache.values()) old.dispose();
    faceCache.clear();
  }
  faceCache.set(key, texture);
  return texture;
}

let backMaps: { normalMap: Texture; normalScale: Vector2 } | null = null;

/**
 * Leinenstruktur und geprägter Goldrahmen des Kartenrückens als Normalenkarte (MaterialCraft, #1559). Die
 * Farben bleiben die gezeichneten; Vorderseiten bleiben glatt und damit gleich gut lesbar.
 */
export function cardBackMaps(): { normalMap: Texture; normalScale: Vector2 } | null {
  if (typeof document === 'undefined') return null;
  backMaps ??= { normalMap: new TextureLoader().load(new URL('./texturen/karte-normal.webp', import.meta.url).href), normalScale: new Vector2(0.7, 0.7) };
  backMaps.normalMap.anisotropy = 8;
  return backMaps;
}

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Eine Karte: Vorderseite oben (bzw. zum Betrachter), Rückseite auf der anderen Seite. */
export function CardMesh({ face, position, rotation, lit = false, selected = false, onPress, hover }: { face: CardFace | null; position: Vec3; rotation?: Vec3; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const lift = selected ? 0.012 : on && onPress ? 0.006 : 0;
  const group = useRef<Group>(null);
  const size = selected ? 1.12 : on && onPress ? 1.08 : 1;
  const target: Vec3 = [position[0], position[1] + lift, position[2]];
  // Die Karte federt ihrem Platz hinterher; beim ersten Bild liegt sie schon dort.
  const [start] = useState(target);
  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const k = reducedMotion() ? 1 : 1 - Math.exp(-18 * Math.min(delta, 0.1));
    g.position.x += (target[0] - g.position.x) * k;
    g.position.y += (target[1] - g.position.y) * k;
    g.position.z += (target[2] - g.position.z) * k;
    g.scale.setScalar(g.scale.x + (size - g.scale.x) * k);
  });
  return (
    <group ref={group} position={start} rotation={rotation}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={
          onPress
            ? (e) => {
                e.stopPropagation();
                onPress();
              }
            : undefined
        }
        onPointerOver={
          onPress
            ? (e) => {
                e.stopPropagation();
                setOn(true);
                hover?.();
              }
            : undefined
        }
        onPointerOut={onPress ? () => setOn(false) : undefined}
      >
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshStandardMaterial map={cardTexture(face)} roughness={0.6} emissive={lit || selected ? GOLD : '#000000'} emissiveIntensity={selected ? 0.35 : lit ? (on ? 0.3 : 0.15) : 0} />
      </mesh>
      {/* Rückseite; leuchtet mit, wenn man die Karte von hinten antippen soll (aus fremder Hand ziehen). */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, -0.0005, 0]}
        onClick={
          onPress
            ? (e) => {
                e.stopPropagation();
                onPress();
              }
            : undefined
        }
        onPointerOver={
          onPress
            ? (e) => {
                e.stopPropagation();
                setOn(true);
                hover?.();
              }
            : undefined
        }
        onPointerOut={onPress ? () => setOn(false) : undefined}
      >
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshStandardMaterial {...cardBackMaps()} map={cardTexture(null)} roughness={0.55} emissive={lit || selected ? GOLD : '#000000'} emissiveIntensity={selected ? 0.35 : lit ? (on ? 0.45 : 0.25) : 0} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Lage

/** Abstand der Hände vom Tischmittelpunkt (m). */
export const HAND_RADIUS = 0.44;

/** Winkel eines Platzes um die Tischmitte, vom eigenen Platz aus (0 = vorn, +z). */
export function seatAngle(seat: number, me: number | null, count: number): number {
  if (count <= 0) return 0;
  const base = me ?? 0;
  return (((seat - base + count) % count) * 2 * Math.PI) / count;
}

/** Fächer: Karte i von n, Lage und Drehung um die Hochachse bzw. Neigung (eigene Hand vorn). */
export function fanSlot(i: number, n: number): { position: Vec3; rotation: Vec3 } {
  const spread = Math.min(CARD_W * 0.78, 0.5 / Math.max(1, n));
  const x = (i - (n - 1) / 2) * spread;
  const curve = Math.abs(x) * 0.12;
  return { position: [x, 0.03 + i * 0.0008, HAND_RADIUS - curve], rotation: [0.9, 0, 0] };
}

/**
 * Hand eines anderen Platzes: Karte i von n im Rahmen dieses Platzes (vor dem Drehen um `seatAngle`).
 * Wie der eigene Fächer, nur enger; man sieht von der Tischmitte aus die Rückseiten.
 */
export function seatHandSlot(i: number, n: number): { position: Vec3; rotation: Vec3 } {
  const spread = Math.min(CARD_W * 0.55, 0.3 / Math.max(1, n));
  return { position: [(i - (n - 1) / 2) * spread, 0.05 + i * 0.0006, HAND_RADIUS], rotation: [0.9, 0, 0] };
}

/** Punkt im Rahmen eines Platzes in Tischkoordinaten (Drehung um die Hochachse). */
export function aroundTable(p: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}

/** Karte i einer offenen Reihe ab `at`. */
export const rowSlot = (at: [number, number], i: number): Vec3 => [at[0] + i * (CARD_W + 0.008), 0.002, at[1]];

/** Knopf i von n ohne feste Lage: in einer Reihe vor dem eigenen Platz, zwischen Mitte und Hand. */
export function buttonSlot(i: number, n: number): Vec3 {
  // Bis vier Knöpfe in einer Reihe; mehr (Würfelblock: 13 Kategorien, Mäxle: 21 Ansagen) zu dritt je Reihe, die
  // weiteren näher zu einem. Der Abstand passt zur größten Knopfbreite (0,2 m).
  const cols = n <= 4 ? n : 3;
  const row = Math.floor(i / cols);
  const inRow = Math.min(cols, n - row * cols);
  return [((i % cols) - (inRow - 1) / 2) * (n <= 4 ? 0.12 : 0.21), 0.05, 0.27 + row * 0.05];
}

/** Zahl der Karten einer Hand bzw. Reihe (Objekte in der Zone). */
export const cardsIn = (spec: TableSpec, zoneId: string): number => spec.objects.filter((o) => o.spot.zone === zoneId).length;

/** Lage einer Stelle in einer Kartenzone (Tischkoordinaten), oder `null`, wenn die Zone keine Kartenzone ist. */
export function cardSpotPosition(zone: Zone, at: number, spec: TableSpec): Vec3 | null {
  switch (zone.kind) {
    case 'hand':
      return fanSlot(at, cardsIn(spec, zone.id)).position;
    case 'pile':
    case 'stock':
      return [zone.at[0], 0.004 + Math.min(zone.count, 40) * 0.0004, zone.at[1]];
    case 'row':
      return rowSlot(zone.at, at);
    case 'seat-hand':
      return aroundTable(seatHandSlot(at, zone.count).position, seatAngle(zone.seat, spec.seating?.me ?? null, spec.seating?.count ?? 1));
    case 'bench':
      return benchSlot(at, zone.count).position;
    case 'trick': {
      const o = spec.objects.find((x) => x.spot.zone === zone.id && x.spot.at === at);
      const from = o && o.kind === 'card' ? (o.from ?? 0) : 0;
      return trickSlot(spec, from, at);
    }
    case 'chips':
      return chipsSpot(zone.seat, spec);
    case 'buttons': {
      const b = zone.buttons[at];
      return b ? (b.at ?? buttonSlot(at, zone.buttons.length)) : null;
    }
    default:
      return null;
  }
}

/** Karte im Stich: vor dem Platz, der sie gespielt hat, nahe der Mitte; mehrere Karten eines Platzes leicht versetzt. */
export function trickSlot(spec: TableSpec, from: number, at: number): Vec3 {
  const angle = seatAngle(from, spec.seating?.me ?? null, spec.seating?.count ?? 1);
  const sameSeatBefore = spec.objects.filter((o) => o.kind === 'card' && o.from === from && o.spot.zone === 'stich' && o.spot.at < at).length;
  const p = aroundTable([sameSeatBefore * 0.02, 0.003 + at * 0.0008, 0.12], angle);
  return p;
}

/** Lage eines Markenstapels: vor dem Platz (zwischen Hand und Mitte) bzw. in der Mitte für den Pot. */
export function chipsSpot(seat: number | null, spec: TableSpec): Vec3 {
  if (seat === null) return [-0.12, 0, 0.08];
  return aroundTable([0.16, 0, 0.28], seatAngle(seat, spec.seating?.me ?? null, spec.seating?.count ?? 1));
}

/** Zahl der Marken im Stapel (gezeichnet höchstens 12): wächst mit dem Betrag, ohne Geldbild. */
export const chipCount = (amount: number): number => (amount <= 0 ? 0 : Math.min(12, Math.max(1, Math.round(Math.log2(amount + 1)))));

const WOOD = ['#8a5a32', '#b07a45', '#6b4728'];

/** Ein Stapel Holzmarken. */
export function ChipStack({ position, amount }: { position: Vec3; amount: number }) {
  const n = chipCount(amount);
  const wood = useSurfaceMaps('ahorn');
  return (
    <group position={position}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[0, 0.003 + i * 0.0055, 0]}>
          <cylinderGeometry args={[0.017, 0.017, 0.005, 20]} />
          <meshStandardMaterial {...wood} color={WOOD[i % WOOD.length]} roughness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

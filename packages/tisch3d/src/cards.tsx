/**
 * Karten im Tisch-Baukasten (S4, #967): Kartenbild, eigene Hand, offene und verdeckte Stapel, Reihen und
 * die Hände der anderen Plätze. Lage-Rechnung in `cardLayout` (rein, getestet in `test/cards.test.ts`).
 * Bild und Rückseite wie in der VR-App (Weinrot mit Goldrahmen).
 */
import type { CardFace, TableSpec, Zone } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { CanvasTexture, SRGBColorSpace, TextureLoader, Vector2, type Group, type Texture } from 'three';
import { tableImage } from './images';
import { drawMotif } from './motif';
import { useSurfaceMaps } from './kulissen/bausteine/platten';
import type { Vec3 } from './layout';
import { benchSlot } from './tiles';
import { mathToPlain } from '@brett-und-blatt/engine';
import { Stoff } from './stoff';

export const CARD_W = 0.064;
export const CARD_H = 0.096;
const GOLD = '#e6b450';

const faceCache = new Map<string, CanvasTexture>();

/** Gemalte Kartenseite (Vorder- oder Rückseite); gleiche Bilder teilen sich eine Textur. */
const keyOf = (face: CardFace | null) => (face ? JSON.stringify(face) : 'rücken');
const imageCache = new Map<string, string>();

/** Plätze der Zeichen je Augenzahl (x, y in der 256×384-Karte). */
const PIPS: Record<string, readonly (readonly [number, number])[]> = (() => {
  const [l, c, r] = [78, 128, 178];
  const pair = (y: number): [number, number][] => [[l, y], [r, y]];
  return {
    '2': [[c, 98], [c, 286]],
    '3': [[c, 98], [c, 192], [c, 286]],
    '4': [...pair(98), ...pair(286)],
    '5': [...pair(98), [c, 192], ...pair(286)],
    '6': [...pair(98), ...pair(192), ...pair(286)],
    '7': [...pair(98), [c, 145], ...pair(192), ...pair(286)],
    '8': [...pair(98), [c, 145], ...pair(192), [c, 239], ...pair(286)],
    '9': [...pair(90), ...pair(158), [c, 192], ...pair(226), ...pair(294)],
    '10': [...pair(90), [c, 124], ...pair(158), ...pair(226), [c, 260], ...pair(294)],
  };
})();

/** Zeichnet die Mitte einer Karte des französischen Blatts; `false` bei anderen Karten. */
function drawSuitFace(ctx: CanvasRenderingContext2D, center: string, color: string): boolean {
  const match = /^(10|[2-9]|[ABDK])([♣♦♥♠])$/.exec(center);
  if (!match) return false;
  const [, rank, sign] = match as unknown as [string, string, string];
  const glyph = (text: string, x: number, y: number, px: number, flip = false) => {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.rotate(Math.PI);
    ctx.font = `700 ${px}px system-ui, serif`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const pips = PIPS[rank];
  if (pips) {
    for (const [x, y] of pips) glyph(sign, x, y, pips.length > 6 ? 48 : 58, y > 195);
  } else if (rank === 'A') {
    glyph(sign, 128, 196, 150);
  } else {
    ctx.save();
    ctx.fillStyle = 'rgba(214,170,70,0.2)';
    ctx.fillRect(56, 80, 144, 224);
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 5;
    ctx.strokeRect(56, 80, 144, 224);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(66, 90, 124, 204);
    ctx.restore();
    glyph(sign, 128, 124, 44);
    glyph(rank, 128, 196, 104);
    glyph(sign, 128, 266, 44, true);
  }
  return true;
}

/** Quartettkarte: Kopf mit Nummer und Gruppe, das ganze Motiv, Name und alle Werte. Doppelte Auflösung, damit die Werte scharf bleiben. */
function drawStatCard(canvas: HTMLCanvasElement, face: CardFace, onReady?: () => void): HTMLCanvasElement {
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };
  /** Text in die Breite einpassen: erst kleiner, notfalls gestaucht. */
  const text = (value: string, x: number, y: number, max: number, px: number, weight: number) => {
    const plain = mathToPlain(value);
    let size = px;
    ctx.font = `${weight} ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    while (ctx.measureText(plain).width > max && size > px * 0.7) {
      size -= 2;
      ctx.font = `${weight} ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    }
    ctx.fillText(plain, x, y, max);
  };
  ctx.fillStyle = face.color;
  box(0, 0, 512, 768, 40);
  ctx.fill();
  ctx.fillStyle = face.background;
  box(12, 12, 488, 744, 30);
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = face.color;
  box(12, 12, 488, 72, 28);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  text(face.corner, 34, 50, 100, 50, 800);
  ctx.textAlign = 'right';
  text(face.header ?? '', 478, 50, 320, 36, 600);
  ctx.textAlign = 'center';
  const picture = { x: 24, y: 94, w: 464, h: 348 };
  const motif = tableImage(face.image, onReady);
  if (motif) drawMotif(ctx, motif, picture, 18);
  else {
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    box(picture.x, picture.y, picture.w, picture.h, 18);
    ctx.fill();
    ctx.fillStyle = face.color;
    ctx.font = '700 200px system-ui, "Noto Color Emoji", sans-serif';
    ctx.fillText(mathToPlain(face.center), 256, 272);
  }
  ctx.fillStyle = '#1d1510';
  text(face.caption ?? '', 256, 476, 456, 44, 800);
  const stats = face.stats ?? [];
  const row = Math.min(52, 240 / Math.max(1, stats.length));
  stats.forEach((stat, i) => {
    const y = 508 + i * row;
    ctx.fillStyle = stat.chosen ? '#ffd45e' : i % 2 ? 'rgba(0,0,0,0)' : 'rgba(70,40,10,0.07)';
    box(24, y, 464, row - 3, 10);
    ctx.fill();
    ctx.fillStyle = stat.chosen ? '#1d1510' : '#5a4a3a';
    ctx.textAlign = 'left';
    text(stat.label, 38, y + row / 2, 240, 30, 600);
    ctx.fillStyle = '#1d1510';
    ctx.textAlign = 'right';
    text(stat.value, 476, y + row / 2, 190, 32, 800);
  });
  return canvas;
}

/** Das Bild einer Karte bzw. ihres Rückens als Canvas. */
function cardCanvas(face: CardFace | null, target?: HTMLCanvasElement, onReady?: () => void): HTMLCanvasElement {
  const canvas = target ?? document.createElement('canvas');
  if (face?.stats) return drawStatCard(canvas, face, onReady);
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
    // Leichter Schimmer wie auf gestrichenem Karton.
    const sheen = ctx.createLinearGradient(0, 0, 256, 384);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(60,30,0,0.13)');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.strokeStyle = '#3f2a18';
    ctx.lineWidth = 4;
    round(3, 3, 250, 378, 20);
    ctx.stroke();
    // Feine Zierlinie innen in der Kartenfarbe.
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = face.color;
    ctx.lineWidth = 2;
    round(11, 11, 234, 362, 14);
    ctx.stroke();
    ctx.restore();
    const motif = tableImage(face.image, onReady);
    if (motif) {
      drawMotif(ctx, motif, { x: 14, y: 14, w: 228, h: face.caption || face.text ? 240 : 356 });
    }
    ctx.fillStyle = face.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 54px system-ui, "Noto Color Emoji", sans-serif';
    if (!motif) ctx.fillText(mathToPlain(face.corner), 18, 16);
    // Unten rechts dasselbe auf dem Kopf, wie bei echten Karten (nicht, wenn dort Text steht).
    if (!motif && !face.caption && !face.text) {
      ctx.save();
      ctx.translate(256, 384);
      ctx.rotate(Math.PI);
      ctx.fillText(mathToPlain(face.corner), 18, 16);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Französisches Blatt: Augenkarten mit Zeichen wie beim echten Deck, Bilder und Ass im Rahmen.
    if (!motif && !face.caption && !face.text && drawSuitFace(ctx, face.center, face.color)) return canvas;
    let size = 120;
    ctx.font = `700 ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    // Formeln aus Lernstoff als lesbarer Text (#1181)
    const center = mathToPlain(face.center);
    while (ctx.measureText(center).width > 220 && size > 40) {
      size -= 6;
      ctx.font = `700 ${size}px system-ui, "Noto Color Emoji", sans-serif`;
    }
    if (!motif) ctx.fillText(center, 128, 190);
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
export function cardImage(face: CardFace | null, onReady?: () => void): string {
  const key = keyOf(face);
  let url = imageCache.get(key);
  if (!url) {
    if (imageCache.size > 200) imageCache.clear();
    const waits = Boolean(face?.image) && !tableImage(face?.image, onReady);
    url = cardCanvas(face).toDataURL();
    // Ohne Motiv noch nicht merken: Beim nächsten Aufruf ist es vielleicht da.
    if (!waits) imageCache.set(key, url);
  }
  return url;
}

/** `cardImage` für React: zeichnet neu, sobald das Motiv geladen ist. */
export function useCardImage(face: CardFace | null): string {
  const [, setLoaded] = useState(0);
  const key = keyOf(face);
  const url = cardImage(face);
  useEffect(() => {
    if (face?.image) tableImage(face.image, () => setLoaded((n) => n + 1));
    // Nur bei anderer Karte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return url;
}

export function cardTexture(face: CardFace | null): CanvasTexture {
  const key = keyOf(face);
  const hit = faceCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  const texture: CanvasTexture = new CanvasTexture(
    cardCanvas(face, canvas, () => {
      cardCanvas(face, canvas);
      texture.needsUpdate = true;
    }),
  );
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

let shadow: CanvasTexture | null = null;

/** Weicher, rechteckiger Schatten unter einer liegenden Karte. */
function shadowTexture(): CanvasTexture {
  if (shadow) return shadow;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const g = canvas.getContext('2d')!;
  // Der Schatten des verschobenen Rechtecks ist weich, das Rechteck selbst liegt außerhalb.
  g.shadowColor = 'rgba(0,0,0,1)';
  g.shadowBlur = 10;
  g.shadowOffsetX = 100;
  g.fillRect(-88, 12, 40, 72);
  shadow = new CanvasTexture(canvas);
  return shadow;
}

let edge: CanvasTexture | null = null;

/** Schnittkante eines Kartenstapels: feine Streifen. */
export function deckEdgeTexture(): CanvasTexture | null {
  if (edge || typeof document === 'undefined') return edge;
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#f4ecd8';
  g.fillRect(0, 0, 4, 64);
  g.fillStyle = 'rgba(90,60,30,0.45)';
  for (let y = 1; y < 64; y += 4) g.fillRect(0, y, 4, 1);
  edge = new CanvasTexture(canvas);
  edge.colorSpace = SRGBColorSpace;
  return edge;
}

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const drawTextures = new Map<string, CanvasTexture>();

/** Weicher goldener Schein unter einem Stapel. */
function glowTexture(): CanvasTexture {
  const hit = drawTextures.get('schein');
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 20, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,214,90,1)');
  g.addColorStop(0.65, 'rgba(255,205,80,0.75)');
  g.addColorStop(1, 'rgba(255,200,70,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  drawTextures.set('schein', t);
  return t;
}

/** Schildchen „Ziehen“: golden, wenn man ziehen darf, sonst gedeckt. */
function drawLabelTexture(text: string, active: boolean): CanvasTexture {
  const key = `${text}:${active}`;
  const hit = drawTextures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 88;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = active ? '#ffd45e' : '#2b1b0c';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 80, 40);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = active ? '#5a3720' : '#c9a15a';
  ctx.stroke();
  ctx.fillStyle = active ? '#24140a' : '#f4e6c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${text.length > 7 ? 40 : 48}px system-ui, sans-serif`;
  ctx.fillText(text, 128, 47);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  drawTextures.set(key, t);
  return t;
}

/** Kennzeichnet den Nachziehstapel: Schild davor, Schein darunter, solange man ziehen darf. */
export function DrawMark({ at, label, active, onPress }: { at: readonly [number, number]; label: string; active: boolean; onPress?: () => void }) {
  return (
    <group position={[at[0], 0, at[1]]} userData={{ label }}>
      {active && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0012, 0]} raycast={() => null}>
          <planeGeometry args={[CARD_W * 2.3, CARD_H * 1.9]} />
          <meshBasicMaterial map={glowTexture()} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        // Nah am vorderen Tischrand steht das Schild hinter dem Stapel, sonst fiele es aus dem Bild.
        position={[0, at[1] > 0.12 ? 0.03 : 0.004, at[1] > 0.12 ? -CARD_H / 2 - 0.034 : CARD_H / 2 + 0.038]}
        onClick={
          onPress
            ? (e) => {
                e.stopPropagation();
                onPress();
              }
            : undefined
        }
      >
        <planeGeometry args={[0.135, 0.046]} />
        <meshBasicMaterial map={drawLabelTexture(label, active)} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Eine Karte: Vorderseite oben (bzw. zum Betrachter), Rückseite auf der anderen Seite. */
export function CardMesh({ face, position, rotation, lit = false, selected = false, scale = 1, onPress, hover }: { scale?: number; face: CardFace | null; position: Vec3; rotation?: Vec3; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const lift = selected ? 0.012 : on && onPress ? 0.006 : 0;
  const group = useRef<Group>(null);
  const size = scale * (selected ? 1.12 : on && onPress ? 1.08 : 1);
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
    <group ref={group} position={start} rotation={rotation} scale={scale}>
      {!rotation?.[0] && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.003, -0.0009, 0.004]} raycast={() => null}>
          <planeGeometry args={[CARD_W * 1.22, CARD_H * 1.16]} />
          <meshBasicMaterial map={shadowTexture()} transparent depthWrite={false} opacity={0.6} />
        </mesh>
      )}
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
        <Stoff map={cardTexture(face)} alphaTest={0.5} roughness={0.5} emissive={lit || selected ? GOLD : '#000000'} emissiveIntensity={selected ? 0.35 : lit ? (on ? 0.3 : 0.15) : 0} />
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
        <Stoff {...cardBackMaps()} map={cardTexture(null)} alphaTest={0.5} roughness={0.45} emissive={lit || selected ? GOLD : '#000000'} emissiveIntensity={selected ? 0.35 : lit ? (on ? 0.45 : 0.25) : 0} />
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
export const rowSlot = (at: [number, number], i: number, scale = 1): Vec3 => [at[0] + i * (CARD_W + 0.008) * scale, 0.002, at[1]];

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
      return rowSlot(zone.at, at, zone.scale);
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
          <Stoff {...wood} color={WOOD[i % WOOD.length]} roughness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

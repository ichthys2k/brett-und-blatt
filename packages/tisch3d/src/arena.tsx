/**
 * Kampftisch im Tisch-Baukasten (S8, #971, Plan Abschnitt 4): Sockel je Seite, Tiere als Figuren
 * darauf (Bild als aufrechter Aufsteller, Angriff und Leben als Schildchen), Helden als Wappenschilde,
 * Mana als Kristalle. Lage-Rechnung rein (`arenaSlot`, `heroSpot`, `manaSpot`), getestet in
 * `test/arena.test.ts`. Keine Regeln: Was angreifen darf, sagt die Auswahl der Tischbeschreibung.
 */
import type { ArenaZone, FigureObject, HeroZone, ManaZone, TableSpec } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { CanvasTexture, DoubleSide, SRGBColorSpace, type Mesh, type MeshBasicMaterial } from 'three';
import { aroundTable, seatAngle } from './cards';
import { tableImage } from './images';
import type { Vec3 } from './layout';
import { Stoff } from './stoff';

const GOLD = '#e6b450';
/** Abstand der Sockel (m) und Abstand der Sockelreihe von der Mitte. */
export const SLOT_STEP = 0.085;
export const ARENA_Z = 0.1;
/** Held und Mana zwischen Sockelreihe und Hand. */
export const HERO_Z = 0.27;
export const MANA_X = 0.26;

const angleOf = (seat: number, spec: TableSpec) => seatAngle(seat, spec.seating?.me ?? null, spec.seating?.count ?? 2);

/** Sockel i einer Reihe (Tischkoordinaten, Oberkante des Sockels). Vom eigenen Platz aus links nach rechts. */
export function arenaSlot(zone: ArenaZone, i: number, spec: TableSpec): Vec3 {
  return aroundTable([(i - (zone.slots - 1) / 2) * SLOT_STEP, 0.012, ARENA_Z], angleOf(zone.seat, spec));
}

export function heroSpot(zone: HeroZone, spec: TableSpec): Vec3 {
  return aroundTable([0, 0, HERO_Z], angleOf(zone.seat, spec));
}

export function manaSpot(zone: ManaZone, spec: TableSpec): Vec3 {
  return aroundTable([MANA_X, 0, HERO_Z], angleOf(zone.seat, spec));
}

// --- Bilder ------------------------------------------------------------------

const textures = new Map<string, CanvasTexture>();

/** Großes Bild (Emoji) auf durchsichtigem Grund für Aufsteller und Schilde. */
function emojiTexture(emoji: string): CanvasTexture {
  const key = `bild:${emoji}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '200px system-ui, "Noto Color Emoji", sans-serif';
  ctx.fillText(emoji, 128, 140);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

/** Rundes Zahlschild (Angriff gelb, Leben rot; beschädigt mit dunklerer Zahl). */
function statTexture(value: number, color: string, hurt = false): CanvasTexture {
  const key = `zahl:${value}:${color}:${hurt}`;
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a1a0e';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.fillStyle = hurt ? '#ffd2c8' : '#fffaf0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${value >= 10 ? 62 : 76}px system-ui, sans-serif`;
  ctx.fillText(String(value), 64, 70);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (textures.size > 300) {
    for (const old of textures.values()) old.dispose();
    textures.clear();
  }
  textures.set(key, texture);
  return texture;
}

function Stat({ value, color, position, hurt }: { value: number; color: string; position: Vec3; hurt?: boolean }) {
  return (
    <mesh position={position}>
      <planeGeometry args={[0.026, 0.026]} />
      <meshBasicMaterial map={statTexture(value, color, hurt)} transparent toneMapped={false} side={DoubleSide} />
    </mesh>
  );
}

/** Wie lange eine Schadenszahl aufsteigt (ms). */
const POP_MS = 1100;

/**
 * Schadenszahl („-3“ rot) bzw. Heilung („+2“ grün), die über der Figur aufsteigt und verblasst, sobald
 * sich das Leben ändert. Rein aus dem Vergleich mit dem letzten Wert – die Regeln liefern nichts dazu.
 */
function ChangePop({ health, y }: { health: number; y: number }) {
  const last = useRef(health);
  const born = useRef(-1);
  const [delta, setDelta] = useState(0);
  const mesh = useRef<Mesh>(null);
  useEffect(() => {
    if (health !== last.current) {
      setDelta(health - last.current);
      born.current = performance.now();
    }
    last.current = health;
  }, [health]);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const k = born.current < 0 ? 1 : (performance.now() - born.current) / POP_MS;
    m.visible = k < 1 && delta !== 0;
    if (!m.visible) return;
    m.position.y = y + k * 0.05;
    (m.material as MeshBasicMaterial).opacity = 1 - k * k;
  });
  if (delta === 0) return null;
  return (
    <mesh ref={mesh} position={[0, y, 0.04]} visible={false}>
      <planeGeometry args={[0.04, 0.04]} />
      <meshBasicMaterial map={statTexture(Math.abs(delta), delta < 0 ? '#c0281f' : '#2f9e44')} transparent depthWrite={false} toneMapped={false} side={DoubleSide} />
    </mesh>
  );
}

/** Zeichnet ein Bild formatfüllend in ein Feld (wie `object-fit: cover`). */
function cover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  const iw = image.naturalWidth || image.width || 1;
  const ih = image.naturalHeight || image.height || 1;
  const scale = Math.max(w / iw, h / ih);
  ctx.drawImage(image, x + (w - iw * scale) / 2, y + (h - ih * scale) / 2, iw * scale, ih * scale);
}

/** Das geladene Bild zu einem Schlüssel; lädt es noch, wird neu gezeichnet, sobald es da ist. */
function useTableImage(key: string | undefined): HTMLImageElement | null {
  const [, setLoaded] = useState(0);
  return tableImage(key, () => setLoaded((n) => n + 1));
}

const figureCards = new Map<string, CanvasTexture>();

/** Die Karte eines Tiers: Holzrahmen, gemaltes Bild, Namensband, oben links die Kosten. */
function figureCardTexture(figure: FigureObject, image: HTMLImageElement): CanvasTexture {
  const key = `${figure.image}|${figure.name}|${figure.cost ?? ''}|${figure.traits?.includes('building') ? 'bau' : ''}`;
  const hit = figureCards.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;
  const building = figure.traits?.includes('building');
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };
  const frame = ctx.createLinearGradient(0, 0, 0, 360);
  frame.addColorStop(0, building ? '#a7b0bb' : '#c99a5b');
  frame.addColorStop(1, building ? '#555c66' : '#6a4526');
  ctx.fillStyle = frame;
  box(0, 0, 256, 360, building ? 10 : 26);
  ctx.fill();
  ctx.save();
  box(12, 12, 232, 336, building ? 6 : 18);
  ctx.clip();
  ctx.fillStyle = '#f3e4c2';
  ctx.fillRect(12, 12, 232, 336);
  cover(ctx, image, 12, 12, 232, 268);
  ctx.fillStyle = '#3e2714';
  ctx.fillRect(12, 280, 232, 68);
  ctx.fillStyle = '#c99a5b';
  ctx.fillRect(12, 276, 232, 5);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff7e4';
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText(figure.name, 128, 308, 216);
  if (figure.cost !== undefined) {
    ctx.fillStyle = '#2a6fd6';
    ctx.beginPath();
    ctx.arc(36, 36, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillText(String(figure.cost), 36, 39);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (figureCards.size > 120) {
    for (const old of figureCards.values()) old.dispose();
    figureCards.clear();
  }
  figureCards.set(key, texture);
  return texture;
}

const medallions = new Map<string, CanvasTexture>();

/** Porträt im Sechseck für das Wappenschild. */
function medallionTexture(key: string, image: HTMLImageElement): CanvasTexture {
  const hit = medallions.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();
  cover(ctx, image, 6, 6, 244, 244);
  ctx.restore();
  ctx.strokeStyle = '#7a4f26';
  ctx.lineWidth = 10;
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  medallions.set(key, texture);
  return texture;
}

const mats = new Map<string, CanvasTexture>();
/** Breite und Tiefe der Spielmatte (m): Sockelreihen, Helden und Stapel liegen darauf. */
export const MAT_W = 0.86;
export const MAT_D = 0.64;

/** Gemalte Spielmatte mit Holzrand unter dem Kampftisch. */
export function Playmat({ image: key }: { image: string }) {
  const image = useTableImage(key);
  if (!image) return null;
  let texture = mats.get(key);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = 1032;
    canvas.height = 768;
    const ctx = canvas.getContext('2d')!;
    ctx.beginPath();
    ctx.roundRect(0, 0, 1032, 768, 46);
    ctx.fillStyle = '#5b3a1e';
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(18, 18, 996, 732, 32);
    ctx.clip();
    cover(ctx, image, 18, 18, 996, 732);
    ctx.restore();
    ctx.strokeStyle = '#e6b450';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(18, 18, 996, 732, 32);
    ctx.stroke();
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    mats.set(key, texture);
  }
  return (
    <mesh position={[0, 0.0012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[MAT_W, MAT_D]} />
      {/* Deckend statt durchsichtig: sonst malt die Matte beim Sortieren über die hinteren Mulden. */}
      <meshBasicMaterial map={texture} alphaTest={0.5} toneMapped={false} />
    </mesh>
  );
}

// --- Bausteine ---------------------------------------------------------------

/** Ein freier oder belegter Platz: flache Mulde mit Messingring, die auf der Matte kaum aufträgt; leuchtet als Ziel. */
export function Socket({ position, lit = false }: { position: Vec3; lit?: boolean }) {
  return (
    <group position={[position[0], position[1], position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh position={[0, 0, -0.009]}>
        <circleGeometry args={[0.035, 36]} />
        <meshBasicMaterial color={lit ? GOLD : '#14080a'} transparent opacity={lit ? 0.45 : 0.28} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.0085]}>
        <ringGeometry args={[0.033, lit ? 0.04 : 0.036, 36]} />
        <meshBasicMaterial color={GOLD} transparent opacity={lit ? 0.95 : 0.45} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** So lange (ms) muss man drücken, so weit (px) darf der Zeiger dabei wandern. */
const HOLD_MS = 450;
const HOLD_TOLERANCE = 8;

/** Langes Drücken und Rechtsklick (ohne Ziehen, das dreht den Blick) auf eine Figur öffnen die Großansicht. */
function useHoldInspect(onInspect: (() => void) | undefined) {
  const opened = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  return {
    used: () => opened.current,
    down: (e: { nativeEvent: PointerEvent }) => {
      opened.current = false;
      stop.current?.();
      if (!onInspect) return;
      const start = e.nativeEvent;
      if (start.button !== 0) return;
      const end = () => {
        window.clearTimeout(timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
      };
      const move = (m: PointerEvent) => {
        if (Math.hypot(m.clientX - start.clientX, m.clientY - start.clientY) > HOLD_TOLERANCE) end();
      };
      const timer = window.setTimeout(() => {
        end();
        opened.current = true;
        onInspect();
      }, HOLD_MS);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      stop.current = end;
    },
    menu: (e: { stopPropagation: () => void; delta: number }) => {
      if (!onInspect || e.delta > HOLD_TOLERANCE) return;
      e.stopPropagation();
      stop.current?.();
      onInspect();
    },
  };
}

/**
 * Tier auf dem Sockel: aufrechter Aufsteller mit Bild, Angriff links, Leben rechts. `facing` dreht ihn zum
 * Besitzer hin (Rücken zur Tischmitte wäre falsch – man soll beide Seiten sehen: Aufsteller schauen nach außen).
 * Fähigkeiten sichtbar: Schild davor (Spott), Blase, halb durchsichtig (getarnt), Eis, Zzz (schläft).
 */
export function FigureMesh({ figure, position, facing, lit = false, selected = false, onPress, hover, onInspect }: { figure: FigureObject; position: Vec3; facing: number; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void; /** Groß ansehen: lange drücken, Rechtsklick, oder Antippen, wenn die Figur nichts tun kann. */ onInspect?: () => void }) {
  const [on, setOn] = useState(false);
  const traits = new Set(figure.traits ?? []);
  const opacity = traits.has('stealth') ? 0.45 : 1;
  const lift = selected ? 0.025 : 0;
  const image = useTableImage(figure.image);
  const inspect = useHoldInspect(onInspect);
  return (
    <group
      position={[position[0], position[1] + lift, position[2]]}
      rotation={[0, facing, 0]}
      scale={on && onPress ? 1.08 : 1}
      onClick={
        onPress || onInspect
          ? (e) => {
              e.stopPropagation();
              // Nach dem langen Drücken wählt das Loslassen nichts aus.
              if (inspect.used()) return;
              if (onPress) onPress();
              else onInspect?.();
            }
          : undefined
      }
      onPointerDown={inspect.down}
      onContextMenu={inspect.menu}
      onPointerOver={(e) => {
        if (!onPress) return;
        e.stopPropagation();
        setOn(true);
        hover?.();
      }}
      onPointerOut={() => setOn(false)}
      userData={{ label: figure.name }}
    >
      {/* Leuchtring: kann angreifen bzw. ist Ziel */}
      {(lit || selected) && (
        <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.036, 0.046, 32]} />
          <meshBasicMaterial color={selected ? '#7fd18b' : GOLD} transparent opacity={0.95} toneMapped={false} />
        </mesh>
      )}
      {image ? (
        <mesh position={[0, 0.052, 0]} rotation={[-0.22, 0, 0]}>
          <planeGeometry args={[0.07, 0.0985]} />
          <meshBasicMaterial map={figureCardTexture(figure, image)} transparent opacity={opacity} toneMapped={false} side={DoubleSide} alphaTest={0.05} />
        </mesh>
      ) : (
        <mesh position={[0, 0.042, 0]}>
          <planeGeometry args={[0.07, 0.07]} />
          <meshBasicMaterial map={emojiTexture(figure.emoji)} transparent opacity={opacity} toneMapped={false} side={DoubleSide} alphaTest={0.05} />
        </mesh>
      )}
      {/* Trefferfläche, damit man nicht genau das Bild treffen muss */}
      <mesh position={[0, 0.04, 0]} visible={false}>
        <boxGeometry args={[0.07, 0.08, 0.05]} />
      </mesh>
      <ChangePop health={figure.health} y={0.12} />
      <Stat value={figure.attack} color="#c9900f" position={[-0.03, 0.012, 0.03]} />
      <Stat value={figure.health} color="#b3261e" position={[0.03, 0.012, 0.03]} hurt={figure.health < figure.maxHealth} />
      {traits.has('taunt') && (
        <mesh position={[0, 0.03, 0.035]}>
          <circleGeometry args={[0.022, 6]} />
          <Stoff color="#9aa3ad" metalness={0.6} roughness={0.35} side={DoubleSide} transparent opacity={0.85} />
        </mesh>
      )}
      {traits.has('bubble') && (
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.05, 20, 16]} />
          <meshBasicMaterial color="#9fd8ff" transparent opacity={0.22} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {traits.has('frozen') && (
        <mesh position={[0, 0.04, -0.002]}>
          <planeGeometry args={[0.075, 0.078]} />
          <meshBasicMaterial color="#bfe8ff" transparent opacity={0.35} depthWrite={false} toneMapped={false} side={DoubleSide} />
        </mesh>
      )}
      {traits.has('poison') && (
        <mesh position={[0.036, 0.07, 0]}>
          <sphereGeometry args={[0.006, 10, 8]} />
          <meshBasicMaterial color="#6fd34a" toneMapped={false} />
        </mesh>
      )}
      {traits.has('asleep') && (
        <mesh position={[0.03, 0.085, 0.001]}>
          <planeGeometry args={[0.03, 0.03]} />
          <meshBasicMaterial map={emojiTexture('💤')} transparent toneMapped={false} side={DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

/** Held als Wappenschild mit Bild und Leben (Rüstung als graue Zahl daneben, Angriff mit Rüstzeug gelb). */
export function HeroMesh({ zone, position, facing, lit = false, selected = false, onPress, hover }: { zone: HeroZone; position: Vec3; facing: number; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const portrait = useTableImage(zone.image);
  return (
    <group
      position={position}
      rotation={[0, facing, 0]}
      scale={on && onPress ? 1.42 : 1.35}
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
      userData={{ label: `Held, ${zone.health} Leben` }}
    >
      {(lit || selected) && (
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.05, 0.062, 36]} />
          <meshBasicMaterial color={selected ? '#7fd18b' : GOLD} transparent opacity={0.95} toneMapped={false} />
        </mesh>
      )}
      {/* Schild: aufrechte Platte, leicht nach hinten geneigt */}
      <group position={[0, 0.05, 0]} rotation={[-0.25, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.045, 0.045, 0.008, 6]} />
          <Stoff color="#7a1f1a" roughness={0.6} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.0045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.036, 6]} />
          <Stoff color={GOLD} roughness={0.5} metalness={0.4} />
        </mesh>
      </group>
      <mesh position={[0, 0.06, 0.012]} rotation={[-0.25, 0, 0]}>
        <planeGeometry args={portrait ? [0.07, 0.07] : [0.05, 0.05]} />
        <meshBasicMaterial map={portrait ? medallionTexture(zone.image!, portrait) : emojiTexture(zone.emoji)} transparent toneMapped={false} alphaTest={0.05} />
      </mesh>
      <ChangePop health={zone.health} y={0.11} />
      <Stat value={zone.health} color="#b3261e" position={[0.04, 0.02, 0.03]} hurt={zone.health < zone.maxHealth} />
      {(zone.armor ?? 0) > 0 && <Stat value={zone.armor!} color="#6f7780" position={[0.04, 0.05, 0.03]} />}
      {(zone.attack ?? 0) > 0 && <Stat value={zone.attack!} color="#c9900f" position={[-0.04, 0.02, 0.03]} />}
      <mesh position={[0, 0.05, 0]} visible={false}>
        <boxGeometry args={[0.1, 0.1, 0.06]} />
      </mesh>
    </group>
  );
}

/** Mana als Kristalle in einer Halterung: volle leuchten blau, verbrauchte sind dunkel. */
export function ManaCrystals({ zone, position, facing }: { zone: ManaZone; position: Vec3; facing: number }) {
  const n = Math.max(0, Math.min(10, zone.max));
  return (
    <group position={position} rotation={[0, facing, 0]}>
      <mesh position={[0, 0.004, 0]}>
        <boxGeometry args={[0.13, 0.008, 0.035]} />
        <Stoff color="#5b3a1e" roughness={0.85} />
      </mesh>
      {Array.from({ length: n }, (_, i) => {
        const full = i < zone.mana;
        return (
          <mesh key={i} position={[(i - 4.5) * 0.012, 0.018, (i % 2) * 0.01 - 0.005]} rotation={[0, i, 0]}>
            <octahedronGeometry args={[0.0065, 0]} />
            <Stoff color={full ? '#4aa8ff' : '#2c3a4d'} emissive={full ? '#2a7bff' : '#000000'} emissiveIntensity={full ? 0.9 : 0} roughness={0.3} />
          </mesh>
        );
      })}
      <Stat value={zone.mana} color="#2a6fd6" position={[0.08, 0.02, 0]} />
    </group>
  );
}

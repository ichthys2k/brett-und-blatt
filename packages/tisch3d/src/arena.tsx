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
import type { Vec3 } from './layout';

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

// --- Bausteine ---------------------------------------------------------------

/** Ein freier oder belegter Sockel (Steinsockel). */
export function Socket({ position, lit = false }: { position: Vec3; lit?: boolean }) {
  return (
    <mesh position={[position[0], position[1] / 2, position[2]]}>
      <cylinderGeometry args={[0.034, 0.038, position[1], 28]} />
      <meshStandardMaterial color={lit ? '#d9c28a' : '#8c7f6c'} roughness={0.9} emissive={lit ? GOLD : '#000000'} emissiveIntensity={lit ? 0.35 : 0} />
    </mesh>
  );
}

/**
 * Tier auf dem Sockel: aufrechter Aufsteller mit Bild, Angriff links, Leben rechts. `facing` dreht ihn zum
 * Besitzer hin (Rücken zur Tischmitte wäre falsch – man soll beide Seiten sehen: Aufsteller schauen nach außen).
 * Fähigkeiten sichtbar: Schild davor (Spott), Blase, halb durchsichtig (getarnt), Eis, Zzz (schläft).
 */
export function FigureMesh({ figure, position, facing, lit = false, selected = false, onPress, hover }: { figure: FigureObject; position: Vec3; facing: number; lit?: boolean; selected?: boolean; onPress?: () => void; hover?: () => void }) {
  const [on, setOn] = useState(false);
  const traits = new Set(figure.traits ?? []);
  const opacity = traits.has('stealth') ? 0.45 : 1;
  const lift = selected ? 0.025 : 0;
  return (
    <group
      position={[position[0], position[1] + lift, position[2]]}
      rotation={[0, facing, 0]}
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
      userData={{ label: figure.name }}
    >
      {/* Leuchtring: kann angreifen bzw. ist Ziel */}
      {(lit || selected) && (
        <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.036, 0.046, 32]} />
          <meshBasicMaterial color={selected ? '#7fd18b' : GOLD} transparent opacity={0.95} toneMapped={false} />
        </mesh>
      )}
      <mesh position={[0, 0.042, 0]}>
        <planeGeometry args={[0.07, 0.07]} />
        <meshBasicMaterial map={emojiTexture(figure.emoji)} transparent opacity={opacity} toneMapped={false} side={DoubleSide} alphaTest={0.05} />
      </mesh>
      {/* Trefferfläche, damit man nicht genau das Bild treffen muss */}
      <mesh position={[0, 0.04, 0]} visible={false}>
        <boxGeometry args={[0.07, 0.08, 0.05]} />
      </mesh>
      <ChangePop health={figure.health} y={0.1} />
      <Stat value={figure.attack} color="#c9900f" position={[-0.03, 0.012, 0.03]} />
      <Stat value={figure.health} color="#b3261e" position={[0.03, 0.012, 0.03]} hurt={figure.health < figure.maxHealth} />
      {traits.has('taunt') && (
        <mesh position={[0, 0.03, 0.035]}>
          <circleGeometry args={[0.022, 6]} />
          <meshStandardMaterial color="#9aa3ad" metalness={0.6} roughness={0.35} side={DoubleSide} transparent opacity={0.85} />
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
  return (
    <group
      position={position}
      rotation={[0, facing, 0]}
      scale={on && onPress ? 1.06 : 1}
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
          <meshStandardMaterial color="#7a1f1a" roughness={0.6} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.0045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.036, 6]} />
          <meshStandardMaterial color={GOLD} roughness={0.5} metalness={0.4} />
        </mesh>
      </group>
      <mesh position={[0, 0.06, 0.012]} rotation={[-0.25, 0, 0]}>
        <planeGeometry args={[0.05, 0.05]} />
        <meshBasicMaterial map={emojiTexture(zone.emoji)} transparent toneMapped={false} alphaTest={0.05} />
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
        <meshStandardMaterial color="#5b3a1e" roughness={0.85} />
      </mesh>
      {Array.from({ length: n }, (_, i) => {
        const full = i < zone.mana;
        return (
          <mesh key={i} position={[(i - 4.5) * 0.012, 0.018, (i % 2) * 0.01 - 0.005]} rotation={[0, i, 0]}>
            <octahedronGeometry args={[0.0065, 0]} />
            <meshStandardMaterial color={full ? '#4aa8ff' : '#2c3a4d'} emissive={full ? '#2a7bff' : '#000000'} emissiveIntensity={full ? 0.9 : 0} roughness={0.3} />
          </mesh>
        );
      })}
      <Stat value={zone.mana} color="#2a6fd6" position={[0.08, 0.02, 0]} />
    </group>
  );
}

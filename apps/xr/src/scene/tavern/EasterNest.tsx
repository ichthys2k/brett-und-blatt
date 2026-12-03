/**
 * Das Osternest der Taverne: Strohkranz mit Gras und vier bemalten Eiern, versteckt hinter dem
 * Kaminblock. Wer es antippt, sieht für einige Sekunden eine Sprechblase, die sich zum Betrachter
 * dreht; die Eier hüpfen kurz. Alles gerechnet, ohne Dateien; nur lokal, nichts wird übertragen.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, DoubleSide, SRGBColorSpace, TorusGeometry, Vector3, type BufferGeometry, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EASTER_NEST } from '../../world';

/** So lange (Sekunden) bleibt die Sprechblase stehen. */
const SHOW_SECONDS = 8;

/** Eier: Lage im Nest (x, z), Kippung und Farben (Grund, Streifen). */
const EGGS: { x: number; z: number; tilt: number; base: string; stripe: string }[] = [
  { x: -0.045, z: -0.025, tilt: 0.35, base: '#d8453a', stripe: '#f1c40f' },
  { x: 0.045, z: -0.03, tilt: -0.3, base: '#2e86c1', stripe: '#f6ead2' },
  { x: 0.005, z: 0.045, tilt: 0.15, base: '#f1c40f', stripe: '#27ae60' },
  { x: 0.0, z: -0.002, tilt: -0.1, base: '#8e5bb5', stripe: '#f6b8c8' },
];

/** Strohkranz: mehrere dünne, leicht verdrehte Ringe, zu einem Körper zusammengefasst. */
function strawGeometry(): BufferGeometry {
  const rings = Array.from({ length: 14 }, (_, i) => {
    const ring = new TorusGeometry(EASTER_NEST.radius * (0.68 + (i % 4) * 0.08), 0.007, 5, 28);
    ring.rotateX(Math.PI / 2 + Math.sin(i * 2.3) * 0.16);
    ring.rotateY(i * 1.7);
    ring.translate(Math.sin(i * 5.1) * 0.007, 0.018 + (i % 5) * 0.01, Math.cos(i * 3.7) * 0.007);
    return ring;
  });
  const merged = mergeGeometries(rings);
  rings.forEach((r) => r.dispose());
  return merged;
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const eggTexture = (base: string, stripe: string) =>
  canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 56, 128, 16);
    for (let x = 8; x < 128; x += 16) {
      for (const y of [34, 94]) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

/** Sprechblase mit Zipfel unten links (zeigt zum Nest). */
const bubbleTexture = (text: string) =>
  canvasTexture(768, 320, (ctx) => {
    ctx.fillStyle = '#fbf4e2';
    ctx.strokeStyle = '#4a2f1b';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(60, 10);
    ctx.arcTo(758, 10, 758, 230, 60);
    ctx.arcTo(758, 230, 10, 230, 60);
    ctx.lineTo(240, 230);
    ctx.lineTo(120, 310);
    ctx.lineTo(140, 230);
    ctx.arcTo(10, 230, 10, 10, 60);
    ctx.arcTo(10, 10, 758, 10, 60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b1a0e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 68px system-ui, sans-serif';
    ctx.fillText(text, 384, 122, 690);
  });

export function EasterNest() {
  const clock = useThree((state) => state.clock);
  const [shownAt, setShownAt] = useState<number | null>(null);
  const eggs = useRef<Group>(null);
  const bubble = useRef<Group>(null);
  const eye = useMemo(() => new Vector3(), []);
  const straw = useMemo(strawGeometry, []);
  const eggMaps = useMemo(() => EGGS.map((e) => eggTexture(e.base, e.stripe)), []);
  const sign = useMemo(() => bubbleTexture(EASTER_NEST.text), []);
  useEffect(
    () => () => {
      straw.dispose();
      sign.dispose();
      eggMaps.forEach((m) => m.dispose());
    },
    [straw, sign, eggMaps],
  );
  useFrame(({ camera }) => {
    const age = shownAt === null ? SHOW_SECONDS : clock.elapsedTime - shownAt;
    // Die Eier hüpfen kurz, wenn man das Nest antippt.
    if (eggs.current) eggs.current.position.y = Math.abs(Math.sin(age * 14)) * 0.03 * Math.max(0, 1 - age);
    if (shownAt === null) return;
    if (bubble.current) {
      const pop = Math.min(1, age / 0.25);
      bubble.current.scale.setScalar(Math.max(0.001, 1 - (1 - pop) ** 3));
      // Nur um die Hochachse zum Betrachter drehen (Brille wie Bildschirm).
      camera.getWorldPosition(eye);
      bubble.current.rotation.y = Math.atan2(eye.x - EASTER_NEST.bubble[0], eye.z - EASTER_NEST.bubble[2]);
    }
    if (age >= SHOW_SECONDS) setShownAt(null);
  });
  return (
    <>
      <group
        name="Osternest"
        position={EASTER_NEST.position}
        onClick={(e) => {
          e.stopPropagation();
          setShownAt(clock.elapsedTime);
        }}
      >
        <mesh geometry={straw}>
          <meshStandardMaterial color="#d8b25a" roughness={0.9} emissive="#6b501c" emissiveIntensity={0.55} />
        </mesh>
        {/* Gras als Bett der Eier */}
        <mesh position={[0, 0.022, 0]} scale={[1, 0.22, 1]}>
          <sphereGeometry args={[EASTER_NEST.radius * 0.82, 20, 10]} />
          <meshStandardMaterial color="#5f9b3c" roughness={1} emissive="#1f3a10" emissiveIntensity={0.7} />
        </mesh>
        <group ref={eggs}>
          {EGGS.map((egg, i) => (
            <mesh key={egg.base} position={[egg.x, i === 3 ? 0.098 : 0.077, egg.z]} rotation={[egg.tilt, i, egg.tilt]} scale={[1, 1.32, 1]}>
              <sphereGeometry args={[0.034, 18, 14]} />
              <meshStandardMaterial map={eggMaps[i]} roughness={0.35} emissive="#ffffff" emissiveMap={eggMaps[i]} emissiveIntensity={0.35} />
            </mesh>
          ))}
        </group>
        {/* Unsichtbare, etwas größere Trefferfläche für Finger und Controller-Strahl */}
        <mesh position={[0, 0.08, 0]}>
          <sphereGeometry args={[EASTER_NEST.radius * 1.2, 12, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
      {shownAt !== null && (
        <group ref={bubble} position={EASTER_NEST.bubble} scale={0.001} name="Sprechblase">
          <mesh>
            <planeGeometry args={[0.48, 0.2]} />
            <meshBasicMaterial map={sign} side={DoubleSide} transparent toneMapped={false} />
          </mesh>
        </group>
      )}
    </>
  );
}

/**
 * Das Osterei der Taverne: klein und bunt bemalt ganz hinten in der Feuerstelle, hinter Scheiten und
 * Flammen. Wer es antippt, bekommt eine Brezel (sie schwebt vor dem Kamin auf und dreht sich) und ein
 * Schild „A.B. ist der Beste“. Nach einigen Sekunden verschwinden beide wieder; erneutes Antippen
 * zeigt sie noch einmal. Alles gerechnet, ohne Dateien; nur lokal, nichts wird übertragen.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, CatmullRomCurve3, Color, DoubleSide, SRGBColorSpace, TubeGeometry, Vector3, type Group } from 'three';
import { labelTexture } from '../text';
import { EASTER_EGG, FIREPLACE, beforeFireplace } from '../../world';

/** So lange (Sekunden) bleiben Brezel und Schild stehen. */
const SHOW_SECONDS = 12;

/** Der Weg einer Brezel als Linie in der Ebene (x, y): Schlingen unten, Arme kreuzen sich, Enden an den Seiten. */
export function pretzelPoints(): [number, number][] {
  const pts: [number, number][] = [];
  const add = (x: number, y: number) => pts.push([x, y]);
  // linkes Ende, quer nach rechts unten, große Schlaufe oben, wieder zurück: grob die bekannte Form.
  add(-0.5, -0.32);
  add(-0.62, -0.05);
  add(-0.5, 0.3);
  add(-0.2, 0.52);
  add(0.0, 0.5);
  add(0.2, 0.52);
  add(0.5, 0.3);
  add(0.62, -0.05);
  add(0.5, -0.32);
  add(0.3, -0.42);
  add(0.12, -0.3);
  add(-0.1, 0.0);
  add(-0.28, 0.22);
  add(-0.4, 0.1);
  add(-0.3, -0.12);
  add(-0.12, -0.3);
  add(0.0, -0.42);
  return pts;
}

function eggTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d8453a';
  ctx.fillRect(0, 0, 128, 128);
  const bands: [number, string][] = [
    [26, '#f1c40f'],
    [58, '#2e86c1'],
    [96, '#27ae60'],
  ];
  for (const [y, color] of bands) {
    ctx.fillStyle = color;
    ctx.fillRect(0, y - 7, 128, 14);
    ctx.fillStyle = '#f6ead2';
    for (let x = 6; x < 128; x += 16) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Brezel aus einer Röhre entlang der Linie; Teig golden, Salzkörner weiß. */
function Pretzel({ scale = 0.2 }: { scale?: number }) {
  const geometry = useMemo(() => {
    const curve = new CatmullRomCurve3(pretzelPoints().map(([x, y]) => new Vector3(x, y, 0)), true, 'catmullrom', 0.5);
    return new TubeGeometry(curve, 160, 0.085, 10, true);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group scale={scale}>
      <mesh geometry={geometry} name="Brezel">
        <meshStandardMaterial color={new Color('#b9722b')} roughness={0.55} emissive={new Color('#3a1c06')} emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}

export function EasterEgg() {
  const clock = useThree((state) => state.clock);
  const [shownAt, setShownAt] = useState<number | null>(null);
  const reward = useRef<Group>(null);
  const spin = useRef<Group>(null);
  const egg = useRef<Group>(null);
  const map = useMemo(eggTexture, []);
  useEffect(() => () => map.dispose(), [map]);
  const sign = useMemo(() => labelTexture([EASTER_EGG.text], { width: 768, height: 192, font: 80 }), []);
  // Brezel und Schild schweben vor der Kaminöffnung.
  const front = useMemo(() => beforeFireplace(0.55), []);
  useFrame((_, dt) => {
    const age = shownAt === null ? SHOW_SECONDS : clock.elapsedTime - shownAt;
    // Das Ei wackelt kurz, wenn man es antippt.
    if (egg.current) egg.current.rotation.z = Math.sin(age * 40) * 0.2 * Math.max(0, 1 - age * 2);
    if (shownAt === null) return;
    const rise = Math.min(1, age / 0.8);
    const fade = Math.min(1, Math.max(0, (SHOW_SECONDS - age) / 1.2));
    const k = (1 - (1 - rise) ** 3) * fade;
    if (reward.current) {
      reward.current.scale.setScalar(Math.max(0.001, k));
      reward.current.position.y = 0.6 + 0.7 * k;
    }
    if (spin.current) spin.current.rotation.y += dt * 1.4;
    if (age >= SHOW_SECONDS) setShownAt(null);
  });
  return (
    <>
      <group position={[EASTER_EGG.position[0], EASTER_EGG.radius * 1.3, EASTER_EGG.position[2]]} rotation={[0, FIREPLACE.yaw, 0]}>
        <group ref={egg}>
          <mesh
            name="Osterei"
            scale={[1, 1.3, 1]}
            onClick={(e) => {
              e.stopPropagation();
              setShownAt(clock.elapsedTime);
            }}
          >
            <sphereGeometry args={[EASTER_EGG.radius, 20, 16]} />
            <meshStandardMaterial map={map} roughness={0.35} emissive={new Color('#3a1208')} emissiveIntensity={0.35} />
          </mesh>
        </group>
      </group>
      {shownAt !== null && (
        <group ref={reward} position={[front[0], 0.6, front[2]]} rotation={[0, FIREPLACE.yaw, 0]} name="osterei-gabe">
          <group ref={spin} position={[0, 0.3, 0]}>
            <Pretzel />
          </group>
          <mesh position={[0, -0.05, 0]} name="Schild">
            <planeGeometry args={[0.8, 0.2]} />
            <meshBasicMaterial map={sign} side={DoubleSide} transparent toneMapped={false} />
          </mesh>
        </group>
      )}
    </>
  );
}

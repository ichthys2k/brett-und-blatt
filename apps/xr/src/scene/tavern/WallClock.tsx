/**
 * Wanduhr der Taverne (T1, #908): zeigt die Ortszeit des Geräts, Zeiger laufen mit; zur vollen
 * Stunde erklingt an der Uhr das Aufziehen (`clock_wind`, Auswahl Cornelius), sofern der Raumklang an ist.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace, type Group } from 'three';
import { playAmbient } from '../../sound';
import { isAmbienceOn } from '../../ui-state';
import { WALL_CLOCK } from '../../world';

/** Winkel der Zeiger (Bogenmaß, im Uhrzeigersinn ab 12 Uhr) zu einer Uhrzeit. */
export function handAngles(h: number, m: number, s: number): { hour: number; minute: number; second: number } {
  const tau = Math.PI * 2;
  return { hour: (((h % 12) + m / 60) / 12) * tau, minute: ((m + s / 60) / 60) * tau, second: (s / 60) * tau };
}

function faceTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efe3c8';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f2a18';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  numerals.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillText(n, 128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
  });
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2;
    const r0 = i % 5 === 0 ? 112 : 117;
    ctx.fillRect(128 + Math.sin(a) * r0 - 1, 128 - Math.cos(a) * r0 - 1, 2, 2);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function WallClock() {
  const hour = useRef<Group>(null);
  const minute = useRef<Group>(null);
  const second = useRef<Group>(null);
  const lastHour = useRef<number | null>(null);
  const face = useMemo(faceTexture, []);
  useEffect(() => () => face.dispose(), [face]);
  const r = WALL_CLOCK.radius;
  useFrame(() => {
    const now = new Date();
    const a = handAngles(now.getHours(), now.getMinutes(), now.getSeconds());
    if (hour.current) hour.current.rotation.z = -a.hour;
    if (minute.current) minute.current.rotation.z = -a.minute;
    if (second.current) second.current.rotation.z = -a.second;
    const h = now.getHours();
    if (lastHour.current !== null && h !== lastHour.current && isAmbienceOn()) playAmbient('uhr', { at: WALL_CLOCK.position, gain: 1.4, refDistance: 1, rolloff: 1 });
    lastHour.current = h;
  });
  return (
    <group position={WALL_CLOCK.position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]}>
        <cylinderGeometry args={[r + 0.03, r + 0.03, 0.05, 32]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.037]}>
        <circleGeometry args={[r, 32]} />
        <meshStandardMaterial map={face} roughness={0.8} />
      </mesh>
      <group ref={hour} position={[0, 0, 0.042]}>
        <mesh position={[0, r * 0.25, 0]}>
          <boxGeometry args={[0.014, r * 0.5, 0.004]} />
          <meshStandardMaterial color="#1c120a" />
        </mesh>
      </group>
      <group ref={minute} position={[0, 0, 0.046]}>
        <mesh position={[0, r * 0.37, 0]}>
          <boxGeometry args={[0.009, r * 0.74, 0.004]} />
          <meshStandardMaterial color="#1c120a" />
        </mesh>
      </group>
      <group ref={second} position={[0, 0, 0.05]}>
        <mesh position={[0, r * 0.38, 0]}>
          <boxGeometry args={[0.003, r * 0.8, 0.003]} />
          <meshStandardMaterial color="#a32a1c" />
        </mesh>
      </group>
    </group>
  );
}

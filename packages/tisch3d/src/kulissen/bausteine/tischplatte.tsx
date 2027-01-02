/**
 * Wertige Tischplatte für „Schlicht“ und „Wirtsstube“: eingelassenes Tuch mit Lichtschein, Webstruktur und
 * doppelter Zierlinie, dazu ein gedrechselter Holzrand mit Messingfuge. Die Oberfläche des Tuchs liegt bei
 * y ≈ 0, damit Bretter und Karten unverändert aufliegen.
 */
import { useEffect, useMemo } from 'react';
import { Vector2, type CanvasTexture } from 'three';
import { canvasTexture, faceSize, random } from '../../boards';
import { useSurfaceMaps } from './platten';
import { Stoff } from '../../stoff';

const CLOTH = new Map<string, CanvasTexture>();

/** Tuch von oben: Grundfarbe, heller zur Mitte, feine Fasern, zwei Zierlinien am Rand. */
function clothTexture(color: string): CanvasTexture | null {
  const hit = CLOTH.get(color);
  if (hit) return hit;
  const size = faceSize() / 2;
  const texture = canvasTexture(size, (g) => {
    const c = size / 2;
    g.fillStyle = color;
    g.fillRect(0, 0, size, size);
    const light = g.createRadialGradient(c, c * 0.92, size * 0.05, c, c, c);
    light.addColorStop(0, 'rgba(255,244,214,0.20)');
    light.addColorStop(0.6, 'rgba(255,244,214,0.03)');
    light.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = light;
    g.fillRect(0, 0, size, size);
    const rnd = random(7);
    g.lineWidth = Math.max(1, size / 700);
    for (let i = 0; i < size * 14; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const a = rnd() * Math.PI;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.11)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * size * 0.006, y + Math.sin(a) * size * 0.006);
      g.stroke();
    }
    for (const [r, w, alpha] of [[0.915, 0.005, 0.75], [0.893, 0.002, 0.5]] as const) {
      g.strokeStyle = `rgba(214,174,98,${alpha})`;
      g.lineWidth = w * size;
      g.beginPath();
      g.arc(c, c, r * c, 0, Math.PI * 2);
      g.stroke();
    }
  });
  if (texture) CLOTH.set(color, texture);
  return texture;
}

/** Querschnitt des Holzrands (Abstand zur Mitte, Höhe): innen eine Fase zum Tuch, außen rund abfallend. */
const rimProfile = (radius: number): Vector2[] =>
  [
    [radius - 0.028, -0.004],
    [radius - 0.022, 0.006],
    [radius - 0.008, 0.012],
    [radius + 0.014, 0.012],
    [radius + 0.028, 0.004],
    [radius + 0.032, -0.012],
    [radius + 0.024, -0.04],
    [radius - 0.02, -0.046],
  ]
    .map(([x, y]) => new Vector2(x, y))
    // LatheGeometry zeigt nur dann nach außen, wenn das Profil von unten nach oben läuft.
    .reverse();

export function Tischplatte({ radius, cloth, clothRadius = radius - 0.028 }: { radius: number; cloth: string; clothRadius?: number }) {
  const wood = useSurfaceMaps('eiche');
  const rim = useSurfaceMaps('eiche', 16, 1);
  const weave = useSurfaceMaps('tuch', 8);
  const face = useMemo(() => clothTexture(cloth), [cloth]);
  const profile = useMemo(() => rimProfile(radius), [radius]);
  const inner = Math.min(clothRadius, radius - 0.028);
  // Rahmen aus Holz zwischen Tuch und Rand, falls das Tuch kleiner ist als der Tisch.
  const framed = inner < radius - 0.04;
  useEffect(() => () => void (CLOTH.size > 8 && CLOTH.clear()), []);
  return (
    <group>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[0, -0.024, 0]} receiveShadow>
        <cylinderGeometry args={[radius - 0.01, radius - 0.04, 0.044, 72]} />
        <Stoff {...wood} color="#f0d2b0" roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0004, 0]} receiveShadow>
        <circleGeometry args={[inner, 72]} />
        <Stoff
          key={weave ? 'stoff' : 'glatt'}
          map={face}
          normalMap={weave?.normalMap ?? null}
          color="#ffffff"
          roughness={0.96}
        />
      </mesh>
      {framed && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0001, 0]}>
          <ringGeometry args={[inner, inner + 0.006, 72]} />
          <Stoff color="#c9a45c" metalness={0.75} roughness={0.32} />
        </mesh>
      )}
      <mesh receiveShadow>
        <latheGeometry args={[profile, 72]} />
        <Stoff {...rim} color="#d9a06c" roughness={0.42} />
      </mesh>
    </group>
  );
}

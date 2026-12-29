/* Das Gestüt: ein offener Unterstand mit Anbindebalken und Heu, ganz aus Code in einem Netz. */
import { useEffect, useMemo } from 'react';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial } from 'three';
import { netz, type Teil } from './netz';

const HOLZ = '#7a5230';
const DACH = '#8f2f3a';
const HEU = '#d8b95a';

function teile(): Teil[] {
  const pfosten = (x: number, z: number, h: number): Teil => [new BoxGeometry(0.18, h, 0.18), HOLZ, [x, h / 2, z]];
  return [
    // Unterstand hinter dem Pferd, vorn offen.
    pfosten(-2.4, -2.2, 2.9), pfosten(2.4, -2.2, 2.9), pfosten(-2.4, -4.4, 2.5), pfosten(2.4, -4.4, 2.5),
    [new BoxGeometry(5.6, 0.14, 3), DACH, [0, 2.85, -3.3], [-0.18, 0, 0]],
    // Anbindebalken seitlich.
    pfosten(-4, -1.6, 1.1), pfosten(-4, 0, 1.1), pfosten(-4, 1.6, 1.1),
    [new BoxGeometry(0.12, 0.12, 3.6), HOLZ, [-4, 1.05, 0]],
    // Heuballen und Trog.
    [new CylinderGeometry(0.55, 0.55, 0.9, 12), HEU, [1.6, 0.55, -3.6], [0, 0, Math.PI / 2]],
    [new CylinderGeometry(0.55, 0.55, 0.9, 12), HEU, [0.5, 0.55, -3.8], [0, 0, Math.PI / 2]],
    [new BoxGeometry(1.4, 0.45, 0.6), HOLZ, [-1.4, 0.23, -3.6]],
  ];
}

export function Gestuet({ ort }: { ort: readonly [number, number, number] }) {
  const geometrie = useMemo(() => netz(teile()), []);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(
    () => () => {
      geometrie.dispose();
      material.dispose();
    },
    [geometrie, material],
  );
  return <mesh position={[ort[0], ort[1], ort[2]]} geometry={geometrie} material={material} />;
}

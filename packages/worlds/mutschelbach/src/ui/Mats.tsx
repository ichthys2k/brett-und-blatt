import { useEffect, useMemo } from 'react';
import { BoxGeometry, MeshStandardMaterial } from 'three';
import { ortMitId } from '../orte';
import type { Relief } from '../relief';
import { klotzFigur } from './figurenKloetze';
import { GeberFigur3D } from './GeberFigur3D';
import { netz, type Teil } from './netz';

/** Maulwurf Mats am Gartentor, daneben ein frischer Erdhaufen mit Schaufel und die Pfosten seines Schilds (`schilder.ts`). */
export function Mats({ relief, vr }: { relief: Pick<Relief, 'y'>; vr: boolean }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => material.dispose(), [material]);
  const geo = useMemo(() => {
    const { x, z } = ortMitId('ort-graben')!;
    const kiste = (w: number, h: number, d: number, farbe: string, dx: number, dy: number, dz: number): Teil => [new BoxGeometry(w, h, d), farbe, [x + dx, relief.y(x + dx, z + dz) + dy, z + dz]];
    return netz([
      // Gebaut mit Blick nach −x; er schaut nach Norden zur Straße.
      ...(vr ? klotzFigur('maulwurf', { x, y: relief.y(x, z), z }, -Math.PI / 2) : []),
      ...[-1.1, 1.1].map((dx) => kiste(0.14, 3, 0.14, '#7a4a24', dx, 1.5, 0.85)),
      kiste(1.1, 0.35, 0.9, '#6b4a2b', 1.7, 0.17, -0.1),
      kiste(0.6, 0.3, 0.5, '#7a5633', 1.65, 0.48, -0.1),
      kiste(0.07, 1.1, 0.07, '#b98a4e', 1.75, 1.1, -0.1),
      kiste(0.32, 0.07, 0.07, '#b98a4e', 1.75, 1.65, -0.1),
    ]);
  }, [relief, vr]);
  useEffect(() => () => geo.dispose(), [geo]);
  const { x, z } = ortMitId('ort-graben')!;
  return (
    <>
      <mesh geometry={geo} material={material} castShadow />
      {!vr && <GeberFigur3D wer="mats" x={x} y={relief.y(x, z)} z={z} drehung={-Math.PI / 2} />}
    </>
  );
}

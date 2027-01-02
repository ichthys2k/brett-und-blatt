/*
 * Tisch unter dem Spiel in den Miniaturwelten: Tuch in der Farbe der Tischart, Eichenrahmen mit Messingfuge,
 * gedrechselter Rand und ein weicher Schatten ins Gras. Drei Netze und ein Schattenring, auf schwachen Geräten matt.
 */
import { useMemo } from 'react';
import type { CanvasTexture } from 'three';
import { canvasTexture } from '../../boards';
import { Tischplatte } from '../bausteine/tischplatte';
import { tableKindOf } from '../tischart';
import type { BackdropProps, TableKind } from '../types';

const TUCH: Record<TableKind, string> = {
  karten: '#2f7a57',
  wuerfel: '#94433a',
  brett: '#3f6a6e',
  stern: '#3d5c86',
  gestell: '#35667a',
  lege: '#35667a',
  plaetze: '#33627f',
  kampf: '#5d4474',
  ohne: '#3f6353',
};

/** Der Rahmen steht so weit über die alte Platte hinaus (Meter am Tisch). */
const UEBERSTAND = 0.025;
/** Breite von Holzrahmen und Rand zwischen Tuch und Außenkante. */
const RAHMEN = 0.065;
const SCHATTEN_BREITE = 0.09;

let schatten: CanvasTexture | null = null;

/** Weicher Ring: dunkel an der Tischkante, nach außen durchsichtig. */
function schattenTextur(innen: number): CanvasTexture | null {
  schatten ??= canvasTexture(256, (g) => {
    const c = 128;
    const light = g.createRadialGradient(c, c, c * innen, c, c, c);
    light.addColorStop(0, 'rgba(0,0,0,0.5)');
    light.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = light;
    g.fillRect(0, 0, 256, 256);
  });
  return schatten;
}

export function Spieltisch({ platte, spec }: { platte: number; spec: BackdropProps['spec'] }) {
  const radius = platte + UEBERSTAND;
  const aussen = radius + SCHATTEN_BREITE;
  const textur = useMemo(() => schattenTextur(radius / aussen), [radius, aussen]);
  return (
    <group>
      <Tischplatte radius={radius} cloth={TUCH[spec ? tableKindOf(spec) : 'ohne']} clothRadius={radius - RAHMEN} />
      {/* Knapp über dem Boden der Miniaturwelt (dort bei -0,012). */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0112, 0]} renderOrder={1}>
        <circleGeometry args={[aussen, 48]} />
        <meshBasicMaterial map={textur} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

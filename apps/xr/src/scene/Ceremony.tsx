/**
 * Siegerehrung am Tisch: Konfetti (ein instanziertes Netz, ein Zeichenaufruf) und hüpfende 🎉 über den
 * Siegerplätzen. Die Fanfare spielt `App.tsx`, die Roboter am Platz jubeln in `Avatar.tsx`.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, InstancedMesh, Object3D, type Group } from 'three';
import { CONFETTI_COLORS, CONFETTI_COUNT, CONFETTI_SECONDS, flakeAt, flakes } from './confetti';
import { TABLE_CENTER, TABLE_RADIUS } from './Tavern';
import { Sign } from './ui3d';

function Confetti() {
  const mesh = useRef<InstancedMesh>(null);
  const list = useMemo(() => flakes(), []);
  const dummy = useMemo(() => new Object3D(), []);
  const born = useRef(0);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const color = new Color();
    for (let i = 0; i < CONFETTI_COUNT; i += 1) m.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]!));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m || !m.visible) return;
    if (!born.current) born.current = clock.elapsedTime;
    const t = clock.elapsedTime - born.current;
    if (t > CONFETTI_SECONDS) {
      m.visible = false;
      return;
    }
    list.forEach((f, i) => {
      const [x, y, z] = flakeAt(f, t);
      dummy.position.set(x, y, z);
      dummy.rotation.set(t * f.spin + f.phase, t * f.spin * 0.7, f.phase);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, CONFETTI_COUNT]} position={TABLE_CENTER} frustumCulled={false} raycast={() => undefined}>
      <planeGeometry args={[0.022, 0.012]} />
      <meshBasicMaterial side={DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}

/** 🎉 über den Siegerplätzen (auch bei Handy-Spielern, die nur ein Schild sind). */
function Cheers({ angles }: { angles: number[] }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((child, i) => {
      child.position.y = Math.abs(Math.sin(clock.elapsedTime * 3 + i)) * 0.08;
    });
  });
  return (
    <group position={[TABLE_CENTER[0], 1.42, TABLE_CENTER[2]]}>
      <group ref={group}>
        {angles.map((angle) => (
          <group key={angle}>
            <Sign lines={['🎉']} position={[Math.sin(angle) * (TABLE_RADIUS + 0.3), 0, Math.cos(angle) * (TABLE_RADIUS + 0.3)]} rotation={[0, angle + Math.PI, 0]} width={0.1} height={0.1} background={null} passive />
          </group>
        ))}
      </group>
    </group>
  );
}

/** Nur wenn jemand gewonnen hat; `winners` sind die Winkel der Plätze (ohne den eigenen). */
export function Ceremony({ winners }: { winners: number[] }) {
  return (
    <group>
      <Confetti />
      <Cheers angles={winners} />
    </group>
  );
}

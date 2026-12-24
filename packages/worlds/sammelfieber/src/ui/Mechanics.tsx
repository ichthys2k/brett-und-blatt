/*
 * Bewegte Teile des Geländes von „Sammelfieber“: Drehbalken, Schiebetor, Bandpfeile und Aufwind-Wirbel.
 * Die Lage kommt als reine Funktion der Spielzeit aus `field.ts` (dieselbe Rechnung wie in der Simulation),
 * die Bühne zeichnet nur nach. Statisches (Eis, Bandplatten, Turm, Sprungfeld) steckt im Voxel-Gelände.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Object3D, Shape, ShapeGeometry, type Group, type InstancedMesh } from 'three';
import { BAR_WIDTH, GATE_HEIGHT, barAngle, beltVelocity, gatePosition, type Field } from '../field';
import type { SammelState } from '../world';

const ARROW_SPACING = 1.2;
const SWIRL_COUNT = 14;

function arrowGeometry(): ShapeGeometry {
  const shape = new Shape();
  shape.moveTo(0.28, 0);
  shape.lineTo(-0.2, 0.3);
  shape.lineTo(-0.05, 0);
  shape.lineTo(-0.2, -0.3);
  shape.closePath();
  const geometry = new ShapeGeometry(shape);
  // Flach auf den Boden legen: die Spitze zeigt nach +x, die Fläche nach oben.
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

export function SammelMechanics({ field, stateRef }: { field: Field; stateRef: RefObject<SammelState> }) {
  const barRefs = useRef<(Group | null)[]>([]);
  const gateRefs = useRef<(Group | null)[]>([]);
  const arrowRef = useRef<InstancedMesh | null>(null);
  const swirlRef = useRef<InstancedMesh | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const arrows = useMemo(() => arrowGeometry(), []);
  useEffect(() => () => arrows.dispose(), [arrows]);

  const arrowCount = useMemo(() => field.belts.reduce((n, b) => n + Math.floor((Math.max(b.hx, b.hz) * 2) / ARROW_SPACING), 0), [field]);

  const padBase = useRef<InstancedMesh | null>(null);
  const padTop = useRef<InstancedMesh | null>(null);
  // Trampoline: runder Rahmen mit heller Matte, einmal gesetzt.
  useEffect(() => {
    field.pads.forEach((p, i) => {
      for (const [ref, r, h] of [[padBase, p.r, 0.3], [padTop, p.r * 0.78, 0.36]] as const) {
        dummy.position.set(p.x, h / 2 - 0.02, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(r, h, r);
        dummy.updateMatrix();
        ref.current?.setMatrixAt(i, dummy.matrix);
      }
    });
    for (const ref of [padBase, padTop]) if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [dummy, field]);

  useFrame(() => {
    const state = stateRef.current;
    const t = state.elapsedMs;
    field.bars.forEach((bar, i) => {
      const g = barRefs.current[i];
      if (g) g.rotation.y = -barAngle(bar, t);
    });
    field.gates.forEach((gate, i) => {
      const g = gateRefs.current[i];
      if (!g) return;
      const [gx, gz] = gatePosition(gate, t);
      g.position.set(gx, GATE_HEIGHT / 2, gz);
    });

    const arrowMesh = arrowRef.current;
    if (arrowMesh) {
      let n = 0;
      for (const belt of field.belts) {
        const [vx, vz] = beltVelocity(belt, t);
        const speed = Math.hypot(vx, vz) || 1;
        const dx = vx / speed;
        const dz = vz / speed;
        const alongX = belt.hx >= belt.hz;
        const half = alongX ? belt.hx : belt.hz;
        const count = Math.floor((half * 2) / ARROW_SPACING);
        // Die Pfeile wandern mit dem Band; sie laufen am Ende heraus und tauchen am Anfang wieder auf.
        const shift = (((t / 1000) * speed) % ARROW_SPACING + ARROW_SPACING) % ARROW_SPACING;
        const sign = (alongX ? dx : dz) >= 0 ? 1 : -1;
        for (let k = 0; k < count; k += 1) {
          const u = -half + ((k * ARROW_SPACING + shift) % (half * 2));
          const o = u * sign;
          const ax = alongX ? belt.x + o : belt.x;
          const az = alongX ? belt.z : belt.z + o;
          dummy.position.set(ax, 0.1, az);
          dummy.rotation.set(0, -Math.atan2(dz, dx), 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          arrowMesh.setMatrixAt(n, dummy.matrix);
          n += 1;
        }
      }
      arrowMesh.count = n;
      arrowMesh.instanceMatrix.needsUpdate = true;
    }

    const swirl = swirlRef.current;
    if (swirl) {
      const clock = t / 1000;
      for (let k = 0; k < field.winds.length * SWIRL_COUNT; k += 1) {
        const wind = field.winds[Math.floor(k / SWIRL_COUNT)]!;
        const i = k % SWIRL_COUNT;
        const phase = (clock * 0.7 + i / SWIRL_COUNT) % 1;
        const a = clock * 2.2 + (i / SWIRL_COUNT) * Math.PI * 4;
        const r = wind.r * (0.35 + 0.55 * ((i * 0.37) % 1));
        dummy.position.set(wind.x + Math.cos(a) * r, 0.2 + phase * (wind.top - 0.4), wind.z + Math.sin(a) * r);
        dummy.rotation.set(a, a * 0.5, 0);
        dummy.scale.setScalar(0.6 + 0.4 * Math.sin(phase * Math.PI));
        dummy.updateMatrix();
        swirl.setMatrixAt(k, dummy.matrix);
      }
      swirl.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="sfv-mechanik">
      {field.bars.map((bar, i) => (
        <group
          key={bar.id}
          position={[bar.x, 0.55, bar.z]}
          ref={(g) => {
            barRefs.current[i] = g;
          }}
        >
          <mesh>
            <boxGeometry args={[bar.half * 2, 0.34, BAR_WIDTH]} />
            <meshToonMaterial color="#e0533d" />
          </mesh>
        </group>
      ))}
      {field.gates.map((gate, i) => (
        <group
          key={gate.id}
          ref={(g) => {
            gateRefs.current[i] = g;
          }}
        >
          <mesh>
            <boxGeometry args={[gate.hx * 2, GATE_HEIGHT, gate.hz * 2]} />
            <meshToonMaterial color="#7a5ad8" />
          </mesh>
        </group>
      ))}
      <instancedMesh key={`rahmen-${field.pads.length}`} ref={padBase} args={[undefined, undefined, Math.max(1, field.pads.length)]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1.06, 1, 20]} />
        <meshToonMaterial color="#d8433a" />
      </instancedMesh>
      <instancedMesh key={`matte-${field.pads.length}`} ref={padTop} args={[undefined, undefined, Math.max(1, field.pads.length)]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 20]} />
        <meshToonMaterial color="#fbf5e6" />
      </instancedMesh>
      <instancedMesh ref={arrowRef} args={[arrows, undefined, Math.max(1, arrowCount)]} frustumCulled={false}>
        <meshBasicMaterial color="#ffd34d" side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={swirlRef} args={[undefined, undefined, Math.max(1, field.winds.length * SWIRL_COUNT)]} frustumCulled={false}>
        <boxGeometry args={[0.16, 0.16, 0.16]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.65} />
      </instancedMesh>
    </group>
  );
}

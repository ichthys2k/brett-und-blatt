import { TEAM_INFO } from '@brett-und-blatt/strategie/light';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { DoubleSide, type Group, type Mesh, type MeshBasicMaterial } from 'three';

import { spawnOf, stoveOf } from '../arena';
import { TUNE } from '../tuning';
import { BELL_SPOTS, FIRE_SPOTS, MANTLE_SPOT } from '../yards';
import type { ArenaSession } from './session';

/*
 * Was die Karten mit eigener Mechanik zusätzlich in die Bühne stellen: Zutaten, getragene Stapel und der Ring am eigenen
 * Ofen (Winterbäckerei); Glocken mit Übernahme-Ring und rollende Schneelawinen (Lawinenglocken); Feuerschalen und
 * Riesenmantel (Schneeriese).
 */

const ITEM_SLOTS = Array.from({ length: TUNE.bakery.max }, (_, i) => i);
const CARRY_SLOTS = Array.from({ length: 6 * TUNE.bakery.carry }, (_, i) => i);
const NEUTRAL = '#8d9ab0';

/** Drei Zutaten im Wechsel: Mehlsack, Ei, Butter. */
function Ingredient({ kind }: { kind: number }) {
  if (kind === 1) {
    return (
      <mesh position={[0, 0.02, 0]} scale={[0.82, 1.1, 0.82]}>
        <sphereGeometry args={[0.24, 10, 8]} />
        <meshStandardMaterial color="#d9a066" roughness={0.7} />
      </mesh>
    );
  }
  if (kind === 2) {
    return (
      <mesh>
        <boxGeometry args={[0.52, 0.26, 0.34]} />
        <meshStandardMaterial color="#ffd23f" roughness={0.6} />
      </mesh>
    );
  }
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.17, 0.25, 0.42, 8]} />
        <meshStandardMaterial color="#f5ead0" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <coneGeometry args={[0.16, 0.16, 6]} />
        <meshStandardMaterial color="#c65b3c" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

export function BakeryProps({ session, team }: { session: ArenaSession; team: 1 | 2 }) {
  const ground = useRef<(Group | null)[]>([]);
  const carried = useRef<(Group | null)[]>([]);
  const [ox, oz] = spawnOf(team);
  const [sx, sz] = stoveOf(team);

  useFrame(({ clock }) => {
    const f = session.frame;
    const t = clock.elapsedTime;
    ITEM_SLOTS.forEach((i) => {
      const g = ground.current[i];
      const item = f?.items?.[i];
      if (!g) return;
      g.visible = Boolean(item);
      if (!item) return;
      g.position.set(item[0]! / 10, 0, item[1]! / 10);
      const body = g.children[1]!;
      body.position.y = 0.55 + Math.sin(t * 3 + item[0]!) * 0.1;
      body.rotation.y = t + item[1]!;
    });
    let n = 0;
    f?.heroes.forEach((h, k) => {
      const count = f.carry?.[k] ?? 0;
      const v = count > 0 ? session.book.byId.get(h[0]!) : undefined;
      if (!v) return;
      for (let j = 0; j < count && n < CARRY_SLOTS.length; j += 1, n += 1) {
        const g = carried.current[n];
        if (!g) continue;
        g.visible = true;
        // Als Turm auf dem Rücken, hinter der Figur.
        g.position.set(v.x - Math.sin(v.yaw) * 0.55, 1.15 + j * 0.34, v.z - Math.cos(v.yaw) * 0.55);
      }
    });
    for (; n < CARRY_SLOTS.length; n += 1) if (carried.current[n]) carried.current[n]!.visible = false;
  });

  return (
    <group name="winterbaeckerei">
      {ITEM_SLOTS.map((i) => (
        <group key={i} ref={(g) => void (ground.current[i] = g)} visible={false}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
            <ringGeometry args={[0.42, 0.56, 20]} />
            <meshBasicMaterial color="#ffc93c" transparent opacity={0.9} depthWrite={false} />
          </mesh>
          <group>
            <Ingredient kind={i % 3} />
          </group>
        </group>
      ))}
      {CARRY_SLOTS.map((i) => (
        <group key={i} ref={(g) => void (carried.current[i] = g)} visible={false} scale={0.75}>
          <Ingredient kind={i % 3} />
        </group>
      ))}
      {/* Hier wird abgeliefert: Ring um den eigenen Ofenplatz und ein Schild-Pfahl mit Mutschel-Stern. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ox, 0.05, oz]}>
        <ringGeometry args={[4.6, 5, 48]} />
        <meshBasicMaterial color="#ffc93c" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <group position={[sx, 3, sz]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, Math.PI / 2, (i * Math.PI) / 4]}>
            <boxGeometry args={[1.5, 0.28, 0.2]} />
            <meshStandardMaterial color="#e0a24c" emissive="#7a4a10" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function BellProps({ session }: { session: ArenaSession }) {
  const bells = useRef<(Group | null)[]>([]);
  const slides = useRef<(Group | null)[]>([]);
  const shown = useRef<({ x: number; z: number } | null)[]>([null, null, null, null]);

  useFrame(({ clock }, delta) => {
    const f = session.frame;
    const t = clock.elapsedTime;
    const live = f?.event?.[0] === 2;
    bells.current.forEach((g, i) => {
      if (!g || !f?.bells) return;
      const owner = f.bells[i] as 0 | 1 | 2;
      const pull = f.bells[2 + i]! / 100;
      const color = owner ? TEAM_INFO[owner].color : NEUTRAL;
      const [ring, fill, frame] = g.children as [Mesh, Mesh, Group];
      (ring.material as MeshBasicMaterial).color.set(live ? color : NEUTRAL);
      (ring.material as MeshBasicMaterial).opacity = live ? 0.95 : 0.35;
      // Die Füllung wächst beim Übernehmen in der Farbe des Teams, das gerade zieht.
      (fill.material as MeshBasicMaterial).color.set(TEAM_INFO[pull >= 0 ? 1 : 2].color);
      fill.visible = live && Math.abs(pull) > 0.02;
      fill.scale.setScalar(Math.max(0.01, Math.abs(pull)));
      const bell = frame.children[3] as Group;
      bell.rotation.z = live ? Math.sin(t * 6 + i * 2) * 0.35 : 0;
      ((bell.children[0] as Mesh).material as unknown as { emissive: { set: (c: string) => void } }).emissive.set(owner && live ? color : '#3a2c00');
    });
    slides.current.forEach((g, i) => {
      if (!g) return;
      const slide = f?.slides?.[i];
      g.visible = Boolean(slide);
      if (!slide) {
        shown.current[i] = null;
        return;
      }
      const [team, x, z, r, yaw, rolling] = slide as [1 | 2, number, number, number, number, number];
      const s = (shown.current[i] ??= { x: x / 10, z: z / 10 });
      const k = Math.min(1, delta * 9);
      s.x += (x / 10 - s.x) * k;
      s.z += (z / 10 - s.z) * k;
      // Weit gesprungen (anderer Platz in der Liste): sofort hin.
      if (Math.hypot(x / 10 - s.x, z / 10 - s.z) > 4) [s.x, s.z] = [x / 10, z / 10];
      g.position.set(s.x, 0, s.z);
      g.rotation.y = (yaw * Math.PI) / 180;
      const size = (r / 10) * (rolling ? 1 : 0.55 + Math.sin(t * 14) * 0.08);
      const [mound, ring] = g.children as [Group, Mesh];
      mound.scale.setScalar(size);
      mound.children.forEach((lump, j) => (lump.rotation.x = rolling ? t * 6 + j : 0));
      ring.scale.setScalar(r / 10);
      (ring.material as MeshBasicMaterial).color.set(TEAM_INFO[team].color);
    });
  });

  return (
    <group name="lawinenglocken">
      {BELL_SPOTS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} ref={(g) => void (bells.current[i] = g)}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
            <ringGeometry args={[TUNE.bells.reach - 0.3, TUNE.bells.reach, 48]} />
            <meshBasicMaterial transparent depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} visible={false}>
            <circleGeometry args={[TUNE.bells.reach - 0.4, 32]} />
            <meshBasicMaterial transparent opacity={0.28} depthWrite={false} />
          </mesh>
          {/* Hoch genug, dass die Figuren darunter zu sehen bleiben. */}
          <group>
            {[-1.3, 1.3].map((dx) => (
              <mesh key={dx} position={[dx, 1.7, -0.6]}>
                <boxGeometry args={[0.26, 3.4, 0.26]} />
                <meshStandardMaterial color="#7a5232" roughness={1} />
              </mesh>
            ))}
            <mesh position={[0, 3.45, -0.6]}>
              <boxGeometry args={[3.2, 0.3, 0.4]} />
              <meshStandardMaterial color="#8d6140" roughness={1} />
            </mesh>
            <group position={[0, 3.3, -0.6]}>
              <mesh position={[0, -0.6, 0]}>
                <cylinderGeometry args={[0.3, 0.75, 0.95, 16]} />
                <meshStandardMaterial color="#f2c14e" metalness={0.35} roughness={0.35} emissive="#3a2c00" />
              </mesh>
              <mesh position={[0, -0.12, 0]}>
                <sphereGeometry args={[0.31, 12, 8]} />
                <meshStandardMaterial color="#f2c14e" metalness={0.35} roughness={0.35} />
              </mesh>
              <mesh position={[0, -1.15, 0]}>
                <sphereGeometry args={[0.17, 8, 6]} />
                <meshStandardMaterial color="#7a5a20" />
              </mesh>
            </group>
          </group>
        </group>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <group key={i} ref={(g) => void (slides.current[i] = g)} visible={false}>
          <group>
            {[-0.66, -0.22, 0.22, 0.66].map((dx, j) => (
              <mesh key={dx} position={[dx, 0.32 + (j % 2) * 0.08, (j % 2) * 0.16]}>
                <icosahedronGeometry args={[0.36 + (j % 2) * 0.08, 1]} />
                <meshStandardMaterial color={j % 2 ? '#dbe8f8' : '#ffffff'} flatShading roughness={1} />
              </mesh>
            ))}
          </group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
            <ringGeometry args={[0.9, 1, 40]} />
            <meshBasicMaterial transparent opacity={0.9} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Feuerschalen mit Übernahme-Ring und der Mantel dazwischen; unter dem Schneeriesen ein Ring in Teamfarbe. */
export function GiantProps({ session }: { session: ArenaSession }) {
  const bowls = useRef<(Group | null)[]>([]);
  const cloak = useRef<Group>(null);
  const foot = useRef<Mesh>(null);

  useFrame(({ clock }) => {
    const f = session.frame;
    const t = clock.elapsedTime;
    const phase = f?.event?.[0] ?? 0;
    bowls.current.forEach((g, i) => {
      if (!g || !f?.giant) return;
      const owner = f.giant[i] as 0 | 1 | 2;
      const pull = f.giant[2 + i]! / 100;
      const [ring, fill, flames] = g.children as [Mesh, Mesh, Group];
      (ring.material as MeshBasicMaterial).color.set(owner ? TEAM_INFO[owner].color : phase ? '#ff8a2a' : NEUTRAL);
      (ring.material as MeshBasicMaterial).opacity = phase === 2 ? 0.95 : 0.3;
      (fill.material as MeshBasicMaterial).color.set(TEAM_INFO[pull >= 0 ? 1 : 2].color);
      fill.visible = phase === 2 && Math.abs(pull) > 0.02;
      fill.scale.setScalar(Math.max(0.01, Math.abs(pull)));
      flames.visible = phase > 0;
      flames.children.forEach((flame, j) => flame.scale.set(1, (phase === 2 ? 1 : 0.5) + Math.sin(t * 9 + j * 2 + i) * 0.18, 1));
    });
    const c = cloak.current;
    if (c && f?.giant) {
      const [ring, take, coat] = c.children as [Mesh, Mesh, Group];
      const taking = f.giant[5] as 0 | 1 | 2;
      (ring.material as MeshBasicMaterial).opacity = phase === 2 ? 0.9 : 0.25;
      take.visible = Boolean(taking) && f.giant[4]! > 0;
      take.scale.setScalar(Math.max(0.01, f.giant[4]! / 100));
      if (taking) (take.material as MeshBasicMaterial).color.set(TEAM_INFO[taking].color);
      coat.visible = phase > 0 && !f.giant[6];
      coat.position.y = Math.sin(t * 2.5) * 0.12;
      coat.rotation.y = Math.sin(t * 0.8) * 0.5;
    }
    const ground = foot.current;
    if (ground) {
      const v = f?.giant?.[6] ? session.book.byId.get(f.giant[6]) : undefined;
      ground.visible = Boolean(v);
      if (v?.team) {
        ground.position.set(v.x, 0.09, v.z);
        (ground.material as MeshBasicMaterial).color.set(TEAM_INFO[v.team].color);
      }
    }
  });

  return (
    <group name="schneeriese">
      {FIRE_SPOTS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} ref={(g) => void (bowls.current[i] = g)}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
            <ringGeometry args={[TUNE.snowGiant.reach - 0.3, TUNE.snowGiant.reach, 48]} />
            <meshBasicMaterial transparent depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} visible={false}>
            <circleGeometry args={[TUNE.snowGiant.reach - 0.4, 32]} />
            <meshBasicMaterial transparent opacity={0.28} depthWrite={false} />
          </mesh>
          <group position={[0, 1.15, -0.9]}>
            {[-0.24, 0.02, 0.26].map((dx, j) => (
              <mesh key={dx} position={[dx, 0.3 + (j === 1 ? 0.14 : 0), (j - 1) * 0.1]}>
                <coneGeometry args={[0.24, j === 1 ? 0.95 : 0.7, 7]} />
                <meshBasicMaterial color={j === 1 ? '#ffd23f' : '#ff7a1a'} />
              </mesh>
            ))}
          </group>
          {/* Die Schale auf drei Beinen, etwas nach hinten, damit die Figur davor steht. */}
          <group position={[0, 0, -0.9]}>
            <mesh position={[0, 0.95, 0]}>
              <cylinderGeometry args={[0.72, 0.4, 0.45, 14]} />
              <meshStandardMaterial color="#4a4f5c" metalness={0.4} roughness={0.5} />
            </mesh>
            {[0, 1, 2].map((j) => (
              <mesh key={j} position={[Math.sin((j * Math.PI * 2) / 3) * 0.42, 0.36, Math.cos((j * Math.PI * 2) / 3) * 0.42]}>
                <cylinderGeometry args={[0.07, 0.09, 0.78, 6]} />
                <meshStandardMaterial color="#3a3f4a" roughness={0.7} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
      <group position={[MANTLE_SPOT[0], 0, MANTLE_SPOT[1]]} ref={cloak}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
          <ringGeometry args={[TUNE.snowGiant.mantle - 0.25, TUNE.snowGiant.mantle, 48]} />
          <meshBasicMaterial color="#ffffff" transparent depthWrite={false} side={DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} visible={false}>
          <circleGeometry args={[TUNE.snowGiant.mantle - 0.3, 32]} />
          <meshBasicMaterial transparent opacity={0.35} depthWrite={false} />
        </mesh>
        <group>
          <mesh position={[0, 1.45, 0]}>
            <coneGeometry args={[0.85, 1.7, 12, 1, true]} />
            <meshStandardMaterial color="#e9f4ff" emissive="#27506e" flatShading side={DoubleSide} />
          </mesh>
          <mesh position={[0, 2.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.28, 0.14, 8, 16]} />
            <meshStandardMaterial color="#ffffff" roughness={1} />
          </mesh>
          <mesh position={[0, 2.85, 0]}>
            <octahedronGeometry args={[0.3]} />
            <meshStandardMaterial color="#9fe0ff" emissive="#2b6f9c" />
          </mesh>
        </group>
      </group>
      <mesh ref={foot} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[1.25, 1.6, 40]} />
        <meshBasicMaterial transparent opacity={0.85} depthWrite={false} />
      </mesh>
    </group>
  );
}

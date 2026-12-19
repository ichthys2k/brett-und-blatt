import type { VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { Group, Mesh, MeshStandardMaterial } from 'three';
import { STAND_BREITE, STAND_MITTE, STAND_TIEFE, TRUHE_BLOCK, TRUHE_YAW, deckelSchritt, type TruhenZustand } from '../orte';
import { surfaceFromGrid, type SurfaceAt } from '../tiere';

/*
 * Zeichnet die Rätsel-Truhe (Holz mit Messingschloss, Deckel klappt auf) und die Brezeln auf der Theke des Marktstands samt
 * Brezelschild (Refs #1770, #1769). Alles aus Grundkörpern, keine Fremdmodelle und keine Bilder; etwa 25 Zeichenaufrufe. Die Orte
 * stehen fest (`orte.ts`); die Höhe liest die Bühne vom Gelände, sobald der Weltteil da ist.
 */

const HOLZ = '#a0682f';
const HOLZ_DUNKEL = '#5a371a';
const MESSING = '#f2c445';
const BREZEL = '#c98a3c';

const mat = (color: string, emissive = '#000000', intensity = 0) => new MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, emissive, emissiveIntensity: intensity });

function Box({ p, s, m }: { p: [number, number, number]; s: [number, number, number]; m: MeshStandardMaterial }) {
  return (
    <mesh position={p} material={m}>
      <boxGeometry args={s} />
    </mesh>
  );
}

/** Eine Brezel: ein Ring mit gekreuzten Armen; liegt in der Ebene x–y, zeigt also nach +z (fürs Schild) oder wird gekippt (Theke). */
function Brezel({ material, scale = 1 }: { material: MeshStandardMaterial; scale?: number }) {
  return (
    <group scale={scale}>
      <mesh material={material} scale={[1.25, 1, 1]}>
        <torusGeometry args={[0.15, 0.05, 8, 18]} />
      </mesh>
      <mesh material={material} position={[0, -0.02, 0]} rotation={[0, 0, 0.9]}>
        <boxGeometry args={[0.36, 0.07, 0.07]} />
      </mesh>
      <mesh material={material} position={[0, -0.02, 0]} rotation={[0, 0, -0.9]}>
        <boxGeometry args={[0.36, 0.07, 0.07]} />
      </mesh>
    </group>
  );
}

const MATS = {
  holz: mat(HOLZ),
  dunkel: mat(HOLZ_DUNKEL),
  messing: mat(MESSING, '#7a5200', 0.35),
  brezel: mat(BREZEL),
  rot: mat('#c8402f'),
  sahne: mat('#f6ead0'),
  glimmer: mat('#fff0a0', '#ffd860', 1),
};

/** Höhe des Stand-Sockels: die höchste Geländekante unter dem Grundriss (der Sockel füllt Gefälle auf); `null`, solange Gelände fehlt. */
function standBaseY(at: SurfaceAt): number | null {
  const [cx, cz] = STAND_MITTE;
  let top: number | null = null;
  for (const dx of [-1, 0, 1]) {
    for (const dz of [-1, 0, 1]) {
      const y = at(cx + (dx * STAND_BREITE) / 2.2, cz + (dz * STAND_TIEFE) / 2.2);
      if (y === null) return null;
      top = top === null ? y : Math.max(top, y);
    }
  }
  return top;
}

export function WorldOrte({ gridRef, truhe }: { gridRef: RefObject<VoxelWorldGrid>; truhe: TruhenZustand }) {
  const truheRef = useRef<Group>(null);
  const deckelRef = useRef<Group>(null);
  const inhaltRef = useRef<Group>(null);
  const glimmerRef = useRef<Mesh>(null);
  const standRef = useRef<Group>(null);
  const surfaceRef = useRef<{ grid: VoxelWorldGrid; at: SurfaceAt } | null>(null);
  const placed = useRef({ truhe: false, stand: false });
  const angle = useRef(truhe === 'zu' ? 0 : -1.9);
  const clock = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    clock.current += dt;
    const grid = gridRef.current;
    if (grid) {
      if (!surfaceRef.current || surfaceRef.current.grid !== grid) {
        surfaceRef.current = { grid, at: surfaceFromGrid(grid) };
        placed.current = { truhe: false, stand: false };
      }
      const at = surfaceRef.current.at;
      if (!placed.current.truhe && truheRef.current) {
        const y = at(TRUHE_BLOCK[0] + 0.5, TRUHE_BLOCK[1] + 0.5);
        if (y !== null) {
          truheRef.current.position.set(TRUHE_BLOCK[0] + 0.5, y, TRUHE_BLOCK[1] + 0.5);
          placed.current.truhe = true;
        }
      }
      if (!placed.current.stand && standRef.current) {
        const y = standBaseY(at);
        if (y !== null) {
          standRef.current.position.set(STAND_MITTE[0], y, STAND_MITTE[1]);
          placed.current.stand = true;
        }
      }
    }
    (window as unknown as { __kloetzchenOrte?: unknown }).__kloetzchenOrte = { truhe: truheRef.current ? truheRef.current.position.toArray() : null, placed: { ...placed.current } };
    if (truheRef.current) truheRef.current.visible = placed.current.truhe;
    if (standRef.current) standRef.current.visible = placed.current.stand;
    angle.current = deckelSchritt(angle.current, truhe !== 'zu', dt);
    if (deckelRef.current) deckelRef.current.rotation.x = angle.current;
    if (inhaltRef.current) inhaltRef.current.visible = truhe === 'offen';
    // Ein Funkeln über der geschlossenen Truhe lädt zum Öffnen ein; offen mit Brezel schimmert sie sanft.
    if (glimmerRef.current) {
      glimmerRef.current.visible = truhe !== 'leer';
      glimmerRef.current.position.y = (truhe === 'zu' ? 1.15 : 0.75) + Math.sin(clock.current * 2.2) * 0.06;
      glimmerRef.current.rotation.y = clock.current * 1.4;
    }
    if (truheRef.current) {
      // Beim Aufklappen zittert der Deckel nicht, aber die Truhe hüpft einmal kurz.
      const open = Math.abs(angle.current) / 1.9;
      truheRef.current.scale.y = 1.2 * (1 + Math.sin(open * Math.PI) * 0.04);
    }
  });

  return (
    <group name="kzl-orte">
      <group ref={truheRef} name="kzl-truhe" visible={false} rotation={[0, TRUHE_YAW, 0]} scale={1.2}>
        {/* Korpus: Planken mit dunklem Sockel und Messingbändern */}
        <Box p={[0, 0.25, 0]} s={[0.96, 0.5, 0.64]} m={MATS.holz} />
        <Box p={[0, 0.03, 0]} s={[1.02, 0.08, 0.7]} m={MATS.dunkel} />
        <Box p={[0, 0.5, 0]} s={[1.02, 0.05, 0.7]} m={MATS.dunkel} />
        <Box p={[-0.32, 0.25, 0]} s={[0.1, 0.52, 0.68]} m={MATS.messing} />
        <Box p={[0.32, 0.25, 0]} s={[0.1, 0.52, 0.68]} m={MATS.messing} />
        {/* Deckel: Klappe um die hintere Oberkante, oben abgestuft wie ein Tonnendach aus Klötzchen */}
        <group ref={deckelRef} position={[0, 0.525, -0.33]}>
          <Box p={[0, 0.09, 0.33]} s={[0.96, 0.18, 0.66]} m={MATS.holz} />
          <Box p={[0, 0.21, 0.33]} s={[0.96, 0.08, 0.46]} m={MATS.holz} />
          <Box p={[-0.32, 0.1, 0.33]} s={[0.1, 0.2, 0.7]} m={MATS.messing} />
          <Box p={[0.32, 0.1, 0.33]} s={[0.1, 0.2, 0.7]} m={MATS.messing} />
          <Box p={[-0.32, 0.22, 0.33]} s={[0.1, 0.1, 0.48]} m={MATS.messing} />
          <Box p={[0.32, 0.22, 0.33]} s={[0.1, 0.1, 0.48]} m={MATS.messing} />
          {/* Riegel des Schlosses am Deckel */}
          <Box p={[0, 0.06, 0.68]} s={[0.22, 0.14, 0.05]} m={MATS.messing} />
        </group>
        {/* Schloss am Korpus */}
        <Box p={[0, 0.4, 0.34]} s={[0.26, 0.24, 0.06]} m={MATS.messing} />
        <Box p={[0, 0.37, 0.38]} s={[0.06, 0.1, 0.04]} m={MATS.dunkel} />
        {/* Inhalt: die Brezel liegt im offenen Kasten */}
        <group ref={inhaltRef} position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <Brezel material={MATS.brezel} scale={1.2} />
        </group>
        <mesh ref={glimmerRef} material={MATS.glimmer} position={[0, 1.1, 0]} scale={0.7}>
          <octahedronGeometry args={[0.12, 0]} />
        </mesh>
      </group>
      <group ref={standRef} name="kzl-brezelstand" visible={false}>
        {/* Sockel, Rückwand und vier Pfosten */}
        <Box p={[0, -0.25, 0]} s={[STAND_BREITE + 0.3, 0.5, STAND_TIEFE + 0.3]} m={MATS.dunkel} />
        <Box p={[0, 0.9, -0.9]} s={[STAND_BREITE - 0.2, 1.8, 0.1]} m={MATS.holz} />
        {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[sx * (STAND_BREITE / 2 - 0.1), 1.1, sz * (STAND_TIEFE / 2 - 0.1)]} s={[0.16, 2.2, 0.16]} m={MATS.dunkel} />))}
        {/* Regal mit Brezeln an der Rückwand */}
        <Box p={[0, 0.95, -0.75]} s={[STAND_BREITE - 0.6, 0.06, 0.32]} m={MATS.dunkel} />
        {[-1.2, -0.4, 0.4, 1.2].map((x) => (
          <group key={x} position={[x, 1.13, -0.72]} rotation={[0, 0, 0]}>
            <Brezel material={MATS.brezel} scale={0.9} />
          </group>
        ))}
        {/* Theke vorn mit Brezeln */}
        <Box p={[0, 0.45, 0.65]} s={[STAND_BREITE - 0.4, 0.9, 0.55]} m={MATS.holz} />
        <Box p={[0, 0.92, 0.65]} s={[STAND_BREITE - 0.2, 0.06, 0.7]} m={MATS.dunkel} />
        {[-1.3, -0.65, 0, 0.65, 1.3].map((x, i) => (
          <group key={x} position={[x, 1.0, 0.65]} rotation={[-Math.PI / 2, 0, i * 0.8]}>
            <Brezel material={MATS.brezel} scale={1.1} />
          </group>
        ))}
        {/* Markise: Streifen in Rot und Sahne, vorn eine Zackenkante */}
        {Array.from({ length: 8 }, (_, i) => (
          <Box key={i} p={[-STAND_BREITE / 2 + 0.3 + i * ((STAND_BREITE - 0.6) / 7), 2.28, 0]} s={[(STAND_BREITE - 0.6) / 7, 0.12, STAND_TIEFE + 0.5]} m={i % 2 === 0 ? MATS.rot : MATS.sahne} />
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <Box key={`z${i}`} p={[-STAND_BREITE / 2 + 0.3 + i * ((STAND_BREITE - 0.6) / 7), 2.1, STAND_TIEFE / 2 + 0.2]} s={[(STAND_BREITE - 0.6) / 7, 0.24, 0.06]} m={i % 2 === 0 ? MATS.rot : MATS.sahne} />
        ))}
        {/* Schild: eine große Brezel an einem Pfosten neben dem Stand */}
        <group position={[STAND_BREITE / 2 + 0.55, 0, 0.6]}>
          <Box p={[0, 1.0, 0]} s={[0.1, 2.0, 0.1]} m={MATS.dunkel} />
          <Box p={[0, 1.95, 0.0]} s={[0.1, 0.12, 0.6]} m={MATS.dunkel} />
          <group position={[0, 1.55, 0.08]}>
            <Brezel material={MATS.brezel} scale={2.3} />
          </group>
        </group>
      </group>
    </group>
  );
}

import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import type { VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { BoxGeometry, BufferGeometry, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
MATS.glimmer.userData.glut = 1.8;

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

type StandMat = 'holz' | 'dunkel' | 'rot' | 'sahne' | 'brezel';
type Placed = { mat: StandMat; geo: BufferGeometry };

function boxAt(mat: StandMat, p: [number, number, number], size: [number, number, number]): Placed {
  const geo = new BoxGeometry(size[0], size[1], size[2]);
  geo.applyMatrix4(new Matrix4().makeTranslation(p[0], p[1], p[2]));
  return { mat, geo };
}

/** Eine Brezel (Ring mit gekreuzten Armen) als ein Stück Geometrie, in der Ebene x–y; `rotation` kippt und dreht sie. */
function brezelAt(p: [number, number, number], rotation: [number, number, number], scale: number): Placed {
  const ring = new TorusGeometry(0.15, 0.05, 8, 18);
  ring.applyMatrix4(new Matrix4().makeScale(1.25, 1, 1));
  const armA = new BoxGeometry(0.36, 0.07, 0.07);
  armA.applyMatrix4(new Matrix4().makeRotationZ(0.9).setPosition(0, -0.02, 0));
  const armB = new BoxGeometry(0.36, 0.07, 0.07);
  armB.applyMatrix4(new Matrix4().makeRotationZ(-0.9).setPosition(0, -0.02, 0));
  const geo = mergeGeometries([ring, armA, armB], false)!;
  geo.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(scale, scale, scale)));
  return { mat: 'brezel', geo };
}

/** Teile des Marktstands (Mitte im Ursprung, Vorderseite nach +z); gleiche Maße wie zuvor als Einzelteile. */
function standParts(): Placed[] {
  const out: Placed[] = [];
  out.push(boxAt('dunkel', [0, -0.25, 0], [STAND_BREITE + 0.3, 0.5, STAND_TIEFE + 0.3]));
  out.push(boxAt('holz', [0, 0.9, -0.9], [STAND_BREITE - 0.2, 1.8, 0.1]));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(boxAt('dunkel', [sx * (STAND_BREITE / 2 - 0.1), 1.1, sz * (STAND_TIEFE / 2 - 0.1)], [0.16, 2.2, 0.16]));
  out.push(boxAt('dunkel', [0, 0.95, -0.75], [STAND_BREITE - 0.6, 0.06, 0.32]));
  for (const x of [-1.2, -0.4, 0.4, 1.2]) out.push(brezelAt([x, 1.13, -0.72], [0, 0, 0], 0.9));
  out.push(boxAt('holz', [0, 0.45, 0.65], [STAND_BREITE - 0.4, 0.9, 0.55]));
  out.push(boxAt('dunkel', [0, 0.92, 0.65], [STAND_BREITE - 0.2, 0.06, 0.7]));
  [-1.3, -0.65, 0, 0.65, 1.3].forEach((x, i) => out.push(brezelAt([x, 1.0, 0.65], [-Math.PI / 2, 0, i * 0.8], 1.1)));
  const w = (STAND_BREITE - 0.6) / 7;
  for (let i = 0; i < 8; i += 1) {
    const x = -STAND_BREITE / 2 + 0.3 + i * w;
    const mat: StandMat = i % 2 === 0 ? 'rot' : 'sahne';
    out.push(boxAt(mat, [x, 2.28, 0], [w, 0.12, STAND_TIEFE + 0.5]));
    out.push(boxAt(mat, [x, 2.1, STAND_TIEFE / 2 + 0.2], [w, 0.24, 0.06]));
  }
  const sx = STAND_BREITE / 2 + 0.55;
  out.push(boxAt('dunkel', [sx, 1.0, 0.6], [0.1, 2.0, 0.1]));
  out.push(boxAt('dunkel', [sx, 1.95, 0.6], [0.1, 0.12, 0.6]));
  out.push(brezelAt([sx, 1.55, 0.68], [0, 0, 0], 2.3));
  return out;
}

const STAND_MESHES: { key: StandMat; geometry: BufferGeometry }[] = (['holz', 'dunkel', 'rot', 'sahne', 'brezel'] as const).map((key) => ({
  key,
  geometry: mergeGeometries(standParts().filter((p) => p.mat === key).map((p) => p.geo), false)!,
}));

type KastenTeil = readonly [mat: 'holz' | 'dunkel' | 'messing', p: readonly [number, number, number], s: readonly [number, number, number]];

/** Fasst feste Kästen nach Werkstoff zu je einem Netz zusammen (die Lage steckt in den Eckpunkten). */
function kastenNetze(teile: readonly KastenTeil[]): { key: 'holz' | 'dunkel' | 'messing'; geometry: BufferGeometry }[] {
  const out: { key: 'holz' | 'dunkel' | 'messing'; geometry: BufferGeometry }[] = [];
  for (const key of ['holz', 'dunkel', 'messing'] as const) {
    const geos = teile.filter((t) => t[0] === key).map(([, p, s]) => new BoxGeometry(s[0], s[1], s[2]).translate(p[0], p[1], p[2]));
    if (geos.length > 0) out.push({ key, geometry: mergeGeometries(geos, false)! });
  }
  return out;
}

const TRUHE_KORPUS = kastenNetze([
  ['holz', [0, 0.25, 0], [0.96, 0.5, 0.64]],
  ['dunkel', [0, 0.03, 0], [1.02, 0.08, 0.7]],
  ['dunkel', [0, 0.5, 0], [1.02, 0.05, 0.7]],
  ['messing', [-0.32, 0.25, 0], [0.1, 0.52, 0.68]],
  ['messing', [0.32, 0.25, 0], [0.1, 0.52, 0.68]],
  ['messing', [0, 0.4, 0.34], [0.26, 0.24, 0.06]],
  ['dunkel', [0, 0.37, 0.38], [0.06, 0.1, 0.04]],
]);

const TRUHE_DECKEL = kastenNetze([
  ['holz', [0, 0.09, 0.33], [0.96, 0.18, 0.66]],
  ['holz', [0, 0.21, 0.33], [0.96, 0.08, 0.46]],
  ['messing', [-0.32, 0.1, 0.33], [0.1, 0.2, 0.7]],
  ['messing', [0.32, 0.1, 0.33], [0.1, 0.2, 0.7]],
  ['messing', [-0.32, 0.22, 0.33], [0.1, 0.1, 0.48]],
  ['messing', [0.32, 0.22, 0.33], [0.1, 0.1, 0.48]],
  ['messing', [0, 0.06, 0.68], [0.22, 0.14, 0.05]],
]);

export function WorldOrte({ gridRef, playerPoseRef, truhe }: { gridRef: RefObject<VoxelWorldGrid>; playerPoseRef: RefObject<AvatarPoseRefState>; truhe: TruhenZustand }) {
  const truheRef = useRef<Group>(null);
  const deckelRef = useRef<Group>(null);
  const inhaltRef = useRef<Group>(null);
  const glimmerRef = useRef<Mesh>(null);
  const standRef = useRef<Group>(null);
  const surfaceRef = useRef<{ grid: VoxelWorldGrid; at: SurfaceAt } | null>(null);
  const placed = useRef({ truhe: false, stand: false });
  const angle = useRef(truhe === 'zu' ? 0 : -1.9);
  const clock = useRef(0);

  useFrame((state, rawDt) => {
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
    // Entfernungsstufe (#2111): jenseits des Nebels (plus Ausdehnung des Ortes) wird der Ort nicht gezeichnet.
    const fog = state.scene.fog;
    const far = fog && 'far' in fog ? (fog.far as number) : Infinity;
    const pos = playerPoseRef.current?.pos;
    const near = (x: number, z: number, reach: number) => !pos || Math.hypot(x - pos[0], z - pos[2]) <= far + reach;
    if (truheRef.current) truheRef.current.visible = placed.current.truhe && near(TRUHE_BLOCK[0] + 0.5, TRUHE_BLOCK[1] + 0.5, 3);
    if (standRef.current) standRef.current.visible = placed.current.stand && near(STAND_MITTE[0], STAND_MITTE[1], 6);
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
        {/* Korpus samt Schloss: nach Werkstoff zu drei Netzen verschmolzen (VR-Budget, #2111) */}
        {TRUHE_KORPUS.map((m) => (
          <mesh key={m.key} geometry={m.geometry} material={MATS[m.key]} />
        ))}
        {/* Deckel: Klappe um die hintere Oberkante, oben abgestuft wie ein Tonnendach aus Klötzchen (zwei Netze) */}
        <group ref={deckelRef} position={[0, 0.525, -0.33]}>
          {TRUHE_DECKEL.map((m) => (
            <mesh key={m.key} geometry={m.geometry} material={MATS[m.key]} />
          ))}
        </group>
        {/* Inhalt: die Brezel liegt im offenen Kasten */}
        <group ref={inhaltRef} position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <Brezel material={MATS.brezel} scale={1.2} />
        </group>
        <mesh ref={glimmerRef} material={MATS.glimmer} position={[0, 1.1, 0]} scale={0.7}>
          <octahedronGeometry args={[0.12, 0]} />
        </mesh>
      </group>
      <group ref={standRef} name="kzl-brezelstand" visible={false}>
        {/* Der ganze Stand ist nach Werkstoff zu fünf Netzen verschmolzen (statt etwa 50 Einzelteilen): Welt-Budget in VR. */}
        {STAND_MESHES.map((m) => (
          <mesh key={m.key} geometry={m.geometry} material={MATS[m.key]} />
        ))}
      </group>
    </group>
  );
}

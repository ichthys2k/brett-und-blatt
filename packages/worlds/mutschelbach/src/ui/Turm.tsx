/*
 * Zeichnet den Turmplatz (`../turm/platz.ts`): Pflaster, Sockel, Tafel und während einer Runde die Türme samt Bot-Figuren.
 * Die angezeigte Höhe läuft der Spielhöhe nach und steht in `lageRef`; danach richtet sich auch die eigene Figur.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, CanvasTexture, Color, InstancedMesh, MeshLambertMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three';
import { AvatarRig3D, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { figureFromSeed, DEFAULT_FIGURE } from '@brett-und-blatt/engine';
import { BLOCK_B, BLOCK_H, SOCKEL, SOCKEL_H, TAFEL, TURM_ORT, TURM_PLAETZE } from '../turm/platz';
import { netz, type Teil } from './netz';

/** Weiter weg als das wird nichts gezeichnet. */
const SICHTWEITE = 150;
const HOECHSTE = 50;
const SCHRIFT_SICHTWEITE = 60;
const kameraOrt = new Vector3();

export interface TurmLage {
  /** Läuft eine Runde (oder steht ihr Ergebnis noch da)? */
  aktiv: boolean;
  /** Stockwerke je Platz laut Spiel. */
  ziel: number[];
  /** Angezeigte Höhe je Platz in Stockwerken. */
  ist: number[];
}

export const neueTurmLage = (): TurmLage => ({ aktiv: false, ziel: [], ist: [] });

export const turmFarbe = (platz: number): string => ['#d9694a', '#4f7fc4', '#4f9d5d', '#e3b23c', '#8d6bb5', '#3aa7a0'][platz % 6]!;

function tafelBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5a3d27';
  g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#f3e3bd';
  g.fillRect(20, 20, 472, 344);
  g.fillStyle = '#3f2a18';
  g.textAlign = 'center';
  g.font = 'bold 76px system-ui, sans-serif';
  g.fillText('Turmbau', 256, 120);
  g.font = '40px system-ui, sans-serif';
  g.fillText('Richtig antworten,', 256, 215);
  g.fillText('höher bauen', 256, 270);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function Turm({ y, lageRef }: { y: (x: number, z: number) => number; lageRef: RefObject<TurmLage> }) {
  const gruppe = useRef<import('three').Group>(null);
  const schrift = useRef<import('three').Mesh>(null);
  const bloecke = useMemo(() => {
    const mesh = new InstancedMesh(new BoxGeometry(BLOCK_B, BLOCK_H * 0.94, BLOCK_B), new MeshLambertMaterial(), TURM_PLAETZE * HOECHSTE);
    const farbe = new Color();
    for (let p = 0; p < TURM_PLAETZE; p += 1) {
      for (let i = 0; i < HOECHSTE; i += 1) {
        // Jedes fünfte Stockwerk ist ein Lager und heller.
        farbe.set(turmFarbe(p)).offsetHSL(0, 0, (i + 1) % 5 === 0 ? 0.18 : i % 2 ? 0.04 : 0);
        mesh.setColorAt(p * HOECHSTE + i, farbe);
      }
    }
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  const bild = useMemo(tafelBild, []);
  useEffect(
    () => () => {
      bloecke.geometry.dispose();
      (bloecke.material as MeshLambertMaterial).dispose();
      bild.dispose();
    },
    [bloecke, bild],
  );
  const fuss = useMemo(() => SOCKEL.map(([x, z]) => y(x, z)), [y]);
  // Sockel, Pfosten und Tafelbrett in einem Netz: aus der Ferne sonst elf Zeichenaufrufe für ein paar Kästen.
  const holz = useMemo(() => {
    const teile: Teil[] = SOCKEL.map(([x, z], i) => [new BoxGeometry(BLOCK_B + 0.3, SOCKEL_H, BLOCK_B + 0.3), '#9c8f7a', [x, fuss[i]! + SOCKEL_H / 2, z]]);
    // Die Tafel steht um −90° gedreht: ihre Breite läuft entlang z.
    const ty = y(TAFEL.x, TAFEL.z);
    for (const dz of [-1.1, 1.1]) teile.push([new BoxGeometry(0.18, 1.4, 0.18), '#5a3d27', [TAFEL.x, ty + 0.7, TAFEL.z + dz]]);
    teile.push([new BoxGeometry(0.14, 1.9, 2.5), '#5a3d27', [TAFEL.x, ty + 1.95, TAFEL.z]]);
    return netz(teile);
  }, [y, fuss]);
  useEffect(() => () => holz.dispose(), [holz]);
  const botFiguren = useMemo(() => Array.from({ length: TURM_PLAETZE - 1 }, (_, i) => figureFromSeed(`turm-bot-${i + 1}`) ?? DEFAULT_FIGURE), []);
  const botPosen = useRef<AvatarPoseRefState[]>(
    Array.from({ length: TURM_PLAETZE - 1 }, () => ({ pos: [0, -100, 0], vel: [0, 0, 0], yaw: -Math.PI / 2, grounded: true, action: null, clip: 'stehen' })),
  );
  const botRefs = useMemo(() => botPosen.current.map((_, i) => ({ get current() { return botPosen.current[i]!; } }) as RefObject<AvatarPoseRefState>), []);
  const botGruppen = useRef<(import('three').Group | null)[]>([]);
  const hilfe = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    if (bloecke.instanceColor) bloecke.instanceColor.needsUpdate = true;
  }, [bloecke]);

  useFrame(({ camera }, dtRaw) => {
    const lage = lageRef.current;
    const nah = Math.hypot(camera.position.x - TURM_ORT.x, camera.position.z - TURM_ORT.z) < SICHTWEITE;
    if (gruppe.current) gruppe.current.visible = nah;
    // Die Schrift der Tafel ist von weiter weg nicht zu lesen.
    camera.getWorldPosition(kameraOrt);
    if (schrift.current) schrift.current.visible = Math.hypot(kameraOrt.x - TAFEL.x, kameraOrt.z - TAFEL.z) < SCHRIFT_SICHTWEITE;
    const dt = Math.min(dtRaw, 0.05);
    let n = 0;
    for (let p = 0; p < TURM_PLAETZE; p += 1) {
      const da = lage.aktiv && p < lage.ziel.length;
      const ziel = da ? lage.ziel[p]! : 0;
      // Hinauf gemächlich, der Sturz zum Lager schneller, aber sichtbar (kein tiefer Fall in einem Bild).
      const ist = lage.ist[p] ?? 0;
      const weg = ziel - ist;
      const schritt = (weg > 0 ? 3 : 8) * dt;
      lage.ist[p] = Math.abs(weg) <= schritt ? ziel : ist + Math.sign(weg) * schritt;
      const h = lage.ist[p]!;
      const [x, z] = SOCKEL[p]!;
      for (let i = 0; i < Math.ceil(h - 1e-6); i += 1) {
        // Das oberste Stockwerk fährt von unten aus dem Turm heraus.
        const oben = Math.min(h, i + 1);
        hilfe.position.set(x, fuss[p]! + SOCKEL_H + oben * BLOCK_H - BLOCK_H / 2, z);
        hilfe.updateMatrix();
        bloecke.setMatrixAt(p * HOECHSTE + i, hilfe.matrix);
        n = Math.max(n, p * HOECHSTE + i + 1);
      }
      // Unbenutzte Plätze des Turms verschwinden (Größe 0).
      hilfe.scale.set(0, 0, 0);
      hilfe.updateMatrix();
      for (let i = Math.ceil(h - 1e-6); i < HOECHSTE; i += 1) bloecke.setMatrixAt(p * HOECHSTE + i, hilfe.matrix);
      hilfe.scale.set(1, 1, 1);
      if (p > 0) {
        const pose = botPosen.current[p - 1]!;
        pose.pos = [x, fuss[p]! + SOCKEL_H + h * BLOCK_H, z];
        const g = botGruppen.current[p - 1];
        if (g) g.visible = da;
      }
    }
    bloecke.count = n;
    bloecke.instanceMatrix.needsUpdate = true;
  });

  return (
    <group ref={gruppe}>
      <mesh position={[TURM_ORT.x, y(TURM_ORT.x, TURM_ORT.z) + 0.04, TURM_ORT.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[11, 40]} />
        <meshLambertMaterial color="#cbbd9f" polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh geometry={holz}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh ref={schrift} position={[TAFEL.x - 0.08, y(TAFEL.x, TAFEL.z) + 1.95, TAFEL.z]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[2.4, 1.8]} />
        <meshBasicMaterial map={bild} />
      </mesh>
      <primitive object={bloecke} />
      {botRefs.map((ref, i) => (
        <group key={i} ref={(g) => void (botGruppen.current[i] = g)} visible={false}>
          <AvatarRig3D spec={botFiguren[i]!} poseRef={ref} quality="einfach" showPet={false} />
        </group>
      ))}
    </group>
  );
}

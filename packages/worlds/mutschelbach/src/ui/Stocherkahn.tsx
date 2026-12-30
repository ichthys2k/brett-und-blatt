/*
 * Die fahrenden Stocherkähne: der eigene samt Stange und (bei der Rundfahrt) dem Stocherer mit Strohhut, die Kähne der
 * anderen und die Ringe, wo die Stange ins Wasser fällt. Die Stange folgt dem Zustand aus `../stocherkahn/stochern.ts`.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry, Vector3 } from 'three';
import { WASSER_Y, BETT_Y } from '../geo/hoehe';
import { KAHN, STAND_Z, imKahnOrt } from '../stocherkahn/masse';
import { FALLEN, GRIFF, HEBEN, STANGE_QUER, type Kahn } from '../stocherkahn/stochern';
import { kahnGeo, stangeGeo } from './kahnModell';
import { netz } from './netz';
import type { KahnSzene } from './useStocherkahn';

const FREMDE_MAX = 6;
const HOCH = new Vector3(0, 1, 0);

const punkt = (k: { x: number; z: number; yaw: number }, quer: number, y: number, laengs: number, out: Vector3): Vector3 => {
  const [x, z] = imKahnOrt(k.x, k.z, k.yaw, quer, laengs);
  return out.set(x, WASSER_Y + y, z);
};

const misch = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));

/**
 * Wo Fuß und führende Hand der Stange sind. `selbst`: Man hält sie als Figur in der Kahnmitte, sonst steht der Stocherer
 * weiter außen an der Bordwand.
 */
function stangenLage(k: Kahn, selbst: boolean, fuss: Vector3, hand: Vector3): void {
  const handQuer = selbst ? -0.3 : -0.5;
  // Schleifend: hinter dem Kahn im Wasser, als Ruder nach links oder rechts gelegt.
  const schleif = () => {
    punkt(k, STANGE_QUER * 0.6 + k.ruder * 1.3, -0.5, STAND_Z - 3.6, fuss);
    punkt(k, handQuer, KAHN.stand + 0.95, STAND_Z, hand);
  };
  const oben = (y: number) => {
    punkt(k, STANGE_QUER, y, STAND_Z - 0.3, fuss);
    punkt(k, handQuer, GRIFF, STAND_Z, hand);
  };
  const imGrund = () => {
    fuss.set(k.fuss[0], BETT_Y, k.fuss[1]);
    punkt(k, handQuer, GRIFF, STAND_Z, hand);
  };
  switch (k.phase) {
    case 'ziehen':
      schleif();
      break;
    case 'ruht':
      oben(-0.3);
      break;
    case 'heben': {
      const t = k.t / HEBEN;
      const u = new Vector3();
      const v = new Vector3();
      schleif();
      u.copy(fuss);
      v.copy(hand);
      oben(1.1);
      fuss.lerpVectors(u, fuss, Math.min(1, t));
      hand.lerpVectors(v, hand, Math.min(1, t));
      break;
    }
    case 'fallen':
      oben(misch(1.1, BETT_Y - WASSER_Y, (k.t / FALLEN) ** 2));
      break;
    case 'druecken':
      imGrund();
      break;
    case 'steckt':
      imGrund();
      break;
  }
}

interface Mensch {
  wurzel: Group;
  rumpf: Group;
  arme: Mesh[];
}

/** Stocherer: Beine, vorgebeugter Oberkörper mit Ringelhemd und Strohhut, Arme bis an die Stange. */
function baueMensch(material: MeshStandardMaterial): Mensch {
  const wurzel = new Group();
  const beine = new Mesh(
    netz([
      [new BoxGeometry(0.15, 0.82, 0.17), '#31465f', [-0.14, 0.41, 0.08], [-0.1, 0, 0]],
      [new BoxGeometry(0.15, 0.82, 0.17), '#31465f', [0.14, 0.41, -0.12], [0.16, 0, 0]],
      [new BoxGeometry(0.18, 0.08, 0.28), '#c98d5a', [-0.14, 0.04, 0.16]],
      [new BoxGeometry(0.18, 0.08, 0.28), '#c98d5a', [0.14, 0.04, -0.14]],
    ]),
    material,
  );
  const rumpf = new Group();
  rumpf.position.y = 0.82;
  rumpf.add(
    new Mesh(
      netz([
        [new BoxGeometry(0.44, 0.56, 0.26), '#f4efe2', [0, 0.3, 0]],
        [new BoxGeometry(0.45, 0.07, 0.27), '#2b5d76', [0, 0.16, 0]],
        [new BoxGeometry(0.45, 0.07, 0.27), '#2b5d76', [0, 0.32, 0]],
        [new BoxGeometry(0.45, 0.07, 0.27), '#2b5d76', [0, 0.48, 0]],
        [new SphereGeometry(0.16, 12, 9), '#e8b48a', [0, 0.76, 0]],
        [new SphereGeometry(0.165, 12, 6, 0, Math.PI * 2, 0, 1.2), '#6b4426', [0, 0.78, -0.02]],
        [new CylinderGeometry(0.29, 0.29, 0.025, 14), '#e8cc7a', [0, 0.87, 0]],
        [new CylinderGeometry(0.14, 0.17, 0.13, 14), '#e8cc7a', [0, 0.94, 0]],
        [new CylinderGeometry(0.172, 0.172, 0.04, 14), '#b23a48', [0, 0.9, 0]],
      ]),
      material,
    ),
  );
  const armGeo = netz([
    [new CylinderGeometry(0.045, 0.06, 1, 7), '#e8b48a', [0, 0.5, 0]],
    [new CylinderGeometry(0.07, 0.066, 0.36, 7), '#f4efe2', [0, 0.18, 0]],
  ]);
  const arme = [new Mesh(armGeo, material), new Mesh(armGeo, material)];
  wurzel.add(beine, rumpf);
  return { wurzel, rumpf, arme };
}

export function Stocherkaehne({ szene }: { szene: KahnSzene }) {
  const teile = useMemo(() => {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide });
    const ringe = new MeshBasicMaterial({ color: '#eaf6ff', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide });
    const kahn = kahnGeo();
    const stange = stangeGeo();
    const ring = new RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2);
    return { material, ringe, kahn, stange, ring, mensch: baueMensch(material) };
  }, []);
  useEffect(
    () => () => {
      teile.material.dispose();
      teile.ringe.dispose();
      teile.kahn.dispose();
      teile.stange.dispose();
      teile.ring.dispose();
      teile.mensch.wurzel.traverse((o) => (o as Mesh).geometry?.dispose());
      teile.mensch.arme[0]!.geometry.dispose();
    },
    [teile],
  );
  const eigen = useRef<Mesh>(null);
  const stab = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const andere = useRef<(Group | null)[]>([]);
  const platsch = useRef({ stoss: 0, t: 9 });
  const v = useMemo(() => ({ fuss: new Vector3(), hand: new Vector3(), a: new Vector3(), b: new Vector3(), dir: new Vector3() }), []);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const fahrt = szene.ref.current;
    const m = teile.mensch;
    if (eigen.current && stab.current) eigen.current.visible = stab.current.visible = fahrt !== null;
    m.wurzel.visible = m.arme[0]!.visible = m.arme[1]!.visible = fahrt !== null && fahrt.tour !== null;
    if (fahrt && eigen.current && stab.current) {
      const k = fahrt.kahn;
      // Beim Stoßen nickt der Kahn leicht, sonst wiegt er sich.
      eigen.current.position.set(k.x, WASSER_Y + Math.sin(t * 1.7) * 0.012, k.z);
      eigen.current.rotation.set(k.phase === 'druecken' ? -0.006 : 0, k.yaw, Math.sin(t * 1.1) * 0.012);
      const selbst = fahrt.tour === null;
      stangenLage(k, selbst, v.fuss, v.hand);
      v.dir.subVectors(v.hand, v.fuss).normalize();
      // Vom Fuß aus entlang der Richtung durch die Hand.
      stab.current.position.copy(v.fuss).addScaledVector(v.dir, KAHN.stange / 2);
      stab.current.quaternion.setFromUnitVectors(HOCH, v.dir);
      if (!selbst) {
        // Der Stocherer steht neben der Stange und lehnt sich beim Drücken hinein.
        const druck = k.phase === 'druecken' ? Math.max(0, k.neigung) : 0;
        punkt(k, -0.12, KAHN.stand, STAND_Z + Math.sin(druck * 2.4) * 0.3, m.wurzel.position);
        m.wurzel.rotation.y = k.yaw - 1.15;
        m.rumpf.rotation.x = 0.08 + druck * 0.42;
        m.wurzel.updateMatrixWorld();
        const abstand = Math.max(0.1, v.hand.distanceTo(v.fuss));
        // Hand über Hand: die Griffe wandern beim Drücken die Stange hinauf.
        const wechsel = k.phase === 'druecken' ? (k.neigung * 3.2 + 1) % 1 : 0.5;
        m.arme.forEach((arm, i) => {
          m.rumpf.localToWorld(v.a.set(i ? 0.25 : -0.25, 0.5, 0.02));
          const griff = i === 0 ? abstand + wechsel * 0.45 : abstand - 0.45 + ((wechsel + 0.5) % 1) * 0.45;
          v.b.copy(v.fuss).addScaledVector(v.dir, griff).sub(v.a);
          const lang = Math.min(0.85, v.b.length());
          arm.position.copy(v.a);
          arm.quaternion.setFromUnitVectors(HOCH, v.b.normalize());
          arm.scale.set(1, lang, 1);
        });
      }
      if (k.stoesse !== platsch.current.stoss) {
        platsch.current = { stoss: k.stoesse, t: 0 };
        if (ring.current) punkt(k, STANGE_QUER, 0.02, STAND_Z - 0.45, ring.current.position);
      }
    }
    platsch.current.t += dt;
    if (ring.current) {
      const alter = platsch.current.t / 1.4;
      ring.current.visible = fahrt !== null && alter < 1;
      ring.current.scale.setScalar(0.2 + alter * 1.3);
      teile.ringe.opacity = Math.max(0, 0.7 * (1 - alter));
    }
    let n = 0;
    for (const b of szene.fremde.current.values()) {
      const g = andere.current[n];
      if (!g) break;
      g.visible = true;
      g.position.set(b.x, WASSER_Y + Math.sin(t * 1.6 + n) * 0.015, b.z);
      g.rotation.y = b.yaw;
      // Wer selbst stochert, hält die Stange in der Hand.
      g.children[1]!.visible = !b.sitzt;
      n += 1;
    }
    for (; n < FREMDE_MAX; n += 1) if (andere.current[n]) andere.current[n]!.visible = false;
  });

  return (
    <>
      <mesh ref={eigen} geometry={teile.kahn} material={teile.material} visible={false} />
      <mesh ref={stab} geometry={teile.stange} material={teile.material} visible={false} frustumCulled={false} />
      <mesh ref={ring} geometry={teile.ring} material={teile.ringe} visible={false} />
      <primitive object={teile.mensch.wurzel} />
      <primitive object={teile.mensch.arme[0]!} />
      <primitive object={teile.mensch.arme[1]!} />
      {Array.from({ length: FREMDE_MAX }, (_, i) => (
        <group key={i} ref={(g) => void (andere.current[i] = g)} visible={false}>
          <mesh geometry={teile.kahn} material={teile.material} />
          <mesh geometry={teile.stange} material={teile.material} position={[-0.55, 0.75, STAND_Z - 1.6]} rotation={[0.95, 0, 0]} />
        </group>
      ))}
    </>
  );
}

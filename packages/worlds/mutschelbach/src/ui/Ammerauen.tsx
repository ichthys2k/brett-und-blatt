/*
 * Zeichnet die Ammerauen (`../ammerauenNetz.ts`): je Ort ein Netz, ein gemeinsames Leuchten der Fenster am Abend und
 * Rauch über den Schornsteinen. Aus der Ferne ist nichts davon sichtbar.
 */
import { STIMMUNG_STANDARD, himmelBei, type Stimmung } from '@brett-und-blatt/weltbau';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Matrix4, MeshBasicMaterial, MeshLambertMaterial, type Group, type InstancedMesh } from 'three';
import { AMMER_MITTE } from '../ammerauen';
import { ammerNetze, type Netz } from '../ammerauenNetz';
import type { Relief } from '../relief';
import { gelaendeStoff } from './gelaendeStoff';

/** So nah (Meter von der Mitte) muss man sein, damit die Orte gezeichnet werden. */
const WEITE = 900;
const WEITE_RAUCH = 320;
const PUFFS = 3;
/** Glas am Tag und Licht am Abend. */
const TAG = new Color('#5d7f96');
const NACHT = new Color('#ffd27a');

function geometrie(netz: Netz): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(netz.positions), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(netz.normals), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(netz.colors), 3));
  g.computeBoundingSphere();
  return g;
}

/** Grasdächer tragen die Felder des Geländes (überall Wiese) und damit denselben Stoff wie der Boden. */
function grasGeometrie(netz: Netz): BufferGeometry {
  const g = geometrie(netz);
  const farbe = g.getAttribute('color');
  for (const name of ['aWiese', 'aAcker', 'aFels']) g.setAttribute(name, farbe);
  g.setAttribute('aFelder', new BufferAttribute(new Float32Array(farbe.count * 4).fill(-1), 4));
  return g;
}

export function Ammerauen({ relief, focusRef, stimmung, detail = true }: { relief: Relief; focusRef: RefObject<{ pos: readonly number[] }>; stimmung?: Stimmung; detail?: boolean }) {
  const fein = !useSchlichterBoden();
  const gruppe = useRef<Group>(null);
  const rauch = useRef<InstancedMesh>(null);
  const da = useMemo(() => {
    const { gruppen, rauch: kamine } = ammerNetze(relief.y);
    const licht = gruppen.flatMap((g) => (g.licht.dreiecke ? [{ id: g.id, g: geometrie(g.licht) }] : []));
    const gras = gruppen.flatMap((g) => (g.gras.dreiecke ? [{ id: g.id, g: grasGeometrie(g.gras) }] : []));
    return { fest: gruppen.map((g) => ({ id: g.id, g: geometrie(g.fest) })), licht, gras, kamine };
  }, [relief]);
  const stoffe = useMemo(
    () => ({
      fest: new MeshLambertMaterial({ vertexColors: true }),
      licht: new MeshBasicMaterial({ color: TAG, toneMapped: false }),
      rauch: new MeshBasicMaterial({ color: '#eef0f0', transparent: true, opacity: 0.3, depthWrite: false }),
      puff: new IcosahedronGeometry(1, 1),
    }),
    [],
  );
  useEffect(() => () => [...da.fest, ...da.licht, ...da.gras].forEach(({ g }) => g.dispose()), [da]);
  const boden = useMemo(() => gelaendeStoff(detail, fein), [detail, fein]);
  useEffect(() => () => boden.dispose(), [boden]);
  useEffect(() => () => Object.values(stoffe).forEach((s) => s.dispose()), [stoffe]);
  const naechste = useRef(0);
  const m = useMemo(() => new Matrix4(), []);
  useFrame(({ clock }) => {
    const pos = focusRef.current?.pos;
    if (!pos || !gruppe.current) return;
    const weit = Math.hypot(pos[0]! - AMMER_MITTE.x, pos[2]! - AMMER_MITTE.z);
    gruppe.current.visible = weit < WEITE;
    if (!gruppe.current.visible) return;
    const jetzt = Date.now();
    if (jetzt >= naechste.current) {
      naechste.current = jetzt + 1000;
      const dunkel = Math.min(1, himmelBei((stimmung ?? STIMMUNG_STANDARD).zeit, { wolken: 0, regen: 0, schnee: 0, nebel: 0, sand: 0 }, jetzt).sterne * 1.6);
      stoffe.licht.color.copy(TAG).lerp(NACHT, dunkel);
    }
    const netz = rauch.current;
    if (!netz) return;
    netz.visible = weit < WEITE_RAUCH;
    if (!netz.visible) return;
    const t = clock.elapsedTime;
    da.kamine.forEach(([x, y, z], i) => {
      for (let k = 0; k < PUFFS; k += 1) {
        const a = (t * 0.22 + k / PUFFS + i * 0.37) % 1;
        const r = 0.12 + a * 0.3;
        m.makeScale(r, r, r).setPosition(x + a * 1.3, y + a * 2.6, z + Math.sin(a * 5 + i) * 0.3);
        netz.setMatrixAt(i * PUFFS + k, m);
      }
    });
    netz.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={gruppe} visible={false}>
      {da.fest.map(({ id, g }) => (
        <mesh key={id} geometry={g} material={stoffe.fest} />
      ))}
      {da.gras.map(({ id, g }) => (
        <mesh key={id} geometry={g} material={boden} />
      ))}
      {da.licht.map(({ id, g }) => (
        <mesh key={id} geometry={g} material={stoffe.licht} />
      ))}
      <instancedMesh ref={rauch} args={[stoffe.puff, stoffe.rauch, da.kamine.length * PUFFS]} frustumCulled={false} />
    </group>
  );
}

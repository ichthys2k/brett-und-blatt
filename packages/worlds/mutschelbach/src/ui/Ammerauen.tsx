/*
 * Zeichnet die Ammerauen (`../ammerauenNetz.ts`): je Ort ein Netz, ein gemeinsames Leuchten der Fenster am Abend, Rauch über
 * den Schornsteinen und das Mühlrad. Ferne Orte bleiben unsichtbar; auf niedrigen Grafikstufen gilt die sparsame Fassung
 * (weniger Ecken und Kleinzeug, kurze Sicht, kein Rauch).
 */
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { STIMMUNG_STANDARD, himmelBei, type Stimmung } from '@brett-und-blatt/weltbau';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Matrix4, MeshBasicMaterial, MeshLambertMaterial, type Group, type InstancedMesh, type Mesh } from 'three';
import { AMMER_MITTE, MUEHLE_POLTRINGEN } from '../ammerauen';
import { Netz } from '../ammerNetzBasis';
import { ammerNetze } from '../ammerauenNetz';
import type { Relief } from '../relief';
import { gelaendeStoff } from './gelaendeStoff';

/** So nah (Meter von der Mitte) muss man sein, damit überhaupt etwas geprüft wird. */
const WEITE_TAL = 1100;
/** Sichtweite vom Rand eines Ortes: auf niedrigen Stufen und sonst (dort mal der Faktor der Stufe). */
const WEITE_KNAPP = 130;
const WEITE = 520;
const WEITE_RAUCH = 200;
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

/** Das Wasserrad: zwei Reifen, Speichen und Schaufeln in der x-y-Ebene, um die eigene Mitte. */
function radNetz(r: number): Netz {
  const n = new Netz();
  const k = 10;
  const pt = (i: number, s: number, z: number): [number, number, number] => [Math.cos((i / k) * Math.PI * 2) * s, Math.sin((i / k) * Math.PI * 2) * s, z];
  for (let i = 0; i < k; i += 1) {
    for (const z of [-0.6, 0.6]) {
      n.quad(pt(i, r - 0.3, z), pt(i, r, z), pt(i + 1, r, z), pt(i + 1, r - 0.3, z), '#6b4a32');
      n.quad(pt(i + 1, r - 0.3, z), pt(i + 1, r, z), pt(i, r, z), pt(i, r - 0.3, z), '#6b4a32');
    }
    // Schaufel, von beiden Seiten sichtbar, und zur Nabe eine Speiche.
    const [a, b, c, d] = [pt(i, r - 0.45, -0.6), pt(i, r + 0.25, -0.6), pt(i, r + 0.25, 0.6), pt(i, r - 0.45, 0.6)];
    n.quad(a, b, c, d, '#8a6440');
    n.quad(d, c, b, a, '#8a6440');
    const quer = [-Math.sin((i / k) * Math.PI * 2) * 0.08, Math.cos((i / k) * Math.PI * 2) * 0.08] as const;
    const [ex, ey] = pt(i, r - 0.2, 0);
    n.quad([quer[0], quer[1], 0.65], [-quer[0], -quer[1], 0.65], [ex - quer[0], ey - quer[1], 0.65], [ex + quer[0], ey + quer[1], 0.65], '#7a5233');
  }
  n.box(-0.2, -0.2, -1.6, 0.2, 0.2, 0.75, '#3a3a3e');
  return n;
}

export function Ammerauen({ relief, focusRef, stimmung, detail = true }: { relief: Relief; focusRef: RefObject<{ pos: readonly number[] }>; stimmung?: Stimmung; detail?: boolean }) {
  const fein = !useSchlichterBoden();
  const { stufe, weite: faktor } = useGrafik();
  // Niedrige Stufen (Kindle, „Sparsam“) und die Brille.
  const knapp = !detail || stufe <= 1;
  const gruppe = useRef<Group>(null);
  const orte = useRef<(Group | null)[]>([]);
  const rauch = useRef<InstancedMesh>(null);
  const rad = useRef<Mesh>(null);
  const da = useMemo(() => {
    const { gruppen, rauch: kamine } = ammerNetze(relief.y, knapp);
    const teile = gruppen.map((o) => {
      const fest = geometrie(o.fest);
      return { id: o.id, fest, licht: o.licht.dreiecke ? geometrie(o.licht) : null, gras: o.gras.dreiecke ? grasGeometrie(o.gras) : null, kugel: fest.boundingSphere! };
    });
    return { teile, kamine, rad: geometrie(radNetz(MUEHLE_POLTRINGEN.rad.r)) };
  }, [relief, knapp]);
  const stoffe = useMemo(
    () => ({
      fest: new MeshLambertMaterial({ vertexColors: true }),
      licht: new MeshBasicMaterial({ color: TAG, toneMapped: false }),
      rauch: new MeshBasicMaterial({ color: '#eef0f0', transparent: true, opacity: 0.3, depthWrite: false }),
      puff: new IcosahedronGeometry(1, 1),
    }),
    [],
  );
  useEffect(() => () => [da.rad, ...da.teile.flatMap((t) => [t.fest, t.licht, t.gras])].forEach((g) => g?.dispose()), [da]);
  useEffect(() => () => Object.values(stoffe).forEach((s) => s.dispose()), [stoffe]);
  const boden = useMemo(() => gelaendeStoff(detail, fein), [detail, fein]);
  useEffect(() => () => boden.dispose(), [boden]);
  const naechste = useRef(0);
  const m = useMemo(() => new Matrix4(), []);
  useFrame(({ clock }, dt) => {
    const pos = focusRef.current?.pos;
    if (!pos || !gruppe.current) return;
    const [px, pz] = [pos[0]!, pos[2]!];
    gruppe.current.visible = Math.hypot(px - AMMER_MITTE.x, pz - AMMER_MITTE.z) < WEITE_TAL;
    if (!gruppe.current.visible) return;
    const sicht = knapp ? WEITE_KNAPP : WEITE * faktor;
    da.teile.forEach((t, i) => {
      const g = orte.current[i];
      if (g) g.visible = Math.hypot(px - t.kugel.center.x, pz - t.kugel.center.z) - t.kugel.radius < sicht;
    });
    if (rad.current && Math.hypot(px - MUEHLE_POLTRINGEN.rad.x, pz - MUEHLE_POLTRINGEN.rad.z) < sicht) rad.current.rotation.z -= dt * 0.7;
    const jetzt = Date.now();
    if (jetzt >= naechste.current) {
      naechste.current = jetzt + 1000;
      const dunkel = Math.min(1, himmelBei((stimmung ?? STIMMUNG_STANDARD).zeit, { wolken: 0, regen: 0, schnee: 0, nebel: 0, sand: 0 }, jetzt).sterne * 1.6);
      stoffe.licht.color.copy(TAG).lerp(NACHT, dunkel);
    }
    const netz = rauch.current;
    if (!netz) return;
    const t = clock.elapsedTime;
    let belegt = 0;
    da.kamine.forEach(([x, y, z], i) => {
      if (Math.hypot(px - x, pz - z) > WEITE_RAUCH) return;
      for (let k = 0; k < PUFFS; k += 1) {
        const a = (t * 0.22 + k / PUFFS + i * 0.37) % 1;
        const r = 0.12 + a * 0.3;
        m.makeScale(r, r, r).setPosition(x + a * 1.3, y + a * 2.6, z + Math.sin(a * 5 + i) * 0.3);
        netz.setMatrixAt(belegt, m);
        belegt += 1;
      }
    });
    netz.count = belegt;
    netz.visible = belegt > 0;
    netz.instanceMatrix.needsUpdate = true;
  });
  const { rad: achse, quer } = MUEHLE_POLTRINGEN;
  return (
    <group ref={gruppe} visible={false}>
      {da.teile.map((t, i) => (
        <group key={t.id} ref={(g) => void (orte.current[i] = g)} visible={false}>
          <mesh geometry={t.fest} material={stoffe.fest} />
          {t.gras && <mesh geometry={t.gras} material={boden} />}
          {t.licht && <mesh geometry={t.licht} material={stoffe.licht} />}
          {t.id === 'poltringen' && (
            <group position={[achse.x, achse.y, achse.z]} rotation={[0, Math.atan2(quer[0], quer[1]), 0]}>
              <mesh ref={rad} geometry={da.rad} material={stoffe.fest} />
            </group>
          )}
        </group>
      ))}
      {!knapp && <instancedMesh ref={rauch} args={[stoffe.puff, stoffe.rauch, da.kamine.length * PUFFS]} frustumCulled={false} />}
    </group>
  );
}

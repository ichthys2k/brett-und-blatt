/*
 * Zeichnet eine Nebenwelt (#2258) und die Öffnungen der Tore. Alles Eigene ist instanziert (ein Zeichenaufruf je Art),
 * die Kenney-Teile verschmelzen zu wenigen Netzen; so bleibt jede Szene weit unter dem Budget der Brille.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, Quaternion, SphereGeometry, Vector3, type InstancedMesh, type Material, type Group } from 'three';
import { stubenNetz } from '../nebenwelt/stuben';
import { geometrie } from './Fachwerk';
import { fachwerkAtlas } from './fachwerkAtlas';
import type { Bahn, Kleinding, Nebenwelt } from '../nebenwelt/typen';
import type { NebenTor } from '../nebenwelt/tore';
import { SchilderZeichnung } from './Schilder';

const EBEN = { y: () => 0 };
const KEINE_TISCHE: readonly never[] = [];

/** Verschmilzt einfache Körper zu einem Netz mit Eckpunktfarben. */
function verschmelzen(teile: readonly { geo: BufferGeometry; farbe: string; pos: [number, number, number]; drehen?: [number, number, number] }[]): BufferGeometry {
  const pos: number[] = [];
  const normal: number[] = [];
  const farben: number[] = [];
  for (const t of teile) {
    const g = t.geo.index ? t.geo.toNonIndexed() : t.geo.clone();
    g.applyMatrix4(new Matrix4().compose(new Vector3(...t.pos), new Quaternion().setFromEuler(new Euler(...(t.drehen ?? [0, 0, 0]))), new Vector3(1, 1, 1)));
    const c = new Color(t.farbe);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i += 1) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      farben.push(c.r, c.g, c.b);
    }
    g.dispose();
    t.geo.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  out.setAttribute('color', new BufferAttribute(new Float32Array(farben), 3));
  return out;
}

function useEntsorgen(geo: BufferGeometry, material: Material): void {
  useEffect(
    () => () => {
      geo.dispose();
      material.dispose();
    },
    [geo, material],
  );
}

/** Ruhende Dinge: einmal gesetzt, je Stück eine Farbe. */
function Haufen({ dinge, geo, material }: { dinge: readonly Kleinding[]; geo: BufferGeometry; material: Material }) {
  const ref = useRef<InstancedMesh>(null);
  useEntsorgen(geo, material);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion();
    const c = new Color();
    dinge.forEach((d, i) => {
      q.setFromEuler(new Euler(0, i * 2.4, 0));
      mesh.setMatrixAt(i, m.compose(new Vector3(d.x, d.y, d.z), q, new Vector3(d.s, d.s, d.s)));
      mesh.setColorAt(i, c.set(d.farbe));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [dinge]);
  if (dinge.length === 0) return null;
  return <instancedMesh ref={ref} args={[geo, material, dinge.length]} />;
}

type Lage = (i: number, sek: number, pos: Vector3, dreh: Euler) => void;

/** Bewegte Dinge: Lage je Bild allein aus der Uhr, für alle gleich. */
function Schwarm({ zahl, geo, material, lage }: { zahl: number; geo: BufferGeometry; material: Material; lage: Lage }) {
  const ref = useRef<InstancedMesh>(null);
  useEntsorgen(geo, material);
  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), e: new Euler(0, 0, 0, 'YXZ'), eins: new Vector3(1, 1, 1) }), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    // Sekunden seit Mitternacht (UTC): klein genug für genaue Winkel.
    const sek = (Date.now() % 86_400_000) / 1000;
    for (let i = 0; i < zahl; i += 1) {
      tmp.e.set(0, 0, 0);
      lage(i, sek, tmp.p, tmp.e);
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q.setFromEuler(tmp.e), tmp.eins));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, material, zahl]} frustumCulled={false} />;
}

/** Punkt auf der Bahn; `yaw` zeigt in Flugrichtung. */
function aufBahn(b: Bahn, sek: number, pos: Vector3, dreh: Euler): number {
  const a = (sek * b.tempo + b.phase) * Math.PI * 2;
  pos.set(b.x + Math.cos(a) * b.r, b.y, b.z + Math.sin(a) * b.r);
  dreh.y = Math.atan2(-Math.sin(a) * Math.sign(b.tempo), Math.cos(a) * Math.sign(b.tempo));
  return a;
}

/** Ein Dreiecksflügel, an der Wurzel im Ursprung, nach `seite` gestreckt. */
function fluegel(seite: number, spann: number, tiefe: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, tiefe / 2, seite * spann, 0, 0, 0, 0, -tiefe / 2]), 3));
  g.computeVertexNormals();
  return g;
}

function Fledermaeuse({ bahnen }: { bahnen: readonly Bahn[] }) {
  const teile = useMemo(() => {
    const haut = () => new MeshBasicMaterial({ color: '#0d0a12', side: DoubleSide });
    const rumpf = verschmelzen([
      { geo: new SphereGeometry(0.16, 6, 4), farbe: '#241a2e', pos: [0, 0, 0] },
      { geo: new SphereGeometry(0.11, 6, 4), farbe: '#241a2e', pos: [0, 0.05, 0.17] },
      { geo: new ConeGeometry(0.04, 0.12, 4), farbe: '#3a2c48', pos: [-0.06, 0.18, 0.17] },
      { geo: new ConeGeometry(0.04, 0.12, 4), farbe: '#3a2c48', pos: [0.06, 0.18, 0.17] },
    ]);
    return { rumpf, rumpfMat: new MeshStandardMaterial({ vertexColors: true }), links: fluegel(-1, 0.62, 0.34), rechts: fluegel(1, 0.62, 0.34), l: haut(), r: haut() };
  }, []);
  const lagen = useMemo(() => {
    const lage = (seite: number): Lage => (i, sek, pos, dreh) => {
      const b = bahnen[i]!;
      aufBahn(b, sek, pos, dreh);
      pos.y += Math.sin(sek * 2.3 + i) * 0.35;
      dreh.z = seite * Math.sin(sek * 17 + i * 1.7) * 0.8;
    };
    return { rumpf: lage(0), links: lage(-1), rechts: lage(1) };
  }, [bahnen]);
  if (bahnen.length === 0) return null;
  return (
    <>
      <Schwarm zahl={bahnen.length} geo={teile.rumpf} material={teile.rumpfMat} lage={lagen.rumpf} />
      <Schwarm zahl={bahnen.length} geo={teile.links} material={teile.l} lage={lagen.links} />
      <Schwarm zahl={bahnen.length} geo={teile.rechts} material={teile.r} lage={lagen.rechts} />
    </>
  );
}

function Marienkaefer({ bahnen }: { bahnen: readonly Bahn[] }) {
  const { geo, material } = useMemo(() => {
    const punkt = (x: number, y: number, z: number) => ({ geo: new SphereGeometry(0.13, 6, 4), farbe: '#17130f', pos: [x, y, z] as [number, number, number] });
    const kuppel = new SphereGeometry(0.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const g = verschmelzen([
      { geo: kuppel, farbe: '#d9342b', pos: [0, 0.18, 0] },
      { geo: new SphereGeometry(0.33, 8, 5), farbe: '#17130f', pos: [0, 0.32, 0.68] },
      { geo: new BoxGeometry(0.05, 0.04, 1.3), farbe: '#17130f', pos: [0, 0.885, -0.02] },
      punkt(-0.34, 0.74, 0.18), punkt(0.34, 0.74, 0.18), punkt(-0.44, 0.6, -0.3), punkt(0.44, 0.6, -0.3), punkt(-0.18, 0.79, -0.33), punkt(0.18, 0.79, -0.33),
      ...[-0.4, 0, 0.4].flatMap((z) => [-1, 1].map((s) => ({ geo: new BoxGeometry(0.5, 0.07, 0.07), farbe: '#17130f', pos: [s * 0.72, 0.1, z] as [number, number, number], drehen: [0, 0, -s * 0.35] as [number, number, number] }))),
    ]);
    return { geo: g, material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }) };
  }, []);
  const lage = useMemo<Lage>(() => (i, sek, pos, dreh) => void aufBahn(bahnen[i]!, sek, pos, dreh), [bahnen]);
  if (bahnen.length === 0) return null;
  return <Schwarm zahl={bahnen.length} geo={geo} material={material} lage={lage} />;
}

function Libellen({ bahnen }: { bahnen: readonly Bahn[] }) {
  const teile = useMemo(
    () => ({
      rumpf: verschmelzen([
        { geo: new CylinderGeometry(0.07, 0.04, 1.3, 6), farbe: '#1f8f9c', pos: [0, 0, -0.35], drehen: [Math.PI / 2, 0, 0] },
        { geo: new SphereGeometry(0.18, 8, 6), farbe: '#22b3a6', pos: [0, 0, 0.35] },
        { geo: new SphereGeometry(0.1, 6, 4), farbe: '#14222c', pos: [-0.12, 0.05, 0.5] },
        { geo: new SphereGeometry(0.1, 6, 4), farbe: '#14222c', pos: [0.12, 0.05, 0.5] },
      ]),
      rumpfMat: new MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }),
      schwingen: verschmelzen([-1, 1].flatMap((s) => [0.16, -0.16].map((z) => ({ geo: fluegel(s, 1.1, 0.26), farbe: '#e8fbff', pos: [0, 0.1, z] as [number, number, number] })))),
      schwingenMat: new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false, forceSinglePass: true }),
    }),
    [],
  );
  const lage = useMemo<Lage>(
    () => (i, sek, pos, dreh) => {
      aufBahn(bahnen[i]!, sek, pos, dreh);
      pos.y += Math.sin(sek * 3 + i * 2) * 0.3;
    },
    [bahnen],
  );
  if (bahnen.length === 0) return null;
  return (
    <>
      <Schwarm zahl={bahnen.length} geo={teile.rumpf} material={teile.rumpfMat} lage={lage} />
      <Schwarm zahl={bahnen.length} geo={teile.schwingen} material={teile.schwingenMat} lage={lage} />
    </>
  );
}

function Ameisen({ ameisen }: { ameisen: NonNullable<Nebenwelt['ameisen']> }) {
  const { geo, material } = useMemo(() => {
    const g = verschmelzen([
      { geo: new SphereGeometry(0.2, 7, 5), farbe: '#4a2618', pos: [0, 0.28, -0.34] },
      { geo: new SphereGeometry(0.12, 6, 4), farbe: '#5c2f1c', pos: [0, 0.25, -0.02] },
      { geo: new SphereGeometry(0.15, 7, 5), farbe: '#4a2618', pos: [0, 0.3, 0.26] },
      ...[-0.16, 0, 0.16].flatMap((z) => [-1, 1].map((s) => ({ geo: new BoxGeometry(0.34, 0.035, 0.035), farbe: '#2a150d', pos: [s * 0.22, 0.14, z] as [number, number, number], drehen: [0, 0, -s * 0.55] as [number, number, number] }))),
      ...[-1, 1].map((s) => ({ geo: new BoxGeometry(0.02, 0.02, 0.26), farbe: '#2a150d', pos: [s * 0.08, 0.42, 0.46] as [number, number, number], drehen: [-0.4, s * 0.4, 0] as [number, number, number] })),
    ]);
    return { geo: g, material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }) };
  }, []);
  const lage = useMemo<Lage>(() => {
    const { weg, zahl } = ameisen;
    const laengen = weg.map((p, i) => Math.hypot(weg[(i + 1) % weg.length]![0] - p[0], weg[(i + 1) % weg.length]![1] - p[1]));
    const lang = laengen.reduce((a, b) => a + b, 0);
    return (i, sek, pos, dreh) => {
      let rest = (sek * 0.9 + (i / zahl) * lang) % lang;
      let k = 0;
      while (k < weg.length - 1 && rest > laengen[k]!) rest -= laengen[k++]!;
      const [a, b] = [weg[k]!, weg[(k + 1) % weg.length]!];
      const f = rest / laengen[k]!;
      // Leicht neben der Linie, damit es keine Perlenkette wird.
      const quer = Math.sin(i * 12.9) * 0.35;
      const [dx, dz] = [(b[0] - a[0]) / laengen[k]!, (b[1] - a[1]) / laengen[k]!];
      pos.set(a[0] + (b[0] - a[0]) * f - dz * quer, Math.abs(Math.sin(sek * 9 + i)) * 0.03, a[1] + (b[1] - a[1]) * f + dx * quer);
      dreh.y = Math.atan2(dx, dz);
    };
  }, [ameisen]);
  return <Schwarm zahl={ameisen.zahl} geo={geo} material={material} lage={lage} />;
}

const leuchtend = () => new MeshBasicMaterial({ toneMapped: false });

/** Das Innere eines Hauses (`nebenwelt/stuben.ts`): ein Netz mit dem Atlas der Fachwerkhäuser. */
function Stube({ nummer }: { nummer: number }) {
  const netz = useMemo(() => {
    const g = geometrie([stubenNetz(nummer)]);
    const m = new Mesh(g, new MeshStandardMaterial({ map: fachwerkAtlas(), vertexColors: true, side: DoubleSide, roughness: 1 }));
    return m;
  }, [nummer]);
  useEffect(
    () => () => {
      netz.geometry.dispose();
      netz.material.dispose();
    },
    [netz],
  );
  return <primitive object={netz} />;
}

export function NebenweltZeichnung({ welt, focusRef }: { welt: Nebenwelt; focusRef: RefObject<{ pos: readonly [number, number, number] } | null> }) {
  const formen = useMemo(() => {
    const kristall = new OctahedronGeometry(0.45, 0);
    kristall.scale(0.6, 1.8, 0.6);
    const pilz = verschmelzen([
      { geo: new CylinderGeometry(0.05, 0.08, 0.4, 5), farbe: '#b9c9c4', pos: [0, 0.2, 0] },
      { geo: new SphereGeometry(0.24, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), farbe: '#ffffff', pos: [0, 0.38, 0] },
    ]);
    const zapfen = new ConeGeometry(0.45, 2.2, 6);
    zapfen.rotateX(Math.PI);
    zapfen.translate(0, -1.1, 0);
    return {
      kristall,
      kristallMat: leuchtend(),
      pilz,
      pilzMat: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, userData: { glut: 1.9 } }),
      zapfen,
      zapfenMat: new MeshStandardMaterial({ roughness: 1, flatShading: true }),
      tropfen: new SphereGeometry(1, 12, 8),
      tropfenMat: new MeshStandardMaterial({ transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.1, emissive: '#24566a', depthWrite: false }),
    };
  }, [welt]);
  const [mx, mz] = welt.mitte;
  const kante = welt.halb * 2 + 20;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[mx, 0, mz]}>
        <planeGeometry args={[kante, kante]} />
        <meshStandardMaterial color={welt.boden} roughness={1} />
      </mesh>
      {welt.decke !== undefined && (
        // Nur von unten zu sehen.
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[mx, welt.decke, mz]}>
          <planeGeometry args={[kante, kante]} />
          <meshStandardMaterial color="#3d332e" roughness={1} />
        </mesh>
      )}
      {welt.wasser.map((w) => (
        <mesh key={`${w.x},${w.z}`} rotation={[-Math.PI / 2, 0, 0]} position={[w.x, 0.03, w.z]}>
          <circleGeometry args={[w.r, 32]} />
          <meshBasicMaterial color={w.farbe} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      ))}
      {welt.stube !== undefined && <Stube nummer={welt.stube} />}
      <Haufen dinge={welt.kristalle} geo={formen.kristall} material={formen.kristallMat} />
      <Haufen dinge={welt.glimmen} geo={formen.pilz} material={formen.pilzMat} />
      <Haufen dinge={welt.zapfen} geo={formen.zapfen} material={formen.zapfenMat} />
      <Haufen dinge={welt.tropfen} geo={formen.tropfen} material={formen.tropfenMat} />
      <Fledermaeuse bahnen={welt.fledermaeuse} />
      <Marienkaefer bahnen={welt.kaefer} />
      <Libellen bahnen={welt.libellen} />
      {welt.ameisen && <Ameisen ameisen={welt.ameisen} />}
      {welt.lichter.map((l) => (
        <pointLight key={`${l.x},${l.z}`} position={[l.x, l.y, l.z]} color={l.farbe} intensity={l.stark} distance={l.weite} />
      ))}
      <Suspense fallback={null}>
        <KenneyMerged placements={welt.teile} cellSize={400} focusRef={focusRef} />
        <SchilderZeichnung relief={EBEN} tische={KEINE_TISCHE} weitere={welt.schilder} mitStadt={false} />
      </Suspense>
    </group>
  );
}

const TOR_SICHTWEITE = 130;
const kameraOrt = new Vector3();

/**
 * Die Öffnung eines Tors: ein dunkler Höhlenschlund (drinnen: Tageslicht) oder der leuchtende Ring des Schrumpftors.
 * `drinnen`: der Weg zurück in der Szene.
 */
export function TorOeffnung({ welt, x, y, z, drehung, drinnen = false }: Pick<NebenTor, 'welt' | 'x' | 'z' | 'drehung'> & { y: number; drinnen?: boolean }) {
  const rad = (drehung * Math.PI) / 180;
  const gruppe = useRef<Group>(null);
  // Weit weg ist die Öffnung nicht zu erkennen, kostet aber Zeichenaufrufe.
  useFrame(({ camera }) => {
    if (!gruppe.current) return;
    camera.getWorldPosition(kameraOrt);
    gruppe.current.visible = Math.hypot(kameraOrt.x - x, kameraOrt.z - z) < TOR_SICHTWEITE;
  });
  if (welt === 'hoehlen') {
    return (
      <group ref={gruppe} position={[x, y, z]} rotation={[0, rad, 0]}>
        <mesh position={[0, 2.05, -0.55]}>
          <planeGeometry args={[3.6, 4.3]} />
          <meshBasicMaterial color={drinnen ? '#dff1ff' : '#0b0910'} side={DoubleSide} toneMapped={false} />
        </mesh>
      </group>
    );
  }
  return (
    <group ref={gruppe} position={[x, y + 2.1, z]} rotation={[0, rad, 0]}>
      <mesh>
        <torusGeometry args={[1.8, 0.16, 10, 40]} />
        <meshBasicMaterial color="#c77dff" toneMapped={false} userData={{ glut: 2.4 }} />
      </mesh>
      <mesh>
        <circleGeometry args={[1.66, 32]} />
        <meshBasicMaterial color={drinnen ? '#bfe3f2' : '#b8f29a'} transparent opacity={0.45} side={DoubleSide} depthWrite={false} forceSinglePass />
      </mesh>
    </group>
  );
}

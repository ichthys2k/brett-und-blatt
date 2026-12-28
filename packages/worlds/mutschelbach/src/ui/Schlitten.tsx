/* Zeichnet die Schlittenbahn (Schneerinne, Tore, Stangen, Tannen), den Schlitten, den Geist und den aufgewirbelten Schnee. */
import { useFrame } from '@react-three/fiber';
import { fingerGeraet } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { fleckTeile } from '@brett-und-blatt/welt3d/stoffe';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Points,
  PointsMaterial,
  type Group,
} from 'three';
import { BREITE, flaeche, punktBei, weltOrt, type Bahn } from '../schlitten/bahn';
import { greifStation } from '../greifen';
import { TAKT, START_S, haltung, zielS } from '../schlitten/fahrt';
import { BERG, TAL } from '../schlitten/gondel';
import { sterne } from '../schlitten/rennen';
import { schlichterStoff, schneeAus, schneeStoff } from './schneeStoff';
import { GEIST_TAKTE, schlittenOrt, type SchlittenLage } from './useSchlitten';
import { FAHRER_MAX } from '../schlitten/gemeinsam';

const QUER = [-9, -8, -7, -6, -4.5, -2.5, -0.8, 0.8, 2.5, 4.5, 6, 7, 8, 9];

function rinne(bahn: Bahn): BufferGeometry {
  const n = bahn.punkte.length;
  const m = QUER.length + 2;
  const pos = new Float32Array(n * m * 3);
  const farbe = new Float32Array(n * m * 3);
  const lage = new Float32Array(n * m * 2);
  const index: number[] = [];
  const c = new Color();
  for (let i = 0; i < n; i += 1) {
    const s = i * (bahn.laenge / (n - 1));
    // Weg quer über die Fläche (mit Höhe), damit das Muster an den Wänden nicht gezogen wird.
    const weg = QUER.map(() => 0);
    const mitte = QUER.findIndex((q) => q > 0);
    const stueck = (a: number, b: number) => Math.hypot(QUER[b]! - QUER[a]!, flaeche(bahn, s, QUER[b]!).y - flaeche(bahn, s, QUER[a]!).y);
    weg[mitte] = QUER[mitte]!;
    weg[mitte - 1] = QUER[mitte - 1]!;
    for (let q = mitte + 1; q < QUER.length; q += 1) weg[q] = weg[q - 1]! + stueck(q - 1, q);
    for (let q = mitte - 2; q >= 0; q -= 1) weg[q] = weg[q + 1]! - stueck(q, q + 1);
    for (let j = 0; j < m; j += 1) {
      const d = QUER[Math.max(0, Math.min(QUER.length - 1, j - 1))]!;
      const schuerze = j === 0 || j === m - 1;
      const [x, z] = weltOrt(bahn, s, schuerze ? d * 1.35 : d);
      const k = (i * m + j) * 3;
      pos.set([x, flaeche(bahn, s, d).y + 0.03 - (schuerze ? 3 : 0), z], k);
      const streifen = Math.sin(s * 0.9) * 0.5 + Math.sin(s * 0.23 + d) * 0.5;
      if (Math.abs(d) > BREITE + 0.5) c.set('#e9eff7');
      else if (Math.abs(d) > BREITE - 1) c.set('#a9c8e8');
      else c.set(Math.abs(Math.abs(d) - 0.8) < 0.1 ? '#b9d3ee' : '#d6e6f7');
      if (schuerze) c.set('#b7c2d2');
      c.multiplyScalar(1 + streifen * 0.035);
      // Absprungkanten leuchten orange, damit man sie kommen sieht.
      if (Math.abs(d) < BREITE && bahn.schanzen.some((t) => s > t - 3.1 && s <= t)) c.set('#ff8a3d');
      farbe.set([c.r, c.g, c.b], k);
      const quer = weg[Math.max(0, Math.min(QUER.length - 1, j - 1))]!;
      lage.set([s, schuerze ? quer + Math.sign(quer) * 4 : quer], (i * m + j) * 2);
      if (i + 1 < n && j + 1 < m) {
        const a = i * m + j;
        index.push(a, a + 1, a + m, a + 1, a + m + 1, a + m);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(farbe, 3));
  g.setAttribute('bahn', new BufferAttribute(lage, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function banner(text: string, grund: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = grund;
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#fff';
  g.font = 'bold 60px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 52);
  return new CanvasTexture(c);
}

function Tor({ bahn, s, text, grund }: { bahn: Bahn; s: number; text: string; grund: string }) {
  const p = punktBei(bahn, s);
  const y = flaeche(bahn, s, 0).y;
  const tex = useMemo(() => banner(text, grund), [text, grund]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[p.x, y, p.z]} rotation={[0, Math.atan2(p.tx, p.tz), 0]}>
      {[-BREITE - 1.6, BREITE + 1.6].map((x) => (
        <mesh key={x} position={[x, 2.8, 0]}>
          <boxGeometry args={[0.5, 7, 0.5]} />
          <meshStandardMaterial color="#6b4a2f" />
        </mesh>
      ))}
      {/* Die Schrift zeigt zum Ankommenden. */}
      <mesh position={[0, 5.6, 0]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[BREITE * 2 + 3.6, 1.8]} />
        <meshBasicMaterial map={tex} side={DoubleSide} />
      </mesh>
    </group>
  );
}

interface Stand {
  x: number;
  y: number;
  z: number;
  g: number;
  farbe?: string;
}

function Viele({ orte, geometrie, material }: { orte: readonly Stand[]; geometrie: BufferGeometry; material: MeshStandardMaterial }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    orte.forEach((t, i) => {
      o.position.set(t.x, t.y, t.z);
      o.scale.setScalar(t.g);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (t.farbe) m.setColorAt(i, c.set(t.farbe));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  return <instancedMesh ref={ref} args={[geometrie, material, orte.length]} />;
}

function Schmuck({ bahn, boden }: { bahn: Bahn; boden: (x: number, z: number) => number }) {
  const { stangen, stamm, krone, schnee } = useMemo(() => {
    const stangen: Stand[] = [];
    for (let s = 20; s < bahn.laenge - 10; s += 18) {
      for (const d of [-BREITE - 1.4, BREITE + 1.4]) {
        const [x, z] = weltOrt(bahn, s, d);
        stangen.push({ x, y: flaeche(bahn, s, d).y + 0.8, z, g: 1, farbe: d < 0 ? '#e0483b' : '#2f6fd6' });
      }
    }
    const stamm: Stand[] = [];
    const krone: Stand[] = [];
    const schnee: Stand[] = [];
    const zufall = (k: number): number => Math.abs(Math.sin(k * 91.345) * 47453.21) % 1;
    for (let i = 0; i < 1400; i += 1) {
      const s = zufall(i + 0.1) * bahn.laenge;
      const d = (zufall(i + 0.2) < 0.5 ? -1 : 1) * (13 + zufall(i + 0.3) * 22);
      const [x, z] = weltOrt(bahn, s, d);
      // Nicht auf eine andere Kehre der Bahn pflanzen.
      if (bahn.punkte.some((p) => Math.abs(p.x - x) < 11 && Math.abs(p.z - z) < 11)) continue;
      // Die Stationen der Seilbahn bleiben frei.
      if ([TAL, BERG].some((o) => Math.hypot(x - o[0], z - o[1]) < 22)) continue;
      // Ringsum den Greifenhorst oben ist Platz zum Abheben.
      if (greifStation('mutschelhorn')!.plaetze.some(([hx, hz]) => Math.hypot(x - hx, z - hz) < 8)) continue;
      const y = boden(x, z);
      const g = 0.7 + zufall(i + 0.4) * 0.9;
      stamm.push({ x, y: y + 0.5 * g, z, g });
      krone.push({ x, y: y + 3 * g, z, g });
      schnee.push({ x, y: y + 4.6 * g, z, g });
    }
    return { stangen, stamm, krone, schnee };
  }, [bahn, boden]);
  const teile = useMemo(
    () => ({
      stange: new CylinderGeometry(0.07, 0.07, 1.6, 6),
      stamm: new CylinderGeometry(0.22, 0.3, 1.2, 6),
      krone: new ConeGeometry(1.7, 4.4, 8),
      schnee: new ConeGeometry(0.85, 1.6, 8),
      weiss: new MeshStandardMaterial({ color: '#f4f8ff', roughness: 1 }),
      holz: new MeshStandardMaterial({ color: '#5a3d28', roughness: 1 }),
      gruen: new MeshStandardMaterial({ color: '#2d5a41', roughness: 1 }),
      bunt: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(teile).forEach((t) => t.dispose()), [teile]);
  return (
    <>
      <Viele orte={stangen} geometrie={teile.stange} material={teile.bunt} />
      <Viele orte={stamm} geometrie={teile.stamm} material={teile.holz} />
      <Viele orte={krone} geometrie={teile.krone} material={teile.gruen} />
      <Viele orte={schnee} geometrie={teile.schnee} material={teile.weiss} />
    </>
  );
}

/** Die Sterne zum Einsammeln drehen sich; eingesammelte verschwinden. */
function Sterne({ bahn, lageRef }: { bahn: Bahn; lageRef: RefObject<SchlittenLage> }) {
  const orte = useMemo(
    () =>
      sterne(bahn).map((t) => {
        const [x, z] = weltOrt(bahn, t.s, t.d);
        return [x, flaeche(bahn, t.s, t.d).y + 0.85, z] as const;
      }),
    [bahn],
  );
  const teile = useMemo(() => ({ form: new OctahedronGeometry(0.42), stoff: new MeshStandardMaterial({ color: '#ffd34d', emissive: '#a96a00', roughness: 0.3, metalness: 0.4 }) }), []);
  useEffect(() => () => Object.values(teile).forEach((t) => t.dispose()), [teile]);
  const ref = useRef<InstancedMesh>(null);
  const dreh = useRef(new Object3D());
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const l = lageRef.current;
    m.visible = l.aktiv;
    if (!l.aktiv) return;
    const o = dreh.current;
    orte.forEach((p, i) => {
      o.position.set(p[0], p[1], p[2]);
      o.rotation.set(0, clock.elapsedTime * 2.5 + i, 0);
      o.scale.setScalar(l.r.geholt.has(i) ? 0 : 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[teile.form, teile.stoff, orte.length]} frustumCulled={false} visible={false} />;
}

/** Ein Computergegner: Schlitten mit einfacher Figur in seiner Farbe. */
type Fleck = ReturnType<typeof fleckTeile>;

/** Der Schattenfleck bleibt am Boden; im Sprung wird er kleiner. */
function setzeFleck(fleck: Group, bahn: Bahn, s: number, d: number, y: number, drehung: number): void {
  const o = schlittenOrt(bahn, s, d, y);
  const grund = flaeche(bahn, s, d);
  const laengs = (flaeche(bahn, s + 1, d).y - flaeche(bahn, s - 1, d).y) / 2;
  fleck.position.set(o.pos[0], grund.y + 0.06, o.pos[2]);
  fleck.rotation.set(-Math.atan(laengs), drehung, Math.atan(grund.quer), 'YXZ');
  fleck.scale.setScalar(1 / (1 + Math.max(0, y - grund.y) * 0.35));
}

function Mitfahrer({ bahn, lageRef, nr, fleck }: { bahn: Bahn; lageRef: RefObject<SchlittenLage>; nr: number; fleck: Fleck | null }) {
  const ref = useRef<Group>(null);
  const schatten = useRef<Group>(null);
  const jacke = useRef<MeshStandardMaterial>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const l = lageRef.current;
    const gegner = l.aktiv ? l.r.gegner[nr] : undefined;
    g.visible = gegner !== undefined && !gegner.fern?.weg;
    if (schatten.current) schatten.current.visible = g.visible;
    if (!gegner || !g.visible) return;
    const f = l.zeig[nr + 1] ?? gegner.f;
    const o = schlittenOrt(bahn, f.s, f.d, f.y);
    g.position.set(...o.pos);
    const h = haltung(bahn, f);
    g.rotation.set(h.nick, h.yaw, h.rolle, 'YXZ');
    jacke.current?.color.set(gegner.farbe);
    if (schatten.current) setzeFleck(schatten.current, bahn, f.s, f.d, f.y, g.rotation.y);
  });
  return (
    <>
      {fleck && (
        <group ref={schatten} visible={false}>
          <mesh geometry={fleck.form} material={fleck.stoff} />
        </group>
      )}
      <group ref={ref} visible={false}>
        <Kufen farbe="#a9622f" />
        <mesh position={[0, 0.72, -0.15]}>
          <capsuleGeometry args={[0.24, 0.36, 4, 8]} />
          <meshStandardMaterial ref={jacke} />
        </mesh>
        <mesh position={[0, 1.22, -0.15]}>
          <sphereGeometry args={[0.2, 10, 8]} />
          <meshStandardMaterial color="#e8bd97" />
        </mesh>
        <mesh position={[0, 1.34, -0.15]}>
          <sphereGeometry args={[0.19, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#2b2f36" />
        </mesh>
      </group>
    </>
  );
}

function Kufen({ farbe, durchsichtig }: { farbe: string; durchsichtig?: boolean }) {
  const teile = useMemo(() => {
    const stoff = (c: string) => (durchsichtig ? new MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.4, depthWrite: false }) : new MeshStandardMaterial({ color: c, roughness: 0.5 }));
    return { box: new BoxGeometry(1, 1, 1), holz: stoff(farbe), eisen: stoff('#8d96a3') };
  }, [farbe, durchsichtig]);
  useEffect(() => () => Object.values(teile).forEach((t) => t.dispose()), [teile]);
  return (
    <>
      {[-0.34, 0.34].map((x) => (
        <group key={x}>
          <mesh geometry={teile.box} material={teile.eisen} position={[x, 0.04, 0]} scale={[0.07, 0.08, 1.35]} />
          <mesh geometry={teile.box} material={teile.eisen} position={[x, 0.18, 0.75]} rotation={[-0.8, 0, 0]} scale={[0.07, 0.07, 0.4]} />
          <mesh geometry={teile.box} material={teile.holz} position={[x, 0.17, 0]} scale={[0.07, 0.22, 0.9]} />
        </group>
      ))}
      {[-0.27, -0.09, 0.09, 0.27].map((x) => (
        <mesh key={x} geometry={teile.box} material={teile.holz} position={[x, 0.31, -0.05]} scale={[0.14, 0.05, 1.05]} />
      ))}
    </>
  );
}

const FLOCKEN = 260;

export function Schlittenbahn({ bahn, lageRef, boden, vr = false }: { bahn: Bahn; lageRef: RefObject<SchlittenLage>; boden: (x: number, z: number) => number; vr?: boolean }) {
  const geo = useMemo(() => rinne(bahn), [bahn]);
  useEffect(() => () => geo.dispose(), [geo]);
  const { sparsam } = useGrafik();
  const stufe = vr || sparsam ? 'schlicht' : fingerGeraet() ? 'handy' : 'voll';
  const [alt] = useState(schneeAus);
  const schnee = useMemo(() => (alt ? schlichterStoff() : schneeStoff(stufe)), [alt, stufe]);
  useEffect(() => () => schnee.dispose(), [schnee]);
  const fleck = useMemo(() => fleckTeile(), []);
  useEffect(() => () => [fleck.form, fleck.stoff, fleck.bild].forEach((t) => t.dispose()), [fleck]);
  const schatten = useRef<Group>(null);
  const geistSchatten = useRef<Group>(null);
  const schlitten = useRef<Group>(null);
  const geist = useRef<Group>(null);
  const flocken = useRef<Points>(null);
  const staub = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(FLOCKEN * 3), 3));
    const m = new PointsMaterial({ color: '#ffffff', size: 0.16, transparent: true, opacity: 0.85, depthWrite: false });
    return { g, m, v: new Float32Array(FLOCKEN * 4), naechste: 0 };
  }, []);
  useEffect(
    () => () => {
      staub.g.dispose();
      staub.m.dispose();
    },
    [staub],
  );
  useFrame((_, dtRoh) => {
    const l = lageRef.current;
    const dt = Math.min(dtRoh, 0.05);
    const k = schlitten.current;
    const gk = geist.current;
    const fk = flocken.current;
    if (!k || !gk || !fk) return;
    k.visible = fk.visible = l.aktiv;
    if (schatten.current) schatten.current.visible = l.aktiv;
    // Der Geist ist nur alle paar Schritte aufgezeichnet: dazwischen mitteln, sonst springt er.
    const bei = Math.max(0, l.f.takte + l.rest / TAKT - 7) / GEIST_TAKTE;
    const [a, b] = [l.geist[Math.floor(bei)], l.geist[Math.floor(bei) + 1]];
    const t = bei % 1;
    const eintrag = !l.aktiv || !a ? undefined : b ? ([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as const) : a;
    gk.visible = eintrag !== undefined;
    if (eintrag) {
      const o = schlittenOrt(bahn, eintrag[0], eintrag[1], eintrag[2]);
      gk.position.set(...o.pos);
      const h = haltung(bahn, { s: eintrag[0], d: eintrag[1], quer: 0, v: 20, vy: 0, luft: false });
      gk.rotation.set(h.nick, h.yaw, h.rolle, 'YXZ');
      if (geistSchatten.current) setzeFleck(geistSchatten.current, bahn, eintrag[0], eintrag[1], eintrag[2], h.yaw);
    }
    if (geistSchatten.current) geistSchatten.current.visible = gk.visible;
    if (!l.aktiv) return;
    const f = l.zeig[0] ?? l.f;
    const o = schlittenOrt(bahn, f.s, f.d, f.y);
    k.position.set(...o.pos);
    const h = haltung(bahn, f, l.lenkung.seite);
    k.rotation.set(h.nick, h.yaw, h.rolle, 'YXZ');
    if (schatten.current) setzeFleck(schatten.current, bahn, f.s, f.d, f.y, h.yaw);
    // Schnee spritzt beim Lenken, Bremsen und bei Tempo.
    const p = staub.g.getAttribute('position') as BufferAttribute;
    const menge = f.luft || l.wartet > 0 ? 0 : Math.round(Math.min(7, Math.abs(f.quer) * 0.8 + (l.lenkung.bremsen ? 6 : 0) + f.v / 14));
    for (let n = 0; n < menge; n += 1) {
      const i = staub.naechste;
      staub.naechste = (i + 1) % FLOCKEN;
      const seite = n % 2 === 0 ? -0.4 : 0.4;
      p.setXYZ(i, o.pos[0] - o.vor[1] * seite - o.vor[0] * 0.6, o.pos[1] + 0.1, o.pos[2] + o.vor[0] * seite - o.vor[1] * 0.6);
      staub.v.set([o.vor[0] * f.v * 0.55 + (Math.random() - 0.5) * 4, 1 + Math.random() * 3, o.vor[1] * f.v * 0.55 + (Math.random() - 0.5) * 4, 0.6], i * 4);
    }
    for (let i = 0; i < FLOCKEN; i += 1) {
      const leben = staub.v[i * 4 + 3]!;
      if (leben <= 0) {
        p.setY(i, -1000);
        continue;
      }
      staub.v[i * 4 + 3] = leben - dt;
      staub.v[i * 4 + 1] = staub.v[i * 4 + 1]! - 9 * dt;
      p.setXYZ(i, p.getX(i) + staub.v[i * 4]! * dt, p.getY(i) + staub.v[i * 4 + 1]! * dt, p.getZ(i) + staub.v[i * 4 + 2]! * dt);
    }
    p.needsUpdate = true;
  });
  const ende = zielS(bahn);
  return (
    <>
      <mesh geometry={geo} material={schnee} />
      {!alt &&
        [schatten, geistSchatten].map((ref, i) => (
          <group key={i} ref={ref} visible={false}>
            <mesh geometry={fleck.form} material={fleck.stoff} />
          </group>
        ))}
      <Schmuck bahn={bahn} boden={boden} />
      <Tor bahn={bahn} s={START_S + 3} text="START" grund="#2f6fd6" />
      {[1, 2, 3].map((i) => (
        <Tor key={i} bahn={bahn} s={START_S + ((ende - START_S) * i) / 4} text={`ZWISCHENZEIT ${i}`} grund="#d98a1f" />
      ))}
      <Tor bahn={bahn} s={ende} text="ZIEL" grund="#c23b3b" />
      <Sterne bahn={bahn} lageRef={lageRef} />
      {Array.from({ length: FAHRER_MAX - 1 }, (_, nr) => (
        <Mitfahrer key={nr} bahn={bahn} lageRef={lageRef} nr={nr} fleck={alt ? null : fleck} />
      ))}
      <group ref={schlitten} visible={false}>
        <Kufen farbe="#a9622f" />
      </group>
      <group ref={geist} visible={false}>
        <Kufen farbe="#a9622f" durchsichtig />
        <mesh position={[0, 0.9, -0.1]}>
          <capsuleGeometry args={[0.26, 0.6, 4, 8]} />
          <meshBasicMaterial color="#bfe8ff" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      </group>
      <points ref={flocken} geometry={staub.g} material={staub.m} frustumCulled={false} visible={false} />
    </>
  );
}

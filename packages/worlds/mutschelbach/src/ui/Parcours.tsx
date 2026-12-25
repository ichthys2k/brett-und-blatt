/*
 * Zeichnet den „Glockenlauf“ (`../parcours.ts`) und führt den Lauf: Uhr, Rastplätze, Stöße, Bröckelplatten, versteckte
 * Mutscheln und den Geist des eigenen besten Laufs. Feste Bausteine, Platten und Mutscheln sind je ein InstancedMesh, alle
 * Schilder eine gemeinsame Textur; in der Brille entfallen Schilder und Geist. Weiter weg als `SICHTWEITE` wird nichts gezeichnet.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  Shape,
  SRGBColorSpace,
} from 'three';
import { sampleMovingPlatform } from '@brett-und-blatt/physik3d/character';
import type { PushEvent } from '@brett-und-blatt/physik3d/push';
import type { CharacterMotionState } from '@brett-und-blatt/physik3d';
import { pistonZ, sweeperAngle, tileState } from '@brett-und-blatt/welt3d/light';
import {
  BAHN_Z,
  BECKEN,
  BOXEN,
  DREHBALKEN,
  GEBIET,
  GLOCKE,
  H,
  H2,
  KLOPFER,
  MUTSCHELN,
  PLATTEN,
  PLATTFORMEN,
  START_X,
  TREFFER_PAUSE_MS,
  fehlendePlatten,
  laufSchritt,
  neuerLauf,
  parcoursTreffer,
  type Lauf,
  type LaufEreignis,
} from '../parcours';

const SICHTWEITE = 90;
/** In der Brille wird erst näher am Parcours gezeichnet (Budget an Zeichenaufrufen, #1806). */
const SICHTWEITE_VR = 25;
/** Abstand zum Hof, ab dem die Brille Platten, Karren, Balken und Mutscheln weglässt. */
const BEWEGLICH_VR = 15;
/** Abstand der Geisterspur in Millisekunden. */
const GEIST_TAKT = 200;
const GEIST_SPEICHER = 'brett-und-blatt:glockenlauf-geist';

type Spur = readonly (readonly [number, number, number])[];

function spurLesen(): Spur {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(GEIST_SPEICHER) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((p): p is [number, number, number] => Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n))).slice(0, 3000);
  } catch {
    return [];
  }
}

/** Speichert die Spur eines neuen besten Laufs (nur dieses Gerät). */
export function geistSpeichern(spur: Spur): void {
  try {
    localStorage.setItem(GEIST_SPEICHER, JSON.stringify(spur));
  } catch {
    /* Speicher voll oder gesperrt: dann ohne Geist. */
  }
}

/** Was die HUD-Anzeige braucht. */
export interface ParcoursStand {
  lauf: Lauf;
  zeitMs: number;
  imGebiet: boolean;
}

export interface ParcoursApi {
  /** Lauf abbrechen (Menü, Schnellreise). */
  abbrechen(): void;
}

interface Props {
  physikRef: RefObject<CharacterMotionState | null>;
  pushRef: RefObject<PushEvent[]>;
  apiRef: RefObject<ParcoursApi | null>;
  /** In der Brille: ohne Schilder und Geist. */
  vr: boolean;
  /** Gefundene Mutscheln (Kennungen). */
  gefunden: ReadonlySet<string>;
  onMutschel(id: string): void;
  onPlatten(ids: readonly string[]): void;
  onStand(stand: ParcoursStand): void;
  onEreignis(e: LaufEreignis, spur: Spur): void;
}

/** Eine Mutschel: achtzackiger Stern mit rundem Kern. */
function mutschelGeometrie(): BufferGeometry {
  const s = new Shape();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.42 : 0.22;
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a));
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  const g = new ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false });
  g.translate(0, 0, -0.07);
  return g;
}

export interface Schild {
  /** Größe; ohne Angabe ist das erste Schild groß, die übrigen einfach. */
  gross?: number;
  text: string;
  pos: readonly [number, number, number];
  /** Drehung um die Hochachse: wohin die Schrift schaut. */
  dreh: number;
  /** Dunkles Holzbrett mit heller Schrift statt des hellen Schilds. */
  holz?: boolean;
}

const WEST = -Math.PI / 2;
const OST = Math.PI / 2;
const SUED = 0;
const NZ = -49.5;

const SCHILDER: readonly Schild[] = [
  { text: 'Glockenlauf', pos: [START_X, 3.9, BAHN_Z], dreh: WEST },
  { text: 'Stufen & Lücken', pos: [23, H + 3, BAHN_Z], dreh: WEST },
  { text: 'Bröckelplatten', pos: [34, H + 3, BAHN_Z], dreh: WEST },
  { text: 'Drehbalken: hüpfen!', pos: [42.5, H + 3, BAHN_Z], dreh: WEST },
  { text: 'Eis & Mühlenband', pos: [52, H + 3, -25], dreh: SUED },
  { text: 'Ducken!', pos: [52, H + 3.9, -36.9], dreh: SUED },
  { text: 'Trampolin: Sprung halten', pos: [52, H2 + 2.6, -43.5], dreh: SUED },
  { text: 'Fahrende Karren', pos: [48.6, H2 + 3, NZ], dreh: OST },
  { text: 'Klopfergasse', pos: [32, H2 + 3, NZ], dreh: OST },
  { text: 'Zur Glocke hinauf', pos: [25.6, H2 + 4.6, NZ], dreh: OST },
  { text: 'Aufwind', pos: [21.4, 2.4, -26.6], dreh: SUED },
  { text: 'Gleite zurück!', pos: [GLOCKE[0], GLOCKE[1] + 3.2, GLOCKE[2]], dreh: OST },
];

const SCHILD_B = 512;
const SCHILD_H = 64;

/** Alle Schilder als eine Geometrie mit einer Textur (ein Zeichenaufruf), von beiden Seiten lesbar. */
export function schilderBauen(schilder: readonly Schild[] = SCHILDER): { geo: BufferGeometry; tex: CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = SCHILD_B;
  canvas.height = SCHILD_H * Math.max(16, schilder.length);
  const ctx = canvas.getContext('2d');
  const pos: number[] = [];
  const uv: number[] = [];
  schilder.forEach((s, i) => {
    if (ctx) {
      ctx.fillStyle = s.holz ? '#7b4a28' : '#fdf6e3';
      ctx.fillRect(0, i * SCHILD_H, SCHILD_B, SCHILD_H);
      ctx.strokeStyle = s.holz ? '#e0b45c' : '#6e4726';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, i * SCHILD_H + 3, SCHILD_B - 6, SCHILD_H - 6);
      ctx.fillStyle = s.holz ? '#fff1cf' : '#3b2a18';
      ctx.font = s.holz ? 'bold 38px Georgia, serif' : 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.text, SCHILD_B / 2, i * SCHILD_H + SCHILD_H / 2, SCHILD_B - 24);
    }
    const gross = s.gross ?? (i === 0 ? 1.5 : 1);
    const w = 2.1 * gross;
    const h = 0.27 * gross;
    const v0 = 1 - ((i + 1) * SCHILD_H) / canvas.height;
    const v1 = 1 - (i * SCHILD_H) / canvas.height;
    for (const d of [s.dreh, s.dreh + Math.PI]) {
      const rx = Math.cos(d) * w;
      const rz = -Math.sin(d) * w;
      const ox = Math.sin(d) * 0.02;
      const oz = Math.cos(d) * 0.02;
      const ecke = (a: number, b: number): [number, number, number] => [s.pos[0] + a * rx + ox, s.pos[1] + b * h, s.pos[2] + a * rz + oz];
      const [l0, r0, r1, l1] = [ecke(-1, -1), ecke(1, -1), ecke(1, 1), ecke(-1, 1)];
      pos.push(...l0, ...r0, ...r1, ...l0, ...r1, ...l1);
      uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return { geo, tex };
}

/** Feste Schmuckteile ohne Kollision: Startbogen, Leitersprossen, Glockengestell, Rastplatz-Marken. */
const ZIERDE: readonly (readonly [number, number, number, number, number, number, string])[] = [
  // Startbogen (Mitte x, y, z, Maße, Farbe).
  [START_X, 1.75, BAHN_Z - 3.6, 0.35, 3.5, 0.35, '#8a2f24'],
  [START_X, 1.75, BAHN_Z + 3.6, 0.35, 3.5, 0.35, '#8a2f24'],
  [START_X, 3.45, BAHN_Z, 0.3, 0.25, 7.5, '#8a2f24'],
  [START_X, 0.02, BAHN_Z, 0.35, 0.04, 7, '#fff4d8'],
  // Leitersprossen am Gerüst und an der Übungsecke.
  ...Array.from({ length: 10 }, (_, i) => [19.56, 9.35 + i * 0.34, -49.5, 0.1, 0.07, 0.9, '#5d3b1e'] as const),
  ...Array.from({ length: 10 }, (_, i) => [55.06, 0.3 + i * 0.34, -49.5, 0.1, 0.07, 0.9, '#5d3b1e'] as const),
  // Glockengestell.
  [GLOCKE[0], GLOCKE[1] + 1.1, GLOCKE[2] - 0.9, 0.18, 2.2, 0.18, '#5d3b1e'],
  [GLOCKE[0], GLOCKE[1] + 1.1, GLOCKE[2] + 0.9, 0.18, 2.2, 0.18, '#5d3b1e'],
  [GLOCKE[0], GLOCKE[1] + 2.2, GLOCKE[2], 0.2, 0.18, 2.1, '#5d3b1e'],
  // Sprungfeder.
  [22.8, 5.76, -49.5, 1, 0.12, 3, '#e0558a'],
  // Rastplätze.
  [41.2, H + 0.02, BAHN_Z, 1.2, 0.04, 1.2, '#fff4d8'],
  [52, H + 0.02, BAHN_Z, 1.2, 0.04, 1.2, '#fff4d8'],
  [52, H2 + 0.02, -49.5, 1.2, 0.04, 1.2, '#fff4d8'],
  [25.2, H2 + 0.02, -49.5, 1.2, 0.04, 1.2, '#fff4d8'],
];

export function Parcours({ physikRef, pushRef, apiRef, vr, gefunden, onMutschel, onPlatten, onStand, onEreignis }: Props) {
  const wurzel = useRef<Group>(null);
  const beweglich = useRef<import('three').Group>(null);
  const platten = useRef<InstancedMesh>(null);
  const mutscheln = useRef<InstancedMesh>(null);
  const karren = useRef<(Mesh | null)[]>([]);
  const balken = useRef<(Group | null)[]>([]);
  const klopfer = useRef<(Mesh | null)[]>([]);
  const glocke = useRef<Group>(null);
  const luft = useRef<(Mesh | null)[]>([]);
  const geist = useRef<Mesh>(null);
  const lauf = useRef<Lauf>(neuerLauf());
  const spur = useRef<[number, number, number][]>([]);
  const [besteSpur] = useState<{ current: Spur }>(() => ({ current: spurLesen() }));
  const trefferBis = useRef(0);
  const fehlend = useRef('');
  const standAt = useRef(0);
  const seq = useRef(0);
  const laeutet = useRef(0);

  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const stern = useMemo(mutschelGeometrie, []);
  const glockeGeo = useMemo(() => new CylinderGeometry(0.28, 0.62, 0.9, 16), []);
  const geistGeo = useMemo(() => new CapsuleGeometry(0.28, 0.8, 4, 8), []);
  const ringGeo = useMemo(() => new CylinderGeometry(0.9, 0.9, 0.12, 20, 1, true), []);
  const mats = useMemo(
    () => ({
      bau: new MeshLambertMaterial({ color: '#ffffff' }),
      gold: new MeshLambertMaterial({ color: '#e8b923', emissive: '#5a4200' }),
      arm: new MeshLambertMaterial({ color: '#e0a23a' }),
      klopfer: new MeshLambertMaterial({ color: '#d9694a' }),
      karren: new MeshLambertMaterial({ color: '#8f6239' }),
      wasser: new MeshBasicMaterial({ color: '#4fa8d6', transparent: true, opacity: 0.6, depthWrite: false }),
      geist: new MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.35, depthWrite: false }),
      luft: new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }),
    }),
    [],
  );
  const schilder = useMemo(() => {
    const s = schilderBauen();
    return { ...s, mat: new MeshBasicMaterial({ map: s.tex }) };
  }, []);
  useEffect(
    () => () => {
      for (const g of [box, stern, glockeGeo, geistGeo, ringGeo, schilder.geo]) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
      schilder.tex.dispose();
      schilder.mat.dispose();
    },
    [box, stern, glockeGeo, geistGeo, ringGeo, schilder, mats],
  );

  // Feste Bausteine: Körper, darüber eine helle Deckplatte, damit man die Trittflächen erkennt, dazu die Zierde.
  const fest = useMemo(() => {
    const teile: { p: [number, number, number]; s: [number, number, number]; c: Color }[] = [];
    for (const b of BOXEN) {
      const w = b.x1 - b.x0;
      const d = b.z1 - b.z0;
      const mitte: [number, number] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      teile.push({ p: [mitte[0], (b.y0 + b.y1) / 2 - 0.04, mitte[1]], s: [w, b.y1 - b.y0 - 0.08, d], c: new Color(b.farbe).multiplyScalar(0.82) });
      teile.push({ p: [mitte[0], b.y1 - 0.04, mitte[1]], s: [w + 0.06, 0.08, d + 0.06], c: new Color(b.farbe).lerp(new Color('#ffffff'), 0.18) });
    }
    for (const [x, y, z, w, h, d, farbe] of ZIERDE) teile.push({ p: [x, y, z], s: [w, h, d], c: new Color(farbe) });
    const mesh = new InstancedMesh(box, mats.bau, teile.length);
    const m = new Matrix4();
    teile.forEach((t, i) => {
      m.makeScale(...t.s).setPosition(...t.p);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, t.c);
    });
    mesh.computeBoundingSphere();
    return mesh;
  }, [box, mats]);
  useEffect(() => () => void fest.dispose(), [fest]);

  useEffect(() => {
    apiRef.current = {
      abbrechen: () => {
        lauf.current = neuerLauf();
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef]);

  const hilfe = useMemo(() => new Object3D(), []);
  const farben = useMemo(() => ({ fest: new Color('#d9b77e'), warn: new Color('#e0684b') }), []);

  useFrame(({ clock }) => {
    const jetzt = Date.now();
    const s = physikRef.current;
    const pos = s?.pos;
    const weit = vr ? SICHTWEITE_VR : SICHTWEITE;
    const nah = !!pos && pos[0] > GEBIET.x0 - weit && pos[0] < GEBIET.x1 + weit && pos[2] > GEBIET.z0 - weit && pos[2] < GEBIET.z1 + weit;
    if (wurzel.current) wurzel.current.visible = nah;
    // In der Brille sind die beweglichen Teile von weiter weg nur Punkte, kosten aber je einen Zeichenaufruf.
    if (beweglich.current) beweglich.current.visible = !vr || (!!pos && Math.hypot(Math.max(GEBIET.x0 - pos[0], 0, pos[0] - GEBIET.x1), Math.max(GEBIET.z0 - pos[2], 0, pos[2] - GEBIET.z1)) < BEWEGLICH_VR);

    // Bröckelplatten: die Physik erfährt nur Änderungen.
    const weg = fehlendePlatten(jetzt);
    const kennung = weg.join();
    if (kennung !== fehlend.current) {
      fehlend.current = kennung;
      onPlatten(weg);
    }

    if (pos && s) {
      // Stöße wirken nur auf die eigene Figur.
      if (jetzt >= trefferBis.current) {
        const hit = parcoursTreffer(pos, jetzt);
        if (hit) {
          trefferBis.current = jetzt + TREFFER_PAUSE_MS;
          seq.current += 1;
          pushRef.current.push({ fromId: 'parcours', toId: 'ich', dir: hit.dir, strength: hit.strength, seq: seq.current });
        }
      }
      const r = laufSchritt(lauf.current, { pos, grounded: s.grounded, jetzt });
      lauf.current = r.lauf;
      for (const e of r.ereignisse) {
        if (e.art === 'start') {
          spur.current = [];
          besteSpur.current = spurLesen();
        }
        if (e.art === 'ziel') laeutet.current = jetzt + 4000;
        onEreignis(e, spur.current);
      }
      if (lauf.current.phase === 'running') {
        while (spur.current.length < 3000 && spur.current.length * GEIST_TAKT <= jetzt - lauf.current.startMs) spur.current.push([+pos[0].toFixed(2), +pos[1].toFixed(2), +pos[2].toFixed(2)]);
      }
      for (const m of MUTSCHELN) {
        if (!gefunden.has(m.id) && Math.hypot(pos[0] - m.pos[0], pos[2] - m.pos[2]) < 0.9 && Math.abs(pos[1] + 0.7 - m.pos[1]) < 1.2) onMutschel(m.id);
      }
      if (jetzt - standAt.current > 100) {
        standAt.current = jetzt;
        const l = lauf.current;
        onStand({ lauf: l, zeitMs: l.phase === 'running' ? jetzt - l.startMs : l.zeitMs, imGebiet: pos[0] > GEBIET.x0 && pos[0] < GEBIET.x1 && pos[2] > GEBIET.z0 && pos[2] < GEBIET.z1 });
      }
    }
    if (!nah) return;

    const t = clock.elapsedTime;
    if (platten.current) {
      PLATTEN.forEach((p, i) => {
        const zustand = tileState(p, jetzt);
        hilfe.position.set(p.center[0], p.center[1], p.center[2]);
        if (zustand === 'warn') hilfe.position.x += Math.sin(t * 45 + i) * 0.03;
        hilfe.rotation.set(0, 0, 0);
        hilfe.scale.set(p.size[0], p.size[1], p.size[2]);
        if (zustand === 'gone') hilfe.scale.set(0, 0, 0);
        hilfe.updateMatrix();
        platten.current!.setMatrixAt(i, hilfe.matrix);
        platten.current!.setColorAt(i, zustand === 'warn' ? farben.warn : farben.fest);
      });
      platten.current.instanceMatrix.needsUpdate = true;
      if (platten.current.instanceColor) platten.current.instanceColor.needsUpdate = true;
    }
    if (mutscheln.current) {
      MUTSCHELN.forEach((m, i) => {
        hilfe.position.set(m.pos[0], m.pos[1] + Math.sin(t * 2 + i) * 0.08, m.pos[2]);
        hilfe.rotation.set(0, t * 1.6 + i, 0);
        hilfe.scale.setScalar(gefunden.has(m.id) ? 0 : 1);
        hilfe.updateMatrix();
        mutscheln.current!.setMatrixAt(i, hilfe.matrix);
      });
      mutscheln.current.instanceMatrix.needsUpdate = true;
    }
    PLATTFORMEN.forEach((p, i) => {
      karren.current[i]?.position.set(...sampleMovingPlatform(p, jetzt / 1000));
    });
    DREHBALKEN.forEach((sw, i) => {
      const g = balken.current[i];
      if (g) g.rotation.y = -sweeperAngle(sw, jetzt);
    });
    KLOPFER.forEach((p, i) => {
      const m = klopfer.current[i];
      if (m) m.position.z = pistonZ(p, jetzt);
    });
    if (glocke.current) glocke.current.rotation.x = jetzt < laeutet.current ? Math.sin(t * 9) * 0.5 : 0;
    luft.current.forEach((m, i) => {
      if (m) m.position.y = 0.3 + ((t * 2.5 + i * 2.5) % 10);
    });
    const g = geist.current;
    if (g) {
      const l = lauf.current;
      const i = l.phase === 'running' ? (jetzt - l.startMs) / GEIST_TAKT : -1;
      const a = i >= 0 ? besteSpur.current[Math.floor(i)] : undefined;
      const b = a ? besteSpur.current[Math.floor(i) + 1] ?? a : undefined;
      g.visible = !!a && !vr;
      if (a && b) {
        const k = i - Math.floor(i);
        g.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 0.7, a[2] + (b[2] - a[2]) * k);
      }
    }
  });

  const setzeNutzung = (m: InstancedMesh | null) => m?.instanceMatrix.setUsage(DynamicDrawUsage);

  return (
    <group ref={wurzel}>
      <primitive object={fest} />
      <group ref={beweglich}>
      <instancedMesh
        ref={(m) => {
          platten.current = m;
          setzeNutzung(m);
        }}
        args={[box, mats.bau, PLATTEN.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={(m) => {
          mutscheln.current = m;
          setzeNutzung(m);
        }}
        args={[stern, mats.gold, MUTSCHELN.length]}
        frustumCulled={false}
      />
      {PLATTFORMEN.map((p, i) => (
        <mesh key={p.id} ref={(m) => void (karren.current[i] = m)} geometry={box} material={mats.karren} scale={[p.size[0], p.size[1], p.size[2]]} />
      ))}
      {DREHBALKEN.map((sw, i) => (
        <group key={sw.id} position={[sw.x, sw.bottom + sw.height / 2, sw.z]}>
          <group ref={(g) => void (balken.current[i] = g)}>
            <mesh geometry={box} material={mats.arm} scale={[sw.length, sw.height * 0.8, sw.thickness]} />
          </group>
        </group>
      ))}
      {KLOPFER.map((p, i) => (
        <mesh key={p.id} ref={(m) => void (klopfer.current[i] = m)} geometry={box} material={mats.klopfer} position={[p.x, p.y, p.z0]} scale={[p.half[0] * 2, p.half[1] * 2, p.half[2] * 2]} />
      ))}
      <group ref={glocke} position={[GLOCKE[0], GLOCKE[1] + 2.15, GLOCKE[2]]}>
        <mesh geometry={glockeGeo} material={mats.gold} position={[0, -0.55, 0]} />
      </group>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(BECKEN.x0 + BECKEN.x1) / 2, BECKEN.spiegel, (BECKEN.z0 + BECKEN.z1) / 2]} material={mats.wasser}>
        <planeGeometry args={[BECKEN.x1 - BECKEN.x0, BECKEN.z1 - BECKEN.z0]} />
      </mesh>
      {!vr && [0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(m) => void (luft.current[i] = m)} geometry={ringGeo} material={mats.luft} position={[21.4, 0.3 + i * 2.5, -28]} />
      ))}
      {!vr && <mesh geometry={schilder.geo} material={schilder.mat} />}
      <mesh ref={geist} geometry={geistGeo} material={mats.geist} visible={false} />
    </group>
  );
}

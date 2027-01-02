/*
 * Zeichnet den „Glockenlauf“ (`../parcours.ts`) und führt den Lauf: Uhr, Rastplätze, Stöße, Bröckelplatten, versteckte
 * Mutscheln und den Geist des eigenen besten Laufs. Die Optik kommt aus den Kenney-Paketen (`../parcoursKenney.ts`): alles
 * Feste als ein `KenneyMerged`-Netz, die Bröckelplatten als InstancedMesh, alle Schilder eine gemeinsame Textur; in der Brille
 * entfallen Schilder und Geist. Weiter weg als `SICHTWEITE` und vom Drachen
 * aus steht dort nur eine Skizze aus Kästen (`../parcoursSkizze.ts`).
 */
import { BaumMerged } from './baumErsatz';
import { KenneyParts, loadKenneyModel, placementMatrix, type KenneyMeshPart } from '@brett-und-blatt/kenney3d';
import { EffektSchicht, EffektVorrat, ruettle } from '@brett-und-blatt/welt3d/effekte';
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
  DREHBALKEN,
  GEBIET,
  GLOCKE,
  H,
  H2,
  KLOPFER,
  MUTSCHELN,
  NZ,
  RASTPLAETZE,
  WALZEN,
  PLATTEN,
  PLATTFORMEN,
  START_X,
  TREFFER_PAUSE_MS,
  fehlendePlatten,
  laufSchritt,
  neuerLauf,
  parcoursTreffer,
  walzeZ,
  type Lauf,
  type LaufEreignis,
} from '../parcours';
import { skizzenKaesten } from '../parcoursSkizze';
import { PARCOURS_VERSATZ } from '../stadtNeu/an';
import { PARCOURS_GROB_VR, fuell, parcoursTeile, schildPfosten } from '../parcoursKenney';

const SICHTWEITE = 90;
/** So weit sieht man die Strecke als Skizze, wenn sie nicht voll gezeichnet wird. */
const SKIZZE_WEITE = 600;
/** Zu Pferd (ohne Figur in der Physik) bleibt die volle Strecke, solange die Kamera so nah und so tief ist (m). */
const REITEN_NAH = 25;
const REITEN_HOCH = 12;
/** So nah (m) am Parcours zählen die Bröckelplatten für die Physik. */
const PLATTEN_NAH = 8;
/** In der Brille wird erst näher am Parcours gezeichnet (Budget an Zeichenaufrufen, #1806). */
const SICHTWEITE_VR = 25;
/** Abstand zum Hof, ab dem die Brille Platten, Karren, Balken und Mutscheln weglässt. */
const BEWEGLICH_VR = 15;
/** Abstand der Geisterspur in Millisekunden. */
const GEIST_TAKT = 200;
/** Gespeichert wird in den Maßen der Strecke; so gilt derselbe Geist auch an ihrem neuen Platz (`stadt=neu`). */
const GEIST_SPEICHER = 'brett-und-blatt:glockenlauf-geist-2';
const [VX, VZ] = PARCOURS_VERSATZ;

type Spur = readonly (readonly [number, number, number])[];

function spurLesen(): Spur {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(GEIST_SPEICHER) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((p): p is [number, number, number] => Array.isArray(p) && p.length === 3 && p.every((n) => Number.isFinite(n))).slice(0, 3000).map((p) => [p[0] + VX, p[1], p[2] + VZ]);
  } catch {
    return [];
  }
}

/** Speichert die Spur eines neuen besten Laufs (nur dieses Gerät). */
export function geistSpeichern(spur: Spur): void {
  try {
    localStorage.setItem(GEIST_SPEICHER, JSON.stringify(spur.map(([x, y, z]) => [+(x - VX).toFixed(2), y, +(z - VZ).toFixed(2)])));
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
const SCHILDER_ORT: readonly Schild[] = [
  { text: 'Glockenlauf', pos: [START_X - VX, 3.9, BAHN_Z - VZ], dreh: WEST },
  { text: 'Stufen & Lücken', pos: [23, H + 3, BAHN_Z - VZ], dreh: WEST },
  { text: 'Bröckelplatten', pos: [34, H + 3, BAHN_Z - VZ], dreh: WEST },
  { text: 'Drehbalken: hüpfen!', pos: [42.5, H + 3, BAHN_Z - VZ], dreh: WEST },
  { text: 'Fässer: drüberhüpfen!', pos: [52, H + 3, -25], dreh: SUED },
  { text: 'Ducken: Z, B oder Knopf', pos: [52, H + 3.9, -36.9], dreh: SUED },
  { text: 'Rennen + Ducken: Rolle', pos: [52, H + 3.35, -36.9], dreh: SUED },
  { text: 'Trampolin: Sprung halten', pos: [52, H2 + 2.6, -43.5], dreh: SUED },
  { text: 'Fahrende Karren', pos: [48.6, H2 + 3, NZ - VZ], dreh: OST },
  { text: 'Klopfergasse', pos: [32, H2 + 3, NZ - VZ], dreh: OST },
  { text: 'Zur Glocke hinauf', pos: [25.6, H2 + 4.6, NZ - VZ], dreh: OST },
  { text: 'Aufwind', pos: [21.4, 2.4, -26.6], dreh: SUED },
  { text: 'Gleite zurück!', pos: [GLOCKE[0] - VX, GLOCKE[1] + 3.2, GLOCKE[2] - VZ], dreh: OST },
];

const SCHILDER: readonly Schild[] = SCHILDER_ORT.map((s) => ({ ...s, pos: [s.pos[0] + VX, s.pos[1], s.pos[2] + VZ] }));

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

/** Alle Kästen der Skizze in einem Netz mit Farben an den Ecken: ein Zeichenaufruf, 12 Dreiecke je Kasten. */
function skizzeBauen(): BufferGeometry {
  const pos: number[] = [];
  const normal: number[] = [];
  const farbe: number[] = [];
  for (const k of skizzenKaesten()) {
    const box = new BoxGeometry(k.max[0] - k.min[0], k.max[1] - k.min[1], k.max[2] - k.min[2]);
    box.translate((k.min[0] + k.max[0]) / 2, (k.min[1] + k.max[1]) / 2, (k.min[2] + k.max[2]) / 2);
    const g = box.toNonIndexed();
    const seiten = new Color(k.farbe);
    const oben = new Color(k.oben ?? k.farbe);
    pos.push(...g.getAttribute('position').array);
    normal.push(...g.getAttribute('normal').array);
    // `BoxGeometry` ohne Index: je Seite sechs Ecken, die dritte Seite (12 bis 17) ist oben.
    for (let i = 0; i < g.getAttribute('position').count; i += 1) {
      const c = i >= 12 && i < 18 ? oben : seiten;
      farbe.push(c.r, c.g, c.b);
    }
    box.dispose();
    g.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new Float32BufferAttribute(farbe, 3));
  return out;
}

/* Bewegte Teile: je einmal als Platzierungen um den eigenen Ursprung, bewegt wird die Gruppe darum. */
const TEILE = parcoursTeile();
/** In der Brille größere Bausteine (Dreiecke je Auge); Kollision bleibt dieselbe. */
const TEILE_VR = parcoursTeile(PARCOURS_GROB_VR);
/** Die Strecke samt den Pfosten der Schilder (in der Brille gibt es beides nicht). */
const TEILE_MIT_PFOSTEN = [...TEILE, ...schildPfosten(SCHILDER)];
const mitte = (model: string, w: number, h: number, d: number) => [fuell(model, [-w / 2, w / 2], [-h / 2, h / 2], [-d / 2, d / 2])];
const KARREN = PLATTFORMEN.map((p) => mitte('block-moving-large', p.size[0], p.size[1], p.size[2]));
const BALKEN = DREHBALKEN.map((sw) => mitte('platform-fortified', sw.length, sw.height * 0.8, sw.thickness));
const NABE = mitte('barrel', 0.8, 0.9, 0.8);
const KLOPFER_TEILE = KLOPFER.map((p) => mitte('crate-strong', p.half[0] * 2, p.half[1] * 2, p.half[2] * 2));
/** Eine Walze: vier liegende Fässer nebeneinander quer über die 5 m breite Bahn (Achse = x nach der Drehung um z). */
const WALZE = [-1.875, -0.625, 0.625, 1.875].map((x) => fuell('barrel', [-0.24, 0.24], [x - 0.62, x + 0.62], [-0.24, 0.24]));
const WALZEN_X = 52 + VX;

/** Die Bröckelplatten als InstancedMesh aus dem Kenney-Steg (Lage je Bild, Warnfarbe je Platte). */
function usePlatten(): InstancedMesh[] {
  const [meshes, setMeshes] = useState<InstancedMesh[]>([]);
  useEffect(() => {
    let lebt = true;
    let gebaut: InstancedMesh[] = [];
    loadKenneyModel({ kit: 'platformer-kit', model: 'platform-fortified' }).then(
      (d) => {
        if (!lebt) return;
        gebaut = d.parts.map((part) => {
          const mesh = new InstancedMesh(part.geometry, part.material, PLATTEN.length);
          mesh.userData.part = part;
          mesh.frustumCulled = false;
          mesh.instanceMatrix.setUsage(DynamicDrawUsage);
          return mesh;
        });
        setMeshes(gebaut);
      },
      (err: unknown) => console.warn('Kenney-Modell fehlt', err),
    );
    return () => {
      lebt = false;
      for (const m of gebaut) m.dispose();
    };
  }, []);
  return meshes;
}

export function Parcours({ physikRef, pushRef, apiRef, vr, gefunden, onMutschel, onPlatten, onStand, onEreignis }: Props) {
  const wurzel = useRef<Group>(null);
  const beweglich = useRef<import('three').Group>(null);
  const platten = usePlatten();
  const walzen = useRef<(Group | null)[]>([]);
  const effekte = useMemo(() => new EffektVorrat({ ruhig: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches }), []);
  const flug = useRef(0);
  const mutscheln = useRef<InstancedMesh>(null);
  const karren = useRef<(Group | null)[]>([]);
  const balken = useRef<(Group | null)[]>([]);
  const klopfer = useRef<(Group | null)[]>([]);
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

  const skizze = useRef<Mesh>(null);
  const skizzeNetz = useMemo(() => ({ geo: skizzeBauen(), mat: new MeshLambertMaterial({ vertexColors: true, emissive: '#222222' }) }), []);
  useEffect(
    () => () => {
      skizzeNetz.geo.dispose();
      skizzeNetz.mat.dispose();
    },
    [skizzeNetz],
  );
  const stern = useMemo(mutschelGeometrie, []);
  const glockeGeo = useMemo(() => new CylinderGeometry(0.28, 0.62, 0.9, 16), []);
  const geistGeo = useMemo(() => new CapsuleGeometry(0.28, 0.8, 4, 8), []);
  const ringGeo = useMemo(() => new CylinderGeometry(0.9, 0.9, 0.12, 20, 1, true), []);
  const mats = useMemo(
    () => ({
      gold: new MeshLambertMaterial({ color: '#e8b923', emissive: '#5a4200' }),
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
      for (const g of [stern, glockeGeo, geistGeo, ringGeo, schilder.geo]) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
      schilder.tex.dispose();
      schilder.mat.dispose();
    },
    [stern, glockeGeo, geistGeo, ringGeo, schilder, mats],
  );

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

  const gemeldet = useRef('');
  const hilfe = useMemo(() => new Object3D(), []);
  const farben = useMemo(() => ({ fest: new Color('#ffffff'), warn: new Color('#ff8a6a') }), []);
  const matrix = useMemo(() => ({ welt: new Matrix4(), teil: new Matrix4() }), []);

  useFrame(({ clock, camera }) => {
    const jetzt = Date.now();
    const s = physikRef.current;
    const pos = s?.pos;
    const weit = vr ? SICHTWEITE_VR : SICHTWEITE;
    // Auf Drache, Pferd oder Greif gibt es keine Figur in der Physik: Dann zählt die Kamera.
    const [ax, ay, az] = pos ?? [camera.position.x, camera.position.y, camera.position.z];
    const abstand = Math.hypot(Math.max(GEBIET.x0 - ax, 0, ax - GEBIET.x1), Math.max(GEBIET.z0 - az, 0, az - GEBIET.z1));
    const nah = pos ? ax > GEBIET.x0 - weit && ax < GEBIET.x1 + weit && az > GEBIET.z0 - weit && az < GEBIET.z1 + weit : abstand < REITEN_NAH && ay < REITEN_HOCH;
    if (wurzel.current) wurzel.current.visible = nah;
    if (skizze.current) skizze.current.visible = !nah && abstand < SKIZZE_WEITE;
    // In der Brille sind die beweglichen Teile von weiter weg nur Punkte, kosten aber je einen Zeichenaufruf.
    if (beweglich.current) beweglich.current.visible = !vr || (!!pos && Math.hypot(Math.max(GEBIET.x0 - pos[0], 0, pos[0] - GEBIET.x1), Math.max(GEBIET.z0 - pos[2], 0, pos[2] - GEBIET.z1)) < BEWEGLICH_VR);

    // Bröckelplatten: die Physik erfährt nur Änderungen, und nur, solange die Figur in der Nähe ist: Sie fallen reihum
    // mehrmals je Sekunde, und jede Änderung kostet Rechenzeit.
    const dabei = !!pos && pos[0] > GEBIET.x0 - PLATTEN_NAH && pos[0] < GEBIET.x1 + PLATTEN_NAH && pos[2] > GEBIET.z0 - PLATTEN_NAH && pos[2] < GEBIET.z1 + PLATTEN_NAH;
    const weg = dabei ? fehlendePlatten(jetzt) : [];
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
          effekte.funken([pos[0], pos[1] + 0.8, pos[2]], { staerke: 1, weg: [hit.dir[0], 0, hit.dir[1]] });
          effekte.staub(pos, { staerke: 1, groesse: 0.16 });
          ruettle('stoss');
          pushRef.current.push({ fromId: 'parcours', toId: 'ich', dir: hit.dir, strength: hit.strength, seq: seq.current });
        }
      }
      const r = laufSchritt(lauf.current, { pos, grounded: s.grounded, jetzt });
      lauf.current = r.lauf;
      // Staub beim Landen nach einem richtigen Sprung.
      if (s.grounded) {
        if (flug.current > 5) effekte.staub(pos, { staerke: Math.min(1.6, flug.current / 9), groesse: 0.12 });
        flug.current = 0;
      } else flug.current = Math.max(flug.current, -s.vel[1]);
      for (const e of r.ereignisse) {
        if (e.art === 'start') {
          spur.current = [];
          besteSpur.current = spurLesen();
        }
        if (e.art === 'ziel') {
          laeutet.current = jetzt + 4000;
          for (const dz of [-2, 0, 2]) effekte.konfetti([GLOCKE[0], GLOCKE[1] + 2.5, GLOCKE[2] + dz], 60);
          ruettle('jubel');
        }
        if (e.art === 'rast') {
          const rast = RASTPLAETZE[e.index]!.pos;
          effekte.konfetti([rast[0], rast[1] + 1.8, rast[2]], 30);
          ruettle('tipp');
        }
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
        const zeitMs = l.phase === 'running' ? jetzt - l.startMs : l.zeitMs;
        const imGebiet = pos[0] > GEBIET.x0 && pos[0] < GEBIET.x1 && pos[2] > GEBIET.z0 && pos[2] < GEBIET.z1;
        // Nur Sichtbares melden: Jede Meldung zeichnet die ganze Bühne neu.
        const neu = `${l.phase}|${l.startMs}|${zeitMs}|${l.rast}|${l.stuerze}|${imGebiet}`;
        if (neu !== gemeldet.current) {
          gemeldet.current = neu;
          onStand({ lauf: l, zeitMs, imGebiet });
        }
      }
    }
    if (!nah) return;

    const t = clock.elapsedTime;
    PLATTEN.forEach((p, i) => {
      const zustand = tileState(p, jetzt);
      const x = p.center[0] + (zustand === 'warn' ? Math.sin(t * 45 + i) * 0.03 : 0);
      const [w, h, d] = zustand === 'gone' ? [0, 0, 0] : p.size;
      const teil = fuell('platform-fortified', [x - w / 2, x + w / 2], [p.center[1] - h / 2, p.center[1] + h / 2], [p.center[2] - d / 2, p.center[2] + d / 2]);
      placementMatrix(teil, matrix.welt);
      for (const mesh of platten) {
        mesh.setMatrixAt(i, matrix.teil.multiplyMatrices(matrix.welt, (mesh.userData.part as KenneyMeshPart).matrix));
        mesh.setColorAt(i, zustand === 'warn' ? farben.warn : farben.fest);
      }
    });
    for (const mesh of platten) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    WALZEN.forEach((w, i) => {
      const g = walzen.current[i];
      if (!g) return;
      const z = walzeZ(w, jetzt);
      g.position.z = z;
      g.rotation.x = (z - w.vonZ) / w.radius;
    });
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
    <>
    <mesh ref={skizze} name="parcours-skizze" geometry={skizzeNetz.geo} material={skizzeNetz.mat} visible={false} />
    <group ref={wurzel}>
      <BaumMerged placements={vr ? TEILE_VR : TEILE_MIT_PFOSTEN} cellSize={64} />
      <EffektSchicht vorrat={effekte} />
      <group ref={beweglich}>
      {platten.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      <instancedMesh
        ref={(m) => {
          mutscheln.current = m;
          setzeNutzung(m);
        }}
        args={[stern, mats.gold, MUTSCHELN.length]}
        frustumCulled={false}
      />
      {PLATTFORMEN.map((p, i) => (
        <group key={p.id} ref={(m) => void (karren.current[i] = m)}>
          <KenneyParts placements={KARREN[i]!} />
        </group>
      ))}
      {DREHBALKEN.map((sw, i) => (
        <group key={sw.id} position={[sw.x, sw.bottom + sw.height / 2, sw.z]}>
          <KenneyParts placements={NABE} />
          <group ref={(g) => void (balken.current[i] = g)}>
            <KenneyParts placements={BALKEN[i]!} />
          </group>
        </group>
      ))}
      {KLOPFER.map((p, i) => (
        <group key={p.id} ref={(m) => void (klopfer.current[i] = m)} position={[p.x, p.y, p.z0]}>
          <KenneyParts placements={KLOPFER_TEILE[i]!} />
        </group>
      ))}
      {WALZEN.map((w, i) => (
        <group key={w.id} ref={(g) => void (walzen.current[i] = g)} position={[WALZEN_X, H + w.radius, w.vonZ]}>
          <group rotation={[0, 0, Math.PI / 2]}>
            <KenneyParts placements={WALZE} />
          </group>
        </group>
      ))}
      <group ref={glocke} position={[GLOCKE[0], GLOCKE[1] + 2.15, GLOCKE[2]]}>
        <mesh geometry={glockeGeo} material={mats.gold} position={[0, -0.55, 0]} />
      </group>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(BECKEN.x0 + BECKEN.x1) / 2, BECKEN.spiegel, (BECKEN.z0 + BECKEN.z1) / 2]} material={mats.wasser}>
        <planeGeometry args={[BECKEN.x1 - BECKEN.x0, BECKEN.z1 - BECKEN.z0]} />
      </mesh>
      {!vr && [0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(m) => void (luft.current[i] = m)} geometry={ringGeo} material={mats.luft} position={[21.4 + VX, 0.3 + i * 2.5, -28 + VZ]} />
      ))}
      {!vr && <mesh geometry={schilder.geo} material={schilder.mat} />}
      <mesh ref={geist} geometry={geistGeo} material={mats.geist} visible={false} />
    </group>
    </>
  );
}

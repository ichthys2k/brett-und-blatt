/*
 * Zeichnet den Minigolf-Park (`../golf/park.ts`) und führt das Spiel am Ball: Zielen, Aufladen, Schlag, Ballkamera, dazu die
 * Bälle der anderen. Jeder Schlag wird in einem Zug durchgerechnet (`rechneSchlag`) und danach abgespielt; die Schläge der
 * anderen kommen als sechs Zahlen und ergeben hier dieselbe Bahn. Feste Teile sind je Zelle ein Netz, Bälle, Spuren,
 * Vorschau und Trittplatten je ein InstancedMesh. Weit weg wird nichts gezeichnet.
 * In der VR-Brille hält man den Schläger in der Hand (`../golf/vr.ts`): Ein Schwung durch den Ball schlägt; wer lieber
 * sitzt, zielt mit dem linken Stick und lädt mit dem Abzug auf. Beides ergibt denselben Schlag (Richtung und Kraft).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { FigureSpec } from '@brett-und-blatt/engine';
import { BoxGeometry, Color, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';
import { BaumMerged } from './baumErsatz';
import { KenneyParts, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { XR_VIBRATION_STORE } from '@brett-und-blatt/hud/light';
import { ROLL_HZ, moverPose, rollAt, type RollRun, type RollVec } from '@brett-und-blatt/physik3d/roll';
import { orbitCamera } from '@brett-und-blatt/welt3d/light';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { EffektSchicht, EffektVorrat, ruettle } from '@brett-und-blatt/welt3d/effekte';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { ALLE_BAHNEN, BALL_R, KIT, LOCH_R, bahn, dreh, type Bahn } from '../golf/bahnen';
import { FLUEGEL_STRECKUNG, HOLZ_STOFF, SCHIEBER, bewegtesTeil, fluegelMitte } from '../golf/netz';
import { dekoFuerBrille, sichtBloecke, type ParkDeko } from '../golf/deko';
import { EINGANG, abschlagPlatz, imPark, imTor, parkTeile, trittplatten, type ParkLage } from '../golf/park';
import { nachSchlag } from '../golf/runde';
import { RICHTUNGEN, TAKT_MAX, entrastern, rechneSchlag, richtungVon, type Schlag } from '../golf/schlag';
import { NACHSCHAUEN_MS, TREFF_MS } from '../golf/schwung';
import { ladeKraft, type GolfApi, type GolfKlang, type GolfPhase, type GolfRueckrufe } from '../golf/spiel';
import { ansetzRichtung, drehRichtung, neuerSchwung, schlaegerKopf, schwungSchritt, standPlatz, type SchlagHand } from '../golf/vr';
import { golfSchickGewuenscht, lochNetz, mitSaum, schattenNetz, teichStoff } from './golfSchick';
import { GolfSchmuck } from './GolfSchmuck';
import { GOLFER_ABSTAND, Golfer, golferWeg, type GolferLage } from './Golfer';
import { schilderBauen } from './Parcours';
import { announce } from '@brett-und-blatt/ui/announcer';

const OHNE_DEKO: ParkDeko = { teile: [], lichter: [], ketten: [] };
const SICHTWEITE = 130;
/** In der Brille wird erst dicht am Park gezeichnet (Budget an Zeichenaufrufen, #1806). */
const SICHTWEITE_VR = 14;
/** Schläge anderer werden nur in dieser Nähe gerechnet und gezeichnet. */
const FREMD_NAH = 45;
const FREMD_MAX = 15;
const SPUR = 10;
/** Bahnschilder stehen links neben der Bande, die Figur rechts vom Ball. */
const SCHILD_SEITE = 2.45;
/** So lange (ms) entscheidet sich, ob die Maustaste umschaut oder auflädt. */
const MAUS_RUHE = 170;
const PUNKTE = 26;
/** Ballfarben; die eigene ist immer die erste. */
const FARBEN = ['#ffffff', '#3f8fd8', '#f2b632', '#9b5fc0', '#4caf6d', '#f08a3c', '#e36aa0', '#35b8b0'] as const;

const takt = (ms: number): number => ((ms * ROLL_HZ) / 1000) % TAKT_MAX;
const OBEN = new Vector3(0, 1, 0);

/** Kontaktschatten unter den Bällen (ein Zeichenaufruf). */
function schatten(n: number): InstancedMesh {
  const { geo, mat } = schattenNetz();
  const m = new InstancedMesh(geo, mat, n);
  m.name = 'golf-ballschatten';
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(DynamicDrawUsage);
  m.count = 0;
  return m;
}

/** Leuchtringe an allen neun Löchern (ein Zeichenaufruf). */
function loecher(lage: ParkLage): InstancedMesh {
  const { geo, mat } = lochNetz();
  const m = new InstancedMesh(geo, mat, ALLE_BAHNEN.length);
  m.name = 'golf-lochringe';
  const o = new Object3D();
  ALLE_BAHNEN.forEach((b, i) => {
    const p = lage.bahnen[i]!;
    o.position.set(p[0] + b.loch[0], p[1] + b.loch[1], p[2] + b.loch[2]);
    o.scale.set(LOCH_R, 0.14, LOCH_R);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, new Color('#6a5520'));
  });
  m.computeBoundingSphere();
  return m;
}

/** Lage des Schlägers in der Hand aus dem Bild der Sitzung (im Raum der Welt). */
interface VrHandLage {
  hand: RollVec;
  zeige: RollVec;
  quelle: XRInputSource;
}

/** Liest den Controller, der den Schläger hält; wer einen Griff drückt, nimmt den Schläger in diese Hand. */
function leseHand(session: XRSession | null, space: XRReferenceSpace | null, frame: XRFrame | undefined, v: { hand: SchlagHand }, m: Matrix4): VrHandLage | null {
  if (!session || !space || !frame) return null;
  const quellen = [...session.inputSources];
  for (const q of quellen) if ((q.handedness === 'left' || q.handedness === 'right') && q.gamepad?.buttons[1]?.pressed) v.hand = q.handedness;
  const quelle = quellen.find((q) => q.handedness === v.hand);
  if (!quelle) return null;
  const strahl = frame.getPose(quelle.targetRaySpace, space);
  if (!strahl) return null;
  const griff = quelle.gripSpace ? frame.getPose(quelle.gripSpace, space) : undefined;
  const p = (griff ?? strahl).transform.position;
  m.fromArray(strahl.transform.matrix);
  const e = m.elements;
  return { hand: [p.x, p.y, p.z], zeige: [-e[8]!, -e[9]!, -e[10]!], quelle };
}

/** Kurzer Stoß in der Schlaghand (derselbe Schalter wie in der Taverne). */
function stoss(quelle: XRInputSource | undefined, kraft: number): void {
  try {
    if (globalThis.localStorage?.getItem(XR_VIBRATION_STORE) === 'aus') return;
    const pad = quelle?.gamepad as (Gamepad & { hapticActuators?: { pulse?: (v: number, ms: number) => unknown }[] }) | undefined;
    void pad?.hapticActuators?.[0]?.pulse?.(0.3 + kraft / 150, 60);
  } catch {
    // ohne Vibration geht es auch
  }
}

function farbeVon(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return FARBEN[1 + (h % (FARBEN.length - 1))]!;
}

interface Ball {
  nr: number;
  lauf: RollRun | null;
  start: number;
  stoss: number;
  /** Lage von der Bahn aus. */
  p: RollVec;
  farbe: string;
  /** Zuletzt bewegt (ms). */
  zuletzt: number;
  weg: boolean;
  /** Kraft des Schlags, dessen Treffmoment noch aussteht. */
  anschlag?: number;
}

interface Props extends GolfRueckrufe {
  apiRef: RefObject<GolfApi>;
  lage: ParkLage;
  deko: ParkDeko;
  hoehe: (x: number, z: number) => number;
  /** Eigene Figur und Kamerawinkel der Welt (je Bild gelesen und beim Zielen mitgedreht). */
  figur: RefObject<{ pos: [number, number, number]; yaw: number; pitch: number }>;
  zoomRef: RefObject<number>;
  warp: (x: number, z: number, yaw?: number, hoehe?: number) => void;
  /** Lage einer anderen Person; `null`, wenn sie weg ist. */
  poseOf: (id: string) => readonly [number, number, number] | null;
  vr: boolean;
  /** Eigene Figur, für den Abschlag. */
  spec: FigureSpec;
  outline: boolean;
  /** Figur einer anderen Person, für deren Abschlag. */
  specOf: (id: string) => FigureSpec | null;
  /** Die Figur dieser Person (leer = die eigene) steht gerade am Ball und wird von der Welt nicht gezeichnet. */
  onSteht: (id: string, steht: boolean) => void;
  onSound?: (name: GolfKlang, opts?: { volume?: number }) => void;
}

function schilder(lage: ParkLage, hoehe: Props['hoehe']) {
  const liste = [
    { text: 'Minigolf-Park', pos: [EINGANG.x + 1.5, hoehe(EINGANG.x, EINGANG.z) + 3.1, EINGANG.z] as const, dreh: Math.PI / 2, holz: true },
    ...ALLE_BAHNEN.map((b, i) => {
      const o = lage.bahnen[i]!;
      // Links neben dem Abschlag, der Ankommenden zugewandt.
      const [rx, rz] = dreh(b.plan.blick, SCHILD_SEITE, 0.6);
      const y = abschlagPlatz(b.plan.nr).yaw;
      return { text: `${b.plan.nr}  ${b.plan.name}  ·  Par ${b.plan.par}`, pos: [o[0] + rx, o[1] + 1.05, o[2] + rz] as const, dreh: y, gross: 0.6, holz: true };
    }),
  ];
  return { ...schilderBauen(liste), liste };
}

export function Golf({ apiRef, lage, deko, hoehe, figur, zoomRef, warp, poseOf, vr, spec, outline, specOf, onSteht, onSound, onStand, onSchlag, onAusgang }: Props) {
  const { camera, gl } = useThree();
  const wurzel = useRef<Group>(null);
  const beweglich = useRef<(Group | null)[]>([]);
  const golfer = useRef<GolferLage>(golferWeg());
  /** Die eigene Figur ist am Ball angekommen. */
  const steht = useRef(false);
  const verborgen = useRef(false);
  /** Andere, die gerade abschlagen. */
  const gaeste = useRef(new Map<string, { spec: FigureSpec; lage: { current: GolferLage } }>());
  const [gastIds, setGastIds] = useState<readonly string[]>([]);
  const schwenk = useRef(0);
  /** Näher heran (1 = gewählter Abstand), solange ausgeholt und geschlagen wird. */
  const heran = useRef(1);
  const fremde = useRef(new Map<string, Ball>());
  const eigen = useRef<Ball | null>(null);
  const zustand = useRef<{ phase: GolfPhase | 'jubel' | 'aus'; seit: number; gesperrt: boolean; kraft: number; gemeldet: string }>({ phase: 'zielen', seit: 0, gesperrt: true, kraft: 0, gemeldet: '' });
  const maus = useRef<{ seit: number; x: number; y: number; weg: number } | null>(null);
  const vorschau = useRef({ key: '', at: 0, n: 0 });
  const kamera = useRef<{ p: RollVec | null; frei: number; vorher: RollVec }>({ p: null, frei: 0, vorher: [0, 0, 0] });
  const gang = useRef({ seit: 0, d: Infinity });
  const vorrat = useMemo(() => new EffektVorrat({ ruhig: prefersReducedMotion() }), []);
  /** Nur in der Brille: Standplatz, gezeigte Richtung und Schwung. */
  const brille = useRef({ drin: false, seit: 0, stand: '', hand: 'right' as SchlagHand, ziel: [0, -1] as [number, number], bahn: [0, -1] as [number, number], stick: 0, schwung: neuerSchwung(), kopf: null as RollVec | null });
  const hilfsBrille = useMemo(() => ({ m: new Matrix4(), v: new Vector3(), w: new Vector3(), q: new Quaternion() }), []);
  /** Schläger in der Hand: Schaft und Kopf. */
  const schlaeger = useMemo(() => {
    const box = new BoxGeometry(1, 1, 1);
    const gruppe = new Group();
    gruppe.name = 'golf-schlaeger-vr';
    gruppe.visible = false;
    const schaft = new Mesh(box, new MeshLambertMaterial({ color: '#c9ced6', emissive: '#30343a' }));
    const kopf = new Mesh(box, new MeshLambertMaterial({ color: '#e0684b', emissive: '#3a1a12' }));
    schaft.frustumCulled = kopf.frustumCulled = false;
    gruppe.add(schaft, kopf);
    return { gruppe, schaft, kopf, box };
  }, []);
  useEffect(
    () => () => {
      schlaeger.box.dispose();
      (schlaeger.schaft.material as MeshLambertMaterial).dispose();
      (schlaeger.kopf.material as MeshLambertMaterial).dispose();
    },
    [schlaeger],
  );

  const { sparsam } = useGrafik();
  /** Grafik-Extras: nie in der Brille oder bei „Sparsam“, `?golfschick=0` schaltet ab. */
  const schick = useMemo(() => !vr && !sparsam && golfSchickGewuenscht(window.location.search + window.location.hash), [vr, sparsam]);
  const zeit = useRef({ value: 0 }).current;
  const ruhig = useMemo(() => prefersReducedMotion(), []);

  // Am Bildschirm steckt der Schmuck in denselben Netzen wie die Bahnen; in der Brille ist er schlichter und erst im Park zu sehen.
  const teile = useMemo(() => parkTeile(lage, hoehe, vr ? OHNE_DEKO : deko, schick), [lage, hoehe, deko, vr, schick]);
  const brillenDeko = useMemo(() => (vr ? dekoFuerBrille(deko) : null), [deko, vr]);
  const schmuck = useRef<Group>(null);
  const verstellt = useMemo(() => sichtBloecke(deko), [deko]);
  const schildDaten = useMemo(() => {
    const s = schilder(lage, hoehe);
    return { ...s, mat: new MeshBasicMaterial({ map: s.tex }) };
  }, [lage, hoehe]);
  const bewegt = useMemo(
    () => ALLE_BAHNEN.flatMap((b, i) => b.bewegt.map((t) => ({ t, o: lage.bahnen[i]!, mover: bewegtesTeil(t) }))),
    [lage],
  );
  const bewegtTeile = useMemo<KenneyPlacement[][]>(
    () =>
      bewegt.map(({ t }) => {
        const s = t.scale;
        if (t.art === 'schieber') return [{ kit: KIT, model: 'block', pos: [0, 0, 0], rotY: t.rot, scale: [SCHIEBER.mass[0], SCHIEBER.mass[1] / 0.1467, SCHIEBER.mass[2]], farbe: [224, 104, 75] }];
        const m = fluegelMitte();
        const f = s * FLUEGEL_STRECKUNG;
        const [x, z] = dreh(t.rot, m[0] * f, m[2] * s);
        return [{ kit: KIT, model: 'windmill', nur: 'blades', pos: [-x, -m[1] * f, -z], rotY: t.rot, scale: [f, f, s] }];
      }),
    [bewegt],
  );

  // --- Gemeinsame Netze ---
  const netze = useMemo(() => {
    const kugel = new SphereGeometry(1, 16, 12);
    const korn = new IcosahedronGeometry(1, 0);
    const box = new BoxGeometry(1, 1, 1);
    const instanz = (geo: SphereGeometry | IcosahedronGeometry, mat: MeshLambertMaterial | MeshBasicMaterial, n: number, name: string) => {
      const m = new InstancedMesh(geo, mat, n);
      m.name = name;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.setColorAt(0, new Color('#ffffff'));
      m.count = 0;
      return m;
    };
    const platten = trittplatten(hoehe);
    const weg = new InstancedMesh(box, new MeshLambertMaterial({ color: '#ffffff' }), platten.length + ALLE_BAHNEN.length * 2);
    weg.name = 'golf-weg';
    const o = new Object3D();
    const c = new Color();
    platten.forEach((p, i) => {
      o.position.set(p.x, p.y + 0.02, p.z);
      o.rotation.set(0, p.yaw + ((i * 37) % 11) * 0.012 - 0.06, 0);
      o.scale.set(1.15, 0.12, 0.92);
      o.updateMatrix();
      weg.setMatrixAt(i, o.matrix);
      weg.setColorAt(i, c.set(i % 3 === 0 ? '#c9b591' : i % 3 === 1 ? '#d6c4a2' : '#bfab88'));
    });
    // Pfosten der Bahnschilder und helle Marke am Abschlag.
    ALLE_BAHNEN.forEach((b, i) => {
      const [x, y, z] = lage.bahnen[i]!;
      const [rx, rz] = dreh(b.plan.blick, SCHILD_SEITE, 0.6);
      o.rotation.set(0, 0, 0);
      o.position.set(x + rx, y + 0.3, z + rz);
      o.scale.set(0.09, 1.25, 0.09);
      o.updateMatrix();
      weg.setMatrixAt(platten.length + i * 2, o.matrix);
      weg.setColorAt(platten.length + i * 2, c.set('#6e4726'));
      o.position.set(x + b.abschlag[0], y + b.abschlag[1] - BALL_R + 0.002, z + b.abschlag[2]);
      o.scale.set(0.42, 0.008, 0.42);
      o.updateMatrix();
      weg.setMatrixAt(platten.length + i * 2 + 1, o.matrix);
      weg.setColorAt(platten.length + i * 2 + 1, c.set('#e8f7ea'));
    });
    weg.computeBoundingSphere();
    return {
      weg,
      baelle: instanz(kugel, ((m) => (schick ? mitSaum(m) : m))(new MeshLambertMaterial({ color: '#ffffff', emissive: '#262626' })), FREMD_MAX + 1, 'golf-baelle'),
      spuren: instanz(korn, new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), (FREMD_MAX + 1) * SPUR, 'golf-spuren'),
      punkte: instanz(korn, new MeshBasicMaterial({ color: '#ffffff', depthTest: true }), PUNKTE, 'golf-vorschau'),
      wasserGeo: new PlaneGeometry(1, 1),
      wasserMat: schick ? teichStoff(zeit) : new MeshBasicMaterial({ color: '#4fa8d6', transparent: true, opacity: 0.85 }),
      schatten: schick ? schatten(FREMD_MAX + 1) : null,
      loecher: schick ? loecher(lage) : null,
      o: new Object3D(),
      c: new Color(),
    };
  }, [hoehe, lage, schick, zeit]);
  useEffect(
    () => () => {
      for (const m of [netze.weg, netze.baelle, netze.spuren, netze.punkte, netze.schatten, netze.loecher]) {
        if (!m) continue;
        m.geometry.dispose();
        (m.material as MeshLambertMaterial).dispose();
        m.dispose();
      }
      netze.wasserGeo.dispose();
      netze.wasserMat.dispose();
    },
    [netze],
  );
  useEffect(
    () => () => {
      schildDaten.geo.dispose();
      schildDaten.tex.dispose();
      schildDaten.mat.dispose();
    },
    [schildDaten],
  );

  // Linke Maustaste halten lädt auf (der Eingabeverwalter kennt mit der Maus nur Klicks).
  useEffect(() => {
    const el = gl.domElement;
    const ab = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) maus.current = { seit: Date.now(), x: e.clientX, y: e.clientY, weg: 0 };
    };
    // Wer gleich zieht, schaut sich um; wer kurz stillhält, lädt auf (danach zielt die Maus weiter).
    const zieht = (e: PointerEvent) => {
      const m = maus.current;
      if (m && Date.now() - m.seit < MAUS_RUHE) m.weg += Math.hypot(e.movementX, e.movementY);
    };
    const auf = (e: PointerEvent) => {
      if (e.button === 0) maus.current = null;
    };
    const weg = () => (maus.current = null);
    el.addEventListener('pointerdown', ab);
    window.addEventListener('pointermove', zieht);
    window.addEventListener('pointerup', auf);
    window.addEventListener('pointercancel', auf);
    window.addEventListener('blur', weg);
    return () => {
      el.removeEventListener('pointerdown', ab);
      window.removeEventListener('pointermove', zieht);
      window.removeEventListener('pointerup', auf);
      window.removeEventListener('pointercancel', auf);
      window.removeEventListener('blur', weg);
    };
  }, [gl]);

  // Prüfhaken für Bildschirmfotos und Proben, wie `__mutschelWarp`.
  useEffect(() => {
    const w = window as unknown as { __mutschelGolf?: unknown };
    w.__mutschelGolf = {
      schlag: (richtung: number, kraft: number) => (apiRef.current.vorgabe = { richtung, kraft }),
      stand: () => ({ aktiv: apiRef.current.aktiv, runde: apiRef.current.runde, phase: zustand.current.phase, fremde: fremde.current.size }),
      vr: () => {
        const e = eigen.current;
        const o = e ? lage.bahnen[e.nr - 1]! : null;
        return { bereit: brille.current.stand !== '', hand: brille.current.hand, ziel: brille.current.ziel, kopf: brille.current.kopf, ball: e && o ? [o[0] + e.p[0], o[1] + e.p[1], o[2] + e.p[2]] : null };
      },
    };
    return () => {
      delete w.__mutschelGolf;
    };
  }, [apiRef, lage]);

  // Schläge der anderen: nur in der Nähe rechnen, höchstens ein paar je Sekunde und Person.
  useEffect(() => {
    const api = apiRef.current;
    api.fremd = (by, s) => {
      const jetzt = Date.now();
      const da = fremde.current.get(by);
      if (da && jetzt - da.start < 300 - TREFF_MS) return;
      const f = figur.current.pos;
      if (!imPark(f[0], f[2], FREMD_NAH)) return;
      const lauf = rechneSchlag(s);
      if (!lauf) return;
      if (!da && fremde.current.size >= FREMD_MAX) {
        const alt = [...fremde.current.entries()].sort((a, b) => a[1].zuletzt - b[1].zuletzt)[0];
        if (alt) fremde.current.delete(alt[0]);
      }
      fremde.current.set(by, { nr: s.bahn, lauf, start: jetzt + TREFF_MS, anschlag: s.kraft, stoss: 0, p: entrastern(s.von), farbe: farbeVon(by), zuletzt: jetzt, weg: false });
      const o = lage.bahnen[s.bahn - 1]!;
      const seine = vr ? null : specOf(by);
      if (!seine) return;
      const [x, y, z] = entrastern(s.von);
      const yaw = (s.richtung / RICHTUNGEN) * 2 * Math.PI + Math.PI;
      gaeste.current.set(by, { spec: seine, lage: { current: { art: 'schwung', x: o[0] + x, y: o[1] + y, z: o[2] + z, yaw, kraft: s.kraft, seit: jetzt } } });
      setGastIds([...gaeste.current.keys()]);
      onSteht(by, true);
    };
    return () => {
      api.fremd = null;
    };
  }, [apiRef, figur, lage, onSound, onSteht, specOf, vr]);

  // Wer den Park verlässt, steht danach wieder ganz normal in der Welt.
  useEffect(() => {
    const andere = gaeste.current;
    return () => {
      for (const id of andere.keys()) onSteht(id, false);
      onSteht('', false);
    };
  }, [onSteht]);

  /** Spielt den Ball bis jetzt weiter; meldet Bandenstöße als Funken und Klang. */
  const spiele = (b: Ball, jetzt: number, ich: boolean): boolean => {
    if (!b.lauf) return false;
    const t = (jetzt - b.start) / 1000;
    const o = lage.bahnen[b.nr - 1]!;
    if (b.anschlag !== undefined && jetzt >= b.start) {
      const kraft = b.anschlag;
      b.anschlag = undefined;
      const weit = Math.hypot(figur.current.pos[0] - o[0], figur.current.pos[2] - o[2]) >= 25;
      if (ich) {
        onSound?.('kenney-aufprall-weich', { volume: 0.25 + kraft / 250 });
        ruettle(kraft > 70 ? 'stoss' : 'tipp');
      } else if (!weit) onSound?.('kenney-aufprall-weich', { volume: 0.2 });
      if (kraft > 55) vorrat.staub([o[0] + b.p[0], o[1] + b.p[1] - BALL_R, o[2] + b.p[2]], { groesse: 0.05 });
    }
    rollAt(b.lauf, t, b.p);
    b.zuletzt = jetzt;
    while (b.stoss < b.lauf.hits.length && b.lauf.hits[b.stoss]!.tick <= t * ROLL_HZ) {
      const h = b.lauf.hits[b.stoss]!;
      b.stoss += 1;
      if (h.speed < 0.7) continue;
      const wo: RollVec = [o[0] + h.at[0], o[1] + h.at[1], o[2] + h.at[2]];
      const staerke = Math.min(1.5, h.speed / 4);
      if (h.material === HOLZ_STOFF) {
        vorrat.funken(wo, { staerke, weg: [o[0] + b.p[0] - wo[0], 0, o[2] + b.p[2] - wo[2]] });
        onSound?.('kenney-aufprall-holz', { volume: Math.min(0.5, 0.12 + staerke * 0.25) * (ich ? 1 : 0.4) });
      } else {
        vorrat.staub(wo, { staerke: staerke * 0.6, farbe: 0xbfeccb, groesse: 0.05 });
        if (ich) onSound?.('kenney-aufprall-weich', { volume: 0.2 });
      }
      if (ich) {
        ruettle(h.speed > 4 ? 'stoss' : 'tipp');
        if (h.speed > 5) vorrat.stoss(0.05, 0.2);
      }
    }
    return t * ROLL_HZ >= b.lauf.ticks;
  };

  useFrame((_, dtRaw, xrFrame) => {
    const dt = Math.min(dtRaw, 0.05);
    const jetzt = Date.now();
    const api = apiRef.current;
    const f = figur.current;
    const nah = api.aktiv || imPark(f.pos[0], f.pos[2], vr ? SICHTWEITE_VR : SICHTWEITE);
    if (wurzel.current) wurzel.current.visible = nah;
    if (schmuck.current) schmuck.current.visible = !vr || imPark(f.pos[0], f.pos[2], 0.5);
    if (!nah) {
      fremde.current.clear();
      return;
    }
    bewegt.forEach(({ mover, o }, i) => {
      const g = beweglich.current[i];
      if (!g) return;
      const p = moverPose(mover, takt(jetzt));
      g.position.set(o[0] + mover.at[0], o[1] + mover.at[1], o[2] + mover.at[2]);
      if (mover.kind === 'slide') g.position.setComponent(mover.axis, g.position.getComponent(mover.axis) + p.shift);
      else g.rotation.set(mover.axis === 0 ? Math.atan2(p.s, p.c) : 0, 0, mover.axis === 2 ? Math.atan2(p.s, p.c) : 0);
    });

    // --- Der eigene Ball ---
    const v = brille.current;
    if (vr !== v.drin) {
      // Nach der Brille schaut die Kamera wieder hinter den Ball.
      if (!vr && api.aktiv) api.ausrichten = true;
      v.drin = vr;
      v.seit = jetzt;
      v.stand = '';
    }
    let kopf: RollVec | null = null;
    let hand: VrHandLage | null = null;
    const z = zustand.current;
    let ziel: { von: RollVec; o: RollVec; b: Bahn } | null = null;
    if (!api.aktiv) {
      eigen.current = null;
      z.phase = 'zielen';
      z.gesperrt = true;
      kamera.current.p = null;
      steht.current = false;
      golfer.current.art = 'weg';
      api.steuer = null;
      api.blick = null;
      v.stand = '';
    } else {
      const nr = api.runde.bahn;
      const b = nr === null ? undefined : bahn(nr);
      if (nr !== null && b && !(z.phase === 'jubel' || z.phase === 'aus') && (!eigen.current || eigen.current.nr !== nr)) {
        eigen.current = { nr, lauf: null, start: 0, stoss: 0, p: entrastern(api.runde.ball), farbe: FARBEN[0], zuletzt: jetzt, weg: false };
        z.phase = 'zielen';
        z.gesperrt = true;
        steht.current = false;
        golfer.current.art = 'weg';
      }
      const ball = eigen.current;
      const o = ball ? lage.bahnen[ball.nr - 1]! : null;
      const eb = ball ? bahn(ball.nr)! : null;
      if (ball && o && eb) {
        /** Der Ball in der Welt. */
        const amBoden: RollVec = [o[0] + ball.p[0], o[1] + ball.p[1], o[2] + ball.p[2]];
        /** In der Brille rollt der Ball sofort, sonst erst, wenn der Schläger der Figur ihn trifft. */
        const vorlauf = vr ? 0 : TREFF_MS;
        const schlage = (richtung: number, kraft: number) => {
          const s: Schlag = { bahn: ball.nr, von: api.runde.ball, richtung, kraft, takt: Math.floor(takt(jetzt + vorlauf)) };
          ball.lauf = rechneSchlag(s);
          ball.start = jetzt + vorlauf;
          ball.anschlag = kraft;
          ball.stoss = 0;
          z.kraft = kraft;
          z.phase = 'rollt';
          golfer.current = { art: 'schwung', x: amBoden[0], y: amBoden[1], z: amBoden[2], yaw: (s.richtung / RICHTUNGEN) * 2 * Math.PI + Math.PI, kraft, seit: jetzt };
          steht.current = false;
          kamera.current.frei = 0;
          onSchlag(s);
        };
        if (vr && api.ausrichten) {
          api.ausrichten = false;
          v.stand = '';
        }
        if (vr) {
          hand = leseHand(gl.xr.getSession(), gl.xr.getReferenceSpace(), xrFrame as XRFrame | undefined, v, hilfsBrille.m);
          kopf = hand ? schlaegerKopf(hand.hand, hand.zeige, amBoden[1]) : null;
          v.kopf = kopf;
          // Neben den Ball stellen, Blick auf ihn. Die ersten Bilder der Sitzung kennen den Kopf noch nicht.
          const platz = `${ball.nr}:${ball.p.join()}:${v.hand}`;
          if (z.phase === 'zielen' && platz !== v.stand && jetzt - v.seit > 500) {
            if (v.stand.slice(0, v.stand.lastIndexOf(':')) !== platz.slice(0, platz.lastIndexOf(':'))) {
              const hin = zielpunkt(eb, ball.p);
              const d = Math.hypot(hin[0] - ball.p[0], hin[2] - ball.p[2]) || 1;
              v.bahn = [(hin[0] - ball.p[0]) / d, (hin[2] - ball.p[2]) / d];
              v.ziel = [...v.bahn];
              v.stick = 0;
            }
            v.stand = platz;
            v.schwung = neuerSchwung();
            const p = standPlatz(amBoden, v.ziel, v.hand);
            camera.getWorldDirection(hilfsBrille.v);
            const dreht = Math.atan2(-p.blick[0], -p.blick[1]) - Math.atan2(-hilfsBrille.v.x, -hilfsBrille.v.z);
            const yaw = f.yaw + Math.atan2(Math.sin(dreht), Math.cos(dreht));
            warp(p.x, p.z, yaw, amBoden[1] + 0.1);
            kopf = null;
          }
        } else if (api.ausrichten) {
          // Kamera hinter den Ball, Blick zum nächsten Stück der Bahn.
          api.ausrichten = false;
          const hin = zielpunkt(eb, ball.p);
          f.yaw = Math.atan2(ball.p[0] - hin[0], ball.p[2] - hin[2]);
          f.pitch = 0.42;
        }
        const m = maus.current;
        const druck = api.eingabe.schlag || (m !== null && m.weg < 7 && jetzt - m.seit > MAUS_RUHE);
        if (!druck) z.gesperrt = false;
        if (z.phase === 'zielen' || z.phase === 'laden') {
          if (!vr) f.yaw -= api.eingabe.seite * dt * (api.eingabe.fein ? 0.9 : 0.22);
          else if (api.eingabe.seite !== 0) {
            // In der Brille dreht der Stick nur die gezeigte Linie, nicht die Welt um einen herum.
            v.ziel = drehRichtung(v.ziel, api.eingabe.seite * dt);
            v.stick = jetzt;
          }
          if (z.phase === 'zielen' && druck && !z.gesperrt) {
            z.phase = 'laden';
            z.seit = jetzt;
          }
          const vorgabe = api.vorgabe;
          if (vorgabe) {
            z.phase = 'laden';
            z.seit = jetzt - 1000;
          }
          if (z.phase === 'laden') {
            z.kraft = vorgabe ? vorgabe.kraft : ladeKraft((jetzt - z.seit) / 1000);
            // Nur angetippt ist noch kein Schlag.
            if (api.eingabe.abbruch || (!druck && jetzt - z.seit < 110)) {
              z.phase = 'zielen';
              z.gesperrt = true;
            } else if (!druck || vorgabe) {
              api.vorgabe = null;
              schlage(vorgabe ? vorgabe.richtung : vr ? richtungVon(v.ziel[0], v.ziel[1]) : richtungVon(-Math.sin(f.yaw), -Math.cos(f.yaw)), z.kraft);
            }
          }
          // Der Schwung mit dem Schläger in der Hand, solange nicht aufgeladen wird und keine Tafel offen ist.
          if (vr && z.phase === 'zielen' && v.stand !== '') {
            if (!kopf || api.vrRuht) v.schwung = neuerSchwung();
            else {
              const davor = v.schwung.proben[v.schwung.proben.length - 1];
              const treffer = schwungSchritt(v.schwung, jetzt / 1000, kopf, amBoden, v.ziel);
              if (treffer) {
                stoss(hand?.quelle, treffer.kraft);
                schlage(richtungVon(treffer.dx, treffer.dz), treffer.kraft);
              } else if (davor && jetzt - v.stick > 3000 && Math.hypot(kopf[0] - davor.x, kopf[2] - davor.z) < 0.3 * (jetzt / 1000 - davor.t)) {
                // Ruhig angesetzt: Die Linie führt vom Schläger durch den Ball.
                v.ziel = ansetzRichtung(kopf, amBoden, v.bahn) ?? v.ziel;
              }
            }
          }
          // `schlage` kann die Phase gewechselt haben (TypeScript sieht das nicht).
          if ((z.phase as GolfPhase) !== 'rollt') ziel = { von: ball.p, o, b: eb };
        }
        if (z.phase === 'rollt' && ball.lauf && spiele(ball, jetzt, true)) {
          const wo: RollVec = [o[0] + ball.p[0], o[1] + ball.p[1], o[2] + ball.p[2]];
          if (ball.lauf.end === 'cup') {
            vorrat.konfetti([wo[0], wo[1] + 0.3, wo[2]]);
            onSound?.('kenney-jingle-ziel', { volume: 0.5 });
            ruettle('jubel');
            z.phase = 'jubel';
            ball.weg = true;
            golfer.current = { art: 'jubel', ...daneben([wo[0], wo[1] + 0.05, wo[2]], f.yaw), kraft: 0, seit: jetzt };
          } else if (ball.lauf.end === 'out') {
            const nass = eb.teiche.some((t) => Math.abs(ball.p[0] - t.pos[0]) < t.breite && Math.abs(ball.p[2] - t.pos[2]) < t.laenge);
            if (nass) vorrat.spritzer(wo);
            else vorrat.staub(wo, { farbe: 0x8cc06a });
            onSound?.(nass ? 'wasser-platschen' : 'kenney-hud-geht-nicht', { volume: 0.4 });
            if (nass) announce('platsch');
            z.phase = 'aus';
            ball.weg = true;
            golfer.current = { art: 'aerger', ...daneben([wo[0], wo[1] + 0, wo[2]], f.yaw), kraft: 0, seit: jetzt };
          } else z.phase = 'aus';
          z.seit = jetzt;
        }
        const warte = z.phase === 'jubel' ? 1900 : ball.lauf?.end === 'out' ? 900 : 250;
        if ((z.phase === 'jubel' || z.phase === 'aus') && ball.lauf && jetzt - z.seit > warte) {
          const lauf = ball.lauf;
          const { runde, ausgang } = nachSchlag(api.runde, lauf.end, lauf.stop);
          api.runde = runde;
          ball.lauf = null;
          ball.weg = false;
          ball.p = entrastern(runde.ball);
          z.phase = 'zielen';
          z.gesperrt = true;
          api.ausrichten = runde.bahn !== null;
          if (runde.bahn === null) {
            eigen.current = null;
            api.aktiv = false;
          }
          onAusgang(ball.nr, ausgang, runde, lauf.end);
        }
      }
    }

    // --- Figur am Ball ---
    const ball = eigen.current;
    const g = golfer.current;
    if (g.art === 'schwung' && jetzt - g.seit > NACHSCHAUEN_MS) g.art = 'weg';
    // In der Brille steht man selbst am Ball.
    if (api.aktiv && ball && !vr) {
      const o = lage.bahnen[ball.nr - 1]!;
      const [dx, dz] = [-Math.sin(f.yaw), -Math.cos(f.yaw)];
      const rollt = z.phase === 'rollt' || z.phase === 'aus' || z.phase === 'jubel';
      const seit = rollt ? 1.5 : GOLFER_ABSTAND;
      const [wx, wz] = [o[0] + ball.p[0] - dz * seit, o[2] + ball.p[2] + dx * seit];
      const [ex, ez] = [wx - f.pos[0], wz - f.pos[2]];
      const d = Math.hypot(ex, ez);
      const los = rollt ? 3 : 0.25;
      // Solange die Figur abschlägt, jubelt oder sich ärgert, bleibt sie stehen.
      const gebannt = rollt && g.art !== 'weg';
      if (!gebannt && !steht.current && d > los) {
        api.steuer = { x: ex / d, z: ez / d, rennen: d > 3.5 };
        if (d < gang.current.d - 0.15) gang.current = { seit: jetzt, d };
        // Kommt die Figur nicht hin (Brücke, Windmühle), steht sie gleich am Ball.
        if (!rollt && jetzt - gang.current.seit > 900) {
          warp(wx, wz, undefined, o[1] + ball.p[1] + 0.1);
          gang.current = { seit: jetzt + 1500, d: Infinity };
        }
      } else {
        api.steuer = { x: 0, z: 0, rennen: false };
        gang.current = { seit: jetzt, d: Infinity };
        if (!rollt) steht.current = true;
      }
      api.blick = Math.atan2(o[0] + ball.p[0] - f.pos[0], o[2] + ball.p[2] - f.pos[2]);
      if (!rollt) {
        if (steht.current) {
          g.art = z.phase === 'laden' ? 'laden' : 'ansprechen';
          g.x = o[0] + ball.p[0];
          g.y = o[1] + ball.p[1];
          g.z = o[2] + ball.p[2];
          g.yaw = f.yaw;
          g.kraft = z.kraft;
        } else g.art = 'weg';
      } else if (g.art === 'ansprechen' || g.art === 'laden') g.art = 'weg';
    } else {
      g.art = 'weg';
      api.steuer = null;
      api.blick = null;
    }

    // --- Schläger in der Hand (Brille) ---
    schlaeger.gruppe.visible = Boolean(api.aktiv && hand && kopf);
    if (hand && kopf) {
      const { v: von, w: nach, q } = hilfsBrille;
      von.set(...hand.hand);
      nach.set(...kopf);
      schlaeger.schaft.position.copy(von).add(nach).multiplyScalar(0.5);
      nach.sub(von);
      const laenge = Math.max(0.01, nach.length());
      schlaeger.schaft.quaternion.copy(q.setFromUnitVectors(OBEN, nach.normalize()));
      schlaeger.schaft.scale.set(0.022, laenge, 0.022);
      schlaeger.kopf.position.set(...kopf);
      schlaeger.kopf.rotation.set(0, Math.atan2(v.ziel[0], v.ziel[1]), 0);
      schlaeger.kopf.scale.set(0.17, 0.06, 0.055);
    }
    const da = golfer.current.art !== 'weg' && !vr;
    if (da !== verborgen.current) {
      verborgen.current = da;
      onSteht('', da);
    }
    for (const [id, gast] of gaeste.current) {
      if (jetzt - gast.lage.current.seit <= NACHSCHAUEN_MS) continue;
      gaeste.current.delete(id);
      setGastIds([...gaeste.current.keys()]);
      onSteht(id, false);
    }

    // --- Vorschau: dieselbe Rechnung wie der Schlag, bis zur zweiten Bande ---
    const { punkte, o: hilfe, c: farbe } = netze;
    if (ziel) {
      const kraft = z.phase === 'laden' ? z.kraft : 45;
      const richtung = vr ? richtungVon(v.ziel[0], v.ziel[1]) : richtungVon(-Math.sin(f.yaw), -Math.cos(f.yaw));
      const t = Math.floor(takt(jetzt + (vr ? 0 : TREFF_MS)) / 16) * 16;
      const key = `${ziel.b.plan.nr}:${api.runde.ball.join()}:${richtung}:${Math.round(kraft / 3)}:${ziel.b.bewegt.length ? t : 0}`;
      if (key !== vorschau.current.key && jetzt - vorschau.current.at > 60) {
        const lauf = rechneSchlag({ bahn: ziel.b.plan.nr, von: api.runde.ball, richtung, kraft, takt: t }, { limit: Math.round(ROLL_HZ * 0.9), maxHits: 2 });
        const n = lauf ? Math.min(PUNKTE, Math.floor(lauf.path.length / 3)) : 0;
        const p: RollVec = [0, 0, 0];
        for (let i = 0; i < n; i += 1) {
          rollAt(lauf!, ((i + 1) / n) * (lauf!.ticks / ROLL_HZ), p);
          hilfe.position.set(ziel.o[0] + p[0], ziel.o[1] + p[1], ziel.o[2] + p[2]);
          hilfe.rotation.set(0, 0, 0);
          hilfe.scale.setScalar(0.045 * (1 - (i / n) * 0.55));
          hilfe.updateMatrix();
          punkte.setMatrixAt(i, hilfe.matrix);
          punkte.setColorAt(i, farbe.set(z.phase === 'laden' ? (kraft > 75 ? '#ff7a5c' : kraft > 45 ? '#ffd15c' : '#c8f5d0') : '#ffffff'));
        }
        punkte.instanceMatrix.needsUpdate = true;
        if (punkte.instanceColor) punkte.instanceColor.needsUpdate = true;
        vorschau.current = { key, at: jetzt, n };
      }
      punkte.count = vorschau.current.n;
    } else {
      punkte.count = 0;
      vorschau.current.key = '';
    }

    // --- Alle Bälle samt Spur ---
    const alle: Ball[] = [];
    if (eigen.current && !eigen.current.weg) alle.push(eigen.current);
    for (const [id, b] of fremde.current) {
      const p = poseOf(id);
      const o = lage.bahnen[b.nr - 1]!;
      if (!p || jetzt - b.zuletzt > 90_000 || Math.hypot(p[0] - o[0], p[2] - o[2]) > 60) {
        fremde.current.delete(id);
        continue;
      }
      if (b.lauf && spiele(b, jetzt, false)) {
        if (b.lauf.end === 'cup') vorrat.konfetti([o[0] + b.p[0], o[1] + b.p[1] + 0.3, o[2] + b.p[2]], 36);
        b.weg = b.lauf.end === 'cup' || b.lauf.end === 'out';
        b.lauf = null;
      }
      if (!b.weg) alle.push(b);
    }
    const { baelle, spuren } = netze;
    let n = 0;
    alle.forEach((b, i) => {
      const o = lage.bahnen[b.nr - 1]!;
      hilfe.rotation.set(0, 0, 0);
      hilfe.position.set(o[0] + b.p[0], o[1] + b.p[1], o[2] + b.p[2]);
      hilfe.scale.setScalar(BALL_R);
      hilfe.updateMatrix();
      baelle.setMatrixAt(i, hilfe.matrix);
      baelle.setColorAt(i, farbe.set(b.farbe));
      if (!b.lauf) return;
      const t = (jetzt - b.start) / 1000;
      const p: RollVec = [0, 0, 0];
      for (let k = 1; k <= SPUR && t - k * 0.035 > 0; k += 1) {
        rollAt(b.lauf, t - k * 0.035, p);
        hilfe.position.set(o[0] + p[0], o[1] + p[1], o[2] + p[2]);
        hilfe.scale.setScalar(BALL_R * 0.8 * (1 - k / (SPUR + 1)));
        hilfe.updateMatrix();
        spuren.setMatrixAt(n, hilfe.matrix);
        spuren.setColorAt(n, farbe);
        n += 1;
      }
    });
    baelle.count = alle.length;
    spuren.count = n;
    if (netze.schatten) {
      alle.forEach((b, i) => {
        const o = lage.bahnen[b.nr - 1]!;
        hilfe.rotation.set(0, 0, 0);
        hilfe.position.set(o[0] + b.p[0], o[1] + b.p[1] - BALL_R + 0.012, o[2] + b.p[2]);
        hilfe.scale.set(BALL_R * 2.1, 1, BALL_R * 2.1);
        hilfe.updateMatrix();
        netze.schatten!.setMatrixAt(i, hilfe.matrix);
      });
      netze.schatten.count = alle.length;
      netze.schatten.visible = alle.length > 0;
      netze.schatten.instanceMatrix.needsUpdate = true;
    }
    zeit.value = ruhig ? 0 : (jetzt / 1000) % 600;
    if (netze.loecher) {
      // Das Loch der eigenen Bahn pulsiert hell, die anderen glimmen nur.
      const dran = api.aktiv ? eigen.current?.nr : undefined;
      const puls = ruhig ? 1 : 0.85 + Math.sin(jetzt / 320) * 0.15;
      ALLE_BAHNEN.forEach((_, i) => netze.loecher!.setColorAt(i, i + 1 === dran ? farbe.setRGB(1 * puls, 0.72 * puls, 0.18 * puls) : farbe.setRGB(0.2, 0.15, 0.05)));
      netze.loecher.instanceColor!.needsUpdate = true;
    }
    baelle.visible = alle.length > 0;
    spuren.visible = n > 0;
    punkte.visible = punkte.count > 0;
    for (const m of [baelle, spuren]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // --- Ballkamera ---
    if (api.aktiv && ball && !vr) {
      const o = lage.bahnen[ball.nr - 1]!;
      const k = kamera.current;
      const p: RollVec = [o[0] + ball.p[0], o[1] + ball.p[1], o[2] + ball.p[2]];
      if (!k.p || Math.hypot(k.p[0] - p[0], k.p[2] - p[2]) > 25) k.p = [...p];
      const [ax, , az] = k.p;
      // Beim Abschlag bleibt die Kamera kurz stehen, damit man den Schwung sieht, und zieht dann dem Ball nach.
      const imSchwung = golfer.current.art === 'schwung' && jetzt - golfer.current.seit < 850;
      const weich = imSchwung ? 0 : 1 - Math.exp(-dt * 9);
      for (let i = 0; i < 3; i += 1) k.p[i]! += (p[i]! - k.p[i]!) * weich;
      if (api.eingabe.schauen) k.frei = jetzt;
      const tempo = Math.hypot(k.p[0] - ax, k.p[2] - az) / Math.max(dt, 0.001);
      // Die Kamera dreht dem Ball nach, außer man schaut sich gerade selbst um.
      if (z.phase === 'rollt' && !imSchwung && tempo > 1.2 && jetzt - k.frei > 1200 && Math.abs(p[1] - k.p[1]) < 0.4) {
        const hinter = Math.atan2(ax - k.p[0], az - k.p[2]);
        f.yaw += Math.atan2(Math.sin(hinter - f.yaw), Math.cos(hinter - f.yaw)) * (1 - Math.exp(-dt * 1.3));
      }
      const weit = Math.max(2.4, Math.min(14, zoomRef.current * 0.42));
      // Leicht (beim Ausholen weiter) zur Seite, der Figur gegenüber: So sind Figur, Schläger und Ball zu sehen.
      const seitlich = z.phase === 'laden' || imSchwung ? -1.1 : z.phase === 'zielen' ? -0.3 : 0;
      schwenk.current += (seitlich - schwenk.current) * (1 - Math.exp(-dt * 4));
      heran.current += ((z.phase === 'laden' || imSchwung ? Math.min(1, 3.3 / weit) : 1) - heran.current) * (1 - Math.exp(-dt * 4));
      const cam = orbitCamera({ feet: k.p, yaw: f.yaw + schwenk.current, elevation: Math.max(0.12, f.pitch), distance: weit * heran.current, eye: 0.35, blocked: (x, zz, h) => verstellt(x, zz, h) || imTor(x, zz, h), ground: (x, zz) => hoehe(x, zz) });
      const [sx, sy] = vorrat.kameraVersatz(jetzt / 1000);
      camera.position.set(cam.position[0] + sx, cam.position[1] + sy, cam.position[2]);
      camera.lookAt(cam.target[0] + sx, cam.target[1] + sy, cam.target[2]);
    }

    const phase: GolfPhase = z.phase === 'laden' ? 'laden' : z.phase === 'zielen' ? 'zielen' : 'rollt';
    // In der Brille steht die Kraft des Schwungs auch noch da, während der Ball rollt.
    const kraft = phase === 'laden' || (vr && phase === 'rollt') ? z.kraft : 0;
    const meldung = `${phase}:${kraft}`;
    if (api.aktiv && meldung !== z.gemeldet) {
      z.gemeldet = meldung;
      onStand({ phase, kraft });
    }
  });

  return (
    <group ref={wurzel} name="golfpark" visible={false}>
      <BaumMerged placements={teile} cellSize={27} />
      {bewegtTeile.map((p, i) => (
        <group key={i} ref={(g) => void (beweglich.current[i] = g)}>
          <KenneyParts placements={p} merge={p[0]!.farbe ? 64 : false} />
        </group>
      ))}
      <Golfer lageRef={golfer} spec={spec} outline={outline} ohneFigur={vr} />
      {gastIds.map((id) => {
        const gast = gaeste.current.get(id);
        return gast ? <Golfer key={id} lageRef={gast.lage} spec={gast.spec} outline={outline} /> : null;
      })}
      {ALLE_BAHNEN.flatMap((b, i) =>
        b.teiche.map((t, k) => {
          const o = lage.bahnen[i]!;
          const quer = b.plan.blick === 90 || b.plan.blick === 270;
          return <mesh key={`${i}-${k}`} geometry={netze.wasserGeo} material={netze.wasserMat} rotation={[-Math.PI / 2, 0, 0]} position={[o[0] + t.pos[0], o[1] + 0.02, o[2] + t.pos[2]]} scale={quer ? [t.laenge, t.breite, 1] : [t.breite, t.laenge, 1]} />;
        }),
      )}
      {netze.loecher && <primitive object={netze.loecher} />}
      {netze.schatten && <primitive object={netze.schatten} />}
      <primitive object={netze.weg} />
      <primitive object={netze.baelle} />
      <primitive object={netze.spuren} />
      <primitive object={netze.punkte} />
      {vr && <primitive object={schlaeger.gruppe} />}
      <mesh geometry={schildDaten.geo} material={schildDaten.mat} />
      <group ref={schmuck}>
        {brillenDeko && <BaumMerged placements={brillenDeko} cellSize={45} />}
        <GolfSchmuck deko={deko} />
      </group>
      <EffektSchicht vorrat={vorrat} />
    </group>
  );
}

/** Platz neben dem Ball, der Kamera zugewandt: Dort jubelt oder ärgert sich die Figur gut sichtbar. */
function daneben(ball: RollVec, yaw: number): { x: number; y: number; z: number; yaw: number } {
  return { x: ball[0] + Math.cos(yaw) * 0.75, y: ball[1] - BALL_R, z: ball[2] - Math.sin(yaw) * 0.75, yaw };
}

/** Nächster Punkt der Mittellinie vor dem Ball: dorthin zeigt die Kamera zuerst. */
function zielpunkt(b: Bahn, p: RollVec): RollVec {
  let best = 1;
  let d = Infinity;
  for (let i = 1; i < b.linie.length; i += 1) {
    const [a, c] = [b.linie[i - 1]!, b.linie[i]!];
    const [ux, uy, uz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const l2 = ux * ux + uy * uy + uz * uz || 1e-9;
    const f = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy + (p[2] - a[2]) * uz) / l2));
    const e = (a[0] + ux * f - p[0]) ** 2 + (a[1] + uy * f - p[1]) ** 2 + (a[2] + uz * f - p[2]) ** 2;
    if (e < d - 1e-6) {
      d = e;
      best = f > 0.8 && i + 1 < b.linie.length ? i + 1 : i;
    }
  }
  return b.linie[best]!;
}



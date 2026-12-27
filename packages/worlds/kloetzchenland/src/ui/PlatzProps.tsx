import type { Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { STELLEN, schwimmerTiefe, stelleAn, stelleLesen, wurfFortschritt, type AngelKarte, type AngelLauf } from '../angeln';
import { BAENKE, FEUER, SITZE, STUEMPFE, TAFEL, waermeZeichen, type PersonLage } from '../platz';
import { surfaceFromGrid } from './WorldAnimals';

/*
 * Zeichnet Bänke, Baumstümpfe, Lagerfeuer und Treffpunkt-Tafel (L5 #1872). Nichts davon sind Voxel: Die Teile
 * werden einmal zu wenigen Gittern gebündelt (Holz, Stein, Tafel), das Feuer ist ein Leuchtkörper ohne eigenes
 * Licht (das Lichtbudget `PERF_BUDGET.lights` ≤ 4 ist mit drei Lichtern der Welt schon fast ausgeschöpft).
 * Alle Wahl- und Zählregeln stehen in `../platz.ts`.
 */

/** Wie die Bühne die Sitze kennt: Geländehöhe je Sitz und Sitze, die nicht benutzbar sind (Baum, Wasser, Bau davor). */
export interface SitzKarte {
  hoehe: Map<string, number>;
  fehlt: Set<string>;
}

const HOLZ = '#8b5e3c';
const STEIN = '#8d8a84';
const GLUT = '#ff8a2a';
const MAX_ZEICHEN = 8;
const FUNKEN = 22;

interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Drehung um die Hochachse. */
  yaw?: number;
}

function boxGeometry(boxes: readonly Box[]): BufferGeometry | null {
  if (boxes.length === 0) return null;
  const parts = boxes.map((b) => {
    const g = new BoxGeometry(b.w, b.h, b.d).toNonIndexed();
    const m = new Matrix4().compose(new Vector3(b.x, b.y + b.h / 2, b.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), b.yaw ?? 0), new Vector3(1, 1, 1));
    g.applyMatrix4(m);
    g.deleteAttribute('uv');
    return g;
  });
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/** Bänke und Baumstümpfe als Boxen (Weltkoordinaten, Höhe aus der Karte). */
function holzBoxen(karte: SitzKarte): Box[] {
  const out: Box[] = [];
  for (const b of BAENKE) {
    const ids = SITZE.filter((s) => s.id.startsWith(`${b.id}-`));
    if (ids.some((s) => karte.fehlt.has(s.id) || !karte.hoehe.has(s.id))) continue;
    const y = Math.min(...ids.map((s) => karte.hoehe.get(s.id)!));
    const { x, z } = b.mitte;
    const yaw = b.yaw;
    // Sitzbrett, Lehne und zwei Füße; die Länge liegt vor der Drehung auf x.
    const local = (lx: number, lz: number): { x: number; z: number } => ({
      x: x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      z: z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
    });
    out.push({ ...local(0, 0), y: y + 0.38, w: 1.9, h: 0.1, d: 0.5, yaw });
    for (const lx of [-0.8, 0.8]) out.push({ ...local(lx, 0), y, w: 0.14, h: 0.38, d: 0.44, yaw });
  }
  for (const s of STUEMPFE) {
    if (karte.fehlt.has(s.id) || !karte.hoehe.has(s.id)) continue;
    out.push({ x: s.x, y: karte.hoehe.get(s.id)!, z: s.z, w: 0.62, h: 0.42, d: 0.62 });
  }
  return out;
}

function tafelPfosten(y: number): Box[] {
  const { x, z } = TAFEL;
  return [
    { x: x - 0.9, y, z, w: 0.14, h: 1.9, d: 0.14 },
    { x: x + 0.9, y, z, w: 0.14, h: 1.9, d: 0.14 },
  ];
}

function feuerBoxen(y: number): { stein: Box[]; holz: Box[] } {
  const stein: Box[] = [];
  const n = 8;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    stein.push({ x: FEUER.x + Math.cos(a) * 0.85, y, z: FEUER.z + Math.sin(a) * 0.85, w: 0.4, h: 0.3, d: 0.4, yaw: a });
  }
  const holz: Box[] = [
    { x: FEUER.x, y: y + 0.05, z: FEUER.z, w: 1.0, h: 0.16, d: 0.16, yaw: 0.5 },
    { x: FEUER.x, y: y + 0.05, z: FEUER.z, w: 1.0, h: 0.16, d: 0.16, yaw: -0.5 },
  ];
  return { stein, holz };
}

/** Schrift der Tafel als kleine Textur: nur „Treffpunkt“ und die zwei festen Namen, nie mehr. */
function tafelTextur(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#f2e3c2';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#8b5e3c';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 248, 120);
  g.fillStyle = '#3d2a18';
  g.textAlign = 'center';
  g.font = 'bold 34px sans-serif';
  g.fillText('Treffpunkt', 128, 56);
  g.font = '22px sans-serif';
  g.fillText('Rumpelpfad  -  Bibliothek', 128, 98);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Angeln (#1944): geteilte Karte der Stellen und der eigene Lauf (aus der Bühne). */
export interface AngelnProps {
  karteRef: RefObject<AngelKarte>;
  laufRef: RefObject<AngelLauf | null>;
}

const ANGEL_HOLZ = '#a0764a';
const SCHNUR = '#e8e8e0';
const SCHWIMMER = '#e0442c';

interface PlatzPropsProps {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  /** Kennungen der gerade sichtbaren fremden Figuren und ihre Posen. */
  remoteIds: readonly string[];
  getPoseRef: (id: string) => RefObject<AvatarPoseRefState>;
  hiddenRef: RefObject<ReadonlySet<string>>;
  calmRef: RefObject<boolean>;
  quality: Figure3dQuality;
  karteRef: RefObject<SitzKarte>;
  /** Die Höhen sind bekannt oder endgültig als „fehlt“ markiert. */
  onKarte: () => void;
  /** Angelstellen (#1944); `null` = ausgeschaltet. */
  angeln?: AngelnProps | null;
}

export function PlatzProps({ gridRef, playerPoseRef, remoteIds, getPoseRef, hiddenRef, calmRef, quality, karteRef, onKarte, angeln = null }: PlatzPropsProps) {
  const holzRef = useRef<Mesh>(null);
  const steinRef = useRef<Mesh>(null);
  const tafelHolzRef = useRef<Mesh>(null);
  const tafelBrettRef = useRef<Mesh>(null);
  const brennholzRef = useRef<Mesh>(null);
  const flammeRef = useRef<Group>(null);
  const funkenRef = useRef<Points>(null);
  const zeichenRef = useRef<(Group | null)[]>([]);
  const versuche = useRef(0);
  const sucheAcc = useRef(0);
  const fertig = useRef(false);
  const uhr = useRef(0);
  const angelAcc = useRef(0);
  const angelVersuche = useRef(0);
  const angelGruppen = useRef<(Group | null)[]>([]);
  const angelTeile = useRef<{ rute: Mesh; schnur: Mesh; schwimmer: Mesh }[]>([]);

  const holzMat = useMemo(() => new MeshLambertMaterial({ color: HOLZ }), []);
  const steinMat = useMemo(() => new MeshLambertMaterial({ color: STEIN }), []);
  const textur = useMemo(() => tafelTextur(), []);
  const brettMat = useMemo(() => new MeshLambertMaterial({ color: textur ? '#ffffff' : '#f2e3c2', map: textur }), [textur]);
  const flammeMat = useMemo(() => new MeshBasicMaterial({ userData: { glut: 1.8 }, color: GLUT, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }), []);
  // Je Wärme-Zeichen drei eigene Stoffe, damit jede Welle für sich verblasst.
  const zeichenMats = useMemo(
    () => Array.from({ length: MAX_ZEICHEN * 3 }, () => new MeshBasicMaterial({ color: '#ffb35c', transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })),
    [],
  );
  const funkenMat = useMemo(() => new PointsMaterial({ userData: { glut: 2.2 }, color: '#ffc46b', size: 0.09, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }), []);
  const funkenGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(FUNKEN * 3), 3));
    return g;
  }, []);
  const ruteMat = useMemo(() => new MeshLambertMaterial({ color: ANGEL_HOLZ }), []);
  const schnurMat = useMemo(() => new MeshBasicMaterial({ color: SCHNUR }), []);
  const schwimmerMat = useMemo(() => new MeshLambertMaterial({ color: SCHWIMMER }), []);
  // Einheitsquader entlang +z (Länge 1), damit `lookAt` und `scale.z` ihn als Strecke zwischen zwei Punkten ausrichten.
  const ruteGeo = useMemo(() => new BoxGeometry(0.05, 0.05, 1).translate(0, 0, 0.5), []);
  const schnurGeo = useMemo(() => new BoxGeometry(0.015, 0.015, 1).translate(0, 0, 0.5), []);
  const schwimmerGeo = useMemo(() => new SphereGeometry(0.1, 8, 6), []);
  const flammeGeo = useMemo(() => new BoxGeometry(0.34, 0.8, 0.34), []);
  const zeichenGeo = useMemo(() => new BoxGeometry(0.5, 0.05, 0.5), []);

  useEffect(
    () => () => {
      for (const m of [holzMat, steinMat, brettMat, flammeMat, funkenMat, ruteMat, schnurMat, schwimmerMat, ...zeichenMats]) m.dispose();
      ruteGeo.dispose();
      schnurGeo.dispose();
      schwimmerGeo.dispose();
      textur?.dispose();
      funkenGeo.dispose();
      flammeGeo.dispose();
      zeichenGeo.dispose();
      for (const r of [holzRef, steinRef, brennholzRef, tafelHolzRef, tafelBrettRef]) r.current?.geometry.dispose();
    },
    [holzMat, steinMat, brettMat, flammeMat, zeichenMats, funkenMat, textur, funkenGeo, flammeGeo, zeichenGeo, ruteMat, schnurMat, schwimmerMat, ruteGeo, schnurGeo, schwimmerGeo],
  );

  const yFeuer = useRef<number | null>(null);
  const yTafel = useRef<number | null>(null);

  /** Angelstellen: Höhen lesen, dann Angel, Schnur und Schwimmer an Stellen mit eigener oder fremder Person zeichnen. */
  const angelnZeichnen = (dt: number): void => {
    if (!angeln) return;
    const karte = angeln.karteRef.current;
    const alle = STELLEN.every((st) => karte.stand.has(st.id) || karte.fehlt.has(st.id));
    if (!alle) {
      angelAcc.current += dt;
      if (angelAcc.current >= 0.5) {
        angelAcc.current = 0;
        angelVersuche.current += 1;
        const grid = gridRef.current;
        for (const st of STELLEN) {
          if (karte.stand.has(st.id) || karte.fehlt.has(st.id)) continue;
          const r = stelleLesen(grid, st);
          if (r === 'fehlt') karte.fehlt.add(st.id);
          else if (r) {
            karte.stand.set(st.id, r.stand);
            karte.wasser.set(st.id, r.wasser);
          }
        }
        if (angelVersuche.current >= 40) for (const st of STELLEN) if (!karte.stand.has(st.id)) karte.fehlt.add(st.id);
      }
    }
    // Wer steht gerade auf einer Stelle? Eigene Person mit Lauf zeigt den Schwimmer genau nach Takt, fremde ruhig treibend.
    const lauf = angeln.laufRef.current;
    const jetzt = Date.now();
    const belegt = new Map<string, boolean>();
    if (lauf) belegt.set(lauf.stelle, true);
    const hiddenSet = hiddenRef.current;
    if (!calmRef.current) {
      for (const id of remoteIds) {
        if (hiddenSet.has(id)) continue;
        const p = getPoseRef(id).current;
        if (!p || p.action === 'sitzen') continue;
        const st = stelleAn(p.pos[0], p.pos[2]);
        if (st && !belegt.has(st.id)) belegt.set(st.id, false);
      }
    }
    STELLEN.forEach((st, i) => {
      const g = angelGruppen.current[i];
      const teile = angelTeile.current[i];
      if (!g || !teile) return;
      const eigen = belegt.get(st.id);
      const stand = karte.stand.get(st.id);
      const wasser = karte.wasser.get(st.id);
      if (eigen === undefined || stand === undefined || wasser === undefined || karte.fehlt.has(st.id)) {
        if (g.visible) g.visible = false;
        return;
      }
      g.visible = true;
      // Angel: Griff vor der Hand, Spitze schräg über dem Wasser.
      const dx = Math.sin(st.yaw);
      const dz = Math.cos(st.yaw);
      const griff = { x: st.x + dx * 0.3, y: stand + 0.9, z: st.z + dz * 0.3 };
      const spitze = { x: st.x + dx * 1.6, y: stand + 1.7, z: st.z + dz * 1.6 };
      teile.rute.position.set(griff.x, griff.y, griff.z);
      teile.rute.lookAt(spitze.x, spitze.y, spitze.z);
      teile.rute.scale.z = Math.hypot(spitze.x - griff.x, spitze.y - griff.y, spitze.z - griff.z);
      // Schwimmer: eigene Person nach Takt (Flug, Wippen, Zucken), fremde nur sanft treibend; nach dem Einholen weg.
      const eigenerLauf = eigen ? lauf : null;
      const draussen = eigenerLauf ? eigenerLauf.ausgeworfenAm !== null : true;
      teile.schnur.visible = draussen;
      teile.schwimmer.visible = draussen;
      if (!draussen) return;
      let sx = st.schwimmerX;
      let sy = wasser + 0.03;
      let sz = st.schwimmerZ;
      if (eigenerLauf && eigenerLauf.ausgeworfenAm !== null) {
        const seit = jetzt - eigenerLauf.ausgeworfenAm;
        const u = wurfFortschritt(seit);
        sx = spitze.x + (st.schwimmerX - spitze.x) * u;
        sz = spitze.z + (st.schwimmerZ - spitze.z) * u;
        sy = spitze.y + (wasser + 0.03 - spitze.y) * u + Math.sin(u * Math.PI) * 0.9 - schwimmerTiefe(seit);
      } else {
        sy += 0.02 * Math.sin(uhr.current * 2 + i);
      }
      teile.schwimmer.position.set(sx, sy, sz);
      teile.schnur.position.set(spitze.x, spitze.y, spitze.z);
      teile.schnur.lookAt(sx, sy, sz);
      teile.schnur.scale.z = Math.hypot(sx - spitze.x, sy - spitze.y, sz - spitze.z);
    });
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    uhr.current += dt;

    // Höhen aus dem Gelände lesen, bis sie da sind (Chunks laden nach); nach 40 Versuchen gilt Fehlendes als unbenutzbar.
    if (!fertig.current) {
      sucheAcc.current += dt;
      if (sucheAcc.current >= 0.5) {
        sucheAcc.current = 0;
        versuche.current += 1;
        const surface = surfaceFromGrid(gridRef.current);
        const karte = karteRef.current;
        for (const s of SITZE) {
          if (karte.hoehe.has(s.id)) continue;
          const y = surface(s.x, s.z);
          if (y !== null) karte.hoehe.set(s.id, y);
        }
        if (yFeuer.current === null) yFeuer.current = surface(FEUER.x, FEUER.z);
        if (yTafel.current === null) yTafel.current = surface(TAFEL.x, TAFEL.z);
        const alle = SITZE.every((s) => karte.hoehe.has(s.id)) && yFeuer.current !== null && yTafel.current !== null;
        if (alle || versuche.current >= 40) {
          for (const s of SITZE) if (!karte.hoehe.has(s.id)) karte.fehlt.add(s.id);
          fertig.current = true;
          const holz = boxGeometry(holzBoxen(karte));
          if (holz && holzRef.current) holzRef.current.geometry = holz;
          if (yFeuer.current !== null) {
            const f = feuerBoxen(yFeuer.current);
            const stein = boxGeometry(f.stein);
            const holzF = boxGeometry(f.holz);
            if (steinRef.current && stein) steinRef.current.geometry = stein;
            // Das Brennholz teilt sich das Holzgitter der Bänke nicht (anderes Gitter, gleiches Material).
            if (brennholzRef.current && holzF) brennholzRef.current.geometry = holzF;
          }
          if (yTafel.current !== null) {
            const h = boxGeometry(tafelPfosten(yTafel.current));
            if (tafelHolzRef.current && h) tafelHolzRef.current.geometry = h;
            // Das Brett behält die UV des Quaders, damit die Textur mit der festen Beschriftung passt.
            if (tafelBrettRef.current) tafelBrettRef.current.geometry = brettGeometrie(yTafel.current);
          }
          for (const r of [holzRef, steinRef, brennholzRef, tafelHolzRef, tafelBrettRef]) if (r.current) r.current.visible = true;
          onKarte();
        }
      }
    }

    if (angeln) angelnZeichnen(dt);

    // Flammen: zwei verschränkte Körper flackern; ohne eigenes Licht.
    const yf = yFeuer.current;
    if (flammeRef.current && yf !== null) {
      flammeRef.current.visible = true;
      flammeRef.current.position.set(FEUER.x, yf + 0.25, FEUER.z);
      const t = uhr.current;
      flammeRef.current.children.forEach((c, i) => {
        const f = 0.8 + 0.25 * Math.sin(t * (7 + i * 2.3) + i) + 0.1 * Math.sin(t * 17 + i * 5);
        c.scale.set(1 - 0.2 * (f - 0.8), f, 1 - 0.2 * (f - 0.8));
        c.rotation.y = t * (0.8 + i * 0.4);
        c.position.y = 0.4 * f * (1 - i * 0.2);
      });
    }
    // Funken steigen langsam auf und verschwinden; die Zahl ist fest, bei „einfach“ ruht die Bewegung.
    const funken = funkenRef.current;
    if (funken && yf !== null) {
      funken.visible = quality !== 'einfach';
      if (funken.visible) {
        const pos = funken.geometry.getAttribute('position') as BufferAttribute;
        const t = uhr.current;
        for (let i = 0; i < FUNKEN; i += 1) {
          const phase = (t * 0.35 + i / FUNKEN) % 1;
          const a = i * 2.399;
          pos.setXYZ(i, FEUER.x + Math.cos(a) * 0.3 * (0.4 + phase), yf + 0.5 + phase * 2.2, FEUER.z + Math.sin(a) * 0.3 * (0.4 + phase));
        }
        pos.needsUpdate = true;
      }
    }

    // Wärme-Zeichen über Sitzenden am Feuer (nur Animation, kein Text).
    const eigen = playerPoseRef.current;
    const personen: PersonLage[] = [{ id: 'ich', eigen: true, pos: eigen.pos, action: eigen.action ?? null }];
    for (const id of remoteIds) {
      const p = getPoseRef(id).current;
      if (p) personen.push({ id, eigen: false, pos: p.pos, action: p.action ?? null });
    }
    const hiddenSet = hiddenRef.current;
    const liste = waermeZeichen(personen, { ruhig: calmRef.current, ausgeblendet: (id) => hiddenSet.has(id), max: MAX_ZEICHEN });
    for (let i = 0; i < MAX_ZEICHEN; i += 1) {
      const g = zeichenRef.current[i];
      if (!g) continue;
      const p = liste[i];
      if (!p) {
        if (g.visible) g.visible = false;
        continue;
      }
      g.visible = true;
      g.position.set(p.pos[0], p.pos[1] + 2.0, p.pos[2]);
      g.children.forEach((c, k) => {
        const phase = (uhr.current * 0.5 + k / 3 + i * 0.13) % 1;
        c.position.y = phase * 0.55;
        c.scale.setScalar(0.6 + phase * 0.7);
        ((c as Mesh).material as MeshBasicMaterial).opacity = 0.55 * (1 - phase);
      });
    }
  });

  return (
    <>
      <mesh ref={holzRef} material={holzMat} visible={false}>
        <bufferGeometry />
      </mesh>
      <mesh ref={steinRef} material={steinMat} visible={false}>
        <bufferGeometry />
      </mesh>
      <mesh ref={brennholzRef} material={holzMat} visible={false}>
        <bufferGeometry />
      </mesh>
      <mesh ref={tafelHolzRef} material={holzMat} visible={false}>
        <bufferGeometry />
      </mesh>
      <mesh ref={tafelBrettRef} material={brettMat} visible={false}>
        <bufferGeometry />
      </mesh>
      <group ref={flammeRef} visible={false}>
        <mesh geometry={flammeGeo} material={flammeMat} />
        <mesh geometry={flammeGeo} material={flammeMat} />
      </group>
      <points ref={funkenRef} geometry={funkenGeo} material={funkenMat} visible={false} frustumCulled={false} />
      {angeln &&
        STELLEN.map((st, i) => (
          <group key={st.id} ref={(el) => { angelGruppen.current[i] = el; }} visible={false}>
            <mesh ref={(el) => { if (el) { const t = (angelTeile.current[i] ??= {} as { rute: Mesh; schnur: Mesh; schwimmer: Mesh }); t.rute = el; } }} geometry={ruteGeo} material={ruteMat} frustumCulled={false} />
            <mesh ref={(el) => { if (el) { const t = (angelTeile.current[i] ??= {} as { rute: Mesh; schnur: Mesh; schwimmer: Mesh }); t.schnur = el; } }} geometry={schnurGeo} material={schnurMat} frustumCulled={false} />
            <mesh ref={(el) => { if (el) { const t = (angelTeile.current[i] ??= {} as { rute: Mesh; schnur: Mesh; schwimmer: Mesh }); t.schwimmer = el; } }} geometry={schwimmerGeo} material={schwimmerMat} frustumCulled={false} />
          </group>
        ))}
      {Array.from({ length: MAX_ZEICHEN }, (_, i) => (
        <group key={i} ref={(el) => { zeichenRef.current[i] = el; }} visible={false}>
          {[0, 1, 2].map((k) => (
            <mesh key={k} geometry={zeichenGeo} material={zeichenMats[i * 3 + k]!} />
          ))}
        </group>
      ))}
    </>
  );
}

/** Tafelbrett mit UV (Vorderseite +z zeigt die Textur). */
function brettGeometrie(y: number): BufferGeometry {
  const g = new BoxGeometry(1.9, 1.0, 0.1);
  g.translate(TAFEL.x, y + 1.4, TAFEL.z + 0.04);
  return g;
}

/*
 * Die eigenen Drachen in der Stadt: der eigene und die der anderen. Jeder bewegt sich nach seinem Flug: kräftige Schläge
 * beim Steigen, ruhige Schwingen beim Gleiten, angelegte Flügel im Sturzflug, eine Rolle beim Wirbel. Bei hohem Tempo
 * ziehen die Flügelspitzen Schweife.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { AdditiveBlending, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import type { ReitSitz } from '@brett-und-blatt/welt3d';
import { LANDUNG } from '../drache/ankunft';
import { TEMPO_RAUSCH } from '../drache/flug';
import type { DracheSzene } from './useDrache';
import { DracheFeuer } from './dracheFeuer';
import { AUFSTIEG_GELENKE, baueDrache, DRACHE_SITZ, DRACHE_TIERSITZ, RUMPF_Y, type DracheKoerper } from './dracheModell';

export interface DracheLage {
  x: number;
  y: number;
  z: number;
  yaw: number;
  neigung: number;
  rolle: number;
  luft: boolean;
  tempo: number;
  /** Fortschritt der Wirbel-Rolle (1 → 0). */
  wirbel: number;
  /** Sekunden seit dem letzten Manöver: kurz danach schlägt er kräftig. */
  schlag: number;
  /** Restliche Sekunden des Feuerstoßes. */
  feuer?: number;
  /** Wie weit der Schwanz als Aufstieg am Boden liegt (0 … 1). */
  schweifAb?: number;
}

interface Tier {
  k: DracheKoerper;
  /** Phase des Flügelschlags und wie weit die Flügel angelegt, gespreizt oder gefaltet sind. */
  phase: number;
  kraft: number;
  sturz: number;
  falte: number;
  /** Abgelegter Schwanz, weich nachgeführt. */
  ab: number;
  weg: number;
  letzte: [number, number] | null;
}

const SPUR = 26;

/**
 * Stellt alle Gelenke für diesen Augenblick. Wahr, wenn gerade ein kräftiger, sichtbarer Niederschlag der Flügel beginnt
 * (dazu gehört der Flügelklang; beim Gleiten, Sturzflug und am Boden bleibt es still).
 */
function bewege(t: Tier, l: DracheLage, dt: number): boolean {
  const zu = (alt: number, neu: number, tempo: number) => alt + (neu - alt) * (1 - Math.exp(-dt * tempo));
  const steigt = l.luft && (l.neigung > 0.12 || l.schlag < 1.3 || l.tempo < 22);
  t.kraft = zu(t.kraft, l.luft ? (steigt ? 1 : 0.1) : 0, 3.5);
  t.sturz = zu(t.sturz, l.luft ? Math.max(0, Math.min(1, (-l.neigung - 0.2) / 0.6)) : 0, 4);
  t.falte = zu(t.falte, l.luft ? 0 : 1, 6);
  t.ab = zu(t.ab, l.schweifAb ?? 0, 6);
  const vorher = t.phase;
  t.phase += dt * (3.2 + 4.2 * t.kraft + (l.schlag < 0.6 ? 3 : 0));
  const gang = t.letzte ? Math.hypot(l.x - t.letzte[0], l.z - t.letzte[1]) : 0;
  t.letzte = [l.x, l.z];
  if (!l.luft && gang < 3) t.weg += gang;

  const { k } = t;
  const schlag = Math.sin(t.phase);
  const nach = Math.sin(t.phase - 0.9);
  const spitze = Math.sin(t.phase - 1.7);
  const hub = (0.12 + 0.55 * t.kraft) * (1 - t.sturz) * (1 - t.falte);
  k.fluegel.forEach(([schulter, ellbogen, hand], i) => {
    const s = i === 0 ? 1 : -1;
    // Heben ist eine Drehung um die Längsachse, Anlegen eine nach hinten; gefaltet stehen die Flügel hoch am Rücken.
    schulter.rotation.set(0, s * (t.sturz * 0.55 + t.falte * 1.15), s * (0.12 + schlag * hub - t.sturz * 0.1 + t.falte * 0.75), 'YZX');
    ellbogen.rotation.set(0, s * (t.sturz * 0.65 - t.falte * 2.3), s * (nach * hub * 0.75 + t.falte * 0.15), 'YZX');
    hand.rotation.set(0, s * (t.sturz * 0.7 + t.falte * 2.2), s * (spitze * hub * 0.6 - 0.05), 'YZX');
  });
  // Beim Niederschlag hebt sich der Rumpf.
  k.rumpf.position.y = RUMPF_Y - nach * hub * 0.3 + (l.luft ? 0 : Math.abs(Math.sin(t.weg * 1.6)) * 0.08);
  k.hals.forEach((h, i) => {
    h.rotation.x = l.luft ? 0.22 - t.sturz * 0.05 + Math.sin(t.phase - i * 0.5) * 0.04 * (1 + t.kraft) : -0.14 + Math.sin(t.phase * 0.5 - i) * 0.03;
    h.rotation.y = -l.rolle * 0.16;
  });
  const speit = (l.feuer ?? 0) > 0;
  k.kopf.rotation.x = l.luft ? (speit ? -0.25 : -0.5 + t.sturz * 0.2) : speit ? 0.12 : 0.3;
  k.kiefer.rotation.x = speit ? 0.62 + Math.sin(t.phase * 9) * 0.05 : l.schlag < 0.7 ? 0.45 * Math.sin((l.schlag / 0.7) * Math.PI) : 0.04;
  k.schweif.forEach((g, i) => {
    const frei = Math.sin(t.phase - 1 - i * 0.55) * (l.luft ? 0.04 + 0.07 * t.kraft : 0.02) + (l.luft ? 0 : i < 3 ? -0.14 : 0.1);
    g.rotation.x = frei + (AUFSTIEG_GELENKE[i]! - frei) * t.ab;
    g.rotation.y = (l.rolle * 0.14 + Math.sin(t.phase * 0.45 - i * 0.7) * 0.05) * (1 - t.ab);
  });
  k.beine.forEach((b, i) => {
    const schritt = Math.sin(t.weg * 1.6 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45;
    b.rotation.x = l.luft ? (i < 2 ? -0.9 : 1.15) : gang > 0.001 ? schritt : 0;
    b.scale.y = l.luft ? 0.8 : 1;
  });
  // Die Flügel stehen bei Phase π/2 oben, dort beginnt der Niederschlag.
  const oben = (p: number) => Math.floor((p - Math.PI / 2) / (Math.PI * 2));
  return l.luft && hub > 0.35 && oben(t.phase) > oben(vorher);
}

/** Lichtsäule und Ringe dort, wo der gerufene Drache aufsetzen wird. */
export function Rufzeichen({ drache }: { drache: DracheSzene }) {
  const gruppe = useRef<Group>(null);
  const teile = useMemo(() => {
    const stoff = (farbe: string) => new MeshBasicMaterial({ color: farbe, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false });
    const saeule = new Mesh(new CylinderGeometry(0.5, 1.3, 90, 16, 1, true), stoff('#7fe3ff'));
    saeule.position.y = 45;
    const ringe = [0, 1, 2].map(() => {
      const ring = new Mesh(new RingGeometry(0.88, 1, 48), stoff('#ffd76a'));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.15;
      return ring;
    });
    return { saeule, ringe };
  }, []);
  useEffect(
    () => () => {
      for (const m of [teile.saeule, ...teile.ringe]) {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      }
    },
    [teile],
  );
  useFrame(() => {
    const g = gruppe.current;
    if (!g) return;
    const a = drache.ankunftRef.current;
    g.visible = a !== null && !a.luft && a.t < LANDUNG + 0.8;
    if (!a || !g.visible) return;
    g.position.set(...a.ziel);
    const da = Math.min(1, a.t * 4) * Math.min(1, Math.max(0, (LANDUNG + 0.8 - a.t) / 0.8));
    (teile.saeule.material as MeshBasicMaterial).opacity = 0.35 * da * (0.8 + 0.2 * Math.sin(a.t * 11));
    teile.saeule.scale.set(1 + 0.15 * Math.sin(a.t * 7), 1, 1 + 0.15 * Math.sin(a.t * 7));
    teile.ringe.forEach((ring, i) => {
      const k = (a.t * 0.9 + i / 3) % 1;
      ring.scale.setScalar(0.5 + 6 * k);
      (ring.material as MeshBasicMaterial).opacity = da * (1 - k);
    });
  });
  return (
    <group ref={gruppe} visible={false}>
      <primitive object={teile.saeule} />
      {teile.ringe.map((r, i) => (
        <primitive key={i} object={r} />
      ))}
    </group>
  );
}

export function Drachen({
  drachen,
  sitze,
  schlicht,
  onSchlag,
}: {
  /** Ein Flügelschlag des eigenen Drachen. */
  onSchlag?: () => void;
  drachen: RefObject<Map<string, DracheLage>>;
  sitze: RefObject<Map<string, ReitSitz>>;
  schlicht: boolean;
}) {
  const gruppe = useRef<Group>(null);
  const tiere = useRef(new Map<string, Tier>());
  const hilf = useMemo(() => new Vector3(), []);
  const maul = useMemo(() => [new Vector3(), new Vector3(), new Vector3()] as const, []);
  const feuer = useMemo(() => new DracheFeuer(schlicht), [schlicht]);
  useEffect(() => () => feuer.entsorgen(), [feuer]);
  const spuren = useMemo(
    () =>
      [0, 1].map(() => {
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute(new Float32Array(SPUR * 3), 3));
        const linie = new Line(g, new LineBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.6, depthWrite: false }));
        linie.frustumCulled = false;
        linie.visible = false;
        return linie;
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const t of tiere.current.values()) t.k.entsorgen();
      tiere.current.clear();
      for (const s of spuren) {
        s.geometry.dispose();
        (s.material as LineBasicMaterial).dispose();
      }
    },
    [spuren],
  );

  // Wie die Greife: nach der Szene, vor den Figuren.
  useFrame((_, dtRoh) => {
    const wurzel = gruppe.current;
    if (!wurzel) return;
    const dt = Math.min(dtRoh, 0.1);
    const da = drachen.current;
    for (const [id, t] of tiere.current) {
      if (da.has(id)) continue;
      t.k.entsorgen();
      tiere.current.delete(id);
    }
    for (const [id, l] of da) {
      let t = tiere.current.get(id);
      if (!t) {
        t = { k: baueDrache(), phase: 0, kraft: 1, sturz: 0, falte: l.luft ? 0 : 1, ab: 0, weg: 0, letzte: null };
        tiere.current.set(id, t);
        wurzel.add(t.k.wurzel);
      }
      if (bewege(t, l, dt) && (id === 'ich' || id === 'weg')) onSchlag?.();
      const roll = l.wirbel > 0 ? (1 - l.wirbel) * Math.PI * 2 : 0;
      t.k.wurzel.position.set(l.x, l.y, l.z);
      t.k.wurzel.rotation.set(-l.neigung, l.yaw, l.rolle + roll, 'YXZ');
      t.k.wurzel.updateMatrixWorld(true);
      let sitz = sitze.current.get(id);
      if (!sitz) sitze.current.set(id, (sitz = { pos: [0, 0, 0], tier: [0, 0, 0], yaw: 0, neigung: 0, rolle: 0 }));
      t.k.rumpf.localToWorld(hilf.set(...DRACHE_SITZ)).toArray(sitz.pos);
      t.k.rumpf.localToWorld(hilf.set(...DRACHE_TIERSITZ)).toArray(sitz.tier);
      sitz.yaw = l.yaw;
      sitz.neigung = -l.neigung;
      sitz.rolle = l.rolle + roll;
      if ((l.feuer ?? 0) > 0) {
        const [ort, dir, mit] = maul;
        t.k.kopf.localToWorld(ort.set(0, -0.12, 1.1));
        t.k.kopf.localToWorld(dir.set(0, -0.12, 2.1)).sub(ort).normalize();
        const v = l.luft ? l.tempo : 0;
        mit.set(Math.sin(l.yaw) * Math.cos(l.neigung), Math.sin(l.neigung), Math.cos(l.yaw) * Math.cos(l.neigung)).multiplyScalar(v);
        feuer.speie(ort, dir, mit, dt);
      }
    }
    feuer.schritt(dt);
    // Luftschweife nur am eigenen Drachen.
    const ich = da.get('ich');
    const tier = tiere.current.get('ich');
    spuren.forEach((linie, i) => {
      const zeigen = !schlicht && ich !== undefined && tier !== undefined && ich.luft && (ich.tempo > TEMPO_RAUSCH || ich.wirbel > 0);
      if (!zeigen) {
        linie.visible = false;
        return;
      }
      const pos = linie.geometry.getAttribute('position');
      tier.k.spitzen[i]!.getWorldPosition(hilf);
      for (let n = SPUR - 1; n > 0; n -= 1) {
        const q = linie.visible ? n - 1 : -1;
        if (q >= 0) pos.setXYZ(n, pos.getX(q), pos.getY(q), pos.getZ(q));
        else pos.setXYZ(n, hilf.x, hilf.y, hilf.z);
      }
      pos.setXYZ(0, hilf.x, hilf.y, hilf.z);
      pos.needsUpdate = true;
      linie.visible = true;
    });
  }, -0.5);

  return (
    <>
      <group ref={gruppe} />
      <primitive object={feuer.netz} />
      {spuren.map((s, i) => (
        <primitive key={i} object={s} />
      ))}
    </>
  );
}

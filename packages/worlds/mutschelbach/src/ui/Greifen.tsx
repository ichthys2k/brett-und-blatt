import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LineBasicMaterial, LineSegments, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { ReitSitz } from '@brett-und-blatt/welt3d';
import { GREIF_STATIONEN, type Horst } from '../greifen';
import { abheben, aufsetzen, BAEUMEN_BRILLE, haltung, neuerZustand, schritt, type GreifLage, type Zustand } from './greifAnim';
import { amRumpf, GELENK_NAMEN, greifGeometrie, greifKoerper, SITZ, TIERSITZ, type GreifKoerper } from './greifModell';
import { netz } from './netz';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

export type { GreifLage } from './greifAnim';

/*
 * Die Greife der Greifenreisen (#2409): Horste (ein instanziertes Netz) und je Greif ein Gelenkmodell (`greifModell.ts`),
 * das sich nach seiner Flugbewegung bewegt (`greifAnim.ts`). Wartende Greife gibt es nur in Sichtweite.
 */

/** So hoch über den Füßen des Greifs liegt die gemeldete Pose der Figur (Netz; gezeichnet wird sie auf dem Sattel). */
export const REITHOEHE = 0.95;
const DUNKEL = '#6d4a2a';
const SCHNABEL = '#f0b429';
/** So nah an einem Horst dreht sich ein startender oder landender Greif von der Stadt-Blickrichtung weg bzw. dorthin. */
const EINDREHEN = 12;

/** Am Horst schaut der Greif zur Stadt. */
const horstBlick = (h: Horst): number => Math.atan2(-h.x, -h.z);
const farbeVon = (id: string): string => GREIF_STATIONEN.find((s) => s.id === id)?.farbe ?? '#b23a48';

function horst(): BufferGeometry {
  return netz([
    [new CylinderGeometry(1.55, 1.75, 0.1, 14), '#d9b25a', [0, 0.05, 0]],
    [new TorusGeometry(1.6, 0.17, 5, 16), DUNKEL, [0, 0.14, 0], [Math.PI / 2, 0, 0]],
    [new TorusGeometry(1.48, 0.09, 4, 12), '#8a6236', [0, 0.27, 0], [Math.PI / 2, 0, 0.4]],
    // Ein Pfahl mit Wimpel, damit man den Horst von weitem findet.
    [new CylinderGeometry(0.07, 0.09, 3.4, 6), DUNKEL, [1.6, 1.7, -1.1]],
    [new ConeGeometry(0.32, 1.1, 3), '#b23a48', [2.15, 3.1, -1.1], [0, 0, -Math.PI / 2], [1, 1, 0.15]],
    [new SphereGeometry(0.13, 8, 6), SCHNABEL, [1.6, 3.45, -1.1]],
  ]);
}

interface Tier {
  koerper: GreifKoerper;
  zustand: Zustand;
  geo: string;
}

export function Greife({
  horste,
  flieger,
  sitze,
  boden,
  spieler,
  schlicht,
  brille = false,
}: {
  horste: readonly Horst[];
  flieger: RefObject<Map<string, GreifLage>>;
  /** Hier stehen je Reiter die Sitzplätze auf seinem Greif. */
  sitze: RefObject<Map<string, ReitSitz>>;
  boden: (x: number, z: number) => number;
  /** Wo die eigene Figur steht (wartende Greife schauen sie an). */
  spieler: () => readonly [number, number, number];
  /** VR und kleine Geräte: weniger Federn, kürzere Sicht. */
  schlicht: boolean;
  /** Die eigene Figur reitet in der VR-Brille: ihr Greif bäumt sich kaum auf. */
  brille?: boolean;
}) {
  const horstGeo = useMemo(horst, []);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide }), []);
  // Die Greife bekommen den Kantensaum der Figuren, die Horste (gleiche Angaben) nicht.
  const fellStoff = useMemo(() => {
    const stoff = material.clone();
    ruesteSaum(stoff);
    return stoff;
  }, [material]);
  useEffect(() => () => fellStoff.dispose(), [fellStoff]);
  const formen = useRef(new Map<string, BufferGeometry>());
  const tiere = useRef(new Map<string, Tier>());
  const gruppe = useRef<Group>(null);
  const nester = useRef<InstancedMesh>(null);
  const hilf = useMemo(() => ({ o: new Object3D(), v: new Vector3() }), []);
  const camera = useThree((s) => s.camera);

  useEffect(
    () => () => {
      for (const g of formen.current.values()) g.dispose();
      formen.current.clear();
      for (const t of tiere.current.values()) {
        t.koerper.mesh.skeleton.dispose();
        t.koerper.mesh.removeFromParent();
      }
      tiere.current.clear();
      horstGeo.dispose();
      material.dispose();
    },
    [horstGeo, material],
  );

  useEffect(() => {
    const mesh = nester.current;
    if (!mesh) return;
    horste.forEach((h, i) => {
      hilf.o.position.set(h.x, h.y, h.z);
      hilf.o.rotation.set(0, 0, 0);
      hilf.o.updateMatrix();
      mesh.setMatrixAt(i, hilf.o.matrix);
    });
    mesh.count = horste.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [horste, hilf]);

  // Vor den Figuren (0), nach der Szene (-1): So sitzen die Reiter ohne Nachlauf auf ihrem Greif.
  useFrame((_, dtRoh) => {
    const wurzel = gruppe.current;
    if (!wurzel) return;
    const dt = Math.min(dtRoh, 0.1);
    const flug = flieger.current ?? new Map<string, GreifLage>();
    const da = new Set<string>();
    const tier = (key: string, farbe: string, versatz: number, fliegt: boolean): Tier => {
      da.add(key);
      const schluessel = `${farbe}-${schlicht ? 'schlicht' : 'fein'}`;
      let t = tiere.current.get(key);
      if (t && t.geo === schluessel) return t;
      t?.koerper.mesh.removeFromParent();
      let geo = formen.current.get(schluessel);
      if (!geo) formen.current.set(schluessel, (geo = greifGeometrie(farbe, !schlicht)));
      t = { koerper: greifKoerper(geo, fellStoff), zustand: t?.zustand ?? neuerZustand(versatz, fliegt), geo: schluessel };
      tiere.current.set(key, t);
      wurzel.add(t.koerper.mesh);
      return t;
    };
    const stelle = (t: Tier, lage: GreifLage, hoehe: number, nah: boolean, baeumen?: number) => {
      const { mesh, gelenke } = t.koerper;
      schritt(t.zustand, lage, dt, hoehe, nah, baeumen);
      const h = haltung(t.zustand);
      mesh.position.set(lage.x, lage.y + h.heben, lage.z);
      mesh.rotation.set(-t.zustand.neigung, lage.yaw, t.zustand.rolle, 'YXZ');
      for (const name of GELENK_NAMEN) {
        const r = h[name];
        gelenke[name].rotation.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0, 'YZX');
      }
      gelenke.rumpf.position.y = 1.05 + h.wippen;
      mesh.morphTargetInfluences![0] = h.gefaltet;
    };

    // Abflug und Landung: Der Greif vom Horst und der fliegende sind dasselbe Tier, die Haltung geht also mit über.
    for (const [key, t] of tiere.current) {
      if (!key.startsWith('flug-') || flug.has(key.slice(5))) continue;
      const l = t.zustand.letzte;
      const h = l && horste.find((e) => Math.hypot(l.x - e.x, l.z - e.z) < EINDREHEN && l.y - e.y < 3);
      if (!h) continue;
      aufsetzen(t.zustand);
      const alt = tiere.current.get(`horst-${h.id}`);
      if (alt) {
        alt.zustand = t.zustand;
      } else {
        tier(`horst-${h.id}`, farbeVon(h.id), h.x * 0.13, false).zustand = t.zustand;
      }
      t.koerper.mesh.skeleton.dispose();
      t.koerper.mesh.removeFromParent();
      tiere.current.delete(key);
    }
    for (const [id, f] of flug) {
      if (tiere.current.has(`flug-${id}`)) continue;
      const h = horste.find((e) => Math.hypot(f.x - e.x, f.z - e.z) < EINDREHEN && f.y - e.y < 3);
      const wartend = h && tiere.current.get(`horst-${h.id}`);
      if (!wartend) continue;
      abheben(wartend.zustand);
      tier(`flug-${id}`, '#b23a48', 0, true).zustand = wartend.zustand;
    }

    const weit = schlicht ? 110 : 280;
    for (const h of horste) {
      if (Math.hypot(camera.position.x - h.x, camera.position.z - h.z) > weit) continue;
      // Ist der Greif gerade unterwegs (oder landet er), steht hier keiner.
      let belegt = false;
      for (const f of flug.values()) if (Math.hypot(f.x - h.x, f.z - h.z) < EINDREHEN && f.y - h.y < 8) belegt = true;
      if (belegt) continue;
      const p = spieler();
      const d = Math.hypot(p[0] - h.x, p[2] - h.z);
      const nah = d < 7;
      // Wer herantritt, wird angeschaut: Der Greif dreht sich ein Stück mit.
      let yaw = horstBlick(h);
      if (nah && d > 0.5) yaw += Math.atan2(Math.sin(Math.atan2(p[0] - h.x, p[2] - h.z) - yaw), Math.cos(Math.atan2(p[0] - h.x, p[2] - h.z) - yaw)) * 0.5;
      const t = tier(`horst-${h.id}`, farbeVon(h.id), h.x * 0.13, false);
      const alt = t.zustand.letzte?.yaw ?? yaw;
      yaw = alt + Math.atan2(Math.sin(yaw - alt), Math.cos(yaw - alt)) * (1 - Math.exp(-dt * 2));
      stelle(t, { x: h.x, y: h.y + 0.1, z: h.z, yaw, neigung: 0, fliegt: false }, 0, nah);
    }
    let n = 0;
    for (const [id, f] of flug) {
      n += 1;
      const hier = horste.find((h) => Math.hypot(f.x - h.x, f.z - h.z) < EINDREHEN && f.y - h.y < 8);
      let lage = f;
      if (hier) {
        const u = Math.hypot(f.x - hier.x, f.z - hier.z) / EINDREHEN;
        const b = horstBlick(hier);
        lage = { ...f, yaw: b + Math.atan2(Math.sin(f.yaw - b), Math.cos(f.yaw - b)) * u * u * (3 - 2 * u) };
      }
      const hoehe = f.y - boden(f.x, f.z);
      const t = tier(`flug-${id}`, '#b23a48', n * 1.7, true);
      stelle(t, lage, hoehe, false, brille && id === 'ich' ? BAEUMEN_BRILLE : undefined);
      const { mesh, gelenke } = t.koerper;
      mesh.updateMatrixWorld(true);
      let sitz = sitze.current?.get(id);
      if (!sitz) sitze.current?.set(id, (sitz = { pos: [0, 0, 0], tier: [0, 0, 0], yaw: 0, neigung: 0, rolle: 0 }));
      if (sitz) {
        gelenke.rumpf.localToWorld(hilf.v.set(...amRumpf(SITZ))).toArray(sitz.pos);
        gelenke.rumpf.localToWorld(hilf.v.set(...amRumpf(TIERSITZ))).toArray(sitz.tier);
        sitz.yaw = lage.yaw;
        sitz.neigung = -t.zustand.neigung;
        sitz.rolle = t.zustand.rolle;
      }
    }
    for (const [key, t] of tiere.current) {
      if (da.has(key)) continue;
      t.koerper.mesh.skeleton.dispose();
      t.koerper.mesh.removeFromParent();
      tiere.current.delete(key);
    }
  }, -0.5);

  return (
    <>
      <instancedMesh ref={nester} args={[horstGeo, material, GREIF_STATIONEN.length]} frustumCulled={false} />
      <group ref={gruppe} />
    </>
  );
}

const STRICHE = 36;

/** Fahrtwind: helle Striche, die am fliegenden Greif vorbeiziehen; je schneller, desto deutlicher. */
export function Fahrtwind({ flieger, farbe }: { flieger: RefObject<Map<string, { x: number; y: number; z: number; yaw: number }>>; farbe?: () => string }) {
  const { linien, plaetze } = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(STRICHE * 6), 3));
    const m = new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
    const linien = new LineSegments(g, m);
    linien.frustumCulled = false;
    linien.visible = false;
    // Feste, verstreute Plätze rings um die Bahn: [seitlich, hoch, Versatz entlang].
    const plaetze = Array.from({ length: STRICHE }, (_, i) => {
      const w = i * 2.399963;
      const r = 3 + ((i * 7) % 11) * 0.55;
      return [Math.cos(w) * r, 1.4 + Math.sin(w) * r * 0.6, (i * 0.618034) % 1] as const;
    });
    return { linien, plaetze };
  }, []);
  useEffect(
    () => () => {
      linien.geometry.dispose();
      (linien.material as LineBasicMaterial).dispose();
    },
    [linien],
  );
  const stand = useRef<{ x: number; y: number; z: number; weg: number; tempo: number } | null>(null);
  useFrame((_, dtRoh) => {
    const f = flieger.current?.get('ich');
    const dt = Math.min(dtRoh, 0.1);
    const alt = stand.current;
    if (!f) {
      stand.current = null;
      linien.visible = false;
      return;
    }
    const d = alt ? Math.hypot(f.x - alt.x, f.y - alt.y, f.z - alt.z) : 0;
    const tempo = alt && dt > 0 ? alt.tempo + (d / dt - alt.tempo) * Math.min(1, dt * 4) : 0;
    const weg = (alt?.weg ?? 0) + d;
    stand.current = { x: f.x, y: f.y, z: f.z, weg, tempo };
    const staerke = Math.max(0, Math.min(1, (tempo - 14) / 16));
    linien.visible = staerke > 0;
    (linien.material as LineBasicMaterial).opacity = staerke * 0.35;
    if (!linien.visible) return;
    if (farbe) (linien.material as LineBasicMaterial).color.set(farbe());
    const pos = linien.geometry.getAttribute('position');
    const [vx, vz] = [Math.sin(f.yaw), Math.cos(f.yaw)];
    plaetze.forEach(([seite, hoch, versatz], i) => {
      // Von vorn (+14 m) nach hinten (−10 m), dann wieder von vorn.
      const laengs = 14 - ((weg * 0.9 + versatz * 24) % 24);
      const x = f.x + vx * laengs + vz * seite;
      const z = f.z + vz * laengs - vx * seite;
      const lang = 0.6 + staerke * 1.6;
      pos.setXYZ(i * 2, x, f.y + hoch, z);
      pos.setXYZ(i * 2 + 1, x - vx * lang, f.y + hoch, z - vz * lang);
    });
    pos.needsUpdate = true;
  });
  return <primitive object={linien} />;
}

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { KACHEL, STUFEN_BIS, baueKachel, kachelStufe, kopiereKachel, zieheAbbauNach, type KachelNetz, type Stufe } from '../gelaende';
import type { Relief } from '../relief';
import { seedNumber } from '../rng';
import { gelaendeStoff } from './gelaendeStoff';
import { GelaendeBloecke } from './gelaendeBloecke';
import { useKulisse } from './Kulisse';
import { FERN_SAUM } from '../ferne';
import { FERN_GEBIETE } from '../lande';
import { WELT_R, WELT_SEED, WELT_SUED } from '../spec';

/*
 * Zeichnet das Gelände aus `baueKachel`: um die Figur herum Kacheln in vier Entfernungsstufen, aus dem Relief beim Laufen nachgebaut und
 * außerhalb der Sichtweite wieder entfernt. Pro Bild werden höchstens ein paar Kacheln gebaut, damit nichts ruckelt.
 */

interface Eintrag {
  stufe: Stufe;
  mesh: Mesh;
  version: number;
  /** Nur in offenen Abbaugebieten: das Netz des Grundgeländes, sein Stand und das gezeigte Netz, damit Graben schnell nachgezogen wird. */
  abbau?: { basis: KachelNetz; grundStand: number; netz: KachelNetz };
}

const NETZ_FELDER = ['position', 'normal', 'color', 'aWiese', 'aAcker', 'aFels', 'aFelder'] as const;

/** Zieht eine schon gezeichnete Kachel dem Abbau nach (weit unter 1 ms); `false`, wenn sie ganz neu gebaut werden muss. */
function zieheNach(e: Eintrag, relief: Relief, cx: number, cz: number): boolean {
  if (!e.abbau || !relief.abbau?.offen(cx, cz) || standVon(relief.abbau.grund, cx, cz) !== e.abbau.grundStand) return false;
  zieheAbbauNach(e.abbau.netz, e.abbau.basis, relief, cx, cz, e.stufe);
  const geo = e.mesh.geometry;
  for (const name of NETZ_FELDER) {
    const feld = geo.getAttribute(name);
    if (feld) feld.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  e.version = standVon(relief, cx, cz);
  return true;
}

export interface GelaendeProps {
  relief: Relief;
  focusRef: { current: { pos: readonly number[] } };
  /** Sichtweite in Metern, fest oder je Ort der Figur. */
  weite: number | ((x: number, z: number) => number);
  /** Unregelmäßige Grenzen, Farbflecken, Gras und Pflaster auf dem Boden (`gelaendeStoff`); in VR weglassen. */
  detail?: boolean;
}

const BAU_BUDGET_MS = 5;

/** `rang` 0: hier wurde gegraben (nah), 1: die Kachel fehlt ganz, 2: sie wird nur verfeinert oder erneuert. */
interface Auftrag {
  cx: number;
  cz: number;
  stufe: Stufe;
  dist: number;
  rang: 0 | 1 | 2;
}

/** Stand der Kachel: ändert er sich, ist sie veraltet. */
function standVon(relief: Relief, cx: number, cz: number): number {
  return relief.stand?.(cx * KACHEL, cz * KACHEL, (cx + 1) * KACHEL, (cz + 1) * KACHEL) ?? relief.version ?? 0;
}

export function Gelaende({ relief, focusRef, weite, detail = true }: GelaendeProps) {
  const gruppe = useRef<Group>(null);
  const kacheln = useRef(new Map<string, Eintrag>());
  const seed = useMemo(() => seedNumber(WELT_SEED), []);
  const fein = !useSchlichterBoden();
  // Wasser mit Himmelsspiegelung und Saum am Ufer: nicht in der Brille (ohne `detail`) und nicht auf „Sparsam“.
  const { sparsam } = useGrafik();
  const wasserFein = !sparsam && detail;
  // Sparsame Geräte bauen nur in jedem zweiten Bild eine Kachel nach; in der Brille zählt das nicht.
  const knapp = sparsam && detail;
  const ausgesetzt = useRef(false);
  const material = useMemo(() => gelaendeStoff(detail, fein, wasserFein), [detail, fein, wasserFein]);
  const pruefAb = useRef(0);
  const warteschlange = useRef<Auftrag[]>([]);
  const radius = useRef(0);
  const bloecke = useRef(new GelaendeBloecke());

  useEffect(() => {
    const map = kacheln.current;
    const zusammen = bloecke.current;
    return () => {
      zusammen.leere();
      for (const e of map.values()) {
        e.mesh.geometry.dispose();
        e.mesh.removeFromParent();
      }
      map.clear();
      material.dispose();
    };
  }, [material]);

  // Grobes Land hinter den Kacheln (nicht in VR, dort endet die Sicht im Nebel davor).
  const kulisse = useKulisse(relief, seed, detail, wasserFein);

  useFrame((_, dt) => {
    const g = gruppe.current;
    if (!g) return;
    pruefAb.current -= dt;
    const fx = focusRef.current.pos[0] ?? 0;
    const fz = focusRef.current.pos[2] ?? 0;
    if (pruefAb.current <= 0) {
      pruefAb.current = 0.25;
      // Baut der Editor um, zählt `relief.version`; schon während einer Mal-Bewegung wird öfter geprüft.
      if (relief.version !== undefined) pruefAb.current = 0.08;
      const rad = (typeof weite === 'function' ? weite(fx, fz) : weite) + KACHEL;
      radius.current = rad;
      const lim = WELT_R + 200;
      const gebraucht = new Set<string>();
      const queue: Auftrag[] = [];
      for (let cx = Math.floor((fx - rad) / KACHEL); cx <= Math.floor((fx + rad) / KACHEL); cx += 1) {
        for (let cz = Math.floor((fz - rad) / KACHEL); cz <= Math.floor((fz + rad) / KACHEL); cz += 1) {
          const mx = (cx + 0.5) * KACHEL;
          const mz = (cz + 0.5) * KACHEL;
          const fern = FERN_GEBIETE.some((r) => mz < r.z1 + FERN_SAUM && mx > r.x0 - FERN_SAUM && mx < r.x1 + FERN_SAUM);
          if (!fern && (Math.abs(mx) > lim || mz < -lim || mz > WELT_SUED + 400)) continue;
          const dist = Math.hypot(mx - fx, mz - fz);
          if (dist > rad) continue;
          const key = `${cx},${cz}`;
          gebraucht.add(key);
          const stufe = kachelStufe(relief, cx, cz, dist, knapp);
          const alt = kacheln.current.get(key);
          if (alt?.stufe !== stufe || (alt.version !== standVon(relief, cx, cz) && !zieheNach(alt, relief, cx, cz))) {
            // Fehlende ferne Kacheln zuerst grob (schnell gebaut), damit kein Loch klafft; verfeinert wird danach.
            const grob = !alt && dist >= STUFEN_BIS[0]!;
            queue.push({ cx, cz, stufe: grob ? 16 : stufe, dist, rang: !alt ? 1 : dist < STUFEN_BIS[0]! && relief.abbau?.offen(cx, cz) ? 0 : 2 });
          }
        }
      }
      for (const [key, e] of kacheln.current) {
        if (gebraucht.has(key)) continue;
        bloecke.current.loese(key);
        e.mesh.geometry.dispose();
        g.remove(e.mesh);
        kacheln.current.delete(key);
      }
      queue.sort((a, b) => a.rang - b.rang || a.dist - b.dist);
      warteschlange.current = queue;
    }
    const start = performance.now();
    const queue = warteschlange.current;
    // Bis hierher liegen Kacheln; dahinter (und in noch offene Stellen) scheint die Kulisse.
    const offen = queue.find((k) => k.rang === 1)?.dist ?? radius.current;
    kulisse.zeige(fx, fz, Math.max(0, offen - KACHEL));
    ausgesetzt.current = knapp && !ausgesetzt.current;
    // Frisch Gegrabenes (Rang 0) wartet nie.
    while (queue.length > 0 && (!ausgesetzt.current || queue[0]!.rang === 0) && performance.now() - start < BAU_BUDGET_MS) {
      const { cx, cz, stufe } = queue.shift()!;
      const offenesGebiet = relief.abbau?.offen(cx, cz);
      const basis = baueKachel(relief.abbau?.grund ?? relief, seed, cx, cz, stufe);
      const netz = offenesGebiet ? kopiereKachel(basis) : basis;
      if (offenesGebiet) zieheAbbauNach(netz, basis, relief, cx, cz, stufe);
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(netz.positions, 3));
      geo.setAttribute('normal', new BufferAttribute(netz.normals, 3));
      geo.setAttribute('color', new BufferAttribute(netz.colors, 3));
      if (detail) {
        geo.setAttribute('aWiese', new BufferAttribute(netz.wiese, 3));
        geo.setAttribute('aAcker', new BufferAttribute(netz.acker, 3));
        geo.setAttribute('aFels', new BufferAttribute(netz.fels, 3));
        geo.setAttribute('aFelder', new BufferAttribute(netz.felder, 4));
      }
      geo.setIndex(new BufferAttribute(netz.indices, 1));
      geo.computeBoundingSphere();
      const key = `${cx},${cz}`;
      const alt = kacheln.current.get(key);
      if (alt) {
        bloecke.current.loese(key);
        alt.mesh.geometry.dispose();
        g.remove(alt.mesh);
      }
      const mesh = new Mesh(geo, material);
      mesh.matrixAutoUpdate = false;
      // Gelände empfängt Schatten, wirft aber keine (Flimmern an flachen Hängen).
      mesh.userData.keinSchattenwurf = true;
      mesh.updateMatrix();
      g.add(mesh);
      kacheln.current.set(key, {
        stufe,
        mesh,
        version: standVon(relief, cx, cz),
        ...(offenesGebiet && relief.abbau ? { abbau: { basis, grundStand: standVon(relief.abbau.grund, cx, cz), netz } } : {}),
      });
    }
    // Jedes Bild höchstens ein, zwei Blöcke ferner Kacheln zusammenfassen, auch während noch gebaut wird.
    bloecke.current.fasse(g, kacheln.current);
  });

  return (
    <>
      <group ref={gruppe} />
      {kulisse.mesh && <primitive object={kulisse.mesh} />}
    </>
  );
}

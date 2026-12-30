/*
 * Die Güterbahn in der Bühne: Gleise und Bahnhof des angesehenen Orts (um Eningen auch dessen Landschaft), der eigene Zug
 * und der vom anderen Ort, drehende Räder und Dampf. Zu Fuß gibt es keine Stufe; dort pendelt ein Zug nur zum Ansehen.
 */
import { WARE } from '@brett-und-blatt/fabrik';
import { BAUFLAECHEN, WELT_SEED, buildWelt } from '@brett-und-blatt/world-mutschelbach';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { IcosahedronGeometry, Matrix4, MeshLambertMaterial, type BufferGeometry, type Group, type InstancedMesh, type Mesh } from 'three';
import {
  BAHNHOF_X, GLEIS, KAMIN, RAD, RAEDER, bahnhofForm, eningenForm, gleisHoehe, ladungForm, lokForm, radForm, wagenForm, type Hoehe,
} from './bahnform';
import { FLAECHE } from './flaeche';
import type { Werk } from './werk';
import { ENINGEN, PFULLINGEN } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

/** So weit fährt der Zug aus dem Bild (Meter). */
const STRECKE = 210;
/** Dampfwolken je Zug. */
const WOLKEN = 7;

interface Fahrt {
  /** 0 im Bahnhof, 1 am fernen Ende. */
  weg: number;
  ware: number;
  wagen: number;
  faehrt: boolean;
}

/** Was der Zug `fremd` (0: der dieses Orts, 1: der vom anderen) gerade tut; ohne Zug `null`. */
function fahrtVon(werk: Werk, hier: number, fremd: number): Fahrt | null {
  const stadt = werk.stand.stufe?.stadt;
  if (!stadt) return null;
  const zug = stadt.zuege.find((z) => ((z.leer ? z.nach : z.von) === hier) === (fremd === 0));
  if (!zug) {
    if (fremd === 1) return null;
    // Der eigene wartet am Bahnsteig; die Wagen füllen sich mit dem Vorrat.
    const eigene = stadt.orte.find((o) => o.ort === hier);
    const ware = eigene?.ware ?? -1;
    return { weg: 0, ware, wagen: ware >= 0 ? Math.min(3, Math.floor((eigene!.bestand[ware]! * 3) / 100)) : 0, faehrt: false };
  }
  const anteil = Math.max(0, Math.min(1, (werk.bildTakt() - zug.ab) / Math.max(1, zug.an - zug.ab)));
  const weg = zug.wartet ? 0 : zug.nach === hier ? 1 - anteil : anteil;
  return { weg, ware: zug.leer ? -1 : zug.ware, wagen: zug.leer ? 0 : 3, faehrt: !zug.wartet && anteil < 1 };
}

/** Zu Fuß: 20 Sekunden am Bahnsteig, dann hinaus und wieder herein. */
function schauFahrt(t: number, fremd: number): Fahrt | null {
  if (fremd === 1) return null;
  const p = t % 80;
  const weg = p < 20 ? 0 : p < 50 ? (p - 20) / 30 : (80 - p) / 30;
  return { weg, ware: WARE.wool, wagen: p < 50 ? 3 : 0, faehrt: p >= 20 };
}

export function Gueterbahn({ werk, hier, schau = false }: { werk: Werk; hier: number; schau?: boolean }) {
  const ort = hier === ENINGEN ? BAUFLAECHEN.eningen : BAUFLAECHEN.pfullingen;
  const richtung = hier === PFULLINGEN ? 1 : -1;
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const stoff = useMemo(() => new MeshLambertMaterial({ vertexColors: true }), []);
  const dampf = useMemo(() => new MeshLambertMaterial({ color: '#f7f5ef', emissive: '#8a8a88', transparent: true, opacity: 0.82, depthWrite: false }), []);
  const [hoehe, feste] = useMemo(() => {
    const { relief } = buildWelt(WELT_SEED);
    const h: Hoehe = (x, z) => relief.y(ort.x0 + x, ort.z0 + z);
    return [h, [bahnhofForm(h, richtung), ...(hier === ENINGEN ? [eningenForm(h)] : [])]] as const;
  }, [ort, richtung, hier]);
  const teile = useMemo(() => ({ loks: [lokForm('#23503a'), lokForm('#2c4a7a')], wagen: wagenForm(), rad: radForm(), wolke: new IcosahedronGeometry(1, 0), ladung: new Map<string, BufferGeometry>() }), []);
  useEffect(() => () => feste.forEach((g) => g.dispose()), [feste]);
  useEffect(() => () => {
    [...teile.loks, teile.wagen, teile.rad, teile.wolke, ...teile.ladung.values()].forEach((g) => g.dispose());
    stoff.dispose();
    dampf.dispose();
  }, [teile, stoff, dampf]);

  const zuege = useRef<(Group | null)[]>([]);
  const ladung = useRef<(Mesh | null)[]>([]);
  const raeder = useRef<(InstancedMesh | null)[]>([]);
  const wolken = useRef<InstancedMesh>(null);
  const m = useMemo(() => new Matrix4(), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let wolke = 0;
    for (const fremd of [0, 1]) {
      const g = zuege.current[fremd];
      if (!g) continue;
      const fahrt = schau ? schauFahrt(t, fremd) : fahrtVon(werk, hier, fremd);
      g.visible = Boolean(fahrt) && fahrt!.weg < 0.9;
      if (!fahrt || !g.visible) continue;
      // Die Lok zeigt immer vom Prellbock weg; hereinwärts schiebt sie rückwärts, wie bei Lokalbahnen üblich.
      // Anfahren und Bremsen: in Bahnhofsnähe langsam.
      const x = BAHNHOF_X - richtung * 1.2 + richtung * fahrt.weg ** 1.8 * STRECKE;
      g.position.set(x, gleisHoehe(hoehe, x), GLEIS[fremd]!);
      const winkel = -((x - BAHNHOF_X) * richtung) / RAD;
      const rad = raeder.current[fremd];
      if (rad) {
        RAEDER.forEach(([rx, ry, rz], i) => rad.setMatrixAt(i, m.makeRotationZ(winkel).setPosition(rx, ry, rz)));
        rad.instanceMatrix.needsUpdate = true;
      }
      const last = ladung.current[fremd];
      if (last) {
        last.visible = fahrt.ware >= 0 && fahrt.wagen > 0;
        if (last.visible) {
          const schluessel = `${fahrt.ware}-${fahrt.wagen}`;
          let form = teile.ladung.get(schluessel);
          if (!form) teile.ladung.set(schluessel, (form = ladungForm(fahrt.ware, fahrt.wagen)));
          last.geometry = form;
        }
      }
      // Dampf: beim Fahren dichte Wolken mit Fahne, im Bahnhof ab und zu eine kleine.
      const wolkenNetz = wolken.current;
      if (!wolkenNetz || ruhig) continue;
      for (let i = 0; i < WOLKEN; i++) {
        const alter = (t * (fahrt.faehrt ? 0.9 : 0.35) + i / WOLKEN) % 1;
        const gross = (fahrt.faehrt ? 0.35 + alter * 0.9 : 0.2 + alter * 0.5) * Math.min(1, (1 - alter) * 3);
        const zurueck = fahrt.faehrt ? alter * 6 : alter * 0.8;
        wolkenNetz.setMatrixAt(wolke++, m.makeScale(gross, gross * 0.85, gross).setPosition(
          x + richtung * (KAMIN[0] - zurueck), g.position.y + KAMIN[1] + 0.2 + alter * 2.6, GLEIS[fremd]! + Math.sin(i * 2.4) * 0.3 * alter,
        ));
      }
    }
    if (wolken.current) {
      wolken.current.count = wolke;
      wolken.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group position={[FLAECHE.x0, 0, FLAECHE.z0]}>
      {feste.map((g) => <mesh key={g.uuid} geometry={g} material={stoff} />)}
      {[0, 1].map((fremd) => (
        <group key={fremd} ref={(g) => void (zuege.current[fremd] = g)} visible={false}>
          <group rotation={[0, richtung > 0 ? 0 : Math.PI, 0]}>
            <mesh geometry={teile.loks[fremd]} material={stoff} />
            <mesh geometry={teile.wagen} material={stoff} />
            <mesh ref={(l) => void (ladung.current[fremd] = l)} material={stoff} visible={false} />
            <instancedMesh ref={(r) => void (raeder.current[fremd] = r)} args={[teile.rad, stoff, RAEDER.length]} frustumCulled={false} />
          </group>
        </group>
      ))}
      <instancedMesh ref={wolken} args={[teile.wolke, dampf, WOLKEN * 2]} frustumCulled={false} />
    </group>
  );
}

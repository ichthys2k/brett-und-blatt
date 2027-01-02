import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { TILE_M, type Tree } from '@brett-und-blatt/gelaende';
import { fingerGeraet, useDetailStufe } from '@brett-und-blatt/welt3d/boden';
import { sparGeraet, useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { geteilteForm, type Ferne } from '../baum/form';
import { NEUE_BAEUME, stufungFuer } from '../baum/wahl';
import { BufferAttribute, Color, CylinderGeometry, Group, InstancedMesh, Object3D, type BufferGeometry } from 'three';
import { forestSource, treePlace } from '../forst';
import type { Relief } from '../relief';
import { BAUM_WEITE, baumStoff, buchenForm, fichtenForm, kronenFarbe, laubJetzt, stelleKrone } from './Trauf';

/*
 * Der Wald zum Fällen und Pflanzen: zeichnet die Bäume, Setzlinge und Stümpfe eines offenen Waldgebiets (`forestSource`) je Kachel.
 * Eine Kachel entsteht nur neu, wenn sich in ihr etwas geändert hat. Ohne offenes Gebiet kostet das nichts.
 */

const RINDE = [0.34, 0.2, 0.12] as const;
const SCHNITT = [0.86, 0.7, 0.46] as const;
/** Hier fällt man die Bäume, also bleiben sie auch aus der Nähe stehen; nur direkt vor der Kamera weichen sie. */
export const FORST_NAH = [2, 5] as const;
const WEISS = new Color('#ffffff');

/** Stumpf: Rinde außen, helle Schnittfläche oben. */
export function stumpfForm(): BufferGeometry {
  const g = new CylinderGeometry(1, 1.25, 1.1, 8).translate(0, 0.35, 0).toNonIndexed();
  g.deleteAttribute('uv');
  const normal = g.getAttribute('normal');
  g.setAttribute('color', new BufferAttribute(Float32Array.from({ length: normal.count * 3 }, (_, k) => (normal.getY(Math.floor(k / 3)) > 0.9 ? SCHNITT : RINDE)[k % 3]!), 3));
  return g;
}

export function Forst({ relief }: { relief: Relief }) {
  const detail = useDetailStufe();
  const weite = BAUM_WEITE[detail];
  const grafik = useGrafik();
  const gruppe = useRef<Group>(null);
  const bau = useMemo(() => ({ formen: [stumpfForm(), buchenForm(), fichtenForm()] as const, stoff: baumStoff(FORST_NAH, { muster: !sparGeraet() }), laub: laubJetzt(), kacheln: new Map<string, { stand: string; boden: number; hoehen: string; netze: InstancedMesh[]; form: string; ferne: Ferne }>() }), []);

  const raeume = (key: string): void => {
    for (const m of bau.kacheln.get(key)?.netze ?? []) {
      m.removeFromParent();
      m.dispose();
    }
    bau.kacheln.delete(key);
  };

  useEffect(
    () => () => {
      for (const key of [...bau.kacheln.keys()]) raeume(key);
      for (const f of bau.formen) f.dispose();
      bau.stoff.dispose();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bau],
  );

  const takt = useRef(0);
  useFrame(({ camera, gl }) => {
    takt.current = (takt.current + 1) % 8;
    // `baum=neu`: je Kachel die Feinheit nach dem Abstand, mit etwas Spiel gegen Hin-und-her.
    if (NEUE_BAEUME && takt.current === 2) {
      const { guete, nah, mittel } = stufungFuer(sparGeraet() || detail === 'schlicht' || gl.xr.isPresenting, fingerGeraet(), grafik.weite);
      for (const [key, kachel] of bau.kacheln) {
        const komma = key.indexOf(',');
        const ab = Math.hypot(camera.position.x - (Number(key.slice(0, komma)) + 0.5) * TILE_M, camera.position.z - (Number(key.slice(komma + 1)) + 0.5) * TILE_M) - TILE_M * 0.5;
        const spiel = (grenze: number, fein: boolean) => grenze + (fein ? 2 : -2);
        const ferne: Ferne = ab < spiel(nah, kachel.ferne === 'nah') ? 'nah' : ab < spiel(mittel, kachel.ferne !== 'fern') ? 'mittel' : 'fern';
        const neu = `${ferne}|${guete}`;
        if (kachel.form === neu) continue;
        kachel.form = neu;
        kachel.ferne = ferne;
        for (const m of kachel.netze) if (m.userData.art > 0) m.geometry = geteilteForm(m.userData.art === 2 ? 'fichte' : 'buche', ferne, guete);
      }
    }
    const { forest, now, epoch } = forestSource;
    if (takt.current !== 5 || !gruppe.current || (!forest && bau.kacheln.size === 0)) return;
    const gebraucht = new Set<string>();
    const o = new Object3D();
    for (let n = 0; forest && n < forest.region.tw * forest.region.th; n += 1) {
      const { region } = forest;
      const [tx, tz] = [region.tx + (n % region.tw), region.tz + Math.floor(n / region.tw)];
      if (Math.hypot(camera.position.x - (tx + 0.5) * TILE_M, camera.position.z - (tz + 0.5) * TILE_M) > weite + TILE_M * 0.71) continue;
      const key = `${tx},${tz}`;
      gebraucht.add(key);
      const stand = `${epoch}:${forest.revision(tx, tz, now)}`;
      // Der Boden zählt mit: Bäume stehen auch nach dem Graben auf ihm. Neu gebaut wird nur, wenn er unter einem Baum anders liegt.
      const boden = relief.abbau?.stand(tx, tz) ?? 0;
      const alt = bau.kacheln.get(key);
      const stehen = () => forest.trees(tx, tz, now).filter((t) => !forestSource.hides(t));
      const unter = () => stehen().map((t) => { const p = treePlace(t); return relief.y(p.x, p.z).toFixed(2); }).join();
      if (alt?.stand === stand) {
        if (alt.boden === boden) continue;
        if (alt.hoehen === unter()) {
          alt.boden = boden;
          continue;
        }
      }
      raeume(key);
      const arten: Tree[][] = [[], [], []];
      for (const t of stehen()) arten[t.stage === 0 ? 0 : t.species]!.push(t);
      const netze = arten.flatMap((baeume, art) => {
        if (baeume.length === 0) return [];
        const m = new InstancedMesh(bau.formen[art]!, bau.stoff, baeume.length);
        baeume.forEach((t, i) => {
          const p = treePlace(t);
          const boden = relief.y(p.x, p.z);
          const krone = { ...p, nadel: t.species === 2 };
          if (art === 0) {
            o.position.set(p.x, boden, p.z);
            o.rotation.set(0, p.dreh, 0);
            o.scale.setScalar(p.r);
            o.updateMatrix();
          } else stelleKrone(o, krone, boden, p.dreh, bau.laub);
          m.setMatrixAt(i, o.matrix);
          m.setColorAt(i, art === 0 ? WEISS : kronenFarbe(krone, bau.laub));
        });
        m.userData.art = art;
        m.matrixAutoUpdate = false;
        m.userData.keinSchattenwurf = true;
        m.computeBoundingSphere();
        gruppe.current!.add(m);
        return [m];
      });
      bau.kacheln.set(key, { stand, boden, hoehen: unter(), netze, form: '', ferne: 'nah' });
    }
    for (const key of [...bau.kacheln.keys()]) if (!gebraucht.has(key)) raeume(key);
  });

  return <group ref={gruppe} />;
}

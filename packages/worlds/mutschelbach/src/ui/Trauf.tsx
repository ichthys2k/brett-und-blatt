import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { felsNetz } from '../felsen/form';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { schlittenBahn, type Relief } from '../relief';
import { bahnNaehe } from '../schlitten/bahn';
import { hochalbZinnen } from '../gebirge';
import { seedNumber } from '../rng';
import { WELT_SEED } from '../spec';
import { laubNachMonat, traufFelsen, traufSchotter, traufSchutt, traufWald, type Krone } from '../trauf';
import { mitFernDunst } from './fernDunst';

/*
 * Probe „Albtrauf“: Buchenwald als Kronen-Teppich und der Felskranz, je instanziert. Der Wald ist in Streifen von
 * `STREIFEN` Metern geteilt, damit nur gezeichnet wird, was im Bild liegt.
 */
const STREIFEN = 200;
const NADEL = new Color('#1f3d2a');
const STAMM = [0.34, 0.2, 0.12] as const;

/** Krone samt Stamm (in Kronen-Halbmessern, Mitte der Krone im Ursprung); der Stamm ist dunkler eingefärbt. */
function baum(krone: BufferGeometry, unten: number): BufferGeometry {
  const stamm = new BoxGeometry(0.22, unten, 0.22).translate(0, -unten / 2, 0).toNonIndexed();
  const teile = [krone.index ? krone.toNonIndexed() : krone, stamm];
  for (const [i, t] of teile.entries()) {
    t.deleteAttribute('uv');
    const n = t.getAttribute('position').count;
    t.setAttribute('color', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, k) => (i === 1 ? STAMM[k % 3]! : 1)), 3));
  }
  return mergeGeometries(teile)!;
}

/** Kronen dicht vor der Kamera verschwinden, damit man im Wald noch etwas sieht. */
/** Albblau: In der Ferne verschiebt sich der Trauf ins Bläuliche, wie bei Dunst vom Albvorland aus. */
function mitAlbblau<M extends MeshStandardMaterial>(m: M): M {
  const vorher = m.onBeforeCompile.bind(m);
  const schluessel = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.82, 0.92, 1.12) + vec3(0.02, 0.035, 0.07), smoothstep(140.0, 700.0, length(vViewPosition)));',
    );
  };
  m.customProgramCacheKey = () => `${schluessel()}|albblau`;
  return m;
}

function mitFreierSicht(m: MeshStandardMaterial): MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(8.0, 24.0, distance(cameraPosition.xz, instanceMatrix[3].xz));');
  };
  m.customProgramCacheKey = () => 'trauf-wald';
  return m;
}

/** Instanzen jenseits von `weit` Metern ausblenden. */
function mitNaheSicht(m: MeshStandardMaterial, weit: number): MeshStandardMaterial {
  const vorher = m.onBeforeCompile.bind(m);
  const schluessel = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed *= 1.0 - step(${weit.toFixed(1)}, distance(cameraPosition.xz, instanceMatrix[3].xz));`);
  };
  m.customProgramCacheKey = () => `${schluessel()}|nah${weit}`;
  return m;
}

export function Trauf({ relief }: { relief: Relief }) {
  // Handy und „Sparsam“: weniger, dafür größere Kronen.
  const schlicht = useSchlichterBoden();
  const netze = useMemo(() => {
    const out: InstancedMesh[] = [];
    const laub = laubNachMonat(new Date().getMonth());
    const farben = laub.farben.map((c) => new Color(c));
    const stoff = mitFernDunst(mitAlbblau(mitFreierSicht(new MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true, emissive: '#0c1608' }))));
    const buche = baum(new IcosahedronGeometry(1, 0), 1.7);
    const fichte = baum(new ConeGeometry(0.75, 2.6, 6, 1, true), 1.6);
    const o = new Object3D();
    const streifen = new Map<string, Krone[]>();
    for (const k of traufWald(schlicht ? 8.2 : 6.2)) {
      // Die Kante der neuen Alb läuft auch von Norden nach Süden: dort in Feldern statt Streifen.
      const key = `${Math.floor(k.x / STREIFEN)},${NEUE_LANDSCHAFT ? Math.floor(k.z / (2 * STREIFEN)) : 0},${k.nadel ? 1 : 0}`;
      streifen.set(key, [...(streifen.get(key) ?? []), k]);
    }
    for (const [key, kronen] of streifen) {
      const nadel = key.endsWith(',1');
      const m = new InstancedMesh(nadel ? fichte : buche, stoff, kronen.length);
      kronen.forEach((k, i) => {
        o.position.set(k.x, relief.y(k.x, k.z) + k.r * (nadel ? 1.6 : 1.25), k.z);
        o.rotation.set(0, i * 2.4, 0);
        const r = nadel ? k.r : k.r * laub.dicht;
        o.scale.set(r, r * (nadel ? 1.15 : 0.95), r);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, nadel ? NADEL : farben[Math.min(farben.length - 1, Math.floor(k.farbe * farben.length))]!);
      });
      out.push(m);
    }

    const kalk = mitFernDunst(mitAlbblau(new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, emissive: '#7a7564' })));
    const felsen = traufFelsen();
    const zinnenNetze: InstancedMesh[] = [];
    for (let v = 0; v < 4; v += 1) {
      const netz = felsNetz({ form: 'turm', stufe: 2, farbe: [236, 230, 212], moos: 0.3, variante: v + 3 });
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(netz.positions, 3));
      g.setAttribute('normal', new BufferAttribute(netz.normals, 3));
      g.setAttribute('color', new BufferAttribute(netz.colors, 3));
      const teile = felsen.filter((f) => f.variante === v);
      const m = new InstancedMesh(g, kalk, teile.length);
      teile.forEach((f, i) => {
        o.position.set(f.x, relief.y(f.x + f.vor[0] * 3, f.z + f.vor[1] * 3) - 4, f.z);
        o.rotation.set(0, f.dreh, 0);
        o.scale.set(f.breite, f.hoehe, 9);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      out.push(m);
    }
    // Hochalb: Kalkzinnen an den Flanken, in denselben Formen.
    const aufPiste = bahnNaehe(schlittenBahn(), 26);
    const zinnen = hochalbZinnen(seedNumber(WELT_SEED), relief.y, schlicht ? 90 : 66).filter((f) => !aufPiste(f.x, f.z));
    const zinnenStoff = mitNaheSicht(mitFernDunst(mitAlbblau(new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, emissive: '#7a7564' }))), 520);
    for (let v = 0; v < 4; v += 1) {
      const teile = zinnen.filter((f) => f.variante === v);
      const vorbild = out[out.length - 4 + v] as InstancedMesh;
      const m = new InstancedMesh(vorbild.geometry.clone(), zinnenStoff, teile.length);
      teile.forEach((f, i) => {
        o.position.set(f.x, relief.y(f.x, f.z) - f.hoehe * 0.35, f.z);
        o.rotation.set(0, f.dreh, 0);
        o.scale.set(f.breite, f.hoehe, f.breite * 0.6);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      zinnenNetze.push(m);
    }
    out.push(...zinnenNetze);
    // Schutthalde am Fuß: ein Aufruf, auf dem Handy nur jeder zweite Brocken.
    const schutt = [...traufSchutt(), ...traufSchotter()].filter((_, i) => !schlicht || i % 2 === 0);
    const brocken = new IcosahedronGeometry(1, 0);
    const halde = new InstancedMesh(brocken, mitFernDunst(mitAlbblau(new MeshStandardMaterial({ color: '#d8d2bf', roughness: 1, flatShading: true, emissive: '#4a473d' }))), schutt.length);
    schutt.forEach((s, i) => {
      o.position.set(s.x, relief.y(s.x, s.z) + s.r * 0.2, s.z);
      o.rotation.set(s.dreh * 0.3, s.dreh, 0);
      o.scale.set(s.r * 1.3, s.r * 0.7, s.r);
      o.updateMatrix();
      halde.setMatrixAt(i, o.matrix);
    });
    out.push(halde);

    for (const m of out) {
      m.matrixAutoUpdate = false;
      m.userData.keinSchattenwurf = true;
      m.computeBoundingSphere();
    }
    return out;
  }, [relief, schlicht]);

  useEffect(
    () => () => {
      for (const m of netze) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
        m.dispose();
      }
    },
    [netze],
  );

  return (
    <>
      {netze.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}

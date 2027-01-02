import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { kantenAbstand } from '../geo/trauf';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { felsNetz } from '../felsen/form';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useDetailStufe, useSchlichterBoden, fingerGeraet } from '@brett-und-blatt/welt3d/boden';
import { sparGeraet, useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { TILE_M, nearestPoint } from '@brett-und-blatt/gelaende';
import { terrainSource } from '../abbau';
import { forestSource } from '../forst';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { schlittenBahn, type Relief } from '../relief';
import { wildSource } from '../wildwald';
import { bahnNaehe } from '../schlitten/bahn';
import { hochalbZinnen } from '../gebirge';
import { seedNumber } from '../rng';
import { WELT_SEED } from '../spec';
import { dachBau, felsenSuche, laubNachMonat, traufSchotter, traufSchutt, traufWald, waldSuche, type Krone } from '../trauf';
import { blickZiel } from './blickZiel';
import { useSpaeter } from './spaeter';
import { mitFernDunst } from './fernDunst';
import { baumEigen, geteilteForm, type Ferne } from '../baum/form';
import { NEUE_BAEUME, stufungFuer } from '../baum/wahl';
import { mitBaumFarbe, neuesLoch, type BaumStoffArt } from './baumStoff';
import { BaumStufen } from './baumStufen';

/*
 * Probe „Albtrauf“: Buchenwald als Kronen-Teppich und der Felskranz, je instanziert. Der Wald ist in Streifen von
 * `STREIFEN` Metern geteilt, damit nur gezeichnet wird, was im Bild liegt.
 */
const STREIFEN = 200;
/** Neue Landschaft: Der Wald steht in kleineren Feldern; jenseits der Weite für Bäume steht nur sein Dach (`waldDach`). */
const BAUM_FELD = 90;
/** Abstand der Kronen: Handy und „Sparsam“ zeichnen weniger, dafür größere. */
export const traufRaster = (schlicht: boolean): number => (schlicht ? 8.2 : 6.2);
export const BAUM_WEITE = { schlicht: 140, handy: 170, voll: 230 } as const;
/** Neue Landschaft: Felsen in ganzer Feinheit und Schutt nur in den Feldern bis zu dieser Weite (Meter). */
const FELS_FELD = 160;
const FELS_WEITE = { schlicht: 70, handy: 110, voll: 260 } as const;

/** Wann ein Feld zu sehen ist: bis zur Weite seiner Art oder (`fern`) erst dahinter. */
interface FeldSicht {
  x: number;
  z: number;
  r: number;
  art: 'baum' | 'fels';
  fern: boolean;
}

/** In Felder von `FELS_FELD` Metern geteilt; in der alten Landschaft bleibt alles ein Feld ohne Sichtgrenze. */
function inFeldern<T extends { x: number; z: number }>(teile: readonly T[]): { sicht: FeldSicht | null; teile: T[] }[] {
  if (!NEUE_LANDSCHAFT) return [{ sicht: null, teile: [...teile] }];
  const felder = new Map<string, { sicht: FeldSicht; teile: T[] }>();
  for (const t of teile) {
    const [i, j] = [Math.floor(t.x / FELS_FELD), Math.floor(t.z / FELS_FELD)];
    const key = `${i},${j}`;
    let feld = felder.get(key);
    if (!feld) felder.set(key, (feld = { sicht: { x: (i + 0.5) * FELS_FELD, z: (j + 0.5) * FELS_FELD, r: FELS_FELD * 0.71, art: 'fels', fern: false }, teile: [] }));
    feld.teile.push(t);
  }
  return [...felder.values()];
}
const NADEL = new Color(NEUE_BAEUME ? '#2b5236' : '#1f3d2a');
const guete = () => (sparGeraet() ? 'spar' : 'normal') as 'spar' | 'normal';

/** Form und Stoff der Bäume, auch für den Wald zum Fällen (`Forst.tsx`). */
export const buchenForm = (ferne: Ferne = 'nah'): BufferGeometry => (NEUE_BAEUME ? geteilteForm('buche', ferne, guete()) : baum(new IcosahedronGeometry(1, 0), 1.7));
export const fichtenForm = (ferne: Ferne = 'nah'): BufferGeometry => (NEUE_BAEUME ? geteilteForm('fichte', ferne, guete()) : baum(new ConeGeometry(0.75, 2.6, 6, 1, true), 1.6));
/**
 * Ohne `nah` (Wald am Trauf) machen nur Kronen Platz, die die Sicht auf die Figur verdecken oder in denen die Kamera
 * steckt. `nah` (Wald zum Fällen): Zwischen diesen waagrechten Abständen (Meter) zur Kamera schrumpfen Bäume weg.
 */
export const baumStoff = (nah?: readonly [number, number], art?: BaumStoffArt): MeshStandardMaterial => {
  const m = mitFreierSicht(new MeshStandardMaterial({ roughness: 1, flatShading: !NEUE_BAEUME, vertexColors: true, emissive: '#0c1608' }), nah);
  return mitFernDunst(mitAlbblau(NEUE_BAEUME ? mitBaumFarbe(m, art) : m));
};

export interface Laub {
  farben: readonly Color[];
  dicht: number;
}
export const laubJetzt = (): Laub => {
  const { farben, dicht } = laubNachMonat(new Date().getMonth());
  return { farben: farben.map((c) => new Color(c)), dicht };
};
export function kronenFarbe(k: Pick<Krone, 'x' | 'z' | 'nadel' | 'farbe'>, { farben }: Laub): Color {
  const farbe = k.nadel ? NADEL : farben[Math.min(farben.length - 1, Math.floor(k.farbe * farben.length))]!;
  if (!NEUE_BAEUME) return farbe;
  // Jeder Baum etwas heller oder dunkler, gelber oder blauer.
  const { hell, warm } = baumEigen(k.x, k.z);
  return farbe.clone().offsetHSL(warm * 0.05, 0, 0).multiplyScalar(hell);
}

/** Stellt `o` auf eine Krone vom Halbmesser `k.r`; `boden` ist die Höhe am Stamm. */
export function stelleKrone(o: Object3D, k: Pick<Krone, 'x' | 'z' | 'r' | 'nadel'>, boden: number, dreh: number, laub: Laub): void {
  o.position.set(k.x, boden + k.r * (k.nadel ? 1.6 : 1.25), k.z);
  o.rotation.set(0, dreh, 0);
  const r = k.nadel ? k.r : k.r * laub.dicht;
  o.scale.set(r, r * (k.nadel ? 1.15 : 0.95), r);
  if (NEUE_BAEUME) {
    const e = baumEigen(k.x, k.z);
    o.rotation.y = e.dreh;
    o.scale.x *= e.breit;
    o.scale.y *= e.hoch;
    o.scale.z *= e.breit;
  }
  o.updateMatrix();
}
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

/** Kronen, die im Weg stehen, verschwinden, damit man im Wald noch etwas sieht; alle anderen bleiben, wie sie sind. */
function mitFreierSicht(m: MeshStandardMaterial, nah?: readonly [number, number]): MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    if (!nah) shader.uniforms.uBlickZiel = blickZiel;
    const schrumpfe = nah
      ? `transformed *= smoothstep(${nah[0].toFixed(1)}, ${nah[1].toFixed(1)}, distance(cameraPosition.xz, instanceMatrix[3].xz));`
      : `// Die Krone als Säule: Schneidet sie die Sichtlinie von der Kamera zur Figur?
vec3 krone = instanceMatrix[3].xyz;
float halb = length(instanceMatrix[0].xyz);
float hoch = length(instanceMatrix[1].xyz) * 1.7;
vec3 blick = uBlickZiel - cameraPosition;
float anteil = clamp(dot(krone.xz - cameraPosition.xz, blick.xz) / max(dot(blick.xz, blick.xz), 0.01), 0.0, 1.0);
vec3 naechst = cameraPosition + blick * anteil;
transformed *= max(smoothstep(-0.2 * halb, 1.5, distance(krone.xz, naechst.xz) - halb), smoothstep(0.0, 2.0, abs(naechst.y - krone.y) - hoch));`;
    shader.vertexShader = `${nah ? '' : 'uniform vec3 uBlickZiel;\n'}${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${schrumpfe}`)}`;
  };
  m.customProgramCacheKey = () => `trauf-wald${nah ? nah.join('-') : 'blick'}`;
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

/** Das Walddach taucht nahe der Kamera in den Boden; dort stehen die Bäume selbst. */
function mitDachWeite(m: MeshStandardMaterial, weite: { value: number }): MeshStandardMaterial {
  const vorher = m.onBeforeCompile.bind(m);
  const schluessel = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    shader.uniforms.uBaumWeite = weite;
    shader.vertexShader = `uniform float uBaumWeite;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= 16.0 * (1.0 - smoothstep(uBaumWeite - 25.0, uBaumWeite + 5.0, distance(cameraPosition.xz, position.xz)));');
  };
  m.customProgramCacheKey = () => `${schluessel()}|walddach`;
  return m;
}

/** Blendet die Kronen im offenen Wald aus und alle übrigen wieder ein. */
function verdecke(netze: readonly Mesh[], relief: Relief): void {
  const laub = laubJetzt();
  const o = new Object3D();
  for (const m of netze) {
    const kronen = m.userData.kronen as Krone[] | undefined;
    if (!kronen || !(m instanceof InstancedMesh)) continue;
    const weg = kronen.map((k) => forestSource.covers(k.x, k.z));
    if (!weg.includes(true) && !m.userData.verdeckt) continue;
    m.userData.verdeckt = weg.includes(true);
    // Danach stehen alle neu, auch die geräumten.
    m.userData.beete = undefined;
    kronen.forEach((k, i) => {
      stelleKrone(o, weg[i] ? { ...k, r: 0 } : k, relief.y(k.x, k.z), i * 2.4, laub);
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }
}

const LEER = new Matrix4().makeScale(0, 0, 0);

/** Was das Walddach braucht, um über gefällten Bäumen einzusinken. */
interface Dach {
  unter: readonly (readonly number[])[];
  wald: readonly Krone[];
  /** Die Höhen, wie gebaut. */
  hoch: Float32Array;
  stand: number;
}

/** Senkt das Walddach je Punkt um den Anteil gefällter Bäume darunter. */
function lichte(netze: readonly Mesh[], relief: Relief): void {
  for (const m of netze) {
    const dach = m.userData.dach as Dach | undefined;
    if (!dach || dach.stand === wildSource.version) continue;
    dach.stand = wildSource.version;
    const ort = m.geometry.getAttribute('position');
    let neu = false;
    dach.unter.forEach((liste, i) => {
      const weg = liste.length ? liste.filter((n) => wildSource.has(dach.wald[n]!.x, dach.wald[n]!.z)).length / liste.length : 0;
      const hoch = weg ? dach.hoch[i]! + (relief.y(ort.getX(i), ort.getZ(i)) - 1.5 - dach.hoch[i]!) * weg : dach.hoch[i]!;
      if (Math.abs(ort.getY(i) - hoch) < 0.01) return;
      ort.setY(i, hoch);
      neu = true;
    });
    if (!neu) continue;
    ort.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
}

/** Was auf einer Kachel steht, und bei welchem Stand des Bodens zuletzt nachgesehen wurde. */
interface Beet {
  tx: number;
  tz: number;
  stellen: { n: number; i: number; j: number; weg: Matrix4 | null }[];
  stand: number;
}

function beete(orte: readonly { x: number; z: number }[]): Beet[] {
  const out = new Map<string, Beet>();
  orte.forEach(({ x, z }, n) => {
    const [tx, tz] = [Math.floor(x / TILE_M), Math.floor(z / TILE_M)];
    const key = `${tx},${tz}`;
    const beet = out.get(key) ?? { tx, tz, stellen: [], stand: 0 };
    beet.stellen.push({ n, ...nearestPoint(x, z), weg: null });
    out.set(key, beet);
  });
  return [...out.values()];
}

/** Räumt Bäume, Felsen und Schutt weg, wo der Boden darunter abgebaut oder der Baum gefällt ist, und stellt sie wieder hin, wenn er nachgewachsen ist. */
function raeume(netze: readonly Mesh[], relief: Relief): void {
  const { field } = terrainSource;
  for (const m of netze) {
    const orte = (m.userData.kronen ?? m.userData.orte) as readonly { x: number; z: number }[] | undefined;
    if (!(m instanceof InstancedMesh) || !orte) continue;
    let neu = false;
    for (const beet of (m.userData.beete ??= beete(orte)) as Beet[]) {
      const stand = (relief.abbau?.stand(beet.tx, beet.tz) ?? 0) + wildSource.version;
      if (stand === beet.stand) continue;
      beet.stand = stand;
      for (const s of beet.stellen) {
        const weg = (field !== null && field.covers(beet.tx, beet.tz) && field.surface(s.i, s.j) !== null) || wildSource.has(orte[s.n]!.x, orte[s.n]!.z);
        if (weg === (s.weg !== null)) continue;
        if (weg) {
          m.getMatrixAt(s.n, (s.weg = new Matrix4()));
          m.setMatrixAt(s.n, LEER);
        } else {
          m.setMatrixAt(s.n, s.weg!);
          s.weg = null;
        }
        neu = true;
      }
    }
    if (neu) m.instanceMatrix.needsUpdate = true;
  }
}

/** So viele Bilder liegen zwischen zwei Prüfungen, ob abgebaut wurde. */
const RAEUM_TAKT = 48;

const KEINE: Mesh[] = [];
/** So nah vor der Kante (Meter) wird mit dem Testschalter nicht mehr gewartet. Die Alb-Karte reicht nur bis −127 m. */
const TRAUF_NAH = 100;
const nahAmTrauf = (x: number, z: number): boolean => kantenAbstand(x, z) > -TRAUF_NAH;

export function Trauf({ relief }: { relief: Relief }) {
  const detail = useDetailStufe();
  const { weite } = useGrafik();
  const baumWeite = BAUM_WEITE[detail] * (detail === 'voll' ? weite : 1);
  const dachWeite = useRef({ value: baumWeite });
  dachWeite.current.value = baumWeite;
  // Handy und „Sparsam“: weniger, dafür größere Kronen.
  const schlicht = useSchlichterBoden();
  const loch = useRef(neuesLoch());
  const netze = useSpaeter<Mesh[]>(function* () {
    const out: Mesh[] = [];
    const laub = laubJetzt();
    const stoff = baumStoff(undefined, { loch: loch.current });
    const buche = buchenForm('fern');
    const fichte = fichtenForm('fern');
    const o = new Object3D();
    const streifen = new Map<string, Krone[]>();
    const wald = yield* waldSuche(traufRaster(schlicht));
    for (const k of wald) {
      const key = NEUE_LANDSCHAFT ? `${Math.floor(k.x / BAUM_FELD)},${Math.floor(k.z / BAUM_FELD)},${k.nadel ? 1 : 0}` : `${Math.floor(k.x / STREIFEN)},${k.nadel ? 1 : 0}`;
      streifen.set(key, [...(streifen.get(key) ?? []), k]);
    }
    for (const [key, kronen] of streifen) {
      const nadel = key.endsWith(',1');
      const m = new InstancedMesh(nadel ? fichte : buche, stoff, kronen.length);
      kronen.forEach((k, i) => {
        stelleKrone(o, k, relief.y(k.x, k.z), i * 2.4, laub);
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, kronenFarbe(k, laub));
      });
      m.userData.kronen = kronen;
      if (NEUE_LANDSCHAFT) {
        const [i, j] = key.split(',').map(Number) as [number, number];
        m.userData.sicht = { x: (i + 0.5) * BAUM_FELD, z: (j + 0.5) * BAUM_FELD, r: BAUM_FELD * 0.71, art: 'baum', fern: false } satisfies FeldSicht;
      }
      out.push(m);
      yield;
    }
    if (NEUE_LANDSCHAFT) {
      const dachStoff = mitDachWeite(mitFernDunst(mitAlbblau(new MeshStandardMaterial({ roughness: 1, flatShading: !NEUE_BAEUME, vertexColors: true, emissive: '#0c1608' }))), dachWeite.current);
      // Weich und unregelmäßig; schwache Geräte behalten so viele Dreiecke wie bisher.
      for (const d of yield* dachBau(wald, relief.y, NEUE_BAEUME, NEUE_BAEUME && !schlicht && !sparGeraet() ? 2 : 1)) {
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(d.positions, 3));
        g.setAttribute('color', new BufferAttribute(Float32Array.from([...d.krone].flatMap((n, i) => kronenFarbe(wald[n]!, laub).clone().multiplyScalar(d.hell[i]!).toArray())), 3));
        g.setIndex(new BufferAttribute(d.indices, 1));
        g.computeVertexNormals();
        const mesh = new Mesh(g, dachStoff);
        if (NEUE_BAEUME) mesh.userData.dach = { unter: d.unter, wald, hoch: d.positions.filter((_, i) => i % 3 === 1), stand: 0 } satisfies Dach;
        out.push(mesh);
        yield;
      }
    }

    const kalk = mitFernDunst(mitAlbblau(new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, emissive: '#7a7564' })));
    const felsen = yield* felsenSuche();
    const zinnenNetze: InstancedMesh[] = [];
    const felsForm = (v: number, stufe: number): BufferGeometry => {
      const netz = felsNetz({ form: 'turm', stufe, farbe: [236, 230, 212], moos: 0.3, variante: v + 3 });
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(netz.positions, 3));
      g.setAttribute('normal', new BufferAttribute(netz.normals, 3));
      g.setAttribute('color', new BufferAttribute(netz.colors, 3));
      return g;
    };
    const felsNetze = (form: BufferGeometry, teile: typeof felsen, sicht: FeldSicht | null): void => {
      const m = new InstancedMesh(form, kalk, teile.length);
      teile.forEach((f, i) => {
        o.position.set(f.x, relief.y(f.x + f.vor[0] * 3, f.z + f.vor[1] * 3) - 4, f.z);
        o.rotation.set(0, f.dreh, 0);
        o.scale.set(f.breite, f.hoehe, 9);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.userData.orte = teile;
      if (sicht) m.userData.sicht = sicht;
      out.push(m);
    };
    const formen: BufferGeometry[] = [];
    for (let v = 0; v < 4; v += 1) {
      formen.push(felsForm(v, NEUE_LANDSCHAFT && schlicht ? 1 : 2));
      yield;
    }
    const fernForm = NEUE_LANDSCHAFT ? felsForm(0, schlicht ? 0 : 1) : null;
    for (const { sicht, teile } of inFeldern(felsen)) {
      formen.forEach((form, v) => {
        const gleiche = teile.filter((f) => f.variante === v);
        if (gleiche.length || !sicht) felsNetze(form, gleiche, sicht);
      });
      // In der Ferne genügt eine grobe Form für alle.
      if (sicht && fernForm) felsNetze(fernForm, teile, { ...sicht, fern: true });
      yield;
    }
    // Hochalb: Felszinnen an den Flanken, in denselben Formen.
    const aufPiste = bahnNaehe(schlittenBahn(), 26);
    const zinnen = hochalbZinnen(seedNumber(WELT_SEED), relief.y, schlicht ? 90 : 66).filter((f) => !aufPiste(f.x, f.z));
    yield;
    const zinnenStoff = mitNaheSicht(mitFernDunst(mitAlbblau(new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, ...(NEUE_LANDSCHAFT ? { color: '#a8694a', emissive: '#3c2519' } : { emissive: '#7a7564' }) }))), 520);
    for (let v = 0; v < 4; v += 1) {
      const teile = zinnen.filter((f) => f.variante === v);
      const m = new InstancedMesh(formen[v]!.clone(), zinnenStoff, teile.length);
      teile.forEach((f, i) => {
        o.position.set(f.x, relief.y(f.x, f.z) - f.hoehe * 0.35, f.z);
        o.rotation.set(0, f.dreh, 0);
        o.scale.set(f.breite, f.hoehe, f.breite * 0.6);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.userData.orte = teile;
      zinnenNetze.push(m);
    }
    out.push(...zinnenNetze);
    yield;
    // Schutthalde am Fuß, auf dem Handy nur jeder zweite Brocken.
    const schutt = [...traufSchutt(), ...traufSchotter()].filter((_, i) => !schlicht || i % 2 === 0);
    const brocken = new IcosahedronGeometry(1, 0);
    const haldenStoff = mitFernDunst(mitAlbblau(new MeshStandardMaterial({ color: '#d8d2bf', roughness: 1, flatShading: true, emissive: '#4a473d' })));
    for (const { sicht, teile } of inFeldern(schutt)) {
      const halde = new InstancedMesh(brocken, haldenStoff, teile.length);
      teile.forEach((s, i) => {
        o.position.set(s.x, relief.y(s.x, s.z) + s.r * 0.2, s.z);
        o.rotation.set(s.dreh * 0.3, s.dreh, 0);
        o.scale.set(s.r * 1.3, s.r * 0.7, s.r);
        o.updateMatrix();
        halde.setMatrixAt(i, o.matrix);
      });
      halde.userData.orte = teile;
      if (sicht) halde.userData.sicht = sicht;
      out.push(halde);
      yield;
    }

    for (const m of out) {
      m.matrixAutoUpdate = false;
      m.userData.keinSchattenwurf = true;
      if (m instanceof InstancedMesh) m.computeBoundingSphere();
      else m.geometry.computeBoundingSphere();
    }
    return out;
  }, [relief, schlicht], KEINE, nahAmTrauf);

  useEffect(
    () => () => {
      for (const m of netze) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
        if (m instanceof InstancedMesh) m.dispose();
      }
    },
    [netze],
  );

  // Neue Bäume: nahe und mittlere Bäume in eigenen Netzen.
  const stufen = useMemo(() => {
    if (!NEUE_BAEUME || netze.length === 0) return null;
    const stoffe = { nah: baumStoff(undefined, { muster: !sparGeraet() }), mittel: baumStoff() };
    return { auswahl: new BaumStufen(netze, stoffe, loch.current), stoffe };
  }, [netze]);
  useEffect(
    () => () => {
      stufen?.auswahl.dispose();
      stufen?.stoffe.nah.dispose();
      stufen?.stoffe.mittel.dispose();
    },
    [stufen],
  );

  // Bäume, feine Felsen und Schutt nur in der Nähe zeichnen, geprüft alle paar Bilder.
  const takt = useRef(0);
  const raeumTakt = useRef(0);
  const wildStand = useRef(0);
  const forst = useRef({ netze, epoch: 0 });
  useFrame(({ camera, gl }) => {
    if (stufen) {
      const spar = sparGeraet() || detail === 'schlicht' || gl.xr.isPresenting;
      stufen.auswahl.pruefe(camera.position.x, camera.position.z, stufungFuer(spar, fingerGeraet(), weite));
    }
    raeumTakt.current = (raeumTakt.current + 1) % RAEUM_TAKT;
    if (raeumTakt.current === 0 || wildStand.current !== wildSource.version) {
      wildStand.current = wildSource.version;
      raeume(netze, relief);
      lichte(netze, relief);
    }
    takt.current = (takt.current + 1) % 8;
    if (takt.current !== 1) return;
    // Wo der Wald zum Fällen offen ist, zeigt `Forst.tsx` die Bäume.
    if (forst.current.netze !== netze) forst.current = { netze, epoch: 0 };
    if (forst.current.epoch !== forestSource.epoch) {
      forst.current.epoch = forestSource.epoch;
      verdecke(netze, relief);
    }
    if (!NEUE_LANDSCHAFT) return;
    for (const m of netze) {
      const sicht = m.userData.sicht as FeldSicht | undefined;
      if (!sicht) continue;
      const weit = sicht.r + (sicht.art === 'baum' ? baumWeite : FELS_WEITE[detail]);
      m.visible = Math.hypot(camera.position.x - sicht.x, camera.position.z - sicht.z) < weit !== sicht.fern;
    }
  });

  return (
    <>
      {netze.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      {stufen?.auswahl.netze.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}

/** Nur die Bäume rund um einen Punkt, ohne Blende nach der Kamera: für die Kulisse einer Figurenzauber-Runde (`KartenKulisse`). */
export function BaeumeUm({ relief, x, z, weite, frei }: { relief: Relief; x: number; z: number; weite: number; frei: (x: number, z: number) => boolean }) {
  const netze = useMemo(() => {
    const laub = laubJetzt();
    const roh = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: !NEUE_BAEUME });
    const stoff = NEUE_BAEUME ? mitBaumFarbe(roh) : roh;
    const nah = traufWald(traufRaster(true)).filter((k) => Math.hypot(k.x - x, k.z - z) < weite && !frei(k.x, k.z));
    const o = new Object3D();
    return [false, true].map((nadel) => {
      const kronen = nah.filter((k) => k.nadel === nadel);
      const m = new InstancedMesh(nadel ? fichtenForm('mittel') : buchenForm('mittel'), stoff, kronen.length);
      kronen.forEach((k, i) => {
        stelleKrone(o, k, relief.y(k.x, k.z), i * 2.4, laub);
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, kronenFarbe(k, laub));
      });
      return m;
    });
  }, [relief, x, z, weite, frei]);
  useEffect(
    () => () => {
      for (const m of netze) {
        m.geometry.dispose();
        m.dispose();
      }
      (netze[0]!.material as MeshStandardMaterial).dispose();
    },
    [netze],
  );
  return (
    <>
      {netze.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

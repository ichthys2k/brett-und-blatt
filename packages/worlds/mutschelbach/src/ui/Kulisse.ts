import { GLSL_HIMMEL, GLSL_WASSER, HIMMEL_SPIEGEL } from '@brett-und-blatt/welt3d/stoffe';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferAttribute, BufferGeometry, Color, DataTexture, LinearFilter, Mesh, MeshLambertMaterial, RedFormat, Vector3 } from 'three';
import { KULISSE, KulissenAbbau, kulissenPunkt } from '../gelaende';
import { DONAU, DONAU_BREITER, AMMER, AMMER_OBERLAUF, KOCHHART, ECHAZ, ERMS, GOLDERSBACH, NECKAR, NECKAR_ARM, NECKAR_BREITER, STEINLACH, WIESAZ } from '../geografie';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { WASSER_Y, type Relief } from '../relief';
import { mitFernDunst } from './fernDunst';
import { FLUSS_FARBE } from './FlussWasser';

/*
 * Die grobe Kulisse hinter den Gelände-Kacheln: ein einziges Netz (ein Zeichenaufruf) über die ganze Welt, das innerhalb
 * der geladenen Kacheln ausgespart bleibt. Flüsse färbt der Shader über eine Maske als durchgehende Bänder. Aufgebaut wird es
 * nebenbei, ein paar Millisekunden je Bild; danach zieht es nur noch den Abbau nach, reihum wenige Punkte je Bild.
 */

const BUDGET_MS = 3;
/** So viele Punkte der fertigen Kulisse prüft jedes Bild auf Abbau; eine Runde dauert 3 bis 7 Sekunden. */
const PRUEF_PUNKTE = 24;
/** Sichtbare halbe Breite der Echaz in Metern. */
const FLUSS_HALB = 7;

/** Kantenlänge der Flussmaske in Bildpunkten (rund 7 m je Punkt). */
const MASKE = 1024;

/** Die Flüsse als Maske über die ganze Kulisse: Ein Nachschlagen je Bildpunkt ist am Handy viel billiger als der Abstand zu jeder Flussstrecke. */
function flussMaske(): DataTexture {
  const daten = new Uint8Array(MASKE * MASKE);
  const punkt = (2 * KULISSE.halb) / MASKE;
  const male = (linie: readonly (readonly [number, number])[], halb: number): void => {
    for (let k = 1; k < linie.length; k += 1) {
      const [ax, az] = linie[k - 1]!;
      const [bx, bz] = linie[k]!;
      const [dx, dz] = [bx - ax, bz - az];
      const von = (v: number): number => Math.max(0, Math.floor((v - halb - punkt + KULISSE.halb) / punkt));
      const bis = (v: number): number => Math.min(MASKE - 1, Math.ceil((v + halb + punkt + KULISSE.halb) / punkt));
      for (let j = von(Math.min(az, bz)); j <= bis(Math.max(az, bz)); j += 1) {
        const z = -KULISSE.halb + (j + 0.5) * punkt;
        for (let i = von(Math.min(ax, bx)); i <= bis(Math.max(ax, bx)); i += 1) {
          const x = -KULISSE.halb + (i + 0.5) * punkt;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
          const wert = Math.round(255 * Math.max(0, Math.min(1, 0.5 + (halb - Math.hypot(x - ax - dx * t, z - az - dz * t)) / punkt)));
          if (wert > daten[j * MASKE + i]!) daten[j * MASKE + i] = wert;
        }
      }
    }
  };
  male(ECHAZ, FLUSS_HALB);
  male(NECKAR, FLUSS_HALB + NECKAR_BREITER);
  if (NEUE_LANDSCHAFT) {
    for (const fluss of [ERMS, WIESAZ, AMMER, AMMER_OBERLAUF, KOCHHART, GOLDERSBACH]) male(fluss, FLUSS_HALB);
    for (const arm of [NECKAR_ARM, STEINLACH]) male(arm, FLUSS_HALB + NECKAR_BREITER);
    male(DONAU, FLUSS_HALB + DONAU_BREITER);
  }
  const textur = new DataTexture(daten, MASKE, MASKE, RedFormat);
  textur.magFilter = textur.minFilter = LinearFilter;
  textur.needsUpdate = true;
  return textur;
}

/** `fein`: Die Flüsse spiegeln den Himmel wie das nahe Wasser (ohne Wellen, die man so fern nicht sähe). */
function stoff(ort: Vector3, fein: boolean): MeshLambertMaterial {
  const fluesse = flussMaske();
  const material = new MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 1 });
  material.addEventListener('dispose', () => fluesse.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOrt = { value: ort };
    shader.uniforms.uFluss = { value: fluesse };
    shader.uniforms.uWasser = { value: new Color(fein ? FLUSS_FARBE : '#4688ad') };
    if (fein) Object.assign(shader.uniforms, HIMMEL_SPIEGEL);
    shader.vertexShader = `varying vec2 vKulisse;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKulisse = position.xz;')}`;
    const nass = `texture2D(uFluss, (vKulisse + ${KULISSE.halb.toFixed(1)}) / ${(2 * KULISSE.halb).toFixed(1)}).r > 0.5`;
    shader.fragmentShader = `uniform vec3 uOrt;
uniform sampler2D uFluss;
uniform vec3 uWasser;
varying vec2 vKulisse;
${shader.fragmentShader.replace(
  '#include <color_fragment>',
  `#include <color_fragment>
if (distance(vKulisse, uOrt.xy) < uOrt.z) discard;
if (${nass}) diffuseColor.rgb = uWasser;`,
)}`;
    if (!fein) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_HIMMEL}${GLSL_WASSER}`)
      .replace('#include <opaque_fragment>', `if (${nass}) outgoingLight = stFernWasser(uWasser, inverseTransformDirection(normalize(vViewPosition), viewMatrix));\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => (fein ? 'kulisse-fein' : 'kulisse');
  return mitFernDunst(material);
}

/** `zeige(x, z, r)`: Im Umkreis `r` um `(x, z)` liegen Kacheln, dort bleibt die Kulisse weg. */
export function useKulisse(relief: Relief, seed: number, an: boolean, fein: boolean): { mesh: Mesh | null; zeige: (x: number, z: number, r: number) => void } {
  const [mesh, setMesh] = useState<Mesh | null>(null);
  const bau = useMemo(() => {
    const n = (2 * KULISSE.halb) / KULISSE.schritt;
    return { n, zeile: 0, ort: new Vector3(), positions: new Float32Array((n + 1) ** 2 * 3), colors: new Float32Array((n + 1) ** 2 * 3) };
  }, [relief, seed]);
  const nachzug = useRef<{ von: typeof bau; geo: BufferGeometry; abbau: KulissenAbbau } | null>(null);
  const material = useMemo(() => stoff(bau.ort, fein), [bau, fein]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    if (mesh) mesh.material = material;
  }, [mesh, material]);

  useEffect(
    () => () => {
      mesh?.geometry.dispose();
    },
    [mesh],
  );

  useFrame(() => {
    const { n, positions, colors } = bau;
    if (!an) return;
    if (bau.zeile > n) {
      const neu = nachzug.current?.von === bau ? nachzug.current.abbau.pruefe(PRUEF_PUNKTE, 1) : null;
      if (!neu) return;
      for (const name of ['position', 'color', 'normal'] as const) {
        const teil = nachzug.current!.geo.getAttribute(name) as BufferAttribute;
        teil.addUpdateRange(neu.von * 3, (neu.bis - neu.von) * 3);
        teil.needsUpdate = true;
      }
      return;
    }
    const start = performance.now();
    while (bau.zeile <= n && performance.now() - start < BUDGET_MS) {
      const z = -KULISSE.halb + bau.zeile * KULISSE.schritt;
      for (let i = 0; i <= n; i += 1) {
        const x = -KULISSE.halb + i * KULISSE.schritt;
        const p = bau.zeile * (n + 1) + i;
        const { y, farbe } = kulissenPunkt(relief, seed, x, z);
        positions.set([x, y, z], p * 3);
        colors.set(farbe, p * 3);
      }
      bau.zeile += 1;
    }
    if (bau.zeile <= n) return;
    const indices: number[] = [];
    // Dreiecke, die ganz unter Wasser liegen, spart sich die Grafikkarte.
    const tri = (a: number, b: number, c: number): void => {
      if ([a, b, c].some((p) => positions[p * 3 + 1]! > WASSER_Y)) indices.push(a, b, c);
    };
    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const p = j * (n + 1) + i;
        tri(p, p + n + 1, p + 1);
        tri(p + 1, p + n + 1, p + n + 2);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('color', new BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    nachzug.current = { von: bau, geo, abbau: new KulissenAbbau(relief, seed, positions, colors, geo.getAttribute('normal').array as Float32Array) };
    setMesh(new Mesh(geo, material));
  });

  return { mesh: an ? mesh : null, zeige: (x, z, r) => bau.ort.set(x, z, r) };
}

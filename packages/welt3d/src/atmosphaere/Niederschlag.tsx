/*
 * Regen, Schnee und Sandschleier in einem Kasten um den Blickpunkt (#2438): ein Zeichenaufruf, die Bewegung rechnet die
 * Grafikkarte. Die Teilchen stehen in der Welt fest, der Kasten wandert mit. Bei „weniger Bewegung“ langsam und wenig.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from 'three';

export type NiederschlagArt = 'regen' | 'schnee' | 'sand';

const KANTE = 36;
const HOCH = 18;
const ARTEN = {
  regen: { anzahl: 1600, farbe: '0.81, 0.88, 0.97', deckung: 0.55, groesse: 0 },
  schnee: { anzahl: 700, farbe: '1.0, 1.0, 1.0', deckung: 0.95, groesse: 0.16 },
  sand: { anzahl: 600, farbe: '0.87, 0.73, 0.5', deckung: 0.6, groesse: 0.12 },
} as const;

const VERTEX = /* glsl */ `
attribute vec4 saat;
uniform vec3 uFokus;
uniform float uZeit;
uniform float uSkala;
float wickle(float ort, float mitte) { return mitte + mod(ort - mitte + ${KANTE / 2}.0, ${KANTE}.0) - ${KANTE / 2}.0; }
void main() {
  float x = saat.x * ${KANTE}.0;
  float z = saat.w * ${KANTE}.0;
#ifdef SAND
  x += uZeit * (5.0 + saat.z * 3.0);
  float y = uFokus.y + 0.2 + saat.y * 5.0 + sin(uZeit * 1.7 + saat.x * 40.0) * 0.4;
#else
#ifdef SCHNEE
  float tempo = 1.1 + saat.z * 0.6;
  x += sin(uZeit * 0.8 + saat.x * 60.0) * 0.7;
#else
  float tempo = 13.0 + saat.z * 4.0;
#endif
  float y = uFokus.y - 2.0 + ${HOCH}.0 - mod(uZeit * tempo + saat.y * ${HOCH}.0, ${HOCH}.0);
#endif
  vec3 p = vec3(wickle(x, uFokus.x), y, wickle(z, uFokus.z));
#if !defined(SCHNEE) && !defined(SAND)
  // Zweite Ecke des Strichs: ein Stück höher und leicht schräg.
  p += position.x * vec3(0.07, 0.6, 0.02);
#endif
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = GROESSE * uSkala / -mv.z;
}
`;

const FRAGMENT = /* glsl */ `
void main() {
#if defined(SCHNEE) || defined(SAND)
  float a = 1.0 - smoothstep(0.28, 0.5, length(gl_PointCoord - 0.5));
#else
  float a = 1.0;
#endif
  gl_FragColor = vec4(FARBE, a * DECKUNG);
}
`;

function zufall(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function Niederschlag({ art, fokus, staerke }: { art: NiederschlagArt; fokus: () => readonly [number, number, number]; staerke: number }) {
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const info = ARTEN[art];
  const anzahl = Math.round(info.anzahl * Math.min(1, staerke) * (ruhig ? 0.3 : 1));
  const striche = art === 'regen';
  const geometrie = useMemo(() => {
    const je = striche ? 2 : 1;
    const g = new BufferGeometry();
    const ende = new Float32Array(anzahl * je * 3);
    const saat = new Float32Array(anzahl * je * 4);
    for (let i = 0; i < anzahl; i += 1) {
      for (let e = 0; e < je; e += 1) {
        ende[(i * je + e) * 3] = e;
        for (let k = 0; k < 4; k += 1) saat[(i * je + e) * 4 + k] = zufall(i, k + 1);
      }
    }
    g.setAttribute('position', new BufferAttribute(ende, 3));
    g.setAttribute('saat', new BufferAttribute(saat, 4));
    return g;
  }, [anzahl, striche]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uFokus: { value: new Vector3() }, uZeit: { value: 0 }, uSkala: { value: 400 } },
        defines: { ...(art === 'schnee' ? { SCHNEE: '' } : art === 'sand' ? { SAND: '' } : {}), GROESSE: info.groesse.toFixed(2), FARBE: `vec3(${info.farbe})`, DECKUNG: info.deckung.toFixed(2) },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    [art, info],
  );
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock, gl }) => {
    const [x, y, z] = fokus();
    material.uniforms.uFokus!.value.set(x, y, z);
    material.uniforms.uZeit!.value = clock.elapsedTime * (ruhig ? 0.3 : 1);
    material.uniforms.uSkala!.value = gl.domElement.height / 2;
  });
  if (anzahl < 20) return null;
  return striche ? <lineSegments geometry={geometrie} material={material} frustumCulled={false} /> : <points geometry={geometrie} material={material} frustumCulled={false} />;
}

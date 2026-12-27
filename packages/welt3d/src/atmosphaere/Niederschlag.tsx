/*
 * Regen, Schnee und Sandschleier in einem Kasten um den Blickpunkt (#2438): ein Zeichenaufruf, die Bewegung rechnet die
 * Grafikkarte. Die Teilchen stehen in der Welt fest, der Kasten wandert mit. Bei „weniger Bewegung“ langsam und wenig.
 * Der Wind trägt alles mit, stellt den Regen schräg und wirbelt bei Böen Laub, Blüten oder Pollen auf.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { KENNEY_WIND } from '@brett-und-blatt/kenney3d';
import { BufferAttribute, BufferGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';

export type NiederschlagArt = 'regen' | 'schnee' | 'sand' | 'laub' | 'teufel';

const KANTE = 36;
const HOCH = 18;
const ARTEN = {
  regen: { anzahl: 1600, farbe: '0.81, 0.88, 0.97', deckung: 0.55, groesse: 0 },
  schnee: { anzahl: 700, farbe: '1.0, 1.0, 1.0', deckung: 0.95, groesse: 0.16 },
  sand: { anzahl: 600, farbe: '0.87, 0.73, 0.5', deckung: 0.6, groesse: 0.12 },
  laub: { anzahl: 110, farbe: '0.85, 0.5, 0.17', deckung: 0.9, groesse: 0.13 },
  teufel: { anzahl: 240, farbe: '0.85, 0.68, 0.44', deckung: 0.55, groesse: 0.2 },
} as const;
/** Wie schnell der Wind die Teilchen trägt (Meter je Sekunde bei Stärke 1). */
const TRAGEN = { regen: 9, schnee: 3, sand: 11, laub: 6, teufel: 2 } as const;

/** Was im Wind treibt, nach Monat (0 = Januar): dürres Laub, Blüten, Pollen, Herbstlaub. */
export function treibgutFarbe(monat: number): string {
  if (monat === 11 || monat <= 1) return '0.55, 0.42, 0.27';
  if (monat <= 4) return '1.0, 0.85, 0.9';
  if (monat <= 7) return '0.95, 0.93, 0.66';
  return '0.85, 0.5, 0.17';
}

const VERTEX = /* glsl */ `
attribute vec4 saat;
uniform vec3 uFokus;
uniform float uZeit;
uniform float uSkala;
uniform vec2 uVersatz;
uniform vec2 uWind;
varying float vNah;
float wickle(float ort, float mitte) { return mitte + mod(ort - mitte + ${KANTE / 2}.0, ${KANTE}.0) - ${KANTE / 2}.0; }
void main() {
  float x = saat.x * ${KANTE}.0;
  float z = saat.w * ${KANTE}.0;
  x += uVersatz.x;
  z += uVersatz.y;
#ifdef TEUFEL
  // Zwei Säulen, die sich drehen, nach oben weiter werden und langsam mit dem Wind wandern.
  float saeule = step(0.5, saat.w);
  float dreh = saat.x * 6.2832 + uZeit * (4.0 - saat.y * 1.5);
  float weit = 0.25 + saat.y * saat.y * 1.6 + saat.z * 0.25;
  float hoch = saat.y * 7.0;
  x = 9.0 + saeule * 17.0 + uVersatz.x + sin(uZeit * 0.21 + saeule * 3.0) * 4.0;
  z = 5.0 + saeule * 13.0 + uVersatz.y + cos(uZeit * 0.17 + saeule * 5.0) * 4.0;
  float y = uFokus.y + hoch;
#elif defined(LAUB)
  x += sin(uZeit * (1.3 + saat.z) + saat.x * 40.0) * 0.6;
  z += cos(uZeit * (1.1 + saat.z) + saat.w * 40.0) * 0.6;
  float y = uFokus.y + 0.15 + saat.y * 2.8 + sin(uZeit * 2.3 + saat.x * 70.0) * 0.35;
#elif defined(SAND)
  z += sin(uZeit * 1.1 + saat.z * 40.0) * 0.6;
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
#ifdef TEUFEL
  p.xz += vec2(cos(dreh), sin(dreh)) * weit;
#endif
#if !defined(SCHNEE) && !defined(SAND) && !defined(LAUB) && !defined(TEUFEL)
  // Zweite Ecke des Strichs: ein Stück höher und gegen den Wind geneigt.
  p += position.x * vec3(0.03 - uWind.x * 0.36, 0.6, -uWind.y * 0.36);
#endif
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = GROESSE * uSkala / -mv.z;
  // Ein Blatt oder eine Flocke dicht vor der Kamera bleibt klein und blendet aus.
  gl_PointSize = min(gl_PointSize, uSkala / 45.0);
  vNah = smoothstep(1.5, 5.0, -mv.z);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uStaerke;
varying float vNah;
void main() {
#if defined(SCHNEE) || defined(SAND) || defined(LAUB) || defined(TEUFEL)
  float a = 1.0 - smoothstep(0.28, 0.5, length(gl_PointCoord - 0.5));
#else
  float a = 1.0;
#endif
  gl_FragColor = vec4(FARBE, a * DECKUNG * uStaerke * vNah);
}
`;

function zufall(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function Niederschlag({ art, fokus, staerke, farbe }: { art: NiederschlagArt; fokus: () => readonly [number, number, number]; staerke: number; farbe?: string }) {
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
        uniforms: { uFokus: { value: new Vector3() }, uZeit: { value: 0 }, uSkala: { value: 400 }, uVersatz: { value: new Vector2() }, uWind: { value: new Vector2() }, uStaerke: { value: 1 } },
        defines: { ...(art === 'schnee' ? { SCHNEE: '' } : art === 'sand' ? { SAND: '' } : art === 'laub' ? { LAUB: '' } : art === 'teufel' ? { TEUFEL: '' } : {}), GROESSE: info.groesse.toFixed(2), FARBE: `vec3(${farbe ?? info.farbe})`, DECKUNG: info.deckung.toFixed(2) },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    [art, info, farbe],
  );
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useEffect(() => () => material.dispose(), [material]);
  const weg = useRef<[number, number]>([0, 0]);
  useFrame(({ clock, gl }, dt) => {
    const [x, y, z] = fokus();
    const wind = KENNEY_WIND.uWind.value;
    // Der Weg wird aufsummiert, damit ein Windwechsel die Teilchen nicht springen lässt.
    const w = weg.current;
    w[0] = (w[0] + wind.x * TRAGEN[art] * Math.min(dt, 0.1)) % KANTE;
    w[1] = (w[1] + wind.y * TRAGEN[art] * Math.min(dt, 0.1)) % KANTE;
    material.uniforms.uVersatz!.value.set(w[0], w[1]);
    material.uniforms.uWind!.value.copy(wind);
    // Laub wirbelt erst bei Böen auf.
    if (art === 'laub') material.uniforms.uStaerke!.value = Math.min(1, Math.max(0, (wind.length() - 0.2) * 3));
    material.uniforms.uFokus!.value.set(x, y, z);
    material.uniforms.uZeit!.value = clock.elapsedTime * (ruhig ? 0.3 : 1);
    material.uniforms.uSkala!.value = gl.domElement.height / 2;
  });
  if (anzahl < 20) return null;
  return striche ? <lineSegments geometry={geometrie} material={material} frustumCulled={false} /> : <points geometry={geometrie} material={material} frustumCulled={false} />;
}

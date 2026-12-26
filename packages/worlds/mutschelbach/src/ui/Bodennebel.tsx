import { useFrame } from '@react-three/fiber';
import { BODEN_WETTER, DUNST } from '@brett-und-blatt/welt3d/atmosphaere';
import { KENNEY_WIND } from '@brett-und-blatt/kenney3d';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import type { Relief } from '../relief';

/*
 * Bodennebel und Nebelmeer: Bei Dunst liegen flache Schwaden über den Wiesen, und wer hoch steht (Albtrauf, Achalm,
 * Greifenflug), sieht unter sich eine geschlossene Nebeldecke, aus der Hügel und Türme ragen. Je ein Zeichenaufruf,
 * nichts wird geladen.
 */

/** Höhe der Nebeldecke über dem Tal und ab welcher Höhe des Blickpunkts sie erscheint. */
export const MEER_Y = 10;
const MEER_AB = 17;
const MEER_WEIT = 2200;
/** Kante des Kastens um den Blickpunkt, in dem die Schwaden liegen. */
const KASTEN = 96;

const RAUSCHEN = /* glsl */ `
float zufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1.0, 0.0)), f.x), mix(zufall(i + vec2(0.0, 1.0)), zufall(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const SCHWADE_VERTEX = /* glsl */ `
attribute vec3 mitte;
varying vec2 vUv;
varying float vSaat;
varying float vNah;
void main() {
  vec3 zur = cameraPosition - mitte;
  vec3 seite = normalize(vec3(zur.z, 0.0, -zur.x));
  vec3 p = mitte + seite * position.x * 18.0 + vec3(0.0, position.y * 3.4, 0.0);
  vUv = position.xy + 0.5;
  vSaat = zufall2(mitte.xz);
  vNah = length(zur.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const SCHWADE_FRAGMENT = /* glsl */ `
uniform vec3 uFarbe;
uniform float uStaerke;
uniform float uZeit;
varying vec2 vUv;
varying float vSaat;
varying float vNah;
${RAUSCHEN}
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float rund = max(0.0, 1.0 - dot(d, d));
  float zug = rauschen(vec2(vUv.x * 4.0 + uZeit * 0.05 + vSaat * 9.0, vUv.y * 2.0));
  // Dicht vor der Kamera und am Rand des Kastens verschwindet die Schwade.
  float a = rund * (0.45 + 0.9 * zug) * uStaerke * smoothstep(5.0, 16.0, vNah) * (1.0 - smoothstep(${(KASTEN * 0.35).toFixed(1)}, ${(KASTEN * 0.5).toFixed(1)}, vNah));
  if (a < 0.01) discard;
  gl_FragColor = vec4(uFarbe, a * 0.65);
}`;

const MEER_VERTEX = /* glsl */ `
varying vec2 vOrt;
varying vec2 vLage;
void main() {
  vec4 welt = modelMatrix * vec4(position, 1.0);
  vOrt = welt.xz;
  // Je Bildpunkt, nicht je Ecke: Die Fläche hat nur vier Ecken.
  vLage = position.xz / ${(MEER_WEIT / 2).toFixed(1)};
  gl_Position = projectionMatrix * viewMatrix * welt;
}`;

const MEER_FRAGMENT = /* glsl */ `
uniform vec3 uFarbe;
uniform float uStaerke;
uniform vec2 uZug;
varying vec2 vOrt;
varying vec2 vLage;
${RAUSCHEN}
void main() {
  float wogen = rauschen(vOrt * 0.012 - uZug * 0.04) * 0.65 + rauschen(vOrt * 0.045 - uZug * 0.1) * 0.35;
  float a = smoothstep(0.12, 0.5, wogen) * (1.0 - smoothstep(0.55, 0.98, length(vLage))) * uStaerke;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(uFarbe, vec3(dot(uFarbe, vec3(0.33)) * 1.18), 0.55) * (0.93 + 0.14 * wogen), a * 0.95);
}`;

export function Bodennebel({ relief, fokus, schwaden }: { relief: Relief; fokus: () => readonly [number, number, number]; schwaden: number }) {
  const zeit = useMemo(() => ({ value: 0 }), []);
  const farbe = useMemo(() => ({ value: new Color() }), []);
  const [geometrie, orte] = useMemo(() => {
    const ecken = [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5];
    const position = new Float32Array(schwaden * 18);
    for (let i = 0; i < schwaden; i += 1) for (let e = 0; e < 6; e += 1) position.set([ecken[e * 2]!, ecken[e * 2 + 1]!, 0], i * 18 + e * 3);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    const mitte = new BufferAttribute(new Float32Array(schwaden * 18), 3);
    mitte.setUsage(DynamicDrawUsage);
    g.setAttribute('mitte', mitte);
    // Gemerkter Ort je Schwade: Die Höhe wird nur neu bestimmt, wenn sie in den Kasten auf die andere Seite springt.
    return [g, new Float64Array(schwaden * 2).fill(NaN)];
  }, [schwaden]);
  const meer = useMemo(() => new PlaneGeometry(MEER_WEIT, MEER_WEIT).rotateX(-Math.PI / 2), []);
  const [schwadenStoff, meerStoff] = useMemo(() => {
    const gemeinsam = { transparent: true, depthWrite: false, side: DoubleSide };
    return [
      new ShaderMaterial({ ...gemeinsam, uniforms: { uFarbe: farbe, uStaerke: { value: 0 }, uZeit: zeit }, vertexShader: `float zufall2(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5453); }\n${SCHWADE_VERTEX}`, fragmentShader: SCHWADE_FRAGMENT }),
      new ShaderMaterial({ ...gemeinsam, uniforms: { uFarbe: farbe, uStaerke: { value: 0 }, uZug: { value: new Vector2() } }, vertexShader: MEER_VERTEX, fragmentShader: MEER_FRAGMENT }),
    ];
  }, [farbe, zeit]);
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useEffect(() => () => meer.dispose(), [meer]);
  useEffect(() => () => schwadenStoff.dispose(), [schwadenStoff]);
  useEffect(() => () => meerStoff.dispose(), [meerStoff]);
  const bodenRef = useRef<Mesh>(null);
  const meerRef = useRef<Mesh>(null);
  const weg = useRef({ x: 0, z: 0 });
  useFrame(({ clock, gl }, dt) => {
    const boden = bodenRef.current;
    const decke = meerRef.current;
    if (!boden || !decke) return;
    const dunst = gl.xr.isPresenting ? 0 : DUNST.uDunst.value;
    const [fx, fy, fz] = fokus();
    const hoch = Math.min(1, Math.max(0, (fy - MEER_AB) / 8));
    const unten = 1 - Math.min(1, Math.max(0, (fy - MEER_AB + 6) / 10));
    zeit.value = clock.elapsedTime;
    farbe.value.copy(BODEN_WETTER.uHimmelFarbe.value).lerp(HELL, 0.45);
    // Nachts nicht leuchten: die Farbe folgt dem Himmel.
    const hell = BODEN_WETTER.uHimmelFarbe.value.g;
    farbe.value.multiplyScalar(0.7 + 0.3 * Math.min(1, hell * 1.6));
    boden.visible = dunst * unten > 0.06;
    decke.visible = dunst * hoch > 0.1;
    if (decke.visible) {
      decke.position.set(fx, MEER_Y, fz);
      meerStoff.uniforms.uStaerke!.value = hoch * Math.min(1, dunst * 1.4);
      meerStoff.uniforms.uZug!.value.copy(BODEN_WETTER.uWolkenZug.value);
    }
    if (!boden.visible) return;
    schwadenStoff.uniforms.uStaerke!.value = dunst * unten;
    const w = weg.current;
    w.x += KENNEY_WIND.uWind.value.x * 1.2 * Math.min(dt, 0.1);
    w.z += KENNEY_WIND.uWind.value.y * 1.2 * Math.min(dt, 0.1);
    const mitte = geometrie.getAttribute('mitte') as BufferAttribute;
    const feld = mitte.array as Float32Array;
    let neu = false;
    for (let i = 0; i < schwaden; i += 1) {
      const rund = (saat: number, mittelpunkt: number) => mittelpunkt + ((((saat - mittelpunkt + KASTEN / 2) % KASTEN) + KASTEN) % KASTEN) - KASTEN / 2;
      const x = rund(((i * 0.618034) % 1) * KASTEN + w.x, fx);
      const z = rund(((i * 0.414214 + 0.3) % 1) * KASTEN + w.z, fz);
      if (Math.abs(x - orte[i * 2]!) < 1 && Math.abs(z - orte[i * 2 + 1]!) < 1) continue;
      orte[i * 2] = x;
      orte[i * 2 + 1] = z;
      const y = relief.y(x, z) + 1.1;
      for (let e = 0; e < 6; e += 1) feld.set([x, y, z], i * 18 + e * 3);
      neu = true;
    }
    if (neu) mitte.needsUpdate = true;
  });
  return (
    <>
      <mesh ref={bodenRef} geometry={geometrie} material={schwadenStoff} frustumCulled={false} visible={false} renderOrder={3} />
      <mesh ref={meerRef} geometry={meer} material={meerStoff} frustumCulled={false} visible={false} renderOrder={2} />
    </>
  );
}

const HELL = new Color('#f2f4f6');

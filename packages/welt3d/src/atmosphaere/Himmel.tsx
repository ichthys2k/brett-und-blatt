import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, Color, ShaderMaterial, Vector3, type Mesh } from 'three';

/*
 * Himmel mit Verlauf, Sonne, Mond, Sternen und ziehenden Wolken: eine Kuppel um die Kamera, ein Zeichenaufruf, keine
 * Textur. Sie wird nach den festen Dingen gezeichnet, damit verdeckte Pixel nichts kosten. Die Farbe am
 * Horizont ist die Nebelfarbe der Welt, damit die Ferne ohne Kante übergeht; Tageszeit und Höhle wirken darüber mit.
 * In VR wird er nicht gezeichnet (keine zusätzlichen Dreiecke je Auge); dort bleibt der einfarbige Hintergrund.
 */

export interface HimmelStand {
  /** Farbe am Horizont (gleich der Nebelfarbe). */
  horizont: Color;
  /** 0 heiter bis 1 bedeckt und dunkel. */
  grau: number;
  /** 0 keine Wolken (Höhle, Nebenwelt) bis 1. */
  wolken: number;
  /** Faktor auf die Wolkenmenge (1 = gewöhnlich). */
  dichte: number;
  /** Faktor auf die Horizontfarbe am Zenit. */
  zenit: Vector3;
  /** Farbe des Sonnenscheins (schwarz = keine Sonne). */
  schein: Color;
  /** 0 keine Sterne (dann auch kein Mond) bis 1; über 1 mehr und hellere (klare Länder). */
  sterne: number;
  sonne: Vector3;
  mond: Vector3;
}

const VERTEX = /* glsl */ `
varying vec3 vRichtung;
void main() {
  vRichtung = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uHorizont;
uniform float uGrau;
uniform float uWolken;
uniform float uZeit;
uniform float uDichte;
uniform vec3 uZenit;
uniform vec3 uSchein;
uniform float uSterne;
uniform vec3 uSonne;
uniform vec3 uMond;
varying vec3 vRichtung;

float zufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zufall3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float rauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1.0, 0.0)), f.x), mix(zufall(i + vec2(0.0, 1.0)), zufall(i + 1.0), f.x), f.y);
}

void main() {
  vec3 v = normalize(vRichtung);
  float hoch = max(v.y, 0.0);
  vec3 oben = uHorizont * mix(uZenit, vec3(0.55, 0.6, 0.68), uGrau);
  vec3 farbe = mix(uHorizont, oben, min(hoch * 2.2, 1.0));
  // Sonne mit weichem Schein; Regenwolken verdecken sie.
  float s = max(dot(v, uSonne), 0.0);
  float ueber = smoothstep(-0.02, 0.03, v.y);
  farbe += uSchein * (pow(s, 24.0) * 0.28 + pow(s, 400.0) * 0.35) * (1.0 - uGrau);
  farbe = mix(farbe, mix(uSchein, vec3(1.0), 0.6), smoothstep(0.99925, 0.99955, s) * ueber * step(0.01, uSchein.r));
  if (uSterne > 0.0) {
    vec3 gitter = v * 90.0;
    float wurf = zufall3(floor(gitter));
    float stern = step(0.975 - (min(uSterne, 1.6) - 1.0) * 0.02, wurf) * smoothstep(0.24, 0.07, length(fract(gitter) - 0.5));
    farbe += vec3(stern * (0.45 + 0.55 * fract(wurf * 97.0))) * uSterne * smoothstep(0.02, 0.2, v.y);
    float m = dot(v, uMond);
    float scheibe = smoothstep(0.99935, 0.99958, m) * ueber;
    float flecken = 0.86 + 0.14 * rauschen(v.xz * 90.0 + v.y * 40.0);
    farbe += vec3(0.55, 0.65, 0.9) * pow(max(m, 0.0), 220.0) * 0.18 * uSterne;
    farbe = mix(farbe, vec3(0.93, 0.94, 0.88) * flecken, scheibe * min(uSterne * 2.0, 1.0));
  }
  if (uWolken > 0.0 && v.y > 0.0) {
    vec2 p = v.xz / (v.y + 0.18) * 1.7 + vec2(uZeit * 0.012, uZeit * 0.005);
#ifdef SPARSAM
    float c = rauschen(p) * 0.65 + rauschen(p * 2.2) * 0.35;
#else
    float c = rauschen(p) * 0.55 + rauschen(p * 2.2) * 0.3 + rauschen(p * 4.7) * 0.15;
#endif
    float dicht = smoothstep(mix(0.52, 0.3, uGrau), mix(0.74, 0.7, uGrau), c + (uDichte - 1.0) * 0.2) * smoothstep(0.01, 0.14, v.y) * uWolken;
    float hell = dot(uHorizont, vec3(0.3, 0.6, 0.1));
    vec3 wolke = mix(vec3(hell * 1.35), vec3(hell * (0.45 + 0.6 * rauschen(p * 1.3 + 7.0))), uGrau);
    // Nachts in der Farbe des Himmels, nicht neutral grau.
    wolke = mix(wolke, uHorizont * 1.7, min(uSterne, 1.0));
    farbe = mix(farbe, wolke, dicht);
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}
`;

export function Himmel({ lies }: { lies: (stand: HimmelStand) => void }) {
  const stand = useMemo<HimmelStand>(() => ({ horizont: new Color('#cde9fb'), grau: 0, wolken: 1, dichte: 1, zenit: new Vector3(0.42, 0.66, 1), schein: new Color(0, 0, 0), sterne: 0, sonne: new Vector3(0, -1, 0), mond: new Vector3(0, -1, 0) }), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uHorizont: { value: stand.horizont }, uGrau: { value: 0 }, uWolken: { value: 1 }, uZeit: { value: 0 }, uDichte: { value: 1 }, uZenit: { value: stand.zenit }, uSchein: { value: stand.schein }, uSterne: { value: 0 }, uSonne: { value: stand.sonne }, uMond: { value: stand.mond } },
        defines: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? { SPARSAM: '' } : {},
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: BackSide,
        depthWrite: false,
      }),
    [stand],
  );
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => () => material.dispose(), [material]);
  const kuppel = useRef<Mesh>(null);
  useFrame(({ clock, gl }) => {
    if (kuppel.current) kuppel.current.visible = !gl.xr.isPresenting;
    lies(stand);
    material.uniforms.uGrau!.value = stand.grau;
    material.uniforms.uWolken!.value = stand.wolken;
    material.uniforms.uSterne!.value = stand.sterne;
    material.uniforms.uDichte!.value = stand.dichte;
    material.uniforms.uZeit!.value = ruhig ? 0 : clock.elapsedTime;
  });
  return (
    <mesh ref={kuppel} material={material} renderOrder={10} frustumCulled={false}>
      <sphereGeometry args={[60, 16, 8]} />
    </mesh>
  );
}

/** Heiterer Tag für Welten ohne Uhr: Horizont wie ihr Nebel, dazu Sonne und ziehende Wolken. */
export function tagesHimmel(horizont: string): (stand: HimmelStand) => void {
  return (stand) => {
    stand.horizont.set(horizont);
    stand.schein.set('#ffe9b8');
    stand.sonne.set(0.55, 0.62, 0.56).normalize();
  };
}

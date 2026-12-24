import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, Color, ShaderMaterial, type Mesh } from 'three';

/*
 * Himmel mit Verlauf und ziehenden Wolken: eine Kuppel um die Kamera, ein Zeichenaufruf, keine Textur. Die Farbe am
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
varying vec3 vRichtung;

float zufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1.0, 0.0)), f.x), mix(zufall(i + vec2(0.0, 1.0)), zufall(i + 1.0), f.x), f.y);
}

void main() {
  vec3 v = normalize(vRichtung);
  float hoch = max(v.y, 0.0);
  vec3 oben = uHorizont * mix(vec3(0.42, 0.66, 1.0), vec3(0.55, 0.6, 0.68), uGrau);
  vec3 farbe = mix(uHorizont, oben, min(hoch * 2.2, 1.0));
  if (uWolken > 0.0 && v.y > 0.0) {
    vec2 p = v.xz / (v.y + 0.18) * 1.7 + vec2(uZeit * 0.012, uZeit * 0.005);
    float c = rauschen(p) * 0.55 + rauschen(p * 2.2) * 0.3 + rauschen(p * 4.7) * 0.15;
    float dicht = smoothstep(mix(0.52, 0.3, uGrau), mix(0.74, 0.7, uGrau), c) * smoothstep(0.01, 0.14, v.y) * uWolken;
    float hell = dot(uHorizont, vec3(0.3, 0.6, 0.1));
    vec3 wolke = mix(vec3(hell * 1.35), vec3(hell * (0.45 + 0.6 * rauschen(p * 1.3 + 7.0))), uGrau);
    farbe = mix(farbe, wolke, dicht);
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}
`;

export function Himmel({ lies }: { lies: (stand: HimmelStand) => void }) {
  const stand = useMemo<HimmelStand>(() => ({ horizont: new Color('#cde9fb'), grau: 0, wolken: 1 }), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uHorizont: { value: stand.horizont }, uGrau: { value: 0 }, uWolken: { value: 1 }, uZeit: { value: 0 } },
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
    material.uniforms.uZeit!.value = ruhig ? 0 : clock.elapsedTime;
  });
  return (
    <mesh ref={kuppel} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[60, 16, 8]} />
    </mesh>
  );
}

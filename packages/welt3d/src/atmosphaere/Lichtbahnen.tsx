/*
 * Lichtbahnen im Wald (volle Grafik): schmale, leuchtende Bänder entlang der Sonnenrichtung rund um den Blickpunkt.
 * Ein Zeichenaufruf; die Grafikkarte dreht jedes Band zur Kamera. Die Bänder stehen in der Welt fest.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, ShaderMaterial, Vector3 } from 'three';

const ANZAHL = 26;
const KANTE = 70;

const VERTEX = /* glsl */ `
attribute vec2 saat;
uniform vec3 uFokus;
uniform vec3 uSonne;
varying vec2 vUv;
varying float vSaat;
float wickle(float ort, float mitte) { return mitte + mod(ort - mitte + ${KANTE / 2}.0, ${KANTE}.0) - ${KANTE / 2}.0; }
void main() {
  vec3 fuss = vec3(wickle(saat.x * ${KANTE}.0, uFokus.x), uFokus.y - 1.0, wickle(saat.y * ${KANTE}.0, uFokus.z));
  vec3 seite = normalize(cross(uSonne, cameraPosition - fuss));
  float breit = 0.5 + fract(saat.x * 7.3) * 1.2;
  vec3 p = fuss + uSonne * position.y * 22.0 + seite * position.x * breit;
  vUv = vec2(position.x + 0.5, position.y);
  vSaat = saat.x * 31.0 + saat.y * 17.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uStaerke;
uniform float uZeit;
varying vec2 vUv;
varying float vSaat;
void main() {
  float quer = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float hoch = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
  float atmen = 0.65 + 0.35 * sin(uZeit * 0.35 + vSaat);
  gl_FragColor = vec4(1.0, 0.92, 0.7, quer * quer * hoch * atmen * uStaerke * 0.16);
}
`;

export function Lichtbahnen({ fokus, lies }: { fokus: () => readonly [number, number, number]; lies: (sonne: Vector3) => number }) {
  const geometrie = useMemo(() => {
    const ecken = [-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 0, 0.5, 1, -0.5, 1];
    const position = new Float32Array(ANZAHL * 18);
    const saat = new Float32Array(ANZAHL * 12);
    for (let i = 0; i < ANZAHL; i += 1) {
      for (let e = 0; e < 6; e += 1) {
        position.set([ecken[e * 2]!, ecken[e * 2 + 1]!, 0], i * 18 + e * 3);
        saat.set([(i * 0.618 + 0.13) % 1, (i * 0.414 + 0.71) % 1], i * 12 + e * 2);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('saat', new BufferAttribute(saat, 2));
    return g;
  }, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uFokus: { value: new Vector3() }, uSonne: { value: new Vector3(0, 1, 0) }, uStaerke: { value: 0 }, uZeit: { value: 0 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    material.uniforms.uFokus!.value.set(...fokus());
    material.uniforms.uStaerke!.value = lies(material.uniforms.uSonne!.value);
    material.uniforms.uZeit!.value = clock.elapsedTime;
  });
  return <mesh geometry={geometrie} material={material} frustumCulled={false} />;
}

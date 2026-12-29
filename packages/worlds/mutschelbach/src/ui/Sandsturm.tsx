import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { STURM_X } from '../geo/sandsturm';

/*
 * Der ewige Sandsturm am Ostrand: drei hintereinander stehende Schleier aus ziehendem Sand. Reine Zierde, ohne Kollision
 * (drei Zeichenaufrufe zu je zwei Dreiecken).
 */

const LANG = 6800;
const HOCH = 300;

/** Abstand zur Sturmkante, Deckung und Zuggeschwindigkeit je Schleier. */
const SCHLEIER = [
  { dx: 0, deckung: 0.55, tempo: 0.05, seed: 0 },
  { dx: 45, deckung: 0.75, tempo: 0.033, seed: 3.1 },
  { dx: 110, deckung: 1, tempo: 0.02, seed: 7.7 },
] as const;

function baue(): { gruppe: Group; stoffe: ShaderMaterial[]; geo: PlaneGeometry } {
  const gruppe = new Group();
  const geo = new PlaneGeometry(LANG, HOCH).rotateY(-Math.PI / 2);
  const stoffe = SCHLEIER.map((s) => {
    const stoff = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { uZeit: { value: 0 }, uDeckung: { value: s.deckung }, uTempo: { value: s.tempo }, uSeed: { value: s.seed } },
      vertexShader: `varying vec2 vOrt;
void main() {
  vec4 welt = modelMatrix * vec4(position, 1.0);
  vOrt = vec2(welt.z, welt.y);
  gl_Position = projectionMatrix * viewMatrix * welt;
}`,
      fragmentShader: `uniform float uZeit;
uniform float uDeckung;
uniform float uTempo;
uniform float uSeed;
varying vec2 vOrt;
float zufall(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float rausch(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1.0, 0.0)), f.x), mix(zufall(i + vec2(0.0, 1.0)), zufall(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 p = vec2(vOrt.x / 110.0 + uZeit * uTempo * 6.0 + uSeed, vOrt.y / 46.0 - uZeit * uTempo * 0.8);
  float n = rausch(p) * 0.62 + rausch(p * 2.7) * 0.38;
  // Unten dicht, nach oben zerfasert.
  float hoehe = 1.0 - smoothstep(0.35, 1.0, vOrt.y / ${HOCH.toFixed(1)} + 0.45 * (n - 0.5));
  vec3 farbe = mix(vec3(0.60, 0.44, 0.24), vec3(0.93, 0.78, 0.52), n);
  gl_FragColor = vec4(farbe, hoehe * uDeckung * (0.75 + 0.25 * n));
  #include <colorspace_fragment>
}`,
    });
    const mesh = new Mesh(geo, stoff);
    mesh.position.set(STURM_X + s.dx, HOCH / 2 - 10, 250);
    mesh.renderOrder = 2;
    gruppe.add(mesh);
    return stoff;
  });
  return { gruppe, stoffe, geo };
}

export function Sandsturm() {
  const bild = useMemo(() => (NEUE_LANDSCHAFT ? baue() : null), []);
  useEffect(
    () => () => {
      bild?.geo.dispose();
      bild?.stoffe.forEach((s) => s.dispose());
    },
    [bild],
  );
  useFrame(({ camera }, dt) => {
    if (!bild) return;
    for (const s of bild.stoffe) s.uniforms.uZeit!.value += Math.min(dt, 0.1);
    // Fern vom Ostrand kostet er nichts.
    bild.gruppe.visible = camera.position.x > 1200;
  });
  return bild && <primitive object={bild.gruppe} />;
}

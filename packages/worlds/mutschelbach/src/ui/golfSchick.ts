/*
 * Grafik-Extras des Minigolf-Parks: Lichtnetz (Kaustik) und Glanz auf den Teichen, Schatten und Lichtsaum am Ball,
 * leuchtende Ringe an den Löchern. Rein optisch, ohne Regeln oder Netz. `?golfschick=0` in der Adresse (auch hinter dem
 * `#`) schaltet alles ab; in der Brille und bei „Sparsam“ bleibt es ohnehin schlicht.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, MeshBasicMaterial, type MeshLambertMaterial } from 'three';

export const golfSchickGewuenscht = (adresse: string): boolean => !/[?&]golfschick=0(?![0-9])/.test(adresse);

/** Teich mit wanderndem Lichtnetz, Schaumsaum und streifendem Himmelsglanz; `zeit.value` in Sekunden weiterzählen. */
export function teichStoff(zeit: { value: number }): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: '#2f8fc4', transparent: true, opacity: 0.92 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uZeit = zeit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTeich;\nvarying vec3 vTeichOrt;\nvarying vec2 vTeichMass;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTeich = uv;\nvTeichOrt = (modelMatrix * vec4(position, 1.0)).xyz;\nvTeichMass = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uZeit;
varying vec2 vTeich;
varying vec3 vTeichOrt;
varying vec2 vTeichMass;
float teichNetz(vec2 p, float t) {
  p += 0.75 * vec2(sin(p.y * 1.3 + t), cos(p.x * 1.1 - t * 0.8));
  p += 0.35 * vec2(sin(p.y * 2.1 - t * 1.3), sin(p.x * 1.9 + t));
  return pow(1.0 - min(1.0, abs(sin(p.x) + sin(p.y)) * 0.55), 6.0);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 p = vTeichOrt.xz;
  float px = length(fwidth(p));
  float fein = 1.0 - smoothstep(0.03, 0.12, px);
  vec2 rand = min(vTeich, 1.0 - vTeich) * vTeichMass;
  float tief = smoothstep(0.0, 0.45, min(rand.x, rand.y));
  diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.7, 1.45, 1.2), diffuseColor.rgb * vec3(0.55, 0.7, 0.85), tief);
  float licht = teichNetz(p * 7.0, uZeit * 1.1) * 0.55 + teichNetz(p.yx * 4.3 + 3.0, -uZeit * 0.7) * 0.35;
  diffuseColor.rgb += vec3(0.45, 0.75, 0.8) * licht * fein;
  vec3 blick = normalize(cameraPosition - vTeichOrt);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.78, 0.92), pow(1.0 - clamp(blick.y, 0.0, 1.0), 4.0) * 0.6);
  float saum = 1.0 - smoothstep(0.035, 0.035 + max(px, 0.02), min(rand.x, rand.y) + 0.012 * sin((p.x + p.y) * 14.0 + uZeit * 2.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.95, 1.0), saum * 0.8);
}`,
      );
  };
  m.customProgramCacheKey = () => 'golf-teich';
  return m;
}

/** Heller Saum am streifenden Rand des Balls, in seiner Farbe aufgehellt. */
export function mitSaum(m: MeshLambertMaterial): MeshLambertMaterial {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{
  float saum = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
  totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(0.75, 0.9, 1.0), 0.7) * saum * 0.85;
}`,
    );
  };
  m.customProgramCacheKey = () => 'golf-ball-saum';
  return m;
}

const SEGMENTE = 32;

/** Flaches Netz aus Kreisringen mit Deckkraft je Ring: `ringe` als [Radius, Höhe, Deckkraft]. */
function ringNetz(ringe: readonly (readonly [number, number, number])[]): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  for (const [r, h, a] of ringe) {
    for (let i = 0; i <= SEGMENTE; i += 1) {
      const w = (i / SEGMENTE) * Math.PI * 2;
      pos.push(Math.cos(w) * r, h, Math.sin(w) * r);
      farbe.push(1, 1, 1, a);
    }
  }
  const reihe = SEGMENTE + 1;
  for (let k = 0; k < ringe.length - 1; k += 1) {
    for (let i = 0; i < SEGMENTE; i += 1) {
      const p = k * reihe + i;
      index.push(p, p + reihe, p + 1, p + 1, p + reihe, p + reihe + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 4));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

/** Weicher Kontaktschatten, Radius 1. */
export function schattenNetz(): { geo: BufferGeometry; mat: MeshBasicMaterial } {
  return {
    geo: ringNetz([
      [0.001, 0, 0.55],
      [0.55, 0, 0.45],
      [1, 0, 0],
    ]),
    mat: new MeshBasicMaterial({ color: new Color('#04140a'), vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }),
  };
}

/** Leuchtring ums Loch mit zartem Schein nach oben, Radius 1 = Lochrand; die Instanzfarbe regelt die Stärke. */
export function lochNetz(): { geo: BufferGeometry; mat: MeshBasicMaterial } {
  const geo = ringNetz([
    [1.05, 0.004, 0],
    [1.3, 0.006, 1],
    [1.55, 0.006, 0.9],
    [2.4, 0.004, 0],
  ]);
  const saeule = ringNetz([
    [1.3, 0, 0.5],
    [1.15, 2.2, 0.2],
    [0.9, 6, 0],
  ]);
  const alles = new BufferGeometry();
  const n = geo.getAttribute('position').count;
  for (const [name, breite] of [
    ['position', 3],
    ['color', 4],
  ] as const) {
    const a = geo.getAttribute(name).array as Float32Array;
    const b = saeule.getAttribute(name).array as Float32Array;
    const zusammen = new Float32Array(a.length + b.length);
    zusammen.set(a);
    zusammen.set(b, a.length);
    alles.setAttribute(name, new BufferAttribute(zusammen, breite));
  }
  alles.setIndex([...(geo.getIndex()!.array as Uint16Array), ...Array.from(saeule.getIndex()!.array as Uint16Array, (i) => i + n)]);
  alles.computeBoundingSphere();
  geo.dispose();
  saeule.dispose();
  const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  mat.userData.glut = 1.8;
  return { geo: alles, mat };
}

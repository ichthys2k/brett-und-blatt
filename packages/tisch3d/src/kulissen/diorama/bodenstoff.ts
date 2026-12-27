/*
 * Stoff des Kulissenbodens: scharfe Farbkarte (`bodenbild.ts`) und, auf Rechnern, die gemeinsame Kachel der 3D-Welten mit
 * Halmen auf Grün, Körnern und Windrippeln auf Sand und Schnee und Kieseln auf Erde. Kein zusätzlicher Zeichenaufruf.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three';
import { fingerGeraet, type Bodenkachel } from '../bausteine/bodenkachel';
import { KARTE_HALB, bodenBild } from './bodenbild';
import type { KulisseDoc } from './doc';

const DETAIL = /* glsl */ `
  vec4 fein = kachelFein(vOrt.xz);
  vec4 grob = kachelGrob(vOrt.xz);
  float gruen = step(c.r * 1.08, c.g) * step(c.b * 1.15, c.g);
  float hell = step(0.3, dot(c, vec3(0.3, 0.6, 0.1)));
  float halme = (fein.r - 0.5) * 0.85 + (grob.r - 0.5) * 0.22;
  float korn = (fein.b - 0.5) * 0.65 + (grob.b - 0.5) * 0.3 + (fein.g - 0.5) * 0.24;
  float kiesel = (fein.g - 0.5) * 0.55 + (grob.g - 0.5) * 0.2;
  c *= 1.0 + mix(mix(kiesel, korn, hell), halme, gruen) + (grob.a - 0.5) * 0.16;`;

export function kulissenKarte(doc: KulisseDoc): DataTexture {
  const seite = fingerGeraet() ? 512 : 1024;
  const karte = new DataTexture(bodenBild(doc, seite), seite, seite, RGBAFormat, UnsignedByteType);
  karte.colorSpace = SRGBColorSpace;
  karte.magFilter = LinearFilter;
  karte.minFilter = LinearMipmapLinearFilter;
  karte.generateMipmaps = true;
  karte.anisotropy = 8;
  karte.needsUpdate = true;
  return karte;
}

/** `karte` ist ein veränderlicher Halter, damit eine neue Karte (Kulissenmodus) ohne neuen Shader gilt. */
export function kulissenStoff(karte: { value: DataTexture | null }, kachel: Bodenkachel | null): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uKarte = karte;
    if (kachel) shader.uniforms.uKachel = { value: kachel.textur() };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vOrt;\nuniform sampler2D uKarte;\n${kachel?.glsl ?? ''}`)
      .replace(
        '#include <color_fragment>',
        `{
  float rand = smoothstep(${(KARTE_HALB - 4).toFixed(1)}, ${KARTE_HALB.toFixed(1)}, max(abs(vOrt.x), abs(vOrt.z)));
  vec3 c = mix(texture2D(uKarte, vOrt.xz / ${(KARTE_HALB * 2).toFixed(1)} + 0.5).rgb, vColor.rgb, rand);${kachel ? DETAIL : ''}
  diffuseColor.rgb *= c;
}`,
      );
  };
  material.customProgramCacheKey = () => `kulisse-boden${kachel ? '-detail' : ''}`;
  return material;
}

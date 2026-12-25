/*
 * Bausteine für scharfe Böden: Shader-Stücke zum Einbauen in eigene Stoffe und drei fertige Stoffe. Alles kostet nur ein paar
 * Zugriffe auf die gemeinsame Kachel, keinen Zeichenaufruf und kein Dreieck. Die Lage kommt aus dem Netz statt aus der Welt,
 * damit sie auch im verkleinerten VR-Diorama stimmt.
 */
import { Color, MeshLambertMaterial, type Material } from 'three';
import { KACHEL_M, bodenKachel } from './kachel';

/** Kante mit der Breite eines Bildpunkts: scharf, aber ohne Treppen. */
export const KANTE_GLSL = /* glsl */ `// Kante mit der Breite eines Bildpunkts: scharf, aber ohne Treppen.
float kante(float d) { float w = max(fwidth(d), 0.012); return smoothstep(-w, w, d); }
`;

/**
 * Zugriffe auf die Kachel (R Halme, G Kiesel, B Sand bzw. Schnee, A Rauschen; Mittelwert 0,5). `kachelGrob` ist gedreht und
 * größer: Sie bricht die Wiederholung und macht Flecken; `kachelWeit` gibt großen Karten Abwechslung bis zum Horizont.
 */
export const BODEN_KACHEL_GLSL = /* glsl */ `uniform sampler2D uKachel;
vec4 kachelFein(vec2 p) { return texture2D(uKachel, p / ${KACHEL_M.toFixed(1)}); }
vec4 kachelGrob(vec2 p) { return texture2D(uKachel, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 23.0); }
vec4 kachelWeit(vec2 p) { return texture2D(uKachel, vec2(p.x * 0.28 + p.y * 0.96, p.y * 0.28 - p.x * 0.96) / 170.0); }
${KANTE_GLSL}`;

/** Halme auf grünen, Kiesel auf grauen, Körner auf übrigen Oberseiten; Seitenwände bleiben glatt. */
const OBERSEITEN = /* glsl */ `#include <color_fragment>
{
  vec3 c = diffuseColor.rgb;
  vec4 fein = kachelFein(vBodenOrt.xz);
  vec4 grob = kachelGrob(vBodenOrt.xz);
  float gruen = step(c.r * 1.08, c.g) * step(c.b * 1.15, c.g);
  float grau = (1.0 - gruen) * step(max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)), 0.12);
  float korn = (fein.b - 0.5) * 0.36 + (fein.g - 0.5) * 0.3;
  float struktur = mix(mix(korn, (fein.g - 0.5) * 0.4, grau), (fein.r - 0.5) * 0.95 + (grob.r - 0.5) * 0.22, gruen);
  diffuseColor.rgb *= 1.0 + (struktur + (grob.a - 0.5) * 0.3) * step(0.8, vBodenNormale.y);
}`;

/** Gibt den Oberseiten eines einfarbigen Bauklotz-Bodens Struktur. */
export function mitBodenKachel<M extends Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uKachel = { value: bodenKachel() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodenOrt;\nvarying vec3 vBodenNormale;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodenOrt = position;\nvBodenNormale = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBodenOrt;\nvarying vec3 vBodenNormale;\n${BODEN_KACHEL_GLSL}`)
      .replace('#include <color_fragment>', OBERSEITEN);
  };
  material.customProgramCacheKey = () => 'boden-kachel';
  material.needsUpdate = true;
  return material;
}

export interface LandToene {
  /** Höhe (m im Netz), ab der gezählt wird: der Wasserspiegel bzw. der ebene Boden. */
  basis: number;
  wiese: string;
  hoch: string;
  /** So hoch über der Basis ist die Wiese ganz im Ton `hoch`. */
  hochAb: number;
  /** Mit Wasser: Seegrund, Sand und die Höhe, bis zu der er reicht. */
  ufer?: { grund: string; sand: string; bis: number };
  /** Fels und darüber Schnee ab diesen Höhen. */
  berg?: { fels: string; schnee: string; felsAb: number; schneeAb: number };
  /** Verschneite Wiese: Körner statt Halme. */
  verschneit?: boolean;
}

const LAND = /* glsl */ `#include <color_fragment>
{
  vec4 fein = kachelFein(vOrt.xz);
  vec4 grob = kachelGrob(vOrt.xz);
  float franse = fein.a - 0.5;
  float flecken = grob.a - 0.5;
  float hoch = vOrt.y - uBasis;
  vec3 wiese = mix(uWiese, uHoch, clamp(hoch / uHochAb + flecken * 0.7, 0.0, 1.0));
  wiese *= 1.0 + mix((fein.r - 0.5) * 0.95 + (grob.r - 0.5) * 0.3, (fein.b - 0.5) * 0.6, uVerschneit) + flecken * 0.2;
  vec3 c = wiese;
  #ifdef BODEN_BERG
    vec3 stein = uFels * (1.0 + (fein.g - 0.5) * 0.8 + (grob.g - 0.5) * 0.7 + flecken * 0.4);
    c = mix(c, stein, kante(hoch - uFelsAb + flecken * 9.0 + franse * 2.0));
    c = mix(c, uSchnee * (1.0 + (fein.b - 0.5) * 0.3), kante(hoch - uSchneeAb + flecken * 11.0 + franse * 2.5));
  #endif
  #ifdef BODEN_UFER
    // Bewachsene Kante, nasser Streifen am Wasser, Kiesgrund darunter.
    float rand = hoch - uSandBis + flecken * 0.9 + franse * 0.5;
    vec3 sand = uSand * (1.0 + (fein.b - 0.5) * 0.42 + (fein.g - 0.5) * 0.3 + flecken * 0.16);
    sand *= mix(0.74, 1.0, smoothstep(0.16, 0.24, hoch + franse * 0.14));
    c = mix(sand * (1.0 - 0.2 * smoothstep(-0.3, -0.04, rand)), c, kante(rand));
    c = mix(uGrund * (0.9 + (fein.g - 0.5) * 0.9), c, kante(hoch));
  #endif
  diffuseColor.rgb = c;
}`;

/** Landschaft, deren Bodenart aus der Höhe folgt: Seegrund, Sand, Wiese, Fels und Schnee mit scharfen, ausgefransten Grenzen. */
export function landStoff(t: LandToene): MeshLambertMaterial {
  const farbe = (c: string) => ({ value: new Color(c) });
  const uniforms: Record<string, { value: unknown }> = {
    uKachel: { value: bodenKachel() },
    uBasis: { value: t.basis },
    uWiese: farbe(t.wiese),
    uHoch: farbe(t.hoch),
    uHochAb: { value: t.hochAb },
    uVerschneit: { value: t.verschneit ? 1 : 0 },
  };
  let kopf = 'varying vec3 vOrt;\nuniform float uBasis;\nuniform vec3 uWiese;\nuniform vec3 uHoch;\nuniform float uHochAb;\nuniform float uVerschneit;\n';
  if (t.ufer) {
    Object.assign(uniforms, { uGrund: farbe(t.ufer.grund), uSand: farbe(t.ufer.sand), uSandBis: { value: t.ufer.bis } });
    kopf += '#define BODEN_UFER\nuniform vec3 uGrund;\nuniform vec3 uSand;\nuniform float uSandBis;\n';
  }
  if (t.berg) {
    Object.assign(uniforms, { uFels: farbe(t.berg.fels), uSchnee: farbe(t.berg.schnee), uFelsAb: { value: t.berg.felsAb }, uSchneeAb: { value: t.berg.schneeAb } });
    kopf += '#define BODEN_BERG\nuniform vec3 uFels;\nuniform vec3 uSchnee;\nuniform float uFelsAb;\nuniform float uSchneeAb;\n';
  }
  const material = new MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${kopf}${BODEN_KACHEL_GLSL}`).replace('#include <color_fragment>', LAND);
  };
  material.customProgramCacheKey = () => `boden-land${t.ufer ? '-ufer' : ''}${t.berg ? '-berg' : ''}`;
  return material;
}

const WASSER = /* glsl */ `#include <color_fragment>
{
  vec2 zug = vec2(uZeit * 0.035, uZeit * 0.021);
  float welle = texture2D(uKachel, vOrt / 7.0 + zug).a - texture2D(uKachel, vec2(vOrt.y, -vOrt.x) / 5.2 - zug).a;
  // Lichtlinien, wo sich beide Wellenlagen treffen; in der Ferne blenden sie aus.
  float fern = 1.0 - smoothstep(25.0, 60.0, vViewPosition.z);
  diffuseColor.rgb *= 1.0 + welle * 0.45;
  diffuseColor.rgb += (1.0 - smoothstep(0.012, 0.03, abs(welle))) * 0.12 * fern;
}`;

/** Wasserfläche (liegende `PlaneGeometry`) mit ziehenden Wellen; `zeit.value` in Sekunden weiterzählen. */
export function wasserStoff(color: string, opacity: number, zeit: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uKachel: { value: bodenKachel() }, uZeit: zeit });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = vec2(position.x, -position.y);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOrt;\nuniform sampler2D uKachel;\nuniform float uZeit;').replace('#include <color_fragment>', WASSER);
  };
  material.customProgramCacheKey = () => 'boden-wasser';
  return material;
}

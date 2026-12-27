/*
 * Schnee-Baustein für eigene Stoffe (`onBeforeCompile`), geteilt von der Schlittenbahn und Schneeball Royale: Rauschen aus
 * der Lage, das unter Bildpunktgröße ausblendet (kein Flimmern), Glitzerkristalle und eine aus der Höhe verbogene Normale.
 * Ohne Bilddateien und ohne zusätzliche Zeichenaufrufe.
 */

/** `sHash`, `sRausch`, `sDa`, `sFunkeln` und `sBuckel`; nur für den Fragment-Shader (nutzt `dFdx`). */
export const GLSL_SCHNEE = /* glsl */ `
float sHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float sRausch(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/* 1 = Muster gut sichtbar, 0 = feiner als ein Bildpunkt. */
float sDa(float fuss, float frequenz) {
  return 1.0 - smoothstep(0.3, 0.8, fuss * frequenz);
}
/* Eine Lage Glitzern: einzelne Kristalle, die je nach Blickwinkel (auge) aufblitzen. lage in Metern, fuss = Meter je Bildpunkt. */
float sFunkeln(vec2 lage, float dichte, float versatz, vec3 auge, float fuss) {
  vec2 p = lage * dichte;
  vec2 zelle = floor(p);
  float h = sHash(zelle + versatz);
  vec2 ort = vec2(sHash(zelle + 11.0), sHash(zelle + 23.0)) * 0.5 + 0.25;
  float punkt = 1.0 - smoothstep(0.08, 0.24, length(fract(p) - ort));
  float blitz = smoothstep(0.55, 0.95, fract(h * 31.0 + dot(auge, vec3(5.0, 9.0, 7.0))));
  return step(0.9, h) * punkt * blitz * (1.0 - smoothstep(0.45, 1.1, fuss * dichte * 0.6));
}
/* Normale n (Kamerasicht, Ort ansicht = -vViewPosition) nach der Höhe in Metern verbogen. */
vec3 sBuckel(vec3 n, vec3 ansicht, float hoehe) {
  vec3 sx = dFdx(ansicht), sy = dFdy(ansicht);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(hoehe) * r1 + dFdy(hoehe) * r2);
  return normalize(abs(det) * n - grad);
}
`;

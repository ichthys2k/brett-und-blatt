/*
 * Ziehende Wellen aus dem Rauschen einer nahtlosen Kachel (Alphakanal, etwa `bodenKachel()`): zwei gegeneinander
 * laufende Lagen ergeben Höhe und bewegte Normale. Sechs Texturzugriffe, keine eigene Datei.
 */

/**
 * `stWellen(kachel, ort, zeit, steil)`: `ort` in Metern (Welt x/z). Ergebnis: xyz = Normale in Weltkoordinaten,
 * w = Höhe um 0 (etwa −0,4…0,4).
 */
export const GLSL_WELLEN = /* glsl */ `
vec4 stWellen(sampler2D kachel, vec2 ort, float zeit, float steil) {
  const float E = 0.025;
  vec2 zug = vec2(zeit * 0.034, zeit * 0.022);
  vec2 a = ort / 21.0 + zug;
  vec2 b = vec2(ort.y, -ort.x) / 12.5 - zug * 1.3;
  float a0 = texture2D(kachel, a).a;
  float b0 = texture2D(kachel, b).a;
  vec2 da = vec2(texture2D(kachel, a + vec2(E, 0.0)).a, texture2D(kachel, a + vec2(0.0, E)).a) - a0;
  vec2 db = vec2(texture2D(kachel, b + vec2(E, 0.0)).a, texture2D(kachel, b + vec2(0.0, E)).a) - b0;
  /* Die zweite Lage ist um 90 Grad gedreht, ihre Steigung also zurückzudrehen. */
  vec2 steigung = (da + vec2(-db.y, db.x)) * steil;
  return vec4(normalize(vec3(-steigung.x, 1.0, -steigung.y)), a0 + b0 - 1.0);
}
`;

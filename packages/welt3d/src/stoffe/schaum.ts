/*
 * Schaum am Ufer aus dem Abstand je Ecke (Attribut, in Metern): keine Tiefentextur, kein zweites Bild.
 */

/**
 * `stSchaum(ufer, rauschen, zeit)`: `rauschen` um 0. x = weißer Schaum (Saum am Ufer und eine atmende, unterbrochene
 * Linie davor), y = dunkle Tuschelinie am Saum, passend zu den Umrissen der Welt. Beides 0…1.
 */
export const GLSL_SCHAUM = /* glsl */ `
vec2 stSchaum(float ufer, float rauschen, float zeit) {
  float d = ufer + rauschen * 1.4;
  float w = clamp(fwidth(d), 0.02, 0.5);
  float saum = 1.0 - smoothstep(0.85 - w, 0.85 + w, d);
  float tusche = (1.0 - smoothstep(1.2 - w, 1.2 + w, d)) * (1.0 - saum);
  float lage = 2.4 + sin(zeit * 0.9) * 0.35;
  float linie = (1.0 - smoothstep(0.14, 0.14 + w, abs(d - lage))) * smoothstep(-0.08, 0.04, rauschen);
  return vec2(max(saum, linie * 0.75), tusche);
}
`;

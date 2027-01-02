/*
 * Schaum am Ufer aus dem Abstand je Ecke (Attribut, in Metern): keine Tiefentextur, kein zweites Bild.
 */

/**
 * `stSchaum(ufer, rauschen, zeit)`: `rauschen` um 0. Weißer Schaum (Saum am Ufer und eine atmende, unterbrochene
 * Linie davor), 0…1. Keine dunkle Linie am Saum.
 */
export const GLSL_SCHAUM = /* glsl */ `
float stSchaum(float ufer, float rauschen, float zeit) {
  float d = ufer + rauschen * 1.4;
  float w = clamp(fwidth(d), 0.02, 0.5);
  float saum = 1.0 - smoothstep(0.85 - w, 0.85 + w, d);
  float lage = 2.4 + sin(zeit * 0.9) * 0.35;
  float linie = (1.0 - smoothstep(0.14, 0.14 + w, abs(d - lage))) * smoothstep(-0.08, 0.04, rauschen);
  return max(saum, linie * 0.75);
}
`;

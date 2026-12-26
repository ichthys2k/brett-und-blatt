/*
 * PowerVR-Grafik (Pixel 10): Beim Zeichnen mit Schattenkarte stürzt der Grafikprozess des Browsers ab (three.js #34311).
 * Die 3D-Ansicht bleibt weiß, und nach ein paar Abstürzen sperrt der Browser WebGL für die ganze Seite, bis er neu startet.
 * Dort wird deshalb ohne Schatten gezeichnet.
 */

export const istPowerVr = (renderer: string): boolean => /powervr/i.test(renderer);

let geprueft: boolean | null = null;

/** Verträgt die Grafik dieses Geräts Schattenkarten? Die Probe gibt ihren WebGL-Kontext sofort wieder frei. */
export function schattenVertraeglich(): boolean {
  if (geprueft !== null) return geprueft;
  try {
    const gl = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('webgl2');
    // Ohne Kontext nichts merken: Er kann nur gerade gesperrt sein.
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return (geprueft = !istPowerVr(renderer));
  } catch {
    return true;
  }
}

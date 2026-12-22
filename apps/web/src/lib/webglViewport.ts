/*
 * Zeichenfläche passend halten (22.12.2026): Kann der Browser den Grafikspeicher für eine 3D-Fläche nicht in voller Größe anlegen
 * (sehr hohe Auflösung, knapper Speicher), macht er den Puffer still kleiner als die Leinwand (`drawingBufferWidth < canvas.width`).
 * three.js rechnet weiter mit der vollen Größe, dann ist nur der linke untere Ausschnitt des Bildes zu sehen. Hier werden Viewport
 * und Scissor beim Zeichnen auf den Bildschirm in demselben Verhältnis verkleinert. Das gilt für alle 3D-Ansichten der Web-App, ohne
 * dass jede einzelne etwas tun muss. Eigene Framebuffer (Schatten, Renderziele, VR-Brille) bleiben unberührt.
 */

interface ZeichenKontext {
  canvas: { width: number; height: number };
  drawingBufferWidth: number;
  drawingBufferHeight: number;
  FRAMEBUFFER_BINDING: number;
  getParameter(name: number): unknown;
  viewport(x: number, y: number, width: number, height: number): void;
  scissor(x: number, y: number, width: number, height: number): void;
}

const erledigt = new WeakSet<object>();

/** Rechteck an den wirklich vorhandenen Puffer anpassen; unverändert, solange Puffer und Leinwand gleich groß sind. */
function angepasst(gl: ZeichenKontext, x: number, y: number, width: number, height: number): [number, number, number, number] {
  const { width: w, height: h } = gl.canvas;
  const bw = gl.drawingBufferWidth;
  const bh = gl.drawingBufferHeight;
  // Ein Bildpunkt Abweichung ist Rundung.
  if (!(bw > 0 && bh > 0) || (w - bw <= 1 && h - bh <= 1) || gl.getParameter(gl.FRAMEBUFFER_BINDING)) return [x, y, width, height];
  const sx = bw / w;
  const sy = bh / h;
  return [Math.round(x * sx), Math.round(y * sy), Math.round(width * sx), Math.round(height * sy)];
}

/** Einmal beim Start aufrufen; `klassen` nur für Tests. */
export function zeichenflaechePassendHalten(klassen: readonly unknown[] = [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext]): void {
  for (const klasse of klassen) {
    const proto = (klasse as { prototype?: ZeichenKontext } | undefined)?.prototype;
    if (!proto || erledigt.has(proto)) continue;
    erledigt.add(proto);
    for (const name of ['viewport', 'scissor'] as const) {
      const original = proto[name];
      proto[name] = function (this: ZeichenKontext, x: number, y: number, width: number, height: number) {
        original.call(this, ...angepasst(this, x, y, width, height));
      };
    }
  }
}

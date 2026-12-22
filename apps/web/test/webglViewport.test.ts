import { describe, expect, it } from 'vitest';
import { zeichenflaechePassendHalten } from '../src/lib/webglViewport';

function kontext(puffer: [number, number], rahmen: object | null = null) {
  const aufrufe: number[][] = [];
  class Gl {
    canvas = { width: 2000, height: 1000 };
    drawingBufferWidth = puffer[0];
    drawingBufferHeight = puffer[1];
    FRAMEBUFFER_BINDING = 1;
    getParameter() {
      return rahmen;
    }
    viewport(x: number, y: number, w: number, h: number) {
      aufrufe.push([x, y, w, h]);
    }
    scissor(x: number, y: number, w: number, h: number) {
      aufrufe.push([x, y, w, h]);
    }
  }
  zeichenflaechePassendHalten([Gl]);
  return { gl: new Gl(), aufrufe };
}

describe('zeichenflaechePassendHalten', () => {
  it('lässt alles, wie es ist, solange der Puffer zur Leinwand passt', () => {
    const { gl, aufrufe } = kontext([2000, 999]);
    gl.viewport(0, 0, 2000, 1000);
    expect(aufrufe).toEqual([[0, 0, 2000, 1000]]);
  });

  it('verkleinert Viewport und Scissor mit dem verkleinerten Puffer', () => {
    const { gl, aufrufe } = kontext([1000, 500]);
    gl.viewport(0, 0, 2000, 1000);
    gl.scissor(200, 100, 400, 300);
    expect(aufrufe).toEqual([
      [0, 0, 1000, 500],
      [100, 50, 200, 150],
    ]);
  });

  it('rührt eigene Framebuffer nicht an', () => {
    const { gl, aufrufe } = kontext([1000, 500], {});
    gl.viewport(0, 0, 4096, 4096);
    expect(aufrufe).toEqual([[0, 0, 4096, 4096]]);
  });
});

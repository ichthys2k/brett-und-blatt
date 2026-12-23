/** Rechnet eine Verschiebung in Bildschirm-Pixeln in die Einheiten eines SVG-Elements um (auch wenn es gedreht ist). */
export function svgDelta(element: SVGGraphicsElement | null, delta: { x: number; y: number }): { x: number; y: number } {
  const matrix = element?.getScreenCTM?.()?.inverse();
  if (!matrix) return { x: 0, y: 0 };
  return { x: matrix.a * delta.x + matrix.c * delta.y, y: matrix.b * delta.x + matrix.d * delta.y };
}

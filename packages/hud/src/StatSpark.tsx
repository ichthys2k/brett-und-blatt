/*
 * Kurve für Zahlen (Strategie-UI S6 #2132): zeichnet die letzten Werte als Linie mit betontem Endpunkt. Der Wert und sein
 * Name stehen im `aria-label`; die Kurve selbst ist Beigabe (`role="img"`).
 */
export interface StatSparkProps {
  label: string;
  values: readonly number[];
  width?: number;
  height?: number;
  /** Mindestens so hoch reicht die Achse, damit kleine Werte nicht am oberen Rand kleben. */
  ceiling?: number;
}

export function sparkPoints(values: readonly number[], w: number, h: number, pad = 4, ceiling = 1): { x: number; y: number }[] {
  if (values.length < 2) return [];
  const max = Math.max(1, ceiling, ...values);
  return values.map((v, i) => ({ x: pad + (i / (values.length - 1)) * (w - 2 * pad), y: h - pad - (Math.max(0, v) / max) * (h - 2 * pad) }));
}

export function StatSpark({ label, values, width = 150, height = 40, ceiling = 1 }: StatSparkProps) {
  const pts = sparkPoints(values, width, height, 4, ceiling);
  const last = values[values.length - 1];
  return (
    <svg className="hud-spark" role="img" aria-label={`${label}: ${last === undefined ? 'noch kein Wert' : Math.round(last)}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} data-hud-spark="">
      {pts.length > 1 && <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
      {pts.length > 1 && <circle cx={pts[pts.length - 1]!.x} cy={pts[pts.length - 1]!.y} r="3.5" className="hud-spark-end" />}
    </svg>
  );
}

import { compilePlot, niceStep, PLOT_PARAMS, plotPath, type PlotFunction, type PlotParams } from '@brett-und-blatt/engine';
import { KnsButton, KnsChoiceRow, KnsField, KnsTextRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { PLOT_RANGES } from './toolInput';

/*
 * Funktionsplotter (#2247): bis zu drei Terme mit den Parametern a, b, c als Schieberegler. Eigenes SVG, keine Bibliothek; der Term wird
 * mit dem Ausdrucksleser der Aufgabenvorlagen gelesen (kein `eval`).
 */

const WIDTH = 1000;
const HEIGHT = 700;
/** Farbe und Strichart je Term, damit sich die Kurven auch ohne Farbe unterscheiden lassen. */
const STYLES = [
  { color: '#2563eb', dash: '' },
  { color: '#ea580c', dash: '22 10' },
  { color: '#16a34a', dash: '6 8' },
];
const NAMES = ['f', 'g', 'h'];
const de = (x: number) => String(Math.round(x * 100) / 100).replace('-', '−').replace('.', ',');

function compile(term: string): { f: PlotFunction | null; problem: string | null } {
  if (!term.trim()) return { f: null, problem: null };
  try {
    return { f: compilePlot(term), problem: null };
  } catch (error) {
    return { f: null, problem: error instanceof Error ? error.message : 'Das ist kein gültiger Term.' };
  }
}

export function Plotter({ initialTerms = ['a·x² + b·x + c', '', ''], initialRange = '5' }: { initialTerms?: string[]; initialRange?: string } = {}) {
  const [terms, setTerms] = useState(initialTerms);
  const [params, setParams] = useState<PlotParams>({ a: 1, b: 0, c: 0 });
  const [range, setRange] = useState(PLOT_RANGES.some((r) => r.value === initialRange) ? initialRange : '5');
  const compiled = useMemo(() => terms.map(compile), [terms]);
  const used = PLOT_PARAMS.filter((p) => compiled.some((c) => c.f?.params.includes(p)));
  const xMax = Number(range);
  const yMax = (xMax * HEIGHT) / WIDTH;
  const view = { xMin: -xMax, xMax, yMin: -yMax, yMax };
  const step = niceStep(2 * xMax);
  const sx = (x: number) => ((x + xMax) / (2 * xMax)) * WIDTH;
  const sy = (y: number) => ((yMax - y) / (2 * yMax)) * HEIGHT;
  const ticks = (max: number) => {
    const n = Math.floor(max / step);
    return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * step);
  };
  const label = terms.map((t, i) => (compiled[i]!.f ? `${NAMES[i]}(x) = ${t.replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=/i, '').trim()}` : null));

  return (
    <div className="kns-vf-plot">
      <figure>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Koordinatensystem. ${label.filter(Boolean).join(', ') || 'Noch kein Graph.'}`}>
          <g className="kns-vf-grid">
            {ticks(xMax).map((x) => (
              <line key={`x${x}`} x1={sx(x)} x2={sx(x)} y1={0} y2={HEIGHT} />
            ))}
            {ticks(yMax).map((y) => (
              <line key={`y${y}`} x1={0} x2={WIDTH} y1={sy(y)} y2={sy(y)} />
            ))}
          </g>
          <g className="kns-vf-axes">
            <line x1={0} x2={WIDTH} y1={sy(0)} y2={sy(0)} />
            <line x1={sx(0)} x2={sx(0)} y1={0} y2={HEIGHT} />
          </g>
          <g className="kns-vf-labels">
            {ticks(xMax)
              .filter((x) => x !== 0 && Math.abs(x) < xMax)
              .map((x) => (
                <text key={`x${x}`} x={sx(x)} y={sy(0) + 30} textAnchor="middle">
                  {de(x)}
                </text>
              ))}
            {ticks(yMax)
              .filter((y) => y !== 0 && Math.abs(y) < yMax)
              .map((y) => (
                <text key={`y${y}`} x={sx(0) - 10} y={sy(y) + 9} textAnchor="end">
                  {de(y)}
                </text>
              ))}
            <text x={WIDTH - 12} y={sy(0) - 14} textAnchor="end">
              x
            </text>
            <text x={sx(0) + 14} y={26}>
              y
            </text>
          </g>
          {compiled.map(({ f }, i) => f && <path key={i} d={plotPath(f, params, view, WIDTH, HEIGHT)} fill="none" stroke={STYLES[i]!.color} strokeWidth={6} strokeDasharray={STYLES[i]!.dash} />)}
        </svg>
        <figcaption>
          {label.map(
            (text, i) =>
              text && (
                <span key={i}>
                  <svg viewBox="0 0 60 10" width="2.5em" height="0.5em" aria-hidden="true">
                    <line x1={0} x2={60} y1={5} y2={5} stroke={STYLES[i]!.color} strokeWidth={6} strokeDasharray={STYLES[i]!.dash} />
                  </svg>{' '}
                  {text}
                </span>
              ),
          )}
        </figcaption>
      </figure>
      <div className="kns-vf-controls">
        {used.map((p) => (
          <KnsField key={p} label={`${p} = ${de(params[p])}`}>
            <input type="range" className="kns-vf-slider" min={-5} max={5} step={0.25} value={params[p]} aria-valuetext={de(params[p])} onChange={(event) => setParams({ ...params, [p]: Number(event.target.value) })} />
          </KnsField>
        ))}
        {used.length > 0 && (
          <KnsButton variant="quiet" onClick={() => setParams({ a: 1, b: 0, c: 0 })}>
            ↺ a = 1, b = 0, c = 0
          </KnsButton>
        )}
        {terms.map((term, i) => (
          <KnsTextRow
            key={i}
            label={`Term ${NAMES[i]}(x)`}
            hint={compiled[i]!.problem ?? (i === 0 ? 'z. B. 2x + 1, a(x − b)² + c, 1/x, sin(x), √x' : undefined)}
            value={term}
            maxLength={120}
            onChange={(value) => setTerms(terms.map((t, j) => (j === i ? value : t)))}
          />
        ))}
        <KnsChoiceRow label="Ausschnitt" value={range} choices={PLOT_RANGES} onChange={setRange} mode="dialog" />
      </div>
    </div>
  );
}

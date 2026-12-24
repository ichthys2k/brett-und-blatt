import { answerToolError, compilePlot, SUBTRACTION_METHOD_LABELS, SUBTRACTION_METHODS, writtenToolCode, type PlanTool, type PlanToolInput, type SubtractionMethod, type WrittenOp } from '@brett-und-blatt/engine';
import { KnsChoiceRow, KnsTextRow } from '@brett-und-blatt/ui';

/*
 * Werkzeuge fürs Vorführen (#2247) und ihre Eingaben: gemeinsam für „Vorführen“ und den Stundenplaner.
 */

export type Tool = PlanTool;

export const TOOLS: readonly { value: Tool; label: string }[] = [
  { value: 'plot', label: 'Funktionsplotter' },
  { value: 'schriftlich', label: 'Schriftlich rechnen' },
  { value: 'malkreuz', label: 'Malkreuz' },
  { value: 'waage', label: 'Waage (Gleichungen)' },
  { value: 'stellenwert', label: 'Stellenwerttafel' },
  { value: 'zahlenstrahl', label: 'Zahlenstrahl' },
];

const OPS: readonly { value: WrittenOp; label: string; sign: string }[] = [
  { value: 'add', label: 'Plus', sign: '+' },
  { value: 'sub', label: 'Minus', sign: '−' },
  { value: 'mul', label: 'Mal', sign: '·' },
  { value: 'div', label: 'Geteilt', sign: ':' },
];

export interface Fields {
  op: WrittenOp;
  method: SubtractionMethod;
  first: string;
  second: string;
  cross1: string;
  cross2: string;
  scale: [string, string, string, string];
  place: string;
  from: string;
  to: string;
  step: string;
  number: string;
  terms: string[];
  range: string;
}

export const START: Fields = { op: 'sub', method: 'abziehen-entbuendeln', first: '532', second: '278', cross1: '23', cross2: '14', scale: ['3', '2', '1', '10'], place: '347', from: '0', to: '100', step: '10', number: '70', terms: ['a·x² + b·x + c', '', ''], range: '5' };

const clean = (value: string) => value.trim().replace(/\s/g, '').replace('−', '-');

export function toolSpec(tool: Exclude<Tool, 'plot'>, f: Fields): string {
  switch (tool) {
    case 'schriftlich':
      return writtenToolCode(f.op, [clean(f.first), clean(f.second)]);
    case 'malkreuz':
      return `malkreuz(${clean(f.cross1)}; ${clean(f.cross2)})`;
    case 'waage':
      return `waage(${f.scale.map(clean).join('; ')})`;
    case 'stellenwert':
      return `stellenwert(legen; ${clean(f.place)})`;
    case 'zahlenstrahl':
      return `zahlenstrahl(einordnen; ${[f.from, f.to, f.step, f.number].map(clean).join('; ')})`;
  }
}

export const PLOT_RANGES: readonly { value: string; label: string }[] = [
  { value: '5', label: 'x von −5 bis 5' },
  { value: '10', label: '−10 bis 10' },
  { value: '20', label: '−20 bis 20' },
];

/** Vorbereitete Eingaben als vollständige Felder. */
export const fieldsOf = (input: PlanToolInput): Fields => ({
  ...START,
  ...(input as Partial<Fields>),
  scale: START.scale.map((v, i) => input.scale?.[i] ?? v) as Fields['scale'],
  terms: START.terms.map((v, i) => (input.terms ? (input.terms[i] ?? '') : v)),
});

const KEYS: Readonly<Record<Tool, readonly (keyof Fields)[]>> = {
  plot: ['terms', 'range'],
  schriftlich: ['op', 'method', 'first', 'second'],
  malkreuz: ['cross1', 'cross2'],
  waage: ['scale'],
  stellenwert: ['place'],
  zahlenstrahl: ['from', 'to', 'step', 'number'],
};

/** Nur die Felder des Werkzeugs, zum Speichern. */
export const inputOf = (tool: Tool, fields: Fields): PlanToolInput => Object.fromEntries(KEYS[tool].map((key) => [key, fields[key]])) as PlanToolInput;

/** Warum die Eingaben nicht gehen, sonst `null`. */
export function toolProblem(tool: Tool, fields: Fields): string | null {
  if (tool !== 'plot') return answerToolError(toolSpec(tool, fields));
  for (const term of fields.terms.filter((t) => t.trim())) {
    try {
      compilePlot(term);
    } catch (error) {
      return error instanceof Error ? error.message : 'Das ist kein gültiger Term.';
    }
  }
  return null;
}

/** Eingabezeilen eines Werkzeugs; `plot` zeigt auch die Terme des Plotters (sonst tippt man sie erst im Vollbild). */
export function ToolFields({ tool, fields, onChange, plot = false }: { tool: Tool; fields: Fields; onChange: (fields: Fields) => void; plot?: boolean }) {
  const set = (patch: Partial<Fields>) => onChange({ ...fields, ...patch });
  const number = (label: string, value: string, change: (value: string) => void) => <KnsTextRow key={label} label={label} value={value} maxLength={12} onChange={change} />;
  return (
    <>
      {tool === 'schriftlich' && (
        <>
          <KnsChoiceRow label="Rechenart" value={fields.op} choices={OPS} onChange={(op) => set({ op })} mode="dialog" />
          {number('Erste Zahl', fields.first, (first) => set({ first }))}
          {number('Zweite Zahl', fields.second, (second) => set({ second }))}
          {fields.op === 'sub' && <KnsChoiceRow label="Verfahren" value={fields.method} choices={SUBTRACTION_METHODS.map((value) => ({ value, label: SUBTRACTION_METHOD_LABELS[value] }))} onChange={(method) => set({ method })} mode="dialog" />}
        </>
      )}
      {tool === 'malkreuz' && (
        <>
          {number('Erster Faktor', fields.cross1, (cross1) => set({ cross1 }))}
          {number('Zweiter Faktor', fields.cross2, (cross2) => set({ cross2 }))}
        </>
      )}
      {tool === 'waage' &&
        ['a', 'b', 'c', 'd'].map((name, i) =>
          number(`${name} (a·x + b = c·x + d)`, fields.scale[i]!, (value) => set({ scale: fields.scale.map((v, j) => (j === i ? value : v)) as Fields['scale'] })),
        )}
      {tool === 'stellenwert' && number('Zahl zum Legen', fields.place, (place) => set({ place }))}
      {tool === 'zahlenstrahl' && (
        <>
          {number('Von', fields.from, (from) => set({ from }))}
          {number('Bis', fields.to, (to) => set({ to }))}
          {number('Abstand der Marken', fields.step, (step) => set({ step }))}
          {number('Gesuchte Zahl', fields.number, (value) => set({ number: value }))}
        </>
      )}
      {plot && tool === 'plot' && (
        <>
          {fields.terms.map((term, i) => (
            <KnsTextRow key={i} label={`Term ${'fgh'[i]}(x)`} hint={i === 0 ? 'z. B. 2x + 1, a(x − b)² + c' : undefined} value={term} maxLength={120} onChange={(value) => set({ terms: fields.terms.map((t, j) => (j === i ? value : t)) })} />
          ))}
          <KnsChoiceRow label="Ausschnitt" value={fields.range} choices={PLOT_RANGES} onChange={(range) => set({ range })} mode="dialog" />
        </>
      )}
    </>
  );
}

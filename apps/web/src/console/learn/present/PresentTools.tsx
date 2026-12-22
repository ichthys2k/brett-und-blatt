import { answerToolError, parseAnswerTool, SUBTRACTION_METHOD_LABELS, SUBTRACTION_METHODS, writtenToolCode, type SubtractionMethod, type WrittenOp } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsEmpty, KnsList, KnsListItem, KnsSection, KnsTextRow, MalkreuzLazy, NumberLineLazy, PlaceValueLazy, ScaleLazy, WrittenCalcLazy } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { navigate, paths } from '../../../lib/router';
import { liveWorksheets, useWorksheets } from '../../../lib/worksheetStore';
import { Plotter } from './Plotter';
import { PresentFrame } from './PresentFrame';

/*
 * „Vorführen“ der Lehrerwerkstatt (#2247, `#/lernstoff/blaetter?ansicht=vorfuehren`): Blätter am Beamer und Werkzeuge mit eigener
 * Aufgabe, ohne Spiel und ohne Wertung.
 */

type Tool = 'plot' | 'schriftlich' | 'malkreuz' | 'waage' | 'stellenwert' | 'zahlenstrahl';

const TOOLS: readonly { value: Tool; label: string }[] = [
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

interface Fields {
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
}

const START: Fields = { op: 'sub', method: 'abziehen-entbuendeln', first: '532', second: '278', cross1: '23', cross2: '14', scale: ['3', '2', '1', '10'], place: '347', from: '0', to: '100', step: '10', number: '70' };

const clean = (value: string) => value.trim().replace(/\s/g, '').replace('−', '-');

function toolSpec(tool: Exclude<Tool, 'plot'>, f: Fields): string {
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

export function WorksheetShow() {
  const sheets = liveWorksheets(useWorksheets());
  const [tool, setTool] = useState<Tool>('plot');
  const [fields, setFields] = useState(START);
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<Fields>) => setFields({ ...fields, ...patch });
  const spec = tool === 'plot' ? '' : toolSpec(tool, fields);
  const problem = tool === 'plot' ? null : answerToolError(spec);
  const number = (label: string, value: string, change: (value: string) => void) => <KnsTextRow key={label} label={label} value={value} maxLength={12} onChange={change} />;

  return (
    <>
      <KnsSection title="Werkzeug vorführen" hint="Mit eigener Aufgabe, groß im Vollbild. Es wird nichts gewertet oder gespeichert.">
        <KnsChoiceRow label="Werkzeug" value={tool} choices={TOOLS} onChange={setTool} mode="dialog" />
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
        {problem && (
          <KnsBanner tone="warning" title="So geht es nicht">
            {problem}
          </KnsBanner>
        )}
        <KnsActionRow label={TOOLS.find((t) => t.value === tool)!.label} action="📺 Vorführen" variant="primary" disabled={problem !== null} onAction={() => setOpen(true)} />
      </KnsSection>
      <KnsSection title="Arbeitsblatt vorführen">
        {sheets.length === 0 ? (
          <KnsEmpty icon="📄" title="Noch kein Arbeitsblatt." />
        ) : (
          <KnsList>
            {sheets.map((sheet) => (
              <KnsListItem
                key={sheet.id}
                title={sheet.title || 'Arbeitsblatt'}
                meta={[sheet.subject, sheet.grade && `Klasse ${sheet.grade}`].filter(Boolean).join(' · ') || undefined}
                actions={
                  <KnsButton aria-label={`${sheet.title || 'Arbeitsblatt'} vorführen`} onClick={() => navigate(paths.worksheetPresent(sheet.id))}>
                    📺
                  </KnsButton>
                }
              />
            ))}
          </KnsList>
        )}
      </KnsSection>
      {open && <ToolStage tool={tool} spec={spec} method={fields.method} onClose={() => setOpen(false)} />}
    </>
  );
}

function ToolStage({ tool, spec, method, onClose }: { tool: Tool; spec: string; method: SubtractionMethod; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const parsed = tool === 'plot' ? null : parseAnswerTool(spec);
  const restart = () => {
    setRound(round + 1);
    setAnswer(null);
  };
  const props = parsed ? { spec, tool: parsed, onSubmit: setAnswer } : null;
  return (
    <PresentFrame
      title={TOOLS.find((t) => t.value === tool)!.label}
      onClose={onClose}
      controls={
        tool === 'plot' ? null : (
          <KnsButton variant="quiet" onClick={restart}>
            ↺ Von vorn
          </KnsButton>
        )
      }
    >
      <div className="kns-vf-stage" data-scroll-container="">
        {tool === 'plot' && <Plotter />}
        {props && (
          <div key={round} className="kns-vf-tool" data-tool={tool}>
            {tool === 'schriftlich' && <WrittenCalcLazy {...props} mode="watch" settings={{ subtractionMethod: method }} />}
            {tool === 'malkreuz' && <MalkreuzLazy {...props} />}
            {tool === 'waage' && <ScaleLazy {...props} />}
            {tool === 'stellenwert' && <PlaceValueLazy {...props} />}
            {tool === 'zahlenstrahl' && <NumberLineLazy {...props} />}
          </div>
        )}
        {answer !== null && <KnsBanner title={`Ergebnis: ${answer}`} />}
      </div>
    </PresentFrame>
  );
}

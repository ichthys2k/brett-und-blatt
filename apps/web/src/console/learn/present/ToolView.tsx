import { parseAnswerTool } from '@brett-und-blatt/engine';
import { KnsBanner, MalkreuzLazy, NumberLineLazy, PlaceValueLazy, ScaleLazy, WrittenCalcLazy } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { Plotter } from './Plotter';
import { toolSpec, type Fields, type Tool } from './toolInput';

/* Ein Werkzeug groß auf der Vorführ-Bühne (#2247). Neu anfangen: mit anderem `key` neu einhängen. */
export function ToolView({ tool, fields }: { tool: Tool; fields: Fields }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = tool === 'plot' ? '' : toolSpec(tool, fields);
  const parsed = tool === 'plot' ? null : parseAnswerTool(spec);
  const props = parsed ? { spec, tool: parsed, onSubmit: setAnswer } : null;
  return (
    <>
      {tool === 'plot' && <Plotter initialTerms={fields.terms} initialRange={fields.range} />}
      {props && (
        <div className="kns-vf-tool" data-tool={tool}>
          {tool === 'schriftlich' && <WrittenCalcLazy {...props} mode="watch" settings={{ subtractionMethod: fields.method }} />}
          {tool === 'malkreuz' && <MalkreuzLazy {...props} />}
          {tool === 'waage' && <ScaleLazy {...props} />}
          {tool === 'stellenwert' && <PlaceValueLazy {...props} />}
          {tool === 'zahlenstrahl' && <NumberLineLazy {...props} />}
        </div>
      )}
      {answer !== null && <KnsBanner title={`Ergebnis: ${answer}`} />}
    </>
  );
}

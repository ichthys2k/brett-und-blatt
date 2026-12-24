import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsEmpty, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { navigate, paths } from '../../../lib/router';
import { liveWorksheets, useWorksheets } from '../../../lib/worksheetStore';
import { PresentFrame } from './PresentFrame';
import { START, ToolFields, toolProblem, TOOLS, type Fields, type Tool } from './toolInput';
import { ToolView } from './ToolView';

/*
 * „Vorführen“ der Lehrerwerkstatt (#2247, `#/lernstoff/blaetter?ansicht=vorfuehren`): Blätter am Beamer und Werkzeuge mit eigener
 * Aufgabe, ohne Spiel und ohne Wertung.
 */

export function WorksheetShow() {
  const sheets = liveWorksheets(useWorksheets());
  const [tool, setTool] = useState<Tool>('plot');
  const [fields, setFields] = useState(START);
  const [open, setOpen] = useState(false);
  // Die Terme des Plotters tippt man hier erst im Vollbild.
  const problem = tool === 'plot' ? null : toolProblem(tool, fields);

  return (
    <>
      <KnsSection title="Werkzeug vorführen" hint="Mit eigener Aufgabe, groß im Vollbild. Es wird nichts gewertet oder gespeichert.">
        <KnsChoiceRow label="Werkzeug" value={tool} choices={TOOLS} onChange={setTool} mode="dialog" />
        <ToolFields tool={tool} fields={fields} onChange={setFields} />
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
      {open && <ToolStage tool={tool} fields={fields} onClose={() => setOpen(false)} />}
    </>
  );
}

function ToolStage({ tool, fields, onClose }: { tool: Tool; fields: Fields; onClose: () => void }) {
  const [round, setRound] = useState(0);
  return (
    <PresentFrame
      title={TOOLS.find((t) => t.value === tool)!.label}
      onClose={onClose}
      controls={
        tool === 'plot' ? null : (
          <KnsButton variant="quiet" onClick={() => setRound(round + 1)}>
            ↺ Von vorn
          </KnsButton>
        )
      }
    >
      <div className="kns-vf-stage" data-scroll-container="">
        <ToolView key={round} tool={tool} fields={fields} />
      </div>
    </PresentFrame>
  );
}

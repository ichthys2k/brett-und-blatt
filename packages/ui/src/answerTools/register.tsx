import { lazy, Suspense } from 'react';
import { registerAnswerTool } from './registry';
import type { AnswerToolProps } from './types';
import type { WrittenCalcProps } from './written/WrittenCalc';

/*
 * Anmeldung der mitgelieferten Werkzeuge (#1776): „Schriftlich rechnen“ wird erst geladen, wenn eine Aufgabe es braucht (das Raster, die
 * Schritte und ihre Texte stecken sonst im Hauptpaket). Der Schlüssel setzt die Oberfläche bei jeder neuen Aufgabe zurück.
 */

const WrittenCalcInner = lazy(() => import('./written/WrittenCalc').then((m) => ({ default: m.WrittenCalc })));

/** „Schriftlich rechnen“, nachgeladen; mit Modus (`mode`) für Schauseiten und Einstellungen. */
export function WrittenCalcLazy(props: WrittenCalcProps) {
  return (
    <Suspense fallback={<div className="bub-wcalc-loading" role="status">Rechenblatt wird geladen …</div>}>
      <WrittenCalcInner key={`${props.spec}|${props.settings?.subtractionMethod ?? ''}|${props.mode ?? 'guided'}`} {...props} />
    </Suspense>
  );
}

registerAnswerTool('schriftlich', (props: AnswerToolProps) => <WrittenCalcLazy {...props} />);

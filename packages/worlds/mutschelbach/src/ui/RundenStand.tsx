/*
 * Stand einer laufenden Runde am Turm oder im Stausee. Auf kleinen Bildschirmen (Handy hoch und quer) zeigt er nur eine
 * Zeile, damit Frage und Antworten frei bleiben; Rangliste und Knöpfe klappt man auf. Auf großen Bildschirmen ist alles da.
 */
import { useState, type ReactNode } from 'react';
import { KnsButton } from '@brett-und-blatt/ui';

export function RundenStand({ zeile, immer, children }: { zeile: ReactNode; immer?: ReactNode; children: ReactNode }) {
  const [offen, setOffen] = useState(false);
  return (
    <div className="mutschelturm-stand" role="group" aria-label="Stand der Runde" data-offen={offen || undefined}>
      <div>{zeile}</div>
      {immer}
      <KnsButton className="mutschelturm-stand-knopf" aria-expanded={offen} onClick={() => setOffen((o) => !o)} data-action="runde-stand">
        {offen ? 'Weniger ▴' : 'Rang ▾'}
      </KnsButton>
      <div className="mutschelturm-stand-mehr">{children}</div>
    </div>
  );
}

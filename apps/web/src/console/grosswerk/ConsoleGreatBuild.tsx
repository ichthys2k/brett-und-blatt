/*
 * Probeseite `#/grosswerk` (#2577, Z3): Abschnitte großer Bauwerke selbst nach Bauplan setzen. Unverlinkt, speichert nichts;
 * sie soll nur zeigen, ob Kinder das gern tun. Der Plan selbst ist `Bauplan.tsx`, die Regeln stehen in `plan.ts`.
 */
import { KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { ConsoleFrame } from '../ConsoleFrame';
import { Bauplan } from './Bauplan';
import { START, WORKS, isFinished, type Build, type Work } from './plan';

export function ConsoleGreatBuild() {
  const [workId, setWorkId] = useState<string>(WORKS[0].id);
  // Jedes Bauwerk behält seinen Stand, solange die Seite offen ist.
  const [builds, setBuilds] = useState<Readonly<Record<string, Build>>>({});
  const work: Work = WORKS.find((w) => w.id === workId)!;
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Große Bauwerke" subtitle="Bau es selbst, Stück für Stück. (Probe)">
        <div className="gw-werke" role="group" aria-label="Bauwerk wählen">
          {WORKS.map((w) => (
            <KnsButton key={w.id} data-werk={w.id} aria-pressed={w.id === work.id} variant={w.id === work.id ? 'primary' : undefined} onClick={() => setWorkId(w.id)}>
              {w.name}{isFinished(w, builds[w.id] ?? START) ? ' ✓' : ''}
            </KnsButton>
          ))}
        </div>
        <KnsSection>
          <Bauplan key={work.id} work={work} build={builds[work.id] ?? START} onBuild={(build) => setBuilds((all) => ({ ...all, [work.id]: build }))} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

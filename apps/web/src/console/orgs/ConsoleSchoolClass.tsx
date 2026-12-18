import type { ClassView } from '@brett-und-blatt/online';
import { KnsBanner, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { classData } from '../../lib/classes';
import { paths } from '../../lib/router';
import { ClassWall } from '../classes/ConsoleClass';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Schulleitung sieht eine Klasse ihrer Schule (#742, Plan `docs/spiele/schule-und-klassen.md`, Abschnitt 5): Mitglieder mit
 * Spitzname und Bild und die Stempelwand, nur lesend. Der Server liefert keine Pakete, Lernstände oder Kennungen.
 */
export function ConsoleSchoolClass({ org, code }: { org: string; code: string }) {
  const [view, setView] = useState<ClassView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void classData<{ view?: ClassView }>(code, 'schoolView', { org }).then((reply) => {
      if (!alive) return;
      if (reply?.view) setView(reply.view);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [org, code]);
  const back = <KnsLinkRow label="Zurück zur Schule" href={paths.org(org)} />;
  return (
    <ConsoleFrame tab="together">
      <KnsPage title={`🏫 ${view?.name ?? 'Klasse'}`} subtitle="Ansicht der Schulleitung – nur lesen">
        {!view && !failed && <KnsEmpty icon="⏳" title="Lädt …" />}
        {failed && <KnsBanner tone="danger">Diese Klasse lässt sich nicht ansehen. Sie gehört nicht (mehr) zur Schule, oder du bist dort nicht Betreiber oder Leitung.</KnsBanner>}
        {view && (
          <>
            <KnsSection title={`Mitglieder (${view.members.length})`}>
              <KnsList>
                {view.members.map((m) => (
                  <KnsListItem key={m.id} leading={<Avatar value={m.avatar} />} title={m.name} meta={m.lead ? 'Leitung' : undefined} />
                ))}
              </KnsList>
            </KnsSection>
            <KnsSection title="Stempelwand">
              <ClassWall view={view} />
            </KnsSection>
          </>
        )}
        <KnsSection>{back}</KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

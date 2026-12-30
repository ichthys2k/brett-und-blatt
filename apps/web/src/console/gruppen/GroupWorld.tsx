/**
 * `#/welt/mutschelbach?gruppe=<Kennung>`: Alle in der Gruppe graben, fällen und bauen gleichzeitig am selben Werkort (#2577, D5),
 * auch an der gemeinsamen Fabrik.
 */
import { DEPOSITS } from '@brett-und-blatt/world-mutschelbach';
import { KnsButton, KnsEmpty } from '@brett-und-blatt/ui';
import { useMemo } from 'react';
import type { LiveState } from '../../lib/groupLive';
import { navigate, paths } from '../../lib/router';
import { loadGroups } from '../../lib/workGroups';
import { ConsoleLoading, ConsoleStatePage } from '../ConsoleState';
import { FACTORY_SPOT, useFactoryShell } from '../fabrikGelaende/useFactoryShell';
import { DigView } from '../graben/DigWorld';
import { useDigTools } from '../graben/useDigging';
import { useMeetingRoom } from './meeting';
import { useGroupDig } from './useGroupDig';
import { useGroupFactory } from './useGroupFactory';

const NOTE = 'Die Fabrik deiner Gruppe: Alle bauen mit. Häuser kosten Material aus eurem Baulager und deinem Beutel.';
const NOTE_LOST = 'Keine Verbindung zur Gruppe. Was du tust, kommt an, sobald sie wieder da ist.';

const ENDS: Partial<Record<LiveState, { title: string; text: string; reload?: true }>> = {
  version: { title: 'Bitte neu laden', text: 'Deine Gruppe spielt gerade mit einer anderen Fassung. Ladet alle die Seite einmal neu.', reload: true },
  denied: { title: 'Du bist nicht in dieser Gruppe', text: 'Frag die Leitung nach einem neuen Einladungslink.' },
  broken: { title: 'Der Stand lässt sich nicht lesen', text: 'Er bleibt unverändert liegen. Lade die Seite neu oder versuche es später noch einmal.', reload: true },
};

export function GroupWorld({ group }: { group: string }) {
  const { work, site, state } = useGroupDig(group);
  const loaded = useGroupFactory(site);
  const { solids, inhalt, building, overlay, near, context, cleared, travel, reise } = useFactoryShell(loaded, NOTE, `${group}:${loadGroups()[group]?.you ?? ''}`, state === 'lost' ? NOTE_LOST : undefined, true);
  const room = useMeetingRoom(group);
  const digging = useDigTools(work);
  // Nebeneinander statt ineinander; wer sich nicht sieht, steht trotzdem nicht am selben Fleck.
  const [start, spot] = useMemo(() => {
    const place = Number.parseInt(loadGroups()[group]?.you ?? '0', 16) % 8;
    const beside = <T extends { x: number; z: number }>(at: T): T => ({ ...at, x: at.x + ((place % 4) - 1.5) * 1.6, z: at.z + (place >> 2) * 1.6 });
    return [beside(DEPOSITS.start), beside(FACTORY_SPOT)];
  }, [group]);
  const end = ENDS[state];
  if (end) {
    return (
      <ConsoleStatePage>
        <KnsEmpty
          icon="🏗️"
          title={end.title}
          text={end.text}
          action={
            <div className="kns-state-actions">
              {end.reload && <KnsButton variant="primary" data-bub-autofocus="" onClick={() => window.location.reload()}>Neu laden</KnsButton>}
              <KnsButton onClick={() => navigate(paths.workGroups)}>Zu meinen Gruppen</KnsButton>
            </div>
          }
        />
      </ConsoleStatePage>
    );
  }
  if (!work || room === 'wait') {
    return (
      <ConsoleStatePage>
        <ConsoleLoading title={state === 'lost' ? 'Keine Verbindung zur Gruppe. Es wird weiter versucht …' : 'Die Gruppe wird geladen …'} />
      </ConsoleStatePage>
    );
  }
  const guest = { inhalt, solids, frei: cleared, travel, reise, field: loaded?.runner.works.field ?? null, covered: building, spot, near, context };
  return (
    <>
      <DigView digging={digging} start={start} code={room ?? undefined} warning={state === 'lost' ? NOTE_LOST : undefined} guest={guest} />
      {overlay}
    </>
  );
}

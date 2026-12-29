import { GROUP_MAX_MEMBERS } from '@brett-und-blatt/werkort/group';
import { KnsActionRow, KnsBanner, KnsButton, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import { useFeature } from '../../lib/features';
import { paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { circleGroups, createGroup, joinCircleGroup, loadGroups, showGroup, type CircleGroupEntry, type GroupCircle } from '../../lib/workGroups';

/*
 * Gruppen des Aufbauspiels in einer Klasse oder privaten Lobby (#2577, Schalter `aufbau-gruppen`): ansehen, ohne Link beitreten, eine
 * neue anlegen. Wer hier steht, hat Klasse oder Lobby schon betreten und damit einen Namen.
 */

const names = new Intl.ListFormat('de', { type: 'conjunction' });
const AGAIN_MS = 15_000;
const ERRORS = {
  full: `Diese Gruppe ist inzwischen voll. Mehr als ${GROUP_MAX_MEMBERS} Personen passen nicht hinein.`,
  closed: 'Diese Gruppe nimmt gerade niemanden ohne Link auf. Frag ihre Leitung.',
  many: 'Hier gibt es schon sehr viele Gruppen. Tritt einer bei.',
  offline: 'Der Spieleserver ist gerade nicht zu erreichen. Versuche es gleich noch einmal.',
} as const;

export function CircleGroups({ at: { circle, code }, title, onChange }: { at: GroupCircle; title: string; onChange?: () => void }) {
  const on = useFeature('aufbau-gruppen') && Boolean(GAME_SERVER);
  const [groups, setGroups] = useState<CircleGroupEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const next = await circleGroups({ circle, code });
    if (next) setGroups(next);
  }, [circle, code]);
  useEffect(() => {
    if (!on) return;
    void load();
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void load(), AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [on, load]);

  const name = storage.loadProfile()?.name.trim();
  if (!on || !groups || !name) return null;
  const mine = loadGroups();
  const run = async (what: () => Promise<'ok' | keyof typeof ERRORS>) => {
    setBusy(true);
    const done = await what();
    setError(done === 'ok' ? null : ERRORS[done]);
    await load();
    setBusy(false);
    onChange?.();
  };
  const found = async () => {
    const made = await createGroup(name);
    return made ? showGroup({ circle, code }, made.id) : 'offline';
  };
  return (
    <KnsSection title={title} hint={`Bis zu ${GROUP_MAX_MEMBERS} Personen bauen am selben Hang. Alle hier sehen, wer in welcher Gruppe ist; was ihr baut, sieht nur die Gruppe.`}>
      {error && <KnsBanner tone="warning">{error}</KnsBanner>}
      {groups.length > 0 && (
        <KnsList>
          {groups.map((group) => {
            const own = mine[group.id] && !mine[group.id]!.gone;
            const label = names.format(group.members);
            return (
              <KnsListItem
                key={group.id}
                leading="🏗️"
                title={label}
                meta={`${group.members.length} von ${GROUP_MAX_MEMBERS}${own ? ', deine Gruppe' : ''}`}
                {...(own ? { trailing: 'Losbauen ›', href: paths.workGroupWorld(group.id) } : {})}
                {...(!own && group.open
                  ? {
                      actions: (
                        <KnsButton disabled={busy} aria-label={`Der Gruppe von ${label} beitreten`} onClick={() => void run(() => joinCircleGroup({ circle, code }, group.id, name))}>
                          Beitreten
                        </KnsButton>
                      ),
                    }
                  : {})}
              />
            );
          })}
        </KnsList>
      )}
      <KnsActionRow label="Neue Gruppe" hint="Du leitest sie. Alle hier können ohne Link beitreten." action="Anlegen" disabled={busy} onAction={() => void run(found)} />
    </KnsSection>
  );
}

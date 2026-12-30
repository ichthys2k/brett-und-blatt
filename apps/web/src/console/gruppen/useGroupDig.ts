/** Der gemeinsame Werkort einer Gruppe in der Welt: lädt ihn, hält die Leitung offen und rechnet die gemeinsame Reihe mit. */
import { LiveDigWork, type LiveClock } from '@brett-und-blatt/graben';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt, withArea } from '@brett-und-blatt/world-mutschelbach';
import { parseBuildMeta } from '../../lib/buildVersion';
import { GroupLive, type LiveState } from '../../lib/groupLive';
import { groupAction, loadGroups } from '../../lib/workGroups';
import { GroupSite, loadShared, withFactory, type GroupCommand } from './groupSite';
import { useLiveSite } from './useLiveSite';

/** Nur dieselbe Veröffentlichung rechnet sicher gleich. */
const version = (): string => parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'))?.id ?? 'dev';

export function groupLive(group: string, key: string, hooks: { onSite(site: GroupSite): void; onState(state: LiveState): void; onOnline?(people: readonly string[]): void }): GroupLive<GroupCommand, GroupSite> {
  const welt = holeSpielWelt();
  const place = digPlace(welt, DEPOSITS);
  return new GroupLive<GroupCommand, GroupSite>({
    group, key, version: version(), world: DIG_VERSIONS,
    first: () => withFactory(freshDigSite(welt, crypto.randomUUID(), DEPOSITS), place, DIG_VERSIONS, Date.now()),
    build: (worksite, you, base, send) => {
      const clock: LiveClock = { ms: base.ms };
      return new GroupSite(new LiveDigWork(withArea(welt, worksite, DEPOSITS), place, clock, you, send), loadShared(worksite, place, DIG_VERSIONS, base.ms), you, place, DIG_VERSIONS, send);
    },
    call: (action, more) => groupAction(group, action, more),
    ...hooks,
  });
}

export function useGroupDig(group: string): { work: LiveDigWork | null; site: GroupSite | null; state: LiveState } {
  const { site, state } = useLiveSite<GroupSite>(group, (hooks) => {
    const entry = loadGroups()[group];
    return entry && !entry.gone ? groupLive(group, entry.key, hooks) : null;
  });
  return { work: site?.work ?? null, site, state };
}

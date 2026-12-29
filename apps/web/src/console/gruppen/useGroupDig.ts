/** Der gemeinsame Werkort einer Gruppe in der Welt: lädt ihn, hält die Leitung offen und rechnet die gemeinsame Reihe mit. */
import { LiveDigWork, type LiveClock } from '@brett-und-blatt/graben';
import { saveWorksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt, withArea } from '@brett-und-blatt/world-mutschelbach';
import { useEffect, useState } from 'react';
import { parseBuildMeta } from '../../lib/buildVersion';
import { GroupLive, type LiveState } from '../../lib/groupLive';
import { groupAction, loadGroups } from '../../lib/workGroups';
import { GroupSite, loadShared, withFactory, type GroupCommand } from './groupSite';

/** Nur dieselbe Veröffentlichung rechnet sicher gleich. */
const version = (): string => parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'))?.id ?? 'dev';

/** So oft holt ein Fenster die Reihe nach, auch im Hintergrund. */
const FRAME_MS = 50;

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
  const [site, setSite] = useState<GroupSite | null>(null);
  const [state, setState] = useState<LiveState>('connecting');
  useEffect(() => {
    const entry = loadGroups()[group];
    if (!entry || entry.gone) {
      setState('denied');
      return undefined;
    }
    let live: GroupLive<GroupCommand, GroupSite> | null = null;
    let timer = 0;
    // Erst nach dem ersten Bild, sonst bliebe der Ladebildschirm aus, solange die Welt entsteht.
    const begin = window.setTimeout(() => {
      live = groupLive(group, entry.key, { onSite: setSite, onState: setState });
      if (new URLSearchParams(window.location.hash.split('?')[1]).get('technik') === '1') {
        // Für Prüfungen: Haben zwei Geräte an derselben Stelle denselben Stand?
        Object.assign(window, { gruppenstand: () => live?.point && { ...live.point, entries: saveWorksite({ ...live.site!.snapshot(live.point, false), revision: 0 }) } });
      }
      live.open();
      let last = performance.now();
      timer = window.setInterval(() => {
        const now = performance.now();
        live?.frame((now - last) / 1000);
        last = now;
      }, FRAME_MS);
    });
    return () => {
      window.clearTimeout(begin);
      window.clearInterval(timer);
      live?.close();
    };
  }, [group]);
  return { work: site?.work ?? null, site, state };
}

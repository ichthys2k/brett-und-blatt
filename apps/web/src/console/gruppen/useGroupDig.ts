/** Der gemeinsame Werkort einer Gruppe in der Welt: lädt ihn, hält die Leitung offen und rechnet die gemeinsame Reihe mit. */
import { LiveDigWork, type DigCommand, type LiveClock } from '@brett-und-blatt/graben';
import { saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt, withArea } from '@brett-und-blatt/world-mutschelbach';
import { useEffect, useState } from 'react';
import { parseBuildMeta } from '../../lib/buildVersion';
import { GroupLive, type LiveSite, type LiveState } from '../../lib/groupLive';
import { groupAction, loadGroups } from '../../lib/workGroups';

/** Nur dieselbe Veröffentlichung rechnet sicher gleich. */
const version = (): string => parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'))?.id ?? 'dev';

/** Was in der gemeinsamen Reihe steht, angewandt auf Grube, Wald, Werkstatt und Beutel. */
export class DigSite implements LiveSite<DigCommand> {
  constructor(readonly work: LiveDigWork) {}
  tick(ms: number): void {
    this.work.liveTick(ms);
  }
  act(who: string, c: DigCommand): void {
    this.work.apply(who, c);
  }
  /** Ohne Fabrik gibt es nichts nachzuholen; der Wald folgt der Uhr. */
  away(): void {}
  left(who: string): void {
    this.work.forget(who);
  }
  /** Beim Graben gibt es nichts Flüchtiges. */
  reload(): void {}
  snapshot(): Worksite {
    return this.work.snapshot();
  }
}

/** So oft holt ein Fenster die Reihe nach, auch im Hintergrund. */
const FRAME_MS = 50;

export function groupLive(group: string, key: string, hooks: { onSite(site: DigSite): void; onState(state: LiveState): void; onOnline?(people: readonly string[]): void }): GroupLive<DigCommand, DigSite> {
  const welt = holeSpielWelt();
  const place = digPlace(welt, DEPOSITS);
  return new GroupLive<DigCommand, DigSite>({
    group, key, version: version(), world: DIG_VERSIONS,
    first: () => freshDigSite(welt, crypto.randomUUID(), DEPOSITS),
    build: (worksite, you, base, send) => {
      const clock: LiveClock = { ms: base.ms };
      return new DigSite(new LiveDigWork(withArea(welt, worksite, DEPOSITS), place, clock, you, send));
    },
    call: (action, more) => groupAction(group, action, more),
    ...hooks,
  });
}

export function useGroupDig(group: string): { work: LiveDigWork | null; state: LiveState } {
  const [work, setWork] = useState<LiveDigWork | null>(null);
  const [state, setState] = useState<LiveState>('connecting');
  useEffect(() => {
    const entry = loadGroups()[group];
    if (!entry || entry.gone) {
      setState('denied');
      return undefined;
    }
    let live: GroupLive<DigCommand, DigSite> | null = null;
    let timer = 0;
    // Erst nach dem ersten Bild, sonst bliebe der Ladebildschirm aus, solange die Welt entsteht.
    const begin = window.setTimeout(() => {
      live = groupLive(group, entry.key, { onSite: (site) => setWork(site.work), onState: setState });
      if (new URLSearchParams(window.location.hash.split('?')[1]).get('technik') === '1') {
        // Für Prüfungen: Haben zwei Geräte an derselben Stelle denselben Stand?
        Object.assign(window, { gruppenstand: () => live?.point && { ...live.point, entries: saveWorksite({ ...live.site!.snapshot(), revision: 0 }) } });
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
  return { work, state };
}

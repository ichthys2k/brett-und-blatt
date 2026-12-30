/** Hält einen gemeinsamen Stand (Gruppe oder Stadt) offen, solange die Welt zu sehen ist, und rechnet die gemeinsame Reihe mit. */
import type { SharedSite, SiteCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
import { saveWorksite } from '@brett-und-blatt/werkort';
import { useEffect, useRef, useState } from 'react';
import type { GroupLive, LiveState } from '../../lib/groupLive';

/** So oft holt ein Fenster die Reihe nach, auch im Hintergrund. */
const FRAME_MS = 50;

export interface LiveHooks<S> {
  onSite(site: S): void;
  onState(state: LiveState): void;
  onBanned(until: number): void;
}

/** `open` legt die Leitung an; `null`: gehört nicht dazu. `id`: Ändert sich der Stand, beginnt alles neu. */
export function useLiveSite<S extends SharedSite>(id: string, open: (hooks: LiveHooks<S>) => GroupLive<SiteCommand, S> | null): { site: S | null; state: LiveState; banned: number } {
  const [site, setSite] = useState<S | null>(null);
  const [state, setState] = useState<LiveState>('connecting');
  /** Bis dahin (Uhrzeit in Millisekunden) hat die Leitung das Bauen gesperrt, 0 ohne. */
  const [banned, setBanned] = useState(0);
  const start = useRef(open);
  start.current = open;
  useEffect(() => {
    let live: GroupLive<SiteCommand, S> | null = null;
    let timer = 0;
    // Erst nach dem ersten Bild, sonst bliebe der Ladebildschirm aus, solange die Welt entsteht.
    const begin = window.setTimeout(() => {
      live = start.current({ onSite: setSite, onState: setState, onBanned: setBanned });
      if (!live) return setState('denied');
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
  }, [id]);
  useEffect(() => {
    if (banned <= Date.now()) return undefined;
    // Zeitgeber fassen höchstens rund 24 Tage.
    const timer = window.setTimeout(() => setBanned(0), Math.min(2 ** 31 - 1, banned - Date.now()));
    return () => window.clearTimeout(timer);
  }, [banned]);
  return { site, state, banned };
}

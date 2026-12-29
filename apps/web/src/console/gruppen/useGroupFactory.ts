/** Hängt die gemeinsame Fabrik einer Gruppe an die Bedienung: Neuigkeiten aus der Reihe, neue Fabrik nach langer Pause. */
import { useEffect, useRef, useState } from 'react';
import { GroupRunner, noMoves } from './groupRunner';
import type { GroupSite } from './groupSite';

/** `null`, solange es noch keine gemeinsame Fabrik gibt. */
export function useGroupFactory(site: GroupSite | null): { runner: GroupRunner } | null {
  const [loaded, setLoaded] = useState<{ runner: GroupRunner } | null>(null);
  const own = useRef(noMoves());
  useEffect(() => {
    if (!site) return undefined;
    // Was noch unterwegs war, gehört zur alten Leitung.
    own.current.sent.length = 0;
    let runner: GroupRunner | null = null;
    const mount = () => {
      runner = site.factory ? new GroupRunner(site, own.current, { count: (key) => site.work.goods(key), take: () => 0 }) : null;
      setLoaded(runner && { runner });
    };
    site.onFactory = (news) => runner?.receive(news);
    site.onSkipped = mount;
    mount();
    return () => {
      site.onFactory = null;
      site.onSkipped = null;
      setLoaded(null);
    };
  }, [site]);
  return loaded;
}

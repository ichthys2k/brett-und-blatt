/*
 * Der gewöhnliche Besuch der Stadt zeigt, was alle zusammen gegraben und gebaut haben (#2577, Schalter `stadtwelt`), nur zum
 * Ansehen. Es ist der gesicherte Stand; der Server merkt sich nicht, wer zusieht. Mitbauen: `CityWorld.tsx`.
 */
import { looksChanged, type SavedWorksite } from '@brett-und-blatt/werkort';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cityRequest, type City } from '../../lib/cityWork';
import { featureOn, loadFeatures } from '../../lib/features';
import { storage } from '../../lib/storage';
import type { WorldUiComponentProps } from '../../lib/worlds';
import type { CityScene } from './cityScene';

type Werk = NonNullable<WorldUiComponentProps['werk']>;
type Solids = NonNullable<Werk['solids']>;

/** So oft wird nachgesehen, ob jemand weitergebaut hat. Der Server sichert etwa einmal je Minute. */
const LOOK_MS = 120_000;

/** `city`: Kennung wie in der Adresse (`offen` oder ein Klassencode); `null` zeigt nichts. */
export function useCityView(city: string | null): Pick<WorldUiComponentProps, 'werk' | 'gebaut'> {
  const [scene, setScene] = useState<CityScene | null>(null);
  const shown = useRef<CityScene | null>(null);
  shown.current = scene;
  const vr = useRef(false);
  const feet = useRef<(() => { x: number; z: number }) | null>(null);
  const factorySolids = useRef<typeof import('./cityScene').factorySolids | null>(null);

  useEffect(() => {
    if (!city) return undefined;
    let gone = false;
    let timer: number | undefined;
    let seen: { revision: number; entries: SavedWorksite } | null = null;
    const where: City = city === 'offen' ? 'offen' : { klasse: city };
    const look = async (): Promise<void> => {
      if (document.hidden) return;
      const answer = await cityRequest(where, city === 'offen' ? '' : storage.deviceToken(), 'look', { have: seen?.revision ?? 0 });
      const entries = answer?.ok ? (answer.value.entries as SavedWorksite | undefined) : undefined;
      if (gone || !entries) return;
      const next = { revision: answer!.value.revision as number, entries };
      if (seen !== null && !looksChanged(seen.entries, entries)) {
        seen = next;
        return;
      }
      const { cityScene, factorySolids: solids } = await import('./cityScene');
      if (gone) return;
      factorySolids.current = solids;
      setScene(cityScene(entries, () => feet.current?.() ?? null, vr));
      seen = next;
    };
    // Ohne den Stand bleibt die Stadt, wie sie ist; beim nächsten Mal klappt es vielleicht.
    const again = (): void => {
      timer = window.setTimeout(() => void round(), LOOK_MS);
    };
    const round = (): Promise<void> => look().catch((error: unknown) => console.warn('Stand der Stadt', error)).then(() => (gone ? undefined : again()));
    void loadFeatures().then(() => {
      if (!gone && featureOn('stadtwelt', city === 'offen' ? null : city)) void round();
    });
    return () => {
      gone = true;
      window.clearTimeout(timer);
      setScene(null);
    };
  }, [city]);

  // Bleibt dieselbe Funktion, sonst lüde die Physik neu; die Fabrik kommt erst später dazu.
  const solids = useCallback<Solids>((at, size) => {
    feet.current = at;
    let made: ReturnType<Solids> | null = null;
    const now = () => (made ??= factorySolids.current?.(() => (vr.current ? null : (shown.current?.works ?? null)), at, size) ?? null);
    return { revision: (ix, iz) => now()?.revision(ix, iz) ?? 0, at: (ix, iz) => now()?.at(ix, iz) ?? [] };
  }, []);
  const werk = useMemo<Werk>(() => ({ solids, inhalt: scene?.inhalt ?? null, ...(scene && scene.frei.length > 0 ? { frei: scene.frei } : {}), travel: scene?.travel ?? [] }), [solids, scene]);
  return { werk, gebaut: scene ?? undefined };
}

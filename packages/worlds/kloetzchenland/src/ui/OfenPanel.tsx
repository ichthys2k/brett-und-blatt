import { useEffect, useState } from 'react';
import { RecipeBook } from '@brett-und-blatt/hud';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { OFEN_JOBS_MAX, OFEN_TIMES_MAX, type OfenArt, type OfenJob } from '@brett-und-blatt/online';
import type { ItemDef } from '@brett-und-blatt/hud/light';
import { isSurvivalItem } from '../hud';
import { ITEM_NAMES, type ItemKey } from '../kreislauf';
import { OFEN_NAMES, ofenAnzeige, ofenRecipeDef, ofenRecipesOf } from '../ofen';

/*
 * Fenster eines Ofens (Etappe 5, #1802): Rezeptbuch mit Warteschlange und Restzeit, darüber Fertiges zum Abholen. Der Ofen
 * arbeitet weiter, wenn das Fenster zu ist; nichts verbrennt und nichts verfällt.
 */
export interface OfenPanelProps {
  art: OfenArt;
  jobs: readonly OfenJob[];
  items: readonly ItemDef[];
  have: (item: string) => number;
  survival: boolean;
  /** Grund, warum gerade nichts geht (z. B. Stand noch nicht da); fehlt = bedienbar. */
  locked?: string | null;
  onAdd: (recipe: string, times: number) => void;
  onCancel: (job: string) => void;
  onCollect: () => void;
  onClose: () => void;
}

export function OfenPanel({ art, jobs, items, have, survival, locked, onAdd, onCancel, onCollect, onClose }: OfenPanelProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [jobs]);
  const view = ofenAnzeige(jobs, now);
  const recipes = ofenRecipesOf(art)
    .filter((r) => survival || !isSurvivalItem(r.makes.item))
    .map(ofenRecipeDef);
  const fertig = view.fertig.map((s) => `${s.count}× ${ITEM_NAMES[s.item as ItemKey] ?? s.item}`).join(', ');
  return (
    <KnsDialog title={OFEN_NAMES[art]} onClose={onClose} size="m" className="hud-window bub-game-panel" layerClassName="hud-window-layer" data-kloetzchen-ofen={art}>
      {locked && <p className="hud-recipe-detail-text">{locked}</p>}
      {fertig && (
        <KnsButton variant="primary" data-ofen-abholen="" disabled={Boolean(locked)} onClick={onCollect}>
          Abholen ({fertig})
        </KnsButton>
      )}
      <RecipeBook
        title={art === 'backofen' ? 'Backen' : 'Brennen'}
        recipes={recipes}
        items={items}
        have={have}
        blockerOf={(r) => {
          if (locked) return locked;
          if (jobs.length >= OFEN_JOBS_MAX) return 'Der Ofen ist voll belegt';
          const lack = r.needs.filter((n) => have(n.item) < n.count).map((n) => `${n.count - have(n.item)} ${ITEM_NAMES[n.item as ItemKey] ?? n.item}`);
          return lack.length > 0 ? `Du brauchst: ${lack.join(', ')}` : null;
        }}
        onCraft={(recipe, times) => onAdd(recipe.id, Math.min(times, OFEN_TIMES_MAX))}
        queue={view.queue}
        onCancel={(n) => {
          const id = view.ids[n - 1];
          if (id) onCancel(id);
        }}
      />
      <p className="hud-recipe-detail-text">Der Ofen arbeitet weiter, auch wenn du weggehst. Nichts verbrennt.</p>
    </KnsDialog>
  );
}

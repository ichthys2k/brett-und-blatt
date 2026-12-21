import { useState } from 'react';
import { KnsIconButton } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { IconTip } from './IconTip';
import type { HudIcon } from './light';

/*
 * Palette der Werkstatt (Strategie-UI S5 #2131): Teile nach Kategorien als Symbolkacheln, mit Suche über die Namen (ohne
 * sichtbare Beschriftung; Name, Kosten und Hinweis im Tipp). Die Palette meldet nur die Wahl; Setzen macht die Welt.
 */
export interface PaletteEntry {
  id: string;
  label: string;
  icon: HudIcon;
  category: string;
  hint?: string;
  cost?: string;
}
export interface PaletteProps {
  entries: readonly PaletteEntry[];
  categories: readonly { id: string; label: string; icon: HudIcon }[];
  selected: string | null;
  onSelect: (id: string) => void;
}

/** Einträge einer Kategorie, die zur Suche passen (Groß/Klein egal, Teilwort). */
export function paletteFilter(entries: readonly PaletteEntry[], category: string, query: string): PaletteEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((e) => (q ? e.label.toLowerCase().includes(q) : e.category === category));
}

export function Palette({ entries, categories, selected, onSelect }: PaletteProps) {
  const [category, setCategory] = useState(categories[0]?.id ?? '');
  const [query, setQuery] = useState('');
  const shown = paletteFilter(entries, category, query);
  return (
    <div className="hud-palette bub-game-panel" role="group" aria-label="Palette" data-hud-palette="">
      <div className="hud-palette-tabs" role="group" aria-label="Kategorien">
        {categories.map((c) => (
          <IconTip key={c.id} name={c.label}>
            <KnsIconButton icon={<HudIconView icon={c.icon} />} label={c.label} pressed={!query && c.id === category} className="hud-palette-tab bub-game-button" onClick={() => { setQuery(''); setCategory(c.id); }} />
          </IconTip>
        ))}
        <input className="hud-palette-search" type="search" aria-label="Teil suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="hud-palette-grid" data-hud-palette-grid="">
        {shown.map((e) => (
          <IconTip key={e.id} name={e.label} hint={e.hint} cost={e.cost}>
            <KnsIconButton icon={<HudIconView icon={e.icon} />} label={[e.label, e.cost ? `Kosten ${e.cost}` : ''].filter(Boolean).join('. ')} pressed={e.id === selected} className="hud-palette-tile bub-game-button" onClick={() => onSelect(e.id)} />
          </IconTip>
        ))}
        {!shown.length && <span className="hud-palette-empty" role="status">Nichts gefunden</span>}
      </div>
    </div>
  );
}

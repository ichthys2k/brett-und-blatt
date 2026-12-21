/*
 * Ebenen der Karte und der Bühne (Strategie-UI S2 #2128): Eine Ebene zeigt eine Art von Dingen in einer festen Farbe; ein
 * Schalter blendet sie ein oder aus. Wer ein Bauwerk zum Platzieren wählt, bekommt die passende Ebene von selbst (wie die
 * Infoansichten in Cities: Skylines). Rein, ohne DOM.
 */
export interface MapLayerDef {
  id: string;
  label: string;
  /** Die eine Farbe dieser Ebene (CSS), nie für etwas anderes benutzt. */
  color: string;
  /** Beim Start sichtbar. */
  on?: boolean;
  /** Schaltet sich ein, solange eines dieser Werkzeuge gewählt ist (z. B. `place:lager`). */
  autoFor?: readonly string[];
}

export type LayerState = Readonly<Record<string, boolean>>;

export function initialLayers(defs: readonly MapLayerDef[]): LayerState {
  return Object.fromEntries(defs.map((d) => [d.id, d.on !== false]));
}

export function toggleLayer(state: LayerState, id: string): LayerState {
  return id in state ? { ...state, [id]: !state[id] } : state;
}

/** Ebenen, die bei diesem Werkzeug zusätzlich sichtbar sind (ohne den Schalter zu ändern). */
export function visibleLayers(defs: readonly MapLayerDef[], state: LayerState, tool: string | null): string[] {
  return defs.filter((d) => state[d.id] || (tool !== null && d.autoFor?.includes(tool))).map((d) => d.id);
}

/** Prüft die Ebenen: eindeutige Kennungen, Namen, und jede Farbe gehört genau einer Ebene. */
export function layerProblems(defs: readonly MapLayerDef[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  const colors = new Map<string, string>();
  for (const d of defs) {
    if (ids.has(d.id)) out.push(`Ebene ${d.id} doppelt.`);
    ids.add(d.id);
    if (!d.label.trim()) out.push(`Ebene ${d.id}: Name fehlt.`);
    const other = colors.get(d.color.toLowerCase());
    if (other) out.push(`Ebenen ${other} und ${d.id} teilen eine Farbe.`);
    colors.set(d.color.toLowerCase(), d.id);
  }
  return out;
}

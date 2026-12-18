import type { InspectContent } from '@brett-und-blatt/ui';
import type { HudSpec, ItemDef } from './light';

/*
 * Großansicht eines Gegenstands (Abschnitt 5, `ItemInspect`): Inhalt für `CardInspect` aus `packages/ui` (Schweben 300 ms,
 * Rechtsklick, Taste `i`, langes Drücken 450 ms). Keine eigene Lupe; nur, was die Welt ohnehin zeigt.
 */
export function itemInspect(def: ItemDef | undefined, count?: number | null, categories?: HudSpec['categories'], extra?: string): InspectContent | undefined {
  if (!def) return undefined;
  const category = categories?.find((c) => c.id === def.category)?.label;
  const lines = [def.text, extra].filter((line): line is string => Boolean(line));
  return {
    title: def.name,
    ...(category ? { subtitle: category } : {}),
    ...(lines.length > 0 ? { lines } : {}),
    ...(count !== undefined && count !== null ? { stats: [{ label: 'Anzahl', value: String(count) }] } : {}),
  };
}

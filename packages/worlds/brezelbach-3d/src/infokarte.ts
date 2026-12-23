import { starCostLabel, type InfoCardData, type InfoCardRow } from '@brett-und-blatt/hud/light';
import { CATEGORY_LABELS, buildingSpecById, effectiveFootprint, type VillageRot } from './catalog';
import { canPlaceBuilding, effectiveBuildCost, findBuildingAtCell, type BuildMode, type BuildTool, type PlacedBuilding } from './village';

/*
 * Infokarte von Brezelbach 3D (HUD-Vorhaben #1964, G4 #1969), rein und ohne DOM: macht aus dem Feld unter dem Zeiger und dem
 * gewählten Werkzeug die Daten der Karte – Name, Größe, Kosten und die Sperrgründe in Worten. Sie nutzt dieselben Regeln wie das
 * Bauen selbst (`canPlaceBuilding`, `effectiveBuildCost`); die Gründe sind kurze Fassungen der Meldungen von `placeBuilding`.
 */

export interface InfoCardContext {
  tool: BuildTool;
  /** Feld unter dem Zeiger; `null`, wenn gerade keines (Zeiger weg, Spaziergang ohne Zeiger). */
  hover: readonly [number, number] | null;
  selectedTypeId: string;
  movingItemId: string | null;
  rot: VillageRot;
  items: readonly PlacedBuilding[];
  mode: BuildMode;
  stars: number;
  unlockedIds: ReadonlySet<string>;
  /** Bebaubares Land (Stadtstufe), `undefined` = alles. */
  area: number | undefined;
  /** Darf ich hier bauen (Raumleitung bzw. erlaubt)? */
  canBuild: boolean;
}

/** Kurzer Sperrgrund zu einer Meldung von `canPlaceBuilding`. */
export function shortReason(reason: string): string {
  if (reason.startsWith('Dieses Land')) return 'Dieses Land ist noch nicht bebaubar.';
  if (reason.includes('belegt')) return 'Das Feld ist schon belegt.';
  if (reason.includes('ausserhalb')) return 'Das passt nicht mehr auf die Insel.';
  if (reason.includes('Baulimit')) return 'Mehr Bauwerke passen nicht ins Dorf.';
  return reason.charAt(0).toUpperCase() + reason.slice(1).replace(/\.?$/, '.');
}

function sizeRow(gridSize: readonly [number, number], rot: VillageRot): InfoCardRow {
  const [w, d] = effectiveFootprint({ gridSize }, rot);
  return { label: 'Größe', value: `${w}×${d} Felder` };
}

/** Karte zu dem, was unter dem Zeiger liegt, oder `null` (dann zeigt die Welt keine Karte). */
export function villageInfoCard(ctx: InfoCardContext): InfoCardData | null {
  const { hover } = ctx;
  if (!hover) return null;
  const [gx, gz] = hover;

  // Bauen und Versetzen: Vorschau am Zeiger mit Größe, Kosten und Sperrgründen.
  const movingItem = ctx.tool === 'move' && ctx.movingItemId ? ctx.items.find((i) => i.id === ctx.movingItemId) : undefined;
  const placing: { typeId: string; ignoreId: string | undefined } | null = ctx.tool === 'build' ? { typeId: ctx.selectedTypeId, ignoreId: undefined } : movingItem ? { typeId: movingItem.typeId, ignoreId: movingItem.id } : null;
  if (placing) {
    const spec = buildingSpecById(placing.typeId);
    if (!spec) return null;
    const fit = canPlaceBuilding(ctx.items, placing.typeId, gx, gz, ctx.rot, placing.ignoreId, ctx.area);
    const moving = placing.ignoreId !== undefined;
    const cost = moving ? 0 : effectiveBuildCost(spec, ctx.mode, ctx.unlockedIds);
    const blocked: string[] = [];
    if (!ctx.canBuild) blocked.push('Hier darf nur die Tischleitung bauen.');
    if (!fit.ok) blocked.push(shortReason(fit.reason));
    else if (!moving && ctx.stars < cost) blocked.push(`Es fehlen ${cost - ctx.stars} ${cost - ctx.stars === 1 ? 'Stern' : 'Sterne'}.`);
    const rows: InfoCardRow[] = [sizeRow(spec.gridSize, ctx.rot)];
    if (!moving) rows.push({ label: 'Kosten', value: ctx.unlockedIds.has(spec.id) && ctx.mode === 'baukasse' ? 'frei (aus Mutschelland)' : starCostLabel(cost, ctx.mode === 'kreativ') });
    if (!moving && ctx.mode === 'baukasse') rows.push({ label: 'Deine Sterne', value: String(ctx.stars) });
    return {
      id: `plan:${ctx.tool}:${spec.id}:${ctx.rot}:${gx},${gz}`,
      kind: 'object',
      title: spec.name,
      subtitle: `${moving ? 'Versetzen' : 'Bauen'} · ${CATEGORY_LABELS[spec.category]}`,
      rows,
      blocked,
      ok: moving ? 'Hier abstellen.' : 'Passt hier.',
    };
  }

  // Drehen, Versetzen (Gebäude wählen) und Abreißen: das Gebäude auf dem Feld.
  const target = findBuildingAtCell(ctx.items, gx, gz);
  if (!target) return null;
  const spec = buildingSpecById(target.typeId);
  if (!spec) return null;
  const verb = ctx.tool === 'rotate' ? 'Antippen: um 90° drehen.' : ctx.tool === 'move' ? 'Antippen: dieses Gebäude versetzen.' : ctx.tool === 'remove' ? 'Antippen: abreißen.' : 'Mit dem Werkzeug „Drehen“, „Versetzen“ oder „Abreißen“ bearbeiten.';
  return {
    id: `haus:${target.id}:${target.rot}`,
    kind: 'object',
    title: spec.name,
    subtitle: CATEGORY_LABELS[spec.category],
    rows: [sizeRow(spec.gridSize, target.rot), { label: 'Ausrichtung', value: `${(((target.rot % 4) + 4) % 4) * 90}°` }],
    blocked: ctx.canBuild ? [] : ['Hier darf nur die Tischleitung ändern.'],
    ok: verb,
  };
}

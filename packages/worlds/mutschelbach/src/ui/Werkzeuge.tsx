import { FOREST_ITEMS, TOOL_POWER, UPGRADES, toolRecipes, upgradeBlocker, upgradeOf, waresOf } from '@brett-und-blatt/graben';
import { RecipeBook } from '@brett-und-blatt/hud';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import type { Bag, Gear } from '@brett-und-blatt/werkort';
import { useMemo } from 'react';

const BARE = { axe: 'Bäume fällst du noch mit den Händen.', hoe: 'Du gräbst noch mit den Händen.' } as const;

/** Fenster „Werkzeuge“: was man hat, was man bauen kann und was dafür noch fehlt. */
export function WerkzeugFenster({ bag, gear, onCraft, onDropWood, onClose }: { bag: Bag; gear: Gear; onCraft: (id: string) => void; onDropWood: (wares: number) => void; onClose: () => void }) {
  const recipes = useMemo(() => toolRecipes(bag, gear), [bag, gear]);
  const have = waresOf(bag, 'wood');
  const drop = Math.min(5, have);
  return (
    <KnsDialog title="Werkzeuge" size="l" onClose={onClose} actions={<KnsButton onClick={onClose}>Zurück</KnsButton>}>
      <p className="hud-recipe-detail-text" data-werkzeuge={`${gear.tools.axe}${gear.tools.hoe}`}>
        {(['axe', 'hoe'] as const).map((tool) => {
          const tier = gear.tools[tool];
          const best = UPGRADES.find((u) => u.tool === tool && u.tier === tier);
          return best ? `${best.name}: ${TOOL_POWER[tool][tier] / TOOL_POWER[tool][0]}-mal so schnell wie von Hand.` : BARE[tool];
        }).join(' ')}
      </p>
      {recipes.length > 0 && (
        <RecipeBook
          title="Bauen"
          recipes={recipes}
          items={FOREST_ITEMS}
          have={(item) => waresOf(bag, item)}
          blockerOf={(r) => {
            const upgrade = upgradeOf(r.id);
            return upgrade && upgradeBlocker(upgrade, bag);
          }}
          onCraft={(r) => onCraft(r.id)}
        />
      )}
      {have > 0 && (
        <p>
          <KnsButton onClick={() => onDropWood(drop)}>{drop} Holz ablegen</KnsButton> Du trägst {have} Holz. Abgelegtes Holz ist weg, dafür wird im Beutel Platz.
        </p>
      )}
    </KnsDialog>
  );
}

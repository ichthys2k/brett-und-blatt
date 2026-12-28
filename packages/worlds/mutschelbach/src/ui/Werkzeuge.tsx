import { TOOL_POWER, UPGRADES, openUpgrades, upgradeBlocker, waresOf } from '@brett-und-blatt/graben';
import { KnsActionRow, KnsButton, KnsDialog, KnsInfoRow } from '@brett-und-blatt/ui';
import type { Bag, Gear } from '@brett-und-blatt/werkort';

const WORK = { axe: 'Bäume fällen', hoe: 'Graben' } as const;
/** So viel Holz legt ein Druck auf den Knopf ab. */
const DROP = 5;

/** Fenster „Werkzeuge“: was man hat, was man bauen kann und was dafür noch fehlt. */
export function WerkzeugFenster({ bag, gear, onCraft, onDropWood, onClose }: { bag: Bag; gear: Gear; onCraft: (id: string) => void; onDropWood: (wares: number) => void; onClose: () => void }) {
  const wood = waresOf(bag, 'wood');
  return (
    <KnsDialog title="Werkzeuge" onClose={onClose} actions={<KnsButton onClick={onClose}>Zurück</KnsButton>}>
      <div data-werkzeuge="">
        {openUpgrades(gear).map((u) => {
          const blocker = upgradeBlocker(u, bag);
          return (
            <KnsActionRow
              key={u.id}
              label={u.name}
              hint={`${u.text} ${blocker ?? `Kostet ${u.needs.map((n) => `${n.count} ${n.name}`).join(' und ')}.`}`}
              action="Bauen"
              variant={blocker ? 'secondary' : 'primary'}
              disabled={blocker !== null}
              onAction={() => onCraft(u.id)}
            />
          );
        })}
        {(['axe', 'hoe'] as const).map((tool) => {
          const tier = gear.tools[tool];
          const best = UPGRADES.find((u) => u.tool === tool && u.tier === tier);
          return <KnsInfoRow key={tool} label={WORK[tool]} hint={best ? `${TOOL_POWER[tool][tier] / TOOL_POWER[tool][0]}-mal so schnell wie von Hand` : 'Noch ohne Werkzeug'} value={best?.name ?? 'Hände'} />;
        })}
        {wood > 0 && <KnsActionRow label={`Holz im Beutel: ${wood}`} hint="Abgelegtes Holz ist weg, dafür wird im Beutel Platz." action={`${Math.min(DROP, wood)} ablegen`} onAction={() => onDropWood(DROP)} />}
      </div>
    </KnsDialog>
  );
}

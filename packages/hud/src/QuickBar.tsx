import { KnsIconButton } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { IconTip } from './IconTip';
import type { DeckCommand } from './light';

/*
 * Schnellleiste (Strategie-UI S3 #2129): eine Reihe mit höchstens sechs anpinnbaren Befehlen. Die Welt entscheidet, welche
 * Befehle angeheftet sind (`pinned`, Kennungen aus dem Raster); Umschalt + 1 bis 6 löst sie aus (Aufrufer).
 */
export const QUICK_BAR_MAX = 6;
export interface QuickBarProps {
  /** Alle Befehle des Modus, aus denen angeheftet wird. */
  commands: readonly DeckCommand[];
  pinned: readonly string[];
  onCommand: (command: DeckCommand) => void;
}

export function QuickBar({ commands, pinned, onCommand }: QuickBarProps) {
  const shown = pinned.slice(0, QUICK_BAR_MAX).map((id) => commands.find((c) => c.id === id)).filter((c): c is DeckCommand => !!c);
  return (
    <div className="hud-qbar bub-game-panel" role="group" aria-label="Schnellleiste" data-hud-qbar="">
      {shown.map((c, i) => (
        <IconTip key={c.id} name={c.label} keyLabel={`⇧${i + 1}`} hint={c.hint} why={c.disabled ? c.reason : undefined}>
          <KnsIconButton icon={<HudIconView icon={c.icon} />} label={[c.label, c.disabled ? c.reason : ''].filter(Boolean).join('. ')} aria-disabled={c.disabled || undefined} className="hud-qbar-button bub-game-button" onClick={() => !c.disabled && onCommand(c)} />
        </IconTip>
      ))}
    </div>
  );
}

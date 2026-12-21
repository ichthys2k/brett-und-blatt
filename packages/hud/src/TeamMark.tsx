import { HudIconView } from './HudIconView';
import { SYMBOL_NAMES, symbolIcon } from './light';

/* Teamzeichen neben der Teamfarbe (Farbe ist nie das einzige Merkmal): Strichsymbol, sonst das Schriftzeichen selbst. */
export function TeamMark({ mark, color }: { mark: string; color: string }) {
  return (
    <span className="hud-teammark" style={{ background: color }} aria-hidden="true">
      {SYMBOL_NAMES.includes(mark) ? <HudIconView icon={symbolIcon(mark)} /> : mark}
    </span>
  );
}

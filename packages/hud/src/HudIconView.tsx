import { Icon, IconPlaceholder, hasSprite, type IconName } from '@brett-und-blatt/ui';
import type { HudIcon } from './light';

/** Symbol eines Gegenstands oder einer Aktion: Farbfeld, Zeichen der Symbolschrift oder Bild (nie größer als die Datei). */
export function HudIconView({ icon, size }: { icon: HudIcon | null | undefined; size?: number }) {
  if (!icon) return <span className="hud-icon hud-icon-empty" aria-hidden="true" />;
  if (icon.kind === 'swatch') return <span className="hud-icon hud-swatch" style={{ backgroundColor: icon.color }} aria-hidden="true" />;
  if (icon.kind === 'glyph') {
    return hasSprite(icon.name) ? <Icon name={icon.name as IconName} className="hud-icon hud-glyph" {...(size ? { size } : {})} /> : <IconPlaceholder className="hud-icon hud-glyph" {...(size ? { size } : {})} />;
  }
  return <img className="hud-icon hud-image" src={icon.src} alt="" draggable={false} />;
}

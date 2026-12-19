import { Icon, IconPlaceholder, hasSprite, type IconName } from '@brett-und-blatt/ui';
import { itemIconUrl, useIconStyle } from '@brett-und-blatt/ui/farbig';
import type { HudIcon } from './light';

/** Symbol eines Gegenstands oder einer Aktion: Farbfeld, Zeichen der Symbolschrift, farbiges Mini-Icon oder Bild (nie größer als die Datei). */
export function HudIconView({ icon, size }: { icon: HudIcon | null | undefined; size?: number }) {
  const style = useIconStyle();
  if (!icon) return <span className="hud-icon hud-icon-empty" aria-hidden="true" />;
  if (icon.kind === 'swatch') return <span className="hud-icon hud-swatch" style={{ backgroundColor: icon.color }} aria-hidden="true" />;
  if (icon.kind === 'glyph') {
    return hasSprite(icon.name) ? <Icon name={icon.name as IconName} className="hud-icon hud-glyph" {...(size ? { size } : {})} /> : <IconPlaceholder className="hud-icon hud-glyph" {...(size ? { size } : {})} />;
  }
  if (icon.kind === 'item') {
    const url = itemIconUrl(icon.name, style);
    if (!url) return <IconPlaceholder className="hud-icon hud-glyph" {...(size ? { size } : {})} />;
    return <img className="hud-icon hud-image hud-item" src={url} alt="" draggable={false} decoding="async" {...(size ? { width: size, height: size } : {})} />;
  }
  return <img className="hud-icon hud-image" src={icon.src} alt="" draggable={false} />;
}

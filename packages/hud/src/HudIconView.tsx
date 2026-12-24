import { Icon, IconPlaceholder, hasSprite, type IconName } from '@brett-und-blatt/ui';
import { itemIconUrl, useItemIconSet, useStickerLook, type ItemIconSet } from '@brett-und-blatt/ui/farbig';
import type { HudIcon } from './light';

/** Symbol eines Gegenstands oder einer Aktion: Farbfeld, Zeichen der Symbolschrift, farbiges Mini-Icon oder Bild (nie größer als die Datei). */
export function HudIconView({ icon, size }: { icon: HudIcon | null | undefined; size?: number }) {
  if (!icon) return <span className="hud-icon hud-icon-empty" aria-hidden="true" />;
  if (icon.kind === 'swatch') return <span className="hud-icon hud-swatch" style={{ backgroundColor: icon.color }} aria-hidden="true" />;
  if (icon.kind === 'glyph') {
    return hasSprite(icon.name) ? <Icon name={icon.name as IconName} className="hud-icon hud-glyph" {...(size ? { size } : {})} /> : <IconPlaceholder className="hud-icon hud-glyph" {...(size ? { size } : {})} />;
  }
  if (icon.kind === 'item') return <HudItemIcon name={icon.name} {...(size ? { size } : {})} />;
  if (icon.mask) return <span className="hud-icon hud-mask" style={{ maskImage: `url("${icon.src}")`, WebkitMaskImage: `url("${icon.src}")` }} aria-hidden="true" />;
  return <img className="hud-icon hud-image" src={icon.src} alt="" draggable={false} />;
}

/** Element für ein farbiges Mini-Icon im gegebenen Symbolsatz: Bild in der Größenstufe zur Anzeigegröße oder Platzhalter. */
export function itemIconElement(name: string, size: number | undefined, iconSet: ItemIconSet) {
  const url = itemIconUrl(name, size, iconSet);
  if (!url) return <IconPlaceholder className="hud-icon hud-glyph" {...(size ? { size } : {})} />;
  return <img className="hud-icon hud-image hud-item" src={url} alt="" draggable={false} decoding="async" {...(size ? { width: size, height: size } : {})} />;
}

/** Farbiges Mini-Icon im vom Spieler gewählten Symbolsatz (Optionen → Aussehen → Symbole); wechselt sofort mit. */
function HudItemIcon({ name, size }: { name: string; size?: number }) {
  const [iconSet] = useItemIconSet();
  useStickerLook();
  return itemIconElement(name, size, iconSet);
}

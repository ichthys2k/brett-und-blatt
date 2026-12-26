import { Icon, IconPlaceholder, hasSprite, type IconName } from '@brett-und-blatt/ui';
import { itemIconUrl, stickerFrom, useItemIconSet, useStickerLook, type ItemIconSet } from '@brett-und-blatt/ui/farbig';
import { symbolSticker, type HudIcon } from './light';

/** Symbol eines Gegenstands oder einer Aktion: Farbfeld, Zeichen der Symbolschrift, farbiges Mini-Icon oder Bild (nie größer als die Datei). */
export function HudIconView({ icon, size }: { icon: HudIcon | null | undefined; size?: number }) {
  if (!icon) return <span className="hud-icon hud-icon-empty" aria-hidden="true" />;
  if (icon.kind === 'swatch') return <span className="hud-icon hud-swatch" style={{ backgroundColor: icon.color }} aria-hidden="true" />;
  if (icon.kind === 'glyph') {
    return hasSprite(icon.name) ? <Icon name={icon.name as IconName} className="hud-icon hud-glyph" {...(size ? { size } : {})} /> : <IconPlaceholder className="hud-icon hud-glyph" {...(size ? { size } : {})} />;
  }
  if (icon.kind === 'item') return <HudItemIcon name={icon.name} {...(size ? { size } : {})} />;
  if (icon.symbol) return <HudSymbolIcon name={icon.symbol} src={icon.src} />;
  if (icon.mask) return <span className="hud-icon hud-mask" style={{ maskImage: `url("${icon.src}")`, WebkitMaskImage: `url("${icon.src}")` }} aria-hidden="true" />;
  return <img className="hud-icon hud-image" src={icon.src} alt="" draggable={false} />;
}

/** Befehlssymbol: als Maske in Textfarbe, im Aussehen „Sticker“ farbig mit Stanzrand. */
function HudSymbolIcon({ name, src }: { name: string; src: string }) {
  const parts = useStickerLook() ? symbolSticker(name) : null;
  if (!parts) return <span className="hud-icon hud-mask" style={{ maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")` }} aria-hidden="true" />;
  const body = stickerFrom(parts[0], parts[1], parts[2], '');
  return <svg className="hud-icon hud-symbol-sticker" viewBox="-3 -3 30 30" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: body }} />;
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

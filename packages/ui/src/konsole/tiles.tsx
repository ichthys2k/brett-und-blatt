import { iconNode } from "../icons";
import type { AnchorHTMLAttributes, ReactNode, WheelEvent as ReactWheelEvent } from 'react';

export interface KnsTileProps extends Omit<AnchorHTMLAttributes<HTMLElement>, 'title' | 'onClick'> {
  /** Ziel als Link … */
  href?: string;
  /** … oder Aktion als Knopf. */
  onActivate?: () => void;
  /** Hintergrundbild (Kulisse); Text wird dann hell auf dunklem Verlauf. */
  image?: string;
  /** Wappen, Bild oder Emoji in der Mitte. */
  art: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  /** Abzeichen oben links (z. B. Controller-Eignung). */
  badge?: ReactNode;
  /** Zeichen oben rechts (z. B. Stern für Lieblingsspiele). */
  mark?: ReactNode;
  /** `link` = Verweis-Kachel mit zweizeiligem Hinweis statt Meta. */
  variant?: 'game' | 'link';
  /** Vorschau über der ganzen Kachel, z. B. ein kurzer Clip (#720); der Text bleibt darüber lesbar. */
  preview?: ReactNode;
}

/**
 * Grundform der Kachel (#636). Die ganze Kachel ist Link oder Knopf; der Vorleser-Text kommt aus `aria-label`
 * (sonst Titel), die sichtbaren Texte sind dann ausgeblendet für den Vorleser.
 */
export function KnsTile({ href, onActivate, image, art, title, meta, badge, mark, variant = 'game', preview, className = '', style, ...rest }: KnsTileProps) {
  const classes = ['kns-tile', variant === 'link' ? 'kns-linktile' : '', preview ? 'kns-tile-previewing' : '', className].filter(Boolean).join(' ');
  const content = (
    <>
      <span className="kns-tile-art" aria-hidden="true">
        {iconNode(art)}
      </span>
      {preview && (
        <span className="kns-tile-preview" aria-hidden="true">
          {preview}
        </span>
      )}
      {badge && (
        <span className="kns-grade" aria-hidden="true">
          {badge}
        </span>
      )}
      {mark && (
        <span className="kns-tile-star" aria-hidden="true">
          {mark}
        </span>
      )}
      <span className="kns-tile-text" aria-hidden={rest['aria-label'] ? true : undefined}>
        <span className="kns-tile-name">{title}</span>
        {meta && <span className={variant === 'link' ? 'kns-tile-meta kns-linktile-hint' : 'kns-tile-meta'}>{meta}</span>}
      </span>
    </>
  );
  const shared = {
    className: classes,
    'data-image': image ? '' : undefined,
    style: image ? { ...style, backgroundImage: `url("${image}")` } : style,
  };
  if (href) {
    return (
      <a href={href} {...shared} {...rest}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onActivate} {...shared} {...(rest as Record<string, unknown>)}>
      {content}
    </button>
  );
}

/**
 * Ohne Scrollbalken (bewusst ausgeblendet, siehe CSS) ließ sich ein Regal mit der Maus nicht nach rechts scrollen: Das
 * senkrechte Mausrad wirkt sonst nur auf das Fenster darüber, die Reihe selbst reagiert nur auf Wischen, Ziehen oder
 * Shift+Rad. `shelfWheelDelta` lenkt ein überwiegend senkrechtes Rad in Scrollen nach rechts/links um – aber nur,
 * solange das Regal dorthin noch etwas zu zeigen hat; am jeweiligen Ende läuft das Scrollen normal zum Fenster weiter.
 * `null` heißt: nichts tun (zu wenig Inhalt oder eher waagrechtes Rad/Trackpad, das schon funktioniert).
 */
export function shelfWheelDelta(row: { scrollLeft: number; scrollWidth: number; clientWidth: number }, deltaX: number, deltaY: number): number | null {
  if (Math.abs(deltaY) <= Math.abs(deltaX)) return null;
  const max = row.scrollWidth - row.clientWidth;
  if (max <= 0) return null;
  const next = Math.min(max, Math.max(0, row.scrollLeft + deltaY));
  return next === row.scrollLeft ? null : next;
}

/** Regal (#636): Überschrift und eine waagrecht rollende Reihe von Kacheln (`<li>`-Kinder). */
export function KnsShelf({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode }) {
  const onWheel = (e: ReactWheelEvent<HTMLUListElement>) => {
    const row = e.currentTarget;
    const next = shelfWheelDelta(row, e.deltaX, e.deltaY);
    if (next === null) return;
    e.preventDefault();
    row.scrollLeft = next;
  };
  return (
    <section className="kns-shelf">
      <h2 className="kns-shelf-head">{title}</h2>
      {subtitle && <p className="kns-shelf-sub">{subtitle}</p>}
      <ul className="kns-shelf-row" onWheel={onWheel}>
        {children}
      </ul>
    </section>
  );
}

/** Kachelraster (#636); Kinder sind `<li>` mit je einer Kachel. */
export function KnsGrid({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul className={`kns-grid ${className}`.trim()} aria-label={label}>
      {children}
    </ul>
  );
}

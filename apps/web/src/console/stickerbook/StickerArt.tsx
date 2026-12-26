import { iconNode, stickerBody } from '@brett-und-blatt/ui';
import bronzeUrl from '../../assets/sticker/ehrung/pokal-bronze.svg?no-inline';
import goldUrl from '../../assets/sticker/ehrung/pokal-gold.svg?no-inline';
import silverUrl from '../../assets/sticker/ehrung/pokal-silber.svg?no-inline';
import { crestUrl } from '../../lib/crest';
import type { Sticker, StickerArt as Art } from '../../lib/stickerbook/catalog';
import { tileStickerUrl } from '../../lib/tileSticker';

/* Die Bilder der Sticker: nur vorhandene Grafiken (Kachel-Aufkleber, Symbole, Pokale), nichts neu Erzeugtes. */

const TROPHY = { bronze: bronzeUrl, silver: silverUrl, gold: goldUrl };

function picture(art: Art) {
  switch (art.kind) {
    case 'trophy':
      return <img src={TROPHY[art.tier]} alt="" loading="lazy" />;
    case 'game': {
      const url = tileStickerUrl(art.gameId) ?? crestUrl(art.gameId);
      return url ? <img src={url} alt="" loading="lazy" /> : <span className="kns-sb-emoji">{iconNode(art.emoji)}</span>;
    }
    case 'symbol': {
      const body = stickerBody(art.name);
      // Der Inhalt stammt aus dem erzeugten Symbolsatz im Code, nie aus Eingaben.
      return body ? <svg viewBox="-3 -3 30 30" dangerouslySetInnerHTML={{ __html: body }} /> : null;
    }
    default:
      return <span className="kns-sb-emoji">{art.emoji}</span>;
  }
}

/** Ein runder Aufkleber mit weißem Stanzrand und Tuschekontur. */
export function StickerArt({ art, size = 'm' }: { art: Art; size?: 'm' | 'l' | 's' }) {
  const color = 'color' in art && art.color ? art.color : 'cream';
  return (
    <span className={`kns-sb-art kns-sb-art-${size} kns-sb-${color}`} aria-hidden="true">
      {picture(art)}
      {art.kind === 'symbol' && art.badge && <span className="kns-sb-num">{art.badge}</span>}
    </span>
  );
}

/** Feste, leichte Schräglage je Sticker, damit es wie von Hand geklebt aussieht. */
export const tiltOf = (sticker: Pick<Sticker, 'id'>): number => ([...sticker.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 9) - 4;

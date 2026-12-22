import { usePastry } from '../../lib/brezelbachStore';
import { pastryUrl } from './art';

/** Das gewählte Gebäck für die Kacheln auf Startseite und Bibliothek (#827, #2215). */
export function BrezelbachTileArt() {
  return <img src={pastryUrl(usePastry())} alt="" decoding="async" width={96} height={96} />;
}

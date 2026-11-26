import type { Building, BuildingId } from '@brett-und-blatt/brezelbach';
import type { ReactNode } from 'react';

/*
 * Bilder von Brezelbach. Die gemalten Bilder (Backstube, Brezel, Laugenbrezel, 14 Gebäude) kommen mit #827; bis dahin
 * stehen Emojis da. Sind die Bilder da, trägt man sie hier ein – die Seite muss sich nicht ändern.
 */

type ArtKind = 'backdrop' | 'pretzel' | 'lye-pretzel';

/** Gemalte Bilder je Art bzw. Gebäude (Pfade unter `apps/web/public/`); leer, bis #827 fertig ist. */
const PAINTED: Partial<Record<ArtKind, string>> = {};
const PAINTED_BUILDINGS: Partial<Record<BuildingId, string>> = {};

const base = import.meta.env.BASE_URL;
const EMOJI: Record<ArtKind, string> = { backdrop: '', pretzel: '🥨', 'lye-pretzel': '🥨' };

/** Kulisse, Brezel oder Laugenbrezel. */
export function BrezelbachArt({ kind }: { kind: ArtKind }) {
  const src = PAINTED[kind];
  if (kind === 'backdrop') return src ? <img className="bzb-backdrop" src={`${base}${src}`} alt="" decoding="async" /> : <span className="bzb-backdrop bzb-backdrop-plain" aria-hidden="true" />;
  return src ? <img className="bzb-art-img" src={`${base}${src}`} alt="" decoding="async" /> : <span className="bzb-art-emoji">{EMOJI[kind]}</span>;
}

/** Bild eines Gebäudes für die Liste. */
export function buildingArt(building: Building): ReactNode {
  const src = PAINTED_BUILDINGS[building.id];
  return src ? <img className="bzb-building-img" src={`${base}${src}`} alt="" decoding="async" /> : building.emoji;
}

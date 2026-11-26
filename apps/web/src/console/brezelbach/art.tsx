import type { Building, BuildingId } from '@brett-und-blatt/brezelbach';
import type { ReactNode } from 'react';

/*
 * Bilder von Brezelbach (#827, Manifest `scripts/grafik/manifeste/brezelbach.json`): Kulisse Backstube, Brezel,
 * Laugenbrezel und 14 Gebäude unter `apps/web/src/assets/brezelbach/<motiv>.webp`. Was dort liegt, wird genommen;
 * fehlt ein Bild, steht das Emoji da.
 */

const FILES = import.meta.glob<string>('../../assets/brezelbach/*.webp', { eager: true, query: '?url', import: 'default' });
const byName = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]));

/** Motiv-Kennung im Manifest je Gebäude. */
const BUILDING_MOTIF: Record<BuildingId, string> = {
  'dough-bowl': 'teigschuessel',
  oven: 'backofen',
  'pretzel-shop': 'brezelstube',
  mill: 'muehle',
  saltworks: 'salzsiederei',
  beehive: 'bienenhaus',
  'market-stall': 'marktstand',
  tavern: 'taverne',
  monastery: 'kloster',
  bridge: 'bruecke',
  fair: 'jahrmarkt',
  'castle-kitchen': 'burgkueche',
  'dragon-oven': 'drachenofen',
  'royal-bakery': 'hofbaeckerei',
};

type ArtKind = 'backdrop' | 'pretzel' | 'lye-pretzel';
const KIND_MOTIF: Record<ArtKind, string> = { backdrop: 'backstube', pretzel: 'brezel', 'lye-pretzel': 'laugenbrezel' };

/** Kulisse, Brezel oder Laugenbrezel. */
export function BrezelbachArt({ kind }: { kind: ArtKind }) {
  const src = byName.get(KIND_MOTIF[kind]);
  if (kind === 'backdrop') return src ? <img className="bzb-backdrop" src={src} alt="" decoding="async" /> : <span className="bzb-backdrop bzb-backdrop-plain" aria-hidden="true" />;
  return src ? <img className="bzb-art-img" src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-art-emoji">🥨</span>;
}

/** Bild eines Gebäudes für die Liste. */
export function buildingArt(building: Building): ReactNode {
  const src = byName.get(BUILDING_MOTIF[building.id]);
  return src ? <img className="bzb-building-img" src={src} alt="" decoding="async" /> : building.emoji;
}

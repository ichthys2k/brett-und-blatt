import { seasonFor, type Building, type BuildingId, type Pastry, type SeasonEvent } from '@brett-und-blatt/brezelbach';
import { isStickerLook } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { usePastry } from '../../lib/brezelbachStore';

/*
 * Bilder von Brezelbach (#827, Manifest `scripts/grafik/manifeste/brezelbach.json`): Kulisse Backstube, Klickgebäck
 * und 14 Gebäude unter `apps/web/src/assets/brezelbach/<motiv>.webp`. Was dort liegt, wird genommen;
 * fehlt ein Bild, steht das Emoji da.
 */

import abbotUrl from '../../../../../packages/games/marketplace/src/ui/figures/abbot.webp';
import heraldUrl from '../../../../../packages/games/marketplace/src/ui/figures/herald.webp';
import jesterUrl from '../../../../../packages/games/marketplace/src/ui/figures/jester.webp';
import kingUrl from '../../../../../packages/games/marketplace/src/ui/figures/king.webp';

const FILES = import.meta.glob<string>('../../assets/brezelbach/*.webp', { eager: true, query: '?url', import: 'default' });
const MUTSCHEL_FILES = import.meta.glob<string>('../../assets/mutschel/*.webp', { eager: true, query: '?url', import: 'default' });
const STICKERS = import.meta.glob<string>('../../assets/sticker/brezelbach/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const MUTSCHEL_STICKERS = import.meta.glob<string>('../../assets/sticker/mutschel/*.svg', { eager: true, query: '?no-inline', import: 'default' });
/** Reutlinger Mutschel (#2081): Bilder der Epochen und der Mutschel selbst unter `assets/mutschel/<name>.webp`. */
export const mutschelUrl = (name: string): string | undefined =>
  (isStickerLook() ? MUTSCHEL_STICKERS[`../../assets/sticker/mutschel/${name}.svg`] : undefined) ?? MUTSCHEL_FILES[`../../assets/mutschel/${name}.webp`];

// Im Aussehen „Sticker“ steht statt des gemalten Bilds ein Aufkleber; gewählt wird beim Zeigen.
const byName = {
  get: (name: string): string | undefined => (isStickerLook() ? STICKERS[`../../assets/sticker/brezelbach/${name}.svg`] : undefined) ?? FILES[`../../assets/brezelbach/${name}.webp`],
};

/**
 * Bild des gewählten Klickgebäcks (#2215, Tabelle `PASTRIES`); in der Weihnachtssaison das eigene Bild, falls es eines gibt.
 */
export function pastryUrl(pastry: Pastry, festive = false): string | undefined {
  const url = (name: string) => (pastry.id === 'mutschel' ? mutschelUrl(name) : byName.get(name));
  return (festive && pastry.festiveImage ? url(pastry.festiveImage) : undefined) ?? url(pastry.image);
}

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
  'bake-academy': 'brezelakademie',
  'star-tower': 'sternenturm',
};

type ArtKind = 'backdrop' | 'pretzel' | 'golden-pretzel';

/** Kulisse, Klickgebäck oder goldenes Gebäck (dasselbe Bild mit goldenem Filter). */
export function BrezelbachArt({ kind, event }: { kind: ArtKind; event?: SeasonEvent | null }) {
  const pastry = usePastry();
  if (kind === 'backdrop') {
    // Die Kulisse folgt der Jahreszeit (#846); in der Weihnachtssaison (#887) die Weihnachtsbäckerei.
    const src = (event === 'weihnacht' ? byName.get('backstube-weihnacht') : undefined) ?? byName.get(`backstube-${seasonFor(new Date())}`) ?? byName.get('backstube');
    return src ? <img className="bzb-backdrop" src={src} alt="" decoding="async" /> : <span className="bzb-backdrop bzb-backdrop-plain" aria-hidden="true" />;
  }
  const golden = kind === 'golden-pretzel';
  const src = pastryUrl(pastry, !golden && event === 'weihnacht');
  if (!src) return <span className={golden ? 'bzb-art-emoji bzb-art-golden' : 'bzb-art-emoji'}>✴</span>;
  return <img className={golden ? 'bzb-art-img bzb-art-golden' : 'bzb-art-img'} src={src} alt="" decoding="async" draggable={false} />;
}

/** Adresse des freigestellten Bilds eines Gebäudes (für die Dorfszene, #864); `undefined`, wenn es keins gibt. */
export function buildingImageUrl(id: BuildingId): string | undefined {
  // Mutschelstube und Mutschelakademie (#2081) tragen die Mutschel statt der Brezel im Bild.
  if (id === 'pretzel-shop') return mutschelUrl('mutschelstube') ?? byName.get(BUILDING_MOTIF[id]);
  if (id === 'bake-academy') return mutschelUrl('mutschelakademie') ?? byName.get(BUILDING_MOTIF[id]);
  return byName.get(BUILDING_MOTIF[id]);
}

/** Verschneite Fassung eines Gebäudes für die Weihnachtssaison (Schnee auf den Dächern, Bild je Gebäude); `undefined`, solange sie fehlt. */
export function buildingSnowUrl(id: BuildingId): string | undefined {
  // Die alte Winterfassung der Brezelstube zeigt Brezeln; bis es eine Mutschel-Fassung gibt, bleibt das normale Bild (#2081).
  if (id === 'pretzel-shop' && mutschelUrl('mutschelstube')) return undefined;
  return byName.get(`${BUILDING_MOTIF[id]}-schnee`);
}

/** Bild vom Weg der Weihnachtsgeschichte: `pilger` (Maria und Josef mit Esel), `koenige` (auf Kamelen) oder `stall`; ohne Bild das Emoji. */
export function wayArt(name: 'pilger' | 'koenige' | 'stall', emoji: string): ReactNode {
  const src = byName.get(`weg-${name}`);
  return src ? <img className="bzb-way-img" src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-art-emoji">{emoji}</span>;
}

/** Bild für den Stall im Dorfbild (`stall-leer`, `stall-krippe`, `weg-pilger`, `weg-koenige`, `stern-bethlehem`, `krippe-engel`, `krippe-hirte-lamm`); `undefined`, solange es fehlt. */
export function nativityUrl(name: string): string | undefined {
  return byName.get(name);
}

/** Adresse des Stadtrand-Bilds einer Stufe des Stadtrechts (#873); `undefined`, solange das Bild fehlt. */
export function villageRankUrl(motif: string): string | undefined {
  return byName.get(motif);
}

/** Adresse der Dorflandschaft einer Jahreszeit oder (#887) `weihnacht`; `undefined`, solange das Bild fehlt. */
export function villageBackdropUrl(season: string): string | undefined {
  return byName.get(`dorf-${season}`);
}

/**
 * Adresse der Kulisse eines laufenden Festes (#959, `kulisse-<fest>`: fasching, ostern, mai, sommer, herbst, martin);
 * `undefined`, solange das Bild fehlt, dann bleibt die Jahreszeit-Kulisse.
 */
export function festBackdropUrl(fest: string): string | undefined {
  return byName.get(`kulisse-${fest}`);
}

/** Adresse des Dorfschilds (#942, #959) hinter dem Namen der Backstube; `undefined`, solange das Bild fehlt, dann zeichnet es das CSS. */
export function villageSignUrl(): string | undefined {
  return byName.get('dorfschild');
}

/** Sauerteig-Topf (#928, #959); ohne Bild das Emoji. */
export function jarArt(): ReactNode {
  const src = byName.get('sauerteig-topf');
  return src ? <img className="bzb-jar-img" src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-art-emoji">🫙</span>;
}

/** Abzeichen einer Gebäudestufe (#959): Bronze ab Stufe 1, Silber ab 4, Gold ab 7, Krone auf der höchsten; `undefined`, solange das Bild fehlt oder bei Stufe 0. */
export function levelBadgeUrl(level: number): string | undefined {
  if (level < 1) return undefined;
  return byName.get(level >= 10 ? 'stufe-krone' : level >= 7 ? 'stufe-gold' : level >= 4 ? 'stufe-silber' : 'stufe-bronze');
}

/** Adresse einer Ebene mit Weihnachtsschmuck für die Gebäude (#887): `schneehaube` oder `lichterkette`. */
export function festiveLayerUrl(name: 'lichterkette'): string | undefined {
  return byName.get(name);
}

/** Bild eines Gebäudes für die Liste. */
export function buildingArt(building: Building): ReactNode {
  const src = byName.get(BUILDING_MOTIF[building.id]);
  return src ? <img className="bzb-building-img" src={src} alt="" decoding="async" /> : building.emoji;
}

/** Porträts der Bewohner (#836): neue unter `assets/brezelbach/bewohner/`, Ausrufer, Abt, Narr und König aus dem Marktplatz. */
const RESIDENT_FILES = import.meta.glob<string>('../../assets/brezelbach/bewohner/*.webp', { eager: true, query: '?url', import: 'default' });
const RESIDENT_STICKERS = import.meta.glob<string>('../../assets/sticker/brezelbach/bewohner/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const marketByName = new Map<string, string>([
  ['herald', heraldUrl],
  ['abbot', abbotUrl],
  ['jester', jesterUrl],
  ['king', kingUrl],
]);

/** Porträt eines Bewohners; ohne Bild das Emoji. */
export function residentArt(id: string, emoji: string): ReactNode {
  const src =
    (isStickerLook() ? RESIDENT_STICKERS[`../../assets/sticker/brezelbach/bewohner/${id}.svg`] : undefined) ??
    RESIDENT_FILES[`../../assets/brezelbach/bewohner/${id}.webp`] ??
    marketByName.get(id);
  return src ? <img className="bzb-resident-img" src={src} alt="" decoding="async" /> : <span className="bzb-art-emoji">{emoji}</span>;
}

/** Bild einer Sorte Weihnachtsgebäck (W4, #889); ohne Bild das Emoji. */
export function treatArt(id: string, emoji: string): ReactNode {
  const src = byName.get(`gebaeck-${id}`);
  return src ? <img className="bzb-treat-img" src={src} alt="" decoding="async" /> : <span className="bzb-art-emoji">{emoji}</span>;
}

/** Bild einer Stufe des Nikolaus (W5, #890); ohne Bild das Emoji. */
export function santaArt(step: number, emoji: string): ReactNode {
  const src = byName.get(`nikolaus-${step}`);
  return src ? <img className="bzb-santa-img" src={src} alt="" decoding="async" /> : <span className="bzb-art-emoji">{emoji}</span>;
}

/** Bild einer Etappe der Weihnachtsgeschichte (W8, #893), `szene-…`; ohne Bild nichts. */
export function storyArt(scene: string): ReactNode {
  const src = byName.get(scene);
  return src ? <img className="bzb-story-img" src={src} alt="" decoding="async" /> : null;
}

/** Bild einer Krippenfigur (W8); ohne Bild das Emoji. */
export function cribArt(id: string, emoji: string): ReactNode {
  const src = byName.get(`krippe-${id}`);
  return src ? <img className="bzb-crib-img" src={src} alt="" decoding="async" /> : <span className="bzb-art-emoji">{emoji}</span>;
}

/** Bild eines Fundstücks eines Festes (#959, `<fest>-<fundstück>`, z. B. `ostern-ei-baker`, `fasching-maske-1`); ohne Bild das Emoji. */
export function festItemArt(fest: string, item: string, emoji: string): ReactNode {
  const src = byName.get(`${fest}-${item}`);
  return src ? <img className="bzb-fest-img" src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-art-emoji">{emoji}</span>;
}

/** Symbol einer Entdeckung auf der Karte (#985, `entdeckung-<id>`); ohne gemaltes Bild das Emoji. */
export function discoveryArt(id: string, emoji: string): ReactNode {
  const src = byName.get(`entdeckung-${id}`);
  return src ? <img className="bzb-map-img" src={src} alt="" decoding="async" draggable={false} /> : <span className="bzb-art-emoji">{emoji}</span>;
}

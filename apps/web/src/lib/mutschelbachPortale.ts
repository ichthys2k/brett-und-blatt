import type { OpenRoomListing } from '@brett-und-blatt/online';
import { VR_APP_URL, RUMPELPFAD_ID } from './dreiD';
import { paths } from './router';
import { portalSpielende } from './dorfPortale';

/*
 * Portale der Stadt Mutschelbach (Hauptlobby, Refs #2161), reine Logik ohne Oberfläche. Die Kennungen sind der feste
 * Vertrag mit der Bühne (`packages/worlds/mutschelbach`): sie benennt ihre Portale damit, die Web-App liefert Name,
 * Zeichen, Ziel und Schildtext. Gruppen sind die Stadtviertel: Abenteuerviertel (3D-Spiele), Forschungslabor
 * (Experimente) und Lernen.
 */

export type StadtPortalGruppe = 'abenteuer' | 'labor' | 'lernen' | 'ortschaft';

export interface StadtPortal {
  id: string;
  name: string;
  symbol: string;
  /** Ziel: eine Seite dieser App (`#/…`) oder, bei `extern`, eine fremde Adresse. */
  href: string;
  gruppe: StadtPortalGruppe;
  /** Die Kennung in der Liste offener Runden (`hub`), falls das Ziel Online-Runden hat. */
  hub?: string;
  /** Kurze Art des Ziels fürs Schild. */
  art: string;
  /** Unfertige Welt: das Schild sagt es. */
  experiment?: boolean;
  /** Fremde Seite in neuem Tab (nur die VR-App). */
  extern?: boolean;
}

/**
 * Jugendschutz (`docs/jugendschutz.md`): Alle Ziele der Stadt sind geprüft; die VR-App ist die einzige fremde Seite
 * und öffnet erst nach Rückfrage in einem neuen Tab.
 */
export const STADT_PORTALE: readonly StadtPortal[] = [
  { id: 'kloetzchenland', name: 'Klötzchenland', symbol: '🧱', href: paths.world('kloetzchenland'), gruppe: 'abenteuer', hub: 'kloetzchenland', art: 'Bauen und Entdecken im Nether-Tor' },
  { id: 'schneeball', name: 'Schneeball Royale: Arena', symbol: '❄', href: paths.snowArena, gruppe: 'abenteuer', hub: 'schneegestoeber', art: 'Schneeballschlacht in der kleinen Arena' },
  { id: 'minigolf', name: 'Minigolf', symbol: '⛳', href: paths.minigolf, gruppe: 'abenteuer', art: 'Neun Bahnen im Park vor dem Nordtor' },
  { id: RUMPELPFAD_ID, name: 'Rumpelpfad', symbol: '🏁', href: paths.obstacleRace, gruppe: 'abenteuer', hub: RUMPELPFAD_ID, art: '3D-Hindernisrennen' },
  { id: 'sammelfieber', name: 'Sammelfieber', symbol: '🎯', href: paths.world('sammelfieber'), gruppe: 'abenteuer', hub: 'sammelfieber', art: 'Sammelspiel in Echtzeit' },
  { id: 'gipfelhuepfer', name: 'Gipfelhüpfer', symbol: '🧗', href: paths.world('gipfelhuepfer'), gruppe: 'abenteuer', hub: 'gipfelhuepfer', art: 'Hüpfspiel' },
  { id: 'farbenland', name: 'Farbenland', symbol: '🎨', href: paths.world('farbenland'), gruppe: 'abenteuer', hub: 'farbenland', art: 'Echtzeit-Strategie: Boden einfärben' },
  { id: 'schneeball-arena', name: 'Schneeball-Arena', symbol: '✨', href: paths.world('schneeball-arena'), gruppe: 'abenteuer', hub: 'schneeball-arena', art: 'Drei gegen drei' },
  { id: 'brezelbach-3d', name: 'Mutschelland 3D', symbol: '🏘', href: paths.world('brezelbach-3d'), gruppe: 'labor', hub: 'brezelbach-3d', art: 'Aufbauspiel', experiment: true },
  { id: 'dorf', name: 'Dorf Mutschelland', symbol: '🏠', href: paths.dorf, gruppe: 'labor', hub: 'dorf', art: 'Das alte Dorf als Treffpunkt', experiment: true },
  { id: 'spielwiese', name: 'Spielwiese', symbol: '🕹', href: paths.playground, gruppe: 'labor', art: '3D-Spielwiese', experiment: true },
  { id: 'bewegungslabor', name: 'Bewegungslabor', symbol: '🎮', href: paths.movementLab, gruppe: 'labor', art: '3D-Parcours', experiment: true },
  { id: 'vr-app', name: 'VR-App', symbol: '🥽', href: VR_APP_URL, gruppe: 'labor', art: 'App für die VR-Brille', experiment: true, extern: true },
  { id: 'pairs', name: 'Paare finden', symbol: '👘', href: paths.setup('pairs'), gruppe: 'ortschaft', art: 'Betzingen: Trachten-Paare merken' },
  { id: 'whisper-wood', name: 'Flüsterwald', symbol: '🌲', href: paths.setup('whisper-wood'), gruppe: 'ortschaft', art: 'Pfullingen: Kartenspiel im Wald' },
  { id: 'color-and-shape', name: 'Farbe & Form', symbol: '🔷', href: paths.setup('color-and-shape'), gruppe: 'ortschaft', art: 'Metzingen: Legespiel' },
  { id: 'marketplace', name: 'Marktplatz', symbol: '🛒', href: paths.setup('marketplace'), gruppe: 'ortschaft', art: 'Eningen: Handeln wie die Krämer' },
  { id: 'treasure-ladder', name: 'Die Schatzleiter', symbol: '🐍', href: paths.setup('treasure-ladder'), gruppe: 'ortschaft', art: 'Wannweil: Würfeln an der Turmruine' },
  { id: 'color-sorter', name: 'Narrenhof', symbol: '🤡', href: paths.setup('color-sorter'), gruppe: 'ortschaft', art: 'Rommelsbach: Kartenspiel' },
  { id: 'grafschaft', name: 'Grafschaft', symbol: '🏰', href: paths.setup('grafschaft'), gruppe: 'ortschaft', art: 'Sondelfingen: Brettspiel' },
  { id: 'black-peter', name: 'Schwarzer Peter', symbol: '🃏', href: paths.setup('black-peter'), gruppe: 'ortschaft', art: 'Ohmenhausen: Kartenspiel' },
  { id: 'monastery-garden', name: 'Klostergarten', symbol: '🌸', href: paths.setup('monastery-garden'), gruppe: 'ortschaft', art: 'Gönningen: Legespiel im Garten' },
  { id: 'mill', name: 'Mühle', symbol: '⚪', href: paths.setup('mill'), gruppe: 'ortschaft', art: 'Altenburg: Brettspiel wie bei den Römern' },
  { id: 'duck-rally', name: 'Enten-Rallye', symbol: '🦆', href: paths.setup('duck-rally'), gruppe: 'ortschaft', art: 'Mittelstadt: Enten auf dem Neckar' },
  { id: 'figurenzauber', name: 'Figurenzauber', symbol: '🧙', href: paths.figurenzauberMap('burg-lichtenstein'), gruppe: 'ortschaft', art: 'Burg Lichtenstein: Verdeckte Rollen in 3D' },
  { id: 'figurenzauber-altstadt', name: 'Figurenzauber', symbol: '🧙', href: paths.figurenzauberMap('altstadt'), gruppe: 'ortschaft', art: 'Altstadt am Neckar: Verdeckte Rollen in 3D' },
  { id: 'figurenzauber-schule', name: 'Figurenzauber', symbol: '🧙', href: paths.figurenzauberMap('schule'), gruppe: 'ortschaft', art: 'Schule bei Betzingen: Verdeckte Rollen in 3D' },
  { id: 'knowledge-wheel', name: 'Wissensrad', symbol: '🎓', href: paths.setup('knowledge-wheel'), gruppe: 'ortschaft', art: 'Hohbuch: Fragen am Campus' },
  { id: 'kniffel', name: 'Würfelblock', symbol: '🎲', href: paths.setup('kniffel'), gruppe: 'ortschaft', art: 'Orschel-Hagen: Würfelspiel' },
  { id: 'chess', name: 'Schach', symbol: '♞', href: paths.setup('chess'), gruppe: 'ortschaft', art: 'Oferdingen: Schach am Neckar' },
  { id: 'dominoes', name: 'Domino', symbol: '🁫', href: paths.setup('dominoes'), gruppe: 'ortschaft', art: 'Sickenhausen: Legespiel' },
  { id: 'turnip-patch', name: 'Rübenacker', symbol: '🥕', href: paths.setup('turnip-patch'), gruppe: 'ortschaft', art: 'Degerschlacht: Würfelrennen um die Rüben' },
  { id: 'market-stalls', name: 'Marktstände', symbol: '🧺', href: paths.setup('market-stalls'), gruppe: 'ortschaft', art: 'Reicheneck: Markttag' },
  { id: 'who-has', name: 'Wer hat …?', symbol: '🔗', href: paths.setup('who-has'), gruppe: 'ortschaft', art: 'Bronnweiler: Klassenspiel' },
  { id: 'fruit-bell', name: 'Obstglocke', symbol: '🔔', href: paths.setup('fruit-bell'), gruppe: 'ortschaft', art: 'Glems: Schnelles Kartenspiel' },
  { id: 'bibliothek', name: 'Bibliothek', symbol: '☰', href: paths.library, gruppe: 'lernen', art: 'Alle Spiele und Lernstoffe' },
];

export function stadtPortal(id: string): StadtPortal | undefined {
  return STADT_PORTALE.find((p) => p.id === id);
}

/**
 * Spiele, die nur in einer Nebenwelt der Stadt zu finden sind (#2259), kein Portal der Stadt: heute der Prototyp
 * „Ameisenbau“ am Ameisenhügel der Miniaturwelt. `ankunft` ist die Kennung der Bühne für den Rückweg (`spielAnkunft`).
 */
export const NEBEN_SPIELE: readonly { id: string; href: string; ankunft: string }[] = [
  { id: 'ameisenbau', href: paths.world('ameisenbau'), ankunft: 'nebenspiel-ameisenbau' },
];

export function nebenSpiel(id: string): (typeof NEBEN_SPIELE)[number] | undefined {
  return NEBEN_SPIELE.find((s) => s.id === id);
}

/** Schildtext: Art des Ziels, Hinweis zu Experimenten und der VR-App, sonst Leute an offenen Tischen. */
export function stadtPortalText(portal: StadtPortal, rooms: readonly OpenRoomListing[] | null): string {
  if (portal.extern) return `${portal.art}. Öffnet die VR-App. Du brauchst eine VR-Brille.`;
  const n = portal.hub ? portalSpielende(rooms, portal.hub) : null;
  const leute = n === null || n === 0 ? '' : ` · ${n === 1 ? 'eine Person' : `${n} Personen`} an offenen Tischen`;
  return `${portal.experiment ? 'Experiment: unfertig, kann wackeln. ' : ''}${portal.art}${leute}`;
}

/** Die Portale in der Form, die die Bühne bekommt (`WorldUiComponentProps.portals`). */
export function stadtPortale(rooms: readonly OpenRoomListing[] | null, images: Readonly<Record<string, string>> = {}): readonly { id: string; name: string; symbol: string; text: string; image?: string }[] {
  return STADT_PORTALE.map((p) => ({ id: p.id, name: p.name, symbol: p.symbol, text: stadtPortalText(p, rooms), ...(images[p.id] ? { image: images[p.id] } : {}) }));
}

/** Merkzettel für die Ankunft in Mutschelbach (eine Ort-id der Bühne, `portal-<kennung>` oder `tisch-…`). */
export const STADT_ANKUNFT_KEY = 'brett-und-blatt:stadt-ankunft';

export function ankunftMerken(ort: string): void {
  try {
    globalThis.sessionStorage?.setItem(STADT_ANKUNFT_KEY, ort);
  } catch {
    /* ohne Speicher keine Ankunft am Portal */
  }
}

/** Liest die gemerkte Ankunft und löscht sie. */
export function ankunftNehmen(): string | null {
  try {
    const ort = globalThis.sessionStorage?.getItem(STADT_ANKUNFT_KEY) ?? null;
    if (ort) globalThis.sessionStorage?.removeItem(STADT_ANKUNFT_KEY);
    return ort;
  } catch {
    return null;
  }
}

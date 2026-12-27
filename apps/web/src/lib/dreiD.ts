import { askConfirm } from '@brett-und-blatt/ui';
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { DIRECT_GAMES } from './directGames';
import { paths } from './router';
import { LOBBY_WORLD_ID, publishedWorlds, worldGenreLabel, worldSymbol } from './worlds';

/*
 * „Brezelbach 3D“: der Sammeleintrag der Bibliothek für alle Spiele in der 3D-Engine. Jedes Spiel hat eine
 * Kennung (`hub`), unter der seine öffentlichen Online-Räume in der Liste offener Tische stehen.
 */

export interface ThreeDGame {
  /** Welt-Id oder `rumpelpfad`; dieselbe Kennung steht als `hub` im Raum. */
  id: string;
  name: string;
  symbol: string;
  meta: string;
  href: string;
  /** Spielt man gemeinsam in Online-Räumen? Das Bewegungslabor ist ein Einzelparcours. */
  online: boolean;
  /** Unfertige Welt im Forschungslabor: erscheint im Abschnitt „Experimente“ und trägt den Zusatz „Experiment“. */
  experiment?: boolean;
  /** Führt das Ziel auf eine fremde Seite (neuer Tab), z. B. die VR-App. */
  external?: boolean;
}

export const RUMPELPFAD_ID = 'rumpelpfad';

/** Adresse der VR-App (Meta Quest); eine eigene Seite außerhalb dieser App. */
export const VR_APP_URL = 'https://vr.spiele.lipponer.de/';

/**
 * Alle 3D-Ziele, zuerst die Stadt Mutschelbach, dann die Welten und Spiele, zuletzt die Experimente (Forschungslabor).
 * Die Experimente stehen hier vollständig, weil offene Runden und Dorf-Portale ihre Kennungen (`hub`) brauchen; die
 * Übersicht `#/3d` trennt sie über `experiment`. Spielwiese (unverlinkt) und VR-App stehen nur in `threeDExperiments()`.
 */
export function threeDGames(): ThreeDGame[] {
  const welten = publishedWorlds.map((w) => ({
    id: w.id,
    name: w.name,
    symbol: worldSymbol(w),
    meta: `${w.id === LOBBY_WORLD_ID ? 'Stadt und Treffpunkt' : worldGenreLabel(w)} · ${w.players.min}–${w.players.max} Spieler`.replace(/^/, w.experiment ? 'Experiment · ' : ''),
    href: w.id === 'dorf' ? paths.dorf : paths.world(w.id),
    online: true,
    ...(w.experiment ? { experiment: true } : {}),
  }));
  const stadt = welten.filter((g) => g.id === LOBBY_WORLD_ID);
  const andere = welten.filter((g) => g.id !== LOBBY_WORLD_ID && !g.experiment);
  const labor = welten.filter((g) => g.experiment);
  return [
    ...stadt,
    ...andere,
    { id: RUMPELPFAD_ID, name: 'Rumpelpfad', symbol: '🏁', meta: '3D-Hindernisrennen · 1–64 Spieler', href: paths.obstacleRace, online: true },
    { id: 'minigolf', name: 'Minigolf', symbol: '⛳', meta: '3D-Minigolf · 1–8 Spieler', href: paths.minigolf, online: false },
    { id: 'schneeball', name: 'Schneeball Royale: Arena', symbol: '❄', meta: 'Schneeballschlacht · 1–16 Spieler', href: paths.snowArena, online: true },
    ...DIRECT_GAMES.map((g) => ({ id: g.id, name: g.name, symbol: g.symbol, meta: g.meta, href: g.href, online: g.online })),
    ...labor,
    { id: 'bewegungslabor', name: 'Bewegungslabor', symbol: '🎮', meta: 'Experiment · 3D-Parcours · 1 Spieler', href: paths.movementLab, online: false, experiment: true },
  ];
}

/** Die Spiele ohne Experimente (Stadt zuerst). */
export function threeDMain(games: readonly ThreeDGame[] = threeDGames()): ThreeDGame[] {
  return games.filter((g) => !g.experiment);
}

/** Das Forschungslabor: unfertige Welten, am Ende die VR-App als Link auf eine fremde Seite. */
export function threeDExperiments(games: readonly ThreeDGame[] = threeDGames()): ThreeDGame[] {
  return [
    ...games.filter((g) => g.experiment),
    { id: 'spielwiese', name: 'Spielwiese', symbol: '🕹', meta: 'Experiment · 3D-Spielwiese', href: paths.playground, online: false, experiment: true },
    { id: 'vr-app', name: 'VR-App', symbol: '🥽', meta: 'Experiment · öffnet die VR-App in einem neuen Tab', href: VR_APP_URL, online: false, experiment: true, external: true },
  ];
}

/** Ergänzt Namen und Zeichen einer offenen 3D-Runde; der Server kennt nur die Kennung. Andere Runden bleiben, wie sie sind. */
export function withHubNames(room: OpenRoomListing): OpenRoomListing {
  if (!room.hub) return room;
  const game = threeDGames().find((g) => g.id === room.hub);
  return game ? { ...room, gameName: game.name, gameEmoji: game.symbol } : room;
}

/** Fragt beim Eröffnen eines 3D-Raums, ob er in der Liste offener Tische stehen soll. Esc und „Privat“ geben `false`. */
export async function askRoomPublic(): Promise<boolean> {
  return askConfirm({
    title: 'Wer darf mitspielen?',
    text: 'Öffentlich: Der Tisch steht in der Liste offener Tische, ohne Sprachchat. Privat: nur mit Code oder Link, mit Sprachchat.',
    action: 'Öffentlich',
    cancel: 'Privat',
  });
}

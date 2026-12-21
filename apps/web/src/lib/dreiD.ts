import { askConfirm } from '@brett-und-blatt/ui';
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { paths } from './router';
import { publishedWorlds, worldGenreLabel, worldSymbol } from './worlds';

/*
 * „Brezelbach 3D“: der Sammeleintrag der Bibliothek für alle Spiele in der 3D-Engine. Jedes Spiel hat eine
 * Kennung (`hub`), unter der seine öffentlichen Online-Räume in der Liste offener Runden stehen.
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
}

export const RUMPELPFAD_ID = 'rumpelpfad';

/** Alle 3D-Spiele: die Welten, das Hindernisrennen und das Bewegungslabor. */
export function threeDGames(): ThreeDGame[] {
  return [
    ...publishedWorlds.map((w) => ({
      id: w.id,
      name: w.name,
      symbol: worldSymbol(w),
      meta: `${worldGenreLabel(w)} · ${w.players.min}–${w.players.max} Spieler`,
      href: w.id === 'dorf' ? paths.dorf : paths.world(w.id),
      online: true,
    })),
    { id: RUMPELPFAD_ID, name: 'Rumpelpfad', symbol: '≋', meta: '3D-Hindernisrennen · 1–64 Spieler', href: paths.obstacleRace, online: true },
    { id: 'minigolf', name: 'Minigolf', symbol: '⛳', meta: '3D-Minigolf · 1–8 Spieler', href: paths.minigolf, online: false },
    { id: 'schneeball', name: 'Schneeballwiese', symbol: '❄', meta: '3D-Wurfspiel · 1 Spieler', href: paths.schneeball, online: false },
    { id: 'bewegungslabor', name: 'Bewegungslabor', symbol: '◇', meta: '3D-Parcours · 1 Spieler', href: paths.movementLab, online: false },
  ];
}

/** Ergänzt Namen und Zeichen einer offenen 3D-Runde; der Server kennt nur die Kennung. Andere Runden bleiben, wie sie sind. */
export function withHubNames(room: OpenRoomListing): OpenRoomListing {
  if (!room.hub) return room;
  const game = threeDGames().find((g) => g.id === room.hub);
  return game ? { ...room, gameName: game.name, gameEmoji: game.symbol } : room;
}

/** Fragt beim Eröffnen eines 3D-Raums, ob er in der Liste offener Runden stehen soll. Esc und „Privat“ geben `false`. */
export async function askRoomPublic(): Promise<boolean> {
  return askConfirm({
    title: 'Wer darf mitspielen?',
    text: 'Öffentlich: Der Raum steht in der Liste offener Runden, ohne Sprachchat. Privat: nur mit Code oder Link, mit Sprachchat.',
    action: 'Öffentlich',
    cancel: 'Privat',
  });
}

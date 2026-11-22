import type { ReactElement } from 'react';
import type { Route } from '../lib/router';
import { Autostart } from './Autostart';
import { DisplayScreen } from './Display';
import { Play } from './Play';
import { RoomScreen } from './Room';
import { SeriesEmbedScreen } from './Series';
import { TournamentBeamerScreen, TournamentEmbedScreen } from './Tournament';
import { ConsoleHome } from '../console/ConsoleHome';

/**
 * Seiten ohne Konsolen-Rahmen (#638, seit #697 nur noch diese): Sofortstart, Partie, Raum, Tisch-Bildschirm, Beamer und
 * Einbettungen. Alle übrigen Routen haben einen Konsolen-Bildschirm (`console/screens.tsx`).
 */
export function classicScreen(route: Route): ReactElement {
  switch (route.name) {
    case 'setup':
      return <Autostart key={`${route.gameId}-${JSON.stringify(route.params ?? {})}`} gameId={route.gameId} params={route.params ?? {}} />;
    case 'play':
      return <Play />;
    case 'room':
      return <RoomScreen key={route.code} code={route.code} />;
    case 'display':
      return <DisplayScreen key={route.code} code={route.code} />;
    case 'tournamentBeamer':
      return <TournamentBeamerScreen key={route.code} code={route.code} />;
    case 'tournamentEmbed':
      return <TournamentEmbedScreen key={route.code} code={route.code} />;
    case 'seriesEmbed':
      return <SeriesEmbedScreen key={route.code} code={route.code} />;
    default:
      return <ConsoleHome />;
  }
}

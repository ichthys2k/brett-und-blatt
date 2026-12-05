import { lazy, Suspense, type ReactElement } from 'react';
import type { Route } from '../lib/router';
import { Autostart } from './Autostart';
import { DisplayScreen } from './Display';
import { Play } from './Play';
import { RoomScreen } from './Room';
import { SeriesEmbedScreen } from './Series';
import { TournamentBeamerScreen, TournamentEmbedScreen } from './Tournament';
import { ConsoleHome } from '../console/ConsoleHome';

// Nur für Plattenjahr (#1112): nachgeladen, damit Spotify-Anbindung und Kamera nicht im Hauptbündel liegen.
const RecordScanner = lazy(() => import('./RecordScanner').then((m) => ({ default: m.RecordScanner })));

/**
 * Seiten ohne Konsolen-Rahmen (#638, seit #697 nur noch diese): Sofortstart, Partie, Raum, Tisch-Bildschirm, Beamer,
 * Einbettungen und der Plattenjahr-Scanner. Alle übrigen Routen haben einen Konsolen-Bildschirm (`console/screens.tsx`).
 */
export function classicScreen(route: Route): ReactElement {
  switch (route.name) {
    case 'setup':
      return <Autostart key={`${route.gameId}-${JSON.stringify(route.params ?? {})}`} gameId={route.gameId} params={route.params ?? {}} />;
    case 'play':
      return <Play />;
    case 'room':
      return <RoomScreen key={`${route.code}${route.knock ? '-anklopfen' : ''}`} code={route.code} knock={route.knock === true} />;
    case 'display':
      return <DisplayScreen key={route.code} code={route.code} leader={route.leader === true} />;
    case 'tournamentBeamer':
      return <TournamentBeamerScreen key={route.code} code={route.code} />;
    case 'tournamentEmbed':
      return <TournamentEmbedScreen key={route.code} code={route.code} />;
    case 'seriesEmbed':
      return <SeriesEmbedScreen key={route.code} code={route.code} />;
    case 'recordScanner':
      return (
        <Suspense fallback={null}>
          <RecordScanner key={route.track ?? ''} track={route.track ?? null} />
        </Suspense>
      );
    default:
      return <ConsoleHome />;
  }
}

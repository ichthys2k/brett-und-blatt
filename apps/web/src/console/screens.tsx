import { lazy, Suspense, type ReactElement } from 'react';
import type { Route } from '../lib/router';
import { classicScreen } from '../screens/classicScreen';
import { ClassicInFrame } from './ClassicInFrame';
import { ConsoleGame } from './ConsoleGame';
import { ConsoleHome } from './ConsoleHome';
import { ConsoleLibrary } from './ConsoleLibrary';
import { ConsoleBoard } from './ConsoleBoard';
import { ConsoleOnline } from './ConsoleOnline';
import { ConsoleOptions } from './ConsoleOptions';
import { placeForRoute } from './consoleTabs';
import { Gallery } from './Gallery';

// Seltener gebrauchte, große Bildschirme laden erst bei Bedarf (#635): Das Hauptpaket bleibt unter der Grenze des
// Service Workers (2 MiB) und startet schneller.
const ConsoleTournaments = lazy(() => import('./ConsoleTournaments').then((m) => ({ default: m.ConsoleTournaments })));
const ConsoleTournament = lazy(() => import('./tournament/ConsoleTournament').then((m) => ({ default: m.ConsoleTournament })));
const ConsoleSeries = lazy(() => import('./ConsoleSeries').then((m) => ({ default: m.ConsoleSeries })));
const ConsolePass = lazy(() => import('./ConsolePass').then((m) => ({ default: m.ConsolePass })));
const ConsoleClasses = lazy(() => import('./classes/ConsoleClasses').then((m) => ({ default: m.ConsoleClasses })));
const ConsoleClass = lazy(() => import('./classes/ConsoleClass').then((m) => ({ default: m.ConsoleClass })));
const ConsoleOrgs = lazy(() => import('./orgs/ConsoleOrgs').then((m) => ({ default: m.ConsoleOrgs })));
const ConsoleOrg = lazy(() => import('./orgs/ConsoleOrg').then((m) => ({ default: m.ConsoleOrg })));
const ConsoleLearn = lazy(() => import('./learn/ConsoleLearn').then((m) => ({ default: m.ConsoleLearn })));
const ConsoleLearnPack = lazy(() => import('./learn/ConsoleLearnPack').then((m) => ({ default: m.ConsoleLearnPack })));
const ConsolePackView = lazy(() => import('./learn/ConsolePackView').then((m) => ({ default: m.ConsolePackView })));
const ConsoleMyPacks = lazy(() => import('./packs/ConsoleMyPacks').then((m) => ({ default: m.ConsoleMyPacks })));
const ConsoleCollection = lazy(() => import('./collection/ConsoleCollection').then((m) => ({ default: m.ConsoleCollection })));
const ConsoleHelpers = lazy(() => import('./helpers/ConsoleHelpers').then((m) => ({ default: m.ConsoleHelpers })));
const ConsoleAccount = lazy(() => import('./ConsolePass').then((m) => ({ default: m.ConsoleAccount })));

/** Nachgeladener Bildschirm; bis er da ist, bleibt die Fläche leer (meist nur einen Augenblick). */
const later = (element: ReactElement) => <Suspense fallback={null}>{element}</Suspense>;

/**
 * Konsolen-Bildschirm für eine Route oder `null`, wenn die klassische Seite ohne Rahmen gilt (#607). Seit #638
 * steht jede Route mit einem Platz in der Navigation im Rahmen der Konsole – als eigener Bildschirm oder, bis
 * sie neu gebaut ist (#635, U5–U15), als klassische Seite in `ClassicInFrame`.
 */
export function consoleScreen(route: Route): ReactElement | null {
  switch (route.name) {
    case 'menu':
      return <ConsoleHome />;
    case 'setup':
      // Der Sofortstart (`?autostart=1`) läuft weiter über die klassische Seite, ohne Zwischenbild.
      if (route.params?.autostart === '1') return null;
      return <ConsoleGame key={`${route.gameId}-${JSON.stringify(route.params ?? {})}`} gameId={route.gameId} params={route.params} />;
    case 'home':
      return <ConsoleLibrary initialFilter={route.filter} initialPlayers={route.players} />;
    case 'gallery':
      return <Gallery />;
    case 'sound':
      return <ConsoleOptions section={route.section} />;
    case 'online':
      return <ConsoleOnline />;
    case 'board':
      return <ConsoleBoard />;
    case 'tournaments':
      return later(<ConsoleTournaments />);
    case 'tournament':
      return later(<ConsoleTournament key={route.code} code={route.code} claim={route.claim} helper={route.helper} leader={route.leader} />);
    case 'series':
      return later(<ConsoleSeries key={route.code} code={route.code} leader={route.leader} />);
    case 'classes':
      return later(<ConsoleClasses />);
    case 'class':
      return later(<ConsoleClass key={route.code} code={route.code} />);
    case 'orgs':
      return later(<ConsoleOrgs />);
    case 'org':
      return later(<ConsoleOrg key={route.code} code={route.code} invite={route.invite} />);
    case 'learn':
      return later(<ConsoleLearn />);
    case 'learning':
      return later(<ConsoleLearnPack key={route.source} source={route.source} />);
    case 'packView':
      return later(<ConsolePackView key={route.key} passKey={route.key} archive={route.archive === true} />);
    case 'library':
      return later(<ConsoleMyPacks />);
    case 'collection':
      return later(<ConsoleCollection key={route.source} source={route.source} />);
    case 'helpers':
      return later(<ConsoleHelpers key={route.tool ?? ''} tool={route.tool} />);
    case 'pass':
      return later(<ConsolePass key={route.tab ?? ''} tab={route.tab} />);
    case 'account':
      // Die Rückkehr von der Anmeldung (Ticket oder Fehler in der Adresse) bleibt die klassische Seite im Rahmen.
      if (route.ticket || route.error) return <ClassicInFrame tab="pass">{classicScreen(route)}</ClassicInFrame>;
      return later(<ConsoleAccount />);
    // Der Raum legt den Rahmen selbst um die Lobby; die Partie im Raum steht ohne Rahmen da.
    case 'room':
      return null;
    default: {
      const place = placeForRoute(route.name);
      if (!place) return null;
      return <ClassicInFrame tab={place.tab}>{classicScreen(route)}</ClassicInFrame>;
    }
  }
}

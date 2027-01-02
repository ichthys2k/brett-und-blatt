import { lazy, Suspense, type ReactElement } from 'react';
import { ConsoleLoadingPage } from './ConsoleState';
import type { Route } from '../lib/router';
import { ConsoleGame } from './ConsoleGame';
import { ConsoleHome } from './ConsoleHome';
import { ConsoleLesson } from './ConsoleLesson';
import { ConsoleLibrary } from './ConsoleLibrary';
import { ConsoleThreeD } from './dreiD/ConsoleThreeD';
import { ConsoleApps } from './ConsoleApps';
import { ConsolePeople } from './ConsolePeople';
import { ConsoleOnline } from './ConsoleOnline';
import { ConsoleOptions } from './ConsoleOptions';
import { Gallery } from './Gallery';
import { homeFirstApplies } from '../lib/homeQuests';
import { HomeFirstGate } from './quests/HomeFirstGate';

// Seltener gebrauchte, große Bildschirme laden erst bei Bedarf (#635): Das Hauptpaket bleibt unter der Grenze des
// Service Workers (2 MiB) und startet schneller.
const ConsoleTournaments = lazy(() => import('./ConsoleTournaments').then((m) => ({ default: m.ConsoleTournaments })));
const ConsoleTournament = lazy(() => import('./tournament/ConsoleTournament').then((m) => ({ default: m.ConsoleTournament })));
const ConsoleRank = lazy(() => import('./rank/ConsoleRank').then((m) => ({ default: m.ConsoleRank })));
const ConsoleSeries = lazy(() => import('./ConsoleSeries').then((m) => ({ default: m.ConsoleSeries })));
const ConsolePass = lazy(() => import('./ConsolePass').then((m) => ({ default: m.ConsolePass })));
const ConsoleClasses = lazy(() => import('./classes/ConsoleClasses').then((m) => ({ default: m.ConsoleClasses })));
const ConsoleClass = lazy(() => import('./classes/ConsoleClass').then((m) => ({ default: m.ConsoleClass })));
const ConsoleOrgs = lazy(() => import('./orgs/ConsoleOrgs').then((m) => ({ default: m.ConsoleOrgs })));
const ConsoleOrg = lazy(() => import('./orgs/ConsoleOrg').then((m) => ({ default: m.ConsoleOrg })));
const ConsoleLearn = lazy(() => import('./learn/ConsoleLearn').then((m) => ({ default: m.ConsoleLearn })));
const ConsoleLearnHub = lazy(() => import('./learn/ConsoleLearnHub').then((m) => ({ default: m.ConsoleLearnHub })));
const ConsoleLearnPack = lazy(() => import('./learn/ConsoleLearnPack').then((m) => ({ default: m.ConsoleLearnPack })));
const ConsolePackView = lazy(() => import('./learn/ConsolePackView').then((m) => ({ default: m.ConsolePackView })));
const ConsoleSheetSolve = lazy(() => import('./learn/solve/ConsoleSheetSolve').then((m) => ({ default: m.ConsoleSheetSolve })));
const ConsoleMyPacks = lazy(() => import('./packs/ConsoleMyPacks').then((m) => ({ default: m.ConsoleMyPacks })));
const ConsolePrizeBoards = lazy(() => import('./boards/ConsolePrizeBoards').then((m) => ({ default: m.ConsolePrizeBoards })));
const ConsoleCollection = lazy(() => import('./collection/ConsoleCollection').then((m) => ({ default: m.ConsoleCollection })));
const ConsoleHelpers = lazy(() => import('./helpers/ConsoleHelpers').then((m) => ({ default: m.ConsoleHelpers })));
const ConsoleLegal = lazy(() => import('./rest/ConsoleRest').then((m) => ({ default: m.ConsoleLegal })));
const ConsoleOperator = lazy(() => import('./rest/ConsoleRest').then((m) => ({ default: m.ConsoleOperator })));
const ConsolePassView = lazy(() => import('./rest/ConsoleRest').then((m) => ({ default: m.ConsolePassView })));
const ConsoleAccountReturn = lazy(() => import('./rest/ConsoleRest').then((m) => ({ default: m.ConsoleAccountReturn })));
const ConsoleAccount = lazy(() => import('./ConsolePass').then((m) => ({ default: m.ConsoleAccount })));
const ConsoleStillarbeit = lazy(() => import('./stillarbeit/ConsoleStillarbeit').then((m) => ({ default: m.ConsoleStillarbeit })));
const ConsoleQuestBook = lazy(() => import('./quests/ConsoleQuestBook').then((m) => ({ default: m.ConsoleQuestBook })));
const ConsolePassFetch = lazy(() => import('./pass/ConsolePairing').then((m) => ({ default: m.ConsolePassFetch })));
const ConsolePassSend = lazy(() => import('./pass/ConsolePairing').then((m) => ({ default: m.ConsolePassSend })));
const ConsoleClassLogin = lazy(() => import('./classes/ConsoleClassLogin').then((m) => ({ default: m.ConsoleClassLogin })));
const ConsoleRescueOpen = lazy(() => import('./classes/ConsoleClassLogin').then((m) => ({ default: m.ConsoleRescueOpen })));
const ConsoleSchoolClass = lazy(() => import('./orgs/ConsoleSchoolClass').then((m) => ({ default: m.ConsoleSchoolClass })));
const ConsoleHof = lazy(() => import('./hof/ConsoleHof').then((m) => ({ default: m.ConsoleHof })));
const ConsoleBrezelbach = lazy(() => import('./brezelbach/ConsoleBrezelbach').then((m) => ({ default: m.ConsoleBrezelbach })));
const ConsoleRedeem = lazy(() => import('./brezelbach/ConsoleRedeem').then((m) => ({ default: m.ConsoleRedeem })));
const ConsoleConnect = lazy(() => import('./brezelbach/ConsoleConnect').then((m) => ({ default: m.ConsoleConnect })));
const ConsoleFigures = lazy(() => import('./figuren/ConsoleFigures').then((m) => ({ default: m.ConsoleFigures })));
const ConsoleMutschelbach = lazy(() => import('./mutschelbach/ConsoleMutschelbach').then((m) => ({ default: m.ConsoleMutschelbach })));
const ConsoleWeltbau = lazy(() => import('./mutschelbach/weltbau/ConsoleWeltbau').then((m) => ({ default: m.ConsoleWeltbau })));
const ConsoleDorf = lazy(() => import('./dorf/ConsoleDorf').then((m) => ({ default: m.ConsoleDorf })));
const ConsoleDemo = lazy(() => import('./demo/ConsoleDemo').then((m) => ({ default: m.ConsoleDemo })));
const ConsoleFalten = lazy(() => import('./falten/ConsoleFalten').then((m) => ({ default: m.ConsoleFalten })));
const ConsoleModule = lazy(() => import('./module/ConsoleModule').then((m) => ({ default: m.ConsoleModule })));
const ConsoleLearnTools = lazy(() => import('./lernwerkzeuge/ConsoleLearnTools').then((m) => ({ default: m.ConsoleLearnTools })));
const ConsoleBackdrops = lazy(() => import('./kulissen/ConsoleBackdrops').then((m) => ({ default: m.ConsoleBackdrops })));
const ConsoleBackdropBuild = lazy(() => import('./kulissen/ConsoleBackdropBuild').then((m) => ({ default: m.ConsoleBackdropBuild })));
const TueftelPage = lazy(() => import('./tueftel/TueftelPage').then((m) => ({ default: m.TueftelPage })));
const ConsoleEchazwerk = lazy(() => import('./echazwerk/ConsoleEchazwerk').then((m) => ({ default: m.ConsoleEchazwerk })));
const DigWorld = lazy(() => import('./graben/DigWorld').then((m) => ({ default: m.DigWorld })));
const FactoryWorld = lazy(() => import('./fabrikGelaende/FactoryWorld').then((m) => ({ default: m.FactoryWorld })));
const EchazwerkWelt = lazy(() => import('./echazwerk/EchazwerkWelt').then((m) => ({ default: m.EchazwerkWelt })));
const ConsoleFriendWorlds = lazy(() => import('./freundeswelt/ConsoleFriendWorlds').then((m) => ({ default: m.ConsoleFriendWorlds })));
const CityWorld = lazy(() => import('./stadtwelt/CityWorld').then((m) => ({ default: m.CityWorld })));
const GroupsGone = lazy(() => import('./gruppen/GroupsGone').then((m) => ({ default: m.GroupsGone })));
const OldFactoryAddress = lazy(() => import('./fabrikGelaende/FactoryEntry').then((m) => ({ default: m.OldFactoryAddress })));
const DigOrFactory = lazy(() => import('./fabrikGelaende/FactoryEntry').then((m) => ({ default: m.DigOrFactory })));
const ConsoleDig = lazy(() => import('./graben/ConsoleDig').then((m) => ({ default: m.ConsoleDig })));
const ConsoleGreatBuild = lazy(() => import('./grosswerk/ConsoleGreatBuild').then((m) => ({ default: m.ConsoleGreatBuild })));
const ConsoleHillFactory = lazy(() => import('./fabrikGelaende/ConsoleHillFactory').then((m) => ({ default: m.ConsoleHillFactory })));
const ConsoleAbbauProbe = lazy(() => import('./abbauProbe/ConsoleAbbauProbe').then((m) => ({ default: m.ConsoleAbbauProbe })));
const ConsoleBenchmark = lazy(() => import('./benchmark/ConsoleBenchmark').then((m) => ({ default: m.ConsoleBenchmark })));
const ConsoleFabrikMeasure = lazy(() => import('./fabrikMessung/ConsoleFabrikMeasure').then((m) => ({ default: m.ConsoleFabrikMeasure })));
const ConsoleGolf = lazy(() => import('./minigolf/ConsoleGolf').then((m) => ({ default: m.ConsoleGolf })));
const ConsoleFigurenzauber = lazy(() => import('./figurenzauber/ConsoleFigurenzauber').then((m) => ({ default: m.ConsoleFigurenzauber })));
const ConsoleRumpel = lazy(() => import('./rumpelpfad/ConsoleRumpel').then((m) => ({ default: m.ConsoleRumpel })));
const ConsoleLabor = lazy(() => import('./bewegungslabor/ConsoleLabor').then((m) => ({ default: m.ConsoleLabor })));
const ConsolePlayground = lazy(() => import('./spielwiese/ConsolePlayground').then((m) => ({ default: m.ConsolePlayground })));
const ConsoleWorld = lazy(() => import('./welten/ConsoleWorld').then((m) => ({ default: m.ConsoleWorld })));
import { StadtEinstieg } from './welten/StadtEinstieg';
import { ToStausee } from './welten/ToStausee';
import { startsAtStausee } from '../lib/stauseeStart';
import { LOBBY_WORLD_ID } from '../lib/worlds';
const ConsolePairingJoin = lazy(() => import('./pass/ConsolePairing').then((m) => ({ default: m.ConsolePairingJoin })));

/** Nachgeladener Bildschirm; bis er da ist, bleibt die Fläche leer (meist nur einen Augenblick). */
const ConsoleNews = lazy(() => import('./ConsoleNews').then((m) => ({ default: m.ConsoleNews })));
const later = (element: ReactElement) => <Suspense fallback={<ConsoleLoadingPage />}>{element}</Suspense>;

/**
 * Konsolen-Bildschirm für eine Route oder `null`, wenn die klassische Seite ohne Rahmen gilt (#607). Seit U14
 * (#652) hat jede Route mit einem Platz in der Navigation einen eigenen Konsolen-Bildschirm; `null` gibt es nur
 * noch für die Partie, den Tisch-Bildschirm, Beamer und Einbettungen (`tests/konsole-routen.test.ts`).
 */
export function consoleScreen(route: Route): ReactElement | null {
  switch (route.name) {
    case 'menu':
      return <ConsoleHome />;
    case 'setup':
      // Elternschalter „erst Aufgabe, dann spielen“ (Q3): freundlicher Zwischenhalt mit Weg zur Aufgabe, nie bei Lernspielen.
      if (homeFirstApplies(route.gameId)) return <HomeFirstGate gameId={route.gameId} />;
      // Geführter Einstieg (#2384): `?einstieg=<satz>` zeigt die Lektionen statt der Spielseite.
      if (route.params?.einstieg) return <ConsoleLesson key={`${route.gameId}-${route.params.einstieg}`} gameId={route.gameId} setId={route.params.einstieg} />;
      // Der Sofortstart (`?autostart=1`) läuft weiter über die klassische Seite, ohne Zwischenbild.
      if (route.params?.autostart === '1') return null;
      // Turmbau beginnt in 3D am Stausee; 2D bleibt wählbar.
      if (startsAtStausee(route.gameId, route.params)) return <ToStausee />;
      return <ConsoleGame key={`${route.gameId}-${JSON.stringify(route.params ?? {})}`} gameId={route.gameId} params={route.params} />;
    case 'home':
      return <ConsoleLibrary initialFilter={route.filter} initialPlayers={route.players} />;
    case 'gallery':
      return <Gallery />;
    case 'abbauProbe':
      return later(<ConsoleAbbauProbe />);
    case 'workGroups':
      return later(<GroupsGone />);
    case 'friendWorlds':
      return later(<ConsoleFriendWorlds key={route.invite ?? ''} invite={route.invite} />);
    case 'dig':
      return later(<ConsoleDig />);
    case 'greatBuild':
      return later(<ConsoleGreatBuild />);
    case 'hillFactory':
      return later(<ConsoleHillFactory />);
    case 'benchmark':
      return later(<ConsoleBenchmark />);
    case 'fabrikMessung':
      return later(<ConsoleFabrikMeasure />);
    case 'echazwerk':
      // Zwei getrennte Zugänge mit getrennten Ständen; beim Wechsel baut sich die Ansicht neu auf.
      return later(<ConsoleEchazwerk key={route.stufe ? 'stufe' : 'probe'} stufe={route.stufe ?? false} />);
    case 'backdrops':
      return later(<ConsoleBackdrops />);
    case 'backdropBuild':
      return later(<ConsoleBackdropBuild />);
    case 'lernmodule':
      return later(<ConsoleModule key={route.id ?? ''} {...(route.id ? { id: route.id } : {})} {...(route.list ? { list: route.list } : {})} {...(route.title ? { title: route.title } : {})} />);
    case 'faltwerkstatt':
      return later(<ConsoleFalten key={route.topic ?? ''} topic={route.topic} />);
    case 'learnTools':
      return later(<ConsoleLearnTools />);
    case 'figures':
      return later(<ConsoleFigures />);
    case 'mutschelbachKenney':
      return later(<ConsoleMutschelbach />);
    case 'mutschelbachBau':
      return later(<ConsoleWeltbau geteilt={route.geteilt} einladung={route.einladung} {...(route.x !== undefined && route.z !== undefined ? { start: { x: route.x, z: route.z } } : {})} />);
    case 'dorf':
      return later(<ConsoleDorf />);
    case 'demo':
      return later(<ConsoleDemo />);
    case 'threeD':
      return <ConsoleThreeD />;
    case 'movementLab':
      return later(<ConsoleLabor />);
    case 'minigolf':
      return later(<ConsoleGolf code={route.code} />);
    case 'figurenzauber':
      return later(<ConsoleFigurenzauber key={route.code ?? ''} code={route.code} preview={route.preview} map={route.map} />);
    case 'obstacleRace':
      return later(<ConsoleRumpel code={route.code} forceFallback={route.fallback === true} />);
    case 'playground':
      return later(<ConsolePlayground code={route.code} forceFallback={route.fallback === true} />);
    case 'world':
      if (route.echazwerk && route.worldId === LOBBY_WORLD_ID) return later(<EchazwerkWelt />);
      if (route.stadtwelt && route.worldId === LOBBY_WORLD_ID) return later(<CityWorld key={route.stadtwelt} name={route.stadtwelt} rail={Boolean(route.bahn)} plot={route.feld} planning={route.auftrag} />);
      if (route.gruppe && route.worldId === LOBBY_WORLD_ID) return later(<GroupsGone />);
      if (route.oldFactory && route.worldId === LOBBY_WORLD_ID) return later(<OldFactoryAddress />);
      if (route.aufbau && route.worldId === LOBBY_WORLD_ID) return later(<FactoryWorld key={route.abbauberg ?? ''} mine={route.abbauberg} rail={Boolean(route.bahn)} planning={route.auftrag} />);
      // Wer schon im Fabrikspiel gebaut hat, gräbt dort weiter: Die Fabrik steht dann mit in der Welt.
      if (route.graben && !route.abbauberg && route.worldId === LOBBY_WORLD_ID) return later(<DigOrFactory planning={route.auftrag} />);
      if ((route.graben || route.abbauberg) && route.worldId === LOBBY_WORLD_ID) return later(<DigWorld key={route.abbauberg ?? ''} home mine={route.abbauberg} planning={route.auftrag} />);
      if (route.grabenProbe && route.worldId === LOBBY_WORLD_ID) return later(<DigWorld key="probe" />);
      return later(
        route.worldId === LOBBY_WORLD_ID && !route.code ? (
          <StadtEinstieg ziel={route.ziel} allein={route.allein === true} forceFallback={route.fallback === true}>
            <ConsoleWorld key={route.worldId} worldId={route.worldId} forceFallback={route.fallback === true} ziel={route.ziel} />
          </StadtEinstieg>
        ) : (
          <ConsoleWorld key={`${route.worldId}:${route.mode ?? ''}:${route.karte ?? ''}`} worldId={route.worldId} code={route.code} mode={route.mode} karte={route.karte} forceFallback={route.fallback === true} />
        ),
      );
    case 'sound':
      return <ConsoleOptions section={route.section} />;
    case 'online':
      return <ConsoleOnline key="now" />;
    case 'board':
      return <ConsoleOnline key="seek" section="seek" />;
    case 'party':
      return <ConsolePeople key={`party:${route.code ?? ''}`} partyCode={route.code} />;
    case 'rank':
      return later(<ConsoleRank />);
    case 'friends':
      return <ConsolePeople key={`friends:${route.code ?? ''}`} friends friendCode={route.code} />;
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
    case 'learnHub':
      return later(<ConsoleLearnHub key={`${route.part}:${route.practice ?? route.sheet ?? route.lesson ?? ''}`} part={route.part} practice={route.practice} sheet={route.sheet} stuff={route.stuff} show={route.show} present={route.present} lessons={route.lessons} lesson={route.lesson} />);
    case 'learning':
      return later(<ConsoleLearnPack key={route.source} source={route.source} />);
    case 'packView':
      return later(<ConsolePackView key={route.key} passKey={route.key} archive={route.archive === true} />);
    case 'library':
      return later(<ConsoleMyPacks />);
    case 'prizeBoards':
      return later(<ConsolePrizeBoards />);
    case 'sheetSolve':
      return later(<ConsoleSheetSolve key={`${route.key ?? route.sheet ?? ''}:${route.version}:${route.classSheet ?? ''}`} sheet={route.sheet} shareKey={route.key} version={route.version} classCode={route.classCode} classSheet={route.classSheet} />);
    case 'collection':
      return later(<ConsoleCollection key={route.source} source={route.source} />);
    case 'apps':
      return <ConsoleApps />;
    case 'brezelbach':
      return later(<ConsoleBrezelbach />);
    case 'hof':
      return later(<ConsoleHof />);
    case 'redeem':
      return later(<ConsoleRedeem key={route.code ?? ''} code={route.code} />);
    case 'connect':
      return later(<ConsoleConnect key={route.id} id={route.id} />);
    case 'helpers':
      return later(<ConsoleHelpers key={route.tool ?? ''} tool={route.tool} />);
    case 'riddles':
      return later(<TueftelPage id={route.id} />);
    case 'news':
      return later(<ConsoleNews />);
    case 'imprint':
      return later(<ConsoleLegal page="imprint" />);
    case 'privacy':
      return later(<ConsoleLegal page="privacy" />);
    case 'operator':
      return later(<ConsoleOperator />);
    case 'passView':
      return later(<ConsolePassView key={route.key} passKey={route.key} />);
    case 'pass':
      return later(<ConsolePass key={route.tab ?? ''} tab={route.tab} />);
    case 'rescueOpen':
      return later(<ConsoleRescueOpen key={route.code} code={route.code} />);
    case 'schoolClass':
      return later(<ConsoleSchoolClass key={`${route.org}:${route.code}`} org={route.org} code={route.code} />);
    case 'classLogin':
      return later(<ConsoleClassLogin key={`${route.school ?? ''}:${route.code ?? ''}`} code={route.code} school={route.school} />);
    case 'quests':
      return later(<ConsoleQuestBook key={`${route.tab ?? ''}:${route.chain ?? ''}:${route.quest ?? ''}`} tab={route.tab} chain={route.chain} quest={route.quest} />);
    case 'stillarbeit':
      return later(<ConsoleStillarbeit />);
    case 'passFetch':
      return later(<ConsolePassFetch />);
    case 'passSend':
      return later(<ConsolePassSend />);
    case 'pairing':
      return later(<ConsolePairingJoin key={route.code} code={route.code} {...(route.child ? { child: route.child } : {})} />);
    case 'account':
      // Die Rückkehr von der Anmeldung (Ticket oder Fehler in der Adresse) hat einen eigenen Bildschirm.
      if (route.ticket || route.error) return later(<ConsoleAccountReturn ticket={route.ticket} error={route.error} reason={route.reason} />);
      return later(<ConsoleAccount />);
    // Der Raum legt den Rahmen selbst um die Lobby; die Partie im Raum steht ohne Rahmen da.
    case 'room':
      return null;
    // Partie, Tisch-Bildschirm, Beamer und Einbettungen stehen ohne Rahmen da (ROUTES_WITHOUT_PLACE).
    default:
      return null;
  }
}

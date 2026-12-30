import { useFriendsPublisher } from './lib/friends';
import { useBackzeitWatch } from './lib/mailbox';
import { SnesEgg } from './components/SnesEgg';
import { SnowField } from './components/SnowField';
import { RewardFx } from './console/RewardFx';
import { useRoute } from './lib/router';
import { isPlaySurface } from './lib/playSurface';
import { blockedInFrame } from './lib/frameGuard';
import {
  ButtonPrompt,
  CardCosmeticsProvider,
  GlobalSpatialNavigator,
  InputProvider,
  KnsAskHost,
  ModalFocusManager,
  PromptProvider,
  ScanOverlay,
  SoftCursor,
  VirtualKeyboard,
} from '@brett-und-blatt/ui';
import { useActiveCardCosmetics } from './lib/cardBacks';
import { saveInputSettings, useInputSettings } from './lib/inputSettings';
import { useActiveLook } from './lib/look';
import './lib/shell';
import { ConsoleNotices } from './console/Notices';
import { PartyBar } from './console/PartyBar';
import { party } from './lib/party';
import { useEffect, useLayoutEffect } from 'react';
import { watchPlayLogin } from './lib/playName';
import { ConsoleErrorBoundary } from './console/ConsoleState';
import { consoleScreen } from './console/screens';
import { classicScreen } from './screens/classicScreen';
import { TableErrorBoundary } from './screens/TableErrorBoundary';
import { WorldMenuApp } from '@brett-und-blatt/hud/menu-app';
import { worldMenuApp } from './console/worldMenuApp';

export function App() {
  const route = useRoute();
  // Nur die Einbettungs-Ansichten dürfen in fremden Rahmen laufen; sonst startet die App gar nicht, es bleibt ein Link ins eigene Fenster.
  if (blockedInFrame(route.name)) {
    return (
      <main style={{ padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <p>Brett &amp; Blatt läuft nicht in fremden Seiten.</p>
        <p>
          <a href={window.location.href} target="_blank" rel="noopener">
            In neuem Tab öffnen
          </a>
        </p>
      </main>
    );
  }
  return <Shell />;
}

function Shell() {
  // Eigenen Zettel für Freunde frisch halten (#1120); ohne Freunde geschieht nichts.
  useFriendsPublisher();
  // Backzeit aus den Hausaufträgen: Briefkasten abholen und wartende Gutscheine einlösen, sobald Netz und Tagesration es erlauben.
  useBackzeitWatch();
  // Party (#1876): die Party vom letzten Mal wieder aufnehmen; die Stimme bleibt dann über alle Seiten bestehen.
  useEffect(() => party.restore(), []);
  // Mit Spielname angemeldete Geräte melden sich ab, wenn die Anmeldung nicht mehr gilt.
  useEffect(() => watchPlayLogin(), []);
  // Am Spieltisch und in den Welten markiert langes Drücken nichts (iPad); am <html>, damit auch Fenster daneben zählen.
  const playSurface = isPlaySurface(useRoute());
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-spielflaeche', playSurface);
  }, [playSurface]);
  const cosmetics = useActiveCardCosmetics(useActiveLook());
  const inputSettings = useInputSettings();
  return (
    <InputProvider settings={inputSettings}>
      <PromptProvider>
      <CardCosmeticsProvider value={cosmetics}>
      <WorldMenuApp.Provider value={worldMenuApp}>
        <GlobalSpatialNavigator />
        <ModalFocusManager />
        <ScanOverlay />
        <Screen />
        <PartyBar />
        <SnowField />
        <RewardFx />
        <VirtualKeyboard />
        <SoftCursor />
        <ButtonPrompt onDismiss={() => saveInputSettings({ prompts: false })} />
        <SnesEgg />
        {/* Zuletzt, damit Rückfragen als oberstes Fenster gelten (auch über dem SNES-Ei). */}
        <Notices />
      </WorldMenuApp.Provider>
      </CardCosmeticsProvider>
      </PromptProvider>
    </InputProvider>
  );
}

/** Meldungen: ein gemeinsamer Stapel mit Rückfragen als Fenster (#653). */
function Notices() {
  return (
    <>
      <ConsoleNotices />
      <KnsAskHost />
    </>
  );
}

function Screen() {
  const route = useRoute();
  // Konsolen-Oberfläche (#607): eigener Bildschirm, wo es einen gibt; sonst die rahmenlose Seite (Partie, Raum, Tisch …).
  const screen = consoleScreen(route);
  if (screen) return <ConsoleErrorBoundary key={route.name}>{screen}</ConsoleErrorBoundary>;
  return <TableErrorBoundary route={route}>{classicScreen(route)}</TableErrorBoundary>;
}

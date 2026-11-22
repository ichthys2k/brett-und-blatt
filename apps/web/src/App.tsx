import { SnesEgg } from './components/SnesEgg';
import { RewardBanner } from './components/RewardBanner';
import { UpdateBanner } from './components/UpdateBanner';
import { useRoute } from './lib/router';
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
import { useActiveShell } from './lib/shell';
import { ConsoleNotices } from './console/Notices';
import { ConsoleErrorBoundary } from './console/ConsoleState';
import { consoleScreen } from './console/screens';
import { classicScreen } from './screens/classicScreen';

export function App() {
  const cosmetics = useActiveCardCosmetics(useActiveLook());
  const inputSettings = useInputSettings();
  return (
    <InputProvider settings={inputSettings}>
      <PromptProvider>
      <CardCosmeticsProvider value={cosmetics}>
        <GlobalSpatialNavigator />
        <ModalFocusManager />
        <ScanOverlay />
        <Screen />
        <VirtualKeyboard />
        <SoftCursor />
        <ButtonPrompt onDismiss={() => saveInputSettings({ prompts: false })} />
        <SnesEgg />
        {/* Zuletzt, damit Rückfragen als oberstes Fenster gelten (auch über dem SNES-Ei). */}
        <Notices />
      </CardCosmeticsProvider>
      </PromptProvider>
    </InputProvider>
  );
}

/** Meldungen: in der Konsole ein gemeinsamer Stapel mit Rückfragen als Fenster (#653), sonst die klassischen Leisten. */
function Notices() {
  if (useActiveShell() === 'console') {
    return (
      <>
        <ConsoleNotices />
        <KnsAskHost />
      </>
    );
  }
  return (
    <>
      <UpdateBanner />
      <RewardBanner />
    </>
  );
}

function Screen() {
  const route = useRoute();
  const shell = useActiveShell();
  // Konsolen-Oberfläche (#607): eigener Bildschirm, wo es einen gibt; sonst die klassische Seite.
  if (shell === 'console') {
    const screen = consoleScreen(route);
    if (screen) return <ConsoleErrorBoundary key={route.name}>{screen}</ConsoleErrorBoundary>;
  }
  return classicScreen(route);
}

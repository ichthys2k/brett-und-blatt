import './lib/testDate';
// Vor allem, was den Speicher liest: Ein Fenster mit veraltetem Pass darf nichts mehr lesen oder schreiben.
import './lib/passGuard';
import { runBuiltReset } from './lib/builtReset';
import { initFigureStyle } from '@brett-und-blatt/figur3d/light';
import { runMapPurge } from '@brett-und-blatt/hud/map-data';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Sitzungswaechter } from './components/Sitzungswaechter';
import { runMinePurge } from './lib/minePurge';
import { runWorksitePurge } from './lib/worksiteStore';
import { runMediaPurge } from '../../../packages/games/grosser-preis/src/mediaStore';
import { startAppUpdates } from './lib/appUpdate';
import { inOwnBenchmark } from './lib/frameGuard';
import './lib/look';
import './lib/shell';
import './lib/figureCalmStore';
import './lib/avatarRender';
import './lib/pieceImages';
import './lib/pairArt';
import './lib/importedPairs';
import './lib/learnSources';
import './lib/vorleser';
import './lib/announcer';
import { registerWebPassBlocks } from './lib/passBlocks';
import { startClassProgressSync } from './lib/classLearning';
import { startClassCardSync } from './lib/classes';
import { onGameRecorded } from './lib/passRecorder';
import { passSyncSoon, syncPassEntry } from './lib/playerPass';
import { disablePinchZoom } from './lib/preventZoom';
import { disableContextMenu } from './lib/preventContextMenu';
import { startErrorReports } from './lib/errorReport';
import { startExtensionBridge } from './lib/extensionBridge';
import { zeichenflaechePassendHalten } from './lib/webglViewport';
import './assets/schrift/bub-emoji.css';
import './assets/schrift/bub-emoji-bilder-sticker.css';
import './styles.css';

// Zuerst, damit auch Fehler beim Start gezählt werden (anonym, siehe `errorReport.ts`).
startErrorReports();
// Gebautes der offenen Welt einmal leeren, bevor etwas die Ablage öffnet.
runBuiltReset();
// 3D-Ansichten zeigen das ganze Bild, auch wenn der Browser die Zeichenfläche kleiner anlegt (sehr hohe Auflösungen).
zeichenflaechePassendHalten();
// Figurstil dieses Geräts (#1851): Klötzchen oder Kenney, aus `?figurstil=` bzw. Speicher.
initFigureStyle();
// Spielerpass (#137): Blöcke anmelden und beim Start einmal abgleichen.
registerWebPassBlocks();
startClassProgressSync();
// Klassenkarten nach jeder Partie nachführen (#151); hier statt in classes.ts, damit kein Importkreis entsteht (#361).
startClassCardSync(onGameRecorded);
syncPassEntry();
passSyncSoon(3000);
// Erkundete Karten entfernter Pässe nachlöschen.
void runMapPurge({ get: (k) => window.localStorage.getItem(k), set: (k, v) => window.localStorage.setItem(k, v) });
// Ebenso die Dateien zu eigenen Tafeln („Der große Preis“).
void runMediaPurge({ get: (k) => window.localStorage.getItem(k), set: (k, v) => window.localStorage.setItem(k, v) });
// Und ihre Werkorte.
void runWorksitePurge({ get: (k) => window.localStorage.getItem(k), set: (k, v) => window.localStorage.setItem(k, v) });
void runMinePurge();
// Browser-Erweiterung „Brezelbach“ (#1027): meldet sich, wenn sie installiert ist.
startExtensionBridge();

// Service Worker: speichert die App für die Nutzung ohne Internet; Updates holt und meldet `appUpdate` (#175).
// Nicht in den Stationen des Benchmarks: Ein Update aus dem Rahmen würde die Seite darüber mitten im Lauf neu laden.
if (!inOwnBenchmark()) startAppUpdates();

// Pinch-to-Zoom unterbinden, damit sich das Layout nicht versehentlich verschiebt (#267).
disablePinchZoom();

// Kein Kontextmenü von Browser und System (Rechtsklick, langes Drücken): Es störte mitten im Spiel.
disableContextMenu();

const root = document.getElementById('root');
if (!root) throw new Error('Element #root fehlt.');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// „Vorleser prüfen“ (nur Betreiber-Geräte): Knopf über jedem Spiel, eigene Wurzel neben der App.
void import('./lib/voiceReview').then(({ voiceReviewOn, subscribeVoiceReview }) => {
  let mounted = false;
  const mount = () => {
    if (mounted || !voiceReviewOn()) return;
    mounted = true;
    void import('./components/VoiceReview').then(({ mountVoiceReview }) => mountVoiceReview());
  };
  subscribeVoiceReview(mount);
  mount();
});

// Bezahlte Spielzeit-Sitzung von der Startseite (`?sitzung=…`): eigene Wurzel neben der App, damit sie sie sperren kann.
if (new URLSearchParams(window.location.search).has('sitzung')) {
  const wache = document.createElement('div');
  document.body.append(wache);
  createRoot(wache).render(<Sitzungswaechter />);
}

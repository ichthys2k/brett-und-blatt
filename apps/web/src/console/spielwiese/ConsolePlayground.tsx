import { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { AVATARS } from '@brett-und-blatt/online';
import { KnsEmpty, KnsPage, askAlert, askText } from '@brett-und-blatt/ui';
import { createWorldVrStore, vrLocomotionToggles, type WorldCameraMode, type WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { useVrLocomotionSettings } from '@brett-und-blatt/welt3d/vr-einstellungen';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { Suspense, lazy, useCallback, useMemo, useRef, useState } from 'react';
import { PeopleBand, WorldMenu, technikOn, type WorldMenuSection } from '@brett-und-blatt/hud';
import { useNamensschilder } from '@brett-und-blatt/welt3d/sozial/namensschilder';
import { useFigure } from '../../lib/figureStore';
import { useWorldPeople } from '../welten/worldPeople';
import { GAME_SERVER, createRoom, useRoomConnection } from '../../lib/online';
import { navigate, pageAddress, paths } from '../../lib/router';
import { rememberInviteFromText, withInvite } from '../../lib/roomInvite';
import { KnockPage, KnockRequests, knockText } from '../../components/KnockParts';
import { storage, type Profile } from '../../lib/storage';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import {
  PLAYGROUND_CAMERA_LABELS,
  PLAYGROUND_CAMERA_MODES,
  PLAYGROUND_STARS,
} from './playgroundCourse';
import { parsePlaygroundRoomInput } from './playgroundNet';
import type { PlaygroundHudSnapshot } from './PlaygroundStage';
import './spielwiese.css';

/*
 * Schau- und Test-Spielwiese unter `#/spielwiese[/<code>]` (#1615, #1616):
 * lädt `three`, `welt3d` (inkl. `MeshHostTransport`) und `physik3d` erst über `React.lazy`,
 * sodass das Hauptpaket schlank bleibt.
 * Werkzeugtexte für Entwurf und Abnahme (wie `#/kulissen`), daher ohne i18n-Schlüssel und ohne Emoji.
 */

const LazyStage = lazy(() => import('./PlaygroundStage').then((m) => ({ default: m.PlaygroundStage })));
const LazyVrButton = lazy(() => import('../welten/WorldVrEntry').then((m) => ({ default: m.WorldVrEntry })));

export interface ConsolePlaygroundProps {
  code?: string;
  forceFallback?: boolean;
}

const INITIAL_HUD: PlaygroundHudSnapshot = {
  score: 0,
  totalStars: PLAYGROUND_STARS.length,
  clip: 'stehen',
  grounded: true,
  goalReached: false,
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  lights: 0,
  warnings: [],
  physicsReady: false,
};

function netModeLabel(mode: WorldNetChannelMode | undefined): string {
  if (mode === 'webrtc') return 'P2P';
  if (mode === 'fallback') return 'WS-Fallback';
  return 'Wartend';
}

export function ConsolePlayground({ code, forceFallback = false }: ConsolePlaygroundProps) {
  const playerFigure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const [cameraMode, setCameraMode] = useState<WorldCameraMode>('third');
  const [quality, setQuality] = useState<Figure3dQuality>(() => figure3dQuality());
  const [forceTouch, setForceTouch] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const [hud, setHud] = useState<PlaygroundHudSnapshot>(INITIAL_HUD);
  // VR (#2063): Laufen und Arme wie in den anderen Welten; die Einstellungen gelten für alle Welten gemeinsam.
  const vrStore = useMemo(() => createWorldVrStore(), []);
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const [roomBusy, setRoomBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const profile = useMemo<Profile | null>(() => {
    if (!code) return null;
    const saved = storage.loadProfile();
    if (saved && saved.name.trim()) return saved;
    return { name: 'Gast', avatar: AVATARS[0]! };
  }, [code]);

  const [roomState, connection] = useRoomConnection(code ?? '', profile);

  const handleReset = useCallback(() => {
    setResetNonce((n) => n + 1);
    setHud((prev) => ({
      ...INITIAL_HUD,
      ...(code ? { isHost: prev.isHost, peerCount: prev.peerCount, netMode: prev.netMode } : {}),
    }));
  }, [code]);

  const handleCreateRoom = useCallback(async () => {
    if (!GAME_SERVER || roomBusy) return;
    setRoomBusy(true);
    try {
      const nextCode = await createRoom({ isPublic: false });
      navigate(paths.playgroundRoom(nextCode, forceFallback ? { fallback: true } : undefined));
    } catch {
      await askAlert({
        title: 'Online-Tisch nicht erreichbar',
        text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.',
      });
    } finally {
      setRoomBusy(false);
    }
  }, [forceFallback, roomBusy]);

  const handleJoinRoom = useCallback(async () => {
    const answer = await askText(
      {
        title: 'Spielwiese-Tisch beitreten',
        text: 'Gib den 4-Emoji-Tischcode oder den Einladungs-Link ein.',
        action: 'Beitreten',
      },
      '',
    );
    if (!answer) return;
    const parsed = parsePlaygroundRoomInput(answer);
    if (!parsed) {
      await askAlert({
        title: 'Ungültiger Tischcode',
        text: 'Der Code besteht aus genau vier bekannten Tisch-Bildern oder einem gültigen Spielwiese-Link.',
      });
      return;
    }
    rememberInviteFromText(answer);
    navigate(paths.playgroundRoom(parsed, forceFallback ? { fallback: true } : undefined));
  }, [forceFallback]);

  const handleCopyLink = useCallback(() => {
    if (!code) return;
    const url = pageAddress(window.location, withInvite(paths.playgroundRoom(code), code));
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  }, [code]);

  const handleLeaveRoom = useCallback(() => {
    connection?.leave();
    navigate(paths.playground);
  }, [connection]);

  // Leuteband oben rechts (G1 #1966); die Spielwiese hat keine Sprache.
  const people = useWorldPeople({ roomState, connection });
  const roomStatus = code
    ? roomState?.status === 'open'
      ? `${hud.isHost ? 'Host' : 'Mitspieler'} · Mitspieler: ${hud.peerCount ?? 0} · Kanal: ${netModeLabel(hud.netMode)}`
      : roomState?.status === 'gone'
        ? 'Tisch nicht gefunden'
        : 'Verbinde...'
    : null;
  // Weltmenü (G1 #1966): Kamera, Optionen, Raum und Messwerte aus der früheren Kopfzeile, gleiche Funktionen.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef, { fangErlaubt: cameraMode !== 'topdown' && cameraMode !== 'vrDiorama' });
  const { menuItem: namenItem } = useNamensschilder();
  const bildschirm = immersionMenuItems(vm, 'Blick mit der Maus');
  const menuSections: WorldMenuSection[] = [
    ...(bildschirm.length > 0 ? [{ id: 'bildschirm', items: bildschirm }] : []),
    { id: 'view', items: [...PLAYGROUND_CAMERA_MODES.map((mode) => ({ id: `cam-${mode}`, label: PLAYGROUND_CAMERA_LABELS[mode], pressed: cameraMode === mode, onSelect: () => setCameraMode(mode), attrs: { 'data-camera': mode } })), namenItem] },
    {
      id: 'vr',
      title: 'VR',
      items: [
        { id: 'vr-brille', label: 'VR-Brille', content: <Suspense fallback={null}><LazyVrButton store={vrStore} className="spw-btn" /></Suspense> },
        // Ohne Teleport (nur in Block-Welten) und ohne Palette (die Spielwiese hat kein HUD zum Anzeigen).
        ...vrLocomotionToggles(vrLoco, setVrLoco, { noTeleport: true, palette: false }),
      ],
    },
    { id: 'figure', items: [{ id: 'figur', label: 'Figur rund', hint: 'Weiche Kanten statt Klötzchen', checked: quality === 'schoen', onToggle: (on) => setQuality(on ? 'schoen' : 'einfach') }] },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: !GAME_SERVER
        ? []
        : !code
          ? [
              { id: 'create-room', label: roomBusy ? 'Erstelle...' : 'Online-Tisch', disabled: roomBusy, onSelect: () => void handleCreateRoom(), attrs: { 'data-action': 'create-room' } },
              { id: 'join-room', label: 'Beitreten', onSelect: () => void handleJoinRoom(), attrs: { 'data-action': 'join-room' } },
            ]
          : [
              { id: 'room-code', label: 'Tischcode', value: code },
              ...(roomStatus ? [{ id: 'netz', label: roomStatus }] : []),
              { id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', stay: true, onSelect: handleCopyLink, attrs: { 'data-action': 'copy-room' } },
              { id: 'leave-room', label: 'Tisch verlassen', onSelect: handleLeaveRoom, attrs: { 'data-action': 'leave-room' } },
            ],
    },
    { id: 'restart', items: [{ id: 'reset', label: 'Neu starten', onSelect: handleReset }] },
    {
      id: 'world',
      title: 'Messwerte',
      items: [
        { id: 'clip', label: 'Figur', value: `${hud.clip} · ${hud.grounded ? 'Boden' : 'Luft'}` },
        // Entwicklerwerte nur mit `?technik=1` (G3 #1968).
        ...(technikOn() ? [{ id: 'technik', label: 'Bilder je Sekunde, Aufrufe, Dreiecke, Lichter', value: `${hud.fps} · ${hud.drawCalls} · ${hud.triangles} · ${hud.lights}` }] : []),
        ...(!hud.physicsReady ? [{ id: 'physik', label: 'Physik lädt...' }] : []),
        ...(technikOn() && hud.warnings.length > 0 ? [{ id: 'warnung', label: hud.warnings[0]! }] : []),
      ],
    },
  ];

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Spielwiese" subtitle="3D-Testparcours (#1615)">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  if (knockText(roomState?.status)) return <KnockPage title="Spielwiese" status={roomState?.status} onBack={handleLeaveRoom} />;

  return (
    <ConsoleFrame tab={null}>
      <KnockRequests room={roomState?.room} you={roomState?.you} connection={connection} />
      <div ref={shellRef} className="spw-shell">

        <div className="spw-viewport">
          <WorldMenu title="Spielwiese" onBack={() => navigate(worldReturnOr(paths.menu))} sections={menuSections} fixed />
          <div className="spw-goal" aria-live="polite">
            Sterne: {hud.score} / {hud.totalStars}
            {hud.goalReached ? ' · Ziel erreicht' : ''}
          </div>
          <PeopleBand {...people} fixed />
          <Suspense fallback={<div className="spw-loading">3D-Spielwiese wird geladen...</div>}>
            <LazyStage
              playerFigure={playerFigure}
              cameraMode={cameraMode}
              quality={quality}
              forceTouch={forceTouch}
              resetNonce={resetNonce}
              connection={connection}
              roomState={roomState}
              iceServerUrl={GAME_SERVER}
              forceFallback={forceFallback}
              onCameraChange={setCameraMode}
              onReset={handleReset}
              onHudUpdate={setHud}
              vrStore={vrStore}
              vrLoco={vrLoco}
            />
          </Suspense>
        </div>
      </div>
    </ConsoleFrame>
  );
}

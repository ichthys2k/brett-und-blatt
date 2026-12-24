import { useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { PeopleBand, WorldMenu, type WorldMenuSection } from '@brett-und-blatt/hud';
import { KnsEmpty, KnsPage, askAlert, askText } from '@brett-und-blatt/ui';
import { Suspense, lazy, useCallback, useState, useRef } from 'react';
import { GAME_SERVER, createRoom } from '../../lib/online';
import { navigate, paths } from '../../lib/router';
import { party } from '../../lib/party';
import { wantBringParty } from '../../lib/partyBring';
import { parsePlaygroundRoomInput } from '../spielwiese/playgroundNet';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { useWorldPeople } from '../welten/worldPeople';
import '../spielwiese/spielwiese.css';
import './minigolf.css';
import { GOLF_LEVELS, loadBestTotal, saveBestTotal, scoreWord } from './golfCourse';
import type { GolfHud } from './GolfStage';
import { GolfRoom } from './GolfRoom';

/*
 * Minigolf `#/minigolf` (#2112, B1): sechs Bahnen allein, Ziehen und Loslassen wie eine Schleuder, auf Handy,
 * Maus und Controller-Zeiger gleich. Gewaltfrei und ohne Rangliste: gezählt wird nur gegen den eigenen Bestwert
 * auf diesem Gerät. Zu mehreren reihum im privaten Raum: `GolfRoom.tsx` (B1b). `three` lädt erst über `React.lazy`.
 */

const LazyStage = lazy(() => import('./GolfStage').then((m) => ({ default: m.GolfStage })));

const INITIAL_HUD: GolfHud = { strokes: 0, phase: 'aim', splashed: false, power: 0 };

/** Menüpunkte „Zu mehreren“: privaten Raum anlegen oder einem beitreten (Räume sind nie öffentlich gelistet). */
function useRoomMenu(): WorldMenuSection[] {
  const [busy, setBusy] = useState(false);
  const create = useCallback(async () => {
    if (!GAME_SERVER || busy) return;
    setBusy(true);
    try {
      const code = await createRoom({ isPublic: false, world: true });
      if (party.leads()) party.announce(code, 'minigolf');
      navigate(paths.minigolfRoom(code));
    } catch {
      await askAlert({ title: 'Online-Tisch nicht erreichbar', text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.' });
    } finally {
      setBusy(false);
    }
  }, [busy]);
  const join = useCallback(async () => {
    const answer = await askText({ title: 'Minigolf-Tisch beitreten', text: 'Gib den Tischcode oder den Einladungs-Link ein.', action: 'Beitreten' }, '');
    if (!answer) return;
    const parsed = parsePlaygroundRoomInput(answer);
    if (!parsed) {
      await askAlert({ title: 'Ungültiger Tischcode', text: 'Der Code besteht aus genau vier bekannten Tisch-Bildern oder einem gültigen Minigolf-Link.' });
      return;
    }
    wantBringParty(parsed);
    navigate(paths.minigolfRoom(parsed));
  }, []);
  if (!GAME_SERVER) return [];
  return [
    {
      id: 'mehrspieler',
      title: 'Zu mehreren',
      items: [
        { id: 'create-room', label: busy ? 'Erstelle...' : 'Neuer Tisch mit Freunden', disabled: busy, onSelect: () => void create(), attrs: { 'data-action': 'create-room' } },
        { id: 'join-room', label: 'Tisch beitreten', onSelect: () => void join(), attrs: { 'data-action': 'join-room' } },
      ],
    },
  ];
}

export function ConsoleGolf({ code }: { code?: string }) {
  const roomMenu = useRoomMenu();
  if (code) return <GolfRoom code={code} extraMenu={[]} />;
  return <SoloGolf roomMenu={roomMenu} />;
}

function SoloGolf({ roomMenu }: { roomMenu: WorldMenuSection[] }) {
  const shell = useRef<HTMLDivElement>(null);
  useVollbildMaus(shell, { fangErlaubt: false });
  const [webgl] = useState(() => canUseWebGL());
  const [index, setIndex] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [hud, setHud] = useState<GolfHud>(INITIAL_HUD);
  const [resetNonce, setResetNonce] = useState(0);
  const [holeDone, setHoleDone] = useState<number | null>(null);
  const [best, setBest] = useState<number | null>(() => loadBestTotal());
  const people = useWorldPeople({ roomState: null, connection: null });

  const level = GOLF_LEVELS[index]!;
  const finished = scores.length === GOLF_LEVELS.length;
  const total = scores.reduce((a, b) => a + b, 0);

  const goTo = useCallback((i: number) => {
    setIndex(i);
    setHoleDone(null);
    setHud(INITIAL_HUD);
    setResetNonce((n) => n + 1);
  }, []);

  const restartAll = useCallback(() => {
    setScores([]);
    goTo(0);
  }, [goTo]);

  const handleSunk = useCallback(
    (strokes: number) => {
      setHoleDone(strokes);
      setScores((prev) => {
        const next = [...prev.slice(0, index), strokes];
        if (next.length === GOLF_LEVELS.length) setBest(saveBestTotal(next.reduce((a, b) => a + b, 0)));
        return next;
      });
    },
    [index],
  );

  const next = () => {
    if (index + 1 < GOLF_LEVELS.length) goTo(index + 1);
    else setHoleDone(null);
  };

  const menuSections: WorldMenuSection[] = [
    {
      id: 'levels',
      title: 'Bahnen',
      items: GOLF_LEVELS.map((l, i) => ({ id: `bahn-${l.id}`, label: `${i + 1}. ${l.name}`, pressed: i === index, stay: false, onSelect: () => goTo(i), attrs: { 'data-level': l.id } })),
    },
    {
      id: 'restart',
      items: [
        { id: 'bahn-neu', label: 'Bahn neu beginnen', onSelect: () => goTo(index) },
        { id: 'alles-neu', label: 'Alles von vorn', onSelect: restartAll },
      ],
    },
    ...roomMenu,
  ];

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Minigolf" subtitle="Sechs Bahnen allein">
          <KnsEmpty title="WebGL nicht verfügbar" text="In diesem Browser oder Profil steht keine 3D-Grafik bereit." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const hintText = hud.splashed ? 'Ins Wasser gerollt: zurück an den letzten Platz, ohne Strafe.' : hud.strokes === 0 ? level.hint : '';

  return (
    <ConsoleFrame tab={null}>
      <div ref={shell} className="spw-shell" data-minigolf>
        <div className="spw-viewport">
          <WorldMenu title="Minigolf" onBack={() => navigate(worldReturnOr(paths.menu))} sections={menuSections} fixed />
          <PeopleBand {...people} fixed />
          <div className="mgf-board" aria-live="polite">
            <strong>
              Bahn {index + 1}/{GOLF_LEVELS.length} · {level.name}
            </strong>
            <span>
              Schläge: <strong data-strokes>{hud.strokes}</strong> · Par {level.par}
            </span>
            {hintText && <span className="mgf-hint">{hintText}</span>}
          </div>
          <Suspense fallback={<div className="spw-loading">Minigolf wird geladen...</div>}>
            <LazyStage level={level} resetNonce={resetNonce} onHud={setHud} onSunk={handleSunk} />
          </Suspense>
          {holeDone !== null && !finished && (
            <div className="mgf-card" role="dialog" aria-label="Bahn geschafft">
              <h2>{scoreWord(holeDone, level.par)}</h2>
              <p>
                {holeDone} {holeDone === 1 ? 'Schlag' : 'Schläge'} auf „{level.name}“ (Par {level.par}).
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={next} data-action="weiter">
                Nächste Bahn
              </button>
            </div>
          )}
          {finished && holeDone !== null && (
            <div className="mgf-card" role="dialog" aria-label="Alle Bahnen geschafft">
              <h2>Alle sechs Bahnen geschafft!</h2>
              <p>
                Zusammen {total} Schläge{best !== null && ` · dein Bestwert auf diesem Gerät: ${best}`}.
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={restartAll} data-action="nochmal">
                Noch einmal spielen
              </button>
            </div>
          )}
        </div>
      </div>
    </ConsoleFrame>
  );
}

/*
 * Figurenzauber unter `#/figurenzauber[/<code>]`: verdeckte Rollen in 3D. Kein Freitext,
 * keine Sprache. Die Bühne (three, Rapier) lädt erst im Raum.
 */
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { HudActionButton, HudRoot, KeyLegend, PeopleBand, WorldMenu, useEventFeed, useHudKeys, useHudPad, useInputDevice, type HudPlacement, type WorldMenuSection } from '@brett-und-blatt/hud';
import { Crosshair, EventFeed, GoalChip } from '@brett-und-blatt/hud';
import { legendEntries } from '@brett-und-blatt/hud/light';
import { BOT_LEVELS } from '@brett-und-blatt/engine';
import { AVATARS, parseRoomCode } from '@brett-und-blatt/online';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { KnsActionRow, KnsButton, KnsDialog, KnsEmpty, KnsPage, KnsSection, askAlert, askConfirm, askText } from '@brett-und-blatt/ui';
import { readCalmMode, writeCalmMode } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { FZ_MAX_PLAYERS, FZ_MIN_PLAYERS, FZ_PLAYABLE, createState, fzSaying, mapById, viewFor, type FzView } from '@brett-und-blatt/world-figurenzauber';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KnockPage, KnockRequests, knockText } from '../../components/KnockParts';
import { FIGURENZAUBER } from '../../lib/directGames';
import { useFigure } from '../../lib/figureStore';
import { levelLabel } from '../../lib/format';
import { GAME_SERVER, createRoom, onlineErrorKey, useRoomConnection } from '../../lib/online';
import { navigate, pageAddress, paths } from '../../lib/router';
import { rememberInviteFromText, withInvite } from '../../lib/roomInvite';
import { storage, type Profile } from '../../lib/storage';
import { t } from '../../i18n';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { useWorldPeople } from '../welten/worldPeople';
import { parsePlaygroundRoomInput } from '../spielwiese/playgroundNet';
import { FigurRad, type FzRad } from './FigurSozial';
import { NO_AIM, type FigurAim } from './FigurStage';
import { FIGUR_HUD } from './hud';
import { DONE_TEXT, REJECT_TEXT, ROLE_NAME, ROLE_TEXT, clock, endText } from './texts';
import './figurenzauber.css';

/** Mit „Sagen“ braucht die Tastenleiste einen Platz mehr, sonst fiele „Karte“ weg. */
const LEGEND_MAX = 7;
const QUIET_TEXT = 'Die Tischleitung hat Sätze und Gesten ausgeschaltet.';
const USE_LABEL = { seal: 'Siegel nehmen', pickup: 'Laterne aufheben', escape: 'Entkommen', sneak: 'Durch den Geheimweg' } as const;
const LazyStage = lazy(() => import('./FigurStage').then((m) => ({ default: m.FigurStage })));

const TITLE = 'Figurenzauber';
export function ConsoleFigurenzauber({ code, preview, map }: { code?: string; preview?: boolean; map?: string }) {
  const [webgl] = useState(() => canUseWebGL());
  if (webgl && preview) return <Vorschau />;
  if (!webgl || !GAME_SERVER) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title={TITLE}>
          <KnsEmpty title={webgl ? 'Kein Spieleserver' : 'WebGL nicht verfügbar'} text={webgl ? 'Figurenzauber braucht eine Verbindung zum Spieleserver.' : 'In diesem Browser steht keine 3D-Grafik bereit.'} />
        </KnsPage>
      </ConsoleFrame>
    );
  }
  return code ? <Tisch code={code} /> : <Eingang map={map} />;
}

// Das Zeichen steht hinten, damit die Anfangsbuchstaben in der Personenleiste stimmen.
const botName = (id: string) => `Computer ${id.replace(/\D/g, '')} 🤖`;

const PREVIEW_CONNECTION = { send: () => undefined, onFigur: () => () => undefined, onFigurPose: () => () => undefined } as unknown as NonNullable<SpielProps['connection']>;

/**
 * Nur die Standardkarte mit der eigenen Figur, ohne Server und ohne Tisch: Daraus nimmt `scripts/welten-bilder.mjs` Bild
 * und Clip der Kachel auf.
 */
function Vorschau() {
  const playerFigure = useFigure();
  const view = useMemo<FzView>(() => {
    const v = viewFor(createState('vorschau'), mapById(''), 'vorschau', 1, FZ_MIN_PLAYERS, 0);
    // Im Burghof, mit Blick auf den Hauptbau.
    return { ...v, you: { ...v.you, pos: [0, 0, -2] } };
  }, []);
  const offsetRef = useRef(0);
  const hiddenRef = useRef<ReadonlySet<string>>(new Set());
  const calmRef = useRef(true);
  const nothing = useCallback(() => undefined, []);
  return (
    <ConsoleFrame tab={null}>
      <div className="fzb-shell" data-fzb-preview="">
        <div className="fzb-viewport">
          <Suspense fallback={<div className="fzb-loading">Karte wird geladen …</div>}>
            <LazyStage connection={PREVIEW_CONNECTION} view={view} offsetRef={offsetRef} you="vorschau" members={[]} playerFigure={playerFigure} suspended={false} forceTouch={false} modeId="warten" touchPlacement={null} onMain={nothing} onSecondary={nothing} onAim={nothing} onNotice={nothing} hiddenRef={hiddenRef} calmRef={calmRef} help={false} onHelpClose={nothing} />
          </Suspense>
        </div>
      </div>
    </ConsoleFrame>
  );
}

/** Gewünschte Karte für einen neu angelegten Tisch (Portal in der Stadt); der Warteraum stellt sie einmal ein. */
const kartenWunsch = (code: string): string => `brett-und-blatt:figurenzauber-karte:${code}`;

/** Ohne Tischcode: anlegen oder beitreten. `map`: Karte, an deren Ort man in der Stadt steht. */
function Eingang({ map }: { map?: string }) {
  const karte = FZ_PLAYABLE.find((m) => m.id === map);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const code = await createRoom({ figurenzauber: true });
      if (karte) {
        try {
          sessionStorage.setItem(kartenWunsch(code), karte.id);
        } catch {
          /* ohne Speicher bleibt die Standardkarte */
        }
      }
      navigate(paths.figurenzauberRoom(code));
    } catch (error) {
      await askAlert({ title: 'Online-Tisch nicht erreichbar', text: t(onlineErrorKey(error)) });
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    const answer = await askText({ title: 'Tisch beitreten', text: 'Gib den 4-Emoji-Tischcode oder den Einladungs-Link ein.', action: 'Beitreten' }, '');
    if (!answer) return;
    const code = parsePlaygroundRoomInput(answer) ?? parseRoomCode(answer);
    if (!code) return void (await askAlert({ title: 'Ungültiger Tischcode', text: 'Der Code besteht aus vier Tisch-Bildern oder einem Einladungs-Link.' }));
    rememberInviteFromText(answer);
    navigate(paths.figurenzauberRoom(code));
  };
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title={TITLE} subtitle={FIGURENZAUBER.description}>
        {karte && <p data-fzb-karte={karte.id}>Gespielt wird auf der Karte <strong>{karte.name}</strong>.</p>}
        <div className="fzb-actions">
          <KnsButton variant="primary" disabled={busy} onClick={() => void create()} data-action="create-room">
            {busy ? 'Tisch wird angelegt …' : 'Online-Tisch anlegen'}
          </KnsButton>
          <KnsButton onClick={() => void join()} data-action="join-room">
            Beitreten
          </KnsButton>
        </div>
        <KnsSection title="So geht’s">
          <ul className="fzb-howto">
            {FIGURENZAUBER.howToPlay.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

function Tisch({ code }: { code: string }) {
  const playerFigure = useFigure();
  const profile = useMemo<Profile>(() => {
    const saved = storage.loadProfile();
    return saved && saved.name.trim() ? saved : { name: 'Gast', avatar: AVATARS[0]! };
  }, []);
  const [roomState, connection] = useRoomConnection(code, profile);
  const [view, setView] = useState<FzView | null>(null);
  const offsetRef = useRef(0);
  const feed = useEventFeed();

  useEffect(() => {
    if (!connection) return;
    return connection.onFigur((m) => {
      offsetRef.current = m.now - Date.now();
      if (m.view) setView(m.view);
      if (m.result && !m.result.ok) feed.push(m.result.act === 'say' && m.result.why === 'closed' ? QUIET_TEXT : REJECT_TEXT[m.result.why ?? 'forbidden'], 'warning');
      else if (m.result && DONE_TEXT[m.result.act]) feed.push(DONE_TEXT[m.result.act]!, 'success');
    });
  }, [connection, feed.push]);

  // Teilnehmen, auch wieder nach einem Verbindungsabbruch.
  const open = roomState?.status === 'open';
  useEffect(() => {
    if (open) connection?.send({ type: 'figur', action: { act: 'enter' } });
  }, [open, connection]);

  const leave = useCallback(() => {
    connection?.send({ type: 'figur', action: { act: 'quit' } });
    connection?.leave();
    navigate(paths.figurenzauber);
  }, [connection]);

  if (knockText(roomState?.status)) return <KnockPage title={TITLE} status={roomState?.status} onBack={leave} />;
  if (roomState?.status === 'gone' || roomState?.status === 'kicked') {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title={TITLE}>
          <KnsEmpty title={roomState.status === 'gone' ? 'Tisch nicht gefunden' : 'Du bist nicht mehr am Tisch'} text="Lege einen neuen Tisch an oder lass dir den Link noch einmal schicken." />
          <KnsButton onClick={() => navigate(paths.figurenzauber)}>Zurück</KnsButton>
        </KnsPage>
      </ConsoleFrame>
    );
  }
  return <Spiel code={code} roomState={roomState} connection={connection} view={view} offsetRef={offsetRef} feed={feed} playerFigure={playerFigure} onLeave={leave} />;
}

interface SpielProps {
  code: string;
  roomState: ReturnType<typeof useRoomConnection>[0];
  connection: ReturnType<typeof useRoomConnection>[1];
  view: FzView | null;
  offsetRef: React.RefObject<number>;
  feed: ReturnType<typeof useEventFeed>;
  playerFigure: ReturnType<typeof useFigure>;
  onLeave: () => void;
}

function Spiel({ code, roomState, connection, view, offsetRef, feed, playerFigure, onLeave }: SpielProps) {
  const room = roomState?.room ?? null;
  const you = roomState?.you ?? null;
  const people = useMemo(() => (room?.members ?? []).filter((m) => m.connected), [room]);
  // Computerspieler stehen in der Sicht, nicht unter den Mitgliedern des Raums; gekennzeichnet mit 🤖.
  const botList = view?.bots;
  const members = useMemo(() => [...people, ...(botList ?? []).map((b) => ({ id: b.id, name: botName(b.id) }))], [people, botList]);
  const isHost = Boolean(you && room?.hostId === you);
  const nameOf = (id: string) => (id === you ? 'Du' : (members.find((m) => m.id === id)?.name ?? room?.members.find((m) => m.id === id)?.name ?? '?'));
  const [addingBot, setAddingBot] = useState(false);

  const [aim, setAim] = useState<FigurAim>(NO_AIM);
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const [forceTouch, setForceTouch] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lobbyHidden, setLobbyHidden] = useState(false);
  const [endHidden, setEndHidden] = useState(0);
  const [roleSeen, setRoleSeen] = useState(0);
  const [picks, setPicks] = useState<readonly string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  // Sätze und Gesten: Rad, Ruhemodus (je Gerät), Ausgeblendete und das Hilfefenster.
  const [rad, setRad] = useState<FzRad>(null);
  const [help, setHelp] = useState(false);
  const [calm, setCalm] = useState(() => readCalmMode(window.localStorage));
  const calmRef = useRef(calm);
  calmRef.current = calm;
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const toggleHidden = useCallback((id: string) => setHidden((cur) => (cur.has(id) ? new Set([...cur].filter((x) => x !== id)) : new Set([...cur, id]))), []);
  const toggleCalm = useCallback(() => {
    writeCalmMode(window.localStorage, !calmRef.current);
    setCalm(!calmRef.current);
  }, []);
  const worldPeople = useWorldPeople({ roomState, connection, hidden, onToggleHidden: toggleHidden });
  const canSpeak = Boolean(view && !view.quiet && (view.phase === 'waiting' || view.you.state === 'alive'));
  const nameRef = useRef<(id: string) => string>(() => '?');
  nameRef.current = nameOf;
  // Sätze anderer auch im Ereignisband lesen, falls die Blase außerhalb des Bildes steht.
  useEffect(() => {
    if (!connection) return;
    return connection.onFigur((m) => {
      const said = m.said && fzSaying(m.said.say);
      if (!m.said || !said || m.said.from === you || calmRef.current || hiddenRef.current.has(m.said.from)) return;
      feed.push(`${nameRef.current(m.said.from)}${said.gesture ? ' ' : ': '}${said.text}`, 'info', 3000);
    });
  }, [connection, feed.push, you]);
  // Vollbild und Maus-Fang wie in den übrigen 3D-Welten: Fenster (`aria-modal`) geben die Maus frei und holen sie zurück.
  const shellRef = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shellRef);
  const touchShown = forceTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

  // Sekundentakt für die Anzeige der Restzeit.
  const [, setBeat] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setBeat((n) => n + 1), 500);
    return () => window.clearInterval(timer);
  }, []);
  const now = Date.now() + offsetRef.current;
  const left = view?.until ? view.until - now : 0;

  const phase = view?.phase ?? 'waiting';
  const role = view?.you.role ?? null;
  const ghost = phase !== 'waiting' && view?.you.state !== 'alive';
  const modeId = phase === 'waiting' || !view ? 'warten' : ghost ? 'geist' : (role ?? 'warten');
  const lanternReady = view?.you.lantern ? view.you.lantern.readyAt <= now : false;

  useEffect(() => {
    if (phase === 'head') {
      setPicks([]);
      setLobbyHidden(false);
    }
  }, [phase, view?.round]);
  // Die Rollenkarte verschwindet von selbst.
  const showRole = Boolean(view && role && phase === 'head' && roleSeen !== view.round);
  useEffect(() => {
    if (!showRole || !view) return;
    const timer = window.setTimeout(() => setRoleSeen(view.round), 9000);
    return () => window.clearTimeout(timer);
  }, [showRole, view?.round]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback((action: Extract<Parameters<NonNullable<SpielProps['connection']>['send']>[0], { type: 'figur' }>['action']) => connection?.send({ type: 'figur', action }), [connection]);

  const notice = useCallback((text: string) => feed.push(text, 'info'), [feed.push]);

  const latest = useRef({ view, aim, modeId, showRole });
  latest.current = { view, aim, modeId, showRole };
  const onAction = useCallback(
    (id: string) => {
      const { view: v, aim: a } = latest.current;
      if (id === 'radial') {
        if (!v) return;
        if (v.quiet) return void feed.push(QUIET_TEXT, 'warning', 2000);
        if (v.phase !== 'waiting' && v.you.state !== 'alive') return void feed.push('Bis zum Ende der Runde bleibst du still.', 'warning', 2000);
        setRad('main');
        return;
      }
      if (id === 'tisch') {
        setLobbyHidden(false);
        setEndHidden(0);
        return;
      }
      if (!v || v.phase !== 'play') return;
      if (id === 'verzaubern' || id === 'karte' || id === 'laterne') {
        const target = id === 'verzaubern' ? a.touch : id === 'karte' ? a.card : a.lantern;
        if (!target) return feed.push(id === 'verzaubern' ? 'Niemand nah genug.' : 'Niemand im Blick.', 'warning', 1500);
        send({ act: id === 'verzaubern' ? 'touch' : id === 'karte' ? 'card' : 'lantern', target });
      } else if (id === 'benutzen') {
        if (a.use === 'seal' && a.seal) send({ act: 'seal', seal: a.seal });
        else if (a.use && a.use !== 'seal') send({ act: a.use });
      }
    },
    [send, feed.push],
  );
  const onMain = useCallback(() => {
    // Mit gefangener Maus ist der Knopf der Rollenkarte nicht anklickbar: Klick oder F legt sie weg.
    if (latest.current.showRole) return void setRoleSeen(latest.current.view!.round);
    const m = latest.current.modeId;
    if (m === 'verwandler') onAction('verzaubern');
    else if (latest.current.view?.you.lantern) onAction('laterne');
  }, [onAction]);
  const onSecondary = useCallback(() => {
    if (latest.current.modeId !== 'verwandler') return;
    // LT bzw. Rechtsklick: ohne Ziel für die Karte gehen Stromschalter und Geheimweg.
    const { aim: a } = latest.current;
    onAction(!a.card && a.use ? 'benutzen' : 'karte');
  }, [onAction]);

  const device = useInputDevice();
  const keys = device === 'keyboard' || device === 'mouse';

  // „Benutzen“ steht als Knopf im Ereignisband, solange es etwas zu benutzen gibt.
  useEffect(() => {
    const label = aim.use ? (aim.use === 'power' ? (view?.dark ? 'Licht wieder an' : 'Strom auf den Aufzug') : USE_LABEL[aim.use]) : null;
    feed.pin('benutzen', label ? { text: keys ? 'Hier kannst du etwas tun (Taste E).' : 'Hier kannst du etwas tun.', actions: [{ label, onPress: () => onAction('benutzen'), data: { fzb: 'benutzen' } }] } : null);
  }, [aim.use, view?.dark, keys, feed.pin, onAction]);
  const showLobby = phase === 'waiting' && Boolean(view);
  useEffect(() => {
    if (!isHost || !showLobby || !view) return;
    try {
      const wunsch = sessionStorage.getItem(kartenWunsch(code));
      if (!wunsch) return;
      if (view.map === wunsch) sessionStorage.removeItem(kartenWunsch(code));
      else send({ act: 'map', map: wunsch });
    } catch {
      /* ohne Speicher bleibt die Standardkarte */
    }
  }, [isHost, showLobby, view, code, send]);
  const lobbyOpen = showLobby && !lobbyHidden;
  // Das Ergebnis erscheint einen Augenblick später, damit man den letzten Zauber noch sieht.
  const [endShown, setEndShown] = useState(false);
  useEffect(() => {
    if (phase !== 'end') return setEndShown(false);
    const timer = window.setTimeout(() => setEndShown(true), 1500);
    return () => window.clearTimeout(timer);
  }, [phase]);
  const endOpen = Boolean(endShown && view && phase === 'end' && view.ending && endHidden !== view.round);
  // Rad weg, sobald man nicht mehr sprechen darf oder ein anderes Fenster kommt.
  useEffect(() => {
    if (!canSpeak || lobbyOpen || endOpen) setRad(null);
  }, [canSpeak, lobbyOpen, endOpen]);
  const suspended = lobbyOpen || endOpen || menuOpen || rad !== null || help;

  // Weggelegter Warteraum bzw. weggelegtes Ergebnis: Knopf im Ereignisband, Weltmenü und Taste T holen es zurück.
  const tableHidden = showLobby && lobbyHidden;
  const resultHidden = Boolean(endShown && view && phase === 'end' && view.ending && endHidden === view.round);
  useEffect(() => {
    const [text, label] = tableHidden ? ['Die Runde hat noch nicht begonnen.', 'Tisch zeigen'] : resultHidden ? ['Die Runde ist zu Ende.', 'Ergebnis zeigen'] : [null, ''];
    feed.pin('tisch', text ? { text: keys ? `${text} Taste T: ${label}.` : text, actions: [{ label, onPress: () => onAction('tisch') }] } : null);
  }, [tableHidden, resultHidden, keys, feed.pin, onAction]);
  // „T Tisch“ steht nur in der Tastenleiste, wenn es etwas zurückzuholen gibt.
  const legendSpec = tableHidden || resultHidden ? FIGUR_HUD : { ...FIGUR_HUD, actions: FIGUR_HUD.actions.filter((a) => a.id !== 'tisch') };

  // Esc schließt Warteraum bzw. Ergebnis (wie „Umschauen“); ohne offenes Fenster öffnet es das Weltmenü.
  useEffect(() => {
    if ((!lobbyOpen && !endOpen) || menuOpen || addingBot) return;
    const onKey = (event: KeyboardEvent) => {
      // Liegt noch ein Fenster darüber (Rückfrage, Systemmenü), gehört Esc diesem.
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || document.querySelectorAll('[aria-modal="true"]').length > 1) return;
      event.preventDefault();
      if (lobbyOpen) setLobbyHidden(true);
      else if (view) setEndHidden(view.round);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lobbyOpen, endOpen, menuOpen, addingBot, view?.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vor dem ersten Klick ist die Maus noch frei; im Spiel sagt das Ereignisband, wie man sie fängt.
  const mouseHint = keys && !suspended && vm.mausMoeglich && (vm.mausZustand === 'bereit' || vm.mausZustand === 'fehler');
  useEffect(() => {
    feed.pin('maus', mouseHint ? { text: 'Klick ins Spiel, um dich mit der Maus umzusehen.' } : null);
  }, [mouseHint, feed.pin]);

  useHudKeys({ spec: FIGUR_HUD, mode: modeId, onAction, enabled: !suspended });
  useHudPad({ spec: FIGUR_HUD, mode: modeId, onAction, enabled: !suspended });

  const link = () => pageAddress(window.location, withInvite(paths.figurenzauberRoom(code), code));
  const copyLink = () => {
    void navigator.clipboard?.writeText(link()).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const menuSections: WorldMenuSection[] = [
    { id: 'view', items: immersionMenuItems(vm, 'Blick mit der Maus, links zaubern bzw. leuchten, rechts Karte') },
    { id: 'touch', items: [{ id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Sticks und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }] },
    {
      id: 'room',
      items: [
        ...(canSpeak ? [{ id: 'say', label: 'Sätze und Gesten', hint: 'Auch mit G bzw. Steuerkreuz runter', onSelect: () => setRad('main') }] : []),
        { id: 'calm', label: 'Ruhemodus', hint: 'Sätze und Gesten anderer ausblenden', checked: calm, onToggle: toggleCalm },
        ...(isHost && view ? [{ id: 'table-say', label: 'Sätze und Gesten am Tisch', hint: 'Für alle ein- oder ausschalten', checked: !view.quiet, onToggle: (on: boolean) => send({ act: 'quiet', on: !on }) }] : []),
        { id: 'help', label: 'Hilfe', hint: 'Anlaufstellen', onSelect: () => setHelp(true) },
        ...(tableHidden || resultHidden ? [{ id: 'show-table', label: tableHidden ? 'Tisch zeigen' : 'Ergebnis zeigen', onSelect: () => onAction('tisch') }] : []),
        { id: 'room-code', label: 'Tischcode', value: code },
        { id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', stay: true, onSelect: copyLink, attrs: { 'data-action': 'copy-room' } },
        ...(isHost && view?.running ? [{ id: 'stop', label: 'Runde abbrechen', onSelect: () => send({ act: 'stop' }) }] : []),
        { id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeave, attrs: { 'data-action': 'leave-room' } },
      ],
    },
  ];

  // Leute wie in den anderen Welten (Ausblenden, Melden); Computerspieler lassen sich nur ausblenden.
  const bandPeople = [
    ...worldPeople.people,
    ...(botList ?? []).map((b) => ({ id: `room:${b.id}`, name: botName(b.id), canHide: true, hidden: hidden.has(b.id) })),
  ];
  const report = async (id: string) => {
    const name = bandPeople.find((p) => p.id === id)?.name ?? '?';
    const text = `${name} melden? Du siehst dann keine Sätze und Gesten dieser Person mehr. Melden zwei, kommen sie zehn Minuten lang bei niemandem an.`;
    if (await askConfirm(text)) worldPeople.onReportConfirmed?.(id);
  };

  const targetId = aim.touch ?? aim.card ?? aim.lantern;
  const sealCount = view ? mapById(view.map).seals.length : 0;
  const darkLeft = view?.dark ? view.dark.until - now : 0;
  const goal = !view
    ? { title: 'Verbinde …', note: undefined }
    : phase === 'waiting'
      ? { title: 'Warteraum', note: `${view.present} am Tisch` }
      : {
          title: `${role ? ROLE_NAME[role] : 'Zuschauer'}${ghost ? ' (Geist)' : ''} · ${clock(left)}`,
          note:
            phase === 'head'
              ? 'Verteilt euch!'
              : phase === 'end'
                ? 'Runde zu Ende'
                : role === 'verwandler'
                  ? `Zauber ${(view.you.touchAt ?? 0) <= now ? 'bereit' : clock(view.you.touchAt! - now)} · Karte ${(view.you.cardAt ?? 0) <= now ? 'bereit' : clock(view.you.cardAt! - now)}`
                  : darkLeft > 0 && !view.you.lantern
                    ? `Licht aus, Aufzug läuft: ${clock(darkLeft)}`
                    : view.you.lantern
                    ? `Laterne ${lanternReady ? 'bereit' : clock(view.you.lantern.readyAt - now)}`
                    : view.gateOpen
                      ? 'Das Tor ist offen.'
                      : view.seals.length < sealCount
                        ? 'Sammelt die Siegel.'
                        : view.winchLatches
                          ? 'Besetzt beide Winden, sie rasten ein.'
                          : 'Haltet beide Winden gleichzeitig!',
        };
  const sealLine =
    view && phase !== 'waiting'
      ? [
          { label: 'Siegel', have: view.seals.length, need: sealCount },
          ...(view.seals.length === sealCount && view.winches.length ? [{ label: 'Winden', have: view.winches.filter((w) => w.held).length, need: view.winches.length }] : []),
        ]
      : [];

  return (
    <ConsoleFrame tab={null}>
      <KnockRequests room={roomState?.room} you={you} connection={connection} />
      <div ref={shellRef} className="fzb-shell" data-fzb-phase={phase} data-fzb-role={role ?? ''} data-fzb-state={view?.you.state ?? ''}>
        <div className="fzb-viewport">
          {connection && you && view ? (
            <Suspense fallback={<div className="fzb-loading">Karte wird geladen …</div>}>
              <LazyStage
                // Andere Karte: Bühne und Physik neu aufbauen.
                key={view.map}
                connection={connection}
                view={view}
                offsetRef={offsetRef}
                you={you}
                members={members}
                playerFigure={playerFigure}
                suspended={suspended}
                forceTouch={forceTouch}
                modeId={modeId}
                touchPlacement={placement}
                onMain={onMain}
                onSecondary={onSecondary}
                onAim={setAim}
                onNotice={notice}
                hiddenRef={hiddenRef}
                calmRef={calmRef}
                help={help}
                onHelpClose={() => setHelp(false)}
              />
            </Suspense>
          ) : (
            <div className="fzb-loading">Verbinde …</div>
          )}
          <HudRoot
            spec={FIGUR_HUD}
            mode={modeId}
            touch={touchShown}
            onPlaced={setPlacement}
            widgets={{
              menuButton: <WorldMenu title={TITLE} onBack={() => navigate(worldReturnOr(paths.menu))} sections={menuSections} open={menuOpen} onOpenChange={setMenuOpen} eKey={() => Boolean(latest.current.aim.use)} />,
              people: (
                <PeopleBand
                  {...worldPeople}
                  people={bandPeople}
                  onReport={(id) => void report(id)}
                  actions={[
                    ...(canSpeak ? [{ id: 'sagen', label: 'Sätze und Gesten', onSelect: () => setRad('main') }] : []),
                    { id: 'hilfe', label: 'Hilfe', hint: 'Anlaufstellen', onSelect: () => setHelp(true) },
                  ]}
                />
              ),
              radialButton: canSpeak ? <HudActionButton spec={FIGUR_HUD} mode={modeId} action={FIGUR_HUD.actions.find((a) => a.id === 'radial')} pressed={rad !== null} onPress={() => onAction('radial')} /> : null,
              goal: <GoalChip title={goal.title} lines={sealLine} {...(goal.note ? { note: goal.note } : {})} />,
              feed: <EventFeed lines={feed.lines} />,
              crosshair: ghost || phase !== 'play' ? null : <Crosshair kind="target" active={Boolean(targetId)} label={targetId ? nameOf(targetId) : null} />,
              keyLegend: <KeyLegend entries={legendEntries(legendSpec, modeId, device, LEGEND_MAX)} />,
            }}
          />

          <FigurRad rad={rad} setRad={setRad} calm={calm} onCalm={toggleCalm} onSay={(say) => send({ act: 'say', say })} />

          {showRole && view && role && (
            <div className="fzb-role" role="status" data-fzb-reveal={role}>
              Deine Rolle
              <strong>{ROLE_NAME[role]}</strong>
              <p>{ROLE_TEXT[role]}</p>
              {view.you.allies && view.you.allies.length > 0 && <p>Mit dir verwandelt: {view.you.allies.map(nameOf).join(', ')}</p>}
              {vm.maus ? (
                <p>Linksklick oder F: verstanden.</p>
              ) : (
                <button type="button" className="bub-game-button" onClick={() => setRoleSeen(view.round)}>
                  Verstanden
                </button>
              )}
            </div>
          )}

          {lobbyOpen && view && (
            <div className="fzb-overlay">
              <div className="fzb-panel bub-game-panel" role="dialog" aria-modal="true" aria-label="Warteraum">
                <h2>Warteraum</h2>
                <p>{FIGURENZAUBER.description}</p>
                <p className="fzb-map" data-fzb-map={view.map}>
                  Karte: <strong>{mapById(view.map).name}</strong>
                </p>
                {isHost && (
                  <div className="fzb-actions" role="group" aria-label="Karte wählen">
                    {FZ_PLAYABLE.map((m) => (
                      <KnsButton key={m.id} variant={m.id === view.map ? 'primary' : 'secondary'} aria-pressed={m.id === view.map} onClick={() => send({ act: 'map', map: m.id })} data-action={`map-${m.id}`}>
                        {m.name}
                      </KnsButton>
                    ))}
                  </div>
                )}
                <p className="fzb-code" data-fzb-code="">
                  {code}
                </p>
                <ul className="fzb-list" aria-label="Am Tisch">
                  {people.map((m) => (
                    <li key={m.id}>
                      {m.name}
                      {m.id === you ? ' (du)' : ''}
                      {m.id === room?.hostId ? ' · Leitung' : ''}
                    </li>
                  ))}
                  {view.bots?.map((b) => (
                    <li key={b.id} data-fzb-bot={b.id}>
                      {botName(b.id)} · {levelLabel(b.level)}
                      {isHost && (
                        <button type="button" className="bub-game-button fzb-remove" aria-label={`${botName(b.id)} entfernen`} onClick={() => send({ act: 'removeBot', bot: b.id })}>
                          ✕
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <p>
                  {view.present < view.minPlayers
                    ? `Es spielen mindestens ${view.minPlayers} mit, jetzt sind es ${view.present}.`
                    : view.running
                      ? 'Gleich beginnt die nächste Runde.'
                      : isHost
                        ? 'Alle da? Dann starte.'
                        : 'Die Leitung startet die Runde.'}
                </p>
                <div className="fzb-actions">
                  {isHost && !view.running && (
                    <KnsButton variant="primary" disabled={view.present < view.minPlayers} onClick={() => send({ act: 'start' })} data-action="start">
                      Runde starten
                    </KnsButton>
                  )}
                  {isHost && (
                    <KnsButton disabled={members.length >= FZ_MAX_PLAYERS} onClick={() => setAddingBot(true)} data-action="add-bot">
                      🤖 Computer dazu
                    </KnsButton>
                  )}
                  <KnsButton onClick={copyLink} data-action="copy-link">
                    {copied ? 'Kopiert!' : 'Einladungslink kopieren'}
                  </KnsButton>
                  <KnsButton onClick={() => setLobbyHidden(true)} data-action="look-around">
                    Umschauen
                  </KnsButton>
                  <KnsButton onClick={onLeave}>Tisch verlassen</KnsButton>
                </div>
              </div>
            </div>
          )}

          {addingBot && lobbyOpen && (
            <KnsDialog title="Computer dazu" size="s" onClose={() => setAddingBot(false)}>
              <KnsSection>
                {BOT_LEVELS.map((level) => (
                  <KnsActionRow
                    key={level}
                    label={`🤖 ${levelLabel(level)}`}
                    action="Dazu"
                    onAction={() => {
                      send({ act: 'addBot', level });
                      setAddingBot(false);
                    }}
                  />
                ))}
              </KnsSection>
            </KnsDialog>
          )}

          {endOpen && view?.ending && (
            <div className="fzb-overlay">
              <div className="fzb-panel bub-game-panel" role="dialog" aria-modal="true" aria-label="Ergebnis" data-fzb-end={view.ending.winner}>
                <h2>{endText(view.ending).title}</h2>
                <p>{endText(view.ending).text}</p>
                {Object.keys(view.revealed).length === view.players.length ? (
                  <>
                    <ul className="fzb-list" aria-label="Rollen">
                      {view.players.map((p) => (
                        <li key={p.id}>
                          {nameOf(p.id)}: {ROLE_NAME[view.revealed[p.id]!]}
                        </li>
                      ))}
                    </ul>
                    {view.ending.guesses?.map((g) => (
                      <p key={g.id}>
                        {g.id === you ? 'Du hast' : `${nameOf(g.id)} hat`} auf {g.targets.map(nameOf).join(' und ')} getippt: {g.hits > 0 ? 'richtig' : 'daneben'}.
                      </p>
                    ))}
                  </>
                ) : view.you.state === 'figure' && role !== 'verwandler' ? (
                  <>
                    <p>Wer war es? Tippe, bevor aufgelöst wird ({clock(view.ending.revealAt - now)}).</p>
                    <div className="fzb-actions">
                      {view.players
                        .filter((p) => p.id !== you)
                        .map((p) => (
                          <KnsButton
                            key={p.id}
                            variant={(view.you.guess ?? picks).includes(p.id) ? 'primary' : 'secondary'}
                            disabled={Boolean(view.you.guess)}
                            onClick={() => {
                              const specials = view.players.length >= 13 ? 2 : 1;
                              const next = picks.includes(p.id) ? picks.filter((x) => x !== p.id) : [...picks, p.id].slice(-specials);
                              setPicks(next);
                              if (next.length === specials) send({ act: 'guess', targets: next });
                            }}
                          >
                            {nameOf(p.id)}
                          </KnsButton>
                        ))}
                    </div>
                  </>
                ) : (
                  <p>Gleich werden die Rollen aufgedeckt.</p>
                )}
                <p>Weiter in {clock(left)}.</p>
                <div className="fzb-actions">
                  <KnsButton onClick={() => setEndHidden(view.round)} data-action="close-result">
                    Umschauen
                  </KnsButton>
                  {isHost && view.running && <KnsButton onClick={() => send({ act: 'stop' })}>Keine weitere Runde</KnsButton>}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ConsoleFrame>
  );
}

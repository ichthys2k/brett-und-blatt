import { setOwnPresence } from '../lib/friends';
import { Fill3DContext } from '@brett-und-blatt/tisch3d/fill';
import { type GameEvent, type GameSession, LocalSession, mathToPlain, newRoundSeries, nextRound, ruleBadges, randomSeed, type ReplayData, type Result, sanitizeCustomCardCatalog, type SeatId } from '@brett-und-blatt/engine';
import {
  askConfirm,
  CardInspectProvider,
  ClockRing,
  FocusZone,
  MoveCarouselBar,
  PlayerChip,
  RoundSeriesBoard,
  RuleBadges,
  formatClock,
  sideShieldSize,
  tableLayout,
  COMPACT_SHORT_SIDE,
  triggerGamepadHaptic,
  useElementSize,
  useInputContext,
  useInputIntent,
  useInputSource,
  usePromptItems,
  collectFocusableCandidates,
  pickZoneEntryTarget,
  type MoveCarouselItem,
} from '@brett-und-blatt/ui';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { AlbumSpec } from '@brett-und-blatt/ui';
import { Avatar } from '../components/Avatar';
import { FlatFullscreenButton, useLeaveFullscreenOnExit } from '../components/FlatFullscreen';
import { useFigure } from '../lib/figureStore';
import { memberPictureUrl, ownPortrait, pictureUrl, portraitUrl, useProfileKind } from '../lib/profilePicture';
import { useInputSettings } from '../lib/inputSettings';
import { useConfirmMoves } from '../lib/moveConfirm';
import { AfterGameBar } from '../components/AfterGameBar';
import { AutoMovesBar, useAutoMoves } from '../components/AutoMoves';
import { autoMoveSetting, premoveSetting } from '../lib/autoMoves';
import { Ceremony } from '../components/Ceremony';
import { LeadDialog, ReviewDialog } from '../components/LeadControls';
import { SeatReactionFigure } from '../components/SeatReactionFigure';
import type { TablePointers } from '../components/table3d/pointers';
import { Table3DReactions } from '../components/Table3DReactions';
import { companionNode, seatFigureSpec, useCompanionsOn, useSeatReactions } from '../lib/companions';
import { Notes } from '../components/Notes';
import { hasNote, notesKey } from '../lib/notes';
import { MoveHistory } from '../components/MoveHistory';
import { useHindsight } from '../lib/hindsight';
import { hasHistory, isOpenGame, moveHistory } from '../lib/moveHistory';
import { Replay, canReplay } from '../components/Replay';
import { usePassRecorder } from '../lib/passRecorder';
import { markResigned } from '../lib/resigned';
import { setHandView, useHandView, useHandViewChoice } from '../lib/handView';
import { Button } from '../components/controls';
import { askAlert, BOARD_3D_DEFAULT_ON, BOARD_STYLE_GAMES, GameMenuProvider, Icon, knsLayout, useBoard3D, useBoard3DAtPlace, useViewportSize } from '@brett-und-blatt/ui';
import { has3DTable } from '../components/table3d/tables';
import { CustomCardsOverlay } from '../components/CustomCardsOverlay';
import { HowToOverlay } from '../components/HowTo';
import { LinkDialog } from '../console/LinkDialog';
import { SystemMenu } from '../console/SystemMenu';
import { worldReturnLabel, worldReturnOr } from '../console/ConsoleFrame';
import { BrezelbachBar } from '../console/BrezelbachBar';
import { PieceSetQuick } from '../components/PieceSetQuick';
import { SettingsDialog } from '../console/ConsoleOptions';
import { QuickTiles, useDarkTile } from '../console/QuickMenu';
import { KnsNavRow, KnsSection, setBoard3D } from '@brett-und-blatt/ui';
import { useSchauplatz, useSpielort } from '../lib/useSchauplatz';
import { useDismiss } from '../components/useDismiss';
import { t } from '../i18n';
import { getActiveGame, resumeGame, saveProgress, startGame, type ActiveGame } from '../lib/activeGame';
import { levelLabel } from '../lib/format';
import type { AfterState } from '../lib/online';
import type { LoadedGame } from '../lib/registry';
import { useGameMusic } from '../lib/music';
import { categoryOf } from '../lib/rubriken';
import { boardFocusTarget } from '../lib/turnFocus';
import { navigate, paths } from '../lib/router';
import { chooseStausee, STAUSEE_GAME } from '../lib/stauseeStart';
import { useSoundSettings } from '../lib/sound';
import { storage } from '../lib/storage';
import { ConfirmBar, useMoveConfirm } from '../components/MoveConfirm';
import { StartCountdown } from '../components/StartCountdown';
import { TurnAlert } from '../components/TurnAlert';
import { useGameSounds } from '../lib/useGameSounds';
import { useSheet } from '../lib/useSheet';
import { useStammtisch } from '../lib/useStammtisch';
import { seatIdentity } from '../lib/seatIdentity';
import { useWakeLock } from '../lib/useWakeLock';

/** Kartenset-Angaben, die manche Spiele in ihrer Sicht oder den Optionen mitführen (nur zum Anzeigen im Kartenset-Fenster). */
type CardSetView = Pick<ComponentProps<typeof CustomCardsOverlay>, 'customCards' | 'customMods' | 'customCardSet'> & { cardCatalogChecksum?: unknown };

/** 3D-Modus (Tisch-Baukasten S2, #965): erst beim Einschalten geladen. */
const Table3D = lazy(() => import('../components/table3d/Table3D'));

export function Play() {
  const [active, setActive] = useState<ActiveGame | null>(() => getActiveGame());

  useEffect(() => {
    if (active) return;
    let cancelled = false;
    resumeGame().then((resumed) => {
      if (cancelled) return;
      if (resumed) setActive(resumed);
      else navigate(paths.home);
    });
    return () => {
      cancelled = true;
    };
  }, [active]);

  if (!active) return <p className="p-6 text-center text-muted">{t('play.loading')}</p>;
  return <LocalTable key={active.session.id} active={active} onRestart={setActive} />;
}

function LocalTable({ active, onRestart }: { active: ActiveGame; onRestart: (game: ActiveGame) => void }) {
  // Anwesenheit für Freunde (#1120): welches Spiel gerade läuft (nur gezeigt, wenn eingeschaltet).
  const presenceGame = active.game.info.name;
  useEffect(() => {
    setOwnPresence({ where: 'partie', game: presenceGame });
    return () => setOwnPresence(null);
  }, [presenceGame]);
  const restart = async (rotate: boolean, sameSheet = false) => {
    // Festes Blatt (#2369): „Neu starten“ und „Gleiches Blatt“ behalten den Startwert, „Revanche“ teilt neu aus.
    const { sheet, attempt: _attempt, assisted: _assisted, ...config } = active.session.config;
    const keep = sameSheet || Boolean(sheet && !rotate);
    // Rundenserie (#2358): nach der Partie weiterzählen bzw. eine neue Serie beginnen; „Neustart“ behält die Runde.
    const result = active.session.result;
    const series = config.series && rotate && result ? (config.series.round < config.series.rounds ? nextRound(config.series, result) : newRoundSeries(config.series.rounds, config.seats.length)) : config.series;
    const nextSeats = rotate && !sameSheet ? [...config.seats.slice(1), config.seats[0]!] : config.seats;
    // Einmal-Optionen (`OptionSpec.once`, etwa ein fortgesetzter Lauf) gelten nicht noch einmal.
    const once = new Set(active.game.module.options.filter((o) => o.once).map((o) => o.id));
    const options = Object.fromEntries(Object.entries(config.options).filter(([id]) => !once.has(id)));
    onRestart(await startGame({ ...config, options, seats: nextSeats, seed: keep ? config.seed : randomSeed(), ...(keep ? { sheet: true as const } : {}), ...(series ? { series } : {}) }));
  };
  return <GameTable session={active.session} game={active.game} local={{ onChange: () => { if (!active.demo) saveProgress(active.session); }, onRestart: restart, ...(active.demo ? { demo: true } : {}) }} />;
}

function resultTitle(result: Result, session: GameSession, online?: OnlineTableProps): string {
  const seats = session.config.seats;
  if (result.kind === 'draw') return t('play.draw');
  if (result.kind === 'loss') return t('play.lost');
  const humans = seats.map((seat, i) => (seat.kind === 'human' ? i : -1)).filter((i) => i >= 0);
  const winners = result.winners;
  const names = winners.map((seat) => { const s = seats[seat]; return s ? s.name : '?'; }).join(' & ');
  if (online) return online.yourSeat !== null && winners.includes(online.yourSeat) ? t('play.youWon') : t('play.won', { name: names });
  if (seats.length === 1) return humans.length === 1 ? t('play.solved') : t('play.solvedBy', { name: seats[0]?.name ?? '' });
  if (humans.length === 1) return winners.includes(humans[0] as number) ? t('play.youWon') : t('play.botWon');
  return t('play.won', { name: names });
}

/** Was der Tisch online zusätzlich wissen muss. */
export interface OnlineTableProps {
  yourSeat: SeatId | null;
  /** Zeiger am 3D-Tisch (`tableFocus`). */
  pointers?: TablePointers;
  isHost: boolean;
  /** Ersetzt den Hinweis auf die Raumleitung am Partieende, z. B. in Turnierpartien. */
  finishedNote?: string;
  onRestart?(rotate: boolean): void;
  onLobby(): void;
  onLeave(): void;
  /** Abstimmung am Rundenende (#298): Nochmal, anderes Spiel oder Aussteigen. */
  after?: { info: AfterState; seatCount: number; noOwnTexts?: boolean; onVote(choice: 'again' | 'other'): void; onPropose(gameId: string): void; onPick(gameId: string): void };
  /** Avatare (Emojis) der Plätze in Sitzreihenfolge, falls bekannt. */
  avatars?: (string | null)[];
  /** Spielfiguren der Plätze (Beschreibung, nur wenn die Person sie im Raum zeigt, #1587), für den Begleiter am Tisch (#1600). */
  figures?: (string | null)[];
  /** Mitglieds-Kennungen der Plätze, damit Reaktionen mit Clip (#1585) an den Chip des Absenders finden. */
  memberIds?: (string | null)[];
  /** Z. B. die Plätze zum Übernehmen. */
  extra?: ReactNode;
  /** Knopf 💬 für Reaktionen und Schnellnachrichten; steht immer in der Kopfzeile (`inBar`: über dem Tisch). */
  chat?: (inBar: boolean) => ReactNode;
  /** Raumcode und Einladungslink – Spiele zeigen sie z. B. auf einer Tafel an. */
  invite?: { code: string; link: string };
  /** Leiste über den Knöpfen, etwa die Abstimmung übers Zurücknehmen. */
  bar?: ReactNode;
  /** Tisch-Bildschirm (#100): ohne Zurück-Knopf und Anleitung, nichts zum Bedienen. */
  display?: boolean;
  /** Wie viele Tisch-Bildschirme im Raum verbunden sind; dann bietet der Tisch die Hand-Ansicht an. */
  displays?: number;
}

interface GameTableProps {
  session: GameSession;
  game: LoadedGame;
  /** `demo`: Zuschauen ohne Menschen (#720) – der Tisch zeigt die Sicht von Platz 1. */
  local?: { onChange(): void; onRestart(rotate: boolean, sameSheet?: boolean): void; demo?: boolean };
  online?: OnlineTableProps;
}

/** Der Spieltisch – lokal (Solo, Hot-Seat) und online gleichermaßen. */
export function GameTable({ session, game, local, online }: GameTableProps) {
  const { ui, info } = game;
  const isOnline = online !== undefined;
  // Konsole in der Partie (#667, P2): derselbe Tisch, Aussehen über die Klasse `kns-table` (console.css).
  const handViewChosen = useHandView();
  const handViewChoice = useHandViewChoice();
  /** „Nein“ auf das Angebot gilt, bis die Seite neu geladen wird. */
  const [handViewDeclined, setHandViewDeclined] = useState(false);
  // Hand-Ansicht (#100): nur online mit eigenem Platz und nur in Spielen, die sie können.
  const offerHandView = !handViewDeclined && handViewChoice === null && (online?.displays ?? 0) > 0 && Boolean(ui.handView) && online?.yourSeat !== null && !online?.display && !session.result;
  const handOnly = handViewChosen && Boolean(ui.handView) && online !== undefined && online.yourSeat !== null && !online.display;
  const localRef = useRef(local);
  localRef.current = local;
  // Im Ref, damit Sicht und Ereignisse auch bei Bot-Zügen im selben Durchlauf ankommen.
  const eventsRef = useRef<GameEvent[]>([]);
  const [, setEvents] = useState<GameEvent[]>([]);
  const [, setTick] = useState(0);
  const [hint, setHint] = useState<unknown>(null);
  const [hintMissing, setHintMissing] = useState(false);
  /** Zählt Änderungen der Partie: Ein Tipp, der erst danach fertig wird, gilt nicht mehr. */
  const changesRef = useRef(0);
  const [showHowTo, setShowHowTo] = useState(false);
  /** Hot-Seat mit Geheimnissen: Wer hat zuletzt seine Sicht aufgedeckt? */
  const [revealedFor, setRevealedFor] = useState<SeatId | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  /** Siegerehrung geschlossen (gilt bis zur nächsten Partie in diesem Tisch). */
  const [ceremonyClosed, setCeremonyClosed] = useState(false);
  /** Nachspielen (#99) geöffnet. */
  const [replaying, setReplaying] = useState(false);
  /** „Verlauf“ (#2338): Liste offen, bzw. eine frühere Stellung wird angesehen. */
  const [historyOpen, setHistoryOpen] = useState(false);
  const [peek, setPeek] = useState<{ data: ReplayData; step: number } | null>(null);
  /** Notizblock (#105) geöffnet. */
  const [notesOpen, setNotesOpen] = useState(false);
  /** Fenster der Leitung bzw. der Nachlese (#2346). */
  const [leadOpen, setLeadOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  /** Link zum selben Blatt (#2369). */
  const [shareOpen, setShareOpen] = useState(false);
  /** Anki-Kartenset Modal geöffnet. */
  const [showCustomCards, setShowCustomCards] = useState(false);

  useSyncExternalStore(
    (onChange) => session.subscribe(onChange),
    () => session.version,
  );

  useEffect(
    () =>
      session.subscribe((change) => {
        eventsRef.current = change.events;
        // „Mehr Zeit“ (#2346): laufende Zeitbalken entsprechend verlängern, die Uhr selbst führt die Spielleitung.
        for (const event of change.events) {
          if (event.type !== 'moreTime') continue;
          for (const animation of tableRef.current?.getAnimations?.({ subtree: true }) ?? []) {
            const { duration, iterations } = animation.effect?.getTiming() ?? {};
            if (typeof duration === 'number' && duration >= 3000 && iterations === 1) animation.effect?.updateTiming({ duration: duration + Number(event.ms) });
          }
        }
        setEvents(change.events);
        changesRef.current += 1;
        setHint(null);
        setHintMissing(false);
        localRef.current?.onChange();
      }),
    [session],
  );

  const isClient = online !== undefined && !online.isHost;
  // Stelle im Menü ☰ (bzw. im Sitzring in ⋯), an der ein Spiel eigene Abschnitte einhängt (`GameMenuSection`).
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);
  const soundSettings = useSoundSettings();
  const playMusic = !soundSettings.musicOff && (!isClient || Boolean(soundSettings.clientMusic));

  // Mitspieler am ruhigen Tisch: ihre Figur, wenn sie diese als Profilbild gewählt haben, sonst ihr Tier.
  const memberFigures = online?.figures?.join('|') ?? '';
  const chatterPicture = useCallback((emoji: string, seat: SeatId) => memberPictureUrl(emoji, memberFigures.split('|')[seat]) ?? pictureUrl(emoji), [memberFigures]);
  useGameSounds(session, ui.sounds, online ? online.yourSeat : undefined, ui.ownSoundsOnly, ui.haptics);
  // Märchenstammtisch (#1069): Figuren reden; der ruhige Tisch nur auf diesem Gerät und in Spielen, die ihn kennen.
  const chatter = useStammtisch(session, {
    chattiness: soundSettings.chatter ?? 'sometimes',
    voices: !soundSettings.effectsOff && (soundSettings.chatterVoices ?? true),
    // Online auch (Wunsch Cornelius 1.12.2026), aber nur für Mitspieler, nicht am Tisch-Bildschirm oder beim Zuschauen.
    quiet: Boolean(ui.quietTable) && (!online || (online.yourSeat !== null && !online.display)),
    online: Boolean(online),
    ownSeat: online ? online.yourSeat : null,
    avatarOf: chatterPicture,
    autoDeal: soundSettings.chatterAutoDeal ?? false,
    strength: online ? undefined : (ui.figureStrength as ((view: unknown, seat: SeatId) => number | null) | undefined),
  });

  // Uhren prüfen und anzeigen.
  useEffect(() => {
    if (!session.timed) return;
    const id = window.setInterval(() => {
      session.tick();
      setTick((n) => n + 1);
    }, 200);
    return () => window.clearInterval(id);
  }, [session]);

  // Wer das Fenster wechselt oder das Handy sperrt, soll keine Zeit verlieren (nur lokal – online läuft die Uhr beim Server).
  useEffect(() => {
    if (isOnline) return;
    const onVisibility = () => {
      if (document.hidden && session.timed) session.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [session, isOnline]);

  const seats = session.config.seats;
  const playersRef = useRef<HTMLElement>(null);
  // Zähler der angenommenen Züge von Menschen an diesem Gerät (#608): steht als `data-human-moves` am Spielfeld,
  // damit Proben wie `scripts/controller-audit.mjs` erkennen, ob ein Zug gelungen ist. Wird direkt am Element gesetzt
  // (kein Neuzeichnen); React fasst das Attribut danach nicht mehr an, weil sich sein Wert im JSX nicht ändert.
  const tableRef = useRef<HTMLElement>(null);
  const humanMoves = useRef(0);
  const countHumanMove = (ok: boolean): boolean => {
    if (ok) {
      humanMoves.current += 1;
      tableRef.current?.setAttribute('data-human-moves', String(humanMoves.current));
    }
    return ok;
  };
  const [rootRef, rootSize] = useElementSize<HTMLDivElement>();
  const inputCtx = useInputContext();
  const [sideOpen, setSideOpen] = useState(false);
  const sideBox = useRef<HTMLDivElement>(null);
  useDismiss(sideOpen, useCallback(() => setSideOpen(false), []), sideBox);
  // Systemmenü (#1883, N2): dasselbe Menü wie im Menü-Bereich, oben mit den Aktionen dieser Partie.
  const [systemOpen, setSystemOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const board3d = useBoard3D(info.id);
  const collapsedSideRef = useRef(false);
  useInputIntent((intent) => {
    if (intent === 'menu') {
      // Eingeklappt (Schublade) bleibt Start der Schalter der Schublade; sonst öffnet er das Systemmenü.
      if (collapsedSideRef.current) setSideOpen((v) => !v);
      else setSystemOpen((v) => !v);
      return true;
    }
    if (intent === 'cancel' && sideOpen) {
      setSideOpen(false);
      menuButtonRef.current?.focus();
      return true;
    }
    return false;
  }, 15);
  // Schublade (#485): Beim Öffnen springt der Fokus hinein, nach dem Schließen (Esc, Aktion) zurück auf ☰.
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerWasOpen = useRef(false);
  useEffect(() => {
    if (sideOpen) {
      drawerWasOpen.current = true;
      drawerRef.current?.querySelector<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')?.focus();
    } else if (drawerWasOpen.current) {
      drawerWasOpen.current = false;
      const active = document.activeElement;
      if (!active || active === document.body || sideBox.current?.contains(active)) menuButtonRef.current?.focus();
    }
  }, [sideOpen]);
  /** Ein Tipp auf einen auslösenden Knopf in der Schublade schließt sie; Schalter (`data-keep-open`) lassen sie offen. */
  const closeDrawerOnAction = (event: ReactMouseEvent) => {
    const button = (event.target as HTMLElement).closest('button');
    if (button && !button.closest('details, [data-keep-open]') && button.getAttribute('aria-pressed') === null) setSideOpen(false);
  };
  const layout = tableLayout({
    width: rootSize.width,
    height: rootSize.height,
    seats: seats.length,
    seatsAround: ui.seatsAround,
    fullBleed: ui.fullBleed || Boolean(chatter?.table),
  });
  const { crowded, collapsed: collapsedSide } = layout;
  collapsedSideRef.current = collapsedSide;
  const around = layout.mode === 'ring';
  const collapsedTop = layout.mode === 'bar';
  const fullBleed = Boolean(ui.fullBleed || chatter?.table) && !around && rootSize.height > 0;
  const sideShield = layout.mode === 'side' ? sideShieldSize(seats.length, rootSize.height) : 0;
  const humans = seats.map((seat, i) => (seat.kind === 'human' ? i : -1)).filter((i) => i >= 0);
  const result = session.result;
  useWakeLock(!result && !session.paused);
  const { trophy: trophyLaid, reward: rewardNote, bake: bakeNote } = usePassRecorder({ session, gameId: info.id, ...(info.ratedAfter ? { ratedAfter: info.ratedAfter } : {}), seatScore: ui.seatScore as ((view: never, seat: number) => number | string | null) | undefined, seriesRoundsDone: ui.seriesRoundsDone as ((view: never) => number) | undefined, seatPlace: ui.seatPlace as ((view: never, seat: number) => number | null) | undefined, album: ui.album as AlbumSpec<never> | undefined, learning: ui.learning as { report: (view: never, seat: number) => { row: string; sure: boolean }[] } | undefined, ...(online ? { online: { yourSeat: online.yourSeat, tournament: online.finishedNote !== undefined, display: online.display } } : {}) });
  const current = session.currentSeats();
  /** Der Mensch, der jetzt am Gerät dran ist – auch während einer Pause. */
  const turnSeat = current.find((seat) => session.isHuman(seat) && !session.isAway(seat));

  // Mehrere Menschen an einem Gerät und Geheimnisse (z. B. Handkarten): Vor jedem
  // Zug wird das Gerät übergeben, erst dann wird die eigene Sicht aufgedeckt.
  const needsHandover = !online && (info.privateViews ?? info.hiddenInformation) && humans.length >= 2;
  const handoverSeat = needsHandover && !result && turnSeat !== undefined && revealedFor !== turnSeat ? turnSeat : null;
  useEffect(() => {
    if (handoverSeat !== null && session.timed) session.pause();
  }, [handoverSeat, session]);

  // Beim Weiterreichen des Geräts schließt der Notizblock, damit der Nächste ihn nicht offen vorfindet.
  useEffect(() => {
    if (handoverSeat !== null) setNotesOpen(false);
  }, [handoverSeat]);
  const actingSeat = handoverSeat === null ? session.humanSeatsToAct()[0] : undefined;
  let viewer: SeatId | 'spectator';
  if (online) viewer = online.yourSeat ?? 'spectator';
  else if (local?.demo && humans.length === 0) viewer = 0;
  else if (!needsHandover) viewer = humans.length === 1 ? (humans[0] as number) : (actingSeat ?? 'spectator');
  else viewer = revealedFor !== null && revealedFor === turnSeat ? revealedFor : 'spectator';
  const legalMoves = actingSeat !== undefined ? session.legalMoves(actingSeat) : [];
  // Echtzeit-Spiele wie Obstglocke erlauben Züge auch außerhalb von `currentPlayers` (z. B. jederzeit läuten, #1393).
  const Own3DCard = ui.HandCard3D;
  const table3DSeat = actingSeat !== undefined ? actingSeat : handoverSeat === null && typeof viewer === 'number' && humans.includes(viewer) ? viewer : null;
  const table3DMoves = legalMoves.length > 0 ? legalMoves : table3DSeat !== null ? session.legalMoves(table3DSeat) : [];
  // 3D-Modus (Tisch-Baukasten S2, #965): Umschalter je Spiel und Gerät, nicht am Tisch-Bildschirm.
  // Spiele mit 3D als Standard (z. B. Dame) laufen auch am Handy im Hochformat in 3D; übrige Tisch-3D-Spiele bleiben im Hochformat flach.
  const viewport3D = useViewportSize();
  // Am Ort des Spiels (#2577) gilt 3D auch ohne gespeicherte Wahl, bis man auf 2D schaltet. Im Hochformat nur bei reinen
  // Brettspielen: Dort, wo eine Hand unten liegt, verdeckt sie hochkant den Tisch oder wird abgeschnitten.
  const dreiDAmOrt = useBoard3DAtPlace(info.id);
  const ortBereit = useSpielort(info.id, dreiDAmOrt && (has3DTable(info.id) || info.id === 'chess') && !online?.display && !handOnly);
  const amOrt = useSchauplatz(info.id) !== null && dreiDAmOrt;
  const can3D = has3DTable(info.id) && !ui.ownStage?.() && ((amOrt && BOARD_STYLE_GAMES.includes(info.id) && info.id !== 'battleship') || BOARD_3D_DEFAULT_ON.includes(info.id) || knsLayout(viewport3D.width, viewport3D.height) === 'landscape');
  const table3D = (useBoard3D(info.id) || amOrt) && can3D && !online?.display && !handOnly;
  const moveLabels3D = useMemo(() => {
    if (!table3D) return [];
    const describe = game.module.describeMove as ((v: unknown, m: unknown) => string) | undefined;
    const view = session.view(viewer);
    return table3DMoves.map((m, i) => (describe ? mathToPlain(describe(view, m)) : `Zug ${i + 1}`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table3D, session.version, table3DMoves.length, viewer]);
  // Online geht der Hinweis nur an den, dessen Platz der Computer übernommen hat.
  const awaySeats = humans.filter((seat) => session.isAway(seat) && (!online || seat === online.yourSeat));
  const publicView = session.view('spectator');
  // Lokal wie online steht das Kartenset als geprüfter JSON-Text in den Optionen (#270).
  const customCatalog = sanitizeCustomCardCatalog((session.config.options as Record<string, unknown> | undefined)?.customCardCatalog) ?? undefined;
  const cardSetView = publicView as CardSetView | null | undefined;
  const checksumOf = (value: CardSetView | null | undefined): string | undefined => (typeof value?.cardCatalogChecksum === 'string' ? value.cardCatalogChecksum : undefined);
  const cardCatalogChecksum =
    checksumOf(cardSetView) ??
    checksumOf(session.config.options as CardSetView | undefined) ??
    (customCatalog?.checksum || undefined);

  /** Tipp und Zurücknehmen: Die Partie zählt dann nicht als Bestwert (#2369). */
  const markAssisted = () => {
    if (!(session instanceof LocalSession) || !info.daily) return;
    session.markAssisted();
    localRef.current?.onChange();
    setTick((n) => n + 1);
  };
  const askHint = async () => {
    if (actingSeat === undefined) return;
    markAssisted();
    const before = changesRef.current;
    const move = await session.hint(actingSeat);
    if (changesRef.current !== before) return;
    setHint(move);
    setHintMissing(move === null);
  };
  // Y = „Tipp“ am Spieltisch (#1882, Tastenregel: Y ist die Zusatzaktion des Ortes); der Knopf 💡 bleibt der sichtbare Weg.
  const canHint = Boolean(info.hints) && actingSeat !== undefined && !result && handoverSeat === null;
  useInputIntent((intent) => {
    if (intent !== 'secondary' || !canHint) return false;
    void askHint();
    return true;
  }, 5);

  // Deutlich zeigen, wenn ein Mensch an diesem Gerät dran ist (nur bei Spielen, in denen reihum gezogen wird).
  const concealed = !result && (ui.concealTurns?.(publicView) ?? false);
  // Musik zur Partie; manche Spiele wechseln je Zustand die Playlist (#51, Eins! im Flip-Modus).
  useGameMusic(info.id, playMusic && !info.ownMusic, ui.musicVariant?.(publicView) ?? null);
  const yourMove = !concealed && !result && !session.paused && handoverSeat === null && actingSeat !== undefined && current.length === 1 && seats.length > 1;
  useEffect(() => {
    inputCtx?.setActiveSeatIndex(typeof actingSeat === 'number' ? actingSeat : null);
    return () => inputCtx?.setActiveSeatIndex(null);
  }, [inputCtx, actingSeat]);

  useEffect(() => {
    if (!yourMove) return;
    triggerGamepadHaptic('turn', loadHapticsPref());
    const before = document.title;
    document.title = `● ${t('play.yourTurn')} – ${before}`;
    return () => {
      document.title = before;
    };
  }, [yourMove]);

  useEffect(() => {
    if (!result) {
      setCeremonyClosed(false);
      setReplaying(false);
    }
  }, [result]);

  // Wer dran ist, soll auch in einer rollbaren Spielerleiste zu sehen sein.
  const turnChip = concealed ? undefined : current[0];
  useEffect(() => {
    const list = playersRef.current;
    const chip = turnChip === undefined ? undefined : (list?.children[turnChip] as HTMLElement | undefined);
    if (!list || !chip) return;
    list.scrollTo({
      left: chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2,
      top: chip.offsetTop - (list.clientHeight - chip.offsetHeight) / 2,
      behavior: 'smooth',
    });
  }, [turnChip, sideOpen]);
  const reasonText =
    result?.reason === 'time' ? t('play.reason.time') : result?.reason === 'resign' ? t('play.reason.resign') : result?.reason === 'agreement' ? t('play.reason.agreement') : null;

  let status: string;
  // Eigene Siegerehrung eines Spiels (Teams statt Plätze).
  const ownCeremony = result ? (ui.ceremony?.(publicView, seats.map((seat) => seat.name)) ?? null) : null;
  if (result) status = ownCeremony?.title ?? resultTitle(result, session, online);
  else if (session.paused) status = t('play.paused');
  else {
    const seat = concealed ? undefined : current[0];
    const seatConfig = seat === undefined ? undefined : seats[seat];
    const name = seat === undefined ? '' : (seatConfig?.name ?? '');
    if (seat === undefined) status = '';
    // Geteilter Bildschirm (z. B. Kartenblitz): mehrere Menschen am Gerät handeln zugleich.
    else if (!online && current.filter((s) => humans.includes(s)).length > 1) status = t('play.together');
    // Gleichzeitige Züge (z. B. Tafelrunde): Wer selbst noch handeln darf, ist dran, auch wenn ein anderer Platz vorn steht.
    else if (online && online.yourSeat !== null && current.includes(online.yourSeat)) status = t('play.yourTurn');
    else if (session.isThinking(seat)) status = t('play.thinking', { name });
    else if (online ? seat === online.yourSeat : humans.length === 1 && seat === humans[0]) status = t('play.yourTurn');
    else status = t('play.turnOf', { name });
  }

  // Wer aufgibt: online der eigene Platz, lokal wer gerade zieht – sonst der erste Mensch,
  // der noch im Spiel ist (bei Vierer-Schach scheidet nur diese Farbe aus).
  const resignSeat = online
    ? (online.yourSeat ?? undefined)
    : actingSeat !== undefined && session.canResign(actingSeat)
      ? actingSeat
      : humans.find((seat) => session.canResign(seat));
  const canResign = resignSeat !== undefined && session.canResign(resignSeat);
  const resign = () => {
    if (resignSeat === undefined) return;
    const resignName = seats[resignSeat]; const resignLabel = resignName?.name ?? '';
    const question = humans.length > 1 && !online ? t('play.resignConfirmNamed', { name: resignLabel }) : t('play.resignConfirm');
    void askConfirm({ title: question, action: t('play.resign'), danger: true }).then((ok) => {
      if (!ok) return;
      // Vor dem Aufgeben merken, weil das Partieende sofort folgen kann (#2378).
      markResigned(session.id, resignSeat);
      session.resign(resignSeat);
    });
  };

  // Zugverlauf (#2338): nur lokal, denn online kennt das Gerät die Zugliste nicht.
  const canHistory = session instanceof LocalSession && hasHistory(game.module, info);
  const historyData = (): ReplayData | null =>
    session instanceof LocalSession
      ? { seed: session.config.seed, options: session.config.options, seats: session.config.initialSeats ?? session.config.seats.length, log: session.log.map(({ actor, move }) => ({ actor, move })) }
      : null;
  const historyEntries = useMemo(() => {
    const data = historyOpen ? historyData() : null;
    return data ? moveHistory(game.module, info, data, viewer) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyOpen, session, session.version, viewer]);

  const endAction = result && !online ? (ui.endAction?.(publicView) ?? null) : null;

  // Rundenserie (#2358): Tischstand aus der Spielleitung; „Revanche“ heißt bis zur letzten Runde „Nächste Runde“.
  const tally = session.tally?.() ?? null;
  const rematchLabel = tally && !tally.done ? t('series.next', { round: tally.round + 1, rounds: tally.rounds }) : t('play.rematch');
  const seatName = (seat: number) => seats[seat]?.name ?? '';
  const seriesBoard = tally ? (
    <RoundSeriesBoard
      title={t('series.standing', { round: tally.round, rounds: tally.rounds })}
      champion={
        !tally.done
          ? null
          : tally.champions.length === 0
            ? t('series.nobody')
            : t(tally.champions.length === 1 ? 'series.champion' : 'series.champions', { names: tally.champions.map(seatName).join(' & ') })
      }
      entries={tally.wins.map((wins, seat) => ({ name: seatName(seat), wins, champion: tally.champions.includes(seat) }))}
    />
  ) : null;

  // Knöpfe nach Partieende – unter dem Spielfeld und in der Siegerehrung.
  // Nur neu berechnen, wenn sich die Partie ändert (sonst rechnet das Nachspielen bei jedem Zeichnen neu).
  const replayData = useMemo(() => (result ? (session.replayData?.() ?? null) : null), [session, session.version, Boolean(result)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Rückblick und Erklärzeilen in der Siegerehrung (#2381).
  const ownSeats = online ? (online.display || online.yourSeat === null ? [] : [online.yourSeat]) : local?.demo ? [] : humans;
  const hindsight = useHindsight(game.module, info.id, replayData, ownSeats);
  const resultNotes = [
    ...((result && ui.resultNote?.(publicView, seats.map((seat) => seat.name))) || []),
    ...hindsight.map((note) => (ownSeats.length > 1 ? `${seats[note.seat]?.name ?? ''}: ${note.text}` : note.text!)),
  ];
  const replayButton = canReplay(replayData) ? (
    <Button
      onClick={() => {
        setCeremonyClosed(true);
        setReplaying(true);
      }}
    >
      ▶ {t('replay.open')}
    </Button>
  ) : null;
  const afterBar =
    online?.after?.info.canVote && result ? (
      <AfterGameBar againLabel={tally && !tally.done ? rematchLabel : undefined} after={online.after.info} gameId={info.id} seatCount={online.after.seatCount} noOwnTexts={online.after.noOwnTexts} onVote={online.after.onVote} onPropose={online.after.onPropose} onPick={online.after.onPick} onLeave={online.onLeave} />
    ) : null;
  const resultActionsOnline = online ? (
    online.isHost ? (
      <>
        {online.onRestart && (
          <Button variant="primary" data-bub-autofocus="result" onClick={() => online.onRestart?.(true)}>
            {rematchLabel}
          </Button>
        )}
        <Button variant={online.onRestart ? 'secondary' : 'primary'} data-bub-autofocus={online.onRestart ? undefined : 'result'} onClick={online.onLobby}>
          <Icon name="ablage-oben" size={18} /> {t('online.toLobby')}
        </Button>
      </>
    ) : (
      online.display || afterBar ? null : <p className="text-sm text-muted">{online.finishedNote ?? t('online.waitForHost')}</p>
    )
  ) : null;
  // Aus der Stadt oder dem Dorf gestartet: Verlassen führt dorthin zurück.
  const weltZurueck = worldReturnLabel();
  const verlassen = () => (online ? online.onLeave() : navigate(worldReturnOr(paths.home)));
  const leave = online?.display ? undefined : { label: online ? t('online.leave') : (weltZurueck ?? t('play.back')), onLeave: verlassen };
  const resultActionsBase = online ? (
    <>
      {afterBar}
      {resultActionsOnline}
    </>
  ) : (
    <>
      {endAction ? (
        <Button variant="primary" data-bub-autofocus="result" onClick={() => navigate(endAction.path)}>
          {endAction.label}
        </Button>
      ) : (
        <Button variant="primary" data-bub-autofocus="result" onClick={() => local?.onRestart(true)}>
          {rematchLabel}
        </Button>
      )}
      <Button onClick={() => navigate(paths.setup(info.id))}>{t('play.settings')}</Button>
      {weltZurueck && <Button onClick={verlassen}>‹ {weltZurueck}</Button>}
      <Button variant="ghost" onClick={() => navigate(paths.home)}>
        {t('play.menu')}
      </Button>
    </>
  );
  // Siegerehrung geschlossen: Die eingeklappte Leiste zeigt die wichtigste Aktion (Revanche) selbst (#485).
  const barAction =
    result && ceremonyClosed ? (
      online ? (
        online.isHost && online.onRestart ? (
          <Button variant="primary" className="min-h-9 flex-none px-2.5 text-sm" onClick={() => online.onRestart?.(true)}>
            {rematchLabel}
          </Button>
        ) : null
      ) : endAction ? (
        <Button variant="primary" className="min-h-9 flex-none px-2.5 text-sm" onClick={() => navigate(endAction.path)}>
          {endAction.label}
        </Button>
      ) : (
        <Button variant="primary" className="min-h-9 flex-none px-2.5 text-sm" onClick={() => local?.onRestart(true)}>
          {rematchLabel}
        </Button>
      )
    ) : null;
  // Festes Blatt und eigene Bestwerte (#2369), nur auf diesem Gerät.
  const sheet = useSheet({ session: local && !local.demo && session instanceof LocalSession ? session : null, game });
  const review = useMemo(() => (result ? (session.review?.() ?? []) : []), [session, session.version, Boolean(result)]); // eslint-disable-line react-hooks/exhaustive-deps
  const leadState = online?.display ? null : (session.leadState?.() ?? null);
  const resultActions = (
    <>
      {review.length > 0 && !online?.display && <Button onClick={() => setReviewOpen(true)}>📋 {t('review.title')}</Button>}
      {sheet.canRepeat && <Button onClick={() => local?.onRestart(false, true)}>🔁 {t('sheet.again')}</Button>}
      {sheet.link && <Button onClick={() => setShareOpen(true)}>🔗 {t('sheet.share')}</Button>}
      {replayButton}
      {info.ranking && <Button onClick={() => navigate(paths.rank)}>{t('rank.open')}</Button>}
      {resultActionsBase}
    </>
  );

  // „Zug bestätigen“ (#2313): Der gewählte Brettzug wartet auf „Setzen“.
  const darkTile = useDarkTile();
  // Turmbau: „3D“ führt an den Stausee. Die Partie hier bleibt gespeichert; in Online-Räumen bleibt es bei 2D.
  const toStausee = info.id === STAUSEE_GAME && !online
    ? () => {
        chooseStausee(true);
        navigate(paths.stausee);
      }
    : undefined;
  const stauseeSwitch = toStausee && (
    <button type="button" className="bub-3d-switch" aria-label="Zur 3D-Ansicht am Stausee Glems" onClick={toStausee}>
      3D
    </button>
  );
  // Sichtbarer 2D/3D-Umschalter am Tisch; im Hochformat sagt er, dass 3D das Querformat braucht.
  const view3DSwitch = !ui.ownStage?.() && (stauseeSwitch || has3DTable(info.id)) && !online?.display && !handOnly && (
    <button
      type="button"
      className="bub-3d-switch"
      aria-label={table3D ? 'Zur flachen Ansicht (2D)' : 'Zur 3D-Ansicht'}
      onClick={() => {
        setBoard3D(info.id, !table3D);
        setSideOpen(false);
        if (!table3D && !can3D) void askAlert('Dreh das Handy quer, dann siehst du den Tisch in 3D. Falls sich nichts dreht, schalte die Drehsperre aus.');
      }}
    >
      {table3D ? '2D' : '3D'}
    </button>
  );
  useLeaveFullscreenOnExit();
  // Nur am flachen Tisch in der schmalen Schiene (Handy quer); 3D hat sein eigenes Vollbild.
  const flatFullscreen = layout.mode === 'rail' && rootSize.height < COMPACT_SHORT_SIDE && !table3D && !online?.display && <FlatFullscreenButton />;
  const tableTile = toStausee
    ? { icon: 'schachfigur', label: t('console.quick.table3d'), on: false, onToggle: toStausee }
    : can3D && !online?.display ? { icon: 'schachfigur', label: t('console.quick.table3d'), on: board3d || amOrt, onToggle: () => setBoard3D(info.id, !(board3d || amOrt)) } : undefined;
  const confirmSetting = useConfirmMoves();
  const canConfirm = Boolean(info.confirmMoves) && !online?.display;
  const confirmOn = canConfirm && confirmSetting;
  const moveSeat = actingSeat !== undefined ? actingSeat : typeof viewer === 'number' ? viewer : undefined;
  const confirm = useMoveConfirm({
    enabled: confirmOn,
    kinds: info.confirmMoves,
    seat: moveSeat,
    position: () => JSON.stringify(session.view(viewer)),
    blocked: Boolean(result) || session.paused || handoverSeat !== null,
  });
  // Vorwahl und Automatik (#2358): nur mit genau einem Platz an diesem Gerät, nie beim Weitergeben.
  const comfortSeat = online ? (online.display ? null : online.yourSeat) : humans.length === 1 && !local?.demo ? humans[0]! : null;
  const comfort = useAutoMoves({
    session,
    game,
    seat: comfortSeat,
    blocked: Boolean(result) || handoverSeat !== null,
    covered: systemOpen || settingsOpen || showHowTo || sideOpen || notesOpen || leadOpen || historyOpen || peek !== null || confirm.pending !== null,
    submit: (seat, move) => {
      confirm.clear();
      const ok = session.submit(seat, move);
      countHumanMove(ok);
      return ok;
    },
  });
  const sendMove = (seat: SeatId, move: unknown): boolean => {
    const ok = session.submit(seat, move);
    if (ok) comfort.manual();
    countHumanMove(ok);
    triggerGamepadHaptic(ok ? 'confirm' : 'error', loadHapticsPref());
    return ok;
  };
  /** Zug vom Spielfeld: gleich abschicken oder erst zur Bestätigung vorlegen. */
  const playMove = (seat: SeatId | undefined, move: unknown): boolean => {
    if (seat === undefined) return false;
    return confirm.hold(move) || sendMove(seat, move);
  };
  const pendingText = (() => {
    if (!confirm.pending) return null;
    const describe = game.module.describeMove as ((v: unknown, m: unknown) => string) | undefined;
    return describe ? mathToPlain(describe(session.view(viewer), confirm.pending.move)) : t('play.confirm.toggle');
  })();
  // Das Spielfeld zeigt den wartenden Zug wie einen Tipp: Von wo, wohin.
  const shownHint = confirm.pending ? confirm.pending.move : hint;

  // Controller am Spieltisch (#618): Fokus bei Zugbeginn, Übergabe und Partieende; B verlässt nie die Partie.
  const { inputSource } = useInputSource();
  const inputSettings = useInputSettings();
  const placeBoardFocus = (requireLost: boolean) => {
    if (typeof document === 'undefined') return;
    const focused = document.activeElement;
    const active = focused instanceof HTMLElement || focused instanceof SVGElement ? (focused as HTMLElement) : null;
    const zone = document.querySelector<HTMLElement>('[data-focus-zone="play-board"]');
    const menuZone = document.querySelector<HTMLElement>('[data-focus-zone="play-menu"]');
    const focusLost = !active || active === document.body || !active.isConnected || (active as HTMLButtonElement).disabled === true;
    const target = boardFocusTarget({
      source: inputSource,
      focusLost,
      // Wer bewusst im Menü ist (Start, LB/RB), bleibt dort; nur ein verlorener Fokus oder einer außerhalb des Tischs springt ins Spielfeld.
      focusInBoard: requireLost ? !focusLost : Boolean(active && (zone?.contains(active) || menuZone?.contains(active))),
      menuOpen: sideOpen,
      dialogOpen: showHowTo || systemOpen || leadOpen || reviewOpen || document.querySelector('.bub-vkb-key, .bub-inspect-panel') !== null,
      handover: handoverSeat !== null,
      result: Boolean(result),
      yourMove,
    });
    if (target === 'handover' || target === 'result') {
      const el = [...document.querySelectorAll<HTMLElement>(`[data-bub-autofocus="${target}"]`)].find((e) => e.getClientRects().length > 0);
      const fallback = target === 'result' && !ceremonyClosed ? document.querySelector<HTMLElement>('.bub-ceremony-x') : null;
      const goal = el ?? fallback;
      if (goal && goal !== active) goal.focus({ preventScroll: true });
      return;
    }
    if (target !== 'board' || !zone) return;
    const { candidates, byId } = collectFocusableCandidates(zone);
    const entry = inputCtx?.getZones().find((z) => z.id === 'play-board');
    const id = pickZoneEntryTarget(candidates, entry?.lastFocusedId ?? null);
    if (id) byId.get(id)?.focus({ preventScroll: true });
  };
  // Zustandswechsel: eigener Zug beginnt, Übergabe, Ergebnis, Menü oder Fenster zu, Eingabe wechselt.
  useEffect(() => {
    const frame = requestAnimationFrame(() => placeBoardFocus(false));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yourMove, handoverSeat, Boolean(result), ceremonyClosed, sideOpen, showHowTo, systemOpen, leadOpen, reviewOpen, inputSource]);
  // Nach jedem Zug: nur eingreifen, wenn der Fokus verloren ging (z. B. das gewählte Feld verschwand).
  useEffect(() => {
    const frame = requestAnimationFrame(() => placeBoardFocus(true));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.version]);
  // Fokus-Rettung (#621): Zeichnet das Spielfeld ein fokussiertes Element neu (z. B. nach dem Legen eines Steins),
  // fiele der Fokus auf <body>. Bei Controller oder Tastatur springt er dann auf das Ziel, das der alten Stelle am nächsten liegt.
  useEffect(() => {
    if (inputSource === 'pointer') return undefined;
    const zone = document.querySelector<HTMLElement>('[data-focus-zone="play-board"]');
    if (!zone) return undefined;
    let frame = 0;
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget) return;
      const lost = event.target instanceof Element ? event.target.getBoundingClientRect() : null;
      if (!lost) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        const { candidates, byId } = collectFocusableCandidates(zone);
        const cx = lost.left + lost.width / 2;
        const cy = lost.top + lost.height / 2;
        let best: { id: string; d: number } | null = null;
        for (const c of candidates) {
          const d = Math.hypot(c.rect.left + c.rect.width / 2 - cx, c.rect.top + c.rect.height / 2 - cy);
          if (!best || d < best.d) best = { id: c.id, d };
        }
        if (best) byId.get(best.id)?.focus({ preventScroll: true });
      });
    };
    zone.addEventListener('focusout', onFocusOut);
    return () => {
      cancelAnimationFrame(frame);
      zone.removeEventListener('focusout', onFocusOut);
    };
  }, [inputSource]);
  // B vom Controller verlässt nie die Partie: Was kein anderer Baustein verbraucht (Fenster, Menü, Auswahl), endet hier.
  useInputIntent((intent, source) => intent === 'cancel' && source === 'gamepad', -5);
  usePromptItems(
    confirm.pending
      ? [
          { key: 'A', label: t('play.confirm.ok') },
          { key: 'B', label: t('play.confirm.cancel') },
        ]
      : handoverSeat !== null
      ? [{ key: 'A', label: t('play.prompt.reveal') }]
      : result
        ? [
            { key: 'A', label: t('play.prompt.select') },
            { key: '☰', label: t('play.prompt.menu') },
          ]
        : inputSettings.mode === 'legalMoves'
          ? [
              { key: '◀▶', label: t('play.prompt.chooseMove') },
              { key: 'A', label: t('play.prompt.execute') },
              { key: '☰', label: t('play.prompt.menu') },
            ]
          : [
              { key: 'A', label: t('play.prompt.select') },
              ...(canHint ? [{ key: 'Y', label: t('play.hint') }] : [{ key: 'B', label: t('play.prompt.cancel') }]),
              { key: 'X', label: t('play.prompt.inspect') },
              { key: 'LB/RB', label: t('play.prompt.zone') },
              { key: '☰', label: t('play.prompt.menu') },
            ],
  );

  const humanSeats = seats.filter((seat) => seat.kind === 'human');
  // Lokal gilt das eigene Profil nur, wenn genau ein Mensch am Gerät spielt (#492).
  const ownProfile = !online && humanSeats.length === 1 ? {
    avatar: storage.loadProfile()?.avatar ?? null,
  } : null;

  const seatIdentityFor = (index: SeatId) => {
    const seat = seats[index]!;
    return seatIdentity({
      index,
      kind: seat.kind,
      gameId: info.id,
      seatAvatar: seat.avatar,
      botId: seat.kind === 'bot' ? seat.botId : undefined,
      memberAvatar: online?.avatars?.[index],
      own: seat.kind === 'human' ? ownProfile : null,
    });
  };

  // Das eigene Profilbild (Tier oder Figur) am eigenen Platz; andere zeigen online ihre Figur, wenn sie diese gewählt haben, sonst ihr Tier.
  const ownFigure = useFigure();
  const ownKind = useProfileKind();
  const ownSeatPicture = (index: SeatId): string | undefined => {
    const seat = seats[index]!;
    const mine = online ? index === online.yourSeat : seat.kind === 'human' && humanSeats.length === 1;
    if (!mine) return undefined;
    const avatar = seatIdentityFor(index).avatar;
    // Am Gerät nur, wenn der Platz mit dem eigenen Tier besetzt ist.
    if (!online && avatar !== storage.loadProfile()?.avatar) return undefined;
    const portrait = ownPortrait(avatar, ownKind, ownFigure);
    return portrait ? portraitUrl(portrait) : undefined;
  };
  const seatPicture = (index: SeatId): string | undefined => ownSeatPicture(index) ?? (seats[index]!.kind === 'human' ? memberPictureUrl(seatIdentityFor(index).avatar, online?.figures?.[index]) : undefined);

  // Begleiter am Tisch (#1600): Das Passtier neben dem Spielerchip, wenn das Spiel Reaktionen meldet.
  const companionsOn = useCompanionsOn();
  const companionSeats = ui.companionReaction && companionsOn;
  const reactions = useSeatReactions(publicView, seats.length, ui.companionReaction, !!companionSeats);
  const companionSpec = (index: SeatId) => {
    const seat = seats[index]!;
    const id = seatIdentityFor(index);
    const mine = online ? index === online.yourSeat : seat.kind === 'human';
    return seatFigureSpec({ avatar: id.avatar, own: mine, roomFigure: online?.figures?.[index] });
  };

  const seatChip = (index: SeatId) => {
    const seat = seats[index]!;
    const id = seatIdentityFor(index);
    return (
      <PlayerChip
        key={index}
        name={seat.name}
        avatar={id.avatar}
        picture={seatPicture(index)}
        symbol={<ui.SeatSymbol seat={index} seats={seats.length} />}
        score={ui.seatScore?.(publicView, index)}
        detail={ui.seatDetail?.(publicView, index) ?? (seat.kind === 'bot' ? `${ui.seatLabel(index, seats.length)} · ${levelLabel(seat.level ?? 'medium')}` : ui.seatLabel(index, seats.length))}
        active={!concealed && !result && current.includes(index)}
        thinking={!concealed && session.isThinking(index) && seat.kind === 'bot'}
        away={session.isAway(index)}
        winner={result?.kind === 'win' && result.winners.includes(index)}
        clock={session.timed ? session.clock(index) : null}
        // Im Sitzring bestimmt dessen Stufe die Größe (#494, #548); nur in der Leiste gilt `sideShield`.
        size={around ? undefined : sideShield > 0 ? 'card' : 'compact'}
        shieldSize={around ? undefined : sideShield}
        reaction={online?.memberIds?.[index] ? <SeatReactionFigure memberId={online.memberIds[index]} figure={online.figures?.[index]} name={seat.name} /> : undefined}
        companion={companionSeats ? companionNode(companionSpec(index), reactions.get(index), t('figure.companionOf', { name: seat.name })) : undefined}
      />
    );
  };

  const clockSeat = concealed || result ? undefined : current[0];
  const clockReading = session.timed && clockSeat !== undefined ? session.clock(clockSeat) : null;
  const turnClock = clockReading && clockReading.kind !== 'none' && clockReading.running ? formatClock(clockReading) : null;

  // Schiene (Handy quer, #486): Wer dran ist als Platzzeichen mit ablaufendem Ring; Pause und Partieende als Zeichen.
  const railIndicator = result ? (
    <span className="text-2xl" aria-hidden="true">🏆</span>
  ) : session.paused ? (
    <span className="text-2xl" aria-hidden="true">⏸</span>
  ) : clockSeat === undefined ? null : (
    <span className={`flex items-center justify-center rounded-full ${yourMove ? 'ring-2 ring-accent' : ''} [&_.bub-ring]:h-9 [&_.bub-ring]:w-9`}>
      <ClockRing clock={clockReading}>
        <ui.SeatSymbol seat={clockSeat} seats={seats.length} />
      </ClockRing>
    </span>
  );

  const statusContent = (
    <>
      {yourMove ? (
        <span key={`${session.version}`} className="bub-your-turn">
          <span aria-hidden="true">👉</span>
          {status}
        </span>
      ) : (
        status
      )}
      {result?.reason === 'time' && ` (${t('play.reason.time')})`}
      {result?.reason === 'resign' && ` (${t('play.reason.resign')})`}
      {result?.reason === 'agreement' && ` (${t('play.reason.agreement')})`}
    </>
  );

  const inviteBox = online?.invite && (
    <div className={`bub-play-invite flex-none items-center justify-between gap-3 rounded-xl border border-line/70 bg-surface px-3 py-1.5 text-xs text-muted ${around ? 'flex' : collapsedSide ? 'mx-3 mb-1 flex' : 'order-2 mx-3 mb-1 hidden side:flex'}`}>
      <span>
        {t('online.room')}: <strong className="font-semibold text-ink">{online.invite.code}</strong>
      </span>
      <button
        type="button"
        className="cursor-pointer font-medium hover:text-ink"
        onClick={() => {
          // „Kopiert“ nur, wenn es wirklich geklappt hat.
          void Promise.resolve(navigator.clipboard?.writeText(online.invite!.link).then(() => {
            setCopiedInvite(true);
            setTimeout(() => setCopiedInvite(false), 2000);
          })).catch(() => {});
        }}
        title={t('online.copyLink')}
      >
        📋 {copiedInvite ? t('online.copied') : t('online.copyLink')}
      </button>
    </div>
  );

  // Oft gebrauchte Knöpfe; am Tisch liegen die übrigen im Menü „⋯“ der Kopfzeile.
  // Notizblock (#105): je Gerät; beim Hot-Seat mit Geheimnissen je Platz und nur hinter der Übergabe.
  const notesSeat = needsHandover ? (revealedFor !== null && revealedFor === turnSeat ? String(revealedFor) : null) : 'ich';
  const noteOwner = needsHandover && notesSeat !== null ? seats[Number(notesSeat)]?.name : undefined;
  const gameKey = notesKey(info.id, session.id);
  const notesButton =
    online?.display || notesSeat === null || handoverSeat !== null ? null : (
      <Button onClick={() => setNotesOpen(true)} title={t('notes.title')}>
        📝{hasNote(gameKey, notesSeat) ? '•' : ''}
        <span className={around ? 'sr-only' : undefined}> {t('notes.open')}</span>
      </Button>
    );
  const primaryControls = result ? (
    <>
      {ceremonyClosed && (
        <Button variant="ghost" onClick={() => setCeremonyClosed(false)}>
          {t('ceremony.show')}
        </Button>
      )}
      {notesButton}
      {resultActions}
    </>
  ) : (
    <>
      {leadState && <Button onClick={() => setLeadOpen(true)}>🎓 {t('lead.title')}</Button>}
      {notesButton}
      {!online && humans.length > 0 && !info.noUndo && (
        <Button
          data-tile
          disabled={!session.canUndo()}
          onClick={() => {
            if (session.undo()) markAssisted();
          }}
        >
          <Icon name="zurueck" size={18} /> {t('play.undo')}
        </Button>
      )}
      {online && online.yourSeat !== null && info.takeBack && !info.noUndo && (
        <Button data-tile disabled={!session.canUndo()} title={t('online.takeBackAskTitle')} onClick={() => session.undo()}>
          <Icon name="zurueck" size={18} /> {t('online.takeBackAsk')}
        </Button>
      )}
      {info.hints && actingSeat !== undefined && <Button data-tile onClick={askHint}>
          <Icon name="gluehbirne" size={18} /> {t('play.hint')}
        </Button>}
    </>
  );
  const secondaryControls = online ? (
    <>
      <PieceSetQuick gameId={info.id} />
      {online.isHost && online.onRestart && (
        <Button
          data-tile
          onClick={() => {
            void askConfirm({ title: t('play.restartConfirm'), action: t('play.restart') }).then((ok) => {
              if (ok) online.onRestart?.(false);
            });
          }}
        >
          <Icon name="neuladen" size={18} /> {t('play.restart')}
        </Button>
      )}
      {online.isHost && (
        <Button
          variant="ghost"
          onClick={() => {
            void askConfirm({ title: t('online.toLobbyConfirm'), action: t('online.toLobby') }).then((ok) => {
              if (ok) online.onLobby();
            });
          }}
        >
          {t('online.toLobby')}
        </Button>
      )}
      {ui.handView && online.yourSeat !== null && !online.display && (
        <Button variant="ghost" aria-pressed={handOnly} onClick={() => setHandView(!handOnly)}>
          <Icon name="karte" size={18} /> {handOnly ? t('play.handViewOff') : t('play.handView')}
        </Button>
      )}
      {canResign && (
        <Button data-tile variant="ghost" onClick={resign}>
          <Icon name="zielflagge" size={18} /> {t('play.resign')}
        </Button>
      )}
    </>
  ) : (
    <>
      <PieceSetQuick gameId={info.id} />
      <Button
        data-tile
        onClick={() => {
          if (result) return local?.onRestart(false);
          void askConfirm({ title: t('play.restartConfirm'), action: t('play.restart') }).then((ok) => {
            if (ok) local?.onRestart(false);
          });
        }}
      >
        <Icon name="neuladen" size={18} /> {t('play.restart')}
      </Button>
      {canResign && (
        <Button data-tile variant="ghost" onClick={resign}>
          <Icon name="zielflagge" size={18} /> {t('play.resign')}
        </Button>
      )}
    </>
  );

  // Meldungen, die man ohne ☰ sehen muss (#485): eingeklappt über dem Spielfeld, sonst wie bisher in der Spalte.
  const noticeOrder = around || collapsedSide ? '' : 'order-2';
  const badges = ruleBadges(game.module, session.config.options);
  const noticeItems = (
    <>
        {seriesBoard && <div className={`bub-play-notice flex-none px-3 py-1 ${noticeOrder}`}>{seriesBoard}</div>}
        {sheet.notice && !result && <p className={`bub-play-notice flex-none px-3 py-1 text-center text-sm text-muted ${noticeOrder}`}>{sheet.notice}</p>}
        {badges.length > 0 && !result && <div className={`bub-play-notice flex-none px-3 py-1 ${noticeOrder}`}><RuleBadges badges={badges} /></div>}
        {hintMissing && <p className={`bub-play-notice flex-none pt-2 text-center text-sm text-muted ${noticeOrder}`}>{t('play.noHint')}</p>}

        {online?.bar && !result && <div className={`flex-none ${noticeOrder}`}>{online.bar}</div>}
        {offerHandView && (
          <div className={`bub-play-notice flex flex-none flex-wrap items-center gap-2 px-3 py-1 text-sm ${noticeOrder}`} role="status">
            <span className="min-w-0 flex-1">
              <Icon name="fernseher" size={18} /> {t('play.handViewOffer')}
            </span>
            <Button className="min-h-9 px-3" variant="primary" onClick={() => setHandView(true)}>
              {t('play.handViewYes')}
            </Button>
            <Button className="min-h-9 px-3" variant="ghost" onClick={() => setHandViewDeclined(true)}>
              {t('play.handViewNo')}
            </Button>
          </div>
        )}

        {awaySeats.length > 0 && !result && (
          <div className={`bub-play-notice mx-3 mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 text-sm ${noticeOrder}`}>
            {awaySeats.map((seat) => (
              <span key={seat} className="flex flex-1 flex-wrap items-center gap-2">
                {online ? t('online.away') : t('play.away', { name: seats[seat]?.name ?? '' })}
                <Button variant="primary" onClick={() => session.returnSeat(seat)}>
                  {t('play.takeBack')}
                </Button>
              </span>
            ))}
          </div>
        )}
    </>
  );

  // Großansicht (#418/#422) für Spielfeld, Spielerchips und Sitzring; Spiele mit eigenem Provider dürfen ihn ersetzen.
  // Dieselben Angaben für das flache Brett und die Leiste eines Spiels am 3D-Tisch.
  const boardProps = {
    leave: leave,
    view: session.view(viewer),
    // Mit den Zügen außer der Reihe (`offTurnMoves`, etwa Dazwischenlegen).
    legalMoves: table3DMoves,
    onMove: (move: unknown) => playMove(moveSeat, move),
    events: eventsRef.current,
    clock: session.timed && current[0] !== undefined ? session.clock(current[0]) : null,
    systemDueAt: session.systemDueAt?.() ?? null,
    activeSeat: current[0] ?? null,
    hint: shownHint,
    viewer: viewer,
    seatNames: seats.map((seat) => seat.name),
    seatFigures: ui.companionPieces && companionsOn ? seats.map((_, index) => companionSpec(index)) : undefined,
    audio: { muted: soundSettings.effectsOff && soundSettings.musicOff, music: playMusic ? soundSettings.music : 0, effects: soundSettings.effectsOff ? 0 : soundSettings.effects },
    invite: online?.invite,
    table: around && !handOnly ? { seatChip, status: statusContent } : undefined,
    handOnly: handOnly,
    display: online?.display,
    chatter: chatter,
    canJoinSeat: session.canJoinSeat ? (seat: number) => session.canJoinSeat!(seat) : undefined,
    onJoinSeat: session.joinSeat ? (seat: number, kind: Parameters<NonNullable<typeof session.joinSeat>>[1], name: Parameters<NonNullable<typeof session.joinSeat>>[2]) => session.joinSeat!(seat, kind, name) : undefined,
    canLeaveSeat: session.canLeaveSeat ? (seat: number) => session.canLeaveSeat!(seat) : undefined,
    onLeaveSeat: session.leaveSeat ? (seat: number) => session.leaveSeat!(seat) : undefined,
    humanSeats:
    !online && !needsHandover && humans.length > 1
    ? humans.map((seat) => ({ seat, legalMoves: session.isAway(seat) || session.paused ? [] : session.legalMoves(seat), onMove: (move: unknown) => countHumanMove(session.submit(seat, move)) }))
    : undefined,
  };
  return (
    <CardInspectProvider>
    <GameMenuProvider host={menuHost}>
    <div
      ref={rootRef}
      data-full-bleed={fullBleed || undefined}
      data-display={online?.display || undefined}
      data-around={around || undefined}
      className={`kns-table flex ${online?.display ? 'h-full' : 'h-dvh'} flex-col pt-[env(safe-area-inset-top)] ${fullBleed || collapsedSide ? 'pb-[env(safe-area-inset-bottom)]' : 'pb-[max(env(safe-area-inset-bottom),0.75rem)]'} side:pl-[env(safe-area-inset-left)] side:pr-[env(safe-area-inset-right)] ${around || collapsedTop ? '' : 'side:flex-row'}`}
    >
      {systemOpen && (
        <SystemMenu
          inGame
          leave={online?.display ? undefined : { label: online ? t('online.leave') : (weltZurueck ?? t('play.back')), ...(online ? {} : { hint: t('console.quick.leaveLocal') }), onLeave: verlassen }}
          onClose={() => setSystemOpen(false)}
          contextTitle={t('play.systemContext')}
          tile={tableTile}
          onSettings={() => setSettingsOpen(true)}
          context={
            (canHistory || (around && !result)) && (
            <>
              {canHistory && <KnsNavRow icon="seite" label={t('history.title')} onClick={() => setHistoryOpen(true)} />}
              {around && !result && (
                <>
                  {secondaryControls}
                  <div ref={setMenuHost} className="bub-game-menu" />
                </>
              )}
            </>
            )
          }
        />
      )}
      {historyOpen && (
        <MoveHistory
          entries={historyEntries}
          seatNames={seats.map((seat) => seat.name)}
          onView={
            isOpenGame(info)
              ? (step) => {
                  const data = historyData();
                  if (!data) return;
                  if (result) setCeremonyClosed(true);
                  setHistoryOpen(false);
                  setPeek({ data, step });
                }
              : undefined
          }
          onClose={() => setHistoryOpen(false)}
        />
      )}
      {settingsOpen && <SettingsDialog gameId={info.id} isClient={isClient} ownMusic={info.ownMusic} onClose={() => setSettingsOpen(false)} />}
      {/* Eingeklappt (Hochformat: Leiste oben, Querformat: Schiene links) liegt alles hinter ☰; die Seitenleiste ist eine Spalte. */}
      <div ref={sideBox} className={collapsedSide ? 'relative flex-none' : 'contents'}>
      {collapsedSide && (
        <div className={`bub-play-bar ${collapsedTop ? 'flex h-11 items-center gap-1.5 px-2' : 'flex h-full w-11 flex-col items-center gap-2 py-2'}`} data-orientation={collapsedTop ? 'top' : 'rail'}>
          <button
            ref={menuButtonRef}
            type="button"
            className="bub-play-menu-button relative flex min-h-10 min-w-10 flex-none cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-lg hover:bg-surface-2"
            data-bub-menu
            aria-expanded={sideOpen}
            aria-label={sideOpen ? t('play.hideMenu') : t('play.showMenu')}
            title={sideOpen ? t('play.hideMenu') : t('play.showMenu')}
            onClick={() => setSideOpen(!sideOpen)}
          >
            <span aria-hidden="true">☰</span>
            {yourMove && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 animate-pulse rounded-full border border-surface bg-accent" aria-hidden="true" />}
          </button>
          {/* Direkt neben dem Menü, damit er auch auf schmalen Handys nie aus dem Bild rutscht. */}
          {view3DSwitch}
          {flatFullscreen}
          {collapsedTop && (
            <p className={`text-center text-sm font-medium ${yourMove ? 'bub-turn-compact min-w-0 flex-auto whitespace-nowrap' : 'min-w-0 flex-1 truncate'}`} aria-live="polite">
              {statusContent}
            </p>
          )}
          {collapsedTop && turnClock && (
            <span className="flex-none rounded-full bg-surface-2 px-2 py-0.5 text-sm font-semibold tabular-nums" title={t('play.clock')}>
              {yourMove ? '' : '⏱ '}
              {turnClock}
            </span>
          )}
          {!collapsedTop && (
            <>
              <p className="sr-only" aria-live="polite">
                {statusContent}
              </p>
              {railIndicator && (
                <div className="flex flex-none flex-col items-center gap-0.5" title={status} role="img" aria-label={status}>
                  {railIndicator}
                  {turnClock && <span className="text-center text-[0.7rem] font-semibold leading-tight tabular-nums">{turnClock}</span>}
                </div>
              )}
              {!online?.display && <BrezelbachBar inGame stacked />}
              {online?.chat && <div className="relative mt-auto flex flex-none">{online.chat(false)}</div>}
            </>
          )}
          {collapsedTop && !online?.display && <BrezelbachBar inGame />}
          {collapsedTop && barAction}
          {collapsedTop && online?.chat && <div className="relative flex flex-none">{online.chat(true)}</div>}
        </div>
      )}
      <FocusZone id="play-menu" order={2} label="Spielmenü" trap={collapsedSide && sideOpen} className="contents">
      <div
        ref={drawerRef}
        data-drawer={collapsedSide && sideOpen ? (collapsedTop ? 'top' : 'rail') : undefined}
        className={`bub-play-side ${
          collapsedSide
            ? sideOpen
              ? collapsedTop
                ? 'absolute left-0 top-11 z-50 flex max-h-[85dvh] w-[min(20rem,100%)] flex-col overflow-y-auto rounded-br-xl border border-line bg-surface pb-1 shadow-xl'
                : 'absolute left-11 top-0 z-50 flex h-full w-72 flex-col overflow-y-auto rounded-r-xl border border-line bg-surface shadow-xl'
              : 'hidden'
            : around
              ? 'contents'
              : 'contents side:flex side:flex-none side:flex-col side:overflow-y-auto'
        }`}
        style={layout.mode === 'side' ? { width: layout.sideWidth } : undefined}
      >
        <header className={`bub-play-head flex h-14 flex-none items-center gap-2 px-3 ${around ? 'relative z-30' : collapsedSide ? 'sticky top-0 z-10 bg-surface' : ''}`}>
          {!online?.display && (
            <Button variant="ghost" className="px-3" aria-label={online ? t('online.leave') : (weltZurueck ?? t('play.back'))} onClick={verlassen}>
              ←
            </Button>
          )}
          <h1 className="min-w-0 truncate text-lg font-semibold">
            <span aria-hidden="true">{info.emoji} </span>
            {info.name}
          </h1>
          {cardCatalogChecksum && (
            <button
              type="button"
              onClick={() => setShowCustomCards(true)}
              className="inline-flex flex-none items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent hover:bg-accent/20 cursor-pointer transition"
              title={`Eigenes Kartenset (Anki) #${cardCatalogChecksum} – Details anzeigen`}
            >
              <span>✨ Anki #{cardCatalogChecksum}</span>
            </button>
          )}
          {!collapsedSide && view3DSwitch}
          {around && inviteBox}
          {around && (
            <footer className="bub-play-headtools ml-auto flex flex-none items-center gap-1 [&>button]:min-h-9 [&>button]:px-2 [&>button]:text-sm [&>button]:whitespace-nowrap">
              {primaryControls}
              {!result && (
                <Button variant="ghost" className="px-3" aria-label={t('play.more')} title={t('play.more')} aria-haspopup="dialog" aria-expanded={systemOpen} onClick={() => setSystemOpen(true)}>
                  ⋯
                </Button>
              )}
            </footer>
          )}
          {online?.chat && !collapsedSide && <div className={`flex flex-none ${around ? '' : 'ml-auto'}`}>{online.chat(around)}</div>}
          {!online?.display && (
            <Button variant="ghost" className={`px-3 text-lg ${around || (online?.chat && !collapsedSide) ? '' : 'ml-auto'}`} aria-label={t('howto.open')} title={t('howto.open')} onClick={() => { setShowHowTo(true); setSideOpen(false); }}>
              ?
            </Button>
          )}
          {!collapsedSide && !online?.display && <BrezelbachBar inGame />}
          {!around && !collapsedSide && (
            <Button variant="ghost" className="px-3" aria-label={t('play.more')} title={t('play.more')} aria-haspopup="dialog" aria-expanded={systemOpen} onClick={() => setSystemOpen(true)}>
              ⋯
            </Button>
          )}
          {session.timed && !result && !online && (
            <Button
              variant="ghost"
              className="px-3 text-xl"
              aria-label={session.paused ? t('play.resume') : t('play.pause')}
              title={session.paused ? t('play.resume') : t('play.pause')}
              onClick={() => (session.paused ? session.resume() : session.pause())}
            >
              {session.paused ? '▶' : '⏸'}
            </Button>
          )}
        </header>

        {!around && inviteBox}

        {/* Spielerliste: in Seitenleiste und Schublade immer offen untereinander (#485); die Statuszeile steht nur in der Seitenleiste, eingeklappt in der Leiste. */}
        {!around && (
          <>
            <section
              ref={playersRef}
              id="bub-players"
              className={`bub-players flex min-h-20 flex-initial flex-col flex-nowrap gap-2 overflow-x-hidden overflow-y-auto px-3 ${collapsedSide ? 'py-1' : 'py-0'}`}
              data-crowded={crowded || undefined}
              aria-label={t('play.players')}
            >
              {seats.map((_, index) => seatChip(index))}
            </section>
            {!collapsedSide && (
              <div className="bub-play-status flex items-center justify-center gap-2 px-3 py-2">
                <p className="min-w-0 text-center font-medium" aria-live="polite">
                  {statusContent}
                </p>
              </div>
            )}
          </>
        )}

        {!collapsedSide && noticeItems}
        {!around && (
          <footer
            className={`bub-play-controls ${
              collapsedSide
                ? 'flex flex-none flex-col gap-2 px-3 py-2 [&>*]:w-full [&>button]:min-h-10'
                : 'order-2 flex flex-none side:mt-auto flex-wrap justify-center gap-2 px-3 pt-3 pb-1 [&>button]:px-3'
            }`}
            onClick={collapsedSide ? closeDrawerOnAction : undefined}
          >
            {primaryControls}
            {!result && secondaryControls}
            {collapsedSide && (
              <div className="bub-play-menu">
                <QuickTiles third={tableTile ?? darkTile} />
                <KnsSection>
                  {canHistory && <KnsNavRow icon="seite" label={t('history.title')} onClick={() => setHistoryOpen(true)} />}
                  <KnsNavRow
                    icon="werkzeug"
                    label={t('console.quick.options')}
                    onClick={() => {
                      setSideOpen(false);
                      setSettingsOpen(true);
                    }}
                  />
                </KnsSection>
              </div>
            )}
          </footer>
        )}
        {!around && <div ref={setMenuHost} className="bub-game-menu flex-none px-3 empty:hidden" />}
        {!collapsedSide && (around ? online?.extra && <div className="order-2 flex-none">{online.extra}</div> : online?.extra)}
      </div>
      </FocusZone>
      </div>

      <FocusZone id="play-board" order={1} label="Spielfeld" className="relative order-1 flex min-h-0 min-w-0 flex-1 flex-col">
      <StartCountdown count={ui.startCountdown?.(publicView) ?? null} />
      <TurnAlert session={session} yourMove={yourMove} seat={actingSeat} own={online ? (online.yourSeat === null || online.display ? [] : [online.yourSeat]) : humans} online={isOnline} />
      {collapsedSide && (
        <div className="flex max-h-[40dvh] flex-none flex-col overflow-y-auto empty:hidden">
          {noticeItems}
          {online?.extra}
        </div>
      )}
      <main
        ref={tableRef}
        data-human-moves={0}
        className={`bub-table relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain ${fullBleed ? 'p-0' : collapsedSide ? 'p-1' : 'px-3 side:py-2 side:px-4'}`}
        data-category={categoryOf(info.id)}
        data-collapsed={collapsedSide || undefined}
        data-paused={(session.paused && !result) || undefined}
      >
        {yourMove && <div key={`${session.version}`} className="bub-turn-frame" aria-hidden="true" />}
        {yourMove && legalMoves.length > 0 && !confirm.pending && (
          <PlayMoveCarousel
            game={game}
            view={session.view(viewer)}
            legalMoves={legalMoves}
            onMove={(move) => {
              if (info.daily?.movesReveal) markAssisted();
              void playMove(moveSeat, move);
            }}
          />
        )}
        <Fill3DContext.Provider value={!result && handoverSeat === null && !session.paused && !confirm.pending}>
        {!ortBereit ? (
          <p className="bub-3d-loading">3D-Tisch wird geladen …</p>
        ) : table3D ? (
          <>
          <Table3DReactions seats={seats} memberIds={online?.memberIds} figures={online?.figures} />
          <Suspense fallback={<p className="bub-3d-loading">3D-Tisch wird geladen …</p>}>
            <Table3D
              gameId={info.id}
              leave={leave}
              deadline={ui.showDeadlineIn3D ? (session.systemDueAt?.() ?? null) : null}
              handCard={Own3DCard ? (card) => <Own3DCard view={session.view(viewer)} card={card} /> : undefined}
              figureInspect={ui.figureInspect ? (id, cosmetics) => ui.figureInspect!(session.view(viewer), id, cosmetics) : undefined}
              hud={ui.Hud3D ? <ui.Hud3D {...boardProps} onMove={(move) => void playMove(table3DSeat ?? (typeof viewer === 'number' ? viewer : undefined), move)} /> : undefined}
              pointers={online && !online.display ? online.pointers : undefined}
              view={session.view(viewer)}
              players={seats.map((_, index) => seatChip(index))}
              legalMoves={table3DMoves}
              hint={shownHint}
              events={eventsRef.current}
              seat={table3DSeat}
              labels={moveLabels3D}
              seatFigures={ui.companionPieces && companionsOn ? seats.map((_, index) => companionSpec(index)) : undefined}
              quiz={{ seat: typeof viewer === 'number' ? viewer : null, activeSeat: current[0] ?? null, seatNames: seats.map((s) => s.name) }}
              // Antworten gehen auch außer der Reihe (#2216).
              onMove={(move) => void playMove(table3DSeat ?? (typeof viewer === 'number' ? viewer : undefined), move)}
            />
          </Suspense>
          </>
        ) : (
        <ui.Board {...boardProps} />
        )}
        </Fill3DContext.Provider>
        {notesOpen && notesSeat !== null && handoverSeat === null && <Notes gameKey={gameKey} seat={notesSeat} owner={noteOwner} onClose={() => setNotesOpen(false)} />}
        {replaying && canReplay(replayData) && (
          <Replay
            game={game}
            data={replayData}
            seatNames={seats.map((seat) => seat.name)}
            startViewer={online ? (online.yourSeat ?? 'spectator') : humans.length === 1 ? (humans[0] as number) : 'spectator'}
            display={online?.display}
            onClose={() => setReplaying(false)}
          />
        )}
        {peek && <Replay game={game} data={peek.data} seatNames={seats.map((seat) => seat.name)} startViewer="spectator" startStep={peek.step} onClose={() => setPeek(null)} />}
        {showHowTo && <HowToOverlay info={info} keys={ui.keys} actions={ui.helpActions} onClose={() => setShowHowTo(false)} />}
        {showCustomCards && cardCatalogChecksum && (
          <CustomCardsOverlay
            checksum={cardCatalogChecksum}
            catalog={customCatalog}
            customCards={cardSetView?.customCards}
            customMods={cardSetView?.customMods}
            customCardSet={cardSetView?.customCardSet}
            onClose={() => setShowCustomCards(false)}
          />
        )}
        {result && !ceremonyClosed && (
          <Ceremony
            result={ownCeremony?.result ?? result}
            title={status}
            reason={reasonText}
            seats={ownCeremony ? ownCeremony.entries.map((entry, index) => ({ seat: index, name: entry.name, avatar: null, symbol: entry.symbol, score: entry.score, you: false })) : seats.map((seat, index) => {
              const id = seatIdentityFor(index);
              return {
                seat: index,
                name: seat.name,
                avatar: id.avatar,
                own: ownSeatPicture(index) !== undefined,
                figure: online?.figures?.[index],
                symbol: <ui.SeatSymbol seat={index} seats={seats.length} />,
                score: ui.seatScore?.(publicView, index) ?? null,
                you: online ? index === online.yourSeat : seat.kind === 'human',
              };
            })}
            actions={resultActions}
            trophyNote={trophyLaid}
            rewardNote={rewardNote}
            bakeNote={bakeNote}
            extra={sheet.note || seriesBoard || resultNotes.length > 0 ? (
              <>
                {resultNotes.map((line) => (
                  <p key={line} className="text-sm" role="status">
                    {line}
                  </p>
                ))}
                {sheet.note && <p className="text-sm font-medium" role="status">{sheet.note}</p>}
                {seriesBoard}
              </>
            ) : null}
            onClose={() => setCeremonyClosed(true)}
          />
        )}
        {handoverSeat !== null ? (
          <div className="absolute inset-0 z-40 grid place-items-center bg-bg px-6 text-center">
            <div className="space-y-3">
              <p className="text-4xl" aria-hidden="true">
                🤫
              </p>
              <span className="bub-handover-picture" aria-hidden="true">
                <Avatar value={seatIdentityFor(handoverSeat).avatar} own={ownSeatPicture(handoverSeat) !== undefined} large />
              </span>
              <p className="text-xl font-semibold">{t('play.handover', { name: seats[handoverSeat]?.name ?? '' })}</p>
              <p className="text-muted">{t('play.handoverHint')}</p>
              <Button
                variant="primary"
                data-bub-autofocus="handover"
                onClick={() => {
                  setRevealedFor(handoverSeat);
                  session.resume();
                }}
              >
                {t('play.handoverReveal', { name: seats[handoverSeat]?.name ?? '' })}
              </Button>
              {leave && (
                <div>
                  <Button variant="ghost" onClick={leave.onLeave}>
                    ‹ {leave.label}
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : session.paused && !result && !chatter?.table?.dealPending && (
          online && !leadState ? (
            <div className="absolute inset-0 z-40 grid place-items-center bg-bg/80 px-6 text-center text-xl font-semibold backdrop-blur-sm" role="status">
              ⏸ {t('play.leadPaused')}
              {leave && (
                <Button variant="ghost" className="absolute left-2 top-2" onClick={leave.onLeave}>
                  ‹ {leave.label}
                </Button>
              )}
            </div>
          ) : (
          <>
          {leave && (
            <Button variant="ghost" className="absolute left-2 top-2 z-[41]" onClick={leave.onLeave}>
              ‹ {leave.label}
            </Button>
          )}
          <button type="button" className="absolute inset-0 z-40 grid place-items-center bg-bg/80 text-xl font-semibold backdrop-blur-sm" onClick={() => session.resume()}>
            ▶ {t('play.resume')}
          </button>
          </>
          )
        )}
        {shareOpen && sheet.link && (
          <LinkDialog title={t('sheet.share')} link={sheet.link} onClose={() => setShareOpen(false)}>
            <p className="kns-game-meta">{t('sheet.shareHint')}</p>
          </LinkDialog>
        )}
        {leadOpen && leadState && <LeadDialog session={session} seatNames={seats.map((seat) => seat.name)} onClose={() => setLeadOpen(false)} />}
        {reviewOpen && review.length > 0 && <ReviewDialog items={review} onClose={() => setReviewOpen(false)} />}
      </main>
      {comfort.visible && <AutoMovesBar state={comfort} />}
      {confirmOn && !result && (
        <ConfirmBar
          text={pendingText}
          covered={systemOpen || showHowTo || sideOpen}
          onCancel={confirm.clear}
          onConfirm={() => {
            const waiting = confirm.pending;
            if (!waiting) return;
            confirm.clear();
            sendMove(waiting.seat, waiting.move);
          }}
        />
      )}
      </FocusZone>
    </div>
    </GameMenuProvider>
    </CardInspectProvider>
  );
}

function loadHapticsPref(): boolean {
  try {
    const raw = localStorage.getItem('brett-und-blatt:eingabe');
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { haptics?: boolean };
    return parsed.haptics !== false;
  } catch {
    return true;
  }
}

function PlayMoveCarousel({
  game,
  view,
  legalMoves,
  onMove,
}: {
  game: LoadedGame;
  view: unknown;
  legalMoves: readonly unknown[];
  onMove: (move: unknown) => void;
}) {
  const settings = useInputSettings();
  const items = useMemo<MoveCarouselItem[]>(() => {
    if (settings.mode !== 'legalMoves') return [];
    const describe = game.module.describeMove as ((v: unknown, m: unknown) => string) | undefined;
    return legalMoves.slice(0, 120).map((move, idx) => ({
      id: String(idx),
      label: describe ? mathToPlain(describe(view, move)) : `Zug ${idx + 1}`,
    }));
  }, [settings.mode, game.module, view, legalMoves]);

  if (settings.mode !== 'legalMoves' || items.length === 0) return null;

  return (
    <div className="mb-2 flex justify-center">
      <MoveCarouselBar
        items={items}
        onExecuteMove={(id) => {
          const idx = Number(id);
          if (Number.isFinite(idx) && legalMoves[idx] !== undefined) {
            onMove(legalMoves[idx]);
          }
        }}
      />
    </div>
  );
}


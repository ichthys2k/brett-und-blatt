/**
 * Das 2D-Fenster über dem Tisch (#339, #349). Alles, was man ohne Absetzen der Brille braucht:
 * - Lobby: Spiel wählen, Platzzahl, Bots, Platz nehmen, Partie beginnen (Raumleitung);
 * - Partie: Züge, die kein 3D-Brett anbietet, als Liste mit Zugtexten, dazu Aufgeben, Remis,
 *   Zurücknehmen und Schnellnachrichten;
 * - Lobby: Regeln, Regelpaket und Rundenzahl (Raumleitung);
 * - Ende: Ergebnis mit Plätzen, Rundenserie, Nochmal, anderes Spiel (Abstimmung) oder zurück in die Lobby;
 * - Anklopfen und Mitspiel-Anfragen, Gäste der Taverne, Regeln des Spiels, Tisch verlassen;
 * - immer: Tisch höher/tiefer, näher/weiter.
 */
import { baseGameId, isQuizHullId, type AnyGameModule, type TimePresets } from '@brett-und-blatt/engine';
import { loadGameModule } from '../game-module';
import { hasSettings, optionsBlock, settingsSummary } from './lobby-options';
import { roundEndBlock, seriesLines, type AfterState } from './round-end';
import { loadMeta } from './Aushang';
import { REACTION_BAR } from './fan-layout';
import { loadHowTo } from './Aushang';
import { GameShelf } from './GameShelf';
import { bookPages } from '../notices';
import { TIME_NAME, guestBlock, leaveBlock, nextTime, requestBlock, timeText, type GuestControls, type PanelBlock, type PanelBtn as Btn } from './panel-extra';
import { loadTimePresets } from './time-presets';
import { PHRASES, REACTIONS, type ClientMessage, type GameMessage, type LobbySeat, type RoomMessage } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { gameChoicesFor, LEVEL_TEXT, PHRASE_TEXT, gameName, isBoardGame } from '../catalog';
import { TABLE_CENTER } from './Tavern';
import { WOOD_DARK, wrapForWidth } from './text';
import { Button3D, Sign } from './ui3d';
import { knockStore } from '../knock';
import { HEAD_FONT_RATIO, HEAD_PAD, HEAD_PX, LINE_H, ROW_GAP, ROW_STEP, BUTTON_H, headHeight, liftAboveTable, seatPageRange } from './panel-layout';
import { isCardGame } from './cards';
import { QrPlate } from './QrPlate';
import { isCollapsed, isTableTalk, onPanelCommand, onUiStateChange, setCollapsed, setTableTalk } from '../ui-state';
import { onVibrationChange, pulse } from '../haptics';
import { onFanModeChange } from '../hand-fan';
import { onGesturesChange } from '../gestures';
import { onTableLockedChange } from '../table-grab';
import { onVolumeChange } from '../sound';
import { onAudioSettingsChange, speechMode } from '../audio-settings';
import { onSpeechChange, speakQuestion, speechState, stopSpeech } from '../vorleser';
import { spokenQuestionOf } from './spoken-question';
import { settingsBlock, type SettingsTab, type ViewAdjust, type ViewPlacement } from './settings-tabs';
import { knockRows } from './knock-rows';

const PAGE = 6;
// Neben einem 3D-Brett schräg links hinter dem Tisch, dem eigenen Platz zugewandt; ohne Brett
// (Lobby und Spiele ohne 3D-Figuren) mittig über dem Tisch.
const SIDE_POS: [number, number, number] = [TABLE_CENTER[0] - 0.73, 1.22, TABLE_CENTER[2] - 0.62];
const SIDE_ROT: [number, number, number] = [0, Math.atan2(0.73, 0.62 - TABLE_CENTER[2]), 0];
const CENTER_POS: [number, number, number] = [TABLE_CENTER[0], 1.25, TABLE_CENTER[2] - 0.3];
const CENTER_ROT: [number, number, number] = [0, 0, 0];
const WIDTH = 0.72;
/** Breite der Spalte neben dem Fenster. */
const SIDE_WIDTH = 0.2;

type BotLevel = Extract<LobbySeat, { kind: 'bot' }>['level'];

/** Bot-Stufen in der Reihenfolge, in der ein Platz beim Antippen durchgeschaltet wird. */
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];
/** Spiele, bei denen man Remis anbieten kann (Angebot steht nicht in legalMoves). */
const DRAW_GAMES = new Set(['chess', 'checkers']);

/** Sprachchat (#352) für das 2D-Fenster. */
export interface VoiceControls {
  joined: boolean;
  muted: boolean;
  off: 'public' | 'closed' | 'reported' | null;
  /** Selbst gemeldet: stumm, bis die Raumleitung freigibt. */
  mutedByRoom: boolean;
  /** Bin ich die Raumleitung? Nur sie erlaubt den Sprachchat und gibt Gemeldete frei. */
  isHost: boolean;
  error: string | null;
  join: () => void;
  leave: () => void;
  mute: (muted: boolean) => void;
  allow: (allowed: boolean) => void;
  /** Wer gerade mitspricht (ohne mich) – zum Melden. */
  others: { id: string; name: string }[];
  /** Gemeldete, die die Raumleitung freigeben kann. */
  mutedMembers: { id: string; name: string }[];
  report: (member: string) => void;
  release: (member: string) => void;
}

interface PanelProps {
  room: RoomMessage | null;
  game: GameMessage | null;
  you: string | null;
  send: (m: ClientMessage) => void;
  /** Indizes der Züge, die das 3D-Brett schon anbietet. */
  boardMoves: Set<number>;
  onMove: (index: number) => void;
  adjust: ViewAdjust;
  placement?: ViewPlacement;
  voice: VoiceControls;
  /** Nur in der öffentlichen Taverne: ausblenden und melden. */
  guests?: GuestControls | null;
  /** Raum verlassen; in der Brille geht es zurück zur Tafel am Eingang. */
  onLeave: () => void;
  /** Solange der Tisch noch nicht da ist: was gerade passiert (Anklopfen, Verbindung). */
  note?: string | null;
  /** Abstimmung am Rundenende. */
  after?: AfterState | null;
}

type Mode = 'main' | 'phrases' | 'view' | 'voice' | 'guests' | 'leave' | 'rules' | 'games' | 'options' | 'propose';

const SHELF_POS: [number, number, number] = [TABLE_CENTER[0], 1.31, TABLE_CENTER[2] - 0.34];
const SHELF_WIDTH = 1.05;

/** Kurz genug, damit eine Zeile im Kopfschild lesbar bleibt. */
const RULE_CHARS = 42;
const RULE_ROWS = 7;
const QUIZ_RULE = 'Mit Fragen: Vor deinem Zug kommt eine Frage. Nur wer richtig antwortet, zieht.';

/** Kurzanleitung (`howToPlay`) in Seiten; `null`, solange sie lädt. */
function useRules(gameId: string | null, open: boolean): string[][] | null {
  const [loaded, setLoaded] = useState<{ id: string; pages: string[][] } | null>(null);
  useEffect(() => {
    if (!open || !gameId) return;
    let alive = true;
    void loadHowTo(baseGameId(gameId)).then((text) => {
      const all = text ? [...(isQuizHullId(gameId) ? [QUIZ_RULE] : []), ...text] : ['Für dieses Spiel gibt es hier keine Anleitung.'];
      if (alive) setLoaded({ id: gameId, pages: bookPages(all, RULE_CHARS, RULE_ROWS) });
    });
    return () => {
      alive = false;
    };
  }, [gameId, open]);
  return loaded && loaded.id === gameId ? loaded.pages : null;
}

/** Modul des gewählten Spiels in der Lobby (Optionen, Regelpakete, Rundenserie); `null`, solange es lädt. */
function useGameModule(gameId: string | null): AnyGameModule | null {
  const [loaded, setLoaded] = useState<{ id: string; module: AnyGameModule | null } | null>(null);
  useEffect(() => {
    if (!gameId) return;
    let alive = true;
    void loadGameModule(gameId).then((module) => alive && setLoaded({ id: gameId, module }));
    return () => {
      alive = false;
    };
  }, [gameId]);
  return loaded && loaded.id === gameId ? loaded.module : null;
}

/** Spiele, die als „anderes Spiel“ zu so vielen besetzten Plätzen passen (wie die Web-App). */
function useProposable(open: boolean, room: RoomMessage | null, current: string | null): ReturnType<typeof gameChoicesFor> {
  const seatCount = room?.lobby.seats.filter((s) => s.kind === 'bot' || s.memberId !== null).length ?? 0;
  const noOwnTexts = room?.noOwnTexts;
  const [list, setList] = useState<ReturnType<typeof gameChoicesFor>>([]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const choices = gameChoicesFor(noOwnTexts).filter((g) => g.id !== current);
    void Promise.all(choices.map(async (g) => ({ g, meta: await loadMeta(baseGameId(g.id)) }))).then((all) => {
      if (alive) setList(all.filter(({ meta }) => meta && meta.players.min >= 2 && meta.players.min <= seatCount && seatCount <= meta.players.max && !(noOwnTexts && (meta.freeText || meta.hostSeat))).map(({ g }) => g));
    });
    return () => {
      alive = false;
    };
  }, [open, noOwnTexts, seatCount, current]);
  return list;
}

/** Zeitvorgaben des gewählten Spiels für die Raumleitung in der Lobby; `null`, solange sie laden. */
function useTimePresets(room: RoomMessage | null, wanted: boolean): TimePresets | null {
  const gameId = wanted ? (room?.lobby.gameId ?? null) : null;
  const options = room?.lobby.options;
  const key = gameId ? `${gameId} ${JSON.stringify(options)}` : null;
  const [loaded, setLoaded] = useState<{ key: string; presets: TimePresets | null } | null>(null);
  useEffect(() => {
    if (!gameId || !key) return;
    let alive = true;
    void loadTimePresets(gameId, options ?? {}).then((presets) => alive && setLoaded({ key, presets }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return loaded && loaded.key === key ? loaded.presets : null;
}

export function Panel({ room, game, you, send, boardMoves, onMove, adjust, placement, voice, guests = null, onLeave, note = null, after = null }: PanelProps) {
  const [page, setPage] = useState(0);
  const [seatPage, setSeatPage] = useState(0);
  const [mode, setMode] = useState<Mode>('main');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('table');
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmReport, setConfirmReport] = useState<string | null>(null);
  const [guestPage, setGuestPage] = useState(0);
  const [confirmGuest, setConfirmGuest] = useState<string | null>(null);
  const [rulesPage, setRulesPage] = useState(0);
  const [optionPage, setOptionPage] = useState(0);
  // Sekundentakt für die Frist der Abstimmung.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!after) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [after]);
  // Eine neue Partie oder die Lobby schließt das Vorschlagsregal.
  const finished = Boolean(game?.result);
  useEffect(() => {
    if (!finished) setMode((m) => (m === 'propose' ? 'main' : m));
  }, [finished]);
  const [, redraw] = useState(0);
  useEffect(() => onVolumeChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onAudioSettingsChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onSpeechChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onVibrationChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onFanModeChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onGesturesChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onTableLockedChange(() => redraw((n) => n + 1)), []);
  useEffect(() => onUiStateChange(() => redraw((n) => n + 1)), []);
  // Befehle vom Handgelenk-Menü (#388): Seite öffnen, Fenster aufklappen.
  useEffect(
    () =>
      onPanelCommand((command) => {
        setCollapsed(false);
        if (command === 'resign') {
          setMode('main');
          setConfirmResign(true);
        } else setMode(command);
      }),
    [],
  );
  const shownGame = room?.phase === 'lobby' || !game ? (room?.lobby.gameId ?? null) : game.gameId;
  const rules = useRules(shownGame, mode === 'rules');
  const module = useGameModule(room && (room.phase === 'lobby' || !game) ? (room.lobby.gameId ?? null) : null);
  const proposable = useProposable(mode === 'propose', room, game?.gameId ?? null);
  const times = useTimePresets(room, Boolean(room && room.hostId === you && room.phase === 'lobby'));
  const knock = room ? knockRows(room, you, send) : null;
  const knockerId = knock ? room!.knocks![0]!.id : null;
  useEffect(() => {
    if (knockerId) pulse('select');
  }, [knockerId]);
  // Während der Partie rückt das Fenster zur Seite, damit Brett oder Spieltafel frei bleiben (#358); nur beim Kartentisch bleibt es mittig.
  const beside = Boolean(game && !game.result && !isCardGame(game.gameId));
  const position = beside ? SIDE_POS : CENTER_POS;
  const rotation = beside ? SIDE_ROT : CENTER_ROT;
  if (!room)
    return (
      <group position={CENTER_POS} rotation={CENTER_ROT}>
        <Sign lines={[note ?? 'Verbinde …']} position={[0, 0, 0]} width={0.6} height={0.12} overlay />
        <Button3D label="◀ Zurück zum Eingang" position={[0, -0.11, 0]} width={0.4} height={BUTTON_H} overlay onPress={onLeave} />
      </group>
    );

  const host = room.hostId === you;
  const lines: string[] = [];
  const rows: Btn[][] = [];
  const back: Btn = { label: '◀ Zurück', press: () => setMode('main') };
  const add = (block: PanelBlock) => {
    lines.push(...block.lines);
    rows.push(...block.rows);
  };
  // Vorleser: Knopf für die offene Lernfrage, solange „Vorlesen“ an ist.
  const question = game && room.phase !== 'lobby' && speechMode() !== 'off' ? spokenQuestionOf(game) : null;
  const speech = speechState();
  const readAloud: Btn[] = question ? [{ label: speech.speaking ? '⏹ Stopp' : '🔊 Vorlesen', press: () => (speech.speaking ? stopSpeech() : void speakQuestion(question)), active: speech.speaking }] : [];
  // Spalte neben dem Fenster (nur Hauptseite; in der Partie zur Tischmitte hin, in der Lobby links vom QR-Code gegenüber): Regeln, Gäste (nur Taverne), Verlassen. So wird das Fenster nicht höher.
  const side: Btn[] = [
    ...readAloud,
    { label: '📖 Regeln', press: () => (setRulesPage(0), setMode('rules')), disabled: !shownGame },
    // In der Seitenspalte, damit das Fenster der Lobby nicht höher wird.
    ...(room.hostId === you && (room.phase === 'lobby' || !game) && module && hasSettings(module, room.lobby.options, Boolean(room.match)) ? [{ label: '⚙ Optionen', press: () => (setOptionPage(0), setMode('options')) }] : []),
    ...(guests ? [{ label: '👥 Gäste', press: () => (setConfirmGuest(null), setMode('guests')) }] : []),
    { label: '🚪 Verlassen', press: () => setMode('leave') },
  ];

  if (mode === 'leave') {
    add(leaveBlock(onLeave, () => setMode('main')));
  } else if (mode === 'guests' && guests) {
    add(guestBlock(guests, guestPage, confirmGuest, setGuestPage, setConfirmGuest));
    rows.push([back]);
  } else if (mode === 'rules') {
    const pages = rules ?? [['Blättere …']];
    const current = Math.min(rulesPage, pages.length - 1);
    lines.push(`📖 ${gameName(shownGame)}  (${current + 1}/${pages.length})`, ...pages[current]!);
    if (pages.length > 1) {
      rows.push([
        { label: '‹ Seite', press: () => setRulesPage(current - 1), disabled: current === 0 },
        { label: 'Seite ›', press: () => setRulesPage(current + 1), disabled: current >= pages.length - 1 },
      ]);
    }
    rows.push([back]);
  } else if (mode === 'phrases') {
    lines.push('Schnellnachricht an den Tisch');
    for (let i = 0; i < PHRASES.length; i += 2) {
      rows.push(PHRASES.slice(i, i + 2).map((p) => ({ label: PHRASE_TEXT[p] ?? p, press: () => (send({ type: 'say', phrase: p }), setMode('main')) })));
    }
    rows.push([back]);
  } else if (mode === 'voice') {
    lines.push('Sprachchat');
    if (voice.isHost && voice.off !== 'public') {
      rows.push([{ label: voice.off === 'closed' ? 'Sprachchat erlauben' : '✓ Sprachchat erlaubt', press: () => voice.allow(voice.off === 'closed'), active: voice.off !== 'closed' }]);
      for (const m of voice.mutedMembers) rows.push([{ label: `${m.name} freigeben`, press: () => voice.release(m.id) }]);
    }
    if (voice.off) lines.push(voice.off === 'public' ? 'Nur an privaten Tischen.' : voice.off === 'closed' ? 'Die Tischleitung hat ihn nicht eingeschaltet.' : 'Für diese Runde abgeschaltet.');
    else if (voice.mutedByRoom) lines.push('Du wurdest gemeldet und bist stumm,', 'bis die Tischleitung dich freigibt.');
    else if (!voice.joined) {
      if (voice.error) lines.push(voice.error);
      rows.push([{ label: '🎙 Mitsprechen', press: voice.join, active: true }]);
    } else {
      rows.push([
        { label: voice.muted ? '🎙 Mikro an' : '🔇 Stumm', press: () => voice.mute(!voice.muted), active: voice.muted },
        { label: 'Aussteigen', press: voice.leave },
      ]);
      // Tischgespräch (T6): andere Tische nur als Murmeln.
      rows.push([{ label: isTableTalk() ? '🗣 Nur mein Tisch' : '🗣 Ganzer Raum', press: () => setTableTalk(!isTableTalk()), active: isTableTalk() }]);
      // Melden trifft eine Person: erst antippen, dann bestätigen.
      for (const m of voice.others) {
        rows.push([
          confirmReport === m.id
            ? { label: `${m.name} für alle stumm?`, press: () => (voice.report(m.id), setConfirmReport(null)), active: true }
            : { label: `⚠ ${m.name} melden`, press: () => setConfirmReport(m.id) },
        ]);
      }
    }
    rows.push([back]);
  } else if (mode === 'options' && host && module && (room.phase === 'lobby' || !game)) {
    add(optionsBlock(module, room, optionPage, setOptionPage, send));
    rows.push([back]);
  } else if (mode === 'view') {
    add(settingsBlock(settingsTab, setSettingsTab, { adjust, placement }));
    rows.push([back]);
  } else if (room.phase === 'lobby' || !game) {
    const lobby = room.lobby;
    lines.push(`Tisch ${room.code}`);
    if (host) {
      const in3d = gameChoicesFor(room.noOwnTexts).find((g) => g.id === lobby.gameId)?.board;
      rows.push([{ label: lobby.gameId ? `🎲 ${gameName(lobby.gameId)} · ${in3d ? 'in 3D' : 'mit Spieltafel'} · ändern` : '🎲 Spiel wählen', press: () => setMode('games'), active: true }]);
      rows.push([
        { label: '− Platz', press: () => send({ type: 'setSeatCount', count: lobby.seats.length - 1 }) },
        { label: `${lobby.seats.length} Plätze`, press: () => {}, disabled: true },
        { label: '+ Platz', press: () => send({ type: 'setSeatCount', count: lobby.seats.length + 1 }) },
      ]);
    } else lines.push(`Spiel: ${gameName(lobby.gameId)}`);
    lines.push(...settingsSummary(module, room));
    const mine = lobby.seats.findIndex((s) => s.kind === 'human' && s.memberId === you);
    const seatRange = seatPageRange(lobby.seats.length, seatPage);
    lobby.seats.forEach((seat, i) => {
      if (i < seatRange.from || i >= seatRange.to) return;
      const member = seat.kind === 'human' ? room.members.find((m) => m.id === seat.memberId) : undefined;
      const text = seat.kind === 'bot' ? `🤖 Bot ${LEVEL_TEXT[seat.level]}` : member ? `${member.avatar} ${member.name}${member.id === you ? ' (du)' : ''}` : 'frei';
      const row: Btn[] = [{ label: `${i + 1}: ${text}`, press: () => {}, disabled: true }];
      if (seat.kind === 'human' && !seat.memberId && mine < 0) row.push({ label: 'Hinsetzen', press: () => send({ type: 'takeSeat', index: i }), active: true });
      if (host && (seat.kind === 'bot' || !seat.memberId)) {
        // Frei → leicht → mittel → schwer → frei
        const next = seat.kind === 'bot' ? LEVELS[LEVELS.indexOf(seat.level) + 1] : 'easy';
        row.push({ label: seat.kind === 'bot' ? (next ? `Bot ${LEVEL_TEXT[next]}` : 'Freigeben') : 'Bot', press: () => send({ type: 'setSeat', index: i, seat: next ? { bot: next } : 'open' }) });
      }
      if (seat.kind === 'human' && seat.memberId === you) row.push({ label: 'Aufstehen', press: () => send({ type: 'leaveSeat' }) });
      rows.push(row);
    });
    // Viele Plätze: seitenweise zeigen, damit das Fenster nicht unter den Tisch reicht (#364).
    if (seatRange.pages > 1) {
      rows.push([
        { label: '▲ davor', press: () => setSeatPage((seatRange.current - 1 + seatRange.pages) % seatRange.pages) },
        { label: `Plätze ${seatRange.from + 1}–${seatRange.to} von ${lobby.seats.length}`, press: () => {}, disabled: true },
        { label: 'danach ▼', press: () => setSeatPage((seatRange.current + 1) % seatRange.pages) },
      ]);
    }
    if (host) {
      const control = times?.[lobby.time];
      rows.push([
        { label: `⏱ ${TIME_NAME[lobby.time]}${control ? ` · ${timeText(control)}` : ''}`, press: () => send({ type: 'setTime', time: nextTime(lobby.time) }), disabled: !lobby.gameId },
        { label: 'Partie beginnen', press: () => send({ type: 'start' }), active: true, disabled: !lobby.gameId },
      ]);
    } else lines.push(`Zeit: ${TIME_NAME[lobby.time]}`, 'Die Tischleitung beginnt die Partie.');
    rows.push([
      { label: '💬 Nachricht', press: () => setMode('phrases') },
      { label: voice.joined ? (voice.muted ? '🔇 Sprache' : '🎙 Sprache') : '🎙 Sprache', press: () => setMode('voice'), active: voice.joined && !voice.muted },
      { label: '↕ Tisch', press: () => setMode('view') },
    ]);
  } else if (game.result) {
    add(roundEndBlock({ room, game, you, after, now, send, onChooseGame: () => setMode(after ? 'propose' : 'games'), gameName }));
    rows.push([
      { label: '💬 Nachricht', press: () => setMode('phrases') },
      { label: voice.joined ? (voice.muted ? '🔇 Sprache' : '🎙 Sprache') : '🎙 Sprache', press: () => setMode('voice'), active: voice.joined && !voice.muted },
      { label: '↕ Tisch', press: () => setMode('view') },
    ]);
  } else {
    const me = game.yourSeat;
    const myTurn = me !== null && game.current.includes(me);
    lines.push(`${gameName(game.gameId)} · ${myTurn ? 'Du bist am Zug' : `Am Zug: ${game.current.map((s) => game.seats[s]?.name ?? s + 1).join(', ')}`}`);
    lines.push(...seriesLines(game));
    // Bitte ums Zurücknehmen: abstimmen, wenn man gefragt ist.
    const tb = game.takeBack;
    if (tb?.status === 'pending' && me !== null) {
      if (tb.waiting.includes(me)) {
        lines.push(`${game.seats[tb.seat]?.name ?? 'Jemand'} möchte zurücknehmen.`);
        rows.push([
          { label: 'Erlauben', press: () => send({ type: 'answerTakeBack', accept: true }), active: true },
          { label: 'Ablehnen', press: () => send({ type: 'answerTakeBack', accept: false }) },
        ]);
      } else if (tb.seat === me) lines.push('Warte auf die Zustimmung der anderen …');
    }
    const listed = game.legalMoves.map((_, i) => i).filter((i) => !boardMoves.has(i));
    if (listed.length === 0 && isBoardGame(game.gameId) && myTurn) lines.push('Zeig auf ein leuchtendes Ziel auf dem Brett.');
    if (isCardGame(game.gameId) && myTurn && listed.length < game.legalMoves.length) lines.push('Leuchtende Karten und Stapel kannst du antippen.');
    const pages = Math.max(1, Math.ceil(listed.length / PAGE));
    const current = Math.min(page, pages - 1);
    for (const i of listed.slice(current * PAGE, current * PAGE + PAGE)) {
      rows.push([{ label: game.moveLabels?.[i] ?? JSON.stringify(game.legalMoves[i]).slice(0, 40), press: () => onMove(i) }]);
    }
    if (pages > 1) {
      rows.push([
        { label: `◀ Seite ${current + 1}/${pages}`, press: () => setPage((current - 1 + pages) % pages) },
        { label: 'Weiter ▶', press: () => setPage((current + 1) % pages) },
      ]);
    }
    const controls: Btn[] = [];
    if (game.canResign) {
      controls.push(confirmResign ? { label: 'Wirklich aufgeben?', press: () => (send({ type: 'resign' }), setConfirmResign(false)), active: true } : { label: 'Aufgeben', press: () => setConfirmResign(true) });
    }
    if (DRAW_GAMES.has(game.gameId) && myTurn) controls.push({ label: 'Remis anbieten', press: () => send({ type: 'move', version: game.version, move: { type: 'offerDraw' } }) });
    if (game.canTakeBack) controls.push({ label: 'Zurücknehmen?', press: () => send({ type: 'takeBack' }) });
    if (controls.length) rows.push(controls);
    rows.push([
      { label: '💬 Nachricht', press: () => setMode('phrases') },
      { label: voice.joined ? (voice.muted ? '🔇 Sprache' : '🎙 Sprache') : '🎙 Sprache', press: () => setMode('voice'), active: voice.joined && !voice.muted },
      { label: '↕ Tisch', press: () => setMode('view') },
    ]);
  }

  if (mode === 'propose' && game?.result && after) {
    const close = () => setMode('main');
    return <GameShelf games={proposable} current={null} position={SHELF_POS} width={SHELF_WIDTH} onClose={close} onPick={(gameId) => (send({ type: 'afterPropose', gameId }), close())} />;
  }

  // Das Spielregal ersetzt das Fenster; erst die Wahl schickt `setGame`.
  if (mode === 'games' && host && (room.phase === 'lobby' || !game)) {
    const close = () => setMode('main');
    return (
      <>
        <GameShelf games={gameChoicesFor(room.noOwnTexts)} current={room.lobby.gameId} position={SHELF_POS} width={SHELF_WIDTH} onClose={close} onPick={(gameId) => (send({ type: 'setGame', gameId }), close())} />
        {/* Anklopfende auch hier oben. */}
        {knock?.buttons.map((b, i) => (
          <Button3D key={b.label} label={i === 0 ? `${knock.line} – ${b.label}` : b.label} position={[SHELF_POS[0] + (i === 0 ? -0.16 : 0.34), SHELF_POS[1] + 0.46, SHELF_POS[2]]} width={i === 0 ? 0.64 : 0.3} height={BUTTON_H} overlay onPress={b.press} />
        ))}
      </>
    );
  }

  const main = mode === 'main' || mode === 'games' || mode === 'propose' || (mode === 'options' && !(host && module)) || (mode === 'guests' && !guests);

  // In der Partie lässt sich das Fenster zu einer schmalen Zeile einklappen (#388); Uhr und „am Zug“ bleiben sichtbar.
  const playing = Boolean(game && !game.result && room.phase !== 'lobby');
  if (playing && mode === 'main') {
    if (isCollapsed()) {
      lines.splice(1);
      rows.length = 0;
      rows.push([...readAloud, { label: '▸ Menü aufklappen', press: () => setCollapsed(false) }]);
    } else rows.push([{ label: '▴ Einklappen', press: () => setCollapsed(true) }]);
  }
  const column = main && !(playing && isCollapsed()) ? side : [];
  // Anfragen stehen oben, auch im eingeklappten Fenster.
  if (main) {
    const requests = requestBlock(room, room.phase === 'lobby' ? null : game, you, send);
    lines.splice(1, 0, ...requests.lines);
    rows.unshift(...requests.rows);
  }

  if (question && speech.note) lines.push(speech.note);

  // Anklopfende (#2467): auf jeder Seite und auch eingeklappt ganz oben, mit kurzer Vibration je neuer Person.
  if (knock) {
    lines.push(knock.line);
    rows.unshift(knock.buttons);
  }

  // Lange Zeilen umbrechen; das Kopfschild wächst mit der Zeilenzahl.
  const headFont = Math.round(((HEAD_PX * LINE_H) / WIDTH) * HEAD_FONT_RATIO);
  const head = wrapForWidth(lines, HEAD_PX, headFont);
  const height = headHeight(head.length);
  // Reicht das Fenster nach unten bis unter die Tischplatte, rückt es als Ganzes nach oben (#364).
  const lift = liftAboveTable(position[1], head.length, Math.max(rows.length, column.length), TABLE_CENTER[1]);
  return (
    <group position={[position[0], position[1] + lift, position[2]]} rotation={rotation}>
      <Sign lines={head} position={[0, 0, 0]} width={WIDTH} height={height} pixelsW={HEAD_PX} font={headFont} background={WOOD_DARK} overlay />
      {/* QR-Code zum Beitreten für Handy-Spieler im selben Raum (#394) */}
      {mode === 'main' && (room.phase === 'lobby' || !game) && <QrPlate code={room.code} invite={room.invite} position={[WIDTH / 2 + 0.13, 0, 0]} />}
      {column.map((b, r) => (
        <Button3D key={b.label} label={b.label} position={[(beside ? 1 : -1) * (WIDTH / 2 + SIDE_WIDTH / 2 + 0.01), -height / 2 - ROW_GAP - r * ROW_STEP, 0]} width={SIDE_WIDTH} height={BUTTON_H} overlay onPress={b.press} disabled={b.disabled} />
      ))}
      {rows.map((row, r) => {
        const gap = 0.01;
        const w = (WIDTH - HEAD_PAD - gap * (row.length - 1)) / row.length;
        return row.map((b, k) => (
          <Button3D
            key={`${r}-${k}-${b.label}`}
            label={b.label}
            position={[-(WIDTH - HEAD_PAD) / 2 + w / 2 + k * (w + gap), -height / 2 - ROW_GAP - r * ROW_STEP, 0]}
            width={w}
            height={BUTTON_H}
            overlay
            onPress={b.press}
            active={b.active}
            disabled={b.disabled}
          />
        ));
      })}
    </group>
  );
}

/** Emoji-Reaktionen an der eigenen Tischkante. */
export function ReactionBar({ send }: { send: (m: ClientMessage) => void }) {
  const choices = REACTIONS.slice(0, 6);
  return (
    <group position={[TABLE_CENTER[0], TABLE_CENTER[1] + REACTION_BAR.y, TABLE_CENTER[2] + REACTION_BAR.z]} rotation={[-REACTION_BAR.tilt, 0, 0]}>
      {choices.map((emoji, i) => (
        <Button3D key={emoji} label={emoji} position={[(i - (choices.length - 1) / 2) * 0.055, 0, 0]} width={REACTION_BAR.height} height={REACTION_BAR.height} onPress={() => send({ type: 'react', emoji })} />
      ))}
    </group>
  );
}

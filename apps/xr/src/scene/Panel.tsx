/**
 * Das 2D-Fenster über dem Tisch (#339, #349). Alles, was man ohne Absetzen der Brille braucht:
 * - Lobby: Spiel wählen, Platzzahl, Bots, Platz nehmen, Partie beginnen (Raumleitung);
 * - Partie: Züge, die kein 3D-Brett anbietet, als Liste mit Zugtexten, dazu Aufgeben, Remis,
 *   Zurücknehmen und Schnellnachrichten;
 * - Ende: Nochmal oder zurück in die Lobby;
 * - Anklopfen und Mitspiel-Anfragen, Gäste der Taverne, Regeln des Spiels, Tisch verlassen;
 * - immer: Tisch höher/tiefer, näher/weiter.
 */
import { baseGameId, isQuizHullId, type TimePresets } from '@brett-und-blatt/engine';
import { REACTION_BAR } from './fan-layout';
import { loadHowTo } from './Aushang';
import { bookPages } from '../notices';
import { TIME_NAME, guestBlock, leaveBlock, nextTime, requestBlock, timeText, type GuestControls, type PanelBlock, type PanelBtn as Btn } from './panel-extra';
import { loadTimePresets } from './time-presets';
import { PHRASES, REACTIONS, type ClientMessage, type GameMessage, type LobbySeat, type RoomMessage } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { GAME_CHOICES, gameChoicesFor, LEVEL_TEXT, PHRASE_TEXT, gameName, isBoardGame } from '../catalog';
import { TABLE_CENTER } from './Tavern';
import { WOOD_DARK, wrapForWidth } from './text';
import { Button3D, Sign } from './ui3d';
import { knockStore } from '../knock';
import { HEAD_FONT_RATIO, HEAD_PAD, HEAD_PX, LINE_H, ROW_GAP, ROW_STEP, BUTTON_H, headHeight, liftAboveTable, seatPageRange } from './panel-layout';
import { isCardGame } from './cards';
import { onVibrationChange, pulse, setVibration, vibrationEnabled } from '../haptics';
import { fanMode, onFanModeChange, setFanMode } from '../hand-fan';
import { gesturesEnabled, onGesturesChange, setGesturesEnabled } from '../gestures';
import { onTableLockedChange, setTableLocked, tableLocked } from '../table-grab';
import { QrPlate } from './QrPlate';
import { getHandedness, getPosture, isCollapsed, getMoveMode, getTurnMode, goHome, isAmbienceOn, isAutoTidy, isTableTalk, isPerfShown, isVignetteOn, isWristMenuOn, onPanelCommand, onUiStateChange, setCollapsed, setHandedness, setAmbience, setAutoTidy, setMoveMode, setPerfShown, setPosture, setTableTalk, setTurnMode, setVignette, setWristMenu } from '../ui-state';
import { getVolume, onVolumeChange, setVolume } from '../sound';
import { toyStore } from '../toys';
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

/** Mixed Reality (#370): Tisch auf eine Fläche legen und verkleinern; nur in einer Mixed-Reality-Sitzung vorhanden. */
export interface ViewPlacement {
  placing: boolean;
  placed: boolean;
  percent: number;
  start: () => void;
  cancel: () => void;
  release: () => void;
  bigger: () => void;
  smaller: () => void;
}

export interface ViewAdjust {
  up: () => void;
  down: () => void;
  closer: () => void;
  farther: () => void;
  reset: () => void;
  turnLeft: () => void;
  turnRight: () => void;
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
  /** Raum verlassen (beendet auch die VR-Sitzung). */
  onLeave: () => void;
}

type Mode = 'main' | 'phrases' | 'view' | 'voice' | 'guests' | 'leave' | 'rules';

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

export function Panel({ room, game, you, send, boardMoves, onMove, adjust, placement, voice, guests = null, onLeave }: PanelProps) {
  const [page, setPage] = useState(0);
  const [seatPage, setSeatPage] = useState(0);
  const [mode, setMode] = useState<Mode>('main');
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmReport, setConfirmReport] = useState<string | null>(null);
  const [guestPage, setGuestPage] = useState(0);
  const [confirmGuest, setConfirmGuest] = useState<string | null>(null);
  const [rulesPage, setRulesPage] = useState(0);
  const [, redraw] = useState(0);
  useEffect(() => onVolumeChange(() => redraw((n) => n + 1)), []);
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
  if (!room) return <Sign lines={['Verbinde …']} position={CENTER_POS} rotation={CENTER_ROT} width={0.5} height={0.08} />;

  const host = room.hostId === you;
  const lines: string[] = [];
  const rows: Btn[][] = [];
  const back: Btn = { label: '◀ Zurück', press: () => setMode('main') };
  const add = (block: PanelBlock) => {
    lines.push(...block.lines);
    rows.push(...block.rows);
  };
  // Spalte neben dem Fenster (nur Hauptseite; in der Partie zur Tischmitte hin, in der Lobby links vom QR-Code gegenüber): Regeln, Gäste (nur Taverne), Verlassen. So wird das Fenster nicht höher.
  const side: Btn[] = [
    { label: '📖 Regeln', press: () => (setRulesPage(0), setMode('rules')), disabled: !shownGame },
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
  } else if (mode === 'view') {
    lines.push('Tisch einstellen');
    rows.push([
      { label: 'Tisch höher ▲', press: adjust.up },
      { label: 'Tisch tiefer ▼', press: adjust.down },
    ]);
    rows.push([
      { label: '↺ Tisch drehen', press: adjust.turnLeft },
      { label: 'Tisch drehen ↻', press: adjust.turnRight },
    ]);
    rows.push([
      { label: 'Tisch näher', press: adjust.closer },
      { label: 'Tisch weiter weg', press: adjust.farther },
    ]);
    rows.push([
      { label: tableLocked() ? '🔒 Tisch fest' : '✋ Tisch greifbar', press: () => setTableLocked(!tableLocked()), active: !tableLocked() },
      { label: 'Zurücksetzen', press: adjust.reset },
    ]);
    if (placement) {
      if (placement.placing) lines.push('Blick auf eine Fläche, Abzug oder Tippen legt den Tisch ab.');
      rows.push([
        placement.placing ? { label: 'Abbrechen', press: placement.cancel } : { label: 'Auf Fläche legen', press: placement.start, active: placement.placed },
        { label: 'Schweben', press: placement.release, disabled: !placement.placed },
      ]);
      rows.push([
        { label: 'Tisch kleiner', press: placement.smaller },
        { label: `Größe ${placement.percent} %`, press: () => {}, disabled: true },
        { label: 'Tisch größer', press: placement.bigger },
      ]);
    }
    const volume = getVolume();
    rows.push([
      { label: '🔈 leiser', press: () => setVolume(volume - 0.1) },
      { label: volume > 0 ? `Ton ${Math.round(volume * 100)} %` : 'Ton aus', press: () => setVolume(volume > 0 ? 0 : 0.7), active: volume > 0 },
      { label: '🔊 lauter', press: () => setVolume(volume + 0.1) },
    ]);
    rows.push([
      { label: vibrationEnabled() ? '📳 Vibration an' : 'Vibration aus', press: () => setVibration(!vibrationEnabled()), active: vibrationEnabled() },
      { label: isPerfShown() ? '📊 Leistung an' : 'Leistung aus', press: () => setPerfShown(!isPerfShown()), active: isPerfShown() },
      { label: isAmbienceOn() ? '🔥 Raumklang an' : 'Raumklang aus', press: () => setAmbience(!isAmbienceOn()), active: isAmbienceOn() },
    ]);
    rows.push([
      { label: getHandedness() === 'right' ? '🤚 Rechtshänder' : '🤚 Linkshänder', press: () => setHandedness(getHandedness() === 'right' ? 'left' : 'right') },
      { label: getPosture() === 'sitting' ? '🪑 Sitzen' : '🧍 Stehen', press: () => setPosture(getPosture() === 'sitting' ? 'standing' : 'sitting') },
      { label: '↩ zum Platz', press: () => goHome() },
    ]);
    // Umwerfen und Aufräumen (T7, #914)
    rows.push([
      { label: '👊 Hauen', press: () => knockStore.bump() },
      { label: '🧹 Aufräumen', press: () => { knockStore.tidy(); toyStore.tidy(); } },
      { label: isAutoTidy() ? '🧹 von selbst' : 'nur per Knopf', press: () => setAutoTidy(!isAutoTidy()), active: isAutoTidy() },
    ]);
    // Bewegen (T2, #909): Teleport oder stufenlos, Drehen in Schritten oder stufenlos, Vignette, zurück zum Platz.
    rows.push([
      { label: getMoveMode() === 'teleport' ? '🚶 Teleport' : '🚶 Stufenlos', press: () => setMoveMode(getMoveMode() === 'teleport' ? 'smooth' : 'teleport') },
      { label: getTurnMode() === 'snap' ? '↻ in Schritten' : '↻ stufenlos', press: () => setTurnMode(getTurnMode() === 'snap' ? 'smooth' : 'snap') },
      { label: isVignetteOn() ? '◐ Vignette' : 'ohne Vignette', press: () => setVignette(!isVignetteOn()), active: isVignetteOn() },
    ]);
    rows.push([
      { label: gesturesEnabled() ? '👍 Gesten an' : 'Gesten aus', press: () => setGesturesEnabled(!gesturesEnabled()), active: gesturesEnabled() },
      { label: isWristMenuOn() ? '⌚ Handgelenk-Menü an' : 'Handgelenk-Menü aus', press: () => setWristMenu(!isWristMenuOn()), active: isWristMenuOn() },
      { label: fanMode() === 'hand' ? '🃏 Fächer an der Hand' : '🃏 Fächer am Tisch', press: () => setFanMode(fanMode() === 'hand' ? 'table' : 'hand'), active: fanMode() === 'hand' },
    ]);
    lines.push('Neu ausrichten: Meta-Taste gedrückt halten.');
    rows.push([back]);
  } else if (room.phase === 'lobby' || !game) {
    const lobby = room.lobby;
    lines.push(`Tisch ${room.code}`);
    if (host) {
      const choices = gameChoicesFor(room.noOwnTexts);
      const index = Math.max(0, choices.findIndex((g) => g.id === lobby.gameId));
      const step = (d: number) => send({ type: 'setGame', gameId: choices[(index + d + choices.length) % choices.length]!.id });
      rows.push([
        { label: '◀', press: () => step(-1) },
        { label: lobby.gameId ? gameName(lobby.gameId) : 'Spiel wählen', press: () => step(lobby.gameId ? 1 : 0), active: true },
        { label: '▶', press: () => step(1) },
      ]);
      // Über 50 Spiele: in Zehnerschritten blättern (#358).
      rows.push([
        { label: '⏪ 10 zurück', press: () => step(-10) },
        { label: GAME_CHOICES.find((g) => g.id === lobby.gameId)?.board ? 'in 3D' : 'mit Spieltafel', press: () => {}, disabled: true },
        { label: '10 vor ⏩', press: () => step(10) },
      ]);
      rows.push([
        { label: '− Platz', press: () => send({ type: 'setSeatCount', count: lobby.seats.length - 1 }) },
        { label: `${lobby.seats.length} Plätze`, press: () => {}, disabled: true },
        { label: '+ Platz', press: () => send({ type: 'setSeatCount', count: lobby.seats.length + 1 }) },
      ]);
    } else lines.push(`Spiel: ${gameName(lobby.gameId)}`);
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
    const r = game.result;
    const me = game.yourSeat ?? -1;
    lines.push(r.kind === 'win' ? (r.winners.includes(me) ? 'Gewonnen! 🎉' : `Es gewinnt ${r.winners.map((w) => game.seats[w]?.name ?? `Platz ${w + 1}`).join(' und ')}`) : r.kind === 'draw' ? 'Unentschieden' : 'Niemand gewinnt');
    rows.push([{ label: 'Nochmal', press: () => send({ type: 'afterVote', choice: 'again' }), active: true }, ...(host ? [{ label: 'Zur Lobby', press: () => send({ type: 'toLobby' }) }] : [])]);
    rows.push([
      { label: '💬 Nachricht', press: () => setMode('phrases') },
      { label: voice.joined ? (voice.muted ? '🔇 Sprache' : '🎙 Sprache') : '🎙 Sprache', press: () => setMode('voice'), active: voice.joined && !voice.muted },
      { label: '↕ Tisch', press: () => setMode('view') },
    ]);
  } else {
    const me = game.yourSeat;
    const myTurn = me !== null && game.current.includes(me);
    lines.push(`${gameName(game.gameId)} · ${myTurn ? 'Du bist am Zug' : `Am Zug: ${game.current.map((s) => game.seats[s]?.name ?? s + 1).join(', ')}`}`);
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

  const main = mode === 'main' || (mode === 'guests' && !guests);

  // In der Partie lässt sich das Fenster zu einer schmalen Zeile einklappen (#388); Uhr und „am Zug“ bleiben sichtbar.
  const playing = Boolean(game && !game.result && room.phase !== 'lobby');
  if (playing && mode === 'main') {
    if (isCollapsed()) {
      lines.splice(1);
      rows.length = 0;
      rows.push([{ label: '▸ Menü aufklappen', press: () => setCollapsed(false) }]);
    } else rows.push([{ label: '▴ Einklappen', press: () => setCollapsed(true) }]);
  }
  const column = main && !(playing && isCollapsed()) ? side : [];
  // Anfragen stehen oben, auch im eingeklappten Fenster.
  if (main) {
    const requests = requestBlock(room, room.phase === 'lobby' ? null : game, you, send);
    lines.splice(1, 0, ...requests.lines);
    rows.unshift(...requests.rows);
  }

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

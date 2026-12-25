import type { OptionSpec, Options } from '@brett-und-blatt/engine';
import { BEST_THIRD_GROUPS, DISCIPLINES_MAX, DISCIPLINES_MIN, TABLE_SIZE_MAX, TABLE_SIZE_MIN, TEAM_SIZE_CHOICES, isTableGame, isTeamGame, isTournamentGame, parseFieldCount, parsePointRules, parseTournamentSettings, validTeamSize, type ResultKind, type TournamentFormat, type TournamentMode, type TournamentSettings } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { classAct, loadClasses } from './classes';
import { createOfflineTournament } from './offlineTournament';
import { loadOrgs, orgAct } from './orgServer';
import { offerAccountOnOnlineUse, passChanged } from './playerPass';
import { findGame as findGameInfo, games, loadGame } from './registry';
import { navigate, paths } from './router';
import { storage, type Profile } from './storage';
import { createTournament } from './tournament';

/*
 * Assistent „Turnier anlegen“ (#645): Zustand, abgeleitete Werte und das Anlegen. Aus
 * `components/TournamentsPanel.tsx` herausgelöst, damit die klassische Seite und die Konsole
 * (`console/ConsoleTournamentCreate.tsx`) denselben Entwurf nutzen.
 */

export const tournamentGames = games.filter(isTournamentGame).sort((a, b) => a.name.localeCompare(b.name, 'de'));
/** Spiele für Tischrunden: drei und mehr Plätze (Stufe 3 Teil 3). */
export const tableGames = games.filter(isTableGame).sort((a, b) => a.name.localeCompare(b.name, 'de'));
/** Spiele mit zwei festen Teams (Stufe 3 Teil 4): online als Turnier mit Teams. */
export const teamGames = games.filter(isTeamGame).sort((a, b) => a.name.localeCompare(b.name, 'de'));

/** Vorlagen vor Ort: Was gezählt wird, ob Remis geht und wie die Spielstätten heißen. */
export const SPORTS: { name: string; result: ResultKind; draws: boolean; fieldLabel: string }[] = [
  { name: 'Tischkicker', result: 'goals', draws: false, fieldLabel: 'Tisch' },
  { name: 'Fußball', result: 'goals', draws: true, fieldLabel: 'Feld' },
  { name: 'Volleyball', result: 'sets', draws: false, fieldLabel: 'Feld' },
  { name: 'Tischtennis', result: 'sets', draws: false, fieldLabel: 'Platte' },
  { name: 'Badminton', result: 'sets', draws: false, fieldLabel: 'Feld' },
  { name: 'Darts', result: 'winner', draws: false, fieldLabel: 'Board' },
  { name: 'Brettspiel', result: 'winner', draws: true, fieldLabel: 'Tisch' },
];

/** Lässt sich mit diesem Spiel ein Online-Turnier anlegen (Zweikampf, Teams oder Tischrunden)? */
export const canHostTournament = (id: string): boolean => [tournamentGames, teamGames, tableGames].some((list) => list.some((g) => g.id === id));

export type TournamentDraft = ReturnType<typeof useTournamentDraft>;

/** Gruppen („Verein oder Schule“), in denen dieses Gerät Turniere und Serien anlegen darf (#230, #231). */
export function useCreatorGroups(): { code: string; name: string }[] {
  const [groups, setGroups] = useState<{ code: string; name: string }[]>([]);
  useEffect(() => {
    let alive = true;
    const orgs = Promise.all(loadOrgs().map(async (entry) => ({ entry, reply: await orgAct(entry.code, 'view') }))).then((results) => results.filter(({ reply }) => reply.ok && reply.view.status === 'active' && reply.view.me?.capabilities.includes('createTournament')).map(({ entry }) => entry));
    // Eine Klasse, die dieses Gerät leitet, ist ebenfalls eine Gruppe (#232).
    const classes = Promise.all(loadClasses().map(async (entry) => ({ entry, reply: await classAct(entry.code, 'view') }))).then((results) => results.filter(({ reply }) => reply.ok && reply.view.lead).map(({ entry }) => ({ code: entry.code, name: `${entry.name} (Klasse)` })));
    void Promise.all([orgs, classes]).then(([a, b]) => alive && setGroups([...a, ...b]));
    return () => {
      alive = false;
    };
  }, []);
  return groups;
}

/** Entwurf eines neuen Turniers; `active` lädt die Spiel-Optionen erst, wenn der Assistent offen ist. */
/** `presetGame`: Spiel, das schon gewählt ist (Spielseite, „Turnier erstellen“); Spiele nur für Tischrunden wählen die Form „Tischrunden“. */
export function useTournamentDraft(profile: Profile, active: boolean, presetGame?: string) {
  const presetTables = Boolean(presetGame) && !tournamentGames.some((g) => g.id === presetGame) && !teamGames.some((g) => g.id === presetGame) && tableGames.some((g) => g.id === presetGame);
  const presetKnown = Boolean(presetGame) && (presetTables || tournamentGames.some((g) => g.id === presetGame) || teamGames.some((g) => g.id === presetGame));
  /** Assistent: 0 Was (Name, Spiel), 1 Wie (Form, Tempo, Regeln), 2 Wer (Sichtbarkeit). */
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<TournamentMode>('online');
  const [sportPreset, setSportPreset] = useState(SPORTS[0]!.name);
  const [sport, setSport] = useState(SPORTS[0]!.name);
  const [result, setResult] = useState<ResultKind>(SPORTS[0]!.result);
  const [draws, setDraws] = useState(SPORTS[0]!.draws);
  const [fieldLabel, setFieldLabel] = useState(SPORTS[0]!.fieldLabel);
  const [fields, setFields] = useState(2);
  const [groupCount, setGroupCount] = useState(0);
  /** Setzliste (Stufe 4, vor Ort): Die Reihenfolge der Teilnehmerliste ist die Setzung. */
  const [seeded, setSeeded] = useState(false);
  /** Ohne Netz leiten (Stufe 6): Das Turnier liegt nur auf diesem Gerät und wird später mit dem Server abgeglichen. */
  const [offline, setOffline] = useState(false);
  /** Anmeldung mit Freigabe und Check-in (Stufe 5). */
  const [approval, setApproval] = useState(false);
  const [lateJoin, setLateJoin] = useState(false);
  const [checkin, setCheckin] = useState(false);
  /** Beste Dritte (Stufe 4, WM-Form vor Ort). */
  const [bestThirds, setBestThirds] = useState(false);
  /** Liga nach Kalender (Stufe 4): Beginn des ersten Spieltags und Abstand in Tagen. */
  const [leagueDate, setLeagueDate] = useState('');
  const [leagueDays, setLeagueDays] = useState(7);
  /** Last One Standing (Stufe 4): Leben je Teilnehmer. */
  const [lives, setLives] = useState(2);
  const [returnRound, setReturnRound] = useState(false);
  /** Spieleabend (Stufe 3 Teil 2): mehrere Disziplinen, je Spieltag eine. */
  const [multi, setMulti] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [localDisciplines, setLocalDisciplines] = useState('');
  const [wishes, setWishes] = useState(true);
  /** Spieleabend: Jedes Paar wählt sein Spiel selbst (#1644). */
  const [pairChoice, setPairChoice] = useState(false);
  /** Spieleabend: Best of N je Spiel (fehlt = 1). */
  const [bestOfGames, setBestOfGames] = useState<Record<string, number>>({});
  const [spectators, setSpectators] = useState(true);
  /** Gruppe („Verein oder Schule“, #230): nur solche, in denen dieses Gerät Turniere anlegen darf. */
  const groups = useCreatorGroups();
  const [org, setOrg] = useState('');
  const [points, setPoints] = useState({ win: 3, draw: 1, loss: 0 });
  const pointsValid = points.win > points.draw && points.draw >= points.loss;
  const [name, setName] = useState('');
  const [gameId, setGameId] = useState(presetKnown ? presetGame! : (tournamentGames.find((g) => g.id === 'chess')?.id ?? tournamentGames[0]?.id ?? ''));
  const [format, setFormat] = useState<TournamentFormat>(presetTables ? 'tables' : 'world');
  const [time, setTime] = useState<TournamentSettings['time']>('normal');
  /** Tempo: „d7“ = 7 Tage je Phase, „m20“ = Turnierabend mit 20 Minuten je Partie. */
  const [pace, setPace] = useState('d7');
  /** Turnierabend: Gesamtdauer in Minuten, 0 = ohne Zeitgrenze (#1643). */
  const [endMinutes, setEndMinutes] = useState(0);
  const [thirdPlace, setThirdPlace] = useState(false);
  /** Platzierungsspiele für alle Plätze (Stufe 4). */
  const [placements, setPlacements] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [specs, setSpecs] = useState<OptionSpec[]>([]);
  const [options, setOptions] = useState<Options>({});
  const [busy, setBusy] = useState(false);
  /** Tischrunden: Wunschgröße der Tische, Rundenzahl, vor Ort ob wenig Punkte gewinnen. */
  const [tableSize, setTableSize] = useState(4);
  const [rounds, setRounds] = useState(4);
  const [lowWins, setLowWins] = useState(false);
  /** Best of N (Stufe 3 Teil 5): Partien je Begegnung, eigens für die K.-o.-Phase (0 = wie oben). */
  const [bestOf, setBestOf] = useState(1);
  const [bestOfKo, setBestOfKo] = useState(0);
  const tables = format === 'tables';
  // Zufallspartner gibt es nur vor Ort.
  useEffect(() => {
    if (mode !== 'local' && format === 'dyp') setFormat('world');
  }, [mode, format]);
  const gameList = tables ? tableGames : mode === 'local' ? tournamentGames : [...new Set([...tournamentGames, ...teamGames])].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  /** Teams: Spieler je Team beim gewählten Teamspiel (nur online). */
  const [teamSize, setTeamSize] = useState(2);
  const teamGame = mode !== 'local' && !tables && !(format === 'league' && multi) ? teamGames.find((g) => g.id === gameId) : undefined;
  const teamChoices: number[] = teamGame ? TEAM_SIZE_CHOICES.filter((n) => validTeamSize(teamGame, n)) : [];
  // Beim Wechsel der Form ein passendes Spiel wählen.
  useEffect(() => {
    if (gameList.some((g) => g.id === gameId)) return;
    setGameId((gameList.find((g) => g.id === (tables ? 'skat' : 'chess')) ?? gameList[0])?.id ?? '');
    if (sportPreset.startsWith('game:') && !gameList.some((g) => `game:${g.id}` === sportPreset)) pickSport(SPORTS[0]!.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables]);

  // Die Optionen stehen in den Regeln des Spiels, die erst bei Bedarf geladen werden.
  useEffect(() => {
    if (!active || !gameId) return;
    let live = true;
    setSpecs([]);
    setOptions({});
    loadGame(gameId).then(({ module }) => {
      if (live) setSpecs(module.options.filter((spec) => !spec.hidden && !spec.pattern && spec.choices.length > 1));
    });
    return () => {
      live = false;
    };
  }, [active, gameId]);

  const valueOf = (spec: OptionSpec) => options[spec.id] ?? spec.default;
  // Bei Teamspielen mit Bedingung (Kreuzbinokel) legt das Turnier die Option selbst fest.
  const forcedOption = teamGame?.teams?.when?.option;
  const visible = specs.filter((spec) => spec.id !== forcedOption && (!spec.when || Object.entries(spec.when).every(([id, values]) => values.includes(options[id] ?? specs.find((s) => s.id === id)?.default ?? ''))));
  const [error, setError] = useState<string | null>(null);

  const local = mode === 'local';
  /** Freitext-Spiele und getippte Antworten gibt es nur in Turnieren mit Code, nie öffentlich ausgeschrieben. */
  const needsPrivate =
    !local &&
    (format === 'league' && multi ? picked.some((id) => findGameInfo(id)?.freeText) : Boolean(findGameInfo(gameId)?.freeText) || visible.some((spec) => spec.privateOnly && valueOf(spec) !== spec.default));
  const localDisciplineCount = new Set(localDisciplines.split('\n').map((line) => line.trim()).filter(Boolean)).size;
  /** Vor Ort gespieltes Brett-&-Blatt-Spiel (Stufe 3); leer bei einer Sportart. */
  const localGame = sportPreset.startsWith('game:') ? sportPreset.slice(5) : '';
  /** Mögliche Tischgrößen: die Plätze des Spiels, sonst 3 bis 8. */
  const sizeGame = local ? (localGame ? gameList.find((g) => g.id === localGame) : undefined) : gameList.find((g) => g.id === gameId);
  const sizeMin = Math.max(TABLE_SIZE_MIN, sizeGame?.players.min ?? TABLE_SIZE_MIN);
  const sizeMax = Math.min(TABLE_SIZE_MAX, sizeGame?.players.max ?? TABLE_SIZE_MAX);
  const sizeChoices = Array.from({ length: Math.max(0, sizeMax - sizeMin + 1) }, (_, i) => sizeMin + i);
  const size = Math.min(sizeMax, Math.max(sizeMin, tableSize));
  const pickSport = (preset: string) => {
    setSportPreset(preset);
    const game = preset.startsWith('game:') ? gameList.find((g) => g.id === preset.slice(5)) : undefined;
    if (game) {
      setSport(game.name);
      setResult('winner');
      setDraws(true);
      setFieldLabel('Tisch');
      return;
    }
    const found = SPORTS.find((item) => item.name === preset);
    if (!found) return setSport('');
    setSport(found.name);
    setResult(found.result);
    setDraws(found.draws);
    setFieldLabel(found.fieldLabel);
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const chosen = Object.fromEntries(visible.filter((spec) => valueOf(spec) !== spec.default).map((spec) => [spec.id, valueOf(spec)]));
      const series = !tables && !teamGame && (!local || result === 'winner') ? { ...(bestOf > 1 ? { bestOf } : {}), ...(format === 'world' && bestOfKo ? { bestOfKo } : {}) } : {};
      const tableSettings = tables ? { tableSize: size, rounds, ...(local && lowWins ? { lowWins: true } : {}) } : {};
      const common = { name: name.trim(), format, ...(org && !offline ? { org } : {}), ...(format === 'lives' ? { lives } : {}), ...(format === 'dyp' ? { rounds } : {}), ...(checkin ? { checkin: true } : {}), ...(approval && !local ? { approval: true } : {}), ...(lateJoin && (format === 'league' || (format === 'swiss' && !local)) && !teamGame ? { lateJoin: true } : {}), thirdPlace: thirdPlace && (format === 'world' || format === 'knockout'), ...(placements && (format === 'world' || format === 'knockout') ? { placements: true } : {}), ...(format === 'league' && returnRound ? { returnRound: true } : {}), ...(format === 'league' && leagueDate && !Number.isNaN(new Date(leagueDate).getTime()) ? { leagueStart: new Date(leagueDate).getTime(), leagueDays } : {}), ...tableSettings, ...series };
      const many = format === 'league' && multi;
      const gamesBestOf = Object.fromEntries(Object.entries(bestOfGames).filter(([id, n]) => n > 1 && picked.includes(id)));
      const localList = localDisciplines.split('\n').map((line) => line.trim()).filter(Boolean);
      const settings = local
        ? { ...common, gameId: many ? '' : localGame, time: 'normal' as const, days: 1, isPublic: false, mode, sport: many ? t('tournament.multiSport') : sport.trim(), ...(many ? { disciplines: localList } : {}), result, draws, fieldLabel: fieldLabel.trim() || 'Tisch', spectators, fields, points, ...(format === 'world' && groupCount ? { groupCount } : {}), ...(format === 'world' && bestThirds && (BEST_THIRD_GROUPS as readonly number[]).includes(groupCount) ? { bestThirds: true } : {}), ...(seeded && (format === 'knockout' || format === 'double' || format === 'world') ? { seeded: true } : {}) }
        : { ...common, ...(teamGame ? { teamSize: teamChoices.includes(teamSize) ? teamSize : teamChoices[0] } : {}), gameId: many ? picked[0]! : gameId, time, isPublic: isPublic && !needsPrivate, options: many ? {} : chosen, ...(many ? { disciplines: picked, ...(pairChoice ? { pairChoice: true } : { wishes }), ...(Object.keys(gamesBestOf).length > 0 ? { bestOfGames: gamesBestOf } : {}) } : {}), ...(pace.startsWith('m') ? { days: 1, minutes: Number(pace.slice(1)), ...(endMinutes > 0 ? { endMinutes } : {}) } : { days: Number(pace.slice(1)) }) };
      let code: string;
      if (local && offline) {
        // Ohne Netz: derselbe Turnierkern im Browser, geprüft wie auf dem Server.
        const parsed = parseTournamentSettings(settings, (id) => {
          const info = findGameInfo(id);
          return info ? { info, options: [] } : undefined;
        });
        const created = parsed ? createOfflineTournament(parsed, profile, parseFieldCount(settings), parsePointRules(settings)) : null;
        if (!created) throw new Error('offline');
        code = created;
      } else {
        code = await createTournament(settings, profile);
        offerAccountOnOnlineUse();
      }
      storage.rememberTournament({ code, name: name.trim() });
      passChanged();
      navigate(paths.tournament(code));
    } catch {
      setError(t('online.serverError'));
    } finally {
      setBusy(false);
    }
  };

  /** Darf der Assistent vom aktuellen Schritt weiter? (Schritt 1 braucht Namen und Spiel bzw. Sportart.) */
  const canAdvance = !(step === 0 && (!name.trim() || (local ? !sport.trim() : !gameId && !(format === 'league' && multi))));
  /** Darf angelegt werden? Name, Spiel bzw. Sportart, gültige Punkte und beim Spieleabend genug Disziplinen. */
  const canCreate =
    !busy &&
    !!name.trim() &&
    !(format === 'league' && multi ? (local ? localDisciplineCount : picked.length) < DISCIPLINES_MIN || (local && localDisciplineCount > DISCIPLINES_MAX) : false) &&
    !(local ? !sport.trim() || !pointsValid : !gameId);

  /** Was noch fehlt, damit „Weiter“ bzw. „Anlegen“ geht; sonst bliebe der Knopf ohne Erklärung grau. */
  const missing = !name.trim()
    ? t('tournament.missingName')
    : local && !sport.trim()
      ? t('tournament.missingSport')
      : format === 'league' && multi && step > 0 && (local ? localDisciplineCount : picked.length) < DISCIPLINES_MIN
        ? t('tournament.missingDisciplines', { n: DISCIPLINES_MIN })
        : null;

  return {
    canAdvance,
    canCreate,
    missing,
    step,
    setStep,
    mode,
    setMode,
    sportPreset,
    setSportPreset,
    sport,
    setSport,
    result,
    setResult,
    draws,
    setDraws,
    fieldLabel,
    setFieldLabel,
    fields,
    setFields,
    groupCount,
    setGroupCount,
    seeded,
    setSeeded,
    offline,
    setOffline,
    approval,
    lateJoin,
    setLateJoin,
    setApproval,
    checkin,
    setCheckin,
    bestThirds,
    setBestThirds,
    leagueDate,
    setLeagueDate,
    leagueDays,
    setLeagueDays,
    lives,
    setLives,
    returnRound,
    setReturnRound,
    multi,
    setMulti,
    picked,
    setPicked,
    localDisciplines,
    setLocalDisciplines,
    wishes,
    setWishes,
    pairChoice,
    bestOfGames,
    setBestOfGames,
    setPairChoice,
    spectators,
    setSpectators,
    groups,
    org,
    setOrg,
    points,
    setPoints,
    pointsValid,
    name,
    setName,
    gameId,
    setGameId,
    format,
    setFormat,
    time,
    setTime,
    pace,
    setPace,
    endMinutes,
    setEndMinutes,
    thirdPlace,
    setThirdPlace,
    placements,
    setPlacements,
    isPublic,
    needsPrivate,
    setIsPublic,
    specs,
    setSpecs,
    options,
    setOptions,
    busy,
    setBusy,
    tableSize,
    setTableSize,
    rounds,
    setRounds,
    lowWins,
    setLowWins,
    bestOf,
    setBestOf,
    bestOfKo,
    setBestOfKo,
    tables,
    gameList,
    teamSize,
    setTeamSize,
    teamGame,
    teamChoices,
    valueOf,
    forcedOption,
    visible,
    error,
    setError,
    local,
    localDisciplineCount,
    localGame,
    sizeGame,
    sizeMin,
    sizeMax,
    sizeChoices,
    size,
    pickSport,
    create,
  };
}

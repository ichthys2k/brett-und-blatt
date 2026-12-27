import { askConfirm, Icon, KnsBanner, KnsButton, KnsDialog, SpeakButton, speakUiSequence, useInputIntent } from '@brett-und-blatt/ui';
import { baseGameId, dailyDate, isQuizHullId, type BotLevel } from '@brett-und-blatt/engine';
import { useEffect, useRef, useState } from 'react';
import { ConsoleTournamentCreate } from './ConsoleTournamentCreate';
import { ConsoleSetupForm } from './ConsoleSetupForm';
import { t } from '../i18n';
import { controllerGrade } from '../lib/controllerGrade';
import { useFavorites } from '../lib/favorites';
import { supportsOnline } from '../lib/gameCatalog';
import { LEVELS, levelStats, suggest } from '../lib/botRating';
import { loadBook } from '../lib/chronikStore';
import { levelLabel } from '../lib/format';
import { useActiveLook } from '../lib/look';
import { navigate, paths } from '../lib/router';
import { humansMissing, visibleOptionsOf } from '../lib/setupDraftCore';
import { useSetupDraft, type ReadySetupState } from '../lib/useSetupDraft';
import { ConsoleFrame } from './ConsoleFrame';
import { ConsoleFailed, ConsoleLoading } from './ConsoleState';
import { GRADE_BADGE, playerCountText, tileArtUrl } from './GameTile';
import { GameRunning } from './GameRunning';
import { GameShots } from './GameShots';
import { LinkDialog } from './LinkDialog';
import { launchGame } from '../lib/setupDraft';
import { loadClasses, openClassRoom } from '../lib/classes';
import { loadMyClubs, loadOrgs, openOrgRoom } from '../lib/orgServer';
import { roomOptions } from '../lib/roomOptions';
import { createRoom, fetchOpenRooms, GAME_SERVER, onlineErrorKey } from '../lib/online';
import { fittingRoom } from '../lib/quickMatch';
import { storage } from '../lib/storage';
import { chooseStausee, STAUSEE_GAME } from '../lib/stauseeStart';
import { canHostTournament } from '../lib/useTournamentDraft';
import { setPendingRoomGame } from '../lib/pendingRoomGame';
import { sheetBest } from '../lib/sheetStore';
import { dailyTask, startSheet } from '../lib/sheets';
import { germanDate, sheetValue } from '../lib/useSheet';
import { seatSummary } from './setupSummary';
import { useInitialFocus } from './useInitialFocus';

type Panel = 'configure' | 'howto' | null;

/** Bot-Wertung (#144) ist auf „Mein Pass“ abschaltbar. */
function botHintsOn(): boolean {
  try {
    return window.localStorage.getItem('brett-und-blatt:botvorschlag') !== 'aus';
  } catch {
    return true;
  }
}

/** Spielseite der Konsole (#607, K6): Spiel links, große Aktionen rechts; A auf „Spielen“ startet sofort. */
export function ConsoleGame({ gameId, params }: { gameId: string; params?: Record<string, string> }) {
  const state = useSetupDraft(gameId, params);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const configureRef = useRef<HTMLButtonElement>(null);
  const howtoRef = useRef<HTMLButtonElement>(null);
  // `?einrichten=1` (aus dem Lernen-Hub, #794): die Einrichtung gleich offen, damit der vorgemerkte Stapel sichtbar gewählt ist.
  const [panel, setPanel] = useState<Panel>(params?.einrichten === '1' ? 'configure' : null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const tournamentRef = useRef<HTMLButtonElement>(null);
  const groupRef = useRef<HTMLButtonElement>(null);
    const [hintClosed, setHintClosed] = useState(false);
  /** Nach „Von vorn“ den Kursstand neu lesen. */
  const [, setCourseRound] = useState(0);
  // Vereine (#756; vor den frühen returns, sonst ändert sich die Hook-Reihenfolge): ob das Gerät Mitglied ist, weiß nur der Server; die Liste kommt beim Öffnen des Schritts.
  const [clubs, setClubs] = useState<{ code: string; name: string }[] | null>(null);
  useEffect(() => {
    if (!onlineOpen) return;
    let alive = true;
    void loadMyClubs().then((list) => alive && setClubs(list));
    return () => {
      alive = false;
    };
  }, [onlineOpen]);
  const look = useActiveLook();
  const { favorites, toggle } = useFavorites();
  useInitialFocus(ref, `spiel:${gameId}`, Boolean(state.game && state.draft), true);

  const close = () => {
    const trigger = panel === 'configure' ? configureRef.current : howtoRef.current;
    setPanel(null);
    requestAnimationFrame(() => trigger?.focus());
  };
  const open = (next: Panel) => {
    if (panel === next) {
      close();
      return;
    }
    setPanel(next);
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('button:not([disabled]), input, select, summary, a[href], [tabindex="0"]')?.focus());
  };

  // B schließt ein offenes Feld; sonst geht B wie gewohnt zurück.
  useInputIntent((intent) => {
    if (intent === 'cancel' && panel !== null && !linkOpen && !onlineOpen && !tournamentOpen) {
      close();
      return true;
    }
    if (intent === 'secondary') {
      toggle(baseGameId(gameId));
      return true;
    }
    return false;
  }, 5);

  const prompts = [
    { key: 'A', label: t('console.prompt.select') },
    { key: 'B', label: t('console.prompt.back') },
    { key: 'Y', label: t('console.prompt.favorite') },
  ];

  if (state.failed) {
    return (
      <ConsoleFrame tab="play" prompts={prompts}>
        <div className="kns-page kns-state-page">
          <ConsoleFailed onRetry={() => window.location.reload()} />
        </div>
      </ConsoleFrame>
    );
  }
  if (!state.game || !state.draft) {
    return (
      <ConsoleFrame tab="play" prompts={prompts}>
        <div className="kns-page kns-state-page">
          <ConsoleLoading title={t('setup.loading')} />
        </div>
      </ConsoleFrame>
    );
  }

  const { game, draft } = state;
  const { info } = game;
  const crest = tileArtUrl(look, info.id);
  const grade = controllerGrade(info.id);
  const missing = humansMissing(game, draft);
  const favorite = favorites.includes(baseGameId(info.id));
  const summary = seatSummary(draft.seats, (level) => levelLabel(level as BotLevel), {
    duel: (level) => t('console.summary.duel', { level }),
    humans: (n) => (n === 1 ? t('console.summary.human') : t('console.summary.humans', { n })),
    bots: (n, levels) => t('console.summary.bots', { n, levels }),
  });
  // Bot-Wertung (#144): Vorschlag zur Stufe, wenn der Pass genug Partien gegen die stärkste gewählte Stufe hat.
  const botLevels = draft.seats.filter((seat) => seat.kind === 'bot').map((seat) => seat.level);
  const strongest = botLevels.length > 0 ? LEVELS[Math.max(...botLevels.map((level) => LEVELS.indexOf(level)))] : undefined;
  const botHint = !hintClosed && botHintsOn() && strongest ? suggest(levelStats(loadBook(), info.id), strongest, info.players.max === 2) : null;
  // Tagesaufgabe (#2369): zu den gewählten Einstellungen, ohne eigenen Stoff; Bestwerte nur von diesem Gerät.
  const today = dailyDate();
  const daily = info.daily ? dailyTask(game, draft.options, today) : null;
  const best = daily?.key ? sheetBest(daily.key) : null;
  const dailyText = info.daily
    ? [
        t('sheet.dailySub', { date: germanDate(today) }),
        best?.day?.date === today ? t('sheet.dayBest', { score: sheetValue(best.day.best, info.daily.unit) }) : null,
        best ? t('sheet.best', { score: sheetValue(best.best, info.daily.unit) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const startDaily = async () => {
    if (daily && (await startSheet(game, daily.options, daily.seed))) navigate(paths.play);
  };
  // Kurs (#2606): statt „Spielen“ und freier Einrichtung geht es beim nächsten Schritt weiter.
  const course = game.ui.course?.();
  const startStep = async (options: Record<string, string>) => {
    await launchGame(game, { ...draft, options: { ...draft.options, ...options } });
    navigate(paths.play);
  };
  const restartCourse = async () => {
    if (!course?.restart || !(await askConfirm({ title: course.restart.label, text: course.restart.question, action: course.restart.label }))) return;
    course.restart.run();
    setCourseRound((n) => n + 1);
  };
  // Übungslink & QR-Code für Tafel und Arbeitsblatt: genau diese Einstellung, wahlweise mit Direktstart.
  const publicOptions: Record<string, string> = {};
  for (const spec of visibleOptionsOf(game, draft)) {
    const value = draft.options[spec.id] ?? spec.default;
    if (value) publicOptions[spec.id] = value;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  const setupUrl = `${base}${paths.setup(info.id, publicOptions)}`;
  const autostartUrl = `${base}${paths.setup(info.id, { ...publicOptions, autostart: '1' })}`;
  // Online-Partie: neuer Raum, in dem dieses Spiel schon eingestellt ist (die Raumseite übernimmt es als Gastgeber).
  const canOnline = Boolean(GAME_SERVER) && supportsOnline(info);
  // Zuletzt gewählte Einstellungen (samt eigener Tafel oder Lernpaket) sollen im neuen Raum schon stehen.
  const roomContent = (): Record<string, string> => roomOptions(game.module.options, game.ui.prepareOptions ? game.ui.prepareOptions(draft.options) : draft.options, game.module.featureOptions);
  const openRoom = (code: string) => {
    setPendingRoomGame(code, info.id, undefined, undefined, roomContent(), { time: draft.time, invite: true, rounds: draft.rounds });
    navigate(paths.room(code));
  };
  // Ohne Zwischenfrage ein privater Raum: offen für alle und alle Regeln lassen sich in der Lobby noch ändern.
  const createOnline = async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      openRoom(await createRoom({ isPublic: false }));
    } catch (e) {
      setOnlineError(t(onlineErrorKey(e)));
    } finally {
      setOnlineBusy(false);
    }
  };
  // „Mit anderen spielen“: an einen passenden offenen Tisch setzen, sonst einen neuen mit Standard-Einstellung öffnen.
  const playWithOthers = async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      // Ohne Liste (Störung) eröffnet man eben selbst; ein Fehler dabei wird gemeldet.
      const table = fittingRoom(await fetchOpenRooms().catch(() => []), info.id);
      if (table) return navigate(paths.room(table.code));
      const code = await createRoom({ isPublic: true });
      setPendingRoomGame(code, info.id, undefined, undefined, undefined, { invite: true });
      navigate(paths.room(code));
    } catch (e) {
      setOnlineError(t(onlineErrorKey(e)));
    } finally {
      setOnlineBusy(false);
    }
  };
  // Raum nur für eine Klasse: erscheint unter „Offene Räume der Klasse“, nicht in der öffentlichen Liste.
  const createGroupOnline = async (groupCode: string, kind: 'class' | 'club' = 'class') => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const result = await (kind === 'club' ? openOrgRoom(groupCode) : openClassRoom(groupCode));
      if ('error' in result) {
        setOnlineError(result.error);
        return;
      }
      openRoom(result.room);
    } finally {
      setOnlineBusy(false);
    }
  };
  const closeOnline = () => {
    setOnlineOpen(false);
    setOnlineError(null);
    requestAnimationFrame(() => groupRef.current?.focus());
  };
  // Ob es Klassen oder Vereine gibt, sagt die Merkliste des Geräts; ein Raum für sie geht nur beim Eröffnen.
  const hasGroups = loadClasses().length > 0 || loadOrgs().length > 0;
  const classes = onlineOpen ? loadClasses() : [];
  const groupCount = classes.length + (clubs?.length ?? 0);
  // Turnier mit diesem Spiel: derselbe Assistent wie unter „Turniere“, das Spiel ist schon gewählt.
  const profile = storage.loadProfile();
  const canTournament = Boolean(GAME_SERVER) && canHostTournament(info.id);
  const closeTournament = () => {
    setTournamentOpen(false);
    requestAnimationFrame(() => tournamentRef.current?.focus());
  };

  return (
    <ConsoleFrame tab="play" prompts={prompts}>
      <div ref={ref} className="kns-game">
        <section className="kns-game-info">
          <span className="kns-game-art" aria-hidden="true">
            {crest ? <img src={crest} alt="" decoding="async" /> : info.emoji}
          </span>
          <h1 className="kns-title">{info.name}</h1>
          <p className="kns-game-desc">{info.description}</p>
          <p className="kns-game-meta">{playerCountText(info)}</p>
          {grade && (
            <p className="kns-game-meta">
              <span aria-hidden="true">{GRADE_BADGE[grade]} </span>
              {t(`console.grade.${grade}` as Parameters<typeof t>[0])}
            </p>
          )}
          <GameShots gameId={baseGameId(info.id)} name={info.name} />
        </section>

        <div className="kns-actions">
          {course ? (
            <>
              {course.next ? (
                <button type="button" className="kns-action kns-action-primary" data-kns-autofocus data-kns-id="play" onClick={() => void startStep(course.next!)}>
                  <span className="kns-action-label">
                    <Icon name="abspielen" size={22} /> {course.label}
                  </span>
                  <span className="kns-action-sub">{course.sub}</span>
                </button>
              ) : (
                <KnsBanner tone="info">{course.sub}</KnsBanner>
              )}
              {course.more.map((entry) => (
                <button key={entry.label} type="button" className="kns-action" data-kns-id="course-more" onClick={() => void startStep(entry.options)}>
                  <span className="kns-action-label">
                    <Icon name="abspielen" size={22} /> {entry.label}
                  </span>
                </button>
              ))}
              {course.restart && (
                <button type="button" className="kns-action" data-kns-id="course-restart" onClick={() => void restartCourse()}>
                  <span className="kns-action-label">{course.restart.label}</span>
                </button>
              )}
            </>
          ) : (
            <button type="button" className="kns-action kns-action-primary" data-kns-autofocus data-kns-id="play" disabled={missing > 0} onClick={() => void state.start()}>
              <span className="kns-action-label">
                <Icon name="abspielen" size={22} /> {t('console.play')}
              </span>
              <span className="kns-action-sub">
                {summary} · {t('console.time')}: {t(`time.${draft.time}` as Parameters<typeof t>[0])}
              </span>
            </button>
          )}
          {missing > 0 && <p className="kns-game-meta">{t('setup.needHumans', { n: info.minHumans ?? 1 })}</p>}
          {botHint && (
            <KnsBanner
              tone="info"
              onClose={() => setHintClosed(true)}
              action={
                <KnsButton onClick={() => state.update({ seats: draft.seats.map((seat) => (seat.kind === 'bot' ? { ...seat, level: botHint.to } : seat)) })}>
                  {t('botrating.apply', { to: levelLabel(botHint.to) })}
                </KnsButton>
              }
            >
              {t(botHint.kind === 'up' ? 'botrating.up' : 'botrating.down', { p: Math.round(botHint.rate * 100), n: botHint.games, from: levelLabel(botHint.from), to: levelLabel(botHint.to) })}
            </KnsBanner>
          )}

          {/* Spiele mit Leitungsplatz (#2297), mit Freitext und mit eigenem Lernstoff gibt es nur an privaten Tischen. */}
          {canOnline && !info.hostSeat && !info.freeText && !isQuizHullId(info.id) && (
            <button type="button" className="kns-action kns-action-primary" data-kns-id="online-others" disabled={onlineBusy} onClick={() => void playWithOthers()}>
              <span className="kns-action-label">
                <Icon name="globus" size={22} /> {t('console.game.others')}
              </span>
              <span className="kns-action-sub">{t('console.game.othersSub')}</span>
            </button>
          )}

          {info.id === STAUSEE_GAME && (
            <button
              type="button"
              className="kns-action"
              data-kns-id="stausee"
              onClick={() => {
                chooseStausee(true);
                navigate(paths.stausee);
              }}
            >
              <span className="kns-action-label">
                <Icon name="abspielen" size={22} /> In 3D am Stausee Glems
              </span>
              <span className="kns-action-sub">Diese Seite ist die Ansicht in 2D.</span>
            </button>
          )}

          {info.daily && (
            <button type="button" className="kns-action" data-kns-id="daily" onClick={() => void startDaily()}>
              <span className="kns-action-label">
                <Icon name="stern" size={22} /> {t('sheet.daily')}
              </span>
              <span className="kns-action-sub">{dailyText}</span>
            </button>
          )}

          {!course && (
            <>
            <button ref={configureRef} type="button" className="kns-action" data-kns-id="configure" aria-expanded={panel === 'configure'} onClick={() => open('configure')}>
              <span className="kns-action-label">
                <Icon name="zahnrad" size={22} /> {t('console.configure')}
              </span>
            </button>
            {panel === 'configure' && (
              <div ref={panelRef} className="kns-panel">
                <ConsoleSetupForm state={state as ReadySetupState} gameId={gameId} />
              </div>
            )}
            </>
          )}

          {canOnline && (
            <button type="button" className="kns-action" data-kns-id="online" disabled={onlineBusy} onClick={() => void createOnline()}>
              <span className="kns-action-label">
                <Icon name="globus" size={22} /> {t('console.game.online')}
              </span>
              <span className="kns-action-sub">{t('console.game.onlineSub')}</span>
            </button>
          )}

          {canOnline && hasGroups && (
            <button ref={groupRef} type="button" className="kns-action" data-kns-id="online-group" aria-haspopup="dialog" onClick={() => setOnlineOpen(true)}>
              <span className="kns-action-label">
                <Icon name="globus" size={22} /> {t('console.online.group')}
              </span>
            </button>
          )}
          {onlineError && !onlineOpen && <KnsBanner tone="danger">{onlineError}</KnsBanner>}

          {canTournament && (
            <button
              ref={tournamentRef}
              type="button"
              className="kns-action"
              data-kns-id="tournament"
              aria-haspopup={profile ? 'dialog' : undefined}
              onClick={() => (profile ? setTournamentOpen(true) : navigate(paths.tournaments))}
            >
              <span className="kns-action-label">
                <Icon name="pokal" size={22} /> {t('console.game.tournament')}
              </span>
              <span className="kns-action-sub">{t('console.game.tournamentSub', { name: info.name })}</span>
            </button>
          )}

          <GameRunning info={info} />

          {info.ranking && (
            <button type="button" className="kns-action" data-kns-id="rank" onClick={() => navigate(paths.rank)}>
              <span className="kns-action-label">
                <Icon name="pokal" size={22} /> {t('rank.open')}
              </span>
              <span className="kns-action-sub">{t('rank.openHint')}</span>
            </button>
          )}

          {game.ui.lessons?.map((set) => (
            <button key={set.id} type="button" className="kns-action" data-kns-id={`lesson-${set.id}`} onClick={() => navigate(paths.setup(info.id, { einstieg: set.id }))}>
              <span className="kns-action-label">
                <Icon name="buch" size={22} /> {set.title}
              </span>
              <span className="kns-action-sub">{set.hint}</span>
            </button>
          ))}

          <button ref={howtoRef} type="button" className="kns-action" data-kns-id="howto" aria-expanded={panel === 'howto'} onClick={() => open('howto')}>
            <span className="kns-action-label">
              <Icon name="buch" size={22} /> {t('howto.title')}
            </span>
          </button>
          {panel === 'howto' && (
            <div ref={panelRef} className="kns-panel" tabIndex={-1}>
              <SpeakButton speak={() => speakUiSequence([...info.howToPlay], { force: true })} label="Anleitung vorlesen" />
              <ul className="kns-howto">
                {info.howToPlay.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <KnsButton onClick={close}>{t('console.close')}</KnsButton>
            </div>
          )}

          <button type="button" className="kns-action" data-kns-id="link" onClick={() => setLinkOpen(true)}>
            <span className="kns-action-label">
              <Icon name="kette" size={22} /> {t('console.game.link')}
            </span>
          </button>

          <button type="button" className="kns-action" data-kns-id="favorite" aria-pressed={favorite} onClick={() => toggle(baseGameId(info.id))}>
            <span className="kns-action-label">
              <Icon name="stern" size={22} /> {favorite ? t('console.favorite.on') : t('console.favorite.off')}
            </span>
          </button>
        </div>
      </div>
      {onlineOpen && (
        <KnsDialog title={t('console.online.group')} size="s" onClose={closeOnline} actions={<KnsButton onClick={closeOnline}>{t('console.options.cancel')}</KnsButton>}>
          <p className="kns-online-text">{groupCount > 0 ? t('console.online.groupHint') : clubs === null ? t('console.online.groupLoading') : t('console.online.groupNone')}</p>
          <div className="kns-online-choices">
            {classes.map((entry, i) => (
              <KnsButton key={entry.code} size="l" variant={i === 0 ? 'primary' : 'secondary'} disabled={onlineBusy} data-bub-autofocus={i === 0 ? '' : undefined} onClick={() => void createGroupOnline(entry.code)}>
                🎒 {entry.name || entry.code}
              </KnsButton>
            ))}
            {(clubs ?? []).map((entry, i) => (
              <KnsButton key={entry.code} size="l" variant={classes.length === 0 && i === 0 ? 'primary' : 'secondary'} disabled={onlineBusy} data-bub-autofocus={classes.length === 0 && i === 0 ? '' : undefined} onClick={() => void createGroupOnline(entry.code, 'club')}>
                🏛️ {entry.name || entry.code}
              </KnsButton>
            ))}
            {groupCount === 0 && clubs !== null && (
              <KnsButton variant="primary" size="l" data-bub-autofocus="" onClick={() => navigate(paths.classes)}>
                {t('console.online.groupToClasses')}
              </KnsButton>
            )}
          </div>
          {onlineError && <KnsBanner tone="danger">{onlineError}</KnsBanner>}
        </KnsDialog>
      )}
      {tournamentOpen && profile && <ConsoleTournamentCreate profile={profile} presetGame={info.id} onClose={closeTournament} />}
      {linkOpen && (
        <LinkDialog title={t('console.game.link')} link={setupUrl} onClose={() => setLinkOpen(false)}>
          <p className="kns-game-meta">{t('console.game.linkHint')}</p>
          <KnsButton onClick={() => void navigator.clipboard?.writeText(autostartUrl)}>🚀 {t('console.game.autostart')}</KnsButton>
        </LinkDialog>
      )}
    </ConsoleFrame>
  );
}

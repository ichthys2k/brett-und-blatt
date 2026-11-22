import { KnsBanner, KnsButton, KnsDialog, useInputIntent } from '@brett-und-blatt/ui';
import type { BotLevel } from '@brett-und-blatt/engine';
import { useRef, useState } from 'react';
import { ConsoleSetupForm } from './ConsoleSetupForm';
import { t } from '../i18n';
import { controllerGrade } from '../lib/controllerGrade';
import { crestUrl } from '../lib/crest';
import { useFavorites } from '../lib/favorites';
import { LEVELS, levelStats, suggest } from '../lib/botRating';
import { loadBook } from '../lib/chronikStore';
import { levelLabel } from '../lib/format';
import { useGameScene } from '../lib/gameScene';
import { useActiveLook } from '../lib/look';
import { navigate, paths } from '../lib/router';
import { humansMissing, visibleOptionsOf } from '../lib/setupDraftCore';
import { useSetupDraft, type ReadySetupState } from '../lib/useSetupDraft';
import { ConsoleFrame } from './ConsoleFrame';
import { ConsoleFailed, ConsoleLoading } from './ConsoleState';
import { GRADE_BADGE, playerCountText } from './GameTile';
import { GameRunning } from './GameRunning';
import { GameShots } from './GameShots';
import { LinkDialog } from './LinkDialog';
import { createRoom, GAME_SERVER } from '../lib/online';
import { setPendingRoomGame } from '../lib/pendingRoomGame';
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
  useGameScene(gameId);
  const state = useSetupDraft(gameId, params);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const configureRef = useRef<HTMLButtonElement>(null);
  const howtoRef = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const onlineRef = useRef<HTMLButtonElement>(null);
  const [hintClosed, setHintClosed] = useState(false);
  const tavern = useActiveLook() === 'tavern';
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
    if (intent === 'cancel' && panel !== null && !linkOpen && !onlineOpen) {
      close();
      return true;
    }
    if (intent === 'secondary') {
      toggle(gameId);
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
      <ConsoleFrame tab="library" prompts={prompts}>
        <div className="kns-page kns-state-page">
          <ConsoleFailed onRetry={() => window.location.reload()} />
        </div>
      </ConsoleFrame>
    );
  }
  if (!state.game || !state.draft) {
    return (
      <ConsoleFrame tab="library" prompts={prompts}>
        <div className="kns-page kns-state-page">
          <ConsoleLoading title={t('setup.loading')} />
        </div>
      </ConsoleFrame>
    );
  }

  const { game, draft } = state;
  const { info } = game;
  const crest = tavern ? crestUrl(info.id) : undefined;
  const grade = controllerGrade(info.id);
  const missing = humansMissing(game, draft);
  const favorite = favorites.includes(info.id);
  const summary = seatSummary(draft.seats, (level) => levelLabel(level as BotLevel), {
    duel: (level) => t('console.summary.duel', { level }),
    humans: (n) => (n === 1 ? t('console.summary.human') : t('console.summary.humans', { n })),
    bots: (n, levels) => t('console.summary.bots', { n, levels }),
  });
  // Bot-Wertung (#144): Vorschlag zur Stufe, wenn der Pass genug Partien gegen die stärkste gewählte Stufe hat.
  const botLevels = draft.seats.filter((seat) => seat.kind === 'bot').map((seat) => seat.level);
  const strongest = botLevels.length > 0 ? LEVELS[Math.max(...botLevels.map((level) => LEVELS.indexOf(level)))] : undefined;
  const botHint = !hintClosed && botHintsOn() && strongest ? suggest(levelStats(loadBook(), info.id), strongest, info.players.max === 2) : null;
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
  const canOnline = Boolean(GAME_SERVER) && info.players.max >= 2;
  const createOnline = async (isPublic: boolean) => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const code = await createRoom({ isPublic });
      setPendingRoomGame(code, info.id);
      navigate(paths.room(code));
    } catch {
      setOnlineError(t('online.serverError'));
    } finally {
      setOnlineBusy(false);
    }
  };
  const closeOnline = () => {
    setOnlineOpen(false);
    setOnlineError(null);
    requestAnimationFrame(() => onlineRef.current?.focus());
  };

  return (
    <ConsoleFrame tab="library" prompts={prompts}>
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
          <GameShots gameId={info.id} name={info.name} />
        </section>

        <div className="kns-actions">
          <button type="button" className="kns-action kns-action-primary" data-kns-autofocus data-kns-id="play" disabled={missing > 0} onClick={() => void state.start()}>
            <span className="kns-action-label">{t('console.play')}</span>
            <span className="kns-action-sub">
              {summary} · {t('console.time')}: {t(`time.${draft.time}` as Parameters<typeof t>[0])}
            </span>
          </button>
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

          <button ref={configureRef} type="button" className="kns-action" data-kns-id="configure" aria-expanded={panel === 'configure'} onClick={() => open('configure')}>
            <span className="kns-action-label">{t('console.configure')}</span>
          </button>
          {panel === 'configure' && (
            <div ref={panelRef} className="kns-panel">
              <ConsoleSetupForm state={state as ReadySetupState} gameId={gameId} />
            </div>
          )}

          {canOnline && (
            <button ref={onlineRef} type="button" className="kns-action" data-kns-id="online" aria-haspopup="dialog" onClick={() => setOnlineOpen(true)}>
              <span className="kns-action-label">🌐 {t('console.game.online')}</span>
              <span className="kns-action-sub">{t('console.game.onlineSub')}</span>
            </button>
          )}

          <GameRunning info={info} />

          <button ref={howtoRef} type="button" className="kns-action" data-kns-id="howto" aria-expanded={panel === 'howto'} onClick={() => open('howto')}>
            <span className="kns-action-label">{t('howto.title')}</span>
          </button>
          {panel === 'howto' && (
            <div ref={panelRef} className="kns-panel" tabIndex={-1}>
              <ul className="kns-howto">
                {info.howToPlay.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <KnsButton onClick={close}>{t('console.close')}</KnsButton>
            </div>
          )}

          <button type="button" className="kns-action" data-kns-id="link" onClick={() => setLinkOpen(true)}>
            <span className="kns-action-label">🔗 {t('console.game.link')}</span>
          </button>

          <button type="button" className="kns-action" data-kns-id="favorite" aria-pressed={favorite} onClick={() => toggle(info.id)}>
            <span className="kns-action-label">{favorite ? t('console.favorite.on') : t('console.favorite.off')}</span>
          </button>
        </div>
      </div>
      {onlineOpen && (
        <KnsDialog title={t('console.game.online')} size="s" onClose={closeOnline} actions={<KnsButton onClick={closeOnline}>{t('console.options.cancel')}</KnsButton>}>
          <p className="kns-online-text">{t('console.game.onlineHint', { name: info.name })}</p>
          <div className="kns-online-choices">
            <KnsButton variant="primary" size="l" disabled={onlineBusy} data-bub-autofocus="" onClick={() => void createOnline(true)}>
              {t('console.online.public')}
            </KnsButton>
            <KnsButton size="l" disabled={onlineBusy} onClick={() => void createOnline(false)}>
              {t('console.online.private')}
            </KnsButton>
          </div>
          {onlineError && <KnsBanner tone="danger">{onlineError}</KnsBanner>}
        </KnsDialog>
      )}
      {linkOpen && (
        <LinkDialog title={t('console.game.link')} link={setupUrl} onClose={() => setLinkOpen(false)}>
          <p className="kns-game-meta">{t('console.game.linkHint')}</p>
          <KnsButton onClick={() => void navigator.clipboard?.writeText(autostartUrl)}>🚀 {t('console.game.autostart')}</KnsButton>
        </LinkDialog>
      )}
    </ConsoleFrame>
  );
}

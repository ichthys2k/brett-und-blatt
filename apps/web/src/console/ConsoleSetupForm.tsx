import { BOT_LEVELS, resolveOptions, ruleBadges, teamsFor, timePresetsOf, type TimePresetId, baseGameId } from '@brett-und-blatt/engine';
import { CardInspectProvider, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsSection, OwnWordsField, KnsStepperRow, RuleBadges, KnsTextRow, figureName, useInputSource } from '@brett-und-blatt/ui';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { CARD_SET_GAMES, useActiveCardSet, useChangedCatalog } from '../lib/activeCardSet';
import { botAvatar, botName } from '../lib/botPortraits';
import { describeTime, levelLabel } from '../lib/format';
import { saveInputSettings, useInputSettings } from '../lib/inputSettings';
import { passBook } from '../lib/passes';
import { PIECE_GAMES } from '../lib/pieceGames';
import { navigate, paths } from '../lib/router';
import { RANDOM_FIGURE, TIME_PRESETS, figureBotsOf, ownSeatIndex, selectableBotsOf, visibleOptionsOf, withoutHidden } from '../lib/setupDraftCore';
import { storage } from '../lib/storage';
import type { ReadySetupState } from '../lib/useSetupDraft';
import { PieceSetChoice } from './ConsolePieceSets';
import { RoundsRow, RulePackRow } from './RulePackRow';
import { QuizToggle } from './QuizToggle';

type MessageKey = Parameters<typeof t>[0];
const TEAM_ICONS = ['☀️', '🌙', '🌿', '🔥'];

/**
 * „Einstellen“ auf der Spielseite der Konsole (#607, Nachbau von `components/SetupForm.tsx` nach „kompletter
 * Neubau“): Plätze, Regeln, Zusatzfelder des Spiels, Figurensatz und Zeit als Zeilen. Zustand und Start kommen
 * weiter aus `lib/useSetupDraft.ts`.
 */
export function ConsoleSetupForm({ state, gameId }: { state: ReadySetupState; gameId: string }) {
  const { game, draft, update, setOption, updateSeat, setCount } = state;
  const { info, module, ui } = game;
  const pieceGame = PIECE_GAMES.find((g) => g.id === baseGameId(info.id));
  const teamsInfo = teamsFor(info, draft.options, draft.seats.length);
  const visibleOptions = visibleOptionsOf(game, draft).filter((spec) => !spec.customUi);
  const passes = passBook.list();
  const input = useInputSettings();
  const { connectedGamepads } = useInputSource();
  const hotSeat = connectedGamepads > 0 && draft.seats.filter((seat) => seat.kind === 'human').length > 1;
  return (
    <>
      <ConsoleCardSetNote gameId={info.id} />
      <QuizToggle
        gameId={info.id}
        onSwitch={(target) => {
          // Plätze und Zeit ziehen mit in die andere Fassung.
          storage.saveSetup(target, withoutHidden(module, draft));
          navigate(paths.setup(target, { einrichten: '1' }));
        }}
      />
      {info.learn?.hull && !resolveOptions(module, draft.options)[module.options.some((o) => o.id === 'fragen') ? 'fragen' : 'lern'] && (
        <KnsBanner>Wähle unten bei „Eigener Lernstoff“ ein Thema – ohne Thema läuft die Partie ohne Fragen.</KnsBanner>
      )}
      <KnsSection title={t('setup.players')} hint={teamsInfo ? t('setup.teamsAlternate') : undefined}>
        {info.players.min < info.players.max && <KnsStepperRow label={t('setup.playerCount')} value={draft.seats.length} min={info.players.min} max={info.players.max} onChange={setCount} />}
        {draft.seats.length === 2 && <KnsActionRow label={t('setup.swap')} action="⇅" onAction={() => update({ seats: [...draft.seats].reverse() })} />}
      </KnsSection>
      {hotSeat && (
        <KnsSection>
          <KnsChoiceRow<'pass' | 'multi'>
            label={t('input.hotSeat')}
            value={input.hotSeatMode}
            onChange={(hotSeatMode) => saveInputSettings({ hotSeatMode })}
            choices={[
              { value: 'pass', label: t('input.hotSeat.pass') },
              { value: 'multi', label: t('input.hotSeat.multi') },
            ]}
          />
        </KnsSection>
      )}
      {draft.seats.map((seat, index) => {
        const seatLabel = ui.seatLabel(index, draft.seats.length);
        const team = teamsInfo ? index % teamsInfo.count : null;
        const bots = selectableBotsOf(module);
        // Hat das Spiel Märchenfiguren als Gegner, gilt ohne gewählten Bot „Zufällige Figur“.
        const figures = figureBotsOf(module);
        const randomFigure = figures.length > 0 && !seat.botId;
        const activeBot = bots.find((b) => b.id === seat.botId) ?? bots[0]!;
        const levels = randomFigure ? BOT_LEVELS.filter((level) => figures.every((b) => b.levels.includes(level))) : (activeBot?.levels ?? BOT_LEVELS);
        const botPicture = (id: string) => <Avatar value={figureName(id) ? `bot:${id}` : botAvatar(gameId)} />;
        return (
          <KnsSection
            key={index}
            className="kns-setup-seat"
            title={
              <span className="kns-setup-seat-title">
                <ui.SeatSymbol seat={index} seats={draft.seats.length} className="kns-seat-symbol" />
                {seatLabel}
                {team !== null && teamsInfo && <span className={`kns-chip kns-team kns-team-${team}`}>{`${TEAM_ICONS[team] ?? '●'} ${teamsInfo.names[team] ?? ''}`}</span>}
              </span>
            }
          >
            <KnsChoiceRow<'human' | 'bot'>
              label={t('console.setup.who')}
              mode="inline"
              value={seat.kind}
              onChange={(kind) => updateSeat(index, { kind })}
              choices={[
                { value: 'human', label: t('setup.human') },
                { value: 'bot', label: t('setup.bot') },
              ]}
            />
            {seat.kind === 'human' && passes.length > 1 && (
              <KnsChoiceRow
                label={t('passes.seatPass')}
                mode="dialog"
                value={seat.passId ?? ''}
                onChange={(id) => {
                  const entry = passes.find((p) => p.id === id);
                  updateSeat(index, { passId: entry?.id, name: entry ? entry.name : seat.name });
                }}
                choices={[{ value: '', label: t('passes.seatOwn') }, ...passes.map((entry) => ({ value: entry.id, label: `${entry.avatar} ${entry.name || t('passes.noName')}`.trim() }))]}
              />
            )}
            {seat.kind === 'human' && !seat.passId && (
              <KnsTextRow label={t('setup.name')} placeholder={index === ownSeatIndex(draft.seats) && storage.loadProfile()?.name ? storage.loadProfile()!.name : t('setup.defaultName', { n: index + 1 })} maxLength={24} value={seat.name} onChange={(name) => updateSeat(index, { name })} />
            )}
            {seat.kind === 'bot' && (
              <>
                <div className="kns-row">
                  <span className="kns-row-text">
                    <span className="kns-row-label kns-setup-bot">
                      {randomFigure ? (
                        <>
                          <span aria-hidden="true">🎲</span>
                          Zufällige Figur
                        </>
                      ) : (
                        <>
                          {botPicture(activeBot.id)}
                          {figureName(activeBot.id) ?? botName(gameId)}
                        </>
                      )}
                    </span>
                  </span>
                </div>
                {bots.length > 1 && (
                  <KnsChoiceRow
                    label="Bot"
                    value={randomFigure ? RANDOM_FIGURE : activeBot.id}
                    search={bots.length > 8 ? 'Bot suchen' : undefined}
                    onChange={(botId) => {
                      const nextBot = bots.find((b) => b.id === botId);
                      const nextLevels = nextBot ? nextBot.levels : levels;
                      const nextLevel = !nextLevels.includes(seat.level) ? (nextLevels[0] ?? seat.level) : seat.level;
                      updateSeat(index, { botId: nextBot ? botId : undefined, level: nextLevel });
                    }}
                    choices={[
                      ...(figures.length > 0 ? [{ value: RANDOM_FIGURE, label: <span className="kns-setup-bot"><span aria-hidden="true">🎲</span>Zufällige Figur</span>, searchText: 'Zufällige Figur' }] : []),
                      ...bots.map((b) => ({ value: b.id, label: <span className="kns-setup-bot">{botPicture(b.id)}{b.name}</span>, searchText: b.name })),
                    ]}
                  />
                )}
                {levels.length > 1 ? (
                  <KnsChoiceRow label={t('console.setup.level')} value={seat.level} onChange={(level) => updateSeat(index, { level })} choices={levels.map((level) => ({ value: level, label: levelLabel(level) }))} />
                ) : (
                  <KnsActionRow label={`${t('console.setup.level')}: ${levelLabel(levels[0] ?? 'hard')} (Großmeister)`} action="✓" disabled onAction={() => undefined} />
                )}
              </>
            )}
          </KnsSection>
        );
      })}

      {info.series && (
        <KnsSection title={t('series.rounds')} hint={t('series.hint')}>
          <RoundsRow value={draft.rounds ?? 1} onChange={(rounds) => update({ rounds })} />
        </KnsSection>
      )}

      {visibleOptions.length > 0 && (
        <KnsSection title={t('setup.rules')}>
          <RulePackRow module={module} options={draft.options} onApply={(changes) => update({ options: { ...draft.options, ...changes } })} />
          <RuleBadges badges={ruleBadges(module, draft.options)} />
          {visibleOptions.map((spec) => {
            const current = draft.options[spec.id] ?? spec.default;
            return (
              <KnsChoiceRow
                key={spec.id}
                label={spec.label}
                hint={spec.description}
                value={String(current)}
                onChange={(next) => update({ options: { ...draft.options, [spec.id]: spec.choices.find((choice) => String(choice.value) === next)?.value ?? next } })}
                choices={spec.choices.map((choice) => ({ value: String(choice.value), label: choice.label }))}
              />
            );
          })}
        </KnsSection>
      )}

      {module.options
        .filter((spec) => spec.words)
        .map((spec) => (
          <KnsSection key={`${gameId}-${spec.id}`} title="Schnelleingabe">
            <OwnWordsField spec={spec} value={String(draft.options[spec.id] ?? '')} onChange={(value) => setOption(spec.id, value)} />
          </KnsSection>
        ))}

      {ui.SetupExtra && (
        <div className="kns-setup-extra">
          <ui.SetupExtra options={resolveOptions(module, draft.options)} seats={draft.seats.length} setOption={setOption} />
        </div>
      )}

      {pieceGame && (
        <CardInspectProvider>
          <KnsSection title={t('pieces.title')}>
            <PieceSetChoice game={pieceGame} />
          </KnsSection>
        </CardInspectProvider>
      )}

      <KnsSection title={t('setup.time')}>
        <KnsChoiceRow<TimePresetId>
          label={t('setup.time')}
          hint={describeTime(timePresetsOf(module, draft.options)[draft.time])}
          value={draft.time}
          onChange={(time) => update({ time })}
          choices={TIME_PRESETS.map((preset) => ({ value: preset, label: t(`time.${preset}` as MessageKey), hint: describeTime(timePresetsOf(module, draft.options)[preset]) }))}
        />
      </KnsSection>
    </>
  );
}

/** Hinweis vor dem Start (#270): Für diese Partie gilt das aktive Kartenset aus der Bibliothek. */
function ConsoleCardSetNote({ gameId }: { gameId: string }) {
  const set = useActiveCardSet();
  const changed = useChangedCatalog(gameId, set?.catalog);
  const part = CARD_SET_GAMES[gameId];
  if (!part || !set || !changed) return null;
  const count = Object.keys(changed[part]).length;
  const text = changed.quartettSet
    ? `🎴 Eigenes Quartett-Set „${changed.quartettSet.name}“ aus Anki (${changed.quartettSet.cards.length} Karten) ersetzt das gewählte Set, auch für die Bots.`
    : `🎴 Eigenes Kartenset „${set.name}“ (Anki #${set.catalog.checksum}): ${count} geänderte ${count === 1 ? 'Karte gilt' : 'Karten gelten'} für diese Partie, auch für die Bots.`;
  return <KnsBanner action={<KnsButton onClick={() => navigate(paths.library)}>In der Bibliothek ändern</KnsButton>}>{text}</KnsBanner>;
}

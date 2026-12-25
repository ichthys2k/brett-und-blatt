import {
  BEST_OF_CHOICES,
  BEST_THIRD_GROUPS,
  DISCIPLINES_MAX,
  DYP_ROUND_CHOICES,
  EVENING_END_CHOICES,
  EVENING_MINUTE_CHOICES,
  GROUP_COUNT_CHOICES,
  LEAGUE_DAY_CHOICES,
  LEAGUE_ONLINE_MAX_PLAYERS,
  LIVES_CHOICES,
  TABLE_ROUND_CHOICES,
  TOURNAMENT_MAX_FIELDS,
  type ResultKind,
  type TournamentFormat,
  type TournamentMode,
  type TournamentSettings,
} from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsField, KnsInfoRow, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow, useInputIntent } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../i18n';
import type { Profile } from '../lib/storage';
import { SPORTS, tournamentGames, useTournamentDraft, type TournamentDraft } from '../lib/useTournamentDraft';

type MessageKey = Parameters<typeof t>[0];
const tr = (key: string, values?: Record<string, string | number>) => t(key as MessageKey, values as never);

const STEPS = ['1 Was?', '2 Wie?', '3 Wer?'] as const;
const FORMATS: TournamentFormat[] = ['world', 'knockout', 'double', 'swiss', 'league', 'tables', 'lives', 'dyp'];
const bestOfLabel = (n: number) => (n === 1 ? t('tournament.bestOfOne') : t('tournament.bestOfN', { n }));

/** Schritt 1 „Was?“: Name, Gruppe, Ort, Sportart bzw. Spiel und seine Optionen. */
function StepWhat({ d }: { d: TournamentDraft }) {
  return (
    <>
      <KnsSection>
        <KnsTextRow label={t('tournament.name')} value={d.name} maxLength={40} onChange={d.setName} />
        {d.groups.length > 0 && !d.offline && (
          <KnsChoiceRow
            label="Gruppe (Verein oder Schule)"
            hint="Die Rollen der Gruppe (Leitung, Schiedsrichter, Anmeldung …) gelten dann auch in diesem Turnier."
            value={d.org}
            mode="dialog"
            onChange={d.setOrg}
            choices={[{ value: '', label: 'Keine – nur ich leite' }, ...d.groups.map((group) => ({ value: group.code, label: group.name }))]}
          />
        )}
        <KnsChoiceRow<TournamentMode>
          label={t('tournament.mode')}
          value={d.mode}
          onChange={d.setMode}
          choices={(['online', 'local'] as const).map((m) => ({ value: m, label: tr(`tournament.mode.${m}`) }))}
        />
      </KnsSection>
      {d.local ? (
        <KnsSection hint={t('tournament.localHint')}>
          <KnsChoiceRow
            label={t('tournament.sportPreset')}
            value={d.sportPreset}
            mode="dialog"
            onChange={d.pickSport}
            choices={[
              ...SPORTS.map((item) => ({ value: item.name, label: item.name })),
              { value: '', label: t('tournament.sportOwn') },
              ...d.gameList.map((game) => ({ value: `game:${game.id}`, label: `${game.emoji} ${game.name}`, hint: t('tournament.sportGames') })),
            ]}
          />
          <KnsTextRow label={t('tournament.sport')} value={d.sport} maxLength={30} disabled={d.localGame !== ''} onChange={d.setSport} />
          <KnsChoiceRow<ResultKind> label={t('tournament.result')} value={d.result} onChange={d.setResult} choices={(['winner', 'goals', 'sets', 'points'] as const).map((kind) => ({ value: kind, label: tr(`tournament.result.${kind}`) }))} />
          <KnsTextRow label={t('tournament.fieldLabel')} value={d.fieldLabel} maxLength={12} onChange={d.setFieldLabel} />
          <KnsStepperRow label={t('tournament.fieldCount')} hint={t('tournament.fieldCountHint')} value={d.fields} min={0} max={TOURNAMENT_MAX_FIELDS} onChange={d.setFields} />
          <KnsToggleRow label={t('tournament.draws')} checked={d.draws} onChange={d.setDraws} />
        </KnsSection>
      ) : d.format === 'league' && d.multi ? null : (
        <KnsSection>
          <KnsChoiceRow label={t('tournament.game')} value={d.gameId} mode="dialog" onChange={d.setGameId} choices={d.gameList.map((game) => ({ value: game.id, label: `${game.emoji} ${game.name}` }))} />
          {d.visible.map((spec) => (
            <KnsChoiceRow
              key={spec.id}
              label={spec.label}
              hint={t('tournament.options')}
              value={String(d.valueOf(spec))}
              onChange={(value) => d.setOptions({ ...d.options, [spec.id]: spec.choices.find((choice) => String(choice.value) === value)?.value ?? value })}
              choices={spec.choices.map((choice) => ({ value: String(choice.value), label: choice.label }))}
            />
          ))}
        </KnsSection>
      )}
    </>
  );
}

/** Schritt 2 „Wie?“: Form und alles, was von ihr abhängt. */
function StepHow({ d }: { d: TournamentDraft }) {
  const [disciplines, setDisciplines] = useState(false);
  const koLike = d.format === 'knockout' || d.format === 'double' || d.format === 'world';
  return (
    <>
      <KnsSection>
        <KnsChoiceRow<TournamentFormat>
          label={t('tournament.format')}
          value={d.format}
          mode="dialog"
          onChange={d.setFormat}
          choices={FORMATS.filter((format) => format !== 'dyp' || d.local).map((format) => ({ value: format, label: tr(`tournament.format.${format}`) }))}
        />
        {d.tables && (
          <>
            <KnsChoiceRow label={t('tournament.tableSize')} hint={t('tournament.tablesHint')} value={String(d.size)} onChange={(value) => d.setTableSize(Number(value))} choices={d.sizeChoices.map((n) => ({ value: String(n), label: t('tournament.tableSizeN', { n }) }))} />
            <KnsChoiceRow label={t('tournament.tableRounds')} value={String(d.rounds)} onChange={(value) => d.setRounds(Number(value))} choices={TABLE_ROUND_CHOICES.map((n) => ({ value: String(n), label: String(n) }))} />
            {d.local && <KnsToggleRow label={t('tournament.lowWins')} checked={d.lowWins} onChange={d.setLowWins} />}
          </>
        )}
        {d.teamGame && (
          <KnsChoiceRow
            label={t('tournament.teamSize')}
            hint={t('tournament.teamHint')}
            value={String(d.teamChoices.includes(d.teamSize) ? d.teamSize : d.teamChoices[0])}
            onChange={(value) => d.setTeamSize(Number(value))}
            choices={d.teamChoices.map((n) => ({ value: String(n), label: t('tournament.teamSizeN', { n }) }))}
          />
        )}
        {!d.tables && !d.teamGame && (!d.local || d.result === 'winner') && (
          <>
            <KnsChoiceRow label={t('tournament.bestOf')} hint={d.bestOf > 1 || d.bestOfKo > 1 ? t('tournament.bestOfHint') : undefined} value={String(d.bestOf)} onChange={(value) => d.setBestOf(Number(value))} choices={BEST_OF_CHOICES.map((n) => ({ value: String(n), label: bestOfLabel(n) }))} />
            {d.format === 'world' && (
              <KnsChoiceRow
                label={t('tournament.bestOfKo')}
                value={String(d.bestOfKo)}
                mode="dialog"
                onChange={(value) => d.setBestOfKo(Number(value))}
                choices={[{ value: '0', label: t('tournament.bestOfKoSame') }, ...BEST_OF_CHOICES.map((n) => ({ value: String(n), label: bestOfLabel(n) }))]}
              />
            )}
          </>
        )}
      </KnsSection>

      {d.format === 'league' && (
        <KnsSection title={tr('tournament.format.league')} hint={d.local ? undefined : t('tournament.leagueLimit', { n: LEAGUE_ONLINE_MAX_PLAYERS })}>
          <KnsToggleRow label={t('tournament.returnRound')} checked={d.returnRound} onChange={d.setReturnRound} />
          <div className="kns-row kns-row-wide">
            <KnsField label={t('tournament.leagueStart')} hint={t('tournament.leagueHint')}>
              <input type="datetime-local" value={d.leagueDate} onChange={(event) => d.setLeagueDate(event.target.value)} />
            </KnsField>
          </div>
          <KnsChoiceRow label={t('tournament.leagueDays')} value={String(d.leagueDays)} mode="dialog" disabled={!d.leagueDate} onChange={(value) => d.setLeagueDays(Number(value))} choices={LEAGUE_DAY_CHOICES.map((n) => ({ value: String(n), label: t('tournament.leagueDaysN', { n }) }))} />
          <KnsToggleRow label={t('tournament.multi')} hint={t('tournament.multiHint')} checked={d.multi} onChange={d.setMulti} />
          {d.multi && !d.local && (
            <>
              <KnsActionRow label={t('tournament.disciplines', { n: d.picked.length })} hint={d.picked.map((id) => tournamentGames.find((game) => game.id === id)?.name ?? id).join(', ') || undefined} action={t('console.tournaments.choose')} onAction={() => setDisciplines(true)} />
              <KnsToggleRow label={t('tournament.pairChoice')} hint={t('tournament.pairChoiceHint')} checked={d.pairChoice} onChange={d.setPairChoice} />
              {!d.pairChoice && <KnsToggleRow label={t('tournament.wishes')} hint={t('tournament.wishesHint')} checked={d.wishes} onChange={d.setWishes} />}
            </>
          )}
          {d.multi && d.local && (
            <div className="kns-row kns-row-wide">
              <KnsField label={t('tournament.disciplinesLocal')}>
                <textarea rows={4} value={d.localDisciplines} onChange={(event) => d.setLocalDisciplines(event.target.value)} />
              </KnsField>
            </div>
          )}
        </KnsSection>
      )}

      {(d.local && (d.format === 'world' || koLike)) || d.format === 'dyp' || d.format === 'lives' ? (
        <KnsSection>
          {d.local && d.format === 'world' && (
            <KnsToggleRow
              label={t('tournament.bestThirds')}
              hint={t('tournament.bestThirdsHint')}
              checked={d.bestThirds}
              onChange={(on) => {
                d.setBestThirds(on);
                d.setGroupCount(0);
              }}
            />
          )}
          {d.local && d.format === 'world' && (
            <KnsChoiceRow
              label={t('tournament.groupCount')}
              value={String(d.groupCount)}
              mode="dialog"
              onChange={(value) => d.setGroupCount(Number(value))}
              choices={[{ value: '0', label: t('tournament.groupCount.auto') }, ...(d.bestThirds ? [...BEST_THIRD_GROUPS] : [...GROUP_COUNT_CHOICES]).map((n) => ({ value: String(n), label: String(n) }))]}
            />
          )}
          {d.format === 'dyp' && (
            <KnsChoiceRow
              label={t('tournament.rounds')}
              hint={t('tournament.dypHint')}
              value={String(DYP_ROUND_CHOICES.includes(d.rounds as 4) ? d.rounds : 4)}
              onChange={(value) => d.setRounds(Number(value))}
              choices={DYP_ROUND_CHOICES.map((n) => ({ value: String(n), label: String(n) }))}
            />
          )}
          {d.format === 'lives' && <KnsChoiceRow label={t('tournament.lives')} hint={t('tournament.livesHint')} value={String(d.lives)} onChange={(value) => d.setLives(Number(value))} choices={LIVES_CHOICES.map((n) => ({ value: String(n), label: t('tournament.livesN', { n }) }))} />}
          {d.local && koLike && <KnsToggleRow label={t('tournament.seeded')} hint={t('tournament.seededHint')} checked={d.seeded} onChange={d.setSeeded} />}
        </KnsSection>
      ) : null}

      {d.local && d.format !== 'knockout' && d.format !== 'double' && !d.tables && (
        <KnsSection title={t('tournament.points')}>
          {(['win', 'draw', 'loss'] as const).map((kind) => (
            <KnsStepperRow key={kind} label={tr(`tournament.points.${kind}`)} value={d.points[kind]} min={0} max={10} onChange={(value) => d.setPoints({ ...d.points, [kind]: value })} />
          ))}
          {!d.pointsValid && <KnsBanner tone="danger">{t('tournament.pointsInvalid')}</KnsBanner>}
        </KnsSection>
      )}

      {(!d.local || d.format === 'world' || d.format === 'knockout') && (
        <KnsSection>
          {!d.local && (
            <>
              <KnsChoiceRow<TournamentSettings['time']> label={t('tournament.time')} value={d.time} onChange={d.setTime} choices={(['relaxed', 'normal', 'fast'] as const).map((value) => ({ value, label: tr(`time.${value}`) }))} />
              <KnsChoiceRow
                label={t('tournament.pace')}
                value={d.pace}
                mode="dialog"
                onChange={d.setPace}
                choices={[
                  ...[1, 3, 7, 14].map((n) => ({ value: `d${n}`, label: t(n === 1 ? 'tournament.paceDay' : 'tournament.paceDaysN', { n }), hint: t('tournament.paceDays') })),
                  ...EVENING_MINUTE_CHOICES.map((n) => ({ value: `m${n}`, label: t('tournament.paceMinutes', { n }), hint: t('tournament.paceEvening') })),
                ]}
              />
              {d.pace.startsWith('m') && (
                <KnsChoiceRow
                  label={t('tournament.endAt')}
                  hint={t('tournament.endHint')}
                  value={String(d.endMinutes)}
                  mode="dialog"
                  onChange={(v) => d.setEndMinutes(Number(v))}
                  choices={[{ value: '0', label: t('tournament.endNone') }, ...EVENING_END_CHOICES.map((n) => ({ value: String(n), label: t('tournament.endIn', { n }) }))]}
                />
              )}
            </>
          )}
          {(d.format === 'world' || d.format === 'knockout') && (
            <>
              <KnsToggleRow label={t('tournament.third')} checked={d.thirdPlace} onChange={d.setThirdPlace} />
              <KnsToggleRow label={t('tournament.placementsOption')} hint={t('tournament.placementsHint')} checked={d.placements} onChange={d.setPlacements} />
            </>
          )}
        </KnsSection>
      )}

      {disciplines && (
        <KnsDialog title={t('tournament.disciplines', { n: d.picked.length })} size="m" onClose={() => setDisciplines(false)} actions={<KnsButton variant="primary" onClick={() => setDisciplines(false)}>{t('console.tournaments.done')}</KnsButton>}>
          <KnsSection hint={t('console.tournaments.disciplinesMax', { n: DISCIPLINES_MAX })}>
            {tournamentGames.map((game) => {
              const on = d.picked.includes(game.id);
              return (
                <KnsToggleRow
                  key={game.id}
                  label={`${game.emoji} ${game.name}`}
                  checked={on}
                  disabled={!on && d.picked.length >= DISCIPLINES_MAX}
                  onChange={(next) => d.setPicked(next ? [...d.picked, game.id] : d.picked.filter((id) => id !== game.id))}
                />
              );
            })}
          </KnsSection>
          {d.picked.length > 0 && (
            <KnsSection title={t('tournament.bestOf')} hint={t('tournament.bestOfGamesHint')}>
              {d.picked.map((id) => {
                const game = tournamentGames.find((g) => g.id === id);
                return (
                  <KnsChoiceRow
                    key={id}
                    label={game ? `${game.emoji} ${game.name}` : id}
                    value={String(d.bestOfGames[id] ?? 1)}
                    onChange={(value) => d.setBestOfGames({ ...d.bestOfGames, [id]: Number(value) })}
                    choices={BEST_OF_CHOICES.map((n) => ({ value: String(n), label: bestOfLabel(n) }))}
                  />
                );
              })}
            </KnsSection>
          )}
        </KnsDialog>
      )}
    </>
  );
}

/** Schritt 3 „Wer?“: Anmeldung, Sichtbarkeit, ohne Netz. */
function StepWho({ d }: { d: TournamentDraft }) {
  return (
    <KnsSection hint={d.local ? t('tournament.namesHint') : undefined}>
      {!d.local && <KnsToggleRow label={t('tournament.approval')} hint={t('tournament.approvalHint')} checked={d.approval} onChange={d.setApproval} />}
      <KnsToggleRow label={t('tournament.checkin')} hint={t('tournament.checkinHint')} checked={d.checkin} onChange={d.setCheckin} />
      {(d.format === 'league' || (d.format === 'swiss' && !d.local)) && (
        <KnsToggleRow label={t('tournament.lateJoin')} hint={t(d.format === 'swiss' || d.multi ? 'tournament.lateJoinSwiss' : 'tournament.lateJoinLeague')} checked={d.lateJoin} onChange={d.setLateJoin} />
      )}
      {d.local ? (
        <>
          <KnsToggleRow label={`📴 ${t('tournament.offline')}`} hint={t('tournament.offlineHint')} checked={d.offline} onChange={d.setOffline} />
          <KnsToggleRow label={t('tournament.spectators')} hint={t('tournament.spectatorPrivacy')} checked={d.spectators} onChange={d.setSpectators} />
        </>
      ) : d.needsPrivate ? (
        <KnsInfoRow label={t('tournament.public')} hint="Spiele mit eigenen Texten und getippte Antworten gehen nur in Turnieren, denen man mit dem Code beitritt." value="Nur mit Code" />
      ) : (
        <KnsToggleRow label={t('tournament.public')} checked={d.isPublic} onChange={d.setIsPublic} />
      )}
    </KnsSection>
  );
}

/**
 * Turnier anlegen in der Konsole (#645), Muster „Schritte“: derselbe Entwurf wie die klassische Seite
 * (`lib/useTournamentDraft.ts`), drei Schritte aus Zeilen, LB/RB wechselt den Schritt, „Weiter“ bzw. „Anlegen“ unten.
 */
export function ConsoleTournamentCreate({ profile, onClose, presetGame }: { profile: Profile; onClose: () => void; presetGame?: string }) {
  const d = useTournamentDraft(profile, true, presetGame);
  const go = (next: number) => {
    if (next < 0 || next > 2 || (next > d.step && !d.canAdvance)) return;
    d.setStep(next);
  };
  // LB/RB wechselt im Fenster den Schritt statt der Reiter (Vorrang vor dem Rahmen).
  useInputIntent((intent) => {
    if (intent !== 'zonePrev' && intent !== 'zoneNext') return false;
    go(d.step + (intent === 'zoneNext' ? 1 : -1));
    return true;
  }, 10);
  return (
    <KnsDialog
      title={t('tournament.create')}
      size="l"
      onClose={onClose}
      actions={
        <>
          <KnsButton disabled={d.step === 0} onClick={() => go(d.step - 1)}>
            ‹ {t('console.tournaments.back')}
          </KnsButton>
          {d.step < 2 ? (
            <KnsButton variant="primary" disabled={!d.canAdvance} onClick={() => go(d.step + 1)}>
              {t('console.tournaments.next')} ›
            </KnsButton>
          ) : (
            <KnsButton variant="primary" disabled={!d.canCreate} onClick={() => void d.create()}>
              🏆 {t('tournament.create')}
            </KnsButton>
          )}
        </>
      }
    >
      <ol className="kns-steps" aria-label={t('console.tournaments.steps')}>
        {STEPS.map((label, index) => (
          <li key={label} aria-current={d.step === index ? 'step' : undefined}>
            {label}
          </li>
        ))}
      </ol>
      <div className="kns-steps-body">
        {d.step === 0 && <StepWhat d={d} />}
        {d.step === 1 && <StepHow d={d} />}
        {d.step === 2 && <StepWho d={d} />}
      </div>
      {d.error && <KnsBanner tone="danger">{d.error}</KnsBanner>}
      {d.step === 2 && <KnsInfoRow label={t('console.tournaments.summary')} value={[d.name.trim(), tr(`tournament.format.${d.format}`), d.local ? d.sport : (tournamentGames.find((game) => game.id === d.gameId)?.name ?? '')].filter(Boolean).join(' · ')} />}
    </KnsDialog>
  );
}

import { LEAGUE_ONLINE_MAX_PLAYERS, TOURNAMENT_MIN_PLAYERS, can, supportsLateJoin, type TournamentView } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsCode, KnsConfirm, KnsDialog, KnsField, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow, KnsChoiceRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { isOfflineCode } from '../../lib/offlineTournament';
import { navigate, paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import type { TournamentState } from '../../lib/tournament';
import { copyTournament, saveAsTemplate } from '../../lib/tournamentManage';
import { capsOf, clock, isLocalView, type Send } from '../../lib/tournamentText';
import { Wishes } from './TournamentDisplay';
import { LinkDialog } from '../LinkDialog';

/*
 * Anmeldung und Leitungs-Werkzeuge der Turnierseite in der Konsole (#646): Einschreiben online (mit Freigabe und
 * Check-in), Teilnehmer vor Ort eintragen, Helferlinks, Zeitplan, Zuschaulink, Kopieren und Vorlage, Leitung
 * übertragen, Serie zuordnen. Rückfragen über `KnsConfirm`.
 */

const pageLink = (path: string) => `${window.location.origin}${window.location.pathname}${path}`;


/** „Am Tisch spielen“ erlauben: nur im Bundesliga-Modus online. */
export function TablePlayToggle({ view, send }: { view: TournamentView; send: Send }) {
  if (view.settings.format !== 'league' || isLocalView(view)) return null;
  return <KnsToggleRow label={t('tournament.atTable.allow')} hint={t('tournament.atTable.allowHint')} checked={view.settings.tablePlay === true} onChange={(on) => send({ type: 'tablePlay', on })} />;
}

/** Späteinstieg ein- oder ausschalten (Leitung). Vor Ort braucht das Schweizer System keinen Schalter. */
export function LateJoinToggle({ view, send }: { view: TournamentView; send: Send }) {
  if (!supportsLateJoin(view.settings) || (isLocalView(view) && view.settings.format === 'swiss')) return null;
  const hint = view.settings.format === 'league' && (view.settings.disciplines?.length ?? 0) < 2 ? 'tournament.lateJoinLeague' : 'tournament.lateJoinSwiss';
  return <KnsToggleRow label={t('tournament.lateJoin')} hint={t(hint)} checked={view.settings.lateJoin === true} onChange={(on) => send({ type: 'lateJoin', on })} />;
}

/** Turnier läuft schon: wer noch nicht dabei ist, kann einsteigen; wer auf Freigabe wartet, sieht das. */
export function LateJoinPanel({ view, send }: { view: TournamentView; send: Send }) {
  const [claim, setClaim] = useState('');
  const mine = view.players.find((p) => p.id === view.you);
  if (mine?.pending) {
    return (
      <>
        <KnsBanner>⏳ {t('tournament.waitingApproval')}</KnsBanner>
        <div className="kns-tournament-actions">
          <KnsButton onClick={() => send({ type: 'leave' })}>{t('tournament.leave')}</KnsButton>
        </div>
      </>
    );
  }
  if (view.you || !view.lateJoinOpen || isLocalView(view)) return null;
  return (
    <KnsSection title={t('tournament.lateJoinNow')} hint={t(view.settings.format === 'league' && (view.settings.disciplines?.length ?? 0) < 2 ? 'tournament.lateJoinLeague' : 'tournament.lateJoinMissed')}>
      <div className="kns-tournament-actions">
        <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => send({ type: 'join' })}>
          ✍️ {view.settings.approval ? t('tournament.requestJoin') : t('tournament.join')}
        </KnsButton>
      </div>
      <KnsTextRow label={t('tournament.claim')} value={claim} maxLength={20} onChange={setClaim} />
      <KnsActionRow label={t('tournament.claimSend')} action="🔑" disabled={!claim.trim()} onAction={() => send({ type: 'claim', code: claim })} />
    </KnsSection>
  );
}

/** Anfragen zum Späteinstieg (Anmeldung mit Freigabe), für die Leitung. */
export function LateRequests({ view, send }: { view: TournamentView; send: Send }) {
  const waiting = view.players.filter((p) => p.pending);
  if (!view.isLeader || waiting.length === 0) return null;
  return (
    <KnsSection title={t('tournament.requests', { n: waiting.length })}>
      <div className="kns-tournament-list">
        <KnsList>
          {waiting.map((p) => (
            <KnsListItem
              key={p.id}
              title={p.name}
              actions={
                <>
                  <KnsButton variant="primary" onClick={() => send({ type: 'approve', player: p.id, ok: true })}>
                    ✔️ {t('tournament.approve')}
                  </KnsButton>
                  <KnsButton onClick={() => send({ type: 'approve', player: p.id, ok: false })}>✖️ {t('tournament.reject')}</KnsButton>
                </>
              }
            />
          ))}
        </KnsList>
      </div>
    </KnsSection>
  );
}

/** Einschreibung online: Teilnehmer, Anfragen, Check-in, Einschreiben/Abmelden, Wünsche, Start (Leitung), Einladen. */
export function OnlineSignup({ view, code, state, send }: { view: TournamentView; code: string; state: TournamentState; send: Send }) {
  const [confirmStart, setConfirmStart] = useState(false);
  const [invite, setInvite] = useState(false);
  const teamSize = view.settings.teamSize ?? 1;
  const min = TOURNAMENT_MIN_PLAYERS[view.settings.format] * teamSize;
  const joined = view.players.filter((p) => !p.pair && !p.pending);
  const waiting = view.players.filter((p) => p.pending);
  const checkin = view.settings.checkin === true;
  const here = joined.filter((p) => p.present).length;
  const counted = checkin ? here : joined.length;
  const uneven = counted % teamSize !== 0;
  const mine = view.players.find((p) => p.id === view.you);
  const hints = [
    view.settings.format === 'league' ? t('tournament.leagueLimit', { n: LEAGUE_ONLINE_MAX_PLAYERS }) : '',
    checkin ? t('tournament.checkinCount', { here, n: joined.length }) : '',
    teamSize > 1 ? (uneven ? t('tournament.teamUneven', { n: teamSize }) : t('tournament.teamsDrawn', { n: teamSize })) : '',
  ].filter(Boolean);
  return (
    <>
      <div className="kns-tournament-actions">
        {view.you ? (
          <>
            {checkin && !mine?.pending && (
              <KnsButton variant={mine?.present ? 'secondary' : 'primary'} size="l" data-kns-autofocus="" onClick={() => send({ type: 'present', on: !mine?.present })}>
                {mine?.present ? t('tournament.notHere') : `🙋 ${t('tournament.imHere')}`}
              </KnsButton>
            )}
            <KnsButton onClick={() => send({ type: 'leave' })}>{t('tournament.leave')}</KnsButton>
          </>
        ) : (
          <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => send({ type: 'join' })}>
            ✍️ {view.settings.approval ? t('tournament.requestJoin') : t('tournament.join')}
          </KnsButton>
        )}
        {view.isLeader && (
          <KnsButton variant="primary" size="l" disabled={counted < min || uneven || waiting.length > 0} onClick={() => setConfirmStart(true)}>
            🏁 {t('tournament.start')}
          </KnsButton>
        )}
        <KnsButton onClick={() => setInvite(true)}>📨 {t('tournament.invite')}</KnsButton>
      </div>
      {mine?.pending && <KnsBanner>⏳ {t('tournament.waitingApproval')}</KnsBanner>}

      {view.isLeader && waiting.length > 0 && (
        <KnsSection title={t('tournament.requests', { n: waiting.length })}>
          <div className="kns-tournament-list">
            <KnsList>
              {waiting.map((p) => (
                <KnsListItem
                  key={p.id}
                  leading={<Avatar value={p.avatar} own={p.id === view.you} />}
                  title={p.name}
                  actions={
                    <>
                      <KnsButton variant="primary" onClick={() => send({ type: 'approve', player: p.id, ok: true })}>
                        ✔️ {t('tournament.approve')}
                      </KnsButton>
                      <KnsButton onClick={() => send({ type: 'approve', player: p.id, ok: false })}>✖️ {t('tournament.reject')}</KnsButton>
                    </>
                  }
                />
              ))}
            </KnsList>
          </div>
        </KnsSection>
      )}

      <KnsSection title={t('tournament.signup')} hint={[t('tournament.signupOpen', { n: joined.length, min }), ...hints].join(' · ')}>
        <div className="kns-tournament-list">
          <KnsList>
            {joined.map((p) => (
              <KnsListItem
                key={p.id}
                className={p.id === view.you ? 'kns-match-mine' : undefined}
                leading={<Avatar value={p.avatar} own={p.id === view.you} />}
                title={p.name}
                trailing={checkin ? (p.present ? '✅' : '⬜') : undefined}
                actions={
                  view.isLeader ? (
                    <>
                      {checkin && (
                        <KnsButton variant="quiet" aria-label={`${p.present ? t('tournament.checkoutOne') : t('tournament.checkinOne')}: ${p.name}`} onClick={() => send({ type: 'present', player: p.id, on: !p.present })}>
                          {p.present ? '↩' : '✔'}
                        </KnsButton>
                      )}
                      {/* Die Leitung kann online Einträge entfernen (SRV-C-3); sich selbst trägt sie mit „Austragen“ aus. */}
                      {p.id !== view.you && (
                        <KnsButton variant="quiet" aria-label={`${t('tournament.remove')}: ${p.name}`} onClick={() => send({ type: 'removeEntrant', player: p.id })}>
                          ✕
                        </KnsButton>
                      )}
                    </>
                  ) : undefined
                }
              />
            ))}
          </KnsList>
        </div>
      </KnsSection>
      <Wishes view={view} send={send} />
      {view.isLeader && supportsLateJoin(view.settings) && (
        <KnsSection>
          <LateJoinToggle view={view} send={send} />
          <TablePlayToggle view={view} send={send} />
        </KnsSection>
      )}
      {view.isLeader && <LeadershipSection view={view} code={code} state={state} send={send} />}

      {confirmStart && (
        <KnsConfirm
          title={t('console.tournament.startTitle')}
          text={t('tournament.startConfirm')}
          action={`🏁 ${t('tournament.start')}`}
          onCancel={() => setConfirmStart(false)}
          onConfirm={() => {
            setConfirmStart(false);
            send({ type: 'start' });
          }}
        />
      )}
      {invite && <LinkDialog title={t('tournament.invite')} link={pageLink(paths.tournament(code))} onClose={() => setInvite(false)} />}
    </>
  );
}

/** Teilnehmer vor Ort eintragen: ein Name je Zeile; das Feld leert sich, sobald die Namen angekommen sind. */
function EntrantForm({ view, send, label }: { view: TournamentView; send: Send; label: string }) {
  const [text, setText] = useState('');
  const count = view.players.filter((p) => !p.pair).length;
  useEffect(() => setText(''), [count]);
  const names = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return (
    <div className="kns-row kns-row-wide">
      <KnsField label={label} hint={t('tournament.namesHint')}>
        <textarea rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      </KnsField>
      <span className="kns-row-control">
        <KnsButton disabled={names.length === 0} onClick={() => send({ type: 'addEntrants', names })}>
          ➕ {t('tournament.add')}
        </KnsButton>
      </span>
    </div>
  );
}

/** Einschreibung vor Ort: Die Leitung trägt die Namen ein, Zuschauer sehen die Liste. */
export function LocalSignup({ view, code, state, send }: { view: TournamentView; code: string; state: TournamentState; send: Send }) {
  const [confirmStart, setConfirmStart] = useState(false);
  const caps = capsOf(view);
  const min = TOURNAMENT_MIN_PLAYERS[view.settings.format];
  const entrants = view.players.filter((p) => !p.pair);
  const count = view.settings.checkin ? entrants.filter((p) => p.present).length : entrants.length;
  return (
    <>
      {can(caps, 'entrants') && (
        <div className="kns-tournament-actions">
          <KnsButton variant="primary" size="l" disabled={count < min} onClick={() => setConfirmStart(true)}>
            🏁 {t('tournament.start')}
          </KnsButton>
        </div>
      )}
      <KnsSection title={t('tournament.entrants')} hint={t('tournament.entrantsCount', { n: count, min })}>
        <div className="kns-tournament-list">
          <KnsList>
            {entrants.map((p) => (
              <KnsListItem
                key={p.id}
                leading={<Avatar value={p.avatar} own={p.id === view.you} />}
                title={p.name}
                trailing={view.settings.checkin ? (p.present ? '✅' : '⬜') : undefined}
                actions={
                  <>
                    {view.settings.checkin && can(caps, 'checkin') && (
                      <KnsButton variant="quiet" aria-label={`${p.present ? t('tournament.checkoutOne') : t('tournament.checkinOne')}: ${p.name}`} onClick={() => send({ type: 'present', player: p.id, on: !p.present })}>
                        {p.present ? '↩' : '✔'}
                      </KnsButton>
                    )}
                    {can(caps, 'entrants') && (
                      <KnsButton variant="quiet" aria-label={`${t('tournament.remove')}: ${p.name}`} onClick={() => send({ type: 'removeEntrant', player: p.id })}>
                        ✕
                      </KnsButton>
                    )}
                  </>
                }
              />
            ))}
          </KnsList>
        </div>
        {can(caps, 'entrants') && <EntrantForm view={view} send={send} label={t('tournament.addEntrants')} />}
      </KnsSection>
      <Wishes view={view} send={send} />
      {can(caps, 'tools') && <LocalTools view={view} code={code} state={state} send={send} />}
      {confirmStart && (
        <KnsConfirm
          title={t('console.tournament.startTitle')}
          text={t('tournament.startConfirm')}
          action={`🏁 ${t('tournament.start')}`}
          onCancel={() => setConfirmStart(false)}
          onConfirm={() => {
            setConfirmStart(false);
            send({ type: 'start' });
          }}
        />
      )}
    </>
  );
}

/** Werkzeuge vor Ort in der Anmeldung: Zuschaulink, Helfer, Zeitplan, Leitung. */
export function LocalTools({ view, code, state, send }: { view: TournamentView; code: string; state: TournamentState; send: Send }) {
  return (
    <>
      <SpectatorSection view={view} code={code} send={isOfflineCode(code) ? undefined : send} />
      <HelpersSection view={view} code={code} send={send} />
      <ScheduleSection view={view} send={send} />
      <LeadershipSection view={view} code={code} state={state} send={send} />
    </>
  );
}

/** Zuschaulink, Beamer-Ansicht und Einbetten (vor Ort). */
export function SpectatorSection({ view, code, send }: { view: TournamentView; code: string; send?: Send }) {
  const [shown, setShown] = useState(false);
  const link = pageLink(paths.tournament(code));
  const embed = `<iframe src="${pageLink(paths.tournamentEmbed(code))}" title="${view.settings.name.replace(/"/g, '')}" width="100%" height="600" style="border:0" loading="lazy"></iframe>`;
  return (
    <KnsSection title={`👀 ${t('tournament.spectatorLink')}`} hint={view.settings.spectators ? t('tournament.spectatorHint') : t('tournament.noSpectators')}>
      {send && <KnsToggleRow label={t('console.tournament.spectators')} checked={view.settings.spectators === true} onChange={async (on) => { if (on && !(await askConfirm({ title: t('tournament.spectatorPrivacyTitle'), text: t('tournament.spectatorPrivacy'), action: t('tournament.spectatorPrivacyAction') }))) return; send({ type: 'setSpectators', on }); }} />}
      {view.settings.spectators && <KnsBanner>{t('tournament.spectatorPrivacy')}</KnsBanner>}
      {view.settings.spectators && <KnsActionRow label={t('tournament.spectatorLink')} action={t('console.tournament.showLink')} onAction={() => setShown(true)} />}
      <KnsLinkRow label={`📺 ${t('tournament.beamer')}`} hint={t('tournament.beamerHint')} href={paths.tournamentBeamer(code)} external />
      {view.settings.spectators && <KnsActionRow label={t('tournament.embedCopy')} hint={t('tournament.embedHint')} action="</>" onAction={() => void navigator.clipboard?.writeText(embed)} />}
      {shown && <LinkDialog title={t('tournament.spectatorLink')} link={link} onClose={() => setShown(false)} />}
    </KnsSection>
  );
}

/** Helferlinks: Wer einen öffnet, trägt Ergebnisse ein (Mitleitung: darf alles). */
export function HelpersSection({ view, code, send }: { view: TournamentView; code: string; send: Send }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<'helper' | 'coleader'>('helper');
  const [shown, setShown] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const count = view.helpers.length;
  useEffect(() => setName(''), [count]);
  const link = (helperCode: string) => `${pageLink(paths.tournament(code))}?helfer=${helperCode}`;
  const helper = view.helpers.find((h) => h.id === shown);
  return (
    <KnsSection title={`🤝 ${t('tournament.helpers')}`} hint={t('tournament.helpersHint')}>
      {view.helpers.length > 0 && (
        <div className="kns-tournament-list">
          <KnsList>
            {view.helpers.map((h) => (
              <KnsListItem
                key={h.id}
                leading="🤝"
                title={h.name}
                meta={`${t(h.role === 'coleader' ? 'tournament.role.coleader' : 'tournament.role.helper')} · ${t('tournament.devices', { n: h.devices })}`}
                onActivate={() => setShown(h.id)}
                label={`${h.name}: ${t('console.tournament.showLink')}`}
                actions={
                  <KnsButton variant="quiet" aria-label={`${t('tournament.remove')}: ${h.name}`} onClick={() => setRemoving({ id: h.id, name: h.name })}>
                    ✕
                  </KnsButton>
                }
              />
            ))}
          </KnsList>
        </div>
      )}
      <KnsTextRow label={t('tournament.helperName')} value={name} maxLength={30} onChange={setName} />
      <KnsChoiceRow<'helper' | 'coleader'>
        label={t('tournament.role')}
        value={role}
        onChange={setRole}
        choices={[
          { value: 'helper', label: t('tournament.role.helper') },
          { value: 'coleader', label: t('tournament.role.coleader') },
        ]}
      />
      <KnsActionRow label={t('console.tournament.addHelper')} action="➕" disabled={!name.trim()} onAction={() => send({ type: 'addHelper', name: name.trim(), role })} />
      {helper && <LinkDialog title={helper.name} link={link(helper.code)} onClose={() => setShown(null)} />}
      {removing && (
        <KnsConfirm
          title={t('tournament.removeHelperConfirm', { name: removing.name })}
          action={t('tournament.remove')}
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            send({ type: 'removeHelper', helper: removing.id });
            setRemoving(null);
          }}
        />
      )}
    </KnsSection>
  );
}

/** Zeitplan (Beginn, Minuten je Partie und Pause) und Schiedsrichter vor Ort. */
export function ScheduleSection({ view, send }: { view: TournamentView; send: Send }) {
  const current = view.schedule;
  const [start, setStart] = useState(() => clock(current?.start ?? Math.ceil(Date.now() / 900_000) * 900_000));
  const [matchMinutes, setMatchMinutes] = useState(current?.matchMinutes ?? 10);
  const [breakMinutes, setBreakMinutes] = useState(current?.breakMinutes ?? 2);
  const save = () => {
    const [h, m] = start.split(':').map(Number) as [number, number];
    const base = new Date(current?.start ?? Date.now());
    base.setHours(h, m, 0, 0);
    send({ type: 'setSchedule', schedule: { start: base.getTime(), matchMinutes, breakMinutes } });
  };
  return (
    <KnsSection title={`🕑 ${t('tournament.schedule')}`}>
      <div className="kns-row kns-row-wide">
        <KnsField label={t('tournament.schedule.start')}>
          <input type="time" value={start} onChange={(event) => setStart(event.target.value)} />
        </KnsField>
      </div>
      <KnsStepperRow label={t('tournament.schedule.match')} value={matchMinutes} min={1} max={240} onChange={setMatchMinutes} />
      <KnsStepperRow label={t('tournament.schedule.break')} value={breakMinutes} min={0} max={240} onChange={setBreakMinutes} />
      <KnsActionRow label={current ? t('tournament.schedule.update') : t('tournament.schedule.set')} action="🕑" disabled={!/^\d{2}:\d{2}$/.test(start)} onAction={save} />
      {current && <KnsActionRow label={t('console.tournament.scheduleRemove')} action={t('tournament.remove')} onAction={() => send({ type: 'setSchedule', schedule: null })} />}
      <KnsToggleRow label={t('tournament.referees')} checked={view.referees} onChange={(on) => send({ type: 'setReferees', on })} />
    </KnsSection>
  );
}

/** Kopieren, Vorlage, Leitung übertragen, Serie zuordnen – nur für die Hauptleitung (Kopieren für alle mit Werkzeugen). */
export function LeadershipSection({ view, code, state, send }: { view: TournamentView; code: string; state: TournamentState; send: Send }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [seriesLink, setSeriesLink] = useState('');
  const offline = isOfflineCode(code);
  const leader = view.isLeader && !view.helperRole;
  const copy = async (withEntrants: boolean) => {
    const profile = storage.loadProfile();
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      navigate(paths.tournament(await copyTournament(view, withEntrants, profile, t('tournament.copySuffix'))));
    } catch {
      setError(t('online.serverError'));
      setBusy(false);
    }
  };
  const issued = state.leaderCode;
  return (
    <>
      <KnsSection title={`📋 ${t('tournament.copyTitle')}`}>
        <KnsActionRow label={t('tournament.copyPlain')} action="📋" disabled={busy} onAction={() => void copy(false)} />
        {isLocalView(view) && <KnsActionRow label={t('tournament.copyWithEntrants')} action="📋" disabled={busy} onAction={() => void copy(true)} />}
        <KnsActionRow label={`📑 ${t('tournament.saveTemplate')}`} action={t('console.tournament.save')} onAction={() => setTemplateName(view.settings.name)} />
        {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      </KnsSection>
      {leader && !offline && (
        <KnsSection title={`🔑 ${t('tournament.transferTitle')}`} hint={t('tournament.transferHint')}>
          <KnsActionRow
            label={issued ? t('tournament.transferNew') : t('tournament.transferStart')}
            action="🔑"
            onAction={() => {
              send({ type: 'leaderCode' });
              setTransfer(true);
            }}
          />
          {issued && <KnsActionRow label={t('console.tournament.transferShow')} hint={t('tournament.transferUntil', { time: new Date(issued.expiresAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) })} action={t('console.tournament.showLink')} onAction={() => setTransfer(true)} />}
        </KnsSection>
      )}
      {leader && (
        <KnsSection title={`📈 ${t('series.attachTitle')}`} hint={offline ? t('series.offlineNote') : view.series ? undefined : t('series.attachHint')}>
          {view.series ? (
            <>
              <KnsLinkRow label={t('series.attached', { code: view.series })} value={t('series.open')} href={paths.series(view.series)} />
              <KnsActionRow label={t('series.detach')} action={t('series.detach')} onAction={() => send({ type: 'detachSeries' })} />
            </>
          ) : (
            <>
              <KnsTextRow label={t('series.attachPlaceholder')} value={seriesLink} maxLength={40} onChange={setSeriesLink} />
              <KnsActionRow label={t('series.attach')} action="📈" disabled={!seriesLink.trim()} onAction={() => send({ type: 'attachSeries', link: seriesLink })} />
            </>
          )}
        </KnsSection>
      )}
      {templateName !== null && (
        <KnsDialog
          title={`📑 ${t('tournament.saveTemplate')}`}
          size="s"
          onClose={() => setTemplateName(null)}
          actions={
            <KnsButton
              variant="primary"
              disabled={!templateName.trim()}
              onClick={() => {
                saveAsTemplate(view, templateName);
                setTemplateName(null);
              }}
            >
              {t('console.tournament.save')}
            </KnsButton>
          }
        >
          <KnsSection>
            <KnsTextRow label={t('tournament.templateName')} value={templateName} maxLength={40} onChange={setTemplateName} />
          </KnsSection>
        </KnsDialog>
      )}
      {transfer && issued && (
        <LinkDialog title={t('tournament.transferTitle')} link={`${pageLink(paths.tournament(code))}?leitung=${issued.code}`} onClose={() => setTransfer(false)}>
          <KnsCode value={issued.code} label={t('tournament.transferTitle')} copy={false} />
          <KnsInfoRow label={t('console.tournament.validUntil')} value={new Date(issued.expiresAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} />
        </LinkDialog>
      )}
    </>
  );
}

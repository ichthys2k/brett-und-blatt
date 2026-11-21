import { seriesCsv, type PointScheme, type SeriesView } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsCode, KnsConfirm, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsSplit, KnsTextRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t, type MessageKey } from '../i18n';
import { navigate, paths } from '../lib/router';
import { deleteSeries, issueSeriesTransfer, manageSeries, type SeriesAction } from '../lib/seriesServer';
import { seriesLinks, seriesTransferLink, useSeries } from '../lib/useSeries';
import { ConsoleFrame } from './ConsoleFrame';
import { LinkDialog } from './tournament/TournamentSetup';

type Tab = 'standings' | 'tournaments' | 'lead';
const ICONS: Record<Tab, string> = { standings: '📊', tournaments: '🏆', lead: '🛠' };

/**
 * Serienseite der Konsole (#647, U10c), Muster „Detail mit Kategorien“ wie die Turnierseite: Wertung (Tabelle),
 * Turniere der Serie und – nur für die Leitung – Leitung. „Teilen“ im Kopf öffnet Link, QR-Code und Einbetten. Laden
 * und Übergabelink über `lib/useSeries.ts`, wie auf der klassischen Seite.
 */
export function ConsoleSeries({ code, leader }: { code: string; leader?: string }) {
  const { view, takeError, load } = useSeries(code, leader);
  const [tab, setTab] = useState<Tab>('standings');
  const [sharing, setSharing] = useState(false);
  const title = typeof view === 'object' && view ? view.name : t('series.title');
  const shareButton = (
    <KnsButton variant="quiet" onClick={() => setSharing(true)}>
      🔗 {t('series.share')}
    </KnsButton>
  );
  let content: React.ReactNode;
  if (view === undefined) content = <KnsEmpty icon="⏳" title={t('online.connecting')} />;
  else if (view === null) content = <KnsEmpty icon="📈" title={t('series.notFound')} />;
  else if (view === 'failed') content = <KnsEmpty icon="⚠️" title={t('online.serverError')} />;
  else {
    const tabs: Tab[] = ['standings', 'tournaments', ...(view.isLeader ? (['lead'] as Tab[]) : [])];
    const current = tabs.includes(tab) ? tab : 'standings';
    content = (
      <>
        {takeError && <KnsBanner tone="danger">{takeError}</KnsBanner>}
        <KnsSplit label={t('series.title')} nav={tabs.map((id) => ({ id, icon: ICONS[id], label: t(`console.series.tab.${id}` as MessageKey) }))} current={current} onSelect={(id) => setTab(id as Tab)}>
          <div className="kns-tournament-body">
            {current === 'standings' && <Standings view={view} />}
            {current === 'tournaments' && <Tournaments view={view} />}
            {current === 'lead' && <Manage view={view} onChanged={load} />}
            <p className="kns-tournament-notes">{t('series.keep', { date: new Date(view.expiresAt).toLocaleDateString('de-DE') })}</p>
          </div>
        </KnsSplit>
      </>
    );
  }
  const { link, iframe } = seriesLinks(code);
  return (
    <ConsoleFrame tab="online">
      <KnsPage title={`📈 ${title}`} subtitle={t('series.subtitle')} actions={typeof view === 'object' && view ? shareButton : undefined} className="kns-tournament">
        {content}
        {sharing && (
          <LinkDialog title={t('series.share')} link={link} onClose={() => setSharing(false)}>
            <KnsActionRow label={t('tournament.embedCopy')} hint={t('tournament.embedHint')} action="</>" onAction={() => void navigator.clipboard?.writeText(iframe)} />
          </LinkDialog>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}

/** Gesamtwertung als Tabelle mit „CSV kopieren“. */
function Standings({ view }: { view: SeriesView }) {
  if (view.standings.length === 0) return <KnsEmpty icon="📊" title={t('series.empty')} />;
  return (
    <KnsSection title={t('console.series.tab.standings')} hint={view.scheme === 'f1' ? t('tournament.seriesF1') : t('tournament.seriesLinear')}>
      <div className="kns-scroll-x">
        <table className="kns-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{t('tournament.seriesName')}</th>
              <th scope="col">{t('tournament.seriesCount')}</th>
              <th scope="col">{t('tournament.seriesPoints')}</th>
              <th scope="col">{t('tournament.seriesBest')}</th>
              <th scope="col">Elo</th>
            </tr>
          </thead>
          <tbody>
            {view.standings.map((row, i) => (
              <tr key={`${row.name}-${i}`}>
                <td className={i < 3 ? 'kns-table-up' : undefined}>{i + 1}</td>
                <td>{row.name}</td>
                <td>{row.tournaments}</td>
                <td>
                  <strong>{row.points}</strong>
                </td>
                <td>{row.best || '–'}</td>
                <td>{row.elo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <KnsActionRow label={t('tournament.seriesCopy')} action="📋" onAction={() => void navigator.clipboard?.writeText(seriesCsv(view.standings))} />
    </KnsSection>
  );
}

/** Die Turniere der Serie; A öffnet die Turnierseite. */
function Tournaments({ view }: { view: SeriesView }) {
  if (view.tournaments.length === 0) return <KnsEmpty icon="🏆" title={t('console.series.noTournaments')} />;
  return (
    <KnsSection title={t('series.tournaments')}>
      <div className="kns-tournament-list">
        <KnsList>
          {view.tournaments.map((entry) => (
            <KnsListItem key={entry.code} leading="🏆" title={entry.name} meta={`${t('series.players', { n: entry.players })} · ${new Date(entry.at).toLocaleDateString('de-DE')}`} href={paths.tournament(entry.code)} trailing="›" />
          ))}
        </KnsList>
      </div>
    </KnsSection>
  );
}

/** Verwaltung nur für die Leitung der Serie. */
function Manage({ view, onChanged }: { view: SeriesView; onChanged: () => Promise<void> }) {
  const [name, setName] = useState(view.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState<{ code: string; name: string } | null>(null);
  const [transfer, setTransfer] = useState<{ code: string; expiresAt: number } | null>(null);
  const run = async (action: SeriesAction) => {
    setBusy(true);
    setError(await manageSeries(view.code, action));
    await onChanged();
    setBusy(false);
  };
  const issueTransfer = async () => {
    const result = await issueSeriesTransfer(view.code);
    if ('error' in result) setError(result.error);
    else {
      setError(null);
      setTransfer(result);
    }
  };
  return (
    <>
      <KnsSection title={`🔑 ${t('series.linkTitle')}`} hint={t('series.linkHint')}>
        <div className="kns-row kns-row-wide">
          <KnsCode className="kns-code-long" value={view.link ?? ''} label={t('series.linkTitle')} />
        </div>
        <KnsActionRow label={t('series.newKey')} action="♻️" disabled={busy} onAction={() => void run({ action: 'newKey' })} />
      </KnsSection>
      <KnsSection title={`🛠️ ${t('series.manage')}`}>
        <KnsTextRow label={t('series.name')} value={name} maxLength={40} onChange={setName} />
        <KnsActionRow label={t('console.series.rename')} action={t('series.save')} disabled={busy || !name.trim() || name.trim() === view.name} onAction={() => void run({ action: 'rename', name })} />
        <KnsChoiceRow<PointScheme>
          label={t('tournament.seriesScheme')}
          value={view.scheme}
          disabled={busy}
          onChange={(scheme) => void run({ action: 'scheme', scheme })}
          choices={[
            { value: 'linear', label: t('tournament.seriesLinear') },
            { value: 'f1', label: t('tournament.seriesF1') },
          ]}
        />
        <KnsActionRow label={`⏳ ${t('series.extend')}`} action="⏳" disabled={busy} onAction={() => void run({ action: 'extend' })} />
      </KnsSection>
      {view.tournaments.length > 0 && (
        <KnsSection title={t('console.series.removeTitle')}>
          <div className="kns-tournament-list">
            <KnsList>
              {view.tournaments.map((entry) => (
                <KnsListItem
                  key={entry.code}
                  title={entry.name}
                  actions={
                    <KnsButton variant="quiet" disabled={busy} aria-label={`${t('series.remove')}: ${entry.name}`} onClick={() => setRemoving({ code: entry.code, name: entry.name })}>
                      ✕ {t('series.remove')}
                    </KnsButton>
                  }
                />
              ))}
            </KnsList>
          </div>
        </KnsSection>
      )}
      {view.org ? (
        <KnsBanner>🏛️ {t('console.series.org')}</KnsBanner>
      ) : (
        <KnsSection title={`🔑 ${t('series.transferTitle')}`} hint={t('series.transferHint')}>
          <KnsActionRow label={transfer ? t('tournament.transferNew') : t('tournament.transferStart')} action="🔑" onAction={() => void issueTransfer()} />
        </KnsSection>
      )}
      <KnsSection>
        <KnsActionRow label={`🗑️ ${t('series.delete')}`} action={t('series.delete')} variant="danger" disabled={busy} onAction={() => setDeleting(true)} />
      </KnsSection>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}

      {transfer && (
        <LinkDialog title={t('series.transferTitle')} link={seriesTransferLink(view.code, transfer.code)} onClose={() => setTransfer(null)}>
          <KnsCode value={transfer.code} label={t('series.transferTitle')} copy={false} />
          <KnsInfoRow label={t('console.tournament.validUntil')} value={new Date(transfer.expiresAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} />
        </LinkDialog>
      )}
      {removing && (
        <KnsConfirm
          title={`${t('series.remove')}: ${removing.name}`}
          text={t('console.series.removeText')}
          action={t('series.remove')}
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const target = removing.code;
            setRemoving(null);
            void run({ action: 'remove', tournament: target });
          }}
        />
      )}
      {deleting && (
        <KnsConfirm
          title={t('series.delete')}
          text={t('series.deleteConfirm', { name: view.name })}
          action={`🗑️ ${t('series.delete')}`}
          danger
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            setDeleting(false);
            const failure = await deleteSeries(view.code);
            if (failure) setError(failure);
            else navigate(paths.tournaments);
          }}
        />
      )}
    </>
  );
}

import { seriesCsv, type SeriesView } from '@brett-und-blatt/online';
import { Button } from '../components/controls';
import { t } from '../i18n';
import { paths } from '../lib/router';
import { useSeries } from '../lib/useSeries';

/**
 * Einbettung einer Serie (#205): die gemeinsame Rangliste zum Einbetten in eine andere Seite (iframe), ohne Bedienung.
 * Die Serienseite selbst ist seit #697 nur noch der Konsolen-Bildschirm (`console/ConsoleSeries.tsx`).
 */
export function SeriesEmbedScreen({ code }: { code: string }) {
  const { view } = useSeries(code);
  const body =
    view === undefined ? (
      <p className="text-sm text-muted">{t('online.connecting')}</p>
    ) : view === null ? (
      <p className="text-sm text-muted">{t('series.notFound')}</p>
    ) : view === 'failed' ? (
      <p role="alert" className="text-sm text-danger">{t('online.serverError')}</p>
    ) : (
      <Standings view={view} />
    );
  return (
    <div className="mx-auto max-w-3xl space-y-3 p-3">
      {typeof view === 'object' && view && <h1 className="truncate text-xl font-bold">📈 {view.name}</h1>}
      {body}
      <p className="text-center text-xs text-muted">
        <a className="underline" href={`${window.location.origin}${window.location.pathname}${paths.series(code)}`} target="_blank" rel="noopener">
          {t('tournament.embedMore')}
        </a>
      </p>
    </div>
  );
}

function Standings({ view }: { view: SeriesView }) {
  if (view.standings.length === 0) return <p className="text-sm text-muted">{t('series.empty')}</p>;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-2">#</th>
              <th>{t('tournament.seriesName')}</th>
              <th className="px-2 text-right">{t('tournament.seriesCount')}</th>
              <th className="px-2 text-right">{t('tournament.seriesPoints')}</th>
              <th className="px-2 text-right">{t('tournament.seriesBest')}</th>
              <th className="pl-2 text-right">Elo</th>
            </tr>
          </thead>
          <tbody>
            {view.standings.map((row, i) => (
              <tr key={`${row.name}-${i}`} className="border-t border-line">
                <td className="py-1 pr-2 tabular-nums">{i + 1}</td>
                <td className="font-medium">{row.name}</td>
                <td className="px-2 text-right tabular-nums">{row.tournaments}</td>
                <td className="px-2 text-right font-semibold tabular-nums">{row.points}</td>
                <td className="px-2 text-right tabular-nums">{row.best || '–'}</td>
                <td className="pl-2 text-right tabular-nums">{row.elo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">{view.scheme === 'f1' ? t('tournament.seriesF1') : t('tournament.seriesLinear')}</p>
      <Button className="w-full" onClick={() => navigator.clipboard?.writeText(seriesCsv(view.standings))}>
        📋 {t('tournament.seriesCopy')}
      </Button>
    </div>
  );
}
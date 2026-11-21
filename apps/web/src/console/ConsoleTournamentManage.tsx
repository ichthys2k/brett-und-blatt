import { KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../i18n';
import { navigate, paths } from '../lib/router';
import { seriesCsv, type PointScheme, type SeriesRow } from '../lib/series';
import { createSeries } from '../lib/seriesServer';
import type { KnownTournament, Profile, TournamentTemplate } from '../lib/storage';
import { createFromTemplate, deleteTournaments, evaluateSeries, forgetTournaments, missingTournaments } from '../lib/tournamentManage';
import { useCreatorGroups } from '../lib/useTournamentDraft';

/*
 * Verwalten der eigenen Turniere in der Konsole (#645): Aufräumen, Vorlage verwenden, Serie anlegen und Serie
 * auswerten – jeweils als Fenster aus Zeilen. Die Abläufe kommen aus `lib/tournamentManage.ts`, gemeinsam mit der
 * klassischen Seite.
 */

const SCHEMES: { value: PointScheme; label: string }[] = [
  { value: 'linear', label: t('tournament.seriesLinear') },
  { value: 'f1', label: t('tournament.seriesF1') },
];

/** Aufräumen: mehrere auswählen, aus der Liste entfernen oder für alle löschen (mit Rückfrage). */
export function TidyDialog({ known, profile, onChanged, onClose }: { known: KnownTournament[]; profile: Profile; onChanged: () => void; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'remove' | 'delete'>(null);
  const forget = (codes: string[]) => {
    forgetTournaments(codes);
    setPicked((list) => list.filter((code) => !codes.includes(code)));
    onChanged();
  };
  const run = async () => {
    const kind = confirm;
    setConfirm(null);
    if (kind === 'remove') return forget(picked);
    setBusy(true);
    const { counts, done } = await deleteTournaments(picked, profile);
    forget(done);
    setNote(t('tournament.tidyResult', counts));
    setBusy(false);
  };
  const removeMissing = async () => {
    setBusy(true);
    const missing = await missingTournaments(known);
    forget(missing);
    setNote(t('tournament.tidyMissingResult', { n: missing.length }));
    setBusy(false);
  };
  return (
    <KnsDialog
      title={`🧹 ${t('tournament.tidy')}`}
      size="m"
      onClose={onClose}
      actions={
        <>
          <KnsButton disabled={busy || picked.length === 0} onClick={() => setConfirm('remove')}>
            {t('tournament.tidyRemove', { n: picked.length })}
          </KnsButton>
          <KnsButton variant="danger" disabled={busy || picked.length === 0} onClick={() => setConfirm('delete')}>
            {t('tournament.tidyDelete', { n: picked.length })}
          </KnsButton>
        </>
      }
    >
      <div className="kns-manage">
        <div className="kns-manage-buttons">
          <KnsButton disabled={busy} onClick={() => setPicked(known.map((item) => item.code))}>
            {t('tournament.tidyAll')}
          </KnsButton>
          <KnsButton disabled={busy} onClick={() => setPicked(known.filter((item) => item.phase === 'finished').map((item) => item.code))}>
            {t('tournament.tidyFinished')}
          </KnsButton>
          <KnsButton disabled={busy} onClick={() => void removeMissing()}>
            {t('tournament.tidyMissing')}
          </KnsButton>
        </div>
        <KnsSection>
          {known.map((item) => (
            <KnsToggleRow
              key={item.code}
              label={`${item.name || item.code}${item.leader ? ' · 👑' : ''}${item.phase === 'finished' ? ' · ✔️' : ''}`}
              checked={picked.includes(item.code)}
              onChange={(on) => setPicked((list) => (on ? [...list, item.code] : list.filter((code) => code !== item.code)))}
            />
          ))}
        </KnsSection>
        {busy && <KnsBanner>{t('tournament.tidyBusy')}</KnsBanner>}
        {note && <KnsBanner tone="success">{note}</KnsBanner>}
      </div>
      {confirm && (
        <KnsDialog
          title={confirm === 'remove' ? t('console.tournaments.removeTitle', { n: picked.length }) : t('console.tournaments.deleteTitle', { n: picked.length })}
          size="s"
          onClose={() => setConfirm(null)}
          actions={
            <>
              <KnsButton data-bub-autofocus onClick={() => setConfirm(null)}>
                {t('console.options.cancel')}
              </KnsButton>
              <KnsButton variant={confirm === 'delete' ? 'danger' : 'primary'} onClick={() => void run()}>
                {confirm === 'remove' ? t('tournament.tidyRemove', { n: picked.length }) : t('tournament.tidyDelete', { n: picked.length })}
              </KnsButton>
            </>
          }
        >
          <p>{confirm === 'remove' ? t('console.tournaments.removeHint') : t('console.tournaments.deleteHint')}</p>
        </KnsDialog>
      )}
    </KnsDialog>
  );
}

/** Neues Turnier aus einer Vorlage: Name bestätigen, anlegen, zur Turnierseite. */
export function TemplateDialog({ template, profile, onClose }: { template: TournamentTemplate; profile: Profile; onClose: () => void }) {
  const [name, setName] = useState(template.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      navigate(paths.tournament(await createFromTemplate(template, name, profile)));
    } catch {
      setError(t('online.serverError'));
      setBusy(false);
    }
  };
  return (
    <KnsDialog
      title={`📑 ${template.name}`}
      size="s"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
          🏆 {t('tournament.create')}
        </KnsButton>
      }
    >
      <KnsSection>
        <KnsTextRow label={t('tournament.templateName')} value={name} maxLength={40} onChange={setName} />
      </KnsSection>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsDialog>
  );
}

/** Serie auf dem Server anlegen (#205): Name, Punkte nach Platz, Gruppe. */
export function SeriesCreateDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [scheme, setScheme] = useState<PointScheme>('linear');
  const groups = useCreatorGroups();
  const [org, setOrg] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      navigate(paths.series(await createSeries(name, scheme, org || undefined)));
    } catch {
      setError(t('online.serverError'));
      setBusy(false);
    }
  };
  return (
    <KnsDialog
      title={`📈 ${t('series.create')}`}
      size="m"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
          {t('series.create')}
        </KnsButton>
      }
    >
      <KnsSection hint={t('series.createHint')}>
        <KnsTextRow label={t('series.createName')} value={name} maxLength={40} onChange={setName} />
        <KnsChoiceRow<PointScheme> label={t('tournament.seriesScheme')} value={scheme} onChange={setScheme} choices={SCHEMES} />
        {groups.length > 0 && (
          <KnsChoiceRow label="Gruppe (Verein oder Schule)" value={org} mode="dialog" onChange={setOrg} choices={[{ value: '', label: 'Keine Gruppe – nur ich leite' }, ...groups.map((group) => ({ value: group.code, label: group.name }))]} />
        )}
      </KnsSection>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsDialog>
  );
}

/** Serie auswerten (Stufe 5): Turniere in zeitlicher Reihenfolge wählen, Rangliste im Browser berechnen. */
export function SeriesEvalDialog({ known, profile, onClose }: { known: KnownTournament[]; profile: Profile; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [scheme, setScheme] = useState<PointScheme>('linear');
  const [rows, setRows] = useState<SeriesRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setNote(null);
    setRows(null);
    const result = await evaluateSeries(picked, scheme, profile);
    setRows(result.rows);
    setNote(result.skipped > 0 ? t('tournament.seriesSkipped', { n: result.skipped }) : null);
    setBusy(false);
  };
  return (
    <KnsDialog
      title={`📈 ${t('tournament.series')}`}
      size="l"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" disabled={busy || picked.length === 0} onClick={() => void run()}>
          {busy ? t('tournament.tidyBusy') : t('tournament.seriesRun', { n: picked.length })}
        </KnsButton>
      }
    >
      <div className="kns-manage">
        <KnsSection hint={t('tournament.seriesAbout')}>
          {[...known].reverse().map((item) => {
            const at = picked.indexOf(item.code);
            return (
              <KnsToggleRow
                key={item.code}
                label={`${at >= 0 ? `${at + 1}. ` : ''}${item.name || item.code}`}
                checked={at >= 0}
                onChange={(on) => setPicked((list) => (on ? [...list, item.code] : list.filter((code) => code !== item.code)))}
              />
            );
          })}
        </KnsSection>
        <KnsSection>
          <KnsChoiceRow<PointScheme> label={t('tournament.seriesScheme')} value={scheme} onChange={setScheme} choices={SCHEMES} />
        </KnsSection>
        {note && <KnsBanner>{note}</KnsBanner>}
        {rows && rows.length === 0 && <KnsBanner>{t('tournament.seriesEmpty')}</KnsBanner>}
        {rows && rows.length > 0 && (
          <KnsSection title={t('console.tournaments.standings')}>
            <table className="kns-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('tournament.table.player')}</th>
                  <th scope="col">{t('tournament.seriesCount')}</th>
                  <th scope="col">{t('tournament.table.points')}</th>
                  <th scope="col">Elo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.name}>
                    <td>{index + 1}</td>
                    <td>{row.name}</td>
                    <td>{row.tournaments}</td>
                    <td>
                      <strong>{row.points}</strong>
                    </td>
                    <td>{row.elo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="kns-manage-buttons">
              <KnsButton onClick={() => void navigator.clipboard?.writeText(seriesCsv(rows))}>{t('tournament.seriesCopy')}</KnsButton>
            </div>
          </KnsSection>
        )}
      </div>
    </KnsDialog>
  );
}

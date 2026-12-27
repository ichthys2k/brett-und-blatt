import { useSyncState, deletePasskeyBackup } from '@brett-und-blatt/ui/sync';
import { askAlert, askConfirm, askText, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { accountLabel, accountProviders, linkedAccounts, startAccount } from '../../lib/accountLogin';
import { cancelDeletion, deletionOverview, runDeletion, useDeletion, type DeletionOverview } from '../../lib/passDelete';
import { downloadPassData } from '../../lib/passExport';
import { checkPin } from '../../lib/passLock';
import { passBook } from '../../lib/passes';
import { removePassCompletely } from '../../lib/passRemove';
import { passServer } from '../../lib/playerPass';
import { GAME_SERVER } from '../../lib/server';

/*
 * Ich → Pass → „Meine Daten“ (#2574): Datenexport, „Nur von diesem Gerät entfernen“ und „Pass überall löschen“ mit
 * Übersicht vorher, ausdrücklicher zweiter Bestätigung und Ergebnisliste.
 */

const activeEntry = () => passBook.list().find((entry) => entry.id === passBook.activeId());

/** Hat der Pass eine Geräte-PIN, muss sie auch hier stimmen (wie in „Wer spielt?“). */
async function pinAllowed(): Promise<boolean> {
  const lock = activeEntry()?.lock;
  if (!lock) return true;
  const pin = await askText({ title: 'PIN dieses Passes', text: 'Gib die Geräte-PIN dieses Passes ein.', secret: true });
  if (pin === null) return false;
  if (await checkPin(lock, pin)) return true;
  await askAlert('Die PIN stimmt nicht. Es wurde nichts gelöscht.');
  return false;
}

/** Knopf und Stand des Datenexports. */
function ExportRow({ label = 'Meine Daten herunterladen' }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <>
      <KnsActionRow
        label={label}
        hint="Eine ZIP-Datei mit einer lesbaren Übersicht und allen Daten dieses Passes, ohne Zugangscodes und PINs."
        action={busy ? '…' : '📦'}
        disabled={busy}
        onAction={() => {
          setBusy(true);
          setError(false);
          void downloadPassData()
            .catch(() => setError(true))
            .finally(() => setBusy(false));
        }}
      />
      {error && <KnsBanner tone="danger">Die Datei ließ sich nicht erstellen. Bitte noch einmal versuchen.</KnsBanner>}
    </>
  );
}

const MARK = { ok: '✓', fehler: '✗', offen: '…' } as const;

function Results() {
  const { running, results } = useDeletion();
  return (
    <KnsSection
      title={running ? 'Wird gelöscht …' : 'Noch nicht fertig'}
      hint={running ? 'Bitte die App offen lassen.' : 'Offene Schritte laufen später von selbst weiter, sobald wieder Netz da ist. Solange wird nichts mehr gesichert.'}
    >
      {results.map((step) => (
        <KnsInfoRow key={step.id} label={step.label} hint={step.message} value={MARK[step.status]} />
      ))}
      {!running && (
        <>
          <KnsActionRow label="Noch einmal versuchen" action="↻" variant="primary" onAction={() => void runDeletion()} />
          <KnsActionRow
            label="Löschen abbrechen"
            hint="Was schon gelöscht ist, bleibt gelöscht."
            action="✕"
            onAction={() => cancelDeletion()}
          />
        </>
      )}
    </KnsSection>
  );
}

/** Schlösser, die eine Handlung der Person brauchen. */
function ManualLocks() {
  const sync = useSyncState();
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof accountProviders>>>([]);
  const [passkeyDone, setPasskeyDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void accountProviders()
      .then((found) => alive && setProviders(found))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const linked = linkedAccounts().filter((item) => providers.includes(item.provider));
  if (linked.length === 0 && sync.passkeys.length === 0) return null;
  return (
    <KnsSection title="Vorher selbst erledigen" hint="Dafür musst du dich noch einmal ausweisen. Ohne diesen Schritt verfällt ein solches Schloss erst nach 400 Tagen ohne Nutzung.">
      {linked.map((item) => (
        <KnsActionRow
          key={item.provider}
          label={`Verknüpfung mit ${accountLabel(item.provider)} lösen`}
          hint="Du meldest dich dort an und kommst zurück. Danach hier weitermachen."
          action="🔓"
          onAction={() => void startAccount('unlink', item.provider).catch(() => setError('Keine Verbindung zum Spieleserver.'))}
        />
      ))}
      {sync.passkeys.length > 0 && (
        <KnsActionRow
          label="Passkey-Schloss löschen"
          hint={passkeyDone ? 'Gelöscht. Den Passkey selbst kannst du in deinem Gerät entfernen.' : 'Je Passkey einmal tippen.'}
          action={passkeyDone ? '✓' : '🔑'}
          disabled={sync.busy}
          onAction={() => void deletePasskeyBackup(passServer).then((ok) => (ok ? setPasskeyDone(true) : setError('Das Passkey-Schloss ließ sich nicht löschen.')))}
        />
      )}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const { pending } = useDeletion();
  const [overview, setOverview] = useState<DeletionOverview | null>(null);
  useEffect(() => {
    if (pending) return;
    let alive = true;
    void deletionOverview().then((found) => alive && setOverview(found));
    return () => {
      alive = false;
    };
  }, [pending]);

  async function confirm() {
    const sure = await askConfirm({
      title: 'Wirklich überall löschen?',
      text: 'Das lässt sich nicht rückgängig machen. Rettungskarte, Rettungscode und andere Geräte öffnen den Pass danach nicht mehr.',
      action: 'Endgültig löschen',
      danger: true,
    });
    if (sure && (await pinAllowed())) void runDeletion();
  }

  const blocked = (overview?.blockers.length ?? 0) > 0;
  return (
    <KnsDialog
      title="Pass überall löschen"
      size="l"
      onClose={onClose}
      actions={
        <>
          <KnsButton onClick={onClose}>Schließen</KnsButton>
          {!pending && (
            <KnsButton variant="danger" disabled={!overview || blocked} onClick={() => void confirm()}>
              Weiter zum Löschen
            </KnsButton>
          )}
        </>
      }
    >
      {pending ? (
        <Results />
      ) : !overview ? (
        <p className="kns-row-hint">Wird nachgesehen, was zu deinem Pass gehört …</p>
      ) : (
        <>
          {overview.blockers.map((text) => (
            <KnsBanner key={text} tone="warning">
              {text}
            </KnsBanner>
          ))}
          {overview.offline && <KnsBanner tone="warning">Der Spieleserver ist nicht erreichbar. Gelöscht wird erst vollständig, wenn wieder Netz da ist.</KnsBanner>}
          {overview.childPasses > 0 && (
            <KnsBanner tone="warning">
              In diesem Pass liegen {overview.childPasses} Klassenausweise von Kindern. Die Karten gelten weiter, du kannst sie danach aber nicht mehr ändern oder neu ausstellen.
            </KnsBanner>
          )}
          <KnsSection title="Das wird gelöscht">
            <KnsInfoRow label="Sicherungen, PIN-Schloss und alles auf diesem Gerät" value="✓" />
            <KnsInfoRow label="Freundschaften" value={String(overview.friends)} />
            <KnsInfoRow label="Mitgliedschaft in Klassen" value={String(overview.classes)} />
            <KnsInfoRow label="Mitgliedschaft in Schulen und Vereinen" value={String(overview.orgs)} />
            <KnsInfoRow label="Dein Name in Turnieren und ihren Serien" value={String(overview.tournaments)} />
            <KnsInfoRow label="Geteilte Links, eigene Bibliothekspakete, gespeicherte Welten, Briefkasten, Ranglisteneintrag" value="✓" />
          </KnsSection>
          <KnsSection title="Das bleibt ohne deinen Namen">
            <KnsInfoRow label="Turniere und Serien" hint="Deine Ergebnisse stehen dort als „Gelöschter Pass“." value="" />
            <KnsInfoRow label="Gemeinsame Summen" hint="Etwa Klassenziele: Sie bleiben bestehen." value="" />
          </KnsSection>
          <KnsSection title="Das lässt sich nicht zurückholen">
            <KnsInfoRow label="Was andere schon haben" hint="Heruntergeladenes, Kopien, Fotos und Ausdrucke bleiben bei ihnen." value="" />
            <KnsInfoRow label="Einträge bei Freunden" hint="Dein Name und Bild bleiben in ihrer Freundesliste, bis sie den Eintrag dort entfernen." value="" />
            <KnsInfoRow label="Offene Online-Tische" hint="Sie verfallen nach spätestens drei Tagen." value="" />
          </KnsSection>
          <KnsSection title="Vorher mitnehmen" hint="Auch deine eigenen Lernpakete sind darin.">
            <ExportRow />
          </KnsSection>
          <ManualLocks />
        </>
      )}
    </KnsDialog>
  );
}

export function ConsolePassData() {
  const { pending } = useDeletion();
  const [open, setOpen] = useState(false);
  const entry = activeEntry();

  async function removeHere() {
    if (!entry) return;
    const sure = await askConfirm({
      title: t('passes.remove'),
      text: entry.hasCode || entry.guest ? t('passes.removeConfirm') : t('passes.removeNoCode'),
      action: t('passes.remove'),
      danger: true,
    });
    if (sure && (await pinAllowed())) await removePassCompletely(entry.id);
  }

  return (
    <KnsSection title="Meine Daten">
      <ExportRow />
      {entry && <KnsActionRow label={t('passes.remove')} hint="Auf dem Server und auf anderen Geräten bleibt alles erhalten." action="📤" onAction={() => void removeHere()} />}
      {GAME_SERVER && (
        <KnsActionRow
          label="Pass überall löschen"
          hint={pending ? 'Noch nicht fertig: hier weitermachen.' : 'Vom Server und von diesem Gerät. Vorher siehst du, was passiert.'}
          action="🗑️"
          variant="danger"
          onAction={() => setOpen(true)}
        />
      )}
      {open && <DeleteDialog onClose={() => setOpen(false)} />}
    </KnsSection>
  );
}

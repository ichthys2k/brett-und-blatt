import type { Worksheet } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsDialog } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { QrCode } from '../../components/OnlineParts';
import { sharedSheetKey, sheetLink, shareWorksheet, stopWorksheetShare } from '../../lib/worksheetShare';

/* „An Kinder geben“ (#2247, Etappe 6): Blatt verschlüsselt ablegen, Link und QR-Code zeigen. Hochgeladen wird erst auf Knopfdruck. */

export function ShareSheetDialog({ sheet, onClose }: { sheet: Worksheet; onClose: () => void }) {
  const [key, setKey] = useState(() => sharedSheetKey(sheet.id));
  const [version, setVersion] = useState<'A' | 'B'>('A');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone?: 'warning'; text: string } | null>(null);
  const [copied, setCopied] = useState('');
  const link = key ? sheetLink(key, sheet.versions === 2 ? version : 'A') : '';
  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch {
      setMessage({ tone: 'warning', text: failed });
    } finally {
      setBusy(false);
    }
  };
  const share = () =>
    run(async () => {
      const update = key !== null;
      setKey(await shareWorksheet(sheet));
      if (update) setMessage({ text: 'Der Link zeigt jetzt den aktuellen Stand.' });
    }, 'Das ging nicht. Prüfe die Verbindung und versuche es noch einmal.');
  return (
    <KnsDialog
      title="An Kinder geben"
      size="m"
      onClose={onClose}
      actions={
        <>
          {key && (
            <KnsButton
              variant="danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await stopWorksheetShare(sheet.id);
                  setKey(null);
                }, 'Das Teilen ließ sich nicht beenden. Versuche es mit Verbindung noch einmal.')
              }
            >
              Nicht mehr teilen
            </KnsButton>
          )}
          <KnsButton variant={key ? 'quiet' : 'primary'} disabled={busy || !sheet.blocks.length} data-bub-autofocus="" onClick={() => void share()}>
            {key ? 'Stand aktualisieren' : 'Link erstellen'}
          </KnsButton>
        </>
      }
    >
      <p>
        Das Blatt samt Lösungen wird auf diesem Gerät verschlüsselt und so auf dem Spieleserver in der EU abgelegt; öffnen kann es nur, wer den Link hat. Ein Jahr ohne Abruf, dann wird es gelöscht. Schreibe keine Namen von Kindern aufs Blatt.
      </p>
      <p>Die Antworten der Kinder bleiben auf ihren Geräten. Du bekommst sie nicht.</p>
      {!sheet.blocks.length && <KnsBanner title="Das Blatt ist noch leer." />}
      {message && <KnsBanner tone={message.tone} title={message.text} />}
      {key && (
        <div className="kns-link-dialog">
          {sheet.versions === 2 && <KnsChoiceRow label="Fassung" value={version} choices={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} onChange={setVersion} />}
          <QrCode text={link} label={`QR-Code zum Arbeitsblatt${sheet.versions === 2 ? `, Fassung ${version}` : ''}`} />
          <p className="kns-link-text">{link}</p>
          <KnsButton variant="primary" aria-live="polite" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(link), () => undefined)}>
            {copied === link ? 'Kopiert' : 'Link kopieren'}
          </KnsButton>
        </div>
      )}
    </KnsDialog>
  );
}

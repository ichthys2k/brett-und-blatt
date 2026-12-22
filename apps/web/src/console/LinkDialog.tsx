import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useState, type ReactNode } from 'react';
import { QrCode } from '../components/OnlineParts';
import { t } from '../i18n';

/** Ein Link mit QR-Code und „Kopieren“ in einem Fenster (gemeinsam für Turnier, Klasse, Pass, Pakete, Spielseite). */
export function LinkDialog({ title, link, onClose, children }: { title: string; link: string; onClose: () => void; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  // Ohne Zwischenablage bleibt der Knopf unverändert; der Link steht im Fenster zum Markieren.
  const copy = () => void navigator.clipboard?.writeText(link).then(() => setCopied(true), () => undefined);
  return (
    <KnsDialog title={title} size="m" onClose={onClose} actions={<KnsButton variant="primary" data-bub-autofocus="" aria-live="polite" onClick={copy}>{copied ? '✓ Kopiert' : `🔗 ${t('tournament.copy')}`}</KnsButton>}>
      <div className="kns-link-dialog">
        <QrCode text={link} label={title} />
        <p className="kns-link-text">{link}</p>
        {children}
      </div>
    </KnsDialog>
  );
}

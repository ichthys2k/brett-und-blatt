import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { QrCode } from '../components/OnlineParts';
import { t } from '../i18n';

/** Ein Link mit QR-Code und „Kopieren“ in einem Fenster (gemeinsam für Turnier, Klasse, Pass, Pakete, Spielseite). */
export function LinkDialog({ title, link, onClose, children }: { title: string; link: string; onClose: () => void; children?: ReactNode }) {
  return (
    <KnsDialog title={title} size="m" onClose={onClose} actions={<KnsButton variant="primary" data-bub-autofocus="" onClick={() => void navigator.clipboard?.writeText(link)}>🔗 {t('tournament.copy')}</KnsButton>}>
      <div className="kns-link-dialog">
        <QrCode text={link} label={title} />
        <p className="kns-link-text">{link}</p>
        {children}
      </div>
    </KnsDialog>
  );
}

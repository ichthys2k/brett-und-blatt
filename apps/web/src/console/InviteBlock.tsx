import { KnsButton, KnsCode } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { QrCode } from '../components/OnlineParts';
import { t } from '../i18n';

/** Einladen in einen Raum oder eine Party: Code, „Link kopieren“, „Teilen“ und QR-Code (Lobby und Party). */
export function InviteBlock({ code, codeLabel, link, shareText }: { code: string; codeLabel: string; link: string; shareText: string }) {
  const [copied, setCopied] = useState(false);
  // Ohne Zwischenablage bleibt der Knopf unverändert; der QR-Code darunter geht immer.
  const copy = () =>
    void navigator.clipboard?.writeText(link).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => undefined,
    );
  return (
    <>
      <KnsCode value={code} label={codeLabel} copy={false} />
      <div className="kns-lobby-buttons">
        <KnsButton variant="primary" data-bub-autofocus="" onClick={copy}>
          🔗 {copied ? t('online.copied') : t('online.copyLink')}
        </KnsButton>
        {'share' in navigator && <KnsButton onClick={() => navigator.share({ title: 'Brett & Blatt', text: shareText, url: link }).catch(() => {})}>📤 {t('online.share')}</KnsButton>}
      </div>
      <QrCode text={link} label={`${t('online.qr')}: ${link}`} />
    </>
  );
}

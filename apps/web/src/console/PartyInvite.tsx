import { KnsDialog } from '@brett-und-blatt/ui';
import { t } from '../i18n';
import { paths } from '../lib/router';
import { InviteBlock } from './InviteBlock';

/** „Link teilen“ der Party: Partys bleiben auf Einladung, der Link steht in keiner Liste. */
export function PartyInvite({ code, onClose }: { code: string; onClose: () => void }) {
  const link = `${window.location.origin}${window.location.pathname}${paths.partyJoin(code)}`;
  return (
    <KnsDialog title={t('party.shareLink')} size="m" onClose={onClose}>
      <div className="kns-lobby-invite">
        <InviteBlock code={code} codeLabel={t('party.code')} link={link} shareText={t('party.shareText', { code })} />
      </div>
    </KnsDialog>
  );
}

import type { RoomMessage } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { createPortal } from 'react-dom';
import { ConsoleFrame } from '../console/ConsoleFrame';
import { ConsoleLoading } from '../console/ConsoleState';
import { t } from '../i18n';
import type { ConnectionStatus, RoomConnection } from '../lib/online';

/** Was jemand liest, der an einem privaten Tisch anklopft; `null` bei jedem anderen Stand. */
export function knockText(status: ConnectionStatus | undefined): string | null {
  if (status === 'knocking') return t('knock.waiting');
  if (status === 'knockDenied') return t('knock.denied');
  if (status === 'knockTimeout') return t('knock.timeout');
  return null;
}

/** Anklopfende (#1120): Nur die Raumleitung lässt Personen und Tisch-Bildschirme herein oder nicht. */
export function KnockRequests({ room, you, connection }: { room: RoomMessage | null | undefined; you: string | null | undefined; connection: Pick<RoomConnection, 'send'> | null }) {
  if (!room?.knocks?.length || !you || room.hostId !== you || !connection) return null;
  // Ans Ende der Seite gehängt: Die 3D-Welten legen ihre Bühne über alles im Rahmen.
  return createPortal(
    <div style={{ zIndex: 45 }} className="bub-room-banner fixed inset-x-3 top-28 mx-auto flex max-w-md flex-col gap-2" role="region" aria-label={t('friends.knock')}>
      {room.knocks.map((k) => (
        <KnsBanner
          key={k.id}
          tone="info"
          title={k.display ? t('knock.requestDisplay') : t('knock.request', { name: `${k.avatar} ${k.name}` })}
          action={
            <span className="flex gap-2">
              <KnsButton variant="primary" onClick={() => connection.send({ type: 'answerKnock', id: k.id, ok: true })}>
                {t('knock.admit')}
              </KnsButton>
              <KnsButton onClick={() => connection.send({ type: 'answerKnock', id: k.id, ok: false })}>{t('knock.deny')}</KnsButton>
            </span>
          }
        />
      ))}
    </div>,
    document.body,
  );
}

/** Eigene Seite statt der 3D-Welt, solange jemand vor der Tür steht (warten, abgelehnt, ohne Antwort). */
export function KnockPage({ title, status, onBack }: { title: string; status: ConnectionStatus | undefined; onBack: () => void }) {
  const text = knockText(status);
  if (!text) return null;
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title={title}>
        {status === 'knocking' ? <ConsoleLoading title={text} /> : <KnsEmpty icon="🚪" title={text} />}
        <KnsButton onClick={onBack}>{t('knock.back')}</KnsButton>
      </KnsPage>
    </ConsoleFrame>
  );
}

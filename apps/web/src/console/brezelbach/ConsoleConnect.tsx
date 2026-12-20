import { parseMailboxId } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsLinkRow, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { connectMailbox, useMailboxLink, type ConnectOutcome } from '../../lib/mailbox';
import { paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import { voucherBlocker } from '../../lib/vouchers';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Pass mit dem Backzeit-Briefkasten von zu Hause verbinden (`#/verbinden/<Kennung>`, Plan
 * `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9). Die Eltern zeigen den QR-Code im Elternbereich von Home
 * Assistant; danach landet Backzeit für erledigte Missionen von selbst im Dorf, ohne jeden Gutschein zu scannen.
 */

/** Kindgerechte Meldung zu einem Ergebnis. */
export function connectMessage(outcome: ConnectOutcome): { tone: 'success' | 'info' | 'warning' | 'danger'; title: string; text: string } {
  switch (outcome.kind) {
    case 'connected':
      return { tone: 'success', title: 'Verbunden! 🎉', text: 'Ab jetzt kommt die Backzeit für deine Missionen von selbst in dein Dorf Mutschelland.' };
    case 'already':
      return { tone: 'success', title: 'Schon verbunden', text: 'Dein Pass ist mit diesem Briefkasten verbunden. Alles bereit.' };
    case 'bound':
      return { tone: 'warning', title: 'Dieser Briefkasten gehört schon jemandem', text: 'Ein anderes Gerät war schneller. Bitte deine Eltern, in Home Assistant einen neuen QR-Code zu erzeugen.' };
    case 'other':
      return { tone: 'warning', title: 'Dein Pass hat schon einen Briefkasten', text: 'Löse zuerst die alte Verbindung (bei „Gutscheine einlösen“) und scanne den QR-Code dann noch einmal.' };
    case 'offline':
      return { tone: 'info', title: 'Gerade kein Internet', text: 'Zum Verbinden braucht es einmal Internet. Probier es gleich noch einmal.' };
    case 'off':
      return { tone: 'info', title: 'Der Briefkasten ist noch nicht eingeschaltet', text: 'Probier es später noch einmal.' };
    case 'rate':
      return { tone: 'warning', title: 'Kurz warten, bitte', text: 'Es gab zu viele Versuche. Probier es gleich noch einmal.' };
    case 'guest':
      return { tone: 'warning', title: 'Erst zu deinem Pass wechseln', text: 'Mit dem Gast-Pass gibt es keine Backzeit. Wechsle zu deinem eigenen Pass und scanne den QR-Code noch einmal.' };
    case 'class':
      return { tone: 'warning', title: 'Mutschelland ruht gerade', text: 'Deine Klasse hat Mutschelland abgeschaltet.' };
  }
}

export function ConsoleConnect({ id: raw }: { id: string }) {
  const id = parseMailboxId(raw);
  const link = useMailboxLink();
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<ConnectOutcome | null>(null);
  const profile = storage.loadProfile();
  const blocker = voucherBlocker();
  const message = shown ? connectMessage(shown) : link && id && link.id === id ? connectMessage({ kind: 'already' }) : null;

  const connect = async () => {
    if (!id || busy) return;
    setBusy(true);
    try {
      setShown(await connectMailbox(id));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConsoleFrame tab="me">
      <KnsPage title="Mit zu Hause verbinden" subtitle="Backzeit für deine Missionen">
        {!id && (
          <KnsBanner tone="danger" title="Das ist kein Verbinde-Code">
            Prüfe, ob der Link vollständig ist, oder scanne den QR-Code noch einmal.
          </KnsBanner>
        )}

        {message && (
          <KnsBanner tone={message.tone} title={message.title}>
            {message.text}
          </KnsBanner>
        )}

        {id && !message && (
          <KnsSection
            title="📨 Briefkasten für Backzeit"
            hint={`${profile ? `Verbinde den Pass von ${profile.avatar} ${profile.name}. ` : ''}Dann bringt jede erledigte Mission ihre Backzeit von selbst in dein Dorf – ohne Gutschein zu scannen. Nur ein Gerät kann sich verbinden.`}
          >
            {blocker ? (
              <KnsBanner tone="warning" title={connectMessage({ kind: blocker }).title}>
                {connectMessage({ kind: blocker }).text}
              </KnsBanner>
            ) : (
              <KnsActionRow label={busy ? 'Wird verbunden …' : 'Diesen Pass verbinden'} hint="Der Server erfährt dabei weder deinen Namen noch deinen Pass." action="📨 Verbinden" variant="primary" disabled={busy} onAction={() => void connect()} />
            )}
            <KnsLinkRow label="Nicht jetzt" href={paths.brezelbach} />
          </KnsSection>
        )}

        {message && (
          <KnsSection>
            <KnsLinkRow label="Zu meinem Dorf Mutschelland" href={paths.brezelbach} />
            <KnsLinkRow label="Gutscheine und Verbindung" href={paths.redeem()} />
          </KnsSection>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}

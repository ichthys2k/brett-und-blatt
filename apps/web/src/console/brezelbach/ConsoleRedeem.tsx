import { formatDuration, formatPretzels } from '@brett-und-blatt/brezelbach';
import { isCardMailboxId, parseMailboxId, parseRedeemCode } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import { useHome } from '../../lib/homeQuestStore';
import { cardMailboxPaused, collectMailbox, disconnectMailbox, resumeCardMailbox, useMailboxLink } from '../../lib/mailbox';
import { keepVoucher, redeemPending, usePendingVouchers, voucherBlocker } from '../../lib/vouchers';
import type { VoucherOutcome } from '../../lib/voucherCore';
import { ConsoleQrScanner } from '../ConsoleCodeEntry';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Backzeit-Gutschein einlösen (`#/einloesen/<Code>`, Plan `docs/spiele/hausauftraege-backzeit.md`): Kinder kommen per
 * QR-Code oder Link aus den Hausaufträgen hierher. Erst bestätigen, dann löst der Spieleserver den Gutschein einmal ein,
 * und Brezelbach bucht die Backzeit. Ohne Netz oder bei vollen Öfen bleibt der Gutschein aufgehoben.
 */

/** Einheitliche Adresse für einen gelesenen Code (aus Eingabe, Link oder QR-Code); auch Verbinde-Codes des Briefkastens. */
function redeemPath(text: string): string | null {
  const code = parseRedeemCode(text);
  if (code) return paths.redeem(`${code.signed}.${code.mac}`);
  const box = text.includes('verbinden/') ? parseMailboxId(text) : null;
  return box ? paths.connect(box) : null;
}

type Shown = VoucherOutcome | { kind: 'guest' | 'class'; keep: true };

/** Kindgerechte Meldung zu einem Ergebnis. */
export function outcomeMessage(outcome: Shown): { tone: 'success' | 'info' | 'warning' | 'danger'; title: string; text: string } {
  switch (outcome.kind) {
    case 'booked':
      return { tone: 'success', title: 'Geschafft! 🎉', text: `+${formatDuration(outcome.reward.seconds)} Backzeit = ${formatPretzels(outcome.reward.pretzels)} ✴ für dein Dorf.` };
    case 'token':
      return { tone: 'success', title: 'Wertmarke im Beutel', text: 'Die Wertmarke liegt sicher in deinem Beutel. Im Laden der Spielfigur kannst du damit ein Teil bezahlen.' };
    case 'full':
      return { tone: 'info', title: 'Die Öfen sind für heute voll', text: 'Dein Gutschein ist sicher aufgehoben. Morgen wird er eingelöst – er verfällt nicht.' };
    case 'offline':
      return { tone: 'info', title: 'Gerade kein Internet', text: 'Dein Gutschein ist aufgehoben und wird eingelöst, sobald du wieder online bist.' };
    case 'off':
      return { tone: 'info', title: 'Gutscheine sind noch nicht eingeschaltet', text: 'Dein Gutschein bleibt aufgehoben, bis es so weit ist.' };
    case 'rate':
      return { tone: 'warning', title: 'Kurz warten, bitte', text: 'Es gab zu viele Versuche. Dein Gutschein bleibt aufgehoben; probier es gleich noch einmal.' };
    case 'used':
      return { tone: 'warning', title: 'Schon eingelöst', text: 'Diesen Gutschein hat schon jemand eingelöst. Jeder Gutschein gilt nur einmal.' };
    case 'duplicate':
      return { tone: 'info', title: 'Schon in deinem Dorf', text: 'Diesen Gutschein hast du schon eingelöst.' };
    case 'invalid':
      return { tone: 'danger', title: 'Dieser Gutschein stimmt nicht', text: 'Frag bitte die Person, die ihn dir gegeben hat.' };
    case 'guest':
      return { tone: 'warning', title: 'Erst zu deinem Pass wechseln', text: 'Mit dem Gast-Pass gibt es keine Backzeit. Wechsle zu deinem eigenen Pass und öffne den Gutschein noch einmal.' };
    case 'class':
      return { tone: 'warning', title: 'Mutschelland ruht gerade', text: 'Deine Klasse hat Mutschelland abgeschaltet. Dein Gutschein bleibt aufgehoben.' };
  }
}

export function ConsoleRedeem({ code: raw }: { code?: string }) {
  const pending = usePendingVouchers();
  const code = raw ? parseRedeemCode(raw) : null;
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const profile = storage.loadProfile();
  const blocker = voucherBlocker();
  const waiting = code ? pending.find((entry) => entry.id === code.id) : undefined;
  const link = useMailboxLink();
  const home = useHome();
  const card = !!link && isCardMailboxId(link.id);
  const paused = !link && cardMailboxPaused();
  const [boxNote, setBoxNote] = useState<string | null>(null);

  const lookNow = () => {
    setBusy(true);
    void collectMailbox(true)
      .then((fresh) => setBoxNote(fresh > 0 ? `${fresh} neue${fresh === 1 ? 'r' : ''} Gutschein${fresh === 1 ? '' : 'e'} angekommen` : 'Gerade nichts Neues im Briefkasten'))
      .finally(() => setBusy(false));
  };

  const redeem = async () => {
    if (!code || busy) return;
    setBusy(true);
    try {
      const entry = keepVoucher(raw ?? '');
      if (!entry) return;
      setShown(await redeemPending(entry, true));
    } finally {
      setBusy(false);
    }
  };

  const message = shown ? outcomeMessage(shown) : null;

  return (
    <ConsoleFrame tab="me">
      <KnsPage title="Gutschein einlösen" subtitle="Backzeit für Mutschelland">
        {raw && !code && (
          <KnsBanner tone="danger" title="Das ist kein Gutschein-Code">
            Prüfe, ob der Link vollständig ist, oder scanne den QR-Code noch einmal.
          </KnsBanner>
        )}

        {message && (
          <KnsBanner tone={message.tone} title={message.title}>
            {message.text}
          </KnsBanner>
        )}

        {code && !shown && (
          <KnsSection title={code.tier ? 'Wertmarke für den Laden' : `✴ ${formatDuration(code.minutes * 60)} Backzeit`} hint={profile ? `Für deine erledigte Aufgabe zu Hause. Die Backzeit kommt in das Dorf von ${profile.avatar} ${profile.name}.` : 'Für deine erledigte Aufgabe zu Hause.'}>
            {blocker ? (
              <KnsBanner tone="warning" title={outcomeMessage({ kind: blocker, keep: true }).title}>
                {outcomeMessage({ kind: blocker, keep: true }).text}
              </KnsBanner>
            ) : (
              <KnsActionRow label={busy ? 'Wird eingelöst …' : waiting ? 'Dieser Gutschein wartet schon – jetzt noch einmal versuchen' : 'Jetzt einlösen'} hint="Jeder Gutschein gilt nur einmal." action="✴ Einlösen" variant="primary" disabled={busy} onAction={() => void redeem()} />
            )}
            <KnsLinkRow label="Nicht jetzt" href={paths.brezelbach} />
          </KnsSection>
        )}

        {shown && (
          <KnsSection>
            <KnsLinkRow label="Zu meinem Dorf Mutschelland" href={paths.brezelbach} />
          </KnsSection>
        )}

        {!raw && (
          <KnsSection title="Code eingeben oder scannen" hint="Den Gutschein bekommst du für erledigte Aufgaben zu Hause.">
            <KnsTextRow label="Gutschein-Code" value={typed} onChange={setTyped} placeholder="b1.30.…" maxLength={200} autoComplete="off" />
            <div className="kns-row">
              <KnsButton variant="primary" disabled={!redeemPath(typed)} onClick={() => navigate(redeemPath(typed) ?? paths.redeem())}>
                Weiter
              </KnsButton>
            </div>
            <ConsoleQrScanner accept={(text) => (redeemPath(text) ? text : null)} onFound={(text) => navigate(redeemPath(text) ?? paths.redeem())} />
          </KnsSection>
        )}

        <KnsSection title="📨 Briefkasten von zu Hause" hint="Ist dein Pass verbunden, kommt die Backzeit für erledigte Missionen von selbst – ohne Gutschein zu scannen.">
          {boxNote && <KnsBanner tone="info" title={boxNote} />}
          {link ? (
            <>
              <KnsInfoRow label={card ? 'Verbunden über deine Rettungskarte' : 'Verbunden'} value={`seit ${new Date(link.since).toLocaleDateString('de-DE')}`} />
              {home.firstTask && <KnsInfoRow label="Von zu Hause eingestellt" value="Erst die Aufgabe, dann das Spiel (Lernspiele bleiben offen)" />}
              <KnsActionRow
                label="Jetzt nachsehen"
                hint="Das geschieht sonst alle paar Minuten von selbst."
                action="📨 Nachsehen"
                disabled={busy}
                onAction={lookNow}
              />
              <KnsActionRow
                label={card ? 'Auf diesem Gerät nicht mehr abholen' : 'Verbindung lösen'}
                hint={card ? 'Deine anderen Geräte holen weiter ab. Ganz abschalten können deine Eltern den Briefkasten im Familienrat.' : 'Danach kommt keine Backzeit mehr von selbst. Zum neuen Verbinden brauchst du einen neuen QR-Code von deinen Eltern.'}
                action="Lösen"
                variant="danger"
                disabled={busy}
                onAction={() => {
                  void (async () => {
                    const text = card
                      ? 'Dann kommt die Backzeit nicht mehr von selbst auf dieses Gerät. Du kannst es hier jederzeit wieder einschalten.'
                      : 'Danach kommt keine Backzeit mehr von selbst in dein Dorf. Zum neuen Verbinden brauchst du einen neuen QR-Code von deinen Eltern.';
                    if (!(await askConfirm({ title: 'Verbindung lösen?', text, action: 'Lösen', danger: true }))) return;
                    setBusy(true);
                    try {
                      setBoxNote((await disconnectMailbox()) === 'done' ? 'Verbindung gelöst' : 'Gerade kein Internet – die Verbindung bleibt. Probier es gleich noch einmal.');
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              />
            </>
          ) : paused ? (
            <KnsActionRow
              label="Abholen auf diesem Gerät ist aus"
              hint="Du hattest die Verbindung über deine Rettungskarte gelöst."
              action="Wieder einschalten"
              disabled={busy}
              onAction={() => {
                setBusy(true);
                void resumeCardMailbox()
                  .then((fresh) => setBoxNote(fresh > 0 ? `${fresh} neue${fresh === 1 ? 'r' : ''} Gutschein${fresh === 1 ? '' : 'e'} angekommen` : 'Eingeschaltet'))
                  .finally(() => setBusy(false));
              }}
            />
          ) : (
            <>
              <KnsEmpty icon="📭" title="Nicht verbunden" text="Deine Eltern können im Familienrat deine Rettungskarte scannen – dann verbindet sich jedes Gerät mit deinem Pass von selbst. Oder sie zeigen dir einen QR-Code zum Verbinden; den scannst du oben bei „Code eingeben oder scannen“." />
              <KnsActionRow label="Jetzt nachsehen" hint="Haben deine Eltern gerade deine Rettungskarte gescannt?" action="📨 Nachsehen" disabled={busy} onAction={lookNow} />
            </>
          )}
        </KnsSection>

        <KnsSection title="Aufgehobene Gutscheine" hint="Sie werden von selbst eingelöst, sobald Internet da ist und die Öfen Platz haben.">
          {pending.length === 0 ? (
            <KnsEmpty icon="📭" title="Keine aufgehobenen Gutscheine" />
          ) : (
            <KnsList>
              {pending.map((entry) => (
                <KnsListItem
                  key={entry.id}
                  leading="✴"
                  title={entry.tier ? `Wertmarke Stufe ${entry.tier}` : `${formatDuration(entry.minutes * 60)} Backzeit`}
                  meta={`aufgehoben am ${new Date(entry.added).toLocaleDateString('de-DE')}`}
                  label={entry.tier ? `Wertmarke Stufe ${entry.tier}` : `Gutschein über ${formatDuration(entry.minutes * 60)} Backzeit jetzt einlösen`}
                  disabled={busy}
                  onActivate={() => {
                    setBusy(true);
                    void redeemPending(entry, true)
                      .then(setShown)
                      .finally(() => setBusy(false));
                  }}
                />
              ))}
            </KnsList>
          )}
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

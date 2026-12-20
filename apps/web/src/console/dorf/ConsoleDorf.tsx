import { dorfFill, dorfLabel } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection, askAlert } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import { DorfFullError, enterDorf, fetchDorfStatus, type DorfStatus } from '../../lib/dorf';
import { GAME_SERVER } from '../../lib/online';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { pollWhileVisible } from '../../lib/pollVisible';

/*
 * Eingang „Dorf betreten“ (#1837): ohne Raumcode und ohne Konto ins öffentliche Dorf Brezelbach. Der Server
 * weist die erste Instanz mit freiem Platz zu („Dorf 1“, bei Vollbesetzung „Dorf 2“ …). Dort gibt es nur
 * Fantasienamen, keine Sprache und kein Bauen; Melden und Ausblenden stehen im Dorf selbst bereit.
 */
export function ConsoleDorf() {
  const [status, setStatus] = useState<DorfStatus | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => void fetchDorfStatus().then((s) => alive && setStatus(s));
    load();
    const stop = pollWhileVisible(load, 30_000);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const enter = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const entry = await enterDorf();
      navigate(paths.worldRoom('dorf', entry.code));
    } catch (e) {
      await askAlert(
        e instanceof DorfFullError
          ? { title: 'Alle Dörfer sind voll', text: 'Gerade ist überall Betrieb. Versuch es gleich noch einmal oder öffne ein eigenes Dorf mit Raumcode.' }
          : { title: 'Dorf nicht erreichbar', text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.' },
      );
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const visible = status?.instances.filter((i) => i.count > 0) ?? [];

  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Dorf Mutschelland" subtitle="Das öffentliche Dorf: Marktplatz, Taverne und Spielviertel mit allen, die gerade da sind">
        {GAME_SERVER ? (
          <>
            <KnsSection title="Dorf betreten" hint="Ohne Konto und ohne Raumcode. Du bekommst automatisch ein Dorf mit freiem Platz.">
              <KnsButton variant="primary" size="l" data-kns-autofocus="" disabled={busy} onClick={() => void enter()}>
                {busy ? 'Einen Moment …' : 'Dorf betreten'}
              </KnsButton>
            </KnsSection>
            <KnsSection title="Wer ist da?" hint="Gerade besuchte Dörfer. Ein neues Dorf öffnet sich von selbst, wenn die anderen voll sind.">
              {status === undefined && <KnsInfoRow label="Wird geladen …" value="" />}
              {status === null && <KnsBanner tone="warning" title="Füllstand nicht erreichbar">Du kannst es trotzdem versuchen.</KnsBanner>}
              {status && visible.length === 0 && <KnsInfoRow label={dorfLabel(1)} hint="Noch niemand da. Du wärst die Erste oder der Erste." value={dorfFill({ number: 1, count: 0, capacity: status.capacity })} />}
              {visible.map((i) => (
                <KnsInfoRow key={i.code} label={dorfLabel(i.number)} value={dorfFill(i)} />
              ))}
            </KnsSection>
            <KnsSection title="Regeln im öffentlichen Dorf">
              <KnsInfoRow label="Dein Name" hint="Alle im Dorf sehen den Namen, den du gewählt hast. Nimm bitte einen Spitznamen, keinen vollen echten Namen." value="" />
              <KnsInfoRow label="Keine Sprache, kein Bauen" hint="Verständigt wird sich mit Gesten, Reaktionen und Schnellnachrichten." value="" />
              <KnsInfoRow label="Melden und Ausblenden" hint="Im Dorf kannst du Leute melden oder nur für dich ausblenden. Wer von zwei Personen gemeldet wird, ist 10 Minuten für alle weg." value="" />
              <KnsInfoRow label="Nichts wird gespeichert" hint="Wer geht, wird vergessen. Das Dorf merkt sich nur, wer gerade da ist." value="" />
            </KnsSection>
          </>
        ) : (
          <KnsBanner tone="info" title="Ohne Spieleserver nur zum Rundgang">
            Das öffentliche Dorf braucht eine Verbindung zum Spieleserver.
          </KnsBanner>
        )}
        <KnsSection title="Allein oder mit Freunden">
          <KnsLinkRow label="Rundgang allein" hint="Das Dorf ohne andere erkunden." href={paths.world('dorf')} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

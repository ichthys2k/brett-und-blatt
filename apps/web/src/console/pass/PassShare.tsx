import { createSync, useSyncState } from '@brett-und-blatt/ui/sync';
import { KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsLinkRow, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../../i18n';
import { printEmergencyCard } from '../../lib/emergencyCard';
import { SHARE_LABEL, SHARE_SECTIONS, canShareLevel, currentShareLink, publishShare, stopShare, type ShareSection } from '../../lib/passShare';
import { shareCardImage } from '../../lib/passShareImage';
import { emergencyCard, emergencyLink, isPartialPass, passBlock } from '../../lib/playerPass';
import { isPlayOnly } from '../../lib/playName';
import { paths } from '../../lib/router';
import { rescueState } from '../../lib/rescue';
import { useRewardsHidden } from '../../lib/rewards';
import { storage } from '../../lib/storage';
import { LinkDialog } from '../LinkDialog';

/*
 * Übersicht des Passes in der Konsole (#644, Nachbau): Rettungskarte und „Pass teilen“ aus `Kns…`-Teilen statt
 * `RescueHint` und `ShareDialog`; Abläufe aus `lib/rescue.ts`, `lib/passShare.ts` und `lib/passShareImage.ts`.
 */

/** Erinnert an die Rettungskarte, bis sie gedruckt und sicher weggelegt ist. */
export function ConsoleRescue({ onChange }: { onChange?: () => void }) {
  const sync = useSyncState();
  const [marked, setMarked] = useState(() => storage.loadRescue());
  const state = rescueState(storage.loadPlayerCode() !== null, sync.code !== null, marked);
  // Nur teilweise übernommen (#730): Eine eigene Rettungskarte hier würde einen zweiten Weg ohne Fortschritt anlegen.
  if (state === 'none' || state === 'ok' || isPartialPass() || isPlayOnly()) return null;
  const card = emergencyCard();
  return (
    <KnsSection title={t('rescue.title')} hint={state === 'create' ? t('rescue.noCode') : t('rescue.text')} className="kns-rescue">
      {state === 'create' ? (
        <KnsActionRow label={t('rescue.create')} action="🔑" variant="primary" disabled={sync.busy} onAction={() => void createSync(passBlock).then(() => onChange?.())} />
      ) : (
        <>
          <KnsActionRow
            label={t('rescue.print')}
            hint={marked === 'gedruckt' ? t('rescue.printed') : undefined}
            action="🖨️"
            variant="primary"
            disabled={!card}
            onAction={() => {
              if (!card) return;
              printEmergencyCard(card, emergencyLink(card.syncCode));
              if (marked === null) {
                storage.saveRescue('gedruckt');
                setMarked('gedruckt');
              }
            }}
          />
          <KnsActionRow
            label={t('rescue.done')}
            action="✓"
            onAction={() => {
              storage.saveRescue('gesichert');
              setMarked('gesichert');
              onChange?.();
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

/**
 * Warnt, solange der Pass nur über den Spielercode übernommen wurde (#730): Name und Bild sind da, Stempel, Pokale und
 * Einstellungen nicht. `link` führt zu „Konto & Sicherheit“, wo Rettungscode und Konto-Anmeldung stehen.
 */
export function ConsolePartialPass({ link = false }: { link?: boolean }) {
  if (!isPartialPass()) return null;
  return (
    <KnsSection title={t('pass.partial.title')} hint={`${t('pass.partial.text')} ${t('pass.partial.how')}`} className="kns-rescue">
      {link && <KnsLinkRow label={t('pass.partial.go')} href={paths.passFetch} />}
    </KnsSection>
  );
}

/** „Pass teilen“: Teile wählen, dann als Bild oder (online) als Link. */
export function ConsoleShare({ online }: { online: boolean }) {
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState<ShareSection[]>(['stamps', 'trophies']);
  const [link, setLink] = useState<string | null>(() => currentShareLink());
  const [showLink, setShowLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useRewardsHidden();
  const levelOk = canShareLevel();
  const chosen = sections.filter((section) => section !== 'level' || levelOk);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch {
      setMessage('Das hat nicht geklappt. Bitte später noch einmal versuchen.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <KnsActionRow label="🔗 Pass teilen" hint="Ein Schnappschuss als Bild oder Link – nur, was du auswählst, nie dein Code." action={t('console.tournament.open')} onAction={() => setOpen(true)} />
      {open && (
        <KnsDialog
          title="Pass teilen"
          size="m"
          onClose={() => setOpen(false)}
          actions={
            <>
              <KnsButton disabled={busy} onClick={() => void run(async () => void (await shareCardImage(chosen)))}>
                🖼️ Als Bild
              </KnsButton>
              {online && (
                <KnsButton
                  variant="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      setLink(await publishShare(chosen));
                      setShowLink(true);
                    })
                  }
                >
                  🔗 {link ? 'Link aktualisieren' : 'Link erstellen'}
                </KnsButton>
              )}
            </>
          }
        >
          <KnsSection hint="Das ist ein Schnappschuss von heute. Gezeigt werden Name und Bild und nur, was du hier auswählst – nie dein Code.">
            {SHARE_SECTIONS.map((section) => (
              <KnsToggleRow
                key={section}
                label={SHARE_LABEL[section]}
                hint={section === 'level' && !levelOk ? 'Nur mit einem Pass, bei dem Belohnungen angezeigt werden.' : undefined}
                disabled={section === 'level' && !levelOk}
                checked={section === 'level' ? levelOk && sections.includes(section) : sections.includes(section)}
                onChange={(on) => setSections((list) => (on ? [...list, section] : list.filter((s) => s !== section)))}
              />
            ))}
          </KnsSection>
          {link && (
            <KnsSection hint="Wer den Link hat, kann den Schnappschuss ansehen. Nach einem Jahr ohne Abruf wird er gelöscht.">
              <KnsActionRow label="Link zum Pass" action="🔗" onAction={() => setShowLink(true)} />
              <KnsActionRow
                label="Teilen beenden"
                action="⏹"
                disabled={busy}
                onAction={() =>
                  void run(async () => {
                    await stopShare();
                    setLink(null);
                    setMessage('Geteilt wird nicht mehr; der Link zeigt nichts mehr.');
                  })
                }
              />
            </KnsSection>
          )}
          {message && <KnsBanner>{message}</KnsBanner>}
        </KnsDialog>
      )}
      {showLink && link && <LinkDialog title="Link zum Pass" link={link} onClose={() => setShowLink(false)} />}
    </>
  );
}

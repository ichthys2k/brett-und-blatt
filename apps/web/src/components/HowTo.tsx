import type { GameInfo } from '@brett-und-blatt/engine';
import { t } from '../i18n';
import { KnsButton, KnsDialog, SpeakButton, speakUiSequence } from '@brett-und-blatt/ui';

/** Anleitung als Einblendung über dem Spielfeld (Knopf „?“ im Spiel). */
export function HowToOverlay({ info, keys, actions, onClose }: { info: GameInfo; keys?: readonly { keys: string; label: string }[]; actions?: readonly { label: string; run: () => void }[]; onClose: () => void }) {
  // Konsole (#670): Fenster mit der Liste wie auf der Spielseite; B/Esc schließt.
  return (
    <KnsDialog
      title={`${info.emoji} ${t('howto.title')}: ${info.name}`}
      size="m"
      onClose={onClose}
      actions={
        <>
          {actions?.map((action) => (
            <KnsButton
              key={action.label}
              onClick={() => {
                action.run();
                onClose();
              }}
            >
              {action.label}
            </KnsButton>
          ))}
        <KnsButton variant="primary" data-bub-autofocus="" onClick={onClose}>
          {t('howto.close')}
        </KnsButton>
        </>
      }
    >
      <SpeakButton speak={() => speakUiSequence([...info.howToPlay], { force: true })} label="Anleitung vorlesen" />
      <ul className="kns-howto">
        {info.howToPlay.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {keys && keys.length > 0 && (
        <section aria-label={t('howto.keys')}>
          <h3 className="kns-howto-keys-title">{t('howto.keys')}</h3>
          <ul className="kns-howto">
            {keys.map((entry) => (
              <li key={entry.keys}>
                <strong>{entry.keys}</strong>: {entry.label}
              </li>
            ))}
          </ul>
        </section>
      )}
    </KnsDialog>
  );
}

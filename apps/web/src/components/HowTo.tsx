import type { GameInfo } from '@brett-und-blatt/engine';
import { t } from '../i18n';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';

/** Anleitung als Einblendung über dem Spielfeld (Knopf „?“ im Spiel). */
export function HowToOverlay({ info, onClose }: { info: GameInfo; onClose: () => void }) {
  // Konsole (#670): Fenster mit der Liste wie auf der Spielseite; B/Esc schließt.
  return (
    <KnsDialog
      title={`${info.emoji} ${t('howto.title')}: ${info.name}`}
      size="m"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" data-bub-autofocus="" onClick={onClose}>
          {t('howto.close')}
        </KnsButton>
      }
    >
      <ul className="kns-howto">
        {info.howToPlay.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </KnsDialog>
  );
}

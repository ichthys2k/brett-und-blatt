import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../i18n';
import { useGameClip, useGameShots, type GameShot } from '../lib/gameShots';

/** Beschriftung eines Bildes, z. B. „Handy · hell“. */
const shotLabel = (shot: GameShot) => `${t(`console.shots.${shot.format}` as const)} · ${t(`console.shots.${shot.scheme}` as const)}`;

/**
 * Bildschirmfotos auf der Spielseite (#717): links der Micro-Trailer (#720, läuft stumm in Schleife, bei „Bewegung
 * reduzieren“ nicht), daneben die Bilder im Farbmodus des Geräts ohne Beschriftung; groß im Fenster mit Blättern.
 * Ohne Bilder und Clip nichts.
 */
export function GameShots({ gameId, name }: { gameId: string; name: string }) {
  const shots = useGameShots(gameId);
  const clip = useGameClip(gameId, true);
  const [open, setOpen] = useState<number | null>(null);
  if (shots.length === 0 && !clip) return null;
  const current = open === null ? null : shots[open];
  const step = (by: number) => setOpen((index) => (index === null ? null : (index + by + shots.length) % shots.length));
  return (
    <section className="kns-shots" aria-label={t('console.shots.title')}>
      <h2 className="kns-shots-title">{t('console.shots.title')}</h2>
      <div className="kns-shots-row">
        {clip && (
          <div className="kns-shot kns-shot-tv kns-shot-trailer">
            <video src={clip} muted loop autoPlay playsInline preload="metadata" aria-label={t('console.shots.trailer', { name })} />
          </div>
        )}
        {shots.map((shot, index) => (
          <button key={shot.key} type="button" className={`kns-shot kns-shot-${shot.format}`} data-kns-id={`shot:${shot.key}`} aria-label={`${t('console.shots.open')}: ${shotLabel(shot)}`} onClick={() => setOpen(index)}>
            <img src={shot.src} alt="" loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
      {current && (
        <KnsDialog
          title={name}
          size="l"
          className="kns-shot-dialog"
          onClose={() => setOpen(null)}
          actions={
            <>
              {shots.length > 1 && <KnsButton onClick={() => step(-1)}>‹ {t('console.shots.prev')}</KnsButton>}
              {shots.length > 1 && <KnsButton onClick={() => step(1)}>{t('console.shots.next')} ›</KnsButton>}
              <KnsButton variant="primary" data-bub-autofocus="" onClick={() => setOpen(null)}>
                {t('console.close')}
              </KnsButton>
            </>
          }
        >
          <img className={`kns-shot-big kns-shot-big-${current.format}`} src={current.src} alt={t('console.shots.alt', { name, label: shotLabel(current) })} />
        </KnsDialog>
      )}
    </section>
  );
}

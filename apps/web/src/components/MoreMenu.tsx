import { KnsSheet } from '@brett-und-blatt/ui';
import { useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { Button } from './controls';

/**
 * Knopf „⋯“ mit selten gebrauchten Knöpfen, für die Kopfzeile am Spieltisch. In der Konsole (#668, P3) öffnet er
 * eine Schublade (`KnsSheet`) mit Fokusfalle und B/Esc.
 */
export function MoreMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  return (
    <div ref={box} className="relative">
      <Button variant="ghost" className="px-3" aria-label={t('play.more')} title={t('play.more')} aria-expanded={open} onClick={() => setOpen(!open)}>
        ⋯
      </Button>
      {open && (
        <KnsSheet title={t('play.more')} onClose={() => setOpen(false)}>
          <div
            className="bub-more-sheet"
            onClick={(event) => {
              // Ein Knopf löst aus und schließt; Aufklappfelder (Figurensatz) und Einstellungen eines Spiels (`GameMenuSection`) lassen die Schublade offen.
              const button = (event.target as HTMLElement).closest('button');
              if (button && !button.closest('details, [data-bub-keep-open]')) setOpen(false);
            }}
          >
            {children}
          </div>
        </KnsSheet>
      )}
    </div>
  );
}

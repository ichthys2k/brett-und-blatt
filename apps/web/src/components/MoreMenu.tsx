import { KnsSheet } from '@brett-und-blatt/ui';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { useActiveShell } from '../lib/shell';
import { Button } from './controls';
import { useDismiss } from './useDismiss';

/**
 * Knopf „⋯“ mit selten gebrauchten Knöpfen, für die Kopfzeile am Spieltisch. In der Konsole (#668, P3) öffnet er
 * eine Schublade (`KnsSheet`) mit Fokusfalle und B/Esc; in „Klassisch“ ein kleines Aufklappmenü.
 */
export function MoreMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const consoleShell = useActiveShell() === 'console';

  useDismiss(open && !consoleShell, useCallback(() => setOpen(false), []), box);

  return (
    <div ref={box} className="relative">
      <Button variant="ghost" className="px-3" aria-label={t('play.more')} title={t('play.more')} aria-expanded={open} onClick={() => setOpen(!open)}>
        ⋯
      </Button>
      {open && consoleShell && (
        <KnsSheet title={t('play.more')} onClose={() => setOpen(false)}>
          <div
            className="bub-more-sheet"
            onClick={(event) => {
              // Ein Knopf löst aus und schließt; Aufklappfelder (Figurensatz) lassen die Schublade offen.
              const button = (event.target as HTMLElement).closest('button');
              if (button && !button.closest('details')) setOpen(false);
            }}
          >
            {children}
          </div>
        </KnsSheet>
      )}
      {open && !consoleShell && (
        <div className="bub-more-menu absolute top-full right-0 z-30 mt-1 flex w-52 flex-col gap-1 rounded-xl border border-line bg-surface p-2 shadow-md [&>button]:w-full" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

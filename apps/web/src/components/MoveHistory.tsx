import { KnsActionRow, KnsDialog } from '@brett-und-blatt/ui';
import { t } from '../i18n';
import type { HistoryEntry } from '../lib/moveHistory';

/** „Verlauf“ aus dem Systemmenü (#2338): neuester Zug oben. Mit `onView` lässt sich die Stellung danach ansehen. */
export function MoveHistory({ entries, seatNames, onView, onClose }: { entries: HistoryEntry[]; seatNames: string[]; onView?: (step: number) => void; onClose(): void }) {
  const label = (entry: HistoryEntry, index: number) => `${index + 1}. ${seatNames[entry.seat] ?? ''}: ${entry.text ?? t('history.hidden')}`;
  return (
    <KnsDialog title={t('history.title')} size="s" onClose={onClose} className="bub-history">
      {entries.length === 0 ? (
        <p>{t('history.empty')}</p>
      ) : (
        <ol className="bub-history-list m-0 flex list-none flex-col-reverse gap-1 p-0">
          {entries.map((entry, index) => (
            <li key={entry.step}>
              {onView ? <KnsActionRow label={label(entry, index)} action={t('history.view')} onAction={() => onView(entry.step)} /> : <span className="block py-1">{label(entry, index)}</span>}
            </li>
          ))}
        </ol>
      )}
    </KnsDialog>
  );
}

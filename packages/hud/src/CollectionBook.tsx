import { KnsDialog, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { collectionCount, collectionEntryLabel, collectionSpeech, collectionTotals, type CollectionData } from './light';

/*
 * Sammelbuch (G5 #1970): Fenster (`KnsDialog`, Fokusfalle, B und Esc schließen) mit einem Abschnitt je Art – Funde, Tiere,
 * Bauwerke – und je Eintrag Mini-Icon, Name und dem Wort „gefunden“ bzw. „noch nicht gefunden“ (nie nur Farbe). Die Mini-Icons
 * kommen aus dem gewählten Symbolsatz (`HudIconView` mit `{ kind: 'item' }`). Bedienung wie jede Liste: Tippen, Tab/Enter oder
 * Steuerkreuz und A; die Einträge sind Nur-Lese-Zeilen, die dem Vorleser ihren Zustand nennen. Kein Wettbewerb, keine Ränge.
 */

export interface CollectionBookProps {
  book: CollectionData;
  onClose: () => void;
}

export function CollectionBook({ book, onClose }: CollectionBookProps) {
  const totals = collectionTotals(book);
  return (
    <KnsDialog title={book.title} onClose={onClose} size="m" className="hud-window hud-collection" data-hud-collection="" aria-label={`${book.title}. ${collectionSpeech(book)}`}>
      <p className="hud-collection-total" data-hud-collection-total="">
        {totals.found} von {totals.total} gefunden
      </p>
      {book.sections
        .filter((s) => s.entries.length > 0)
        .map((section) => {
          const c = collectionCount(section);
          return (
            <KnsSection key={section.id} title={`${section.title} (${c.found} von ${c.total})`}>
              <KnsList className="hud-collection-list" aria-label={section.title}>
                {section.entries.map((entry) => (
                  <KnsListItem
                    key={entry.id}
                    className={`hud-collection-entry${entry.found ? ' hud-collection-found' : ' hud-collection-missing'}`}
                    focusId={`sammelbuch:${section.id}:${entry.id}`}
                    leading={<span className="hud-collection-icon"><HudIconView icon={entry.icon ?? null} /></span>}
                    title={entry.name}
                    meta={entry.found ? (entry.count && entry.count > 1 ? `${entry.count}-mal` : entry.text) : (entry.text ?? 'Such weiter, es gibt keine Eile')}
                    trailing={<span className={`hud-collection-state${entry.found ? ' hud-collection-state-found' : ''}`}>{entry.found ? 'Gefunden' : 'Noch offen'}</span>}
                    label={collectionEntryLabel(entry)}
                    onActivate={() => undefined}
                  />
                ))}
              </KnsList>
            </KnsSection>
          );
        })}
    </KnsDialog>
  );
}

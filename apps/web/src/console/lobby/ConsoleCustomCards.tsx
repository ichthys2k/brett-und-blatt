import type { CustomCardCatalog } from '@brett-und-blatt/engine';
import { KnsBanner, KnsDialog, KnsEmpty, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';

/**
 * Eigenes Kartenset (Anki, #270) in der Konsole (Nachbau von `components/CustomCardsOverlay.tsx`): ein Fenster mit
 * den geänderten Karten je Art und den Hinweisen aus der Prüfung.
 */
export function ConsoleCustomCards({ checksum, catalog, onClose }: { checksum: string; catalog?: CustomCardCatalog; onClose: () => void }) {
  const combat = Object.entries(catalog?.combatCards ?? {});
  const court = Object.entries(catalog?.courtCards ?? {});
  const quartett = Object.entries(catalog?.quartettCards ?? {});
  const notices = catalog?.notices ?? [];
  const values = (pairs: [string, number | undefined][]) =>
    pairs
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => `${name}: ${value}`)
      .join(' · ');
  return (
    <KnsDialog title={`✨ Eigenes Kartenset (Anki #${checksum})`} size="l" onClose={onClose}>
      <p className="kns-online-text">In dieser Runde gelten angepasste Kartenwerte, die aus einem Anki-Notizensatz stammen.</p>
      {notices.length > 0 && <KnsBanner tone="warning" title="Hinweise bei der Prüfung">{notices.join(' · ')}</KnsBanner>}
      {combat.length > 0 && (
        <KnsSection title={`Kampfkarten / Drachenspiel (${combat.length})`}>
          {combat.map(([id, card]) => (
            <KnsInfoRow key={id} label={card.name ?? id} hint={id} value={values([['Kosten', card.cost], ['Angriff', card.attack], ['Leben', card.health]])} />
          ))}
        </KnsSection>
      )}
      {court.length > 0 && (
        <KnsSection title={`Narrenhof-Karten (${court.length})`}>
          {court.map(([key, card]) => (
            <KnsInfoRow key={key} label={card.name ?? key} hint={key} value={values([['Chips', card.baseChips], ['Multiplikator', card.multiplier]])} />
          ))}
        </KnsSection>
      )}
      {quartett.length > 0 && (
        <KnsSection title={`Quartett-Karten (${quartett.length})`}>
          {quartett.map(([id, card]) => (
            <KnsInfoRow key={id} label={card.name} hint={id} value={card.values ? values(Object.entries(card.values)) : ''} />
          ))}
        </KnsSection>
      )}
      {combat.length + court.length + quartett.length === 0 && <KnsEmpty icon="🎴" title="Keine Kartendetails verfügbar." />}
    </KnsDialog>
  );
}

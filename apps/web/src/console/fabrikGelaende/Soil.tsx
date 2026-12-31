/*
 * Abraum bedienen (#2577, D6): das Rezept des Steinbruchs und die Karten zu Steinbruch und Halde. Was dabei geschieht, steht
 * in `hill.ts` und im Kern.
 */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { KnsButton, KnsChoiceRow } from '@brett-und-blatt/ui';
import { HEAP_FILLED, givesSoil } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** Auswahl des Steinbruch-Rezepts, für neue und stehende Steinbrüche. */
export function SoilRow({ value, onChange }: { value: boolean; onChange: (soil: boolean) => void }) {
  return (
    <KnsChoiceRow
      label="Fördert" mode="dialog" className="hfa-zeile" value={value ? 'soil' : 'clean'} onChange={(v) => onChange(v === 'soil')}
      choices={[
        { value: 'clean', label: 'Nur Kalkstein', hint: 'Kein Abraum.' },
        { value: 'soil', label: 'Kalkstein mit Abraum', hint: 'Jedes vierte Mal kommt 1 Erde mit. Sie muss weg, sonst steht der Steinbruch.' },
      ]}
    />
  );
}

export function QuarryCard({ works, area, id, onSoil, onClose }: { works: Works; area: number; id: number; onSoil: (soil: boolean) => void; onClose: () => void }) {
  const building = works.hills[area]!.site.buildings.get(id);
  if (building?.type.id !== BUILDING.quarry) return null;
  return (
    <div className="hfa-karte" data-maus-frei="" role="group" aria-label="Steinbruch" data-testid="hill-steinbruch">
      <strong>Steinbruch</strong>
      <SoilRow value={givesSoil(building)} onChange={onSoil} />
      <div className="hfa-knoepfe">
        <KnsButton data-bauen="" onClick={onClose}>Schließen</KnsButton>
      </div>
    </div>
  );
}

export function HeapCard({ works, area, id, onRemove, onClose }: { works: Works; area: number; id: number; onRemove: () => void; onClose: () => void }) {
  const heap = works.hills[area]!.heaps.find((h) => h.id === id);
  if (!heap) return null;
  return (
    <div className="hfa-karte" data-maus-frei="" role="group" aria-label="Halde" data-testid="hill-halde">
      <strong>Halde</strong>
      <span>{heap.amount} von {heap.limit} Erde{heap.amount >= heap.limit ? ': voll. Die Bahn zur Kippe staut sich. Markiere eine weitere Halde und stell dort eine Kippe auf.' : ''}</span>
      {heap.amount > 0 && <span>{HEAP_FILLED}</span>}
      <div className="hfa-knoepfe">
        <KnsButton data-bauen="" onClick={onClose}>Schließen</KnsButton>
        <KnsButton variant="danger" disabled={heap.amount > 0} onClick={onRemove}>Leere Halde entfernen</KnsButton>
      </div>
    </div>
  );
}

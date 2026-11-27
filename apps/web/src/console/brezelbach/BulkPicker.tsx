import { KnsButton } from '@brett-und-blatt/ui';
import type { BulkChoice } from '../../lib/brezelbachStore';

const CHOICES: readonly { value: BulkChoice; label: string }[] = [
  { value: 1, label: '×1' },
  { value: 10, label: '×10' },
  { value: 100, label: '×100' },
  { value: 'max', label: 'Max' },
];

/** Umschaltleiste für die Kaufmenge der Gebäude (#876). */
export function BulkPicker({ value, onChange }: { value: BulkChoice; onChange: (value: BulkChoice) => void }) {
  return (
    <div className="bzb-bulk" role="group" aria-label="Kaufmenge">
      {CHOICES.map((c) => (
        <KnsButton
          key={String(c.value)}
          className="bzb-bulk-button"
          variant={value === c.value ? 'primary' : 'secondary'}
          aria-pressed={value === c.value}
          data-kns-id={`bulk:${c.value}`}
          onClick={() => onChange(c.value)}
        >
          {c.label}
        </KnsButton>
      ))}
    </div>
  );
}

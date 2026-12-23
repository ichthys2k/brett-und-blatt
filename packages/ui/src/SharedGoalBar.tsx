import { sharedPercent } from '@brett-und-blatt/engine';

/** Stand des gemeinsamen Klassenziels (#2346): Balken, Anteil und Ziel; wie beim Turmbau gewinnen oder verlieren alle zusammen. */
export function SharedGoalBar({ done, max, target, label, over = false }: { done: number; max: number; target: number; label: string; over?: boolean }) {
  const percent = sharedPercent(done, max);
  const reached = percent >= target;
  return (
    <div className="bub-shared-goal" data-reached={reached || undefined} role="status">
      <p>
        <strong>{over ? (reached ? '🎉 Klassenziel erreicht!' : 'Klassenziel knapp verfehlt.') : '🤝 Klassenziel'}</strong>
        <span>
          {label}: {percent} % (Ziel {target} %)
        </span>
      </p>
      <progress max={100} value={percent} aria-label={`Klassenziel: ${percent} Prozent von ${target}`} />
    </div>
  );
}

/** Chip-Stapel: zerlegt einen Betrag in farbige Jetons und stapelt sie (nur Darstellung, Zahl steht daneben). */
const DENOMS: { value: number; color: string; edge: string }[] = [
  { value: 5000, color: '#7c3aed', edge: '#ede9fe' },
  { value: 1000, color: '#eab308', edge: '#fefce8' },
  { value: 500, color: '#9333ea', edge: '#f3e8ff' },
  { value: 100, color: '#171717', edge: '#d4d4d4' },
  { value: 25, color: '#16a34a', edge: '#dcfce7' },
  { value: 5, color: '#dc2626', edge: '#fee2e2' },
  { value: 1, color: '#f8fafc', edge: '#64748b' },
];

/** Greedy-Zerlegung; je Wert höchstens `perStack` sichtbare Jetons, höchstens `maxStacks` Türme. */
export function chipBreakdown(amount: number, perStack = 6, maxStacks = 4): { value: number; color: string; edge: string; count: number }[] {
  let rest = Math.max(0, Math.round(amount));
  const out: { value: number; color: string; edge: string; count: number }[] = [];
  for (const d of DENOMS) {
    if (rest < d.value) continue;
    const n = Math.floor(rest / d.value);
    rest -= n * d.value;
    out.push({ ...d, count: Math.min(perStack, n) });
  }
  return out.slice(0, maxStacks);
}

export function ChipStack({ amount, size = 'sm', label = false }: { amount: number; size?: 'sm' | 'lg'; label?: boolean }) {
  if (amount <= 0) return null;
  const stacks = chipBreakdown(amount, size === 'lg' ? 8 : 5, size === 'lg' ? 5 : 3);
  return (
    <span className={`poker-chipstack poker-chipstack-${size}`} role="img" aria-label={`${amount} Chips`}>
      <span className="poker-chipstack-towers" aria-hidden="true">
        {stacks.map((s) => (
          <span key={s.value} className="poker-chiptower">
            {Array.from({ length: s.count }, (_, i) => (
              <span key={i} className="poker-chip" style={{ background: s.color, borderColor: s.edge }} />
            ))}
          </span>
        ))}
      </span>
      {label && <span className="poker-chipstack-label">{amount}</span>}
    </span>
  );
}

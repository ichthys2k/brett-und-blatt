/** Chip-Stapel: zerlegt einen Betrag in farbige Jetons und stapelt sie wie echte Chips (nur Darstellung, Zahl steht daneben). */
const DENOMS: { value: number; color: string; edge: string }[] = [
  { value: 5000, color: '#6d28d9', edge: '#ede9fe' },
  { value: 1000, color: '#ca8a04', edge: '#fef9c3' },
  { value: 500, color: '#9333ea', edge: '#f3e8ff' },
  { value: 100, color: '#262626', edge: '#d4d4d4' },
  { value: 25, color: '#15803d', edge: '#dcfce7' },
  { value: 5, color: '#b91c1c', edge: '#fee2e2' },
  { value: 1, color: '#e2e8f0', edge: '#475569' },
];

/** Greedy-Zerlegung; je Wert höchstens `perStack` sichtbare Jetons, höchstens `maxStacks` Türme. */
export function chipBreakdown(amount: number, perStack = 8, maxStacks = 4): { value: number; color: string; edge: string; count: number }[] {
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

/** Fester Pseudo-Zufall je Jeton (kein Math.random: gleicher Betrag, gleiches Bild, kein Flackern). */
function jitter(value: number, i: number): { dx: number; rot: number } {
  const h = Math.imul(value * 31 + i * 17 + 7, 2654435761) >>> 0;
  return { dx: ((h % 7) - 3) * 0.25, rot: (((h >>> 8) % 9) - 4) * 1.2 };
}

export function ChipStack({ amount, size = 'sm', label = false }: { amount: number; size?: 'sm' | 'lg'; label?: boolean }) {
  if (amount <= 0) return null;
  const stacks = chipBreakdown(amount, 8, size === 'lg' ? 5 : 3);
  return (
    <span className={`poker-chipstack poker-chipstack-${size}`} role="img" aria-label={`${amount} Chips`}>
      <span className="poker-chipstack-towers" aria-hidden="true">
        {stacks.map((s) => (
          <span key={s.value} className="poker-chiptower">
            {Array.from({ length: s.count }, (_, i) => {
              const j = jitter(s.value, i);
              return (
                <span
                  key={i}
                  className="poker-chip"
                  style={{ ['--c' as string]: s.color, ['--e' as string]: s.edge, ['--dx' as string]: `${j.dx}px`, ['--rot' as string]: `${j.rot}deg`, ['--i' as string]: i }}
                />
              );
            })}
          </span>
        ))}
      </span>
      {label && <span className="poker-chipstack-label">{amount}</span>}
    </span>
  );
}

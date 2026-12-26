/*
 * Sätze und Gesten in Figurenzauber (`docs/jugendschutz.md`): Rad mit der festen Liste, gleiche Bedienung wie in den
 * anderen Welten (G, Steuerkreuz runter, Knopf). Kein Freitext; es geht nur die Nummer ins Netz.
 */
import { RadialMenu } from '@brett-und-blatt/hud';
import { emoteById } from '@brett-und-blatt/welt3d/sozial/emotes';
import { FZ_SAYINGS, FZ_SAY_GROUPS, type FzSayGroup } from '@brett-und-blatt/world-figurenzauber';

export type FzRad = null | 'main' | FzSayGroup;

export function FigurRad({ rad, setRad, calm, onCalm, onSay }: { rad: FzRad; setRad: (next: FzRad) => void; calm: boolean; onCalm: () => void; onSay: (say: number) => void }) {
  if (rad === null) return null;
  if (rad === 'main') {
    return (
      <RadialMenu
        title="Sätze und Gesten"
        items={[
          ...FZ_SAY_GROUPS.map((g) => ({ id: g.id, label: g.label })),
          { id: 'ruhe', label: calm ? 'Ruhe: an' : 'Ruhe: aus', note: calm ? 'Ruhemodus: tippen zum Ausschalten' : 'Ruhemodus einschalten: blendet Sätze und Gesten anderer aus' },
        ]}
        onPick={(id) => {
          if (id !== 'ruhe') return setRad(id as FzSayGroup);
          onCalm();
          setRad(null);
        }}
        onClose={() => setRad(null)}
      />
    );
  }
  return (
    <RadialMenu
      title={FZ_SAY_GROUPS.find((g) => g.id === rad)!.label}
      items={FZ_SAYINGS.flatMap((s, i) => (s.group === rad ? [{ id: String(i), label: s.gesture ? (emoteById(s.gesture)?.label ?? s.text) : s.text }] : []))}
      onPick={(id) => {
        onSay(Number(id));
        setRad(null);
      }}
      onClose={() => setRad('main')}
    />
  );
}

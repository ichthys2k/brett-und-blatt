import type { KartenEintrag } from '../karte/namen';
import { TUEFTEL_PLAETZE, type TueftelTafel } from '../tueftelOrte';

/* Tüftelrätsel in der Stadt: die Karte am Bildschirm vor einer Tafel und die Einträge auf der Weltkarte. */

export const tueftelEintraege = (tafeln: readonly TueftelTafel[] | undefined): KartenEintrag[] =>
  (tafeln ?? []).flatMap((t): KartenEintrag[] => {
    const at = TUEFTEL_PLAETZE[t.id];
    return at ? [{ id: `tueftel-${t.id}`, name: t.done ? `✓ ${t.title}` : `Rätsel: ${t.title}`, x: at[0], z: at[1], von: 0, bis: 0.7, rang: 6, art: 'ort', zeichen: 'fund', farbe: t.done ? '#5f9e4a' : '#7b5ea7' }] : [];
  });

export function TueftelKarte({ tafel, onOpen }: { tafel: TueftelTafel; onOpen: () => void }) {
  return (
    <button type="button" className="mutschelbach-mats" data-tueftel-tafel={tafel.id} aria-label={`Tüftelrätsel ${tafel.title}. ${tafel.done ? 'Gelöst. Ansehen' : 'Lösen'}`} onClick={onOpen}>
      <span aria-hidden="true">⚙️</span>
      <span><strong>{tafel.title}</strong><br /><small>{tafel.done ? 'Gelöst. Noch einmal ansehen' : 'Tüftelrätsel lösen'}</small></span>
    </button>
  );
}

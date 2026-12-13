import { PaintedIcon } from '@brett-und-blatt/ui';

/** Gemaltes Zeichen je Rubrik (#1518); Filter ohne Bild (z. B. „Alle“) behalten ihr Zeichen. */
const ART: Record<string, string> = { board: 'rubrik-brett', cards: 'rubrik-karten', family: 'rubrik-familie', math: 'rubrik-mathe' };

export function CategoryIcon({ id, icon }: { id: string; icon: string }) {
  const name = ART[id];
  return name ? <PaintedIcon name={name} /> : <>{icon}</>;
}

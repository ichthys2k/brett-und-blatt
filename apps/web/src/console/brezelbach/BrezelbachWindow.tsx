import { KnsDialog } from '@brett-und-blatt/ui';
import { BrezelbachVillage } from './ConsoleBrezelbach';

/**
 * Die Brezelstube als Fenster über der Partie (#850): Gebäude kaufen, ohne die Partie zu verlassen (auch online). Wird nur
 * bei Bedarf nachgeladen (`React.lazy` in `BrezelbachBar.tsx`).
 */
export default function BrezelbachWindow({ onClose }: { onClose: () => void }) {
  return (
    <KnsDialog title="Mutschelstube" size="l" onClose={onClose}>
      <BrezelbachVillage embedded />
    </KnsDialog>
  );
}

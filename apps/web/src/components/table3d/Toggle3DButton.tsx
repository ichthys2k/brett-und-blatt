/**
 * Umschalter „2D | 3D“ in der Kopfzeile der Partie (Tisch-Baukasten S2, #965). Die Wahl gilt je Spiel
 * und Gerät (`useBoard3D`, wie beim Schach-3D-Brett), 2D bleibt Standard.
 */
import { setBoard3D, useBoard3D } from '@brett-und-blatt/ui';
import { Button } from '../controls';

export function Toggle3DButton({ gameId }: { gameId: string }) {
  const on = useBoard3D(gameId);
  const label = on ? 'Zurück zum flachen Spielfeld (2D)' : 'Spielfeld in 3D zeigen';
  return (
    <Button variant="ghost" className={`bub-3d-toggle px-3 text-sm font-bold ${on ? 'text-accent' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={() => setBoard3D(gameId, !on)}>
      {on ? '2D' : '3D'}
    </Button>
  );
}

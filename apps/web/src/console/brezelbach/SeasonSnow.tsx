import { useMemo } from 'react';

/** So viele Flocken fallen (wenig, damit es ruhig bleibt und nichts kostet). */
const FLAKES = 28;

/**
 * Ruhiger Schneefall über der Seite (#886): reines CSS, ohne Skript je Bild, nur Schmuck (`aria-hidden`, nicht anklickbar).
 * Bei „weniger Bewegung“ blendet das Stylesheet ihn aus.
 */
export function SeasonSnow() {
  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKES }, (_, i) => ({
        left: (i * 37) % 100,
        size: 4 + ((i * 13) % 7),
        delay: -((i * 29) % 17),
        duration: 11 + ((i * 7) % 9),
        sway: 12 + ((i * 11) % 18),
      })),
    [],
  );
  return (
    <div className="bzb-snow" aria-hidden="true">
      {flakes.map((flake, i) => (
        <span
          key={i}
          className="bzb-snowflake"
          style={{ left: `${flake.left}%`, width: flake.size, height: flake.size, animationDelay: `${flake.delay}s`, animationDuration: `${flake.duration}s`, ['--sway' as string]: `${flake.sway}px` }}
        />
      ))}
    </div>
  );
}

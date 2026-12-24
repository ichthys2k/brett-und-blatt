import { passPet, type FigureSpec, type PassPet } from '@brett-und-blatt/engine';
import { ANIMAL_KINDS, animalKind, animalSpot, type AnimalKind } from '@brett-und-blatt/quests';
import { FIGURE_VIEWS, figureSvg } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

/*
 * Die Wiese der Stillarbeit (#1771): eigene, einfache Zeichnungen (kein Fremdbild, keine Emoji), im Aussehen der Tavernen-Farben:
 * weiche, warme Flächen ohne Neon. Tiere sind Dekoration der Klasse, nie einzelner Kinder. Wolken ziehen bei Lärm auf und lösen sich wieder.
 *
 * Die Tiere sind die 2D-Begleittiere der Spielfiguren (`figureSvg` mit `person: false`, dieselbe Zeichnung wie am Spieltisch), die der zuletzt
 * benutzten Pässe zuerst (`lib/stillCompanions.ts`); ohne Begleittiere bleiben die einfachen Wiesentiere. Bewegung nur über CSS (transform und
 * opacity auf den Gelenk-Gruppen `data-bone` der Zeichnung): Wandern, Hoppeln, Picken, Schwanzwedeln, Blinzeln, Grasen; bei Wolken ducken sich
 * die Tiere. Je Tier eigene Phase und Geschwindigkeit (`--k`, `--d`), damit nichts im Gleichschritt läuft. Datei: `stillarbeit.css`.
 */

const BODY: Record<AnimalKind, string> = { hase: '#c9a77c', igel: '#7a5a3c', vogel: '#c8553d', eule: '#8a6a4a', schaf: '#f4ecd8', fuchs: '#c8672a' };

/** Name der Tierart für Bildschirmleser. */
export const ANIMAL_NAMES: Record<AnimalKind, string> = { hase: 'Hase', igel: 'Igel', vogel: 'Vogel', eule: 'Eule', schaf: 'Schaf', fuchs: 'Fuchs' };

/** Eine Tierzeichnung in einem Feld von 48 × 40. */
export function AnimalArt({ kind }: { kind: AnimalKind }) {
  const dark = '#2e2014';
  switch (kind) {
    case 'hase':
      return (
        <g>
          <ellipse cx="24" cy="29" rx="13" ry="9" fill={BODY.hase} />
          <circle cx="36" cy="26" r="6.5" fill={BODY.hase} />
          <ellipse cx="34" cy="12" rx="2.4" ry="8" fill={BODY.hase} transform="rotate(-8 34 12)" />
          <ellipse cx="39.5" cy="12.5" rx="2.4" ry="8" fill={BODY.hase} transform="rotate(10 39.5 12.5)" />
          <ellipse cx="34" cy="12" rx="1" ry="5.5" fill="#e8b4a0" transform="rotate(-8 34 12)" />
          <circle cx="38" cy="25" r="1.1" fill={dark} />
          <circle cx="11" cy="28" r="3.6" fill="#fbf5e6" />
        </g>
      );
    case 'igel':
      return (
        <g>
          <path d="M6 33c0-13 8-21 19-21s17 8 17 21z" fill={BODY.igel} />
          {[10, 15, 20, 25, 30, 35].map((x, i) => (
            <path key={x} d={`M${x} ${20 + (i % 2) * 2}l2-7 2 7`} fill="none" stroke="#4a3320" strokeWidth="1.4" strokeLinecap="round" />
          ))}
          <path d="M32 33c0-6 4-9 10-8l4 8z" fill="#e0c39c" />
          <circle cx="42" cy="28.5" r="1.1" fill={dark} />
          <circle cx="46" cy="31" r="1.3" fill={dark} />
        </g>
      );
    case 'vogel':
      return (
        <g>
          <ellipse cx="22" cy="23" rx="13" ry="10" fill={BODY.vogel} />
          <circle cx="32" cy="16" r="6.5" fill={BODY.vogel} />
          <path d="M37.5 15l7 2.4-7 2.6z" fill="#e6b450" />
          <circle cx="33.5" cy="14.5" r="1.1" fill={dark} />
          <path d="M8 24l-6-5 8-1z" fill="#8a3a2a" />
          <ellipse cx="21" cy="25" rx="7" ry="4.5" fill="#a84330" />
          <path d="M20 33v5M25 33v5" stroke="#6b4728" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    case 'eule':
      return (
        <g>
          <ellipse cx="24" cy="24" rx="12.5" ry="14" fill={BODY.eule} />
          <path d="M13 12l3 5 4-3zM35 12l-3 5-4-3z" fill={BODY.eule} />
          <ellipse cx="24" cy="25" rx="8" ry="9" fill="#d9c09a" />
          <circle cx="19.5" cy="18.5" r="4.2" fill="#fbf5e6" />
          <circle cx="28.5" cy="18.5" r="4.2" fill="#fbf5e6" />
          <circle cx="19.5" cy="18.5" r="2" fill={dark} />
          <circle cx="28.5" cy="18.5" r="2" fill={dark} />
          <path d="M22.5 22l1.5 3 1.5-3z" fill="#e6b450" />
          <path d="M20 37.5v-3M28 37.5v-3" stroke="#6b4728" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'schaf':
      return (
        <g>
          {[[12, 22], [20, 17], [29, 18], [36, 23], [16, 28], [26, 27], [33, 29]].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7.4" fill={BODY.schaf} />
          ))}
          <ellipse cx="40.5" cy="24" rx="4.8" ry="5.6" fill="#5a4636" />
          <circle cx="42" cy="22.5" r="0.9" fill="#f6ead2" />
          <path d="M15 34v5M22 34v5M30 34v5M35 33v5" stroke="#5a4636" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'fuchs':
      return (
        <g>
          <path d="M4 20c7-2 12 4 10 10-5 3-12 0-10-10z" fill={BODY.fuchs} />
          <path d="M4 20c2-1.5 4-1.6 6-.8-1 3-1.4 5-1.6 7-2-2-3.6-4.2-4.4-6.2z" fill="#fbf5e6" />
          <ellipse cx="22" cy="28" rx="12" ry="7.5" fill={BODY.fuchs} />
          <path d="M31 26l3-12 5 6 5-6 3 12-8 7z" fill={BODY.fuchs} />
          <path d="M33 27l9 6 7-6z" fill="#fbf5e6" />
          <circle cx="40" cy="25" r="1" fill={dark} />
          <circle cx="47" cy="27.6" r="1.2" fill={dark} />
          <path d="M15 34v4M27 34v4" stroke="#7a3a14" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
  }
}

/** Wie sich ein Begleittier bewegt: hoppeln, watscheln, picken, schwimmen (schweben), huschen oder spannerraupen. */
export type Gait = 'hop' | 'walk' | 'peck' | 'swim' | 'scuttle' | 'inch';

const HOPPERS = new Set(['hase', 'kaenguru', 'frosch', 'eichhoernchen', 'maus', 'hamster', 'ratte']);

/** Gangart eines Tieres: nach Grundform des Begleiters, kleine Hüpfer vorweg. */
export function petGait(pet: Pick<PassPet, 'id' | 'plan'>): Gait {
  if (HOPPERS.has(pet.id)) return 'hop';
  switch (pet.plan) {
    case 'vogel':
      return 'peck';
    case 'schwimmer':
      return 'swim';
    case 'krabbler':
      return 'scuttle';
    case 'kriecher':
      return 'inch';
    default:
      return 'walk';
  }
}

const OLD_GAIT: Record<AnimalKind, Gait> = { hase: 'hop', igel: 'walk', vogel: 'peck', eule: 'walk', schaf: 'walk', fuchs: 'walk' };

/** Maße der Wiese in Zeichen-Einheiten (viewBox 160 × 90) und des Tierbildes (viewBox `FIGURE_VIEWS.pet`, 145 × 145, Boden bei y = 140 im Ausschnitt). */
const PET_BOX = 24;
/** Wie lange gegangene Tiere noch zu sehen sind (passt zu `still-walk-out`). */
const LEAVE_MS = 3000;
const PET_FEET = 140 / 145;

interface Sprite {
  markup: string;
  gait: Gait;
  size: number;
  label: string;
}

export interface MeadowProps {
  /** Wie viele Tiere stehen auf der Wiese. */
  animals: number;
  /** Wolken am Himmel? */
  cloudy: boolean;
  /** Das zuletzt gekommene Tier (hüpft kurz), damit man sieht, wann etwas passiert. */
  lastArrived?: number;
  /** Begleittiere (Figuren der zuletzt benutzten Pässe, neueste zuerst); ohne sie stehen die einfachen Wiesentiere da. */
  companions?: readonly FigureSpec[];
}

/** Die Szene: Himmel, Sonne, Hügel, Tiere, Wolken. Eine einzige SVG-Fläche im Seitenverhältnis 16:9. */
export function Meadow({ animals, cloudy, lastArrived, companions = [] }: MeadowProps) {
  const sprites = useMemo<Sprite[]>(
    () =>
      companions.map((spec) => {
        const pet = passPet(spec.pet.kind);
        return { markup: figureSvg(spec, { person: false }), gait: petGait(pet), size: 0.8 + 0.2 * pet.size, label: pet.label };
      }),
    [companions],
  );
  // Sinkt die Zahl (Fluchtwelle, neue Stunde), laufen die gegangenen Tiere noch ein Stück aus dem Bild, statt zu verschwinden.
  const previous = useRef(animals);
  const [leaving, setLeaving] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = animals;
    if (animals >= before) return;
    setLeaving({ from: animals, to: before });
    const id = window.setTimeout(() => setLeaving(null), LEAVE_MS + 200);
    return () => window.clearTimeout(id);
  }, [animals]);
  const total = leaving ? Math.max(animals, leaving.to) : animals;
  const spots = Array.from({ length: total }, (_, i) => {
    const sprite = sprites.length > 0 ? sprites[i % sprites.length]! : null;
    return { i, kind: animalKind(i), sprite, gone: i >= animals, ...animalSpot(i) };
  });
  // Hintere Tiere zuerst zeichnen, damit vordere sie verdecken.
  spots.sort((a, b) => a.y - b.y);
  const counts = new Map<string, number>();
  for (const spot of spots) {
    const name = spot.sprite ? spot.sprite.label : ANIMAL_NAMES[spot.kind];
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const summary = animals === 0 ? 'Die Wiese ist noch leer.' : `Auf der Wiese: ${[...counts].map(([name, n]) => `${n} × ${name}`).join(', ')}.`;
  return (
    <figure className="still-meadow" data-cloudy={cloudy ? '' : undefined}>
      <svg className="still-svg" viewBox="0 0 160 90" role="img" aria-label={`${cloudy ? 'Wolken ziehen auf. ' : 'Sonnig und ruhig. '}${summary}`} preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="still-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9fc5d8" />
            <stop offset="1" stopColor="#f2e6c4" />
          </linearGradient>
          <linearGradient id="still-sky-grey" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8d9aa3" />
            <stop offset="1" stopColor="#c9c2ae" />
          </linearGradient>
        </defs>
        <rect width="160" height="90" fill="url(#still-sky)" />
        <rect className="still-sky-grey" width="160" height="90" fill="url(#still-sky-grey)" />
        <g className="still-sun">
          <circle cx="134" cy="20" r="9" fill="#e6b450" />
          <circle cx="134" cy="20" r="13" fill="#e6b450" opacity="0.25" />
        </g>
        <path d="M0 48c22-12 44-14 70-6s54 8 90-4v52H0z" fill="#a9c27a" />
        <path d="M0 58c30-9 60-8 90-1s46 4 70-3v36H0z" fill="#8fb064" />
        <path d="M0 70c40-6 80-5 160 0v20H0z" fill="#7ba055" />
        <g fill="#5f8244" opacity="0.7">
          {[12, 40, 66, 96, 122, 148].map((x, i) => (
            <path key={x} d={`M${x} ${80 + (i % 3) * 3}l1.2-4 1.2 4 1.2-4 1.2 4z`} />
          ))}
        </g>
        <g>
          {spots.map(({ i, kind, sprite, gone, x, y, scale }) => {
            const cx = (x * 160) / 100;
            const feet = (y * 90) / 100;
            const vars = { '--k': (0.85 + ((i * 37) % 30) / 100).toFixed(2), '--d': `${(-((i * 17) % 90) / 10).toFixed(1)}s`, '--dx': 2.5 + (i % 4) } as CSSProperties;
            const arriving = lastArrived === i;
            const from = (x < 50 ? -1 : 1) * (Math.min(x, 100 - x) * 1.6 + 16);
            const width = sprite ? PET_BOX * scale * sprite.size : 0;
            return (
              <g key={i} transform={sprite ? `translate(${(cx - width / 2).toFixed(2)} ${(feet - width * PET_FEET).toFixed(2)})` : `translate(${(cx - 12 * scale).toFixed(2)} ${(feet - 19 * scale).toFixed(2)})`}>
                <g className={gone ? 'still-leave' : arriving ? 'still-enter' : undefined} style={arriving || gone ? ({ '--from': `${from.toFixed(1)}px` } as CSSProperties) : undefined}>
                  <g className="still-drift" style={vars}>
                    <g className="still-duck">
                      {sprite ? (
                        <svg className="still-pet" data-gait={sprite.gait} data-leaving={gone ? '' : undefined} width={width} height={width} viewBox={FIGURE_VIEWS.pet} overflow="visible" aria-hidden="true" dangerouslySetInnerHTML={{ __html: sprite.markup }} />
                      ) : (
                        <g transform={`scale(${(scale * 0.5).toFixed(3)})`}>
                          <ellipse cx="24" cy="38" rx="15" ry="3" fill="#2e2014" opacity="0.18" />
                          <g className="still-bob" data-gait={OLD_GAIT[kind]} data-leaving={gone ? '' : undefined}>
                            <AnimalArt kind={kind} />
                          </g>
                        </g>
                      )}
                    </g>
                    {arriving && <circle className="still-poof" cx={sprite ? width / 2 : 12 * scale} cy={sprite ? width * PET_FEET : 19 * scale} r="4" fill="none" stroke="#fff8e0" strokeWidth="1" />}
                  </g>
                </g>
              </g>
            );
          })}
        </g>
        <g className="still-clouds" fill="#7d8791">
          <g transform="translate(14 8)">
            <ellipse cx="14" cy="10" rx="14" ry="6" />
            <ellipse cx="22" cy="6" rx="9" ry="6" />
            <ellipse cx="8" cy="7" rx="7" ry="5" />
          </g>
          <g transform="translate(70 4)">
            <ellipse cx="16" cy="10" rx="16" ry="7" />
            <ellipse cx="25" cy="5.5" rx="10" ry="6" />
            <ellipse cx="9" cy="6.5" rx="8" ry="5" />
          </g>
          <g transform="translate(112 14)">
            <ellipse cx="13" cy="9" rx="13" ry="6" />
            <ellipse cx="19" cy="5.5" rx="8" ry="5.5" />
          </g>
        </g>
      </svg>
    </figure>
  );
}

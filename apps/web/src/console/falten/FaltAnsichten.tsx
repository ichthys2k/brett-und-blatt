import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import { emptyHeights, matchesViews, MAX_HEIGHT, randomBuilding, sameView, VIEWS, viewOf, type Heights, type View } from '../../lib/ansichten';
import type { Level } from '../../lib/faltAufgaben';

/* Drei Ansichten: Würfelgebäude als Schrägbild, Ansichten zuordnen, zeichnen und nach Ansichten bauen. */

export type ViewKind = 'match' | 'sketch' | 'build';
export interface ViewProps {
  level: Level;
  onSolved: (kind: ViewKind) => void;
}

const newRng = () => Rng.fromSeed(randomSeed());
const size = (level: Level): [number, number] => (level === 'leicht' ? [3, 2] : [3, 3]);
const make = (level: Level) => randomBuilding(newRng(), ...size(level));

/** Schrägbild eines Würfelgebäudes: von hinten nach vorne, unten nach oben, links nach rechts gemalt. */
export function Building({ heights }: { heights: Heights }) {
  const S = 44;
  const D = S / 2;
  const depth = heights.length;
  const cols = heights[0]!.length;
  const w = cols * S + depth * D;
  const h = MAX_HEIGHT * S + depth * D;
  const cubes = [];
  for (let z = depth - 1; z >= 0; z--)
    for (let y = 0; y < MAX_HEIGHT; y++)
      for (let x = 0; x < cols; x++) {
        if (heights[z]![x]! <= y) continue;
        const l = x * S + z * D;
        const t = h - (y + 1) * S - z * D;
        cubes.push(
          <g key={`${x},${y},${z}`}>
            <polygon className="kns-falt-cube-top" points={`${l},${t} ${l + D},${t - D} ${l + S + D},${t - D} ${l + S},${t}`} />
            <polygon className="kns-falt-cube-side" points={`${l + S},${t} ${l + S + D},${t - D} ${l + S + D},${t + S - D} ${l + S},${t + S}`} />
            <rect className="kns-falt-cube-front" x={l} y={t} width={S} height={S} />
          </g>,
        );
      }
  return (
    <svg className="kns-falt-building" viewBox={`-2 -2 ${w + 4} ${h + 4}`} role="img" aria-label={`Würfelgebäude, Höhen von vorne nach hinten: ${heights.map((row) => row.join(' ')).join(', ')}`}>
      {/* Grundfläche, damit man sieht, wie weit hinten ein Würfel steht. */}
      {Array.from({ length: depth }, (_, z) =>
        Array.from({ length: cols }, (_, x) => {
          const l = x * S + z * D;
          const t = h - z * D;
          return <polygon key={`f${x},${z}`} className="kns-falt-floor" points={`${l},${t} ${l + D},${t - D} ${l + S + D},${t - D} ${l + S},${t}`} />;
        }),
      )}
      {cubes}
    </svg>
  );
}

function Grid({ cells, onToggle, label }: { cells: boolean[][]; onToggle?: (r: number, c: number) => void; label: string }) {
  return (
    <div className="kns-falt-view" role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${cells[0]!.length}, 1fr)`, width: `${cells[0]!.length * 2.9}rem` }}>
      {cells.flatMap((row, r) =>
        row.map((on, c) =>
          onToggle ? (
            <button key={`${r},${c}`} type="button" className={on ? 'kns-falt-square kns-falt-square-on' : 'kns-falt-square'} aria-pressed={on} aria-label={`Zeile ${r + 1}, Spalte ${c + 1}`} onClick={() => onToggle(r, c)} />
          ) : (
            <span key={`${r},${c}`} className={on ? 'kns-falt-square kns-falt-square-on' : 'kns-falt-square kns-falt-square-empty'} />
          ),
        ),
      )}
    </div>
  );
}

/** Welches Bild ist welche Ansicht? */
export function MatchTask({ level, onSolved }: ViewProps) {
  const task = () => {
    const rng = newRng();
    const building = randomBuilding(rng, ...size(level));
    const asked = rng.pick(VIEWS);
    const options = [viewOf(building, asked.id)];
    // Falsche Bilder: andere Ansichten desselben Gebäudes, dann von anderen Gebäuden.
    const candidates = [...rng.shuffle(VIEWS).map((v) => viewOf(building, v.id)), ...Array.from({ length: 30 }, () => viewOf(randomBuilding(rng, ...size(level)), asked.id))];
    for (const c of candidates) if (options.length < 4 && !options.some((o) => sameView(o, c))) options.push(c);
    return { building, asked, options: rng.shuffle(options), right: viewOf(building, asked.id) };
  };
  const [t, setT] = useState(task);
  const [answer, setAnswer] = useState<number | null>(null);
  const ok = answer !== null && sameView(t.options[answer]!, t.right);
  return (
    <KnsSection title="Welche Ansicht ist es?" hint={`Welches Bild zeigt: ${t.asked.label}?`}>
      <Building heights={t.building} />
      <div className="kns-falt-options">
        {t.options.map((o, i) => (
          <div key={i} className="kns-falt-option">
            <Grid cells={o} label={`Bild ${'ABCD'[i]}`} />
            <KnsButton
              variant={answer === i ? 'primary' : 'secondary'}
              disabled={answer !== null && answer !== i}
              onClick={() => {
                setAnswer(i);
                if (answer === null && sameView(o, t.right)) onSolved('match');
              }}
            >
              Bild {'ABCD'[i]}
            </KnsButton>
          </div>
        ))}
      </div>
      {answer !== null && <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig.' : `Noch nicht. Richtig ist Bild ${'ABCD'[t.options.findIndex((o) => sameView(o, t.right))]}.`}</KnsBanner>}
      <KnsButton
        onClick={() => {
          setT(task());
          setAnswer(null);
        }}
      >
        Neue Aufgabe
      </KnsButton>
    </KnsSection>
  );
}

/** Die vier Ansichten eines Gebäudes selbst ausmalen. */
export function SketchViewsTask({ level, onSolved }: ViewProps) {
  const blank = (building: Heights) => VIEWS.map((v) => viewOf(building, v.id).map((row) => row.map(() => false)));
  const [building, setBuilding] = useState(() => make(level));
  const [drawn, setDrawn] = useState(() => blank(building));
  const [checked, setChecked] = useState<boolean[] | null>(null);
  const counted = useRef(false);
  const ok = checked?.every(Boolean) ?? false;
  return (
    <KnsSection title="Zeichne die Ansichten" hint="Tippe die Kästchen an, die man aus der jeweiligen Richtung sieht. Beim Grundriss ist vorne unten.">
      <Building heights={building} />
      <div className="kns-falt-options">
        {VIEWS.map((v, i) => (
          <div key={v.id} className="kns-falt-option">
            <span className="kns-falt-label">
              {v.label} {checked ? (checked[i] ? '✓' : '✗') : ''}
            </span>
            <Grid
              cells={drawn[i]!}
              label={v.label}
              onToggle={(r, c) => {
                setChecked(null);
                setDrawn((now) => now.map((view, k) => (k === i ? view.map((row, y) => row.map((on, x) => (y === r && x === c ? !on : on))) : view)));
              }}
            />
          </div>
        ))}
      </div>
      <div className="kns-falt-actions">
        <KnsButton
          variant="primary"
          onClick={() => {
            const next = VIEWS.map((v, i) => sameView(drawn[i]!, viewOf(building, v.id)));
            setChecked(next);
            if (!counted.current && next.every(Boolean)) {
              counted.current = true;
              onSolved('sketch');
            }
          }}
        >
          Prüfen
        </KnsButton>
        <KnsButton
          onClick={() => {
            const next = make(level);
            counted.current = false;
            setBuilding(next);
            setDrawn(blank(next));
            setChecked(null);
          }}
        >
          Neue Aufgabe
        </KnsButton>
      </div>
      {checked && <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Alle vier Ansichten stimmen.' : 'Schau dir die Ansichten mit ✗ noch einmal an.'}</KnsBanner>}
    </KnsSection>
  );
}

/** Nach vorgegebenen Ansichten bauen; jede passende Bauweise zählt. */
export function BuildViewsTask({ level, onSolved }: ViewProps) {
  const views: View[] = level === 'leicht' ? ['oben', 'vorne', 'rechts'] : ['oben', 'vorne', 'links'];
  const [cols, rows] = size(level);
  const [target, setTarget] = useState(() => make(level));
  const [built, setBuilt] = useState(() => emptyHeights(cols, rows));
  const [solved, setSolved] = useState(false);
  const counted = useRef(false);
  const tap = (z: number, x: number) => {
    const next = built.map((row, i) => row.map((v, j) => (i === z && j === x ? (v + 1) % (MAX_HEIGHT + 1) : v)));
    setBuilt(next);
    const ok = matchesViews(next, target, views);
    if (ok && !counted.current) {
      counted.current = true;
      onSolved('build');
    }
    setSolved(ok);
  };
  return (
    <KnsSection title="Baue nach den Ansichten" hint="Tippe im Bauplan auf ein Feld, um dort einen Würfel dazuzustellen. Nach drei Würfeln ist das Feld wieder leer.">
      <div className="kns-falt-options">
        {views.map((v) => (
          <div key={v} className="kns-falt-option">
            <span className="kns-falt-label">
              {VIEWS.find((x) => x.id === v)!.label} {sameView(viewOf(built, v), viewOf(target, v)) ? '✓' : ''}
            </span>
            <Grid cells={viewOf(target, v)} label={`Vorgabe ${v}`} />
          </div>
        ))}
      </div>
      <div className="kns-falt-options">
        <div className="kns-falt-option">
          <span className="kns-falt-label">Bauplan (vorne ist unten)</span>
          <div className="kns-falt-view" role="group" aria-label="Bauplan" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, width: `${cols * 3.4}rem` }}>
            {[...built.keys()].reverse().flatMap((z) =>
              built[z]!.map((v, x) => (
                <button key={`${x},${z}`} type="button" className={v ? 'kns-falt-square kns-falt-square-on' : 'kns-falt-square'} aria-label={`Reihe ${z + 1} von vorne, Spalte ${x + 1}: ${v} Würfel`} onClick={() => tap(z, x)}>
                  {v || ''}
                </button>
              )),
            )}
          </div>
        </div>
        <div className="kns-falt-option">
          <Building heights={built} />
        </div>
      </div>
      {solved && <KnsBanner tone="success">Passt zu allen Ansichten. Vielleicht gibt es auch eine Lösung mit weniger Würfeln?</KnsBanner>}
      <KnsButton
        onClick={() => {
          counted.current = false;
          setTarget(make(level));
          setBuilt(emptyHeights(cols, rows));
          setSolved(false);
        }}
      >
        Neue Aufgabe
      </KnsButton>
    </KnsSection>
  );
}

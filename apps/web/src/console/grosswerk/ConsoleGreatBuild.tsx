/*
 * Probeseite `#/grosswerk` (#2577, Z3): ein Abschnitt eines Großwerks selbst nach Bauplan setzen. Unverlinkt, speichert nichts;
 * sie soll nur zeigen, ob Kinder das gern tun, bevor es in die Fabrik kommt. Regeln in `plan.ts`.
 */
import { KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState, type KeyboardEvent } from 'react';
import { sound } from '../../lib/sound';
import { ConsoleFrame } from '../ConsoleFrame';
import { PARTS, PART_IDS, REMOVE, SPOTS, START, isFinished, place, type Build, type Choice, type PartId } from './plan';
import './grosswerk.css';

const [CX, CY, IN, OUT] = [200, 150, 60, 90];
const polar = (radius: number, degrees: number): string =>
  `${(CX + radius * Math.cos((degrees * Math.PI) / 180)).toFixed(1)} ${(CY - radius * Math.sin((degrees * Math.PI) / 180)).toFixed(1)}`;
/** Ein Stein des Bogens: Keil zwischen zwei Winkeln (180° = links). */
const wedge = (from: number, to: number): string =>
  `M${polar(OUT, from)}A${OUT} ${OUT} 0 0 1 ${polar(OUT, to)}L${polar(IN, to)}A${IN} ${IN} 0 0 0 ${polar(IN, from)}Z`;
const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}Z`;
const STEP = 180 / 7;

const SHAPES: Readonly<Record<string, string>> = {
  'fund-l': box(98, 258, 54, 18),
  'fund-r': box(248, 258, 54, 18),
  ...Object.fromEntries([1, 2, 3].flatMap((n) => [[`pfeiler-l${n}`, box(110, 258 - n * 36, 30, 36)], [`pfeiler-r${n}`, box(260, 258 - n * 36, 30, 36)]])),
  geruest: `M142 258V150A58 58 0 0 1 258 150V258H246V152A46 46 0 0 0 154 152V258Z M154 186H246V196H154Z`,
  ...Object.fromEntries([1, 2, 3].flatMap((n) => [
    [`bogen-l${n}`, wedge(180 - (n - 1) * STEP, 180 - n * STEP)],
    [`bogen-r${n}`, wedge(n * STEP, (n - 1) * STEP)],
  ])),
  schluss: wedge(180 - 3 * STEP, 3 * STEP),
  'mauer-l': `M110 56H200V60A90 90 0 0 0 110 150Z`,
  'mauer-r': `M290 56H200V60A90 90 0 0 1 290 150Z`,
  'balken-l': 'M96 56L200 14V28L130 56Z',
  'balken-r': 'M304 56L200 14V28L270 56Z',
  'ziegel-l': 'M74 56L200 0V18L112 56Z',
  'ziegel-r': 'M326 56L200 0V18L288 56Z',
};

/** Kleines Bild je Teil für die Auswahl. */
const ICONS: Readonly<Record<PartId, string>> = {
  fundament: box(2, 14, 28, 10),
  quader: box(7, 7, 18, 20),
  geruest: 'M5 28V14A11 11 0 0 1 27 14V28H22V15A6 6 0 0 0 10 15V28Z',
  bogen: 'M4 26L10 6H22L28 26Z',
  schluss: 'M6 5H26L20 27H12Z',
  balken: 'M3 24L27 5L30 10L6 29Z',
  ziegel: 'M2 22L16 6L30 22L25 25L16 14L7 25Z',
};

export function ConsoleGreatBuild() {
  const [build, setBuild] = useState<Build>(START);
  const [choice, setChoice] = useState<Choice>('fundament');
  const [say, setSay] = useState('Wähle ein Teil und tippe auf eine gestrichelte Stelle im Bauplan.');
  const tap = (id: string): void => {
    const result = place(build, id, choice);
    setBuild(result.build);
    setSay(result.text);
    if (result.kind !== 'no') sound.play(result.kind === 'fall' ? 'aufbau-steinbruch' : 'block-setzen');
  };
  const keys = (id: string) => (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    tap(id);
  };
  const done = isFinished(build);
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Das erste Tor" subtitle="Bau es selbst, Stein für Stein. (Probe)">
        <KnsSection>
          <div className="gw">
            <svg className="gw-plan" viewBox="0 0 400 290" role="group" aria-label="Bauplan des Tors">
              <path className="gw-ground" d="M0 276H400V290H0Z" />
              {SPOTS.map(({ id, part, label }) => {
                const there = build.done.has(id);
                // Das herausgenommene Gerüst verschwindet ganz vom Plan.
                if (id === 'geruest' && build.freed) return null;
                // Die Ziegel erscheinen erst, wenn beide Balken liegen; vorher verdecken sie nur die Balkenstellen.
                if (part === 'ziegel' && !(build.done.has('balken-l') && build.done.has('balken-r'))) return null;
                return (
                  <path
                    key={id} d={SHAPES[id]} className={`gw-spot gw-${part}`} data-da={there ? '' : undefined} data-stelle={id}
                    role="button" tabIndex={0} aria-label={`${label}: ${there ? PARTS[part].name : 'leer'}`}
                    onClick={() => tap(id)} onKeyDown={keys(id)}
                  />
                );
              })}
            </svg>
            <div className="gw-seite">
              <p className="gw-say" role="status">{say}</p>
              <div className="gw-teile" role="group" aria-label="Teil wählen">
                {PART_IDS.map((id) => (
                  <KnsButton key={id} data-teil={id} aria-pressed={choice === id} variant={choice === id ? 'primary' : undefined} onClick={() => setChoice(id)}>
                    <svg viewBox="0 0 32 32" aria-hidden="true" className={`gw-icon gw-${id}`}><path d={ICONS[id]} /></svg>
                    {PARTS[id].name}
                  </KnsButton>
                ))}
                <KnsButton data-teil={REMOVE} aria-pressed={choice === REMOVE} variant={choice === REMOVE ? 'primary' : undefined} onClick={() => setChoice(REMOVE)}>
                  Wegnehmen
                </KnsButton>
              </div>
              <KnsButton
                variant={done ? 'primary' : undefined}
                onClick={() => {
                  setBuild(START);
                  setChoice('fundament');
                  setSay('Neuer Bauplatz. Womit fängst du an?');
                }}
              >
                Neu anfangen
              </KnsButton>
            </div>
          </div>
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

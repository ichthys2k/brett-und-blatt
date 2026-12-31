/*
 * Bauplan zum Selbersetzen (#2577, Z3): Schrittliste, Plan und Teile eines Bauwerks. Benutzt von `#/grosswerk` und vom Fenster der
 * Großprojekte; speichert nichts. Regeln in `plan.ts`.
 */
import { KnsButton } from '@brett-und-blatt/ui';
import { useState, type KeyboardEvent } from 'react';
import { sound } from '../../lib/sound';
import { PARTS, REMOVE, START, currentStep, isFinished, partsOf, place, type Build, type Choice, type PartId, type Work } from './plan';
import './grosswerk.css';

/** Kleines Bild je Teil für die Auswahl. */
const ICONS: Readonly<Record<PartId, string>> = {
  fundament: 'M2 14h28v10H2Z',
  quader: 'M7 7h18v20H7Z',
  geruest: 'M5 28V14A11 11 0 0 1 27 14V28H22V15A6 6 0 0 0 10 15V28Z',
  bogen: 'M4 26L10 6H22L28 26Z',
  schluss: 'M6 5H26L20 27H12Z',
  balken: 'M3 24L27 5L30 10L6 29Z',
  ziegel: 'M2 22L16 6L30 22L25 25L16 14L7 25Z',
  mast: 'M12 3h8v26h-8Z',
  strebe: 'M4 28L22 4L28 8L10 30Z',
  ausleger: 'M3 12h26v8H3Z',
  rolle: 'M6 16a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z',
  seil: 'M14 3h4v26h-4Z',
  korb: 'M5 12H27L23 28H9Z',
  stange: 'M7 3h4v26H7Z M21 3h4v26h-4Z M7 14h18v4H7Z',
  stuhl: 'M4 6h24v6H4Z M6 12h5v18H6Z M21 12h5v18h-5Z',
  glocke: 'M5 26C11 23 8 7 16 7S21 23 27 26Z',
  spitze: 'M4 28L16 4L28 28Z',
  engel: 'M16 4L26 28H6Z',
};

/** Controller drücken mit `click()`; das haben Formen im SVG von sich aus nicht. */
const clickable = (node: SVGPathElement | null): void => {
  if (node) Object.assign(node, { click: () => node.dispatchEvent(new MouseEvent('click', { bubbles: true })) });
};

/** `key={work.id}` geben, damit Teil und Satz beim Wechsel neu anfangen. */
export function Bauplan({ work, build, onBuild }: { work: Work; build: Build; onBuild: (build: Build) => void }) {
  const parts = partsOf(work);
  const [choice, setChoice] = useState<Choice>(parts[0]!);
  const [say, setSay] = useState<string>(work.steps[currentStep(work, build)]?.hint ?? work.done);
  const now = currentStep(work, build);
  const dran = new Set(work.steps[now]?.spots ?? []);
  const removing = now < work.steps.length && work.steps[now]!.spots.length === 0;
  if (removing) dran.add(work.temp!.spot);
  const tap = (id: string): void => {
    const result = place(work, build, id, choice);
    onBuild(result.build);
    setSay(result.text);
    if (result.kind !== 'no') sound.play(result.kind === 'fall' ? 'aufbau-steinbruch' : 'block-setzen');
  };
  const keys = (id: string) => (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    tap(id);
  };
  const again = (): void => {
    onBuild(START);
    setChoice(parts[0]!);
    setSay(work.steps[0]!.hint);
  };
  return (
    <>
          <ol className="gw-schritte" aria-label="Reihenfolge">
            {work.steps.map((s, i) => (
              <li key={s.label} data-da={i < now ? '' : undefined} aria-current={i === now ? 'step' : undefined}>{i < now ? '✓ ' : `${i + 1}. `}{s.label}</li>
            ))}
          </ol>
          <div className="gw">
            <svg className="gw-plan" viewBox="0 0 400 290" role="group" aria-label={`Bauplan: ${work.name}`}>
              <path className="gw-ground" d="M0 276H400V290H0Z" />
              {work.spots.map(({ id, part, label, d, late, on }) => {
                const there = build.done.has(id);
                // Das herausgenommene Gerüst verschwindet ganz vom Plan.
                if (id === work.temp?.spot && build.freed) return null;
                if (late && !on.every((o) => build.done.has(o))) return null;
                return (
                  <path
                    key={id} d={d} className={`gw-spot gw-${part}`} data-da={there ? '' : undefined} data-stelle={id}
                    data-jetzt={dran.has(id) && (removing ? there : !there) ? '' : undefined}
                    ref={clickable} role="button" tabIndex={0} aria-label={`${label}: ${there ? PARTS[part].name : 'leer'}`}
                    onClick={() => tap(id)} onKeyDown={keys(id)}
                  />
                );
              })}
            </svg>
            <div className="gw-seite">
              <p className="gw-say" role="status">{say}</p>
              <div className="gw-teile" role="group" aria-label="Teil wählen">
                {parts.map((id) => (
                  <KnsButton key={id} data-teil={id} aria-pressed={choice === id} variant={choice === id ? 'primary' : undefined} onClick={() => setChoice(id)}>
                    <svg viewBox="0 0 32 32" aria-hidden="true" className={`gw-icon gw-${id}`}><path d={ICONS[id]} /></svg>
                    {PARTS[id].name}
                  </KnsButton>
                ))}
                {work.temp && (
                  <KnsButton data-teil={REMOVE} aria-pressed={choice === REMOVE} variant={choice === REMOVE ? 'primary' : undefined} onClick={() => setChoice(REMOVE)}>
                    Wegnehmen
                  </KnsButton>
                )}
              </div>
              <KnsButton variant={isFinished(work, build) ? 'primary' : undefined} onClick={again}>Neu anfangen</KnsButton>
            </div>
          </div>
    </>
  );
}

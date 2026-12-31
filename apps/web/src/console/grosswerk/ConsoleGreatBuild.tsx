/*
 * Probeseite `#/grosswerk` (#2577, Z3): Abschnitte großer Bauwerke selbst nach Bauplan setzen. Unverlinkt, speichert nichts;
 * sie soll nur zeigen, ob Kinder das gern tun, bevor es in die Fabrik kommt. Regeln in `plan.ts`.
 */
import { KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState, type KeyboardEvent } from 'react';
import { sound } from '../../lib/sound';
import { ConsoleFrame } from '../ConsoleFrame';
import { PARTS, REMOVE, START, WORKS, currentStep, isFinished, partsOf, place, type Build, type Choice, type PartId, type Work } from './plan';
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

export function ConsoleGreatBuild() {
  const [workId, setWorkId] = useState<string>(WORKS[0].id);
  // Jedes Bauwerk behält seinen Stand, solange die Seite offen ist.
  const [builds, setBuilds] = useState<Readonly<Record<string, Build>>>({});
  const work: Work = WORKS.find((w) => w.id === workId)!;
  const build = builds[work.id] ?? START;
  const parts = partsOf(work);
  const [choice, setChoice] = useState<Choice>(parts[0]!);
  const [say, setSay] = useState<string>(work.steps[0]!.hint);
  const now = currentStep(work, build);
  const dran = new Set(work.steps[now]?.spots ?? (work.temp ? [work.temp.spot] : []));
  const removing = now < work.steps.length && work.steps[now]!.spots.length === 0;
  const tap = (id: string): void => {
    const result = place(work, build, id, choice);
    setBuilds({ ...builds, [work.id]: result.build });
    setSay(result.text);
    if (result.kind !== 'no') sound.play(result.kind === 'fall' ? 'aufbau-steinbruch' : 'block-setzen');
  };
  const keys = (id: string) => (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    tap(id);
  };
  const open = (next: Work, fresh: boolean): void => {
    const stand = fresh ? START : (builds[next.id] ?? START);
    setWorkId(next.id);
    if (fresh) setBuilds({ ...builds, [next.id]: START });
    setChoice(partsOf(next)[0]!);
    setSay(next.steps[currentStep(next, stand)]?.hint ?? next.done);
  };
  const done = isFinished(work, build);
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Große Bauwerke" subtitle="Bau es selbst, Stück für Stück. (Probe)">
        <div className="gw-werke" role="group" aria-label="Bauwerk wählen">
          {WORKS.map((w) => (
            <KnsButton key={w.id} data-werk={w.id} aria-pressed={w.id === work.id} variant={w.id === work.id ? 'primary' : undefined} onClick={() => open(w, false)}>
              {w.name}{isFinished(w, builds[w.id] ?? START) ? ' ✓' : ''}
            </KnsButton>
          ))}
        </div>
        <KnsSection>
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
                    role="button" tabIndex={0} aria-label={`${label}: ${there ? PARTS[part].name : 'leer'}`}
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
              <KnsButton variant={done ? 'primary' : undefined} onClick={() => open(work, true)}>Neu anfangen</KnsButton>
            </div>
          </div>
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

/*
 * Bedienfeld zum Abstecken (D7): Punkte setzen, heben, Bauweise wählen, die Meldungen und das Höhenprofil lesen, bauen.
 * Alles sind gewöhnliche Knöpfe, damit es mit Finger, Maus, Tastatur und Controller geht; „Punkt in die Mitte“ ersetzt das Antippen.
 */
import { topModal, useInputIntent } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sound } from '../../lib/sound';
import type { Runner } from '../fabrikGelaende/runner';
import { BUILDS, GRADES, MAX_PLANS, MAX_RAILS, RADII, UP_STEP, asRailPlan, pegsOf, planRail, radiusOf, railPlanName, storeNear, trainTravel, warename, type Plan } from './railModel';
import type { RailStore } from './railStore';
import { Sticker, type ArtName } from '../fabrikGelaende/sticker';
import { canEase, ease, panelLine } from './railGuide';
import { MatsCard } from './RailMats';
import './rail.css';

const PAN = 16;

export function RailPanel({ runner, store }: { runner: Runner; store: RailStore }) {
  const { pegs, chosen, rails, plans, editing, camera, radius, grade, seek } = useSyncExternalStore(store.subscribe, store.get);
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const [ware, setWare] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    store.surface(surface.current);
    root.current?.querySelector<HTMLElement>('[data-haupt]')?.focus({ preventScroll: true });
    return () => store.surface(null);
  }, [store]);
  useInputIntent((intent) => {
    if (intent !== 'menu') return false;
    store.close();
    return true;
  }, 25);
  // E und Q heben und senken den gewählten Punkt. Die Welt ruht beim Abstecken und braucht die Tasten nicht.
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      const step = e.code === 'KeyE' ? UP_STEP : e.code === 'KeyQ' ? -UP_STEP : 0;
      if (!step || e.ctrlKey || e.metaKey || e.altKey || topModal() !== root.current) return;
      const { pegs: now, chosen: at } = store.get();
      const picked = now[at];
      if (!picked) return;
      e.preventDefault();
      store.change(at, { up: picked.up + step });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [store]);

  const plan = planRail(runner.works, pegs, { radius, grade });
  const wares = plan.from ? runner.works.waresAt(plan.from) : [];
  const chosenWare = ware !== null && wares.includes(ware) ? ware : wares[0];
  const full = rails.length >= MAX_RAILS;
  const ready = !full && plan.problems.length === 0 && pegs.length > 1 && !!plan.from && !!plan.to && chosenWare !== undefined;
  const draft = store.shared ? null : asRailPlan(runner.works, plan);
  const plansFull = editing < 0 && plans.length >= MAX_PLANS;
  const travel = ready && plan.survey.line ? trainTravel(plan.survey.line) : null;
  const peg = pegs[chosen];

  const lay = ({ from, to, track }: Plan, load: number, time: { there: number; back: number }, planned: number): void => {
    runner.saveRail(from!, to!, load, time, track, (line) => {
      sound.play('aufbau-band');
      store.add({ track, from: from!, to: to!, line }, planned);
    });
  };
  const build = (): void => {
    if (ready && travel) lay(plan, chosenWare, travel, editing);
  };
  // Baut die Planung gleich; gibt es etwas zu melden oder zu wählen, öffnet sie sich stattdessen zum Ändern.
  const buildPlan = (index: number): void => {
    const { track } = plans[index]!;
    const drafted = planRail(runner.works, pegsOf(runner.works, track), { radius: radiusOf(track) });
    const loads = drafted.from ? runner.works.waresAt(drafted.from) : [];
    if (!full && drafted.problems.length === 0 && drafted.survey.line && loads.length === 1) {
      lay(drafted, loads[0]!, trainTravel(drafted.survey.line), index);
      return;
    }
    store.editPlan(index);
    setMore(false);
  };

  return (
    <div ref={root} className="ezw hill-bau rail-bau" role="dialog" aria-modal="true" aria-label="Gleise verlegen">
      <div ref={surface} className="hill-flaeche" data-testid="rail-flaeche" />
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" data-haupt="" onClick={store.close}>✓ Fertig</button>
        <MatsCard line={panelLine(runner.works, plan, pegs, seek)} />
      </div>
      <div className="rail-schieben" role="group" aria-label="Ansicht">
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Norden" onClick={() => store.pan(0, -PAN)}>▲</button>
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Westen" onClick={() => store.pan(-PAN, 0)}><span>▲</span></button>
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Osten" onClick={() => store.pan(PAN, 0)}><span>▲</span></button>
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Süden" onClick={() => store.pan(0, PAN)}><span>▲</span></button>
        <button type="button" className="ezw-knopf" aria-label="Näher" onClick={() => store.zoom(1 / 1.25)}>＋</button>
        <button type="button" className="ezw-knopf" aria-label="Weiter weg" onClick={() => store.zoom(1.25)}>－</button>
        <span className="rail-kreuz" aria-hidden="true">+</span>
      </div>
      <div className="rail-unten">
        {more && pegs.length > 1 && plan.survey.line && <Profile plan={plan} />}
        {more && peg && (
          <div className="rail-reihe">
            <button type="button" className="ezw-knopf" aria-label="Vorheriger Punkt" disabled={chosen === 0} onClick={() => store.choose(chosen - 1)}>‹</button>
            <span className="ezw-schild">Punkt {chosen + 1}{storeNear(runner.works, peg.x, peg.z) ? ' (Lager)' : ''}: {peg.up > 0 ? '+' : ''}{peg.up.toLocaleString('de-DE')} m</span>
            <button type="button" className="ezw-knopf" aria-label="Nächster Punkt" disabled={chosen === pegs.length - 1} onClick={() => store.choose(chosen + 1)}>›</button>
            <button type="button" className="ezw-knopf" aria-keyshortcuts="E" onClick={() => store.change(chosen, { up: peg.up + UP_STEP })}>Höher</button>
            <button type="button" className="ezw-knopf" aria-keyshortcuts="Q" onClick={() => store.change(chosen, { up: peg.up - UP_STEP })}>Tiefer</button>
            {chosen < pegs.length - 1 && BUILDS.map((b) => (
              <button key={b.id} type="button" className="ezw-knopf" aria-pressed={peg.build === b.id} onClick={() => store.change(chosen, { build: b.id })}>{b.name}</button>
            ))}
            {chosen < pegs.length - 1 && (
              <button type="button" className="ezw-knopf" aria-pressed={peg.rack === true} onClick={() => store.change(chosen, { rack: !peg.rack })}>Zahnstange</button>
            )}
            {pegs.length > 2 && <button type="button" className="ezw-knopf" onClick={store.even}>Gleichmäßig steigen</button>}
          </div>
        )}
        {more && (
          <div className="rail-reihe">
            <div className="rail-reihe" role="group" aria-label="Halbmesser der Bögen">
              <span className="ezw-schild">Bogen</span>
              {RADII.map((r) => (
                <button key={r} type="button" className="ezw-knopf" aria-pressed={radius === r} onClick={() => store.curve(r)}>{r} m</button>
              ))}
            </div>
            <div className="rail-reihe" role="group" aria-label="Größte Steigung">
              <span className="ezw-schild">Steigung höchstens</span>
              {GRADES.map((g) => (
                <button key={g} type="button" className="ezw-knopf" aria-pressed={grade === g} onClick={() => store.steepest(g)}>{g / 10} %</button>
              ))}
            </div>
          </div>
        )}
        {more && rails.map((rail, i) => (
          <div key={i} className="rail-reihe">
            <span className="ezw-schild">Gleis {i + 1}: {runner.works.storeName(rail.from)} → {runner.works.storeName(rail.to)}</span>
            <button type="button" className="ezw-knopf" onClick={() => {
              runner.removeLine(rail.line, () => store.remove(i));
            }}>Abbauen</button>
          </div>
        ))}
        {more && plans.map((saved, i) => (
          <div key={i} className="rail-reihe" role="group" aria-label={`Planung ${i + 1}`}>
            <span className="ezw-schild">Planung {i + 1}: {railPlanName(runner.works, saved)}</span>
            <button type="button" className="ezw-knopf" aria-pressed={editing === i} onClick={() => {
              store.editPlan(i);
              setMore(false);
            }}>Ändern</button>
            <button type="button" className="ezw-knopf" onClick={() => store.dropPlan(i)}>Verwerfen</button>
            <button type="button" className="ezw-knopf" disabled={full} onClick={() => buildPlan(i)}>Bauen</button>
          </div>
        ))}
        {full && pegs.length > 1 && (
          <div className="rail-reihe">
            <span className="ezw-schild">Mehr als {MAX_RAILS} Gleise gehen nicht.</span>
          </div>
        )}
        {wares.length > 1 && (
          <div className="rail-reihe" role="group" aria-label="Ware">
            {wares.map((w) => (
              <button key={w} type="button" className="ezw-knopf" aria-pressed={w === chosenWare} onClick={() => setWare(w)}>{warename(w)}</button>
            ))}
          </div>
        )}
        <div className="rail-reihe">
          <Tool art="graben" label="Punkt in die Mitte" disabled={rails.length >= MAX_RAILS} onPress={() => camera && store.tap(camera.x, camera.z)} />
          {peg && <Tool art="zurueck" label="Punkt weg" onPress={() => store.removePeg(chosen)} />}
          {plan.from && plan.to && plan.from.area !== plan.to.area && rails.length < MAX_RAILS && (
            <Tool art="linien" label={seek === 'busy' ? 'Suche läuft …' : 'Weg vorschlagen'} knopf="vorschlag" onPress={store.suggest} />
          )}
          {canEase(plan, pegs) && <Tool art="wooden-gear" label="Zahnrad einbauen" knopf="zahnrad" onPress={() => store.replace(ease(runner.works, pegs))} />}
          <Tool art="bahn" label="Gleis bauen" knopf="bauen-gleis" main disabled={!ready} onPress={build} />
          {draft && (
            <Tool art="paper" label={plansFull ? 'Planungen voll' : 'Planung speichern'} knopf="planung" disabled={plansFull} onPress={() => store.savePlan(draft)} />
          )}
          <Tool art="mehr" label="Mehr" expanded={more} onPress={() => setMore(!more)} />
          {editing >= 0 && <span className="ezw-schild">Du änderst Planung {editing + 1}</span>}
          {travel && plan.survey.line && (
            <span className="ezw-schild">{Math.round(plan.survey.line.length / 100)} m Gleis, Fahrt {Math.round((travel.there + 200) / 20)} s</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Tool({ art, label, knopf, main, disabled, expanded, onPress }: {
  art: ArtName; label: string; knopf?: string; main?: boolean; disabled?: boolean; expanded?: boolean; onPress: () => void;
}) {
  return (
    <button type="button" className="hfa-werkzeug" data-knopf={knopf} data-haupt={main ? '' : undefined} disabled={disabled} aria-expanded={expanded} onClick={onPress}>
      <Sticker art={art} size={36} />
      {label}
    </button>
  );
}

/** Höhenprofil: braun der Boden, dunkel das Gleis; die Punkte sind die Pflöcke. */
function Profile({ plan }: { plan: Plan }) {
  const { line, ground } = plan.survey;
  const { samples, length } = line!;
  const all = [...ground, ...samples.map((s) => s.y)];
  const [lo, hi] = [Math.min(...all) - 100, Math.max(...all) + 100];
  const x = (s: number): number => (s / length) * 300;
  const y = (cm: number): number => 58 - ((cm - lo) / Math.max(400, hi - lo)) * 56;
  const path = (values: readonly number[]): string => values.map((v, i) => `${i ? 'L' : 'M'}${x(samples[i]!.s).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return (
    <svg className="rail-profil" viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Höhenprofil: Boden und Gleis">
      <path d={`${path(ground)}L300 60L0 60Z`} fill="#8a6b45" />
      <path d={path(samples.map((s) => s.y))} fill="none" stroke="#fff4d8" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/*
 * Tüftelrätsel (Z2, #2577): eine halbfertige Anlage in Ordnung bringen. Teile wählen, Felder antippen, Probelauf. Regeln und
 * Rätsel liegen in `packages/tueftelraetsel`; gemerkt wird nur auf dem Gerät, welche gelöst sind.
 */
import { WARE, WARES, laneDir, type BuildingKey, type WareKey } from '@brett-und-blatt/fabrik';
import { LEVEL_CM, RIDDLES, act, goalWindow, riddleOf, runRiddle, startRiddle, undo, type Point, type Problem, type Riddle, type RunResult } from '@brett-und-blatt/tueftelraetsel';
import { KnsButton, KnsInfoRow, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useMemo, useReducer, useState } from 'react';
import { TUEFTEL_ANKUNFT } from '@brett-und-blatt/world-mutschelbach';
import { standortVergessen } from '@brett-und-blatt/world-mutschelbach/standort';
import { ankunftMerken } from '../../lib/mutschelbachPortale';
import { useQuestVoice } from '../../lib/questVoice';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { Sticker, isArt } from '../fabrikGelaende/sticker';
import { bandFrom, cellsAlong, choicesFor, herkunft, markSolved, nameOf, partsLeft, readSolved } from './logic';
import './tueftel.css';

const WHY: Partial<Record<Problem, string>> = {
  parts: 'Davon liegt nichts mehr bereit.', belts: 'So viel Band hast du nicht.', fixed: 'Das steht fest und bleibt.', 'no-dig': 'Hier darf nicht gegraben werden.',
  outside: 'Das liegt außerhalb des Platzes.', nothing: 'Da ändert sich nichts.',
};
const ARROWS = ['→', '↓', '←', '↑'];
const wareName = (ware: WareKey): string => WARES[WARE[ware]]!.name;

export function TueftelPage({ id }: { id?: string | undefined }) {
  const riddle = id ? riddleOf(id) : undefined;
  return <ConsoleFrame tab={null}>{riddle ? <Play key={riddle.id} riddle={riddle} /> : <List />}</ConsoleFrame>;
}

function List() {
  const solved = readSolved();
  const chapters = [...new Set(RIDDLES.map((r) => r.chapter))];
  return (
    <KnsPage
      title="Tüftelrätsel" subtitle={`${solved.filter((id) => riddleOf(id)).length} von ${RIDDLES.length} gelöst. Bring kaputte Anlagen wieder zum Laufen.`}
      actions={<KnsButton onClick={() => navigate(paths.world('mutschelbach'))}>Zurück nach Mutschelbach</KnsButton>}
    >
      {chapters.map((chapter) => (
        <KnsSection key={chapter} title={`Kapitel ${chapter}`}>
          <div className="tft-list">
            {RIDDLES.filter((r) => r.chapter === chapter).map((r) => (
              <KnsButton key={r.id} data-riddle={r.id} onClick={() => navigate(paths.tueftelRaetsel(r.id))}>
                {solved.includes(r.id) ? '✓ ' : ''}{r.title}
              </KnsButton>
            ))}
          </div>
        </KnsSection>
      ))}
    </KnsPage>
  );
}

type Tool = 'belt' | 'remove' | 'dig' | BuildingKey;

function Play({ riddle }: { riddle: Riddle }) {
  const [round, setRound] = useState(0);
  const session = useMemo(() => startRiddle(riddle), [riddle, round]);
  const [, changed] = useReducer((n: number) => n + 1, 0);
  const [tool, setTool] = useState<Tool>('belt');
  const [taps, setTaps] = useState<readonly Point[]>([]);
  const [turn, setTurn] = useState(0);
  const [bridge, setBridge] = useState(false);
  const [ware, setWare] = useState<WareKey | null>(null);
  const [level, setLevel] = useState(0);
  const [message, setMessage] = useState('');
  const [tips, setTips] = useState(0);
  const [result, setResult] = useState<RunResult | null>(null);
  const { site } = session;
  const width = site.width;
  const at = ([x, y]: Point): number => y * width + x;
  const occupied = (p: Point): boolean => site.owner[at(p)] !== 0;
  const band = taps.length > 0 ? bandFrom(taps, occupied, turn, bridge) : null;
  const ghost = new Set((band?.path ?? cellsAlong(taps)).map(at));
  const lastBelt = band?.path[band.path.length - 1];
  const solved = result?.solved === true;
  const parts = (Object.keys(riddle.parts) as BuildingKey[]);
  const choice = tool !== 'belt' && tool !== 'remove' && tool !== 'dig' ? choicesFor(riddle, tool) : null;
  const chosen = choice ? (ware && choice.wares.includes(ware) ? ware : choice.wares[0]!) : null;

  const text = [solved ? riddle.done : riddle.task, ...riddle.hints.slice(0, solved ? 0 : tips)];
  const items = useMemo(() => text.map((t) => ({ text: t })), [text.join('\n')]);
  const { speaks, say } = useQuestVoice(items);

  const done = (problem: Problem | null) => {
    setMessage(problem ? (WHY[problem] ?? 'Dort passt das nicht.') : '');
    if (!problem) setResult(null);
    changed();
  };
  const lay = (next: readonly Point[] = taps) => {
    const action = bandFrom(next, occupied, turn, bridge);
    if (!action) return setMessage('Tippe auch auf ein freies Feld.');
    done(act(session, action));
    setTaps([]);
    setTurn(0);
  };
  const tap = (p: Point) => {
    if (solved) return;
    if (tool === 'belt') {
      // Ein Tipp auf ein Gebäude nach dem ersten Feld schließt das Band dort an.
      if (occupied(p) && taps.some((t) => !occupied(t))) return lay([...taps, p]);
      return setTaps([...taps, p]);
    }
    if (tool === 'remove') return done(act(session, { do: 'remove', cells: [p] }));
    if (tool === 'dig') return done(act(session, { do: 'dig', from: p, level }));
    done(act(session, { do: 'place', part: tool, at: p, ...(choice && chosen ? { [choice.field]: chosen } : {}) }));
  };
  const pick = (next: Tool) => {
    setTool(next);
    setTaps([]);
    setTurn(0);
    setMessage('');
  };
  const run = () => {
    const outcome = runRiddle(session);
    setResult(outcome);
    if (outcome.solved) markSolved(riddle.id);
    setTaps([]);
    setMessage(outcome.solved ? 'Geschafft!' : 'Noch kommt nicht genug an.');
  };
  const every = goalWindow(riddle.goals);
  const platz = herkunft(riddle.id);
  const buildings = [...site.buildings.values()];

  return (
    <KnsPage
      title={riddle.title} subtitle={riddle.place}
      actions={
        <>
          {speaks && <KnsButton onClick={() => say(items)}>Vorlesen</KnsButton>}
          {platz && <KnsButton onClick={() => { standortVergessen(); ankunftMerken(`${TUEFTEL_ANKUNFT}${riddle.id}`); navigate(platz); }}>Zurück zum Platz</KnsButton>}
          <KnsButton onClick={() => navigate(paths.tueftel)}>Alle Rätsel</KnsButton>
        </>
      }
    >
      <div className="tft" data-tueftel={riddle.id} data-solved={solved || undefined}>
        <div className="tft-board-box">
          <p className="tft-task">{solved ? riddle.done : riddle.task}</p>
          {riddle.hints.slice(0, tips).map((hint) => <p key={hint} className="tft-tip">{hint}</p>)}
          <div className="tft-board" style={{ gridTemplateColumns: `repeat(${width}, 1fr)`, maxWidth: `${width * 56}px` }}>
            {[...riddle.map.join('')].map((sign, i) => {
              const p: Point = [i % width, Math.floor(i / width)];
              const lane = site.lanes[i * 2] ?? 0;
              const upper = site.lanes[i * 2 + 1] ?? 0;
              const height = (site.heights?.[i] ?? 0) / LEVEL_CM;
              const dig = riddle.dig?.some(([[x0, y0], [x1, y1]]) => p[0] >= x0 && p[1] >= y0 && p[0] <= x1 && p[1] <= y1);
              const arrow = lastBelt && band && at(lastBelt) === i ? band.end : null;
              return (
                <button
                  key={i} type="button" style={{ gridColumn: p[0] + 1, gridRow: p[1] + 1 }} data-cell={`${p[0]},${p[1]}`} onClick={() => tap(p)}
                  className={['tft-cell', sign === '#' ? 'tft-rock' : sign === '~' ? 'tft-water' : '', dig ? 'tft-diggable' : '', ghost.has(i) ? 'tft-ghost' : ''].filter(Boolean).join(' ')}
                  aria-label={`Spalte ${p[0] + 1}, Zeile ${p[1] + 1}${sign === '#' ? ', Fels' : sign === '~' ? ', Bach' : ''}${lane ? `, Band ${ARROWS[laneDir(lane)]}` : ''}${riddle.levels ? `, Höhe ${height}` : ''}`}
                >
                  {riddle.levels && <span className="tft-level">{height}</span>}
                  {lane > 0 && <span className="tft-belt">{ARROWS[laneDir(lane)]}</span>}
                  {upper > 0 && <span className="tft-belt tft-upper">{ARROWS[laneDir(upper)]}</span>}
                  {arrow !== null && arrow !== undefined && <span className="tft-belt tft-arrow">{ARROWS[arrow]}</span>}
                </button>
              );
            })}
            {buildings.map((b) => (
              <span
                key={b.id} className={session.fixedIds.includes(b.id) ? 'tft-house tft-fixed' : 'tft-house'} title={b.type.name}
                style={{ gridColumn: `${(b.at % width) + 1} / span ${b.type.width}`, gridRow: `${Math.floor(b.at / width) + 1} / span ${b.type.height}` }}
              >
                {isArt(b.type.key) ? <Sticker art={b.type.key} size={40} /> : b.type.name}
              </span>
            ))}
          </div>
        </div>
        <div className="tft-side">
          <KnsSection title="Ziel">
            {riddle.goals.map((goal, g) => (
              <KnsInfoRow
                key={g} label={`${wareName(goal.ware)} ${every === 1 ? 'je Minute' : `in ${every} Minuten`}`}
                value={result ? `${result.windows[result.windows.length - 1]![g]} von ${goal.amount}` : `${goal.amount}`}
              />
            ))}
          </KnsSection>
          <div className="tft-tools" role="group" aria-label="Werkzeuge">
            <KnsButton variant={tool === 'belt' ? 'primary' : 'secondary'} onClick={() => pick('belt')}>
              Band{riddle.belts !== undefined ? ` (${riddle.belts - (site.belts - session.start.belts)})` : ''}
            </KnsButton>
            {parts.map((part) => (
              <KnsButton key={part} variant={tool === part ? 'primary' : 'secondary'} data-part={part} onClick={() => pick(part)}>
                {nameOf(part)} ({partsLeft(session, part)})
              </KnsButton>
            ))}
            <KnsButton variant={tool === 'remove' ? 'primary' : 'secondary'} onClick={() => pick('remove')}>Wegräumen</KnsButton>
            {riddle.dig && <KnsButton variant={tool === 'dig' ? 'primary' : 'secondary'} onClick={() => pick('dig')}>Graben</KnsButton>}
          </div>
          {tool === 'belt' && (
            <div className="tft-tools">
              {taps.length > 0 && (
                <>
                  <KnsButton disabled={!band} onClick={() => lay()}>Band legen</KnsButton>
                  <KnsButton onClick={() => setTurn(turn + 1)}>Ende drehen</KnsButton>
                  <KnsButton onClick={() => setTaps([])}>Verwerfen</KnsButton>
                </>
              )}
              <KnsButton variant={bridge ? 'primary' : 'secondary'} aria-pressed={bridge} onClick={() => setBridge(!bridge)}>Als Brücke</KnsButton>
            </div>
          )}
          {tool === 'dig' && (
            <div className="tft-tools">
              <KnsButton disabled={level <= 0} onClick={() => setLevel(level - 1)}>Tiefer</KnsButton>
              <span className="tft-value">Höhe {level}</span>
              <KnsButton disabled={level >= 35} onClick={() => setLevel(level + 1)}>Höher</KnsButton>
            </div>
          )}
          {choice && (
            <div className="tft-tools" role="group" aria-label={choice.field === 'filter' ? 'Lässt geradeaus' : 'Holt'}>
              {choice.wares.map((w) => (
                <KnsButton key={w} variant={chosen === w ? 'primary' : 'secondary'} onClick={() => setWare(w)}>{wareName(w)}</KnsButton>
              ))}
            </div>
          )}
          <p className="tft-message" role="status">{message || (tool === 'belt' ? 'Tippe den Weg des Bandes an. Ein Tipp auf ein Gebäude schließt es dort an.' : 'Tippe auf ein Feld.')}</p>
          <div className="tft-tools">
            <KnsButton variant="primary" data-action="run" onClick={run}>Probelauf</KnsButton>
            <KnsButton disabled={session.actions.length === 0} onClick={() => { undo(session); done(null); }}>Zurücknehmen</KnsButton>
            <KnsButton disabled={session.actions.length === 0} onClick={() => { setRound(round + 1); setTaps([]); setResult(null); setMessage(''); }}>Von vorn</KnsButton>
            {!solved && tips < riddle.hints.length && <KnsButton onClick={() => setTips(tips + 1)}>Tipp</KnsButton>}
          </div>
        </div>
      </div>
    </KnsPage>
  );
}


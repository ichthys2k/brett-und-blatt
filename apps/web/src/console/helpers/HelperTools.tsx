import { Die3D, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsConfirm, KnsField, KnsInfoRow, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { FingerPadView, useFingerPad } from '../../components/helpers/FingerPad';
import { CHESS_INCREMENTS, CHESS_MINUTES, HOURGLASS_PRESETS, useChessClock, useHourglass } from '../../lib/helperClocks';
import {
  CUSTOM_DICE_PRESETS,
  STANDARD_DICE,
  computeScoreTotals,
  formatCountdownMs,
  loadHelperState,
  parseCustomFaces,
  parseEntryList,
  randomInt,
  rankScorePlayers,
  rollDiceSet,
  saveHelperState,
  splitIntoTeams,
  sumNumericDice,
  type DiceHistoryEntry,
  type DieKind,
  type DieResult,
  type ScorePlayer,
  type ScoreRound,
} from '../../lib/helpers';
import { sound } from '../../lib/sound';
import { Dice3dSettings, DiceStage, MAX_TABLE_DICE, useDice3dPrefs } from './DiceStage';
import { FormulaDice } from './FormulaDice';
import { RandomTableTool, WheelTool } from './RandomExtras';
import { percentDice, type TableDie } from './tableDice';

/*
 * Die fünf Spielhelfer in der Konsole (#651), Muster „Werkzeug“: große Anzeige, darunter die Hauptaktion als großer
 * Knopf (A), Einstellungen als Zeilen. Zufall, Klänge und gespeicherter Zustand wie auf der klassischen Seite
 * (`lib/helpers.ts`, `lib/helperClocks.ts`, `components/helpers/FingerPad.tsx`, Speicher-Schlüssel gleich).
 */

const MAIN = { 'data-kns-autofocus': '' } as const;

// ---------------------------------------------------------------- Würfel

interface StoredDicePrefs {
  count: number;
  kind: DieKind;
  customRaw: string;
  history: DiceHistoryEntry[];
}
const DICE_DEFAULT: StoredDicePrefs = { count: 2, kind: 'd6', customRaw: CUSTOM_DICE_PRESETS[0]!.faces, history: [] };

type DiceMode = 'dice' | 'formula';

export function ConsoleDice() {
  const [mode, setMode] = useState<DiceMode>(() => loadHelperState<DiceMode>('wuerfel-art', 'dice') === 'formula' ? 'formula' : 'dice');
  useEffect(() => saveHelperState<DiceMode>('wuerfel-art', mode), [mode]);
  return (
    <>
      <KnsSection>
        <KnsChoiceRow<DiceMode>
          label="Art"
          value={mode}
          onChange={setMode}
          choices={[
            { value: 'dice', label: '🎲 Würfel halten' },
            { value: 'formula', label: '🐉 Formel' },
          ]}
        />
      </KnsSection>
      {mode === 'dice' ? <SimpleDice /> : <FormulaDice />}
    </>
  );
}

function SimpleDice() {
  const initial = useMemo(() => loadHelperState<StoredDicePrefs>('wuerfel', DICE_DEFAULT), []);
  const [count, setCount] = useState(Math.max(1, Math.min(10, initial.count || 2)));
  const [kind, setKind] = useState<DieKind>(initial.kind ?? 'd6');
  const [customRaw, setCustomRaw] = useState(initial.customRaw || DICE_DEFAULT.customRaw);
  const [rollKey, setRollKey] = useState(1);
  const customFaces = useMemo(() => parseCustomFaces(customRaw), [customRaw]);
  const [dice, setDice] = useState<DieResult[]>(() => rollDiceSet([], count, kind, customFaces));
  const [history, setHistory] = useState<DiceHistoryEntry[]>(Array.isArray(initial.history) ? initial.history.slice(0, 10) : []);
  useEffect(() => saveHelperState<StoredDicePrefs>('wuerfel', { count, kind, customRaw, history }), [count, kind, customRaw, history]);
  const labelOf = (k: DieKind) => (k === 'custom' ? 'Eigene' : (STANDARD_DICE.find((d) => d.id === k)?.label ?? 'W6'));
  const d3 = useDice3dPrefs();
  const roll = () => {
    const next = rollDiceSet(dice, count, kind, customFaces);
    setDice(next);
    setRollKey((k) => k + 1);
    const single = next.length === 1 && kind === 'd20' ? next[0]!.numeric : null;
    sound.play(single === 20 ? 'sieg' : single === 1 ? 'runde-verloren' : 'wuerfeln');
    setHistory((prev) => [{ id: Date.now() + Math.random(), kindLabel: labelOf(kind), values: next.map((d) => d.label), sum: sumNumericDice(next), at: Date.now() }, ...prev].slice(0, 10));
  };
  const reshape = (nextCount: number, nextKind: DieKind, faces = customFaces, keep = true) => {
    setDice((prev) => rollDiceSet(keep ? prev : [], nextCount, nextKind, faces));
    setRollKey((k) => k + 1);
  };
  const sum = sumNumericDice(dice);
  const toggleHold = (id: number) => {
    sound.play('wuerfel-halten');
    setDice((prev) => prev.map((d) => (d.id === id ? { ...d, held: !d.held } : d)));
  };
  // 3D-Tisch: W100 erscheint als Zehner- und Einerwürfel; `owner` führt vom Tisch zurück zum Würfel.
  const table = useMemo(() => {
    const out: TableDie[] = [];
    const owner: number[] = [];
    if (kind === 'custom') return { dice: out, owner };
    dice.forEach((d, idx) => {
      const v = d.numeric ?? 1;
      const crit = kind === 'd20' ? (v === 20 ? 'hit' : v === 1 ? 'miss' : null) : kind === 'd6' && v === 6 ? 'hit' : null;
      if (kind === 'd100') {
        const { tens, ones } = percentDice(v);
        out.push({ sides: 10, value: tens, faces: 'percent-tens', held: d.held }, { sides: 10, value: ones, faces: 'percent-ones', held: d.held });
        owner.push(idx, idx);
      } else {
        out.push({ sides: STANDARD_DICE.find((s) => s.id === kind)?.sides ?? 6, value: v, held: d.held, crit });
        owner.push(idx);
      }
    });
    return { dice: out, owner };
  }, [dice, kind]);
  const onTable = d3.active && table.dice.length > 0 && table.dice.length <= MAX_TABLE_DICE;
  return (
    <>
      <div className="kns-tool-stage" aria-live="polite">
        {onTable && (
          <DiceStage
            dice={table.dice}
            rollKey={rollKey}
            prefs={d3.prefs}
            active
            flat={<div className="kns-tool-table" />}
            onDieTap={(i) => {
              const die = dice[table.owner[i] ?? -1];
              if (die) toggleHold(die.id);
            }}
            onRoll={roll}
          />
        )}
        <div className="kns-tool-dice" data-compact={onTable ? '' : undefined}>
          {dice.map((die, idx) => (
            <button
              key={die.id}
              type="button"
              className="kns-tool-die"
              aria-pressed={die.held}
              aria-label={`Würfel ${idx + 1}: ${die.label}${die.held ? ', gehalten' : ''}. A zum ${die.held ? 'Lösen' : 'Halten'}.`}
              onClick={() => toggleHold(die.id)}
            >
              {onTable ? (
                <span className="kns-tool-face">{die.label}</span>
              ) : die.kind === 'd6' && die.numeric !== null ? (
                <Die3D value={die.numeric} rollKey={rollKey} still={die.held} delayMs={idx * 45} held={die.held} crit={die.numeric === 6} style={{ width: '4rem' }} />
              ) : (
                <span className="kns-tool-face">{die.label}</span>
              )}
              <span className="kns-tool-die-note">{die.held ? '🔒 gehalten' : labelOf(kind)}</span>
            </button>
          ))}
        </div>
        <p className="kns-tool-result">{sum !== null ? `Summe ${sum}` : 'A auf einem Würfel hält ihn.'}</p>
      </div>
      <div className="kns-tool-actions">
        <KnsButton variant="primary" size="l" {...MAIN} onClick={roll}>
          🎲 Würfeln
        </KnsButton>
        {dice.some((d) => d.held) && <KnsButton onClick={() => setDice((prev) => prev.map((d) => ({ ...d, held: false })))}>Alle lösen</KnsButton>}
      </div>
      <KnsSection title="Einstellungen">
        <KnsStepperRow label="Anzahl Würfel" value={count} min={1} max={10} onChange={(n) => (setCount(n), reshape(n, kind))} />
        <KnsChoiceRow<DieKind>
          label="Würfelart"
          value={kind}
          mode="dialog"
          onChange={(k) => (setKind(k), reshape(count, k, customFaces, false))}
          choices={[...STANDARD_DICE.map((d) => ({ value: d.id, label: d.label })), { value: 'custom' as DieKind, label: 'Eigene Seiten' }]}
        />
        {kind === 'custom' && (
          <>
            <KnsChoiceRow
              label="Vorlage"
              mode="dialog"
              value={CUSTOM_DICE_PRESETS.find((p) => p.faces === customRaw)?.id ?? ''}
              onChange={(id) => {
                const preset = CUSTOM_DICE_PRESETS.find((p) => p.id === id);
                if (!preset) return;
                setCustomRaw(preset.faces);
                reshape(count, 'custom', parseCustomFaces(preset.faces), false);
              }}
              choices={[{ value: '', label: 'Eigene' }, ...CUSTOM_DICE_PRESETS.map((p) => ({ value: p.id, label: p.name }))]}
            />
            <KnsTextRow label="Seiten" hint={`Mit Komma oder Leerzeichen trennen (höchstens 24). Aktiv: ${customFaces.join(' · ')}`} value={customRaw} onChange={setCustomRaw} />
          </>
        )}
      </KnsSection>
      {kind !== 'custom' && <Dice3dSettings prefs={d3.prefs} setPrefs={d3.setPrefs} webgl={d3.webgl} />}
      {history.length > 0 && (
        <KnsSection title="Verlauf">
          {history.map((entry) => (
            <KnsInfoRow key={entry.id} label={`${entry.kindLabel}: ${entry.values.join(', ')}`} value={entry.sum !== null ? `∑ ${entry.sum}` : ''} />
          ))}
          <KnsActionRow label="Verlauf leeren" action="🧹" onAction={() => setHistory([])} />
        </KnsSection>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Münze und Zufall

interface StoredRandomPrefs {
  min: number;
  max: number;
  listRaw: string;
  withoutReplace: boolean;
  remaining: string[] | null;
}
const RANDOM_DEFAULT: StoredRandomPrefs = { min: 1, max: 100, listRaw: 'Rot\nBlau\nGrün\nGelb', withoutReplace: true, remaining: null };
type RandomMode = 'coin' | 'number' | 'list' | 'table' | 'wheel';

export function ConsoleRandom() {
  const initial = useMemo(() => loadHelperState<StoredRandomPrefs>('zufall', RANDOM_DEFAULT), []);
  const [mode, setMode] = useState<RandomMode>('coin');
  const [coin, setCoin] = useState<'Kopf' | 'Zahl' | null>(null);
  const [coinStats, setCoinStats] = useState({ kopf: 0, zahl: 0 });
  const [min, setMin] = useState(Number.isFinite(initial.min) ? initial.min : 1);
  const [max, setMax] = useState(Number.isFinite(initial.max) ? initial.max : 100);
  const [number, setNumber] = useState<number | null>(null);
  const [numHistory, setNumHistory] = useState<number[]>([]);
  const [listRaw, setListRaw] = useState(initial.listRaw ?? RANDOM_DEFAULT.listRaw);
  const [withoutReplace, setWithoutReplace] = useState(initial.withoutReplace ?? true);
  const [remaining, setRemaining] = useState<string[] | null>(Array.isArray(initial.remaining) ? initial.remaining : null);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [drawHistory, setDrawHistory] = useState<string[]>([]);
  const all = useMemo(() => parseEntryList(listRaw), [listRaw]);
  useEffect(() => saveHelperState<StoredRandomPrefs>('zufall', { min, max, listRaw, withoutReplace, remaining }), [min, max, listRaw, withoutReplace, remaining]);
  const pool = withoutReplace ? (remaining ?? all) : all;
  const flip = () => {
    const next: 'Kopf' | 'Zahl' = randomInt(0, 1) === 0 ? 'Kopf' : 'Zahl';
    setCoin(next);
    setCoinStats((s) => ({ kopf: s.kopf + (next === 'Kopf' ? 1 : 0), zahl: s.zahl + (next === 'Zahl' ? 1 : 0) }));
    sound.play('poker-call');
  };
  const rollNumber = () => {
    const val = randomInt(min, max);
    setNumber(val);
    setNumHistory((prev) => [val, ...prev].slice(0, 8));
    sound.play('wuerfel-einzeln');
  };
  const draw = () => {
    if (pool.length === 0) return;
    const idx = randomInt(0, pool.length - 1);
    const picked = pool[idx]!;
    setDrawn(picked);
    setDrawHistory((prev) => [picked, ...prev].slice(0, 10));
    if (withoutReplace) {
      const next = [...pool];
      next.splice(idx, 1);
      setRemaining(next);
    }
    sound.play('karte-ziehen');
  };
  return (
    <>
      <KnsSection>
        <KnsChoiceRow<RandomMode>
          label="Was soll entscheiden?"
          value={mode}
          onChange={setMode}
          choices={[
            { value: 'coin', label: '🪙 Münze' },
            { value: 'number', label: '🔢 Zahl' },
            { value: 'list', label: '🎟️ Liste' },
            { value: 'table', label: '📜 Zufallstabelle' },
            { value: 'wheel', label: '🎡 Glücksrad' },
          ]}
        />
      </KnsSection>
      {mode === 'table' && <RandomTableTool />}
      {mode === 'wheel' && <WheelTool />}
      {mode === 'coin' && (
        <>
          <div className="kns-tool-stage" aria-live="polite">
            <span className="kns-tool-big">{coin ? (coin === 'Kopf' ? '👑' : '🔢') : '🪙'}</span>
            <p className="kns-tool-result">{coin ?? 'Noch nicht geworfen'}</p>
            <p className="kns-row-hint">
              Kopf {coinStats.kopf} · Zahl {coinStats.zahl}
            </p>
          </div>
          <div className="kns-tool-actions">
            <KnsButton variant="primary" size="l" {...MAIN} onClick={flip}>
              🪙 Münze werfen
            </KnsButton>
          </div>
        </>
      )}
      {mode === 'number' && (
        <>
          <div className="kns-tool-stage" aria-live="polite">
            <span className="kns-tool-big">{number ?? '–'}</span>
            {numHistory.length > 0 && <p className="kns-row-hint">Zuletzt: {numHistory.join(', ')}</p>}
          </div>
          <div className="kns-tool-actions">
            <KnsButton variant="primary" size="l" {...MAIN} onClick={rollNumber}>
              🔢 Zahl ziehen
            </KnsButton>
          </div>
          <KnsSection title="Bereich">
            <KnsStepperRow label="Von" value={min} min={-9999} max={9999} onChange={setMin} />
            <KnsStepperRow label="Bis" value={max} min={-9999} max={9999} onChange={setMax} />
          </KnsSection>
        </>
      )}
      {mode === 'list' && (
        <>
          <div className="kns-tool-stage" aria-live="polite">
            <span className="kns-tool-big kns-tool-word">{drawn ?? (pool.length === 0 ? '∅' : '🎟️')}</span>
            <p className="kns-row-hint">{pool.length === 0 ? 'Der Stapel ist leer – fülle ihn wieder auf.' : `Im Stapel: ${pool.length} von ${all.length}`}</p>
            {drawHistory.length > 0 && <p className="kns-row-hint">Gezogen: {drawHistory.join(' · ')}</p>}
          </div>
          <div className="kns-tool-actions">
            <KnsButton variant="primary" size="l" {...MAIN} disabled={pool.length === 0} onClick={draw}>
              🎟️ Ziehen
            </KnsButton>
            {(remaining !== null || drawHistory.length > 0) && (
              <KnsButton
                onClick={() => {
                  setRemaining(null);
                  setDrawn(null);
                  setDrawHistory([]);
                }}
              >
                Stapel auffüllen
              </KnsButton>
            )}
          </div>
          <KnsSection title="Liste">
            <div className="kns-row kns-row-wide">
              <KnsField label="Einträge" hint="Einer pro Zeile oder mit Komma getrennt">
                <textarea rows={4} value={listRaw} onChange={(event) => (setListRaw(event.target.value), setRemaining(null))} />
              </KnsField>
            </div>
            <KnsToggleRow label="Ohne Zurücklegen" checked={withoutReplace} onChange={(on) => (setWithoutReplace(on), setRemaining(null))} />
          </KnsSection>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Startspieler und Teams

interface StoredStarterPrefs {
  namesRaw: string;
  teamCount: number;
}
const STARTER_DEFAULT: StoredStarterPrefs = { namesRaw: 'Anna\nBen\nClara\nDavid', teamCount: 2 };

export function ConsoleStarter() {
  const initial = useMemo(() => loadHelperState<StoredStarterPrefs>('startspieler', STARTER_DEFAULT), []);
  const [mode, setMode] = useState<'names' | 'fingers'>('names');
  const [namesRaw, setNamesRaw] = useState(initial.namesRaw ?? STARTER_DEFAULT.namesRaw);
  const [teamCount, setTeamCount] = useState(Math.max(2, Math.min(6, initial.teamCount || 2)));
  const [starter, setStarter] = useState<string | null>(null);
  const [teams, setTeams] = useState<string[][] | null>(null);
  const names = useMemo(() => parseEntryList(namesRaw), [namesRaw]);
  const pad = useFingerPad();
  useEffect(() => saveHelperState<StoredStarterPrefs>('startspieler', { namesRaw, teamCount }), [namesRaw, teamCount]);
  return (
    <>
      <KnsSection>
        <KnsChoiceRow
          label="Auswahlart"
          value={mode}
          onChange={setMode}
          choices={[
            { value: 'names', label: '📝 Namen & Teams' },
            { value: 'fingers', label: '👆 Finger auflegen' },
          ]}
        />
      </KnsSection>
      {mode === 'names' ? (
        <>
          <div className="kns-tool-stage" aria-live="polite">
            {teams ? (
              <div className="kns-tool-teams">
                {teams.map((members, index) => (
                  <div key={index} className="kns-tool-team">
                    <strong>Team {index + 1}</strong>
                    <span>{members.length > 0 ? members.join(', ') : '–'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <span className="kns-tool-big kns-tool-word">{starter ?? '🎯'}</span>
                <p className="kns-row-hint">{starter ? 'beginnt!' : `${names.length} ${names.length === 1 ? 'Person' : 'Personen'}`}</p>
              </>
            )}
          </div>
          <div className="kns-tool-actions">
            <KnsButton
              variant="primary"
              size="l"
              {...MAIN}
              disabled={names.length === 0}
              onClick={() => {
                setStarter(names[randomInt(0, names.length - 1)]!);
                setTeams(null);
                sound.play('ansage');
              }}
            >
              🎯 Startspieler auslosen
            </KnsButton>
            <KnsButton
              disabled={names.length < 2}
              onClick={() => {
                setTeams(splitIntoTeams(names, teamCount));
                setStarter(null);
                sound.play('dein-zug');
              }}
            >
              🤝 Teams auslosen
            </KnsButton>
          </div>
          <KnsSection title="Mitspieler">
            <div className="kns-row kns-row-wide">
              <KnsField label="Namen" hint="Einer pro Zeile oder mit Komma getrennt">
                <textarea rows={4} value={namesRaw} onChange={(event) => setNamesRaw(event.target.value)} />
              </KnsField>
            </div>
            <KnsChoiceRow label="Vorlage" value="" mode="dialog" onChange={(n) => n && setNamesRaw(Array.from({ length: Number(n) }, (_, i) => `Spieler ${i + 1}`).join('\n'))} choices={[{ value: '', label: 'Eigene Namen' }, ...[2, 4, 6].map((n) => ({ value: String(n), label: `Spieler 1–${n}` }))]} />
            <KnsStepperRow label="Anzahl Teams" value={teamCount} min={2} max={6} onChange={setTeamCount} />
          </KnsSection>
        </>
      ) : (
        <>
          <KnsSection title="Alle legen gleichzeitig einen Finger auf das Feld">
            <div className="kns-tool-pad">
              <FingerPadView pad={pad} />
            </div>
          </KnsSection>
          <div className="kns-tool-actions">
            <KnsButton {...MAIN} disabled={pad.fingers.length >= 6} onClick={pad.addSimulatedFinger}>
              + Test-Finger
            </KnsButton>
            {pad.fingers.length > 0 && <KnsButton onClick={pad.resetFingers}>Zurücksetzen</KnsButton>}
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Sanduhr und Schachuhr

export function ConsoleTimer() {
  const [mode, setMode] = useState<'hourglass' | 'chess'>('hourglass');
  const hourglass = useHourglass();
  const chess = useChessClock();
  return (
    <>
      <KnsSection>
        <KnsChoiceRow
          label="Uhr"
          value={mode}
          onChange={(next) => {
            hourglass.setHourglassRunning(false);
            chess.setChessRunning(false);
            setMode(next);
          }}
          choices={[
            { value: 'hourglass', label: '⏳ Sanduhr' },
            { value: 'chess', label: '⏱️ Schachuhr' },
          ]}
        />
      </KnsSection>
      {mode === 'hourglass' ? (
        <>
          <div className="kns-tool-stage" aria-live="polite">
            <span className={`kns-tool-big kns-tool-time${hourglass.remainingMs <= 5000 ? ' kns-tool-warn' : ''}`}>{formatCountdownMs(hourglass.remainingMs)}</span>
            <span className="kns-level-bar kns-tool-bar" aria-hidden="true">
              <span style={{ width: `${hourglass.progressPct}%` }} />
            </span>
            {hourglass.remainingMs === 0 && <KnsBanner tone="warning">⏰ Die Zeit ist abgelaufen!</KnsBanner>}
          </div>
          <div className="kns-tool-actions">
            <KnsButton
              variant="primary"
              size="l"
              {...MAIN}
              onClick={() => {
                if (hourglass.remainingMs === 0) hourglass.resetHourglass();
                hourglass.setHourglassRunning((r) => !r);
              }}
            >
              {hourglass.hourglassRunning ? '⏸ Pause' : hourglass.remainingMs === 0 ? '↻ Neu starten' : '▶ Start'}
            </KnsButton>
            <KnsButton onClick={hourglass.resetHourglass}>Zurücksetzen</KnsButton>
          </div>
          <KnsSection title="Zeit">
            <KnsChoiceRow label="Vorgabe" value={String(hourglass.durationSec)} mode="dialog" onChange={(sec) => hourglass.selectHourglassSec(Number(sec))} choices={[...HOURGLASS_PRESETS.map((p) => ({ value: String(p.sec), label: p.label })), ...(HOURGLASS_PRESETS.some((p) => p.sec === hourglass.durationSec) ? [] : [{ value: String(hourglass.durationSec), label: `${hourglass.durationSec} s` }])]} />
            <KnsStepperRow label="Sekunden" value={hourglass.durationSec} min={5} max={3600} step={5} onChange={hourglass.selectHourglassSec} />
          </KnsSection>
        </>
      ) : (
        <>
          <div className="kns-tool-clocks">
            {chess.clocks.map((ms, idx) => {
              const active = idx === chess.activePlayer;
              const expired = ms === 0;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`kns-tool-clock${active ? ' kns-tool-clock-active' : ''}${expired ? ' kns-tool-clock-out' : ''}`}
                  aria-label={`Spieler ${idx + 1}: ${formatCountdownMs(ms)}${active ? ', am Zug' : ''}`}
                  onClick={() => active && !expired && chess.nextTurn()}
                >
                  <span className="kns-row-hint">
                    Spieler {idx + 1}
                    {active && chess.chessRunning ? ' · am Zug' : ''}
                  </span>
                  <span className="kns-tool-time">{formatCountdownMs(ms)}</span>
                </button>
              );
            })}
          </div>
          <div className="kns-tool-actions">
            <KnsButton variant="primary" size="l" {...MAIN} disabled={chess.clocks.every((c) => c === 0)} onClick={chess.nextTurn}>
              ⏭️ Nächster Spieler
            </KnsButton>
            <KnsButton disabled={chess.anyZero} onClick={() => chess.setChessRunning((r) => !r)}>
              {chess.chessRunning ? '⏸ Pause' : '▶ Weiter'}
            </KnsButton>
            <KnsButton onClick={() => chess.resetChess()}>Zurücksetzen</KnsButton>
          </div>
          <KnsSection title="Einstellungen">
            <KnsStepperRow label="Spieler" value={chess.playerCount} min={2} max={6} onChange={(n) => (chess.setPlayerCount(n), chess.resetChess(n, chess.baseMinutes))} />
            <KnsChoiceRow label="Bedenkzeit" value={String(chess.baseMinutes)} onChange={(m) => (chess.setBaseMinutes(Number(m)), chess.resetChess(chess.playerCount, Number(m)))} choices={CHESS_MINUTES.map((m) => ({ value: String(m), label: `${m} min` }))} />
            <KnsChoiceRow label="Bonus je Zug" value={String(chess.incrementSec)} onChange={(s) => chess.setIncrementSec(Number(s))} choices={CHESS_INCREMENTS.map((i) => ({ value: String(i), label: `+${i} s` }))} />
          </KnsSection>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Punktezettel

interface StoredScorepad {
  players: ScorePlayer[];
  rounds: ScoreRound[];
  order: 'desc' | 'asc';
}
const DEFAULT_PLAYERS: ScorePlayer[] = [
  { id: 'p1', name: 'Spieler 1' },
  { id: 'p2', name: 'Spieler 2' },
  { id: 'p3', name: 'Spieler 3' },
];

export function ConsoleScorepad() {
  const initial = useMemo(() => loadHelperState<StoredScorepad>('punkte', { players: DEFAULT_PLAYERS, rounds: [], order: 'desc' }), []);
  const [players, setPlayers] = useState<ScorePlayer[]>(Array.isArray(initial.players) && initial.players.length > 0 ? initial.players : DEFAULT_PLAYERS);
  const [rounds, setRounds] = useState<ScoreRound[]>(Array.isArray(initial.rounds) ? initial.rounds : []);
  const [order, setOrder] = useState<'desc' | 'asc'>(initial.order === 'asc' ? 'asc' : 'desc');
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [newName, setNewName] = useState('');
  const [confirm, setConfirm] = useState<null | 'clear' | 'last'>(null);
  useEffect(() => saveHelperState<StoredScorepad>('punkte', { players, rounds, order }), [players, rounds, order]);
  const totals = useMemo(() => computeScoreTotals(players, rounds), [players, rounds]);
  const ranking = useMemo(() => rankScorePlayers(players, totals, order), [players, totals, order]);
  const commit = () => {
    const scores: Record<string, number> = {};
    for (const p of players) scores[p.id] = draft[p.id] ?? 0;
    setRounds((prev) => [...prev, { id: Date.now(), scores }]);
    setDraft({});
    sound.play('stein-setzen');
  };
  return (
    <>
      <KnsSection title="Rangliste">
        {ranking.map((entry) => (
          <KnsInfoRow key={entry.player.id} label={`${entry.rank}. ${entry.player.name}`} value={String(entry.total)} />
        ))}
      </KnsSection>
      <KnsSection title={`Runde ${rounds.length + 1} eintragen`}>
        {players.map((p) => (
          <KnsStepperRow key={p.id} label={p.name} value={draft[p.id] ?? 0} min={-9999} max={9999} onChange={(value) => setDraft((prev) => ({ ...prev, [p.id]: value }))} />
        ))}
      </KnsSection>
      <div className="kns-tool-actions">
        <KnsButton variant="primary" size="l" {...MAIN} onClick={commit}>
          ✓ Runde {rounds.length + 1} eintragen
        </KnsButton>
        {rounds.length > 0 && <KnsButton onClick={() => setConfirm('last')}>Letzte Runde löschen</KnsButton>}
      </div>
      {rounds.length > 0 && (
        <KnsSection title="Runden">
          <div className="kns-scroll-x">
            <table className="kns-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  {players.map((p) => (
                    <th key={p.id} scope="col">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rounds.map((round, index) => (
                  <tr key={round.id}>
                    <td>{index + 1}</td>
                    {players.map((p) => (
                      <td key={p.id}>{round.scores[p.id] ?? 0}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td>∑</td>
                  {players.map((p) => (
                    <td key={p.id}>
                      <strong>{totals[p.id] ?? 0}</strong>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </KnsSection>
      )}
      <KnsSection title="Spieler">
        <KnsChoiceRow
          label="Sieg"
          value={order}
          onChange={setOrder}
          choices={[
            { value: 'desc', label: '🏆 Höchste Punkte' },
            { value: 'asc', label: '⛳ Niedrigste Punkte' },
          ]}
        />
        {players.map((p) => (
          <div key={p.id} className="kns-row">
            <span className="kns-row-text">
              <input className="kns-input" aria-label={`Name für ${p.name}`} value={p.name} onChange={(event) => setPlayers((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: event.target.value } : x)))} />
            </span>
            {players.length > 1 && (
              <span className="kns-row-control">
                <KnsButton variant="quiet" aria-label={`${p.name} entfernen`} onClick={() => setPlayers((prev) => prev.filter((x) => x.id !== p.id))}>
                  ✕
                </KnsButton>
              </span>
            )}
          </div>
        ))}
        <KnsTextRow label="Neuer Spieler" value={newName} maxLength={30} onChange={setNewName} />
        <KnsActionRow
          label="Spieler hinzufügen"
          action="➕"
          onAction={() => {
            setPlayers((prev) => [...prev, { id: `p${Date.now()}_${Math.floor(Math.random() * 1000)}`, name: newName.trim() || `Spieler ${prev.length + 1}` }]);
            setNewName('');
          }}
        />
        {rounds.length > 0 && <KnsActionRow label="Alle Runden löschen" action="🧹" variant="danger" onAction={() => setConfirm('clear')} />}
      </KnsSection>
      {confirm === 'last' && <KnsConfirm title="Letzte Runde löschen?" action="Löschen" danger onCancel={() => setConfirm(null)} onConfirm={() => (setRounds((prev) => prev.slice(0, -1)), setConfirm(null))} />}
      {confirm === 'clear' && (
        <KnsConfirm
          title="Alle Runden löschen?"
          text="Die Spieler bleiben, die Punkte beginnen wieder bei null."
          action="Löschen"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setRounds([]);
            setDraft({});
            setConfirm(null);
          }}
        />
      )}
    </>
  );
}

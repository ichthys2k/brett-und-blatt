import { askConfirm, askText, KnsActionRow, KnsButton, KnsChoiceRow, KnsInfoRow, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import {
  buildFormula,
  describeRoll,
  FORMULA_LIMITS,
  FORMULA_PRESETS,
  parseDiceFormula,
  rollFormula,
  type FormulaParts,
  type FormulaRoll,
  type SavedRoll,
} from '../../lib/diceFormula';
import { loadHelperState, saveHelperState } from '../../lib/helpers';
import { sound } from '../../lib/sound';
import { Dice3dSettings, DiceStage, MAX_TABLE_DICE, useDice3dPrefs } from './DiceStage';
import { percentDice, type TableDie } from './tableDice';

/*
 * Würfelformeln im Würfel-Helfer (#810): `2W6+3`, Vorteil/Nachteil, `4W6h3`, W100, gemischte Würfel,
 * explodierende Würfel und Erfolge, gespeicherte Würfe als Knöpfe. Logik in `lib/diceFormula.ts`.
 */

const MAIN = { 'data-kns-autofocus': '' } as const;

const SIDES = [2, 3, 4, 6, 8, 10, 12, 20, 100] as const;

interface FormulaHistoryEntry {
  id: number;
  formula: string;
  text: string;
  total: number;
}

interface StoredFormulaPrefs {
  formula: string;
  parts: FormulaParts;
  saved: SavedRoll[];
  history: FormulaHistoryEntry[];
}

const FORMULA_DEFAULT: StoredFormulaPrefs = {
  formula: '1W20+5',
  parts: { count: 1, sides: 20, keep: 'all', keepCount: 1, modifier: 5 },
  saved: [
    { id: 'beispiel-angriff', name: 'Langschwert: Angriff', formula: '1W20+5' },
    { id: 'beispiel-schaden', name: 'Langschwert: Schaden', formula: '1W8+3' },
  ],
  history: [],
};

function loadPrefs(): StoredFormulaPrefs {
  const raw = loadHelperState<Partial<StoredFormulaPrefs>>('wuerfel-formel', FORMULA_DEFAULT);
  return {
    formula: typeof raw.formula === 'string' ? raw.formula : FORMULA_DEFAULT.formula,
    parts: raw.parts && typeof raw.parts.sides === 'number' ? raw.parts : FORMULA_DEFAULT.parts,
    saved: Array.isArray(raw.saved) ? raw.saved.filter((s) => s && typeof s.formula === 'string').slice(0, 30) : FORMULA_DEFAULT.saved,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 10) : [],
  };
}

/** Ein geworfener Würfel als Plättchen mit Würfelart; weggefallene blass, nachgeworfene mit „!“. */
function FormulaFace({ value, sides, kept, bonus, success }: { value: number; sides: number; kept: boolean; bonus: boolean; success?: boolean }) {
  return (
    <span className="kns-tool-fdie" data-kept={kept ? '' : undefined} data-success={success ? '' : undefined}>
      <span className="kns-tool-face" data-sides={sides}>
        {value}
      </span>
      <span className="kns-tool-die-note">
        W{sides}
        {bonus ? ' !' : ''}
        {!kept ? ' · fällt weg' : ''}
      </span>
    </span>
  );
}

function RollView({ roll, showDice }: { roll: FormulaRoll | null; showDice: boolean }) {
  if (!roll) return <p className="kns-tool-result">Formel wählen und würfeln.</p>;
  const successes = roll.formula.terms.some((t) => t.kind === 'dice' && t.successAt !== null);
  return (
    <>
      <div className="kns-tool-dice" aria-hidden="true" hidden={!showDice}>
        {roll.terms.map((t, idx) =>
          t.term.kind === 'const' ? (
            <span key={idx} className="kns-tool-fmod">
              {t.term.sign < 0 ? '−' : '+'}
              {t.term.value}
            </span>
          ) : (
            t.dice.map((d, j) => <FormulaFace key={`${idx}-${j}`} {...d} />)
          ),
        )}
      </div>
      {roll.critical && (
        <p className="kns-tool-crit" data-crit={roll.critical}>
          {roll.critical === 'hit' ? '✨ Natürliche 20 – kritischer Treffer!' : '💥 Natürliche 1 – Patzer!'}
        </p>
      )}
      <p className="kns-tool-total">
        {roll.total}
        {successes ? ' Erfolge' : ''}
      </p>
      <p className="kns-row-hint">
        {roll.formula.text}: {describeRoll(roll)}
      </p>
    </>
  );
}

/** Würfel eines Formelwurfs für den 3D-Tisch (W100 als Zehner und Einer). */
function tableDiceOf(roll: FormulaRoll | null): TableDie[] {
  if (!roll) return [];
  const out: TableDie[] = [];
  for (const t of roll.terms) {
    let critDone = false;
    for (const d of t.dice) {
      const crit = roll.critical && d.sides === 20 && d.kept && !d.bonus && !critDone ? roll.critical : null;
      if (crit) critDone = true;
      if (d.sides === 100) {
        const { tens, ones } = percentDice(d.value);
        out.push({ sides: 10, value: tens, faces: 'percent-tens', dim: !d.kept }, { sides: 10, value: ones, faces: 'percent-ones', dim: !d.kept });
      } else out.push({ sides: d.sides, value: d.value, dim: !d.kept, crit });
    }
  }
  return out;
}

export function FormulaDice() {
  const initial = useMemo(loadPrefs, []);
  const [formula, setFormula] = useState(initial.formula);
  const [parts, setParts] = useState<FormulaParts>(initial.parts);
  const [saved, setSaved] = useState<SavedRoll[]>(initial.saved);
  const [history, setHistory] = useState<FormulaHistoryEntry[]>(initial.history);
  const [roll, setRoll] = useState<FormulaRoll | null>(null);
  const [rollKey, setRollKey] = useState(0);
  const d3 = useDice3dPrefs();
  const tableDice = useMemo(() => tableDiceOf(roll), [roll]);
  const onTable = d3.active && tableDice.length > 0 && tableDice.length <= MAX_TABLE_DICE;
  const [editSaved, setEditSaved] = useState(false);
  useEffect(() => saveHelperState<StoredFormulaPrefs>('wuerfel-formel', { formula, parts, saved, history }), [formula, parts, saved, history]);
  const parsed = useMemo(() => parseDiceFormula(formula), [formula]);

  const rollText = (text: string) => {
    const result = parseDiceFormula(text);
    if (!result.ok) return;
    const next = rollFormula(result.formula);
    setFormula(result.formula.text);
    setRoll(next);
    setRollKey((k) => k + 1);
    sound.play(next.critical === 'hit' ? 'sieg' : next.critical === 'miss' ? 'runde-verloren' : 'wuerfeln');
    setHistory((prev) => [{ id: Date.now() + Math.random(), formula: result.formula.text, text: describeRoll(next), total: next.total }, ...prev].slice(0, 10));
  };
  const updateParts = (patch: Partial<FormulaParts>) => {
    const next = { ...parts, ...patch };
    next.keepCount = Math.max(1, Math.min(next.count, next.keepCount));
    setParts(next);
    setFormula(buildFormula(next));
  };
  const saveCurrent = async () => {
    if (!parsed.ok) return;
    const name = await askText({ title: 'Wurf speichern', text: `Wie soll der Knopf für ${parsed.formula.text} heißen?`, action: 'Speichern' }, '');
    if (!name?.trim()) return;
    setSaved((prev) => [...prev, { id: `w${Date.now().toString(36)}`, name: name.trim().slice(0, 40), formula: parsed.formula.text }].slice(0, 30));
  };
  const rename = async (entry: SavedRoll) => {
    const name = await askText({ title: 'Umbenennen', text: `Neuer Name für ${entry.formula}`, action: 'Übernehmen' }, entry.name);
    if (!name?.trim()) return;
    setSaved((prev) => prev.map((s) => (s.id === entry.id ? { ...s, name: name.trim().slice(0, 40) } : s)));
  };
  const remove = async (entry: SavedRoll) => {
    if (!(await askConfirm({ title: `„${entry.name}“ löschen?`, text: `Der Knopf für ${entry.formula} verschwindet.`, action: 'Löschen', danger: true }))) return;
    setSaved((prev) => prev.filter((s) => s.id !== entry.id));
  };

  const keepChoices = [
    { value: 'all' as const, label: 'Alle' },
    { value: 'high' as const, label: 'Höchste' },
    { value: 'low' as const, label: 'Niedrigste' },
  ];

  return (
    <>
      <div className="kns-tool-stage" aria-live="polite" aria-label={roll ? `${roll.formula.text}: ${describeRoll(roll)}${roll.critical === 'hit' ? ', kritischer Treffer' : roll.critical === 'miss' ? ', Patzer' : ''}` : undefined}>
        {onTable && <DiceStage dice={tableDice} rollKey={rollKey} prefs={d3.prefs} active flat={<div className="kns-tool-table" />} onRoll={() => rollText(formula)} />}
        <RollView roll={roll} showDice={!onTable} />
      </div>
      <div className="kns-tool-actions">
        <KnsButton variant="primary" size="l" {...MAIN} disabled={!parsed.ok} onClick={() => rollText(formula)}>
          🎲 {parsed.ok ? parsed.formula.text : 'Würfeln'}
        </KnsButton>
      </div>
      <KnsSection title="Formel">
        <KnsTextRow
          label="Formel"
          hint={parsed.ok ? 'z. B. 2W6+3, 2W20h1 (Vorteil), 4W6h3, W100, 3W6! (explodiert), 6W10>=7 (Erfolge)' : parsed.error}
          value={formula}
          maxLength={60}
          onChange={setFormula}
        />
      </KnsSection>
      <KnsSection title="Schnell">
        {FORMULA_PRESETS.map((p) => (
          <KnsActionRow key={p.id} label={p.name} hint={`${p.formula} – ${p.hint}`} action="🎲" onAction={() => rollText(p.formula)} />
        ))}
      </KnsSection>
      <KnsSection title="Formel bauen">
        <KnsStepperRow label="Anzahl" value={parts.count} min={1} max={FORMULA_LIMITS.dice} onChange={(count) => updateParts({ count })} />
        <KnsChoiceRow
          label="Würfelart"
          mode="dialog"
          value={String(parts.sides)}
          onChange={(v) => updateParts({ sides: Number(v) })}
          choices={SIDES.map((s) => ({ value: String(s), label: `W${s}` }))}
        />
        <KnsChoiceRow label="Zählen" value={parts.keep} onChange={(keep) => updateParts({ keep })} choices={keepChoices} />
        {parts.keep !== 'all' && <KnsStepperRow label="Davon behalten" value={parts.keepCount} min={1} max={parts.count} onChange={(keepCount) => updateParts({ keepCount })} />}
        <KnsStepperRow label="Zuschlag" value={parts.modifier} min={-FORMULA_LIMITS.modifier} max={FORMULA_LIMITS.modifier} format={(n) => (n > 0 ? `+${n}` : String(n))} onChange={(modifier) => updateParts({ modifier })} />
      </KnsSection>
      <KnsSection title="Gespeicherte Würfe">
        {saved.map((entry) =>
          editSaved ? (
            <div key={entry.id}>
              <KnsActionRow label={entry.name} hint={entry.formula} action="✏️ Umbenennen" onAction={() => void rename(entry)} />
              <KnsActionRow label={`${entry.name} löschen`} action="🗑️" variant="danger" onAction={() => void remove(entry)} />
            </div>
          ) : (
            <KnsActionRow key={entry.id} label={entry.name} hint={entry.formula} action="🎲" onAction={() => rollText(entry.formula)} />
          ),
        )}
        <KnsActionRow label="Aktuelle Formel speichern" hint={parsed.ok ? parsed.formula.text : 'Erst eine gültige Formel eingeben'} action="💾" disabled={!parsed.ok} onAction={() => void saveCurrent()} />
        {saved.length > 0 && <KnsToggleRow label="Bearbeiten" hint="Umbenennen und löschen" checked={editSaved} onChange={setEditSaved} />}
      </KnsSection>
      <Dice3dSettings prefs={d3.prefs} setPrefs={d3.setPrefs} webgl={d3.webgl} />
      {history.length > 0 && (
        <KnsSection title="Verlauf">
          {history.map((entry) => (
            <KnsInfoRow key={entry.id} label={`${entry.formula}: ${entry.text}`} value={`∑ ${entry.total}`} />
          ))}
          <KnsActionRow label="Verlauf leeren" action="🧹" onAction={() => setHistory([])} />
        </KnsSection>
      )}
    </>
  );
}

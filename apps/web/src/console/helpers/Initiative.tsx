import { askConfirm, KnsActionRow, KnsButton, KnsChoiceRow, KnsDialog, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { loadHelperState, saveHelperState } from '../../lib/helpers';
import {
  addCombatant,
  addCondition,
  CONDITION_PRESETS,
  conditionText,
  displayName,
  loadCombat,
  moveCombatant,
  newEncounter,
  nextTurn,
  removeCombatant,
  removeCondition,
  undo,
  updateCombatant,
  upNext,
  type CombatSide,
  type CombatState,
} from '../../lib/initiative';
import { sound } from '../../lib/sound';

/*
 * Initiative-Liste (#812), Muster „Werkzeug“: groß, wer dran ist, und die Runde; „Nächster“ als Hauptaktion (A),
 * darunter die Reihenfolge als Zeilen (A öffnet die Einstellungen des Teilnehmers) und das Hinzufügen.
 * Logik in `lib/initiative.ts`, Zustand unter `helfer:initiative`.
 */

const MAIN = { 'data-kns-autofocus': '' } as const;
const SIDE_ICON: Record<CombatSide, string> = { held: '🛡️', gegner: '👹' };

interface AddDraft {
  name: string;
  side: CombatSide;
  bonus: number;
  count: number;
  roll: boolean;
  initiative: number;
}

const ADD_DEFAULT: AddDraft = { name: '', side: 'held', bonus: 0, count: 1, roll: true, initiative: 10 };

export function ConsoleInitiative() {
  const [state, setState] = useState<CombatState>(() => loadCombat(loadHelperState<unknown>('initiative', null)));
  const [draft, setDraft] = useState<AddDraft>(() => ({ ...ADD_DEFAULT, ...loadHelperState<Partial<AddDraft>>('initiative-neu', {}), name: '' }));
  const [editId, setEditId] = useState<string | null>(null);
  const [conditionName, setConditionName] = useState<string>(CONDITION_PRESETS[0]);
  const [conditionRounds, setConditionRounds] = useState(1);
  useEffect(() => saveHelperState('initiative', { ...state, history: [] }), [state]);
  useEffect(() => saveHelperState('initiative-neu', { side: draft.side, bonus: draft.bonus, count: draft.count, roll: draft.roll }), [draft.side, draft.bonus, draft.count, draft.roll]);

  const byId = useMemo(() => new Map(state.combatants.map((c) => [c.id, c])), [state.combatants]);
  const active = state.active ? byId.get(state.active) : undefined;
  const next = upNext(state);
  const editing = editId ? byId.get(editId) : undefined;
  const anyLive = state.combatants.some((c) => !c.out);

  const add = () => {
    setState((s) => addCombatant(s, { name: draft.name, side: draft.side, bonus: draft.bonus, count: draft.count, ...(draft.roll ? {} : { initiative: draft.initiative }) }));
    sound.play(draft.roll ? 'wuerfel-einzeln' : 'wuerfel-halten');
    setDraft((d) => ({ ...d, name: '' }));
  };

  return (
    <>
      <div className="kns-tool-stage" aria-live="polite">
        {active ? (
          <>
            <p className="kns-row-hint">Runde {state.round}</p>
            <span className="kns-tool-big kns-tool-word">
              {SIDE_ICON[active.side]} {displayName(active)}
            </span>
            <p className="kns-tool-result">ist dran</p>
            {active.conditions.length > 0 && <p className="kns-tool-chips">{active.conditions.map(conditionText).join(' · ')}</p>}
            {next && next.id !== active.id && (
              <p className="kns-row-hint">
                Danach: {SIDE_ICON[next.side]} {displayName(next)}
              </p>
            )}
          </>
        ) : (
          <>
            <span className="kns-tool-big">⚔️</span>
            <p className="kns-tool-result">{state.combatants.length === 0 ? 'Füge Helden und Gegner hinzu.' : 'Bereit – „Kampf beginnen“ startet Runde 1.'}</p>
          </>
        )}
      </div>
      <div className="kns-tool-actions">
        <KnsButton
          variant="primary"
          size="l"
          {...MAIN}
          disabled={!anyLive}
          onClick={() => {
            setState(nextTurn);
            sound.play('wuerfel-halten');
          }}
        >
          {active ? '▶ Nächster' : '⚔️ Kampf beginnen'}
        </KnsButton>
        {state.history.length > 0 && <KnsButton onClick={() => setState(undo)}>↩ Zurück</KnsButton>}
      </div>

      {state.combatants.length > 0 && (
        <KnsSection title="Reihenfolge" hint="A öffnet Initiative, Zustände und Verschieben.">
          {state.order.map((id) => {
            const c = byId.get(id);
            if (!c) return null;
            const hint = [c.out ? 'außer Gefecht' : '', ...c.conditions.map(conditionText)].filter(Boolean).join(' · ');
            return (
              <KnsActionRow
                key={id}
                className={c.id === state.active ? 'kns-tool-current' : c.out ? 'kns-tool-out' : undefined}
                label={`${c.id === state.active ? '▶ ' : ''}${c.initiative} · ${SIDE_ICON[c.side]} ${displayName(c)}`}
                hint={hint || undefined}
                action="⚙️"
                onAction={() => setEditId(c.id)}
              />
            );
          })}
          <KnsActionRow label="Neuer Kampf" hint="Runde 1, Zustände weg, alle würfeln neu" action="🎲" onAction={() => setState((s) => newEncounter(s, true))} />
          <KnsActionRow
            label="Liste leeren"
            action="🧹"
            variant="danger"
            onAction={async () => {
              if (await askConfirm({ title: 'Alle Teilnehmer entfernen?', action: 'Leeren', danger: true })) setState((s) => ({ ...loadCombat(null), history: [{ combatants: s.combatants, order: s.order, active: s.active, round: s.round }] }));
            }}
          />
        </KnsSection>
      )}

      <KnsSection title="Hinzufügen">
        <KnsTextRow label="Name" placeholder={draft.side === 'held' ? 'z. B. Mira' : 'z. B. Goblin'} value={draft.name} maxLength={40} onChange={(name) => setDraft((d) => ({ ...d, name }))} />
        <KnsChoiceRow<CombatSide>
          label="Seite"
          value={draft.side}
          onChange={(side) => setDraft((d) => ({ ...d, side }))}
          choices={[
            { value: 'held', label: '🛡️ Held' },
            { value: 'gegner', label: '👹 Gegner' },
          ]}
        />
        <KnsStepperRow label="Initiativbonus" value={draft.bonus} min={-10} max={20} format={(n) => (n > 0 ? `+${n}` : String(n))} onChange={(bonus) => setDraft((d) => ({ ...d, bonus }))} />
        {draft.side === 'gegner' && <KnsStepperRow label="Anzahl" hint="Gleiche Gegner teilen sich eine Initiative." value={draft.count} min={1} max={99} onChange={(count) => setDraft((d) => ({ ...d, count }))} />}
        <KnsToggleRow label="Initiative würfeln" hint="W20 + Bonus; aus: Wert selbst eintragen" checked={draft.roll} onChange={(roll) => setDraft((d) => ({ ...d, roll }))} />
        {!draft.roll && <KnsStepperRow label="Initiative" value={draft.initiative} min={-10} max={50} onChange={(initiative) => setDraft((d) => ({ ...d, initiative }))} />}
        <KnsActionRow label="Zur Liste hinzufügen" action="➕" variant="primary" onAction={add} />
      </KnsSection>

      {editing && (
        <KnsDialog title={`${SIDE_ICON[editing.side]} ${displayName(editing)}`} onClose={() => setEditId(null)} actions={<KnsButton onClick={() => setEditId(null)}>Fertig</KnsButton>}>
          <KnsSection>
            <KnsTextRow label="Name" value={editing.name} maxLength={40} onChange={(name) => setState((s) => updateCombatant(s, editing.id, { name }))} />
            <KnsStepperRow label="Initiative" value={editing.initiative} min={-10} max={50} onChange={(initiative) => setState((s) => updateCombatant(s, editing.id, { initiative }))} />
            <KnsStepperRow label="Bonus" value={editing.bonus} min={-10} max={20} format={(n) => (n > 0 ? `+${n}` : String(n))} onChange={(bonus) => setState((s) => updateCombatant(s, editing.id, { bonus }))} />
            {editing.side === 'gegner' && <KnsStepperRow label="Anzahl" value={editing.count} min={1} max={99} onChange={(count) => setState((s) => updateCombatant(s, editing.id, { count }))} />}
            <KnsToggleRow label="Außer Gefecht" hint="Bewusstlos oder geflohen: wird übersprungen" checked={editing.out} onChange={(out) => setState((s) => updateCombatant(s, editing.id, { out }))} />
            <KnsActionRow label="Nach oben" action="⬆️" disabled={state.order[0] === editing.id} onAction={() => setState((s) => moveCombatant(s, editing.id, -1))} />
            <KnsActionRow label="Nach unten" action="⬇️" disabled={state.order[state.order.length - 1] === editing.id} onAction={() => setState((s) => moveCombatant(s, editing.id, 1))} />
          </KnsSection>
          <KnsSection title="Zustände">
            {editing.conditions.map((x) => (
              <KnsActionRow key={x.id} label={conditionText(x)} action="✕" onAction={() => setState((s) => removeCondition(s, editing.id, x.id))} />
            ))}
            <KnsChoiceRow label="Zustand" mode="dialog" value={conditionName} onChange={setConditionName} choices={CONDITION_PRESETS.map((name) => ({ value: name, label: name }))} />
            <KnsStepperRow label="Dauer" value={conditionRounds} min={0} max={100} format={(n) => (n === 0 ? 'bis entfernt' : `${n} ${n === 1 ? 'Runde' : 'Runden'}`)} onChange={setConditionRounds} />
            <KnsActionRow label="Zustand hinzufügen" action="➕" onAction={() => setState((s) => addCondition(s, editing.id, conditionName, conditionRounds || null))} />
          </KnsSection>
          <KnsSection>
            <KnsActionRow
              label="Entfernen"
              action="🗑️"
              variant="danger"
              onAction={() => {
                setState((s) => removeCombatant(s, editing.id));
                setEditId(null);
              }}
            />
          </KnsSection>
        </KnsDialog>
      )}
    </>
  );
}

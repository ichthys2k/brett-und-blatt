import { askConfirm, KnsActionRow, KnsButton, KnsChoiceRow, KnsDialog, KnsInfoRow, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { loadHelperState, saveHelperState } from '../../lib/helpers';
import {
  addTracker,
  changeLife,
  LIFE_LIMIT,
  LIFE_PRESETS,
  lifeLevel,
  lifeText,
  loadLife,
  removeTracker,
  resetAll,
  setTemp,
  undoLife,
  updateTracker,
  type LifeState,
  type LifeTracker,
} from '../../lib/lifePoints';
import { sound } from '../../lib/sound';

/*
 * Lebenspunkte-Zähler (#813): je Figur eine Karte mit Balken und großen Knöpfen −5/−1/+1/+5, Schaden oder Heilung
 * als Zahl über das Zahnrad, Verlauf mit Rückgängig. „Gegenüber am Tisch“ zeigt die ersten beiden Figuren groß,
 * die obere Hälfte gedreht – das Handy liegt zwischen zwei Spielern. Logik in `lib/lifePoints.ts`.
 */

const STEPS = [-5, -1, 1, 5] as const;
const stepLabel = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

function LifeCard({ tracker, onChange, onEdit, big, first }: { tracker: LifeTracker; onChange: (delta: number) => void; onEdit?: () => void; big?: boolean; first?: boolean }) {
  const { ratio, level } = lifeLevel(tracker);
  return (
    <div className="kns-tool-life" data-level={level} data-big={big ? '' : undefined} role="group" aria-label={lifeText(tracker)}>
      <div className="kns-tool-life-head">
        <span className="kns-tool-life-name">{tracker.name}</span>
        {onEdit && (
          <KnsButton variant="quiet" aria-label={`${tracker.name}: Schaden, Heilung und Einstellungen`} onClick={onEdit}>
            ⚙️
          </KnsButton>
        )}
      </div>
      <div className="kns-tool-life-value">
        <span className="kns-tool-life-current">{tracker.current}</span>
        <span className="kns-tool-life-max">/ {tracker.max}</span>
        {tracker.temp > 0 && <span className="kns-tool-life-temp">+{tracker.temp} 🛡️</span>}
      </div>
      <div className="kns-tool-life-bar" aria-hidden="true">
        <span style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="kns-tool-life-steps">
        {STEPS.map((n, i) => (
          <KnsButton key={n} variant={n < 0 ? 'secondary' : 'primary'} aria-label={`${tracker.name} ${n < 0 ? `${-n} Schaden` : `${n} heilen`}`} data-kns-autofocus={first && i === 1 ? '' : undefined} onClick={() => onChange(n)}>
            {stepLabel(n)}
          </KnsButton>
        ))}
      </div>
    </div>
  );
}

export function ConsoleLifePoints() {
  const [state, setState] = useState<LifeState>(() => loadLife(loadHelperState<unknown>('leben', null)));
  const [duel, setDuel] = useState(() => loadHelperState<boolean>('leben-gegenueber', false) === true);
  const [editId, setEditId] = useState<string | null>(null);
  const [amount, setAmount] = useState(5);
  const [note, setNote] = useState('');
  const [newName, setNewName] = useState('');
  const [newMax, setNewMax] = useState(20);
  const [start, setStart] = useState(20);
  useEffect(() => saveHelperState('leben', state), [state]);
  useEffect(() => saveHelperState('leben-gegenueber', duel), [duel]);

  const change = (id: string, delta: number, text = '') => {
    setState((s) => changeLife(s, id, delta, text));
    sound.play(delta < 0 ? 'wuerfel-einzeln' : 'wuerfel-halten');
  };
  const editing = state.trackers.find((t) => t.id === editId);
  const nameOf = (id: string) => state.trackers.find((t) => t.id === id)?.name ?? '';
  const showDuel = duel && state.trackers.length >= 2;

  return (
    <>
      {showDuel ? (
        <div className="kns-tool-duel" aria-live="polite">
          <div className="kns-tool-duel-half" data-flip="">
            <LifeCard tracker={state.trackers[1]!} big onChange={(d) => change(state.trackers[1]!.id, d)} />
          </div>
          <div className="kns-tool-duel-half">
            <LifeCard tracker={state.trackers[0]!} big first onChange={(d) => change(state.trackers[0]!.id, d)} />
          </div>
        </div>
      ) : (
        <div className="kns-tool-lifes" aria-live="polite">
          {state.trackers.map((t, i) => (
            <LifeCard key={t.id} tracker={t} first={i === 0} onChange={(d) => change(t.id, d)} onEdit={() => setEditId(t.id)} />
          ))}
          {state.trackers.length === 0 && <p className="kns-tool-result">Noch keine Figur – unten hinzufügen.</p>}
        </div>
      )}
      <div className="kns-tool-actions">
        {state.log.length > 0 && <KnsButton onClick={() => setState(undoLife)}>↩ Rückgängig: {nameOf(state.log[0]!.trackerId)} {state.log[0]!.text}</KnsButton>}
      </div>

      <KnsSection title="Ansicht">
        <KnsToggleRow label="Gegenüber am Tisch" hint="Die ersten beiden Figuren groß, eine Hälfte gedreht – das Handy liegt zwischen euch." checked={duel} disabled={state.trackers.length < 2} onChange={setDuel} />
      </KnsSection>

      <KnsSection title="Figuren">
        {state.trackers.map((t) => (
          <KnsActionRow key={t.id} label={t.name} hint={`${t.current} / ${t.max}${t.temp ? ` · +${t.temp} vorübergehend` : ''}`} action="⚙️" onAction={() => setEditId(t.id)} />
        ))}
        <KnsTextRow label="Neue Figur" placeholder="z. B. Oger" value={newName} maxLength={30} onChange={setNewName} />
        <KnsStepperRow label="Höchstwert" value={newMax} min={1} max={LIFE_LIMIT} onChange={setNewMax} />
        <KnsActionRow
          label="Hinzufügen"
          action="➕"
          variant="primary"
          disabled={state.trackers.length >= 20}
          onAction={() => {
            setState((s) => addTracker(s, newName, newMax));
            setNewName('');
          }}
        />
      </KnsSection>

      <KnsSection title="Neue Partie">
        <KnsChoiceRow label="Startwert für alle" value={String(start)} onChange={(v) => setStart(Number(v))} choices={LIFE_PRESETS.map((n) => ({ value: String(n), label: String(n) }))} />
        <KnsActionRow
          label="Alle zurücksetzen"
          hint={`Alle auf ${start}, Verlauf leer`}
          action="♻️"
          onAction={async () => {
            if (await askConfirm({ title: `Alle auf ${start} zurücksetzen?`, action: 'Zurücksetzen' })) setState((s) => resetAll(s, start));
          }}
        />
      </KnsSection>

      {state.log.length > 0 && (
        <KnsSection title="Verlauf">
          {state.log.slice(0, 10).map((e) => (
            <KnsInfoRow key={e.id} label={`${nameOf(e.trackerId)}: ${e.text}`} value={`vorher ${e.before.current}${e.before.temp ? ` (+${e.before.temp})` : ''}`} />
          ))}
        </KnsSection>
      )}

      {editing && (
        <KnsDialog title={editing.name} onClose={() => setEditId(null)} actions={<KnsButton onClick={() => setEditId(null)}>Fertig</KnsButton>}>
          <KnsSection title="Schaden oder Heilung">
            <KnsStepperRow label="Punkte" value={amount} min={1} max={LIFE_LIMIT} onChange={setAmount} />
            <KnsTextRow label="Woher" placeholder="z. B. von Goblin" value={note} maxLength={30} onChange={setNote} />
            <KnsActionRow label={`${amount} Schaden`} action="💥" variant="danger" onAction={() => change(editing.id, -amount, note)} />
            <KnsActionRow label={`${amount} heilen`} action="💚" variant="primary" onAction={() => change(editing.id, amount, note)} />
          </KnsSection>
          <KnsSection title="Werte">
            <KnsTextRow label="Name" value={editing.name} maxLength={30} onChange={(name) => setState((s) => updateTracker(s, editing.id, { name }))} />
            <KnsStepperRow label="Höchstwert" value={editing.max} min={1} max={LIFE_LIMIT} onChange={(max) => setState((s) => updateTracker(s, editing.id, { max }))} />
            <KnsStepperRow label="Vorübergehend" hint="Fängt Schaden zuerst ab." value={editing.temp} min={0} max={LIFE_LIMIT} onChange={(temp) => setState((s) => setTemp(s, editing.id, temp))} />
          </KnsSection>
          <KnsSection>
            <KnsActionRow
              label="Figur entfernen"
              action="🗑️"
              variant="danger"
              onAction={() => {
                setState((s) => removeTracker(s, editing.id));
                setEditId(null);
              }}
            />
          </KnsSection>
        </KnsDialog>
      )}
    </>
  );
}

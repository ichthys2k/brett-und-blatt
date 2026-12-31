/*
 * Lager und Linien bedienen (#2577, Etappe T3): die Karte zum gewählten Lager, die Liste der Linien und das Fenster, in dem man
 * eine Linie einstellt. Alles aus den Bausteinen der Konsole; was eine Linie tut, steht in `works.ts`.
 */
import { WARES } from '@brett-und-blatt/fabrik';
import { KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsStepperRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { contentText } from '@brett-und-blatt/fabrik-gelaende/hill';
import { COMMON_WARES, LINE_VEHICLES, MOST_VEHICLES, number1, vehicleOf, type Draft, type Line, type LineVehicle, type StoreRef, type Works } from '@brett-und-blatt/fabrik-gelaende/works';

const keyOf = (ref: StoreRef): string => `${ref.area}:${ref.id}`;
const refOf = (key: string): StoreRef => {
  const [area, id] = key.split(':').map(Number);
  return { area: area!, id: id! };
};
const wareName = (ware: number): string => WARES[ware]!.name;

/** Ein neuer Entwurf, möglichst schon sinnvoll ausgefüllt: vom gewählten (oder ersten gefüllten) Lager auf den anderen Platz. */
export function newDraft(works: Works, at?: StoreRef): Draft | null {
  const stores = works.stores();
  const full = (s: (typeof stores)[number]): number => s.store.input.reduce((a, b) => a + b, 0);
  const starts = at ? stores.filter((s) => keyOf(s.ref) === keyOf(at)) : [...stores].sort((a, b) => full(b) - full(a));
  for (const start of starts) {
    const goal = stores.find((s) => s.ref.area !== start.ref.area);
    if (goal) return { from: start.ref, to: goal.ref, ware: works.waresAt(start.ref)[0] ?? COMMON_WARES[0]!, vehicle: 'donkey', count: 2, partial: false };
  }
  return null;
}

export const NO_PAIR = 'Für eine Linie brauchst du zwei Lager: eines oben am Hang und eines unten am Talplatz.';

/** Auswahl „Sortieren“: alles oder eine Ware. */
export function SortRow({ wares, value, onChange }: { wares: readonly number[]; value: number; onChange: (ware: number) => void }) {
  const list = [...new Set([...(value >= 0 ? [value] : []), ...wares, ...COMMON_WARES])];
  return (
    <KnsChoiceRow
      label="Nimmt an" mode="dialog" className="hfa-zeile" value={String(value)} onChange={(v) => onChange(Number(v))}
      choices={[{ value: '-1', label: 'Alles', hint: 'Jede Ware füllt höchstens die Hälfte.' }, ...list.map((w) => ({ value: String(w), label: `Nur ${wareName(w)}` }))]}
    />
  );
}

/** Karte über der Werkzeugleiste, solange ein Lager gewählt ist. */
export function StoreCard({ works, store, onLine, onSort, onClose }: {
  works: Works; store: StoreRef; onLine: () => void; onSort: (ware: number) => void; onClose: () => void;
}) {
  const building = works.store(store);
  if (!building) return null;
  const served = works.served(store);
  return (
    <div className="hfa-karte" data-maus-frei="" role="group" aria-label={works.storeName(store)} data-testid="hill-lager">
      <strong>{works.storeName(store)}</strong>
      <span>Drin: {contentText(building)}</span>
      <span>
        {building.type.reach === undefined ? 'Ein einfaches Lager ohne Träger.'
          : served === 0 ? 'Der Träger erreicht noch keine Werkstatt. Bau eine in den gelben Rahmen.'
            : `Der Träger bedient ${served} ${served === 1 ? 'Werkstatt' : 'Werkstätten'} im gelben Rahmen.`}
      </span>
      <SortRow wares={works.waresAt(store)} value={building.filter} onChange={onSort} />
      <div className="hfa-knoepfe">
        <KnsButton variant="primary" data-bauen="" onClick={onLine}>Neue Linie von hier</KnsButton>
        <KnsButton onClick={onClose}>Schließen</KnsButton>
      </div>
    </div>
  );
}

/** Alle Linien mit Durchsatz und Engpass. */
export function LinesDialog({ works, onClose, onNew, onEdit, onRemove }: {
  works: Works; onClose: () => void; onNew: () => void; onEdit: (line: Line) => void; onRemove: (line: Line) => void;
}) {
  const lines = works.lines();
  const possible = newDraft(works) !== null;
  return (
    <KnsDialog title="Linien" onClose={onClose} actions={<KnsButton variant="primary" disabled={!possible} onClick={onNew}>Neue Linie</KnsButton>}>
      {lines.length === 0 && <KnsEmpty title="Noch keine Linie" text={possible ? 'Eine Linie bringt Waren von einem Lager zum anderen Platz.' : NO_PAIR} />}
      <ul className="hfa-linien">
        {lines.map((line, i) => {
          const state = works.state(line);
          const spec = works.spec(line.draft);
          const vehicle = vehicleOf(line.draft.vehicle).name;
          const name = `Linie ${i + 1}`;
          return (
            <li key={`${line.area}:${line.id}`}>
              <strong>{name}: {wareName(line.route.ware)}</strong>
              <span>{works.storeName(line.draft.from)} → {works.storeName(line.draft.to)}</span>
              <span>
                {line.draft.count} × {vehicle}
                {typeof spec === 'string' ? '' : `, höchstens ${number1(works.perMinute(line.route))} je Minute`}
                {line.draft.partial ? ', fährt mit dem, was da ist' : ''}
              </span>
              <span className="hfa-zustand" data-gut={state.good ? 'ja' : 'nein'}>{state.text}</span>
              <div className="hfa-knoepfe">
                <KnsButton aria-label={`${name} ändern`} onClick={() => onEdit(line)}>Ändern</KnsButton>
                <KnsButton variant="danger" aria-label={`${name} entfernen`} onClick={() => onRemove(line)}>Entfernen</KnsButton>
              </div>
            </li>
          );
        })}
      </ul>
    </KnsDialog>
  );
}

const seconds = (ticks: number): string => {
  const s = Math.round(ticks / 20);
  return s < 90 ? `${s} s` : `${number1(s / 60)} min`;
};

/** Eine Linie einstellen und starten. */
export function LineEditor({ works, start, old, onClose, onSave }: {
  works: Works; start: Draft; old?: { area: number; id: number } | undefined; onClose: () => void; onSave: (draft: Draft) => void;
}) {
  const [draft, setDraft] = useState(start);
  const stores = works.stores();
  const spec = works.spec(draft);
  const set = (part: Partial<Draft>): void => setDraft((d) => ({ ...d, ...part }));
  const describe = (s: (typeof stores)[number]) => ({ value: keyOf(s.ref), label: s.name, hint: contentText(s.store) });
  const wares = [...new Set([draft.ware, ...works.waresAt(draft.from), ...COMMON_WARES])];
  const source = works.store(draft.from);
  const target = works.store(draft.to);
  return (
    <KnsDialog
      title={old ? 'Linie ändern' : 'Neue Linie'} onClose={onClose}
      // Nur ein Knopf unten (Abbrechen: ✕, B oder Esc), sonst führt „runter“ mit dem Controller nicht zum Starten.
      actions={<KnsButton variant="primary" disabled={typeof spec === 'string'} onClick={() => onSave(draft)}>{old ? 'Speichern' : 'Linie starten'}</KnsButton>}
    >
      <KnsChoiceRow
        label="Von" mode="dialog" value={keyOf(draft.from)} choices={stores.map(describe)}
        onChange={(v) => {
          const from = refOf(v);
          // Start und Ziel liegen immer auf verschiedenen Plätzen.
          const to = from.area === draft.to.area ? stores.find((s) => s.ref.area !== from.area)?.ref ?? draft.to : draft.to;
          set({ from, to });
        }}
      />
      <KnsChoiceRow
        label="Nach" mode="dialog" value={keyOf(draft.to)} choices={stores.filter((s) => s.ref.area !== draft.from.area).map(describe)}
        onChange={(v) => set({ to: refOf(v) })}
      />
      <KnsChoiceRow
        label="Ware" mode="dialog" value={String(draft.ware)} onChange={(v) => set({ ware: Number(v) })}
        choices={wares.map((w) => ({ value: String(w), label: wareName(w), hint: `Am Start: ${source?.input[w] ?? 0}` }))}
      />
      <KnsChoiceRow<LineVehicle>
        label="Fahrzeug" mode="inline" value={draft.vehicle} onChange={(vehicle) => set({ vehicle })}
        // Den Kahn gibt es nur zwischen zwei Anlegern am Fluss, den Greif nur zwischen zwei Horsten.
        choices={LINE_VEHICLES.filter((key) => key === draft.vehicle || (key === 'barge' ? works.voyage(draft.from, draft.to) !== null : key !== 'griffin' || works.roosts(draft.from, draft.to))).map((key) => ({ value: key, label: `${vehicleOf(key).name} (${vehicleOf(key).load})` }))}
      />
      <KnsStepperRow label="Wie viele?" value={draft.count} min={1} max={MOST_VEHICLES} onChange={(count) => set({ count })} />
      <KnsToggleRow label="Was da ist" hint="Fährt los, auch wenn der Wagen nicht voll ist." checked={draft.partial} onChange={(partial) => set({ partial })} />
      <KnsInfoRow
        label="Schafft"
        value={typeof spec === 'string' ? spec : `höchstens ${number1(works.perMinute(spec))} je Minute`}
        hint={typeof spec === 'string' ? undefined : `Hin ${seconds(spec.travelTicks)}, zurück ${seconds(spec.backTicks ?? spec.travelTicks)}. Bergauf dauert es länger.`}
      />
      {target && target.filter >= 0 && target.filter !== draft.ware && <p className="hfa-zustand" data-gut="nein">Achtung: Das Ziel nimmt nur {wareName(target.filter)} an.</p>}
    </KnsDialog>
  );
}

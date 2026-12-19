import { useRef, useState } from 'react';
import { addPiece, cashierMessage, MAX_PIECES, formatCents, formatEuro, pileCount, pileValue, reachedCents, unitsFor, type CashierAnswerTool, type CashPile } from '@brett-und-blatt/engine';
import type { AnswerToolProps } from '../types';
import { CashPiece } from './Cash';
import { pileRows } from './cashModel';

/*
 * Kasse (#1769): das Antwort-Werkzeug `kasse(preis; bezahlt)`. Oben stehen Preis und bezahlter Betrag, unten liegen Münzen und Scheine
 * zum Antippen (jedes Stück ist ein Knopf, auch mit Steuerkreuz und A). Das Kind gibt Wechselgeld heraus, indem es vom Preis hochzählt: Die
 * Anzeige nennt, bei welchem Betrag es gerade steht – nie das Ergebnis. Ein angetipptes Stück der Ablage geht zurück. „Herausgeben“ gibt die
 * Summe als Antwort ab (Betrag mit Komma, auch eine falsche; die Aufgabe prüft).
 */

export interface CashierProps extends AnswerToolProps {
  /** Reserviert für Aufrufer, die den Fokus setzen wollen; die Kasse braucht ihn nicht. */
  autoFocus?: boolean;
}

export function Cashier(props: CashierProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'kasse' ? <Till {...props} tool={props.tool} /> : null;
}

function Till({ tool, onSubmit, disabled = false }: Omit<CashierProps, 'tool'> & { tool: CashierAnswerTool }) {
  const task = tool.task;
  const [pile, setPile] = useState<CashPile>({});
  const sent = useRef(false);
  const given = pileValue(pile);
  const reached = reachedCents(task, pile);
  const percent = Math.min(100, Math.round(((reached - task.price) / (task.paid - task.price)) * 100));
  const units = unitsFor(task);
  const rows = pileRows(pile);
  const change = (cents: number, delta: 1 | -1) => {
    if (!disabled) setPile((p) => addPiece(p, cents, delta));
  };
  const submit = () => {
    if (disabled || sent.current || given === 0) return;
    sent.current = true;
    onSubmit(formatCents(given));
  };
  return (
    <div className="bub-ks" aria-label={`Kasse: Preis ${formatEuro(task.price)}, bezahlt ${formatEuro(task.paid)}`}>
      <div className="bub-ks-bill">
        <span>
          Preis <strong>{formatEuro(task.price)}</strong>
        </span>
        <span>
          Bezahlt <strong>{formatEuro(task.paid)}</strong>
        </span>
      </div>
      <div className="bub-ks-way" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="bub-ks-message" role="status" aria-live="polite" data-over={reached > task.paid || undefined}>
        {cashierMessage(task, pile)}
      </p>
      <div className="bub-ks-tray" role="group" aria-label="Wechselgeld auf dem Tisch" data-empty={rows.length === 0 || undefined}>
        {rows.length === 0 && <span className="bub-ks-hint">Noch nichts hingelegt</span>}
        {rows.map(({ unit, n }) => (
          <button key={unit.cents} type="button" className="bub-ks-piece bub-ks-given" disabled={disabled} onClick={() => change(unit.cents, -1)} aria-label={`${n} mal ${unit.name} liegen da, eins zurücknehmen`}>
            <CashPiece unit={unit} />
            <span className="bub-ks-times">×{n}</span>
          </button>
        ))}
      </div>
      <div className="bub-ks-given-sum" aria-live="polite">
        Hingelegt: <strong>{formatEuro(given)}</strong> · Du bist bei <strong>{formatEuro(reached)}</strong>
      </div>
      <div className="bub-ks-supply" role="group" aria-label="Münzen und Scheine">
        {units.map((unit) => (
          <button key={unit.cents} type="button" className="bub-ks-piece" data-kind={unit.kind} disabled={disabled || pileCount(pile) >= MAX_PIECES} onClick={() => change(unit.cents, 1)} aria-label={`${unit.name} dazulegen`}>
            <CashPiece unit={unit} />
          </button>
        ))}
      </div>
      <div className="bub-ks-actions">
        <button type="button" className="bub-game-button" disabled={disabled || given === 0} onClick={() => setPile({})} aria-label="Alles zurücknehmen">
          Zurücksetzen
        </button>
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || given === 0} onClick={submit}>
          Herausgeben
        </button>
      </div>
    </div>
  );
}

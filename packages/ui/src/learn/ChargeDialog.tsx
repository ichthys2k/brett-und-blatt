/** Fenster um `ChargeBody`, für Spiele ohne eigenes Fenster. Antippen daneben schließt es. */
import { ChargeBody, type ChargeBodyProps } from './ChargeBody';
import './charge.css';

export function ChargeDialog({ onClose, ...body }: ChargeBodyProps & { onClose: () => void }) {
  return (
    <div className="bub-charge-backdrop" onClick={onClose}>
      <div className="bub-game-panel bub-charge-dialog" role="dialog" aria-label="Aufgabe lösen" onClick={(event) => event.stopPropagation()}>
        <h3>Aufgabe lösen</h3>
        <ChargeBody {...body} />
        <button type="button" className="bub-game-button" onClick={onClose}>
          Schließen
        </button>
      </div>
    </div>
  );
}

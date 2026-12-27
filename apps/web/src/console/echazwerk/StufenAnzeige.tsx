/* Erste Spielstufe: der nächste Schritt, der Fortschritt zum Ziel und der Erfolgsmoment. */
import { KnsButton, KnsDialog, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StufenStand } from './protokoll';
import { ZIEL_RATE, type Auftrag } from './stufe';
import type { Werk } from './werk';

const BUNT = ['#ffd36b', '#c9502f', '#35d07f', '#4aa3e8', '#e58fb0'];

export function StufenAnzeige({ werk, stufe, auftrag }: { werk: Werk; stufe: StufenStand; auftrag: Auftrag }) {
  const [erfolg, setErfolg] = useState(false);
  // Gefeiert wird nur der Moment selbst, nicht jedes spätere Öffnen.
  const vorher = useRef(stufe.geschafft);
  useEffect(() => {
    if (stufe.geschafft && !vorher.current) setErfolg(true);
    vorher.current = stufe.geschafft;
  }, [stufe.geschafft]);

  const neu = async (): Promise<void> => {
    if (!(await askConfirm({ title: 'Neu anfangen?', text: 'Deine Häuser und Bahnen in dieser Stufe werden abgeräumt.', action: 'Neu anfangen', danger: true }))) return;
    setErfolg(false);
    werk.neu();
  };
  const rate = Math.min(stufe.rate, ZIEL_RATE);

  return (
    <div className="ezw-auftrag">
      <p data-testid="echazwerk-auftrag">
        <small>Schritt {auftrag.nummer} von {auftrag.von}</small>
        <br />
        {auftrag.text}
      </p>
      <div className="ezw-ziel">
        <span data-testid="echazwerk-ziel">{stufe.geschafft ? 'Ziel erreicht!' : `Ziel: ${rate} von ${ZIEL_RATE} Mutscheln in einer Minute`}</span>
        <button type="button" className="ezw-knopf" onClick={() => void neu()}>Neu anfangen</button>
      </div>
      <div className="ezw-balken" role="progressbar" aria-label="Mutscheln in der letzten Minute" aria-valuemin={0} aria-valuemax={ZIEL_RATE} aria-valuenow={stufe.geschafft ? ZIEL_RATE : rate}>
        <i style={{ width: `${stufe.geschafft ? 100 : (rate / ZIEL_RATE) * 100}%` }} />
      </div>
      {erfolg && createPortal(
        <>
          <KnsDialog title="Geschafft!" onClose={() => setErfolg(false)}>
            <div className="ezw-erfolg">
              <p>{ZIEL_RATE} Mutscheln in einer Minute: Deine erste Kette läuft ganz von allein. Pfullingen riecht nach frischem Gebäck!</p>
              <KnsButton variant="primary" data-bub-autofocus="" onClick={() => setErfolg(false)}>Weiter bauen</KnsButton>
              <KnsButton onClick={() => void neu()}>Neu anfangen</KnsButton>
            </div>
          </KnsDialog>
          <div className="ezw-konfetti" aria-hidden="true">
            {Array.from({ length: 70 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 37) % 100}%`, background: BUNT[i % BUNT.length], animationDelay: `${(i % 14) * 0.09}s` }} />
            ))}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

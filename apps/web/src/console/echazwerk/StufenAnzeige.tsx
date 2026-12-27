/* Spielstufen: der nächste Schritt, der Fortschritt zum Ziel, der Bretterstapel und der Erfolgsmoment. */
import { KnsButton, KnsDialog, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StufenStand } from './protokoll';
import { mehrzahl, zielText, type Auftrag } from './auftrag';
import { EPOCHEN, SAEGE_BRETTER, epoche } from './stufe';
import type { Werk } from './werk';

const ERFOLG = [
  '6 Mutscheln in einer Minute: Deine erste Kette läuft ganz von allein. Pfullingen riecht nach frischem Gebäck!',
  'Mutscheln und Krüge für den Markt: Pfullingen darf jetzt Markt halten. Gut gebaut!',
  'Tuch vom eigenen Webstuhl, das Wasserrad rauscht: Dein Städtchen blüht!',
];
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
    if (!(await askConfirm({ title: 'Neu anfangen?', text: 'Alle Häuser und Bahnen werden abgeräumt. Deine Stufe bleibt.', action: 'Neu anfangen', danger: true }))) return;
    setErfolg(false);
    werk.neu();
  };
  const { ziele, name } = epoche(stufe.epoche);
  const naechste = stufe.epoche < EPOCHEN.length ? stufe.epoche + 1 : null;
  const stand = ziele.map(([, soll], i) => (stufe.geschafft ? soll : Math.min(stufe.raten[i] ?? 0, soll)));
  const soll = ziele.reduce((n, [, m]) => n + m, 0);
  const jetzt = stand.reduce((a, b) => a + b, 0);
  const weiter = (): void => {
    setErfolg(false);
    werk.weiter();
  };

  return (
    <div className="ezw-auftrag">
      <p data-testid="echazwerk-auftrag">
        <small>Schritt {auftrag.nummer} von {auftrag.von}</small>
        <br />
        {auftrag.text}
      </p>
      <div className="ezw-ziel">
        <span data-testid="echazwerk-ziel">
          {stufe.geschafft ? 'Ziel erreicht!' : `In einer Minute: ${ziele.map(([key, n], i) => `${stand[i]} von ${n} ${mehrzahl(key)}`).join(', ')}`}
        </span>
        {stufe.geschafft && naechste && <button type="button" className="ezw-knopf" data-haupt="" onClick={weiter}>Weiter zu Stufe {naechste}</button>}
        {stufe.epoche >= 2 && (
          <button type="button" className="ezw-knopf" data-testid="echazwerk-saege" onClick={() => werk.saege()}>Bretter sägen (+{SAEGE_BRETTER})</button>
        )}
        {stufe.epoche >= 2 && <span data-testid="echazwerk-bretter">{stufe.bretter} Bretter</span>}
        <button type="button" className="ezw-knopf" onClick={() => void neu()}>Neu anfangen</button>
      </div>
      <div className="ezw-balken" role="progressbar" aria-label={`Ziel der Stufe: ${zielText(stufe.epoche)} je Minute`} aria-valuemin={0} aria-valuemax={soll} aria-valuenow={jetzt}>
        <i style={{ width: `${(jetzt / soll) * 100}%` }} />
      </div>
      {erfolg && createPortal(
        <>
          <KnsDialog title={`${name} geschafft!`} onClose={() => setErfolg(false)}>
            <div className="ezw-erfolg">
              <p>{ERFOLG[stufe.epoche - 1]}</p>
              {naechste && <p>Als Nächstes: Stufe {naechste}, {epoche(naechste).name}. Deine Fabrik bleibt stehen.</p>}
              {naechste && <KnsButton variant="primary" data-bub-autofocus="" onClick={weiter}>Weiter zu Stufe {naechste}</KnsButton>}
              <KnsButton variant={naechste ? undefined : 'primary'} data-bub-autofocus={naechste ? undefined : ''} onClick={() => setErfolg(false)}>Hier weiterbauen</KnsButton>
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

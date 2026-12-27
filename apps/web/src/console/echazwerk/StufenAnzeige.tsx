/* Spielstufen: der nächste Schritt, der Fortschritt zum Ziel, der Bretterstapel und der Erfolgsmoment. */
import { WARE } from '@brett-und-blatt/fabrik';
import { KnsButton, KnsDialog, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { preis } from './bauplan';
import type { StufenStand } from './protokoll';
import { mehrzahl, zielText, type Auftrag } from './auftrag';
import { EPOCHEN, FALTEN_AB, SAEGE_BRETTER, ZUENFTE, epoche, fertigeHaeuser } from './stufe';
import { WARENFARBE } from './haeuser';
import type { Werk } from './werk';
import { bretterZahl } from './zug';

const ERFOLG = [
  '6 Mutscheln in einer Minute: Deine erste Kette läuft ganz von allein. Pfullingen riecht nach frischem Gebäck!',
  'Mutscheln und Krüge für den Markt: Pfullingen darf jetzt Markt halten. Gut gebaut!',
  'Tuch vom eigenen Webstuhl, das Wasserrad rauscht: Dein Städtchen blüht!',
  'Rotes Tuch und drei Siegel der Zünfte: Aus dem Städtchen ist eine Zunftstadt geworden!',
  '15 Flugblätter in einer Minute: Jetzt erfährt die ganze Stadt, was es Neues gibt!',
  '12 neue Häuser aus deinen Ziegeln und Brettern: Eine ganze Straße steht. So schnell hat hier noch niemand gebaut!',
];
const BUNT = ['#ffd36b', '#c9502f', '#35d07f', '#4aa3e8', '#e58fb0'];

/** Ab diesem Anteil der Häusergrenze rät die Anzeige zum Falten. */
export const ENG_AB = 0.9;

/** „Neu anfangen“ mit Rückfrage; steht unter „Mehr“ und im Erfolgsfenster. */
export async function frageNeu(stufe: StufenStand, werk: Werk): Promise<boolean> {
  const bleibt = epoche(stufe.epoche).haeuser && !stufe.geschafft ? ', und was die Stadt schon gebaut hat, auch' : '';
  if (!(await askConfirm({ title: 'Neu anfangen?', text: `Alle Häuser und Bahnen werden abgeräumt. Deine Stufe bleibt${bleibt}.`, action: 'Neu anfangen', danger: true }))) return false;
  werk.neu();
  return true;
}

export function StufenAnzeige({ werk, stufe, auftrag, belegt, grenze }: { werk: Werk; stufe: StufenStand; auftrag: Auftrag; belegt: number; grenze: number }) {
  const [erfolg, setErfolg] = useState(false);
  const [zuenfte, setZuenfte] = useState(false);
  /** Eingeklappt bleiben nur Schrittzahl, Sägebock und Balken, damit man mehr von der Stadt sieht. */
  const [offen, setOffen] = useState(true);
  // Gefeiert wird nur der Moment selbst, nicht jedes spätere Öffnen.
  const vorher = useRef(stufe.geschafft);
  useEffect(() => {
    if (stufe.geschafft && !vorher.current) setErfolg(true);
    vorher.current = stufe.geschafft;
  }, [stufe.geschafft]);

  const neu = async (): Promise<void> => {
    if (await frageNeu(stufe, werk)) setErfolg(false);
  };
  const { ziele, name, zuenfte: noetig = 0, haeuser = 0 } = epoche(stufe.epoche);
  const naechste = stufe.epoche < EPOCHEN.length ? stufe.epoche + 1 : null;
  // Beim Neuaufbau gilt das Ziel je Haus: Gezeigt wird, was schon fürs nächste da ist.
  const fertig = haeuser ? fertigeHaeuser(stufe.raten) : 0;
  const stand = ziele.map(([, soll], i) => (stufe.geschafft ? soll : Math.min((stufe.raten[i] ?? 0) - fertig * soll, soll)));
  const { zunft } = stufe;
  const siegel = zunft?.siegel.length ?? 0;
  const wahl = ZUENFTE.findIndex((z) => z.key === zunft?.wahl);
  // Mit Zünften zählt jedes Siegel so viel wie das Tuch: je ein Viertel.
  const soll = haeuser || (zunft ? 1 + noetig : ziele.reduce((n, [, m]) => n + m, 0));
  const jetzt = haeuser
    ? stufe.geschafft ? haeuser : fertig + stand.reduce((n, da, i) => n + da / ziele[i]![1], 0) / ziele.length
    : zunft
    ? (zunft.rot ? 1 : stand[0]! / ziele[0]![1]) + Math.min(siegel, noetig)
    : stand.reduce((a, b) => a + b, 0);
  const satz = stufe.geschafft
    ? 'Ziel erreicht!'
    : haeuser
      ? `Haus ${fertig + 1} von ${haeuser}: ${ziele.map(([key, n], i) => `${stand[i]} von ${n} ${mehrzahl(key)}`).join(', ')}`
    : zunft?.rot
      ? 'Rotes Tuch: geschafft ✓'
      : `In einer Minute: ${ziele.map(([key, n], i) => `${stand[i]} von ${n} ${mehrzahl(key)}`).join(', ')}`;
  const weiter = (): void => {
    setErfolg(false);
    werk.weiter();
  };

  return (
    <div className="ezw-auftrag" data-zu={offen ? undefined : ''}>
      <div className="ezw-kopf">
        <small>Schritt {auftrag.nummer} von {auftrag.von}</small>
        {offen && <p data-testid="echazwerk-auftrag">{auftrag.text}</p>}
      </div>
      <button type="button" className="ezw-knopf ezw-klapp" aria-expanded={offen} aria-label={offen ? 'Auftrag einklappen' : 'Auftrag zeigen'} onClick={() => setOffen(!offen)}>
        {offen ? '▴' : '▾'}
      </button>
      <div className="ezw-ziel">
        {offen && <span data-testid="echazwerk-ziel">{satz}</span>}
        {offen && wahl >= 0 && (
          <span className="ezw-wahlsatz">{ZUENFTE[wahl]!.name}: {Math.min(zunft!.raten[wahl]!, ZUENFTE[wahl]!.soll)} von {ZUENFTE[wahl]!.soll} {mehrzahl(ZUENFTE[wahl]!.ware)}</span>
        )}
        {stufe.geschafft && naechste && <button type="button" className="ezw-knopf" data-haupt="" onClick={weiter}>Weiter zu Stufe {naechste}</button>}
        {zunft && (
          <button type="button" className="ezw-knopf" data-testid="echazwerk-zuenfte" data-haupt={wahl < 0 && !stufe.geschafft ? '' : undefined} aria-haspopup="dialog" onClick={() => setZuenfte(true)}>
            Zunftaufträge {Math.min(siegel, noetig)}/{noetig}
          </button>
        )}
        {stufe.epoche >= 2 && (
          <button type="button" className="ezw-knopf" data-testid="echazwerk-saege" onClick={() => werk.saege()}>Bretter sägen (+{SAEGE_BRETTER})</button>
        )}
        {stufe.epoche >= 2 && <span data-testid="echazwerk-bretter">{bretterZahl(stufe.bretter)}</span>}
      </div>
      {stufe.helfer && stufe.helfer.length > 0 && (
        <div className="ezw-ziel" data-testid="echazwerk-helfer">
          <span>Bauhelfer wartet: {bretterZahl(stufe.helfer.reduce((n, t) => n + preis(t.type, t.fold), 0))} für {stufe.helfer.length === 1 ? 'ein Haus' : `${stufe.helfer.length} Häuser`}.</span>
          <button type="button" className="ezw-knopf" onClick={() => werk.abbestellen()}>Abbestellen</button>
        </div>
      )}
      {offen && stufe.epoche >= FALTEN_AB && belegt >= grenze * ENG_AB && (
        <div className="ezw-ziel" data-testid="echazwerk-eng"><span>Es wird voll: {belegt} von {grenze} Quellen und Werkstätten. Falte eine Kette („Mehr“, dann „Falten“), dann ist wieder Platz.</span></div>
      )}
      <div className="ezw-balken" role="progressbar" aria-label={`Ziel der Stufe: ${zielText(stufe.epoche)} ${haeuser ? `für jedes von ${haeuser} Häusern` : 'je Minute'}${noetig ? ` und ${noetig} Zunftaufträge` : ''}`} aria-valuemin={0} aria-valuemax={soll} aria-valuenow={Math.round(jetzt * 10) / 10}>
        <i style={{ width: `${(jetzt / soll) * 100}%` }} />
      </div>
      {zuenfte && zunft && createPortal(
        <KnsDialog title="Die Zunftaufträge" onClose={() => setZuenfte(false)} size="l">
          <p className="ezw-platz-satz">
            Such dir {noetig} aus. Liefere so viel in einer Minute ans Ziel, dann gibt es das Siegel, und es bleibt dir. Die Zünfte hier sind eine Sage:
            So erzählt man es, nachgewiesen ist es nicht.
          </p>
          <div className="ezw-wahl">
            {ZUENFTE.map((z, i) => {
              const hat = zunft.siegel.includes(z.key);
              return (
                <button
                  key={z.key} type="button" className="ezw-haus" data-zunft={z.key} data-naechstes={zunft.wahl === z.key || undefined} disabled={hat}
                  aria-pressed={zunft.wahl === z.key}
                  onClick={() => {
                    werk.zunft(z.key);
                    setZuenfte(false);
                  }}
                >
                  <i style={{ background: WARENFARBE[WARE[z.ware]] }} aria-hidden="true" />
                  <b>{z.name}{hat ? ' ✓ Siegel' : ''}</b>
                  <small>{z.satz} {z.soll} {mehrzahl(z.ware)} je Minute{hat ? '.' : `, gerade ${zunft.raten[i]}.`}</small>
                </button>
              );
            })}
          </div>
        </KnsDialog>,
        document.body,
      )}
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

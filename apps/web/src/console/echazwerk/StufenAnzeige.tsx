/* Spielstufen: der nächste Schritt, der Fortschritt zum Ziel, der Bretterstapel und der Erfolgsmoment. */
import { RECIPES, TICKS_PER_SECOND, WARE, WARES, defaultRecipe } from '@brett-und-blatt/fabrik';
import { KnsButton, KnsDialog, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { preis } from '@brett-und-blatt/fabrik-gelaende/echazwerk/bauplan';
import type { StadtStand, StufenStand } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { mehrzahl, zielText, type Auftrag } from './auftrag';
import { EPOCHEN, FAHRT_TAKTE, FALTEN_AB, SAEGE_BRETTER, ZUENFTE, ZUG_LADUNG, epoche, fertigeHaeuser } from './stufe';
import { WARENFARBE } from './haeuser';
import type { Werk } from './werk';
import { ENINGEN, PFULLINGEN, bretterZahl, ortName } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

const ERFOLG = [
  '6 Mutscheln in einer Minute: Deine erste Kette läuft ganz von allein. Pfullingen riecht nach frischem Gebäck!',
  'Mutscheln und Krüge für den Markt: Pfullingen darf jetzt Markt halten. Gut gebaut!',
  'Tuch vom eigenen Webstuhl, das Wasserrad rauscht: Dein Städtchen blüht!',
  'Rotes Tuch und drei Siegel der Zünfte: Aus dem Städtchen ist eine Zunftstadt geworden!',
  '15 Flugblätter in einer Minute: Jetzt erfährt die ganze Stadt, was es Neues gibt!',
  '12 neue Häuser aus deinen Ziegeln und Brettern: Eine ganze Straße steht. So schnell hat hier noch niemand gebaut!',
  '24 Tuch in einer Minute, und die Güterbahn schnauft zwischen Eningen und Pfullingen: Deine Fabrikstadt steht!',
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

/** „Güterbahn: 100 Wolle nach Pfullingen, noch 23 s“ je fahrendem Zug. */
function Fahrten({ werk, stadt }: { werk: Werk; stadt: StadtStand }) {
  // Der Stand kommt zweimal je Sekunde, so zählt die Anzeige mit.
  const jetzt = werk.bildTakt();
  if (stadt.zuege.length === 0) return null;
  return (
    <div className="ezw-ziel ezw-fahrten" data-testid="echazwerk-fahrten">
      {stadt.zuege.map((z) => (
        <span key={`${z.von}-${z.nach}-${z.ab}`}>
          {z.wartet
            ? `Der Zug wartet in ${ortName(z.nach)}: Der Vorrat ist voll, noch ${z.load} ${WARES[z.ware]!.name} im Wagen.`
            : `${z.leer ? `Der Zug fährt leer nach ${ortName(z.nach)}` : `${z.load} ${WARES[z.ware]!.name} unterwegs nach ${ortName(z.nach)}`}, noch ${Math.max(0, Math.ceil((z.an - jetzt) / TICKS_PER_SECOND))} s`}
        </span>
      ))}
    </div>
  );
}

/** Was die Güterbahn vom angesehenen Ort mitnimmt. Je Richtung eine Ware. */
function Gueterbahn({ werk, stufe, onZu }: { werk: Werk; stufe: StufenStand; onZu: () => void }) {
  const stadt = stufe.stadt!;
  const hier = stadt.orte.find((o) => o.ort === stufe.ort)!;
  const andere = stadt.orte.find((o) => o.ort !== stufe.ort)!;
  const dort = ortName(andere.ort);
  const waren = WARES.filter((w) => w.id === hier.ware || hier.bestand[w.id]! > 0
    || hier.typen.some((t) => RECIPES[defaultRecipe(t)]?.outputs.some(([ware]) => ware === w.id)));
  const wahl = (ware: number): void => {
    werk.gueter(ware);
    onZu();
  };
  return (
    <KnsDialog title={`Güterbahn nach ${dort}`} onClose={onZu} size="l">
      <p className="ezw-platz-satz">
        Was soll der Zug von {ortName(hier.ort)} mitnehmen? Er nimmt {ZUG_LADUNG} Stück aus dem Vorrat (dorthin führt eine Bahn in einen Werkhof),
        fährt {FAHRT_TAKTE / TICKS_PER_SECOND} Sekunden und kommt leer zurück.
        {andere.ware >= 0 && ` Von ${dort} hierher fährt: ${WARES[andere.ware]!.name}.`}
      </p>
      <div className="ezw-wahl">
        {waren.map((w) => (
          <button key={w.id} type="button" className="ezw-haus" data-ware={w.key} aria-pressed={hier.ware === w.id} onClick={() => wahl(w.id)}>
            <i style={{ background: WARENFARBE[w.id] }} aria-hidden="true" />
            <b>{w.name}{hier.ware === w.id ? ' ✓' : ''}</b>
            <small>{hier.bestand[w.id]} im Vorrat</small>
          </button>
        ))}
        <button type="button" className="ezw-haus ezw-mehr" data-ware="nichts" aria-pressed={hier.ware < 0} onClick={() => wahl(-1)}>
          <b>Nichts{hier.ware < 0 ? ' ✓' : ''}</b>
        </button>
      </div>
      {waren.length === 0 && <p className="ezw-platz-satz">Hier gibt es noch nichts zu verladen. Baue zuerst eine Quelle.</p>}
    </KnsDialog>
  );
}

export function StufenAnzeige({ werk, stufe, auftrag, belegt, grenze }: { werk: Werk; stufe: StufenStand; auftrag: Auftrag; belegt: number; grenze: number }) {
  const [erfolg, setErfolg] = useState(false);
  const [zuenfte, setZuenfte] = useState(false);
  const [bahn, setBahn] = useState(false);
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
  const { ziele, name, zuenfte: noetig = 0, haeuser = 0, fracht = 0 } = epoche(stufe.epoche);
  const { stadt } = stufe;
  const gebracht = stufe.geschafft ? fracht : Math.min(stadt?.fracht ?? 0, fracht);
  const dort = stufe.ort === PFULLINGEN ? ENINGEN : PFULLINGEN;
  const naechste = stufe.epoche < EPOCHEN.length ? stufe.epoche + 1 : null;
  // Beim Neuaufbau gilt das Ziel je Haus: Gezeigt wird, was schon fürs nächste da ist.
  const fertig = haeuser ? fertigeHaeuser(stufe.raten) : 0;
  const stand = ziele.map(([, soll], i) => (stufe.geschafft ? soll : Math.min((stufe.raten[i] ?? 0) - fertig * soll, soll)));
  const { zunft } = stufe;
  const siegel = zunft?.siegel.length ?? 0;
  const wahl = ZUENFTE.findIndex((z) => z.key === zunft?.wahl);
  // Mit Zünften zählt jedes Siegel so viel wie das Tuch: je ein Viertel.
  const soll = fracht ? 2 : haeuser || (zunft ? 1 + noetig : ziele.reduce((n, [, m]) => n + m, 0));
  const jetzt = fracht
    ? stand[0]! / ziele[0]![1] + gebracht / fracht
    : haeuser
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
      : `In einer Minute: ${ziele.map(([key, n], i) => `${stand[i]} von ${n} ${mehrzahl(key)}`).join(', ')}${fracht ? `. Mit der Güterbahn: ${gebracht} von ${fracht}` : ''}`;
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
        {stadt && (
          <>
            <button type="button" className="ezw-knopf" data-testid="echazwerk-ort" onClick={() => werk.wechsle(dort)}>Nach {ortName(dort)}</button>
            <button type="button" className="ezw-knopf" data-testid="echazwerk-bahn" aria-haspopup="dialog" onClick={() => setBahn(true)}>Güterbahn</button>
          </>
        )}
        {stufe.epoche >= 2 && (
          <button type="button" className="ezw-knopf" data-testid="echazwerk-saege" onClick={() => werk.saege()}>Bretter sägen (+{SAEGE_BRETTER})</button>
        )}
        {stufe.epoche >= 2 && <span data-testid="echazwerk-bretter">{bretterZahl(stufe.bretter)}</span>}
      </div>
      {offen && stadt && <Fahrten werk={werk} stadt={stadt} />}
      {bahn && stadt && createPortal(<Gueterbahn werk={werk} stufe={stufe} onZu={() => setBahn(false)} />, document.body)}
      {stufe.helfer && stufe.helfer.length > 0 && (
        <div className="ezw-ziel" data-testid="echazwerk-helfer">
          <span>Bauhelfer wartet: {bretterZahl(stufe.helfer.reduce((n, t) => n + preis(t.type, t.fold), 0))} für {stufe.helfer.length === 1 ? 'ein Haus' : `${stufe.helfer.length} Häuser`}.</span>
          <button type="button" className="ezw-knopf" onClick={() => werk.abbestellen()}>Abbestellen</button>
        </div>
      )}
      {offen && stufe.epoche >= FALTEN_AB && belegt >= grenze * ENG_AB && (
        <div className="ezw-ziel" data-testid="echazwerk-eng"><span>Es wird voll: {belegt} von {grenze} Quellen und Werkstätten. Falte eine Kette („Mehr“, dann „Falten“), dann ist wieder Platz.</span></div>
      )}
      <div className="ezw-balken" role="progressbar" aria-label={`Ziel der Stufe: ${zielText(stufe.epoche)} ${haeuser ? `für jedes von ${haeuser} Häusern` : 'je Minute'}${fracht ? ` und ${fracht} Waren mit der Güterbahn` : ''}${noetig ? ` und ${noetig} Zunftaufträge` : ''}`} aria-valuemin={0} aria-valuemax={soll} aria-valuenow={Math.round(jetzt * 10) / 10}>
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

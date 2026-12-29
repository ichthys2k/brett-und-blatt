/** Ein Auftrag der Leute als kleine Karte am Rand und als Fenster. */
import { needText, progressText, type Mark } from '@brett-und-blatt/anliegen';
import { giverSpot, goodsLeft, needsText, waresOf, type Deed, type DigWork } from '@brett-und-blatt/graben';
import { KnsActionRow, KnsButton, KnsDialog, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import type { WegZiel } from '../wegweiser';
import { useChanges, type AnliegenLage } from './useAnliegen';

type Portrait = ((name: string) => string | undefined) | undefined;

const Bild = ({ name, portrait, size }: { name: string; portrait: Portrait; size: number }) => {
  const src = portrait?.(name);
  return src ? <img src={src} alt="" width={size} height={size} /> : null;
};

/** Wer hier fragt und was als Nächstes fehlt; Antippen öffnet das Fenster. */
export function AnliegenKarte({ lage: { site: { job }, state }, portrait, onOpen }: { lage: AnliegenLage; portrait: Portrait; onOpen: () => void }) {
  const next = state.needs.find((n) => !n.done);
  const text = next ? `${needText(next.need)}: ${progressText(next)}` : 'Alles stimmt! Sag Bescheid.';
  return (
    <button type="button" className="mutschelbach-mats" data-anliegen={job.id} aria-label={`${job.giver}: ${job.title}. ${text} Ansehen`} onClick={onOpen}>
      <Bild name={job.giver} portrait={portrait} size={44} />
      <span>{next ? text : <strong>{text}</strong>}</span>
    </button>
  );
}

/** Was die bunten Zeichen am Platz bedeuten; nur die, die gerade dort stehen. */
const LEGEND: Readonly<Record<Mark['fix'], string>> = { lower: 'Orange Spitze nach unten: hier graben', raise: 'Blaue Spitze nach oben: hier aufschütten', cover: 'Gelbe Scheibe: hier bedecken', plant: 'Grüner Kegel: hier pflanzen' };

export function AnliegenFenster({ work, id, portrait, hier, onMake, onWeg, onClose }: {
  work: DigWork;
  id: string;
  portrait: Portrait;
  /** Man steht am Platz; nur dort gibt man etwas ab. */
  hier: boolean;
  onMake: (make: (work: DigWork) => Deed | null) => void;
  onWeg: (ziel: WegZiel) => void;
  onClose: () => void;
}) {
  useChanges(work);
  const [tipps, setTipps] = useState(0);
  const site = work.jobSites.find(({ job }) => job.id === id);
  if (!site) return null;
  const { job } = site;
  const record = work.jobRecord(id);
  const state = work.checkSite(site);
  const left = goodsLeft(job, record);
  const dabei = left.map((n) => ({ ...n, count: Math.min(n.count, waresOf(work.bag, n.key)) })).filter(({ count }) => count > 0);
  const marks = [...new Set(state.needs.flatMap((n) => n.marks.map(({ fix }) => fix)))];
  const fertig = record?.done === true;
  const weg = () => onWeg({ id: `auftrag-${id}`, name: job.giver, ...giverSpot(site), zeichen: 'herz', farbe: '#c9562c' });
  return (
    <KnsDialog
      title={job.title}
      onClose={onClose}
      actions={
        <>
          {hier && !fertig && state.done && <KnsButton variant="primary" onClick={() => onMake((w) => w.finish(site))}>Fertig!</KnsButton>}
          {!hier && !fertig && <KnsButton variant="primary" onClick={weg}>Weg zeigen</KnsButton>}
          <KnsButton onClick={onClose}>{fertig ? 'Gern geschehen!' : 'Zurück'}</KnsButton>
        </>
      }
    >
      <div data-anliegen-fenster={id}>
        <div className="mutschelbach-anliegen-satz">
          <Bild name={job.giver} portrait={portrait} size={72} />
          <p><strong>{job.giver}</strong><br />{fertig ? job.done : job.task}</p>
        </div>
        {!fertig && (
          <KnsSection title="Was zu tun ist">
            {state.needs.map((n, k) =>
              n.need.kind === 'goods' && !n.done ? (
                <KnsActionRow
                  key={k} label={`${needText(n.need)} (${progressText(n)})`}
                  hint={dabei.length > 0 ? `Du hast dabei: ${needsText(dabei)}.${hier ? ' Abgegebenes wird verbaut.' : ''}` : `Es fehlen noch: ${needsText(left)}.`}
                  action="Abgeben" variant={hier && dabei.length > 0 ? 'primary' : 'secondary'} disabled={!hier || dabei.length === 0} onAction={() => onMake((w) => w.bring(site))}
                />
              ) : (
                <KnsInfoRow key={k} label={needText(n.need)} value={progressText(n)} />
              ),
            )}
          </KnsSection>
        )}
        {!fertig && (
          <KnsSection title="Tipps">
            {job.hints.slice(0, tipps).map((hint) => <p key={hint} className="mutschelbach-anliegen-tipp">{hint}</p>)}
            {tipps < job.hints.length && <KnsActionRow label={tipps === 0 ? 'Du kommst nicht weiter?' : 'Noch ein Tipp?'} action="Tipp zeigen" onAction={() => setTipps(tipps + 1)} />}
            {marks.length > 0 && <p className="mutschelbach-anliegen-tipp">{marks.map((fix) => LEGEND[fix]).join('. ')}.</p>}
          </KnsSection>
        )}
      </div>
    </KnsDialog>
  );
}

/** Ein Auftrag der Leute als kleine Karte am Rand und als Fenster. */
import { GeberStage } from '@brett-und-blatt/figur3d';
import { geberVon, gesteZu } from '@brett-und-blatt/figur3d/geber';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { flowGuide, flowText, needLine, needText, plotOf, progressText, stepLabel, type Mark, type Need } from '@brett-und-blatt/anliegen';
import type { DigBinding } from '../graben';
import { giverSpot, goodsHint, goodsLeft, needsText, waresOf, type Deed, type Depot, type DigWork, type JobSite } from '@brett-und-blatt/graben';
import { KnsActionRow, KnsButton, KnsDialog, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import type { WegZiel } from '../wegweiser';
import { useChanges, type AnliegenLage } from './useAnliegen';

type Portrait = ((name: string) => string | undefined) | undefined;

const Bild = ({ name, portrait, size }: { name: string; portrait: Portrait; size: number }) => {
  const src = portrait?.(name);
  return src ? <img src={src} alt="" width={size} height={size} /> : null;
};

/** Wer fragt, lebendig neben dem Satz: macht dazu eine Geste und bewegt so lange das Maul, wie man zum Lesen braucht. */
function Sprecher({ name, text, portrait }: { name: string; text: string; portrait: Portrait }) {
  const [redet, setRedet] = useState(true);
  const [webgl] = useState(canUseWebGL);
  useEffect(() => {
    setRedet(true);
    const timer = window.setTimeout(() => setRedet(false), Math.min(7000, text.length * 55));
    return () => window.clearTimeout(timer);
  }, [text]);
  const geber = geberVon(name);
  if (!geber || !webgl) return <Bild name={name} portrait={portrait} size={72} />;
  return <GeberStage geber={geber} label={name} geste={gesteZu(text)} talking={redet} className="mutschelbach-anliegen-figur" />;
}

/** Der nächste Schritt an der Rinne. */
function rinnenRat(work: DigWork, site: JobSite, need: Need): string | null {
  if (need.kind !== 'flow') return null;
  const { stop } = flowGuide(need, plotOf(site.job, site.at, work.sceneOf(site)));
  return stop && flowText(stop);
}

/** Wer hier fragt und was als Nächstes fehlt; Antippen öffnet das Fenster. */
export function AnliegenKarte({ lage: { site, state }, work, depot, portrait, onOpen }: { lage: AnliegenLage; work: DigWork; depot?: Depot | undefined; portrait: Portrait; onOpen: () => void }) {
  const { job } = site;
  useChanges(work);
  const next = state.needs.find((n) => !n.done);
  const text = next ? stepLabel(job, next.need) + needLine(next) : 'Alles stimmt! Sag Bescheid.';
  const rat = next?.need.kind === 'goods' ? goodsHint(job, work.jobRecord(job.id), work.bag, depot) : next ? rinnenRat(work, site, next.need) : null;
  return (
    <button type="button" className="mutschelbach-mats" data-anliegen={job.id} aria-label={`${job.giver}: ${job.title}. ${text}. ${rat ?? ''} Ansehen`} onClick={onOpen}>
      <Bild name={job.giver} portrait={portrait} size={44} />
      <span>{next ? text : <strong>{text}</strong>}{rat && <><br /><small>{rat}</small></>}</span>
    </button>
  );
}

/** Was die bunten Zeichen am Platz bedeuten; nur die, die gerade dort stehen. */
const LEGEND: Readonly<Record<Mark['fix'], string>> = { lower: 'Orange Spitze nach unten: hier graben', raise: 'Blaue Spitze nach oben: hier aufschütten', cover: 'Gelbe Scheibe: hier bedecken', plant: 'Grüner Kegel: hier pflanzen' };

export function AnliegenFenster({ work, depot, voice, id, portrait, hier, onMake, onWeg, onClose }: {
  work: DigWork;
  depot?: Depot | undefined;
  voice?: DigBinding['voice'];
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
  // Was gerade dasteht, wird gesprochen: der Auftrag oder der Dank, dazu jeder aufgedeckte Tipp.
  const gesagt = site ? (work.jobRecord(id)?.done ? [site.job.done] : [site.job.task, ...site.job.hints.slice(0, tipps)]) : [];
  const show = voice?.show;
  const giver = site?.job.giver;
  useEffect(() => {
    if (giver) show?.(gesagt.map((text) => ({ speaker: giver, text })));
  }, [show, giver, gesagt.join('\n')]);
  useEffect(() => () => show?.([]), [show]);
  if (!site) return null;
  const { job } = site;
  const record = work.jobRecord(id);
  const state = work.checkSite(site);
  const left = goodsLeft(job, record);
  const dabei = left.map((n) => ({ ...n, count: Math.min(n.count, waresOf(work.bag, n.key)) })).filter(({ count }) => count > 0);
  const lager = left.map((n) => ({ ...n, count: Math.min(n.count, depot?.count(n.key) ?? 0) })).filter(({ count }) => count > 0);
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
          {voice?.repeat && <KnsButton onClick={voice.repeat}>Vorlesen</KnsButton>}
          <KnsButton onClick={onClose}>{fertig ? 'Gern geschehen!' : 'Zurück'}</KnsButton>
        </>
      }
    >
      <div data-anliegen-fenster={id}>
        <div className="mutschelbach-anliegen-satz">
          <Sprecher name={job.giver} text={fertig ? job.done : job.task} portrait={portrait} />
          <p><strong>{job.giver}</strong><br />{fertig ? job.done : job.task}</p>
        </div>
        {!fertig && (
          <KnsSection title="Was zu tun ist">
            {state.needs.map((n, k) =>
              n.need.kind === 'goods' && !n.done ? (
                <KnsActionRow
                  key={k} label={stepLabel(job, n.need) + needLine(n)}
                  hint={dabei.length > 0 || lager.length > 0 ? [dabei.length > 0 ? `Du hast dabei: ${needsText(dabei)}.` : '', lager.length > 0 ? `Im Fabriklager: ${needsText(lager)}.` : '', hier ? 'Abgegebenes wird verbaut.' : ''].filter(Boolean).join(' ') : `Es fehlen noch: ${needsText(left)}. ${goodsHint(job, record, work.bag) ?? ''}`}
                  action="Abgeben" variant={hier && (dabei.length > 0 || lager.length > 0) ? 'primary' : 'secondary'} disabled={!hier || (dabei.length === 0 && lager.length === 0)} onAction={() => onMake((w) => w.bring(site, depot))}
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

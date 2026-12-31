/*
 * „Vorrat“ im Baumodus (#2577): immer da, ohne erst ein Haus zu wählen. Zeigt je Bauplatz Baulager, Beutel, Lager und was im
 * Boden liegt. Am Rechner und am Tablet offen, auf schmalen oder flachen Bildschirmen zugeklappt mit den Summen auf dem Knopf.
 * Was die Fabrik fördert und verbraucht, wird höchstens einmal je Sekunde nachgesehen.
 * Daneben (`TopSigns`) die Meldungszeile und die kurzen Plaketten für Stand, Siedlung und Großprojekt.
 */
import { WARE, WARES, type Site } from '@brett-und-blatt/fabrik';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { progressOf } from '@brett-und-blatt/fabrik-gelaende/projects';
import { settlementOf } from '@brett-und-blatt/fabrik-gelaende/settlement';
import type { Price, Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { supplyOf, usable } from '@brett-und-blatt/fabrik-gelaende/supply';
import { useEffect, useState, type ReactNode } from 'react';
import { num } from '../abbauProbe/measure';
import { Sticker, isArt, type ArtName } from './sticker';
import { villageAt } from './village';

/** Ab hier ist Platz, die Übersicht offen zu zeigen. */
const ROOMY = '(min-width: 900px) and (min-height: 600px)';

function Chip({ ware, children }: { ware: number; children: ReactNode }) {
  const { key } = WARES[ware]!;
  return (
    <li className="hfa-chip">
      {isArt(key) && <Sticker art={key} size={22} />}
      <span>{children}</span>
    </li>
  );
}

const Goods = ({ list }: { list: Price }) => (
  <ul>{list.map(([ware, n]) => <Chip key={ware} ware={ware}>{num(n)} {WARES[ware]!.name}</Chip>)}</ul>
);

/** Was bis zum nächsten Ziel noch fehlt, als Zahl; „✓“, wenn nichts fehlt. */
const still = (needs: readonly { have: number; want: number }[]): string => {
  const open = needs.reduce((sum, n) => sum + Math.max(0, n.want - n.have), 0);
  return open > 0 ? num(open) : '✓';
};

/** Bild und Zeichen; den ganzen Satz liest die Sprachausgabe, ein Tipp zeigt ihn. */
function Plaque({ art, mark, text, testid, area, open, taste, onPress }: {
  /** Buchstabe auf der Tastatur. */
  taste: string; art: ArtName; mark: string; text: string; testid: string; area?: number; open?: boolean; onPress: () => void;
}) {
  return (
    <button type="button" className="hfa-plakette" data-testid={testid} data-taste={taste} data-platz={area} data-warnt={mark === '!' ? '' : undefined} aria-expanded={open} onClick={onPress}>
      <Sticker art={art} size={26} />
      {mark !== '' && <b aria-hidden="true">{mark}</b>}
      <span className="sr-only">{text}</span>
    </button>
  );
}

export function TopSigns({ message, info, hill, area, stand, trouble, settlement, project, onSettlement, onProject }: {
  message: string; hill: Hill; area: number;
  /** Knopf „Info“ in der Meldung, zum angetippten Haus. */
  info?: ReactNode;
  stand: string;
  /** Bild zu dem, was gerade hakt, sonst `null`. */
  trouble: ArtName | null;
  settlement: string;
  /** `null`, wo es keine Großprojekte gibt. */
  project: string | null;
  onSettlement: () => void; onProject: () => void;
}) {
  /** Der Stand steht in der Meldungszeile, bis dort etwas Neues anliegt. */
  const [told, setTold] = useState(false);
  useEffect(() => setTold(false), [message, area]);
  const line = told ? stand : message;
  return (
    <>
      {line !== '' && (
        <div className="ezw-schild hfa-meldung">
          <span role="status">{line}</span>
          {!told && info}
        </div>
      )}
      <Plaque art={trouble ?? 'bahn'} mark={trouble ? '!' : '✓'} text={stand} testid="hill-stand" taste="U" area={area} open={told} onPress={() => setTold(!told)} />
      <Plaque art="siedlung" mark={villageAt(hill) ? still(settlementOf(hill.site.delivered).needs) : ''} text={settlement} testid="hill-siedlung" taste="J" onPress={onSettlement} />
      {project !== null && (
        <Plaque art="aufzug" mark={hill.project ? (progressOf(hill.project, hill.site.delivered).byHand ? '!' : still(progressOf(hill.project, hill.site.delivered).needs)) : ''} text={project} testid="hill-projekt" taste="K" onPress={onProject} />
      )}
    </>
  );
}

export function SupplyPanel({ hill, purse, near }: { hill: Hill; purse: Purse | null; near: readonly Site[] }) {
  const [open, setOpen] = useState(() => matchMedia(ROOMY).matches);
  const [, setSeen] = useState('');
  useEffect(() => {
    const timer = window.setInterval(() => setSeen(JSON.stringify(supplyOf(hill, purse, near))), 1000);
    return () => window.clearInterval(timer);
  }, [hill, purse, near]);
  const supply = supplyOf(hill, purse, near);
  const all = usable(supply);
  return (
    <section className="hfa-vorrat" data-testid="hill-vorrat" data-offen={open ? '' : undefined} aria-label={`Vorrat auf dem Platz ${hill.area.name}`}>
      <button type="button" data-knopf="vorrat" data-taste="L" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Sticker art="stack-yard" size={28} />
        <b>Vorrat</b>
        {!open && (
          <span className="hfa-summen">
            {all.length === 0 ? 'Baulager leer' : all.slice(0, 3).map(([ware, n]) => {
              const { key, name } = WARES[ware]!;
              return <span key={ware} className="hfa-ware" title={name}>{isArt(key) && <Sticker art={key} size={20} />}{num(n)}<span className="sr-only"> {name}</span></span>;
            })}
            {all.length > 3 && ' …'}
          </span>
        )}
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <dl data-scroll-container="">
          <dt>{supply.own ? 'Dein Baulager' : 'Baulager'}</dt>
          <dd>
            {supply.yard.length > 0 ? <Goods list={supply.yard} /> : (
              <p>
                <b>leer.</b>{' '}
                {supply.free ? 'Bauen kostet hier nichts.' : 'Fülle es bei „Haus“ mit „Beutel abladen“, auch Abreißen gibt Material zurück.'}
              </p>
            )}
          </dd>
          {supply.bag.length > 0 && (
            <>
              <dt>Dein Beutel</dt>
              <dd><Goods list={supply.bag} /></dd>
            </>
          )}
          <dt>{supply.own ? 'Deine Lager' : 'Lager'}</dt>
          <dd>{supply.stored.length > 0 ? <Goods list={supply.stored} /> : <p>{supply.stores === 0 ? 'noch keines gebaut' : 'leer'}</p>}</dd>
          {supply.near.length > 0 && (
            <>
              <dt>{supply.own ? 'Deins in der Nachbarschaft' : 'In der Nachbarschaft'}</dt>
              <dd><Goods list={supply.near} /></dd>
            </>
          )}
          <dt>Im Boden</dt>
          <dd>
            {supply.ground.length === 0 && !supply.water ? <p>kein Vorkommen</p> : (
              <ul>
                {supply.ground.map(({ ware, amount, grows }) => (
                  <Chip key={ware} ware={ware}>
                    {WARES[ware]!.name}: {amount === null ? 'ohne Ende' : num(amount)}{grows && ', wächst nach'}
                  </Chip>
                ))}
                {supply.water && <Chip ware={WARE.water}>{supply.water === 'spring' ? 'Wasser: Quelle' : 'Wasser am Ufer'}</Chip>}
              </ul>
            )}
          </dd>
        </dl>
      )}
    </section>
  );
}

/* Werkzeuge der Bauansicht: Leiste, Häuserauswahl und die Handlungen aus `bedienung.ts`. */
import { BUILDING, BUILDINGS, RECIPES, WARES, defaultRecipe } from '@brett-und-blatt/fabrik';
import { KnsDialog, topModal, useInputSource } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { hausName, type Bauer, type Werkzeug } from './bauer';
import { TASTEN, type Handlung } from './bedienung';
import { useSteuerung, type KameraGriff } from './steuerung';
import type { Gebaut } from './auftrag';
import type { Werk } from './werk';
import { WARENFARBE } from './haeuser';
import { bretterZahl, wasEsTut } from './zug';

type Art = Werkzeug['art'];
const LEISTE: readonly { art: Art; name: string; bild: string }[] = [
  { art: 'schauen', name: 'Schauen', bild: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5' },
  { art: 'bahn', name: 'Bahn', bild: 'M3 8h18M3 16h18M9 9.5 12 12l-3 2.5M14 9.5 17 12l-3 2.5' },
  { art: 'haus', name: 'Häuser', bild: 'M4 20V11l8-7 8 7v9ZM10 20v-5h4v5' },
  { art: 'drehen', name: 'Drehen', bild: 'M19 12a7 7 0 1 1-2.5-5.4M17 2.5v4.6h-4.6' },
  { art: 'abreissen', name: 'Abreißen', bild: 'M5 5l14 14M19 5 5 19' },
];

/** Werkzeuge hinter „Mehr“; die Tasten K, F und B gehen weiter direkt. */
const SELTEN = [
  { art: 'kopieren', name: 'Bauplan kopieren', satz: 'Rahmen ziehen und dasselbe noch einmal bauen.' },
  { art: 'falten', name: 'Falten', satz: 'Mehrere Werkstätten werden ein Haus.' },
  { art: 'schnell', name: 'Schnelle Bahn', satz: 'Eine Bahn trägt doppelt so viel.' },
] as const;

/** In der ersten Stufe steht „Tragen“ an der Stelle von „Drehen“. */
const LEISTE_STUFE: typeof LEISTE = [
  LEISTE[0]!,
  { art: 'tragen', name: 'Tragen', bild: 'M7 9V6h10v3M4 9h16l-1.5 11h-13ZM9 13h6' },
  LEISTE[1]!,
  LEISTE[2]!,
  LEISTE[4]!,
];

/** Ab Stufe 2 kommt der Esel dazu. */
const LEISTE_ESEL: typeof LEISTE = [...LEISTE_STUFE, { art: 'esel', name: 'Esel', bild: 'M7 20v-6h9v6M16 14l2-6 3 1-1 3M18 8l-1-4M20 8l1-4M7 14l-3 3' }];

const GRUPPEN: readonly { name: string; passt: (type: number) => boolean }[] = [
  { name: 'Quellen', passt: (t) => BUILDINGS[t]!.kind === 'machine' && RECIPES[defaultRecipe(t)]!.inputs.length === 0 },
  { name: 'Werkstätten', passt: (t) => BUILDINGS[t]!.kind === 'machine' && RECIPES[defaultRecipe(t)]!.inputs.length > 0 },
  { name: 'Bahnteile, Lager und Ziel', passt: (t) => BUILDINGS[t]!.kind !== 'machine' },
];
/** Waren der freien Fabrik: alles, was ein Haus ohne Gelände herstellt. */
const FREIE_WAREN = WARES.filter((w) => RECIPES.some((r) => !BUILDINGS[r.building]!.terrain && r.outputs.some(([ware]) => ware === w.id)));

/** Bei diesen Häusern fragt die Auswahl nach einer Ware. */
const WARE_FRAGE: Partial<Record<string, string>> = { sorter: 'Welche Ware fährt geradeaus?', yard: 'Welche Ware soll der Werkhof ausgeben?' };

/** Führt aus, was Tasten und Controller wollen. */
export type Tue = (h: Handlung) => void;

export function useTue(bauer: Bauer, werk: Werk, zoome: (faktor: number) => void, waehle: (art: Art) => void, leiste = LEISTE): Tue {
  return useCallback((h) => {
    const mit = (art: 'drehen' | 'abreissen'): void => {
      if (bauer.zeiger === null) return;
      const vorher = bauer.werkzeug;
      bauer.nimm({ art });
      const grund = bauer.tippe(bauer.zeiger) ? null : bauer.text;
      bauer.nimm(vorher);
      if (grund) bauer.melde(grund);
    };
    switch (h.art) {
      case 'schritt':
      case 'benutzen':
        // Braucht den Zeiger und die Blickrichtung, siehe `steuerung.ts`.
        return;
      case 'abbrechen':
        if (!bauer.verwirf()) bauer.nimm({ art: 'schauen' });
        return;
      case 'drehen':
      case 'abreissen':
        return mit(h.art);
      case 'zurueck':
        bauer.verwirf();
        return werk.zurueck();
      case 'vor':
        bauer.verwirf();
        return werk.vor();
      case 'zoom':
        return zoome(h.faktor);
      case 'kopieren':
      case 'falten':
      case 'schnell':
        return waehle(h.art);
      case 'werkzeug':
        return waehle(leiste[h.nummer]!.art);
    }
  }, [bauer, werk, zoome, waehle, leiste]);
}

function useTasten(tue: Tue): void {
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      if (topModal() || e.altKey) return;
      const t = TASTEN.find((x) => x.taste.toLowerCase() === e.key.toLowerCase() && Boolean(x.strg) === (e.ctrlKey || e.metaKey));
      if (!t) return;
      e.preventDefault();
      tue(t.handlung);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [tue]);
}

export interface BauleisteProps {
  bauer: Bauer;
  werk: Werk;
  griff: RefObject<KameraGriff | null>;
  /** Spielstufen: eigene Werkzeuge und nur diese Häuser, `naechstes` ist hervorgehoben. */
  stufe?: { bauten: readonly number[]; ankommend?: readonly number[]; naechstes: number | null; esel: boolean; bauplaene: boolean; falten: boolean; neu: () => void };
  children?: ReactNode;
}

export function Bauleiste({ bauer, werk, griff, stufe, children }: BauleisteProps) {
  useSyncExternalStore(bauer.abonniere, () => bauer.stand);
  const stand = useSyncExternalStore(werk.abonniere, () => werk.stand);
  const { puls } = stand;
  const [wahl, setWahl] = useState(false);
  const [mehr, setMehr] = useState(false);
  const { werkzeug, entwurf, zieht } = bauer;

  const waehle = useCallback((art: Art): void => {
    // Nach der Wahl geht es auf dem Feld weiter, auch für Controller und Tastatur.
    (document.activeElement as HTMLElement | null)?.blur();
    if (art === 'haus') {
      bauer.verwirf();
      setWahl(true);
    } else bauer.nimm({ art });
  }, [bauer]);
  const zoome = useCallback((faktor: number) => griff.current?.zoome(faktor), [griff]);
  const leiste = stufe ? (stufe.esel ? LEISTE_ESEL : LEISTE_STUFE) : LEISTE;
  const bauplaene = stufe?.bauplaene ?? true;
  const falten = stufe?.falten ?? true;
  const fuehre = useTue(bauer, werk, zoome, waehle, leiste);
  const tue = useCallback<Tue>((h) => ((h.art === 'kopieren' && !bauplaene) || ((h.art === 'falten' || h.art === 'schnell') && !falten) ? undefined : fuehre(h)), [fuehre, bauplaene, falten]);
  const kosten = bauer.planKosten();
  /** Mit Bahn oder Häuser in der Hand baut ein Finger; schieben geht nur mit zweien. */
  const { inputSource } = useInputSource();
  const beruehrt = window.matchMedia('(pointer: coarse)').matches && inputSource === 'pointer';
  const zweiFingerTipp = beruehrt && !bauer.zweiFinger && (werkzeug.art === 'bahn' || werkzeug.art === 'haus');
  /** Was selten gebraucht wird, steht unter „Mehr“. */
  const selten = SELTEN.filter((s) => (s.art === 'kopieren' ? bauplaene : falten));
  const inDerHand = selten.find((s) => s.art === werkzeug.art);
  useTasten(tue);
  useSteuerung(bauer, tue, griff);

  return (
    <div className="ezw-unten">
      {zweiFingerTipp && <p className="ezw-tipp" data-testid="echazwerk-zweifinger">Karte schieben: mit zwei Fingern</p>}
      {entwurf && entwurf.length > 1 && !zieht && (
        <div className="ezw-reihe">
          <button type="button" className="ezw-knopf" data-haupt="" disabled={bauer.vorschau.bahn.length === 0} onClick={() => bauer.baueEntwurf()}>Bauen</button>
          <button type="button" className="ezw-knopf" onClick={() => bauer.verwirf()}>Verwerfen</button>
        </div>
      )}
      {kosten ? (
        <div className="ezw-reihe">
          <button type="button" className="ezw-knopf" data-haupt="" data-bauen="" disabled={!kosten.geht} onClick={() => bauer.baueBauplan()}>
            Bauen{kosten.bretter ? ` (${bretterZahl(kosten.bretter)})` : ''}
          </button>
          <button type="button" className="ezw-knopf" onClick={() => bauer.nimm({ art: 'schauen' })}>Verwerfen</button>
        </div>
      ) : werkzeug.art === 'kopieren' && bauer.muster && (
        <div className="ezw-reihe">
          <button type="button" className="ezw-knopf" onClick={() => bauer.nochmal()}>Letzten Plan setzen</button>
        </div>
      )}
      <div className="ezw-reihe" role="group" aria-label="Werkzeuge">
        {leiste.map(({ art, name, bild }) => (
          <button key={art} type="button" className="ezw-knopf ezw-werkzeug" aria-pressed={werkzeug.art === art} data-werkzeug={art} onClick={() => waehle(art)}>
            <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true"><path d={bild} /></svg>
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="ezw-reihe ezw-reihe-umbruch">
        <button type="button" className="ezw-knopf" disabled={!puls?.zurueck} onClick={() => tue({ art: 'zurueck' })}>Zurück</button>
        <button type="button" className="ezw-knopf" disabled={!puls?.vor} onClick={() => tue({ art: 'vor' })}>Vor</button>
        {(selten.length > 0 || stufe) && (
          <button type="button" className="ezw-knopf" data-testid="echazwerk-mehr" aria-haspopup="dialog" aria-pressed={Boolean(inDerHand)}
            onClick={(e) => {
              // Nach der Wahl geht es auf dem Feld weiter, nicht wieder auf diesem Knopf.
              e.currentTarget.blur();
              setMehr(true);
            }}
          >
            {inDerHand?.name ?? 'Mehr'} …
          </button>
        )}
        {children}
      </div>
      {mehr && createPortal(
        <KnsDialog title="Mehr" onClose={() => setMehr(false)}>
          <div className="ezw-wahl">
            {selten.map(({ art, name, satz }) => (
              <button
                key={art} type="button" className="ezw-haus ezw-mehr" data-testid={`echazwerk-${art === 'kopieren' ? 'bauplan' : art}`} aria-pressed={werkzeug.art === art}
                onClick={() => {
                  setMehr(false);
                  waehle(art);
                }}
              >
                <b>{name}</b>
                <small>{satz}</small>
              </button>
            ))}
            {stufe && (
              <button
                type="button" className="ezw-haus ezw-mehr"
                onClick={() => {
                  setMehr(false);
                  stufe.neu();
                }}
              >
                <b>Neu anfangen</b>
                <small>Räumt alle Häuser und Bahnen ab. Es wird vorher gefragt.</small>
              </button>
            )}
          </div>
        </KnsDialog>,
        document.body,
      )}
      {wahl && createPortal(
        <Haeuserwahl
          stufe={stufe}
          stehen={stand.bau?.gebaeude ?? []}
          onZu={() => setWahl(false)}
          onWahl={(type, ware) => {
            bauer.nimm({ art: 'haus', type, ware });
            setWahl(false);
          }}
        />,
        document.body,
      )}
    </div>
  );
}

function Haeuserwahl({ stufe, stehen, onWahl, onZu }: { stufe?: BauleisteProps['stufe']; stehen: readonly Gebaut[]; onWahl: (type: number, ware: number) => void; onZu: () => void }) {
  const [type, setType] = useState<number | null>(null);
  const frage = type === null ? undefined : WARE_FRAGE[BUILDINGS[type]!.kind];
  // In den Spielstufen nur Waren, die man dort schon herstellen kann.
  const moeglich = stufe ? WARES.filter((w) => stufe.bauten.some((t) => RECIPES[defaultRecipe(t)]?.outputs.some(([ware]) => ware === w.id))) : FREIE_WAREN;
  // Zuerst nur, was die stehenden Häuser herstellen: Mehr kann gerade auf keiner Bahn fahren.
  const [alle, setAlle] = useState(false);
  const da = new Set(stehen.flatMap((b) => (b.fold ? b.fold.buildings.map((t) => t.type) : [b.type])).flatMap((t) => RECIPES[defaultRecipe(t)]?.outputs.map(([ware]) => ware) ?? []));
  // Was die Güterbahn bringt, kann ein Werkhof hier ausgeben, auch ohne Haus dafür.
  for (const ware of stufe?.ankommend ?? []) da.add(ware);
  const hier = moeglich.filter((w) => da.has(w.id));
  const fracht = stufe?.ankommend !== undefined && type !== null && BUILDINGS[type]!.kind === 'yard';
  const waren = alle || hier.length === 0 ? moeglich : hier;
  if (type !== null && frage) {
    return (
      <KnsDialog key="ware" title={frage} onClose={onZu}>
        <div className="ezw-wahl">
          {waren.map((w) => (
            <button key={w.id} type="button" className="ezw-haus" onClick={() => onWahl(type, w.id)}>
              <i style={{ background: WARENFARBE[w.id] }} aria-hidden="true" />
              <b>{w.name}</b>
            </button>
          ))}
          {fracht && (
            <button type="button" className="ezw-haus ezw-mehr" data-testid="echazwerk-nur-annehmen" onClick={() => onWahl(type, -1)}>
              <b>Nur annehmen</b>
            </button>
          )}
          {waren.length < moeglich.length && (
            <button type="button" className="ezw-haus ezw-mehr" onClick={() => setAlle(true)}>
              <b>Alle Waren …</b>
            </button>
          )}
        </div>
      </KnsDialog>
    );
  }
  const haus = (type: number) => {
    const b = BUILDINGS[type]!;
    const naechstes = stufe?.naechstes === type;
    return (
      <button key={b.id} type="button" className="ezw-haus" data-naechstes={naechstes || undefined} data-bub-autofocus={naechstes ? "" : undefined} onClick={() => (WARE_FRAGE[b.kind] && (!stufe || b.kind === 'sorter' || (b.kind === 'yard' && stufe.ankommend !== undefined)) ? setType(b.id) : onWahl(b.id, -1))}>
        <i style={{ background: WARENFARBE[RECIPES[defaultRecipe(b.id)]?.outputs[0]?.[0] ?? -1] ?? '#8b5e34' }} aria-hidden="true" />
        <b>{b.name}{naechstes ? ' – jetzt dran' : ''}</b>
        <small>{wasEsTut(b.id)}{stufe?.esel && b.cost.length > 0 ? ` · kostet ${b.cost.reduce((n, [, m]) => n + m, 0)} Bretter` : ''}</small>
      </button>
    );
  };
  return (
    <KnsDialog key="haus" title="Was möchtest du bauen?" onClose={onZu} size="l">
      {stufe && stufe.bauten.length <= 16
        ? <div className="ezw-wahl">{stufe.bauten.map(haus)}</div>
        : GRUPPEN.map((g) => (
          <section key={g.name}>
            <h3 className="ezw-gruppe">{g.name}</h3>
            <div className="ezw-wahl">{(stufe?.bauten ?? BUILDINGS.filter((b) => !b.terrain).map((b) => b.id).filter((t) => t !== BUILDING.folded && t !== BUILDING['hill-pasture'])).filter(g.passt).map(haus)}</div>
          </section>
        ))}
    </KnsDialog>
  );
}

/** Name des Werkzeugs für die Statuszeile. */
export const werkzeugName = (w: Werkzeug): string => (w.art === 'haus' ? hausName(w) : w.art === 'kopieren' ? 'Bauplan kopieren' : w.art === 'falten' ? 'Falten' : w.art === 'schnell' ? 'Schnelle Bahn' : [...LEISTE, ...LEISTE_ESEL].find((l) => l.art === w.art)!.name);

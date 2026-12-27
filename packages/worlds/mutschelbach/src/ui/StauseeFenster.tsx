/*
 * Anzeigen am Stausee: die Wahl vor der Runde (allein gegen Bots oder zusammen in einem privaten Raum), während der Runde
 * Pegel, Warnung und Fragetafel (`Controls` aus Turmbau) und das Ergebnis.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Controls } from '@brett-und-blatt/game-tower-climb/ui';
import { FLOOR, LAKE_CREST, TOWER_LEARN_MIN, stillClimbing, type TowerState } from '@brett-und-blatt/game-tower-climb';
import { KnsButton, KnsDialog, LearnPicker } from '@brett-und-blatt/ui';
import { SEE_PLAETZE, STOCK_H } from '../stausee/platz';
import { seeSitzung, type SeeSitzung, type SeeWahl } from '../stausee/lauf';
import { TURM_GEMEINSAM_STANDARD, type TurmGemeinsamWahl, type TurmOnline, type TurmRunde, type TurmSitzungLike } from '../turm/gemeinsam';
import { Anklopfende, VR_STUFEN_BOT, VR_THEMEN, vrFragen, vrZug } from './TurmFenster';
import { RundenStand } from './RundenStand';
import { useVrTafel } from './useVrTafel';
import { endeTafel, laufTafel, wahlTafel, type VrBruecke, type VrWahlGruppe } from '../vrTurm';
import { seeFarbe } from './Stausee';

const THEMEN: readonly [SeeWahl['topic'], string][] = [
  ['plus20', 'Plus und Minus bis 20'],
  ['plus100', 'Plus und Minus bis 100'],
  ['times', 'Einmaleins und Teilen'],
  ['mix', 'Alle vier Rechenarten'],
];

/** Pegel wie am echten Becken: zwischen 738,35 und 755 m über dem Meer. */
export const pegel = (stockwerke: number): string => (738.35 + (Math.max(0, Math.min(LAKE_CREST, stockwerke)) / LAKE_CREST) * (755 - 738.35)).toFixed(1).replace('.', ',');

function Wahl<T extends string | number>({ titel, werte, wert, onWert }: { titel: string; werte: readonly (readonly [T, string])[]; wert: T; onWert: (w: T) => void }) {
  return (
    <fieldset className="mutschelturm-wahl">
      <legend>{titel}</legend>
      {werte.map(([w, name]) => (
        <KnsButton key={w} aria-pressed={w === wert} data-gewaehlt={w === wert || undefined} onClick={() => onWert(w)}>
          {w === wert ? `✓ ${name}` : name}
        </KnsButton>
      ))}
    </fieldset>
  );
}

export function SeeWahlFenster({ wahl, onWahl, onStart, onClose, online, vr, onFlach }: { wahl: SeeWahl; onWahl: (w: SeeWahl) => void; onStart: () => void; onClose: () => void; online?: TurmOnline | undefined; vr?: VrBruecke | undefined; onFlach?: (() => void) | undefined }) {
  const [zusammen, setZusammen] = useState(false);
  const [g, setG] = useState<TurmGemeinsamWahl>({ ...TURM_GEMEINSAM_STANDARD, art: 'lake', tempo: 'normal' });
  const [fehler, setFehler] = useState<string | null>(null);
  const [codeOffen, setCodeOffen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const tue = async (auftrag: () => Promise<string | null>) => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    const meldung = await auftrag();
    setLaeuft(false);
    if (meldung) setFehler(meldung);
    else onClose();
  };
  // Die Aufgabenwahl ist dieselbe wie am Turmplatz; was dort nur das Wettklettern braucht, zählt hier nicht.
  const aufgaben = { bots: 0, level: wahl.level, time: '5' as const, summit: '30' as const, topic: wahl.topic, ...(wahl.lern ? { lern: wahl.lern } : {}) };
  // Dieselbe Wahl als Tafel in der Brille; Lernstoff und Codes wählt man am Bildschirm.
  const gruppen: VrWahlGruppe[] = [
    ...(online ? [{ key: 'wer', werte: [['allein', 'Allein gegen Bots'], ['zusammen', 'Zusammen']], wert: zusammen ? 'zusammen' : 'allein' } as const] : []),
    ...(zusammen ? [{ key: 'du', werte: [['mit', 'Ich spiele mit'], ['leiten', 'Ich leite nur']], wert: g.nurLeiten ? 'leiten' : 'mit' } as const] : []),
    { key: 'thema', werte: VR_THEMEN, wert: wahl.lern ? '' : wahl.topic },
    ...(!zusammen
      ? [
          { key: 'bots', werte: [0, 1, 3, 5, 11, SEE_PLAETZE - 1].map((i) => [String(i), i === 0 ? 'Keine Bots' : i === 1 ? '1 Bot' : `${i} Bots`] as const), wert: String(wahl.bots) },
          { key: 'level', werte: VR_STUFEN_BOT, wert: wahl.level },
        ]
      : []),
    { key: 'tempo', werte: [['slow', 'Wasser langsam'], ['normal', 'Wasser normal'], ['fast', 'Wasser schnell']], wert: zusammen ? g.tempo : wahl.tempo },
  ];
  useVrTafel(
    vr,
    wahlTafel({
      id: 'see-wahl',
      titel: 'Stausee Glems',
      text: [
        `Rechne dich auf deinem Turm nach oben: Wer ${LAKE_CREST} Stockwerke schafft, ist gerettet.`,
        ...(wahl.lern ? ['Es gilt dein Lernstoff vom Bildschirm. Ein Thema hier wechselt zum Kopfrechnen.'] : []),
      ],
      gruppen,
      meldung: fehler,
      knoepfe: [
        { id: 'zurueck', label: 'Zurück' },
        ...(zusammen && online
          ? [
              { id: 'eroeffnen', label: 'Runde eröffnen', tone: 'primary' as const, disabled: laeuft },
              ...(online.klassenstadt && online.lehrkraft ? [{ id: 'klasse', label: 'Für die Klasse', disabled: laeuft }] : []),
              { id: 'code', label: 'Code eingeben' },
            ]
          : [{ id: 'start', label: 'Ins Becken', tone: 'primary' as const }]),
        ...(online?.seeKlassenrunde ? [{ id: 'klassenrunde', label: 'Bei der Klasse', disabled: laeuft }] : []),
      ],
    }),
    (id) => {
      const [key, w = ''] = id.split(':');
      const ohneLern = (): SeeWahl => {
        const { lern: _alt, ...rest } = wahl;
        return rest;
      };
      if (key === 'zurueck') onClose();
      else if (key === 'start') onStart();
      else if (key === 'wer') setZusammen(w === 'zusammen');
      else if (key === 'du') setG({ ...g, nurLeiten: w === 'leiten' });
      else if (key === 'thema') onWahl({ ...ohneLern(), topic: w as SeeWahl['topic'] });
      else if (key === 'bots') onWahl({ ...wahl, bots: Number(w) });
      else if (key === 'level') onWahl({ ...wahl, level: w as SeeWahl['level'] });
      else if (key === 'tempo') {
        if (zusammen) setG({ ...g, tempo: w as SeeWahl['tempo'] });
        else onWahl({ ...wahl, tempo: w as SeeWahl['tempo'] });
      } else if (key === 'eroeffnen' && online) void tue(() => online.eroeffnen(aufgaben, g, false));
      else if (key === 'klasse' && online) void tue(() => online.eroeffnen(aufgaben, g, true));
      else if (key === 'klassenrunde' && online?.seeKlassenrunde) void tue(() => online.beitreten(online.seeKlassenrunde!));
      else if (key === 'code') {
        setCodeOffen(true);
        vr?.amBildschirm();
      }
    },
  );
  return (
    <KnsDialog
      title="Stausee Glems"
      onClose={onClose}
      className="bub-game-panel mutschelturm-fenster"
      data-see-wahl=""
      actions={
        <>
          <KnsButton onClick={onClose}>Zurück</KnsButton>
          {onFlach && (
            <KnsButton onClick={onFlach} data-action="see-2d">
              In 2D spielen
            </KnsButton>
          )}
          {zusammen && online ? (
            <>
              <KnsButton disabled={laeuft} onClick={() => void tue(() => online.eroeffnen(aufgaben, g, false))} data-action="see-eroeffnen">
                Runde eröffnen
              </KnsButton>
              {online.klassenstadt && online.lehrkraft && (
                <KnsButton disabled={laeuft} onClick={() => void tue(() => online.eroeffnen(aufgaben, g, true))} data-action="see-klasse">
                  Für die Klasse eröffnen
                </KnsButton>
              )}
            </>
          ) : (
            <KnsButton onClick={onStart} data-action="see-start">
              Hinunter ins Becken
            </KnsButton>
          )}
        </>
      }
    >
      <p>Das Becken ist leer. Gleich wird Wasser hineingepumpt. Jede richtige Antwort setzt deinen Turm höher. Wen das Wasser erreicht, der hat verloren; wer {LAKE_CREST} Stockwerke schafft, ist auf der Dammkrone gerettet.</p>
      {online?.seeKlassenrunde && (
        <p>
          In deiner Klasse läuft eine Runde.{' '}
          <KnsButton disabled={laeuft} onClick={() => void tue(() => online.beitreten(online.seeKlassenrunde!))} data-action="see-klassenrunde">
            Bei der Klasse mitmachen
          </KnsButton>
        </p>
      )}
      {online && (
        <Wahl<'allein' | 'zusammen'> titel="Wer spielt" werte={[['allein', 'Allein gegen Bots'], ['zusammen', `Zusammen (bis ${SEE_PLAETZE})`]]} wert={zusammen ? 'zusammen' : 'allein'} onWert={(w) => setZusammen(w === 'zusammen')} />
      )}
      {zusammen && online && (
        <>
          <p>Mitmachen kann nur, wer deinen Code bekommt{online.klassenstadt ? ' oder die Klassenrunde wählt' : ''}. Zwischen euch gibt es nur Namen und Höhen.</p>
          <KnsButton onClick={() => setCodeOffen((o) => !o)} aria-expanded={codeOffen} data-action="see-code">
            Ich habe einen Code
          </KnsButton>
          {codeOffen && online.codeEingabe((code) => void tue(() => online.beitreten(code)))}
          {fehler && <p role="alert">{fehler}</p>}
          <Wahl<'mit' | 'leiten'> titel="Du" werte={[['mit', 'Spielst mit'], ['leiten', 'Leitest nur (Wasser)']]} wert={g.nurLeiten ? 'leiten' : 'mit'} onWert={(w) => setG({ ...g, nurLeiten: w === 'leiten' })} />
        </>
      )}
      <Wahl<SeeWahl['topic'] | ''> titel="Kopfrechnen" werte={THEMEN} wert={wahl.lern ? '' : wahl.topic} onWert={(topic) => {
        const { lern: _alt, ...rest } = wahl;
        if (topic) onWahl({ ...rest, topic });
      }} />
      <LearnPicker
        options={wahl.lern ? { lern: wahl.lern } : {}}
        setOption={(id, value) => {
          if (id !== 'lern') return;
          const { lern: _alt, ...rest } = wahl;
          onWahl(value ? { ...rest, lern: value } : rest);
        }}
        kind="choice"
        min={TOWER_LEARN_MIN}
        images="files"
      />
      {!zusammen && (
        <>
          <Wahl titel="Mitspieler (Bots)" werte={[0, 1, 3, 5, 11, SEE_PLAETZE - 1].map((i) => [i, i === 0 ? 'Keine' : String(i)] as const)} wert={wahl.bots} onWert={(bots) => onWahl({ ...wahl, bots })} />
          <Wahl titel="Bot-Stärke" werte={[['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer']]} wert={wahl.level} onWert={(level) => onWahl({ ...wahl, level })} />
        </>
      )}
      <Wahl titel="Wasser" werte={[['slow', 'Steigt langsam'], ['normal', 'Normal'], ['fast', 'Steigt schnell']]} wert={zusammen ? g.tempo : wahl.tempo} onWert={(tempo) => (zusammen ? setG({ ...g, tempo }) : onWahl({ ...wahl, tempo }))} />
    </KnsDialog>
  );
}

export interface SeeStand {
  /** Eigener Platz; `null`: nur zuschauen oder leiten. */
  ich: number | null;
  hoehen: number[];
  nass: boolean[];
  wasser: number;
  /** Steht die eigene Figur noch auf ihrem Turm? */
  reitet: boolean;
  gerettet: boolean;
}

type Klang = (name: 'mauer-stein' | 'quiz-falsch' | 'wasser' | 'punkte-sammeln') => void;

export function seeStandVon(view: TowerState, ich: number | null): SeeStand {
  const platz = ich !== null && view.climbers[ich]?.plays ? ich : null;
  const eigen = platz === null ? null : view.climbers[platz]!;
  return {
    ich: platz,
    hoehen: view.climbers.map((c) => (c.plays ? c.height : 0)),
    nass: view.climbers.map((c) => !c.plays || c.out !== undefined),
    wasser: view.lake!.water / FLOOR,
    reitet: eigen !== null && stillClimbing(eigen),
    gerettet: eigen?.safe !== undefined,
  };
}

/** Folgt einer Sitzung: Sicht, Klänge und Stand für die Welt. */
function useSeeSicht(sitzung: TurmSitzungLike | null, ich: number | null, onStand: (s: SeeStand) => void, onKlang: Klang): TowerState | null {
  const [view, setView] = useState<TowerState | null>(null);
  const rueckrufe = useRef({ onStand, onKlang });
  rueckrufe.current = { onStand, onKlang };
  useEffect(() => {
    if (!sitzung) return;
    const zeigen = () => {
      const v = sitzung.view(ich ?? 0);
      // Zwischen zwei Partien im Raum kann noch eine andere Spielart ankommen.
      if (!v.lake) return;
      setView(v);
      rueckrufe.current.onStand(seeStandVon(v, ich));
    };
    const ab = sitzung.subscribe(({ events }) => {
      for (const e of events as readonly { type: string; seat?: number }[]) {
        if (e.type === 'pumping') rueckrufe.current.onKlang('wasser');
        if (ich === null || e.seat !== ich) continue;
        if (e.type === 'right') rueckrufe.current.onKlang('mauer-stein');
        if (e.type === 'wrong') rueckrufe.current.onKlang('quiz-falsch');
        if (e.type === 'drowned') rueckrufe.current.onKlang('wasser');
        if (e.type === 'rescued') rueckrufe.current.onKlang('punkte-sammeln');
      }
      zeigen();
    });
    zeigen();
    return ab;
  }, [sitzung, ich]);
  return view;
}

export interface SeeSpielProps {
  wahl: SeeWahl;
  onStand: (stand: SeeStand) => void;
  onKlang: Klang;
  onNochmal: () => void;
  onEnde: () => void;
  vr?: VrBruecke | undefined;
}

/** Eine Runde gegen Bots, ganz auf diesem Gerät. */
export function SeeSpiel({ wahl, onStand, onKlang, onNochmal, onEnde, vr }: SeeSpielProps) {
  const [sitzung, setSitzung] = useState<SeeSitzung | null>(null);
  useEffect(() => {
    const s = seeSitzung(wahl, crypto.randomUUID());
    setSitzung(s);
    const takt = window.setInterval(() => s.tick(), 200);
    return () => {
      window.clearInterval(takt);
      s.dispose();
    };
    // Die Wahl gilt für die ganze Runde; „Nochmal“ baut das Fenster neu auf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const view = useSeeSicht(sitzung, 0, onStand, onKlang);
  if (!sitzung || !view) return null;
  return <SeeAnsicht sitzung={sitzung} view={view} ich={0} name={(seat) => (seat === 0 ? 'Du' : `Bot ${seat}`)} onNochmal={onNochmal} onEnde={onEnde} vr={vr} />;
}

/** Eine Runde zu mehreren: dieselbe Fragetafel, die Züge gehen an den Spieleserver. */
export function SeeGemeinsamSpiel({ runde, onStand, onKlang, onEnde, vr }: { runde: TurmRunde; onStand: (s: SeeStand) => void; onKlang: Klang; onEnde: () => void; vr?: VrBruecke | undefined }) {
  const view = useSeeSicht(runde.sitzung, runde.ich, onStand, onKlang);
  const namen = runde.namen;
  if (!runde.sitzung || !view) return null;
  return (
    <SeeAnsicht
      sitzung={runde.sitzung}
      view={view}
      ich={runde.ich}
      name={(seat) => (seat === runde.ich ? 'Du' : (namen[seat] ?? `Platz ${seat + 1}`))}
      kopf={<Anklopfende runde={runde} />}
      {...(runde.leitung ? { onNochmal: runde.nochmal } : {})}
      onEnde={onEnde}
      anklopfend={runde.anklopfende[0] ?? null}
      onEinlassen={(id, ja) => runde.einlassen(id, ja)}
      vr={vr}
    />
  );
}

function SeeAnsicht({ sitzung, view, ich, name, onNochmal, onEnde, kopf, anklopfend, onEinlassen, vr }: { sitzung: TurmSitzungLike; view: TowerState; ich: number | null; name: (seat: number) => string; onNochmal?: () => void; onEnde: () => void; kopf?: ReactNode; anklopfend?: { id: string; name: string } | null; onEinlassen?: (id: string, ja: boolean) => void; vr?: VrBruecke | undefined }) {
  const me = ich === null || !view.climbers[ich]?.plays ? null : view.climbers[ich]!;
  // Controller und Tastatur: Nach jedem Wechsel liegt der Fokus wieder auf der ersten Antwort bzw. Stufe.
  const fragen = useRef<HTMLDivElement>(null);
  const schritt = me ? `${me.phase}:${me.asked}:${me.blockedUntil > view.ticks ? 1 : 0}` : '';
  useEffect(() => {
    const tafel = fragen.current;
    const aktiv = document.activeElement;
    if (!tafel || (aktiv && aktiv !== document.body && aktiv !== tafel.parentElement && !tafel.contains(aktiv))) return;
    tafel.querySelector<HTMLButtonElement>('button[data-stage]:not(:disabled), button.tc-answer:not(:disabled)')?.focus({ preventScroll: true });
  }, [schritt]);
  const wasser = view.lake!.water / FLOOR;
  const abstand = (me?.height ?? 0) - wasser;
  const spielende = view.climbers.filter((c) => c.plays);
  const drin = spielende.filter(stillClimbing).length;
  const gerettet = spielende.filter((c) => c.safe !== undefined);
  const zuege = ich === null ? [] : sitzung.legalMoves(ich);
  const liste = (
    <ol className="mutschelturm-rang" aria-label="Höhen">
      {[...spielende]
        .sort((a, b) => Number(a.out !== undefined) - Number(b.out !== undefined) || b.height - a.height || a.seat - b.seat)
        .slice(0, 6)
        .map((c) => (
          <li key={c.seat} data-ich={c.seat === ich || undefined} data-nass={c.out !== undefined || undefined}>
            <span className="mutschelturm-punkt" style={{ background: seeFarbe(c.seat) }} aria-hidden="true" />
            {name(c.seat)} <strong>{c.out !== undefined ? 'nass' : c.safe !== undefined ? 'gerettet' : c.height}</strong>
          </li>
        ))}
    </ol>
  );
  const mit = me !== null && stillClimbing(me);
  const gefahr = mit && wasser > -0.5 && abstand < 2;
  const titel = me ? (me.safe !== undefined ? 'Gerettet!' : 'Das Wasser war schneller') : 'Die Runde ist vorbei';
  const bilanz = `${me ? `${me.height} Stockwerke hoch, ${me.correct} richtig und ${me.wrong} falsch. ` : ''}Gerettet: ${gerettet.length} von ${spielende.length}.`;
  const rang = [...spielende]
    .sort((a, b) => Number(a.out !== undefined) - Number(b.out !== undefined) || b.height - a.height || a.seat - b.seat)
    .slice(0, 6)
    .map((c) => `${name(c.seat)} ${c.out !== undefined ? 'nass' : c.safe !== undefined ? 'gerettet' : c.height}`)
    .join(' · ');
  const lage = view.ticks === 0 ? '3, 2, 1, los!' : view.ticks < 5 ? 'Gleich wird gepumpt' : `${drin} noch im Becken`;
  // Dieselbe Runde als Tafel in der Brille.
  useVrTafel(
    vr,
    view.over
      ? endeTafel('see-ende', titel, [bilanz, rang], 'Zurück auf den Damm', Boolean(onNochmal))
      : laufTafel({
          id: 'see-lauf',
          titel: 'Stausee',
          stand: `${me ? `${me.height} / ${LAKE_CREST} Stockwerke · ` : ''}Pegel ${pegel(wasser)} m · ${lage}`,
          rang,
          warnung: gefahr ? `Das Wasser ist ${Math.max(0, abstand * STOCK_H).toFixed(1).replace('.', ',')} m unter dir!` : null,
          ...(mit ? vrFragen(view, me, zuege) : { leitung: vrFragen(view, null, zuege).leitung!, hinweis: me ? (me.safe !== undefined ? 'Du bist gerettet und schaust zu.' : 'Du bist nass und schaust zu.') : 'Du schaust zu.' }),
          anklopfend,
        }),
    (id) => {
      const [key, w = ''] = id.split(':');
      if (key === 'ende') onEnde();
      else if (key === 'nochmal') onNochmal?.();
      else if (key === 'bildschirm') vr?.amBildschirm();
      else if (key === 'ein' || key === 'nicht') onEinlassen?.(w, key === 'ein');
      else vrZug(sitzung, ich, zuege, id);
    },
  );
  if (view.over) {
    return (
      <KnsDialog
        title={titel}
        onClose={onEnde}
        className="bub-game-panel mutschelturm-fenster"
        data-see-ergebnis=""
        actions={
          <>
            <KnsButton onClick={onEnde}>Zurück auf den Damm</KnsButton>
            {onNochmal && <KnsButton onClick={onNochmal}>Nochmal</KnsButton>}
          </>
        }
      >
        <p>
          {me && `${me.height} Stockwerke hoch, ${me.correct} richtig und ${me.wrong} falsch. `}Gerettet: {gerettet.length} von {spielende.length}.
        </p>
        {liste}
      </KnsDialog>
    );
  }
  return (
    <div className="mutschelturm-lauf" role="dialog" aria-modal="true" aria-label="Stausee" tabIndex={-1} data-gefahr={gefahr || undefined}>
      <div className="mutschelsee-pegel" role="status">
        Pegel <strong>{pegel(wasser)} m ü. NN</strong>
      </div>
      {gefahr && (
        <p className="mutschelsee-warnung" role="alert">
          Das Wasser ist {Math.max(0, abstand * STOCK_H).toFixed(1).replace('.', ',')} m unter dir!
        </p>
      )}
      {mit && (
        <div className="mutschelturm-fragen" ref={fragen}>
          <Controls view={view} me={me!} moves={zuege} onMove={(m) => sitzung.submit(ich!, m)} />
        </div>
      )}
      <RundenStand
        zeile={
          <>
            {me && (
              <>
                <strong>
                  {me.height} / {LAKE_CREST}
                </strong>{' '}
                Stockwerke ·{' '}
              </>
            )}
            {view.ticks === 0 ? '3, 2, 1, los!' : view.ticks < 5 ? 'Gleich wird gepumpt' : `${drin} noch im Becken`}
          </>
        }
        immer={
          <>
            {kopf}
            {!mit && <div>{me ? (me.safe !== undefined ? 'Du bist gerettet und schaust zu.' : 'Du bist nass und schaust zu.') : 'Du schaust zu.'}</div>}
          </>
        }
      >
        {liste}
        {zuege.some((m) => m.type === 'pause' || m.type === 'surge') && (
          <div className="mutschelturm-leitung">
            {zuege.some((m) => m.type === 'pause') && <KnsButton onClick={() => sitzung.submit(ich!, { type: 'pause' })}>Wasser anhalten</KnsButton>}
            {zuege.some((m) => m.type === 'surge') && <KnsButton onClick={() => sitzung.submit(ich!, { type: 'surge' })}>Wasser anheben</KnsButton>}
          </div>
        )}
        <KnsButton onClick={onEnde}>Aufhören</KnsButton>
      </RundenStand>
    </div>
  );
}

import { Sandsturm } from '../Sandsturm';
import { Wasserfaelle } from '../Wasserfaelle';
import { BaumMerged, NaheBaeume } from '../baumErsatz';
import { Tannenwand } from '../Tannenwand';
import { Alpen } from '../Alpen';
import { Suspense, type RefObject } from 'react';
import { FernKacheln } from '../../fernKacheln';
import { Flugsand } from '../Flugsand';
import { FernLand } from '../FernLand';
import { Nebelschwaden } from '../Nebelschwaden';
import { Bodennebel } from '../Bodennebel';
import { Silhouetten } from '../Silhouetten';
import { FERNSICHT } from '../fernDunst';
import type { Nebenwelt } from '../../nebenwelt/typen';
import { Gelaende } from '../Gelaende';
import { Forst } from '../Forst';
import { Trauf } from '../Trauf';
import { Grasnarbe } from '../Grasnarbe';
import { Brocken } from '../Brocken';
import type { Welt } from '../../welt';
import { HANDY_FERN, HANDY_SICHT, ORTS_ZELLE } from '../../sicht';
import { wildSource } from '../../wildwald';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { FELS_HAENGE, FELS_URWALD } from './constants';
import type { SceneProps, StageSight } from './types';
import type { HandyTeile } from '../../sicht';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d';
import type { ComponentProps } from 'react';
import type { KenneySieve } from '@brett-und-blatt/kenney3d';

export interface GroundLayerProps {
  welt: Welt;
  /** Blickpunkt der Stadt. */
  stadtFokus: RefObject<{ pos: [number, number, number] }>;
  gelaendeWeite: ComponentProps<typeof Gelaende>['weite'];
  vr: SceneProps['vr'];
  /** Schatten und Gras. */
  zierat: boolean;
  grasBelegt: ComponentProps<typeof Grasnarbe>['belegt'];
  grafik: ReturnType<typeof useGrafik>;
}

/** Gelände, Trauf und Grasnarbe. */
export function GroundLayer({ welt, stadtFokus, gelaendeWeite, vr, zierat, grasBelegt, grafik }: GroundLayerProps) {
  return (
    <>
      <Gelaende relief={welt.relief} focusRef={stadtFokus} weite={gelaendeWeite} detail={!vr.presenting} />
      <Alpen />
      <Tannenwand relief={welt.relief} />
      <NaheBaeume />
      <Wasserfaelle relief={welt.relief} />
      <Sandsturm />
      {!vr.presenting && <Trauf relief={welt.relief} />}
      {!vr.presenting && <Forst relief={welt.relief} />}
      {/* Lose Brocken über den Lagern: das zweite Zeichen neben der Farbe, deshalb auch ohne Zierat. */}
      {!vr.presenting && <Brocken relief={welt.relief} focusRef={stadtFokus} belegt={grasBelegt} weite={grafik.stufe >= 4 ? 56 : grafik.stufe >= 2 ? 44 : 34} />}
      {zierat && <Grasnarbe relief={welt.relief} focusRef={stadtFokus} belegt={grasBelegt} weite={grafik.stufe >= 4 ? 48 : 34} />}
    </>
  );
}

export interface TownLayerProps {
  felsFerne: ComponentProps<typeof BaumMerged>['placements'];
  felsRest: ComponentProps<typeof BaumMerged>['placements'];
  felsOrte: ComponentProps<typeof BaumMerged>['placements'];
  felsAue: ComponentProps<typeof BaumMerged>['placements'];
  felsGross: ComponentProps<typeof BaumMerged>['placements'];
  damm: ComponentProps<typeof BaumMerged>['placements'];
  /** Sichtweiten und Zellen nach Gerät und Grafikstufe. */
  sicht: StageSight;
  /** Blickpunkt der Stadt. */
  stadtFokus: RefObject<{ pos: [number, number, number] }>;
  vr: SceneProps['vr'];
  orteSicht: number;
  fernSchichten: ComponentProps<typeof Silhouetten>['schichten'];
  welt: Welt;
  handy: HandyTeile<KenneyPlacement> | null;
  klein: { klein: number; baum: number };
  fernKacheln: FernKacheln;
  fernWeite: { gross: number; klein: number };
  wenig: boolean;
  sparsam: boolean;
  amHandy: boolean;
  neben: Nebenwelt | null;
  atmoFokus: () => readonly [number, number, number];
  /** Sichtbarkeitssieb des neuen Viertels (`stadt=neu`); ohne Schalter `undefined`. */
  sieb?: KenneySieve | undefined;
}

/** Häuser und Pflanzen der Stadt, fernes Land, Nebel und Flugsand. */
export function TownLayer({ felsFerne, felsRest, felsOrte, felsAue, felsGross, damm, sicht, stadtFokus, vr, orteSicht, fernSchichten, welt, handy, klein, fernKacheln, fernWeite, wenig, sparsam, amHandy, neben, atmoFokus, sieb }: TownLayerProps) {
  return (
    <>
      <BaumMerged sieve={sieb} placements={felsFerne} cellSize={sicht.zelleFern} focusRef={stadtFokus} maxDistance={sicht.fern} />
      <BaumMerged sieve={sieb} placements={felsRest} cellSize={sicht.zelleNah} focusRef={stadtFokus} maxDistance={sicht.nah} detail={!vr.presenting} blenden={FERNSICHT && !vr.presenting} gone={wildSource} />
      {!vr.presenting && <BaumMerged sieve={sieb} placements={felsOrte} cellSize={ORTS_ZELLE} focusRef={stadtFokus} maxDistance={orteSicht} detail blenden={FERNSICHT} />}
      {FERNSICHT && !vr.presenting && <Silhouetten schichten={fernSchichten} focusRef={stadtFokus} stimmung={welt.stimmung} />}
      {handy && (
        <>
          <BaumMerged sieve={sieb} placements={handy.klein} cellSize={HANDY_SICHT.zelleKlein} focusRef={stadtFokus} maxDistance={klein.klein} />
          <BaumMerged sieve={sieb} placements={handy.baumNah} cellSize={HANDY_SICHT.zelleBaum} focusRef={stadtFokus} maxDistance={klein.baum} gone={wildSource} />
          <BaumMerged sieve={sieb} placements={handy.baumFern} cellSize={HANDY_SICHT.zelleBaumFern} focusRef={stadtFokus} maxDistance={sicht.nah} gone={wildSource} />
          </>
        )}
        <BaumMerged sieve={sieb} placements={felsAue} detail={!vr.presenting} cellSize={sicht.zelleAue} focusRef={stadtFokus} maxDistance={sicht.aue} />
        {!handy && <BaumMerged sieve={sieb} placements={felsGross} detail={!vr.presenting} cellSize={sicht.zelleAue} focusRef={stadtFokus} maxDistance={sicht.nah} gone={wildSource} />}
        {/* Eigene Grenze: Lädt hier ein neues Modell, blinkt die Stadt nicht weg. */}
        <Suspense fallback={null}>
          <FernLand kacheln={fernKacheln} relief={welt.relief} focusRef={stadtFokus} gross={fernWeite.gross} klein={fernWeite.klein} zelleKlein={wenig ? HANDY_FERN.zelleKlein : sicht.zelleAue} duenn={wenig} />
        </Suspense>
        <BaumMerged sieve={sieb} placements={FELS_HAENGE} cellSize={sicht.zelleFern} focusRef={stadtFokus} maxDistance={fernWeite.gross} />
        <BaumMerged sieve={sieb} placements={FELS_URWALD} cellSize={sicht.zelleFern} focusRef={stadtFokus} maxDistance={fernWeite.gross} />
        <Nebelschwaden />
        {!neben && !vr.presenting && !sparsam && <Bodennebel relief={welt.relief} fokus={atmoFokus} schwaden={amHandy ? 9 : 28} />}
        <Flugsand fokus={atmoFokus} anzahl={wenig ? 60 : 160} />
        {damm.length > 0 && <BaumMerged sieve={sieb} placements={damm} cellSize={sicht.zelleAue} focusRef={stadtFokus} maxDistance={sicht.aue} />}
    </>
  );
}

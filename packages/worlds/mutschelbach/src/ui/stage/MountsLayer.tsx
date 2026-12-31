import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import type { RefObject } from 'react';
import { Fahrtwind, Greife } from '../Greifen';
import { rausch as dracheImRausch } from '../../drache/flug';
import { Drachen, Rufzeichen } from '../Drache';
import { EffektSchicht } from '@brett-und-blatt/welt3d/effekte';
import { FremdePferde, Reitpferd } from '../Pferd';
import { Gestuet } from '../Gestuet';
import { Boote, Stempelstellen } from '../Rundgang';
import { Stocherkaehne } from '../Stocherkahn';
import { StocherUfer } from '../StocherUfer';
import { NEUE_LANDSCHAFT } from '../../geo/landschaft';
import { standHoehe } from '../../bruecke';
import type { Nebenwelt } from '../../nebenwelt/typen';
import type { Welt } from '../../welt';
import type { SceneProps, FigureState } from './types';
import type { ComponentProps } from 'react';
import type { ReactNode } from 'react';

export interface MountsLayerProps {
  drachen: ComponentProps<typeof Drachen>['drachen'];
  sitze: ComponentProps<typeof Drachen>['sitze'];
  /** Die Pferde der anderen und ihr Aussehen. */
  rosse: ComponentProps<typeof FremdePferde>['rosse'];
  rossAussehen: ComponentProps<typeof FremdePferde>['aussehen'];
  flieger: ComponentProps<typeof Greife>['flieger'];
  vr: SceneProps['vr'];
  wenig: boolean;
  drache: SceneProps['drache'];
  pferd: SceneProps['pferd'];
  neben: Nebenwelt | null;
  greif: SceneProps['greif'];
  welt: Welt;
  /** Lage der eigenen Figur. */
  state: RefObject<FigureState>;
  boote: ComponentProps<typeof Boote>['boote'];
  mitmachen: SceneProps['mitmachen'];
  /** Zwischen Greifen und Booten gezeichnet. */
  children?: ReactNode;
}

/** Drachen, Greife, Boote und Stempelstellen. */
export function MountsLayer({ drachen, rosse, rossAussehen, sitze, flieger, vr, wenig, drache, pferd, neben, greif, welt, state, boote, mitmachen, children }: MountsLayerProps) {
  return (
    <>
      <Drachen drachen={drachen} sitze={sitze} schlicht={vr.presenting || wenig} onSchlag={() => drache.klang.current('drache-fluegel')} />
      <Rufzeichen drache={drache} />
      {pferd.an && !neben && <Reitpferd pferd={pferd} sitze={sitze} />}
      {!neben && <FremdePferde rosse={rosse} aussehen={rossAussehen} sitze={sitze} />}
      {pferd.an && !neben && <Gestuet boden={welt.relief.y} />}
      <EffektSchicht vorrat={drache.vorrat} />
      {!wenig && <Fahrtwind flieger={drachen} farbe={() => (drache.ref.current.d && dracheImRausch(drache.ref.current.d) ? '#8fd8ff' : '#ffffff')} />}
      {!neben && <Greife horste={greif.horste} flieger={flieger} sitze={sitze} boden={(x, z) => standHoehe(welt.relief, x, z)} spieler={() => state.current.pos} schlicht={vr.presenting || wenig} brille={vr.presenting} />}
      {!neben && !vr.presenting && !prefersReducedMotion() && <Fahrtwind flieger={flieger} />}
      {children}
      {!neben && <Boote runde={mitmachen.runde} faehren={mitmachen.faehren} boote={boote} />}
      {!neben && NEUE_LANDSCHAFT && <StocherUfer welt={welt} />}
      {!neben && NEUE_LANDSCHAFT && <Stocherkaehne szene={mitmachen.stocherkahn} />}
      {!neben && <Stempelstellen stellen={mitmachen.stellen} gesammelt={mitmachen.gesammelt} weit={vr.presenting ? 22 : undefined} />}
    </>
  );
}

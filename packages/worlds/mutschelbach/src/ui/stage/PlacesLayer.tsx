import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { Suspense, type RefObject } from 'react';
import { Golf } from '../Golf';
import { Ruebenacker } from '../Ruebenacker';
import { parkDeko } from '../../golf/deko';
import { parkLage } from '../../golf/park';
import { Stausee } from '../Stausee';
import { Turm } from '../Turm';
import { TURMPLATZ_DA } from '../../turm/platz';
import { RathausInnen } from '../RathausInnen';
import { Gaeste, Konfetti } from '../Rundgang';
import { OrteZeichnung } from '../Orte';
import { baueNebenTore } from '../../nebenwelt/tore';
import { TorOeffnung } from '../Nebenwelt';
import { MuehleZeichnung } from '../Muehle';
import { MarktZeichnung } from '../Markt';
import { GlockeZeichnung } from '../Glocke';
import { FroschZeichnung } from '../Froschort';
import { AuftragZeichnung } from '../Auftraege';
import { FestSchmuck } from '../FestSchmuck';
import { Mats } from '../Mats';
import type { Welt } from '../../welt';
import type { SceneProps, FigureState, StageSight } from './types';
import type { ComponentProps } from 'react';
import type { KenneyOutline } from '@brett-und-blatt/kenney3d';

export interface GameSitesLayerProps {
  golf: SceneProps['golf'];
  acker: SceneProps['acker'];
  turm: SceneProps['turm'];
  see: SceneProps['see'];
  sozial: SceneProps['sozial'];
  vr: SceneProps['vr'];
  spec: SceneProps['spec'];
  zoomRef: SceneProps['zoomRef'];
  warpRef: SceneProps['warpRef'];
  onSound?: SceneProps['onSound'] | undefined;
  golfLage: ReturnType<typeof parkLage>;
  golfDeko: ReturnType<typeof parkDeko>;
  welt: Welt;
  /** Lage der eigenen Figur. */
  state: RefObject<FigureState>;
  /** Diesen Sprung hat das Spiel am Ball selbst ausgelöst. */
  golfSprung: RefObject<boolean>;
  kontur: KenneyOutline | undefined;
  specOf: ComponentProps<typeof Golf>['specOf'];
  onAmAbschlag: ComponentProps<typeof Golf>['onSteht'];
  /** Sichtweiten und Zellen nach Gerät und Grafikstufe. */
  sicht: StageSight;
  sparsam: boolean;
}

/** Spielorte der Stadt: Minigolf, Rübenhügel, Turm und Stausee. */
export function GameSitesLayer({ golf, acker, turm, see, sozial, vr, spec, zoomRef, warpRef, onSound, golfLage, golfDeko, welt, state, golfSprung, kontur, specOf, onAmAbschlag, sicht, sparsam }: GameSitesLayerProps) {
  return (
    <>
      <Suspense fallback={null}>
        <Golf
          apiRef={golf.apiRef}
          lage={golfLage}
          deko={golfDeko}
          hoehe={welt.relief.y}
          figur={state}
          zoomRef={zoomRef}
          warp={(x, z, yaw, y) => {
            golfSprung.current = true;
            warpRef.current?.(x, z, yaw, y);
            golfSprung.current = false;
          }}
          poseOf={sozial.poseOf}
          vr={vr.presenting}
          spec={spec}
          outline={Boolean(kontur)}
          specOf={specOf}
          onSteht={onAmAbschlag}
          {...(onSound ? { onSound } : {})}
          onStand={golf.onStand}
          onSchlag={golf.onSchlag}
          onAusgang={golf.onAusgang}
        />
      </Suspense>
      <Ruebenacker partie={acker.partie} hoehe={welt.relief.y} figur={state} vr={vr.presenting} onNah={acker.setNah} onWeg={acker.ende} onHase={acker.zieh ? (hare) => acker.zieh?.({ type: 'hop', hare }) : undefined} />
      {TURMPLATZ_DA && <Turm y={welt.relief.y} lageRef={turm.lageRef} />}
      <Stausee y={welt.relief.y} lageRef={see.lageRef} nebelEnde={sicht.nebel[1]} schlicht={vr.presenting || sparsam} />
    </>
  );
}

export interface StoryPlacesLayerProps {
  welt: Welt;
  tag: number;
  schilder: ComponentProps<typeof OrteZeichnung>['schilder'];
  vr: SceneProps['vr'];
  /** Blickpunkt der Stadt. */
  stadtFokus: RefObject<{ pos: [number, number, number] }>;
  mitmachen: SceneProps['mitmachen'];
  vrGasthof: ComponentProps<typeof KenneyMerged>['placements'];
  /** Sichtweiten und Zellen nach Gerät und Grafikstufe. */
  sicht: StageSight;
  kontur: KenneyOutline | undefined;
  muehlenBau: SceneProps['muehle']['bau'];
  story: SceneProps['muehle']['story'];
  marktBau: SceneProps['markt']['bau'];
  marktStory: SceneProps['markt']['story'];
  glockenBau: SceneProps['glocke']['bau'];
  glockeStory: SceneProps['glocke']['story'];
  froschBau: SceneProps['frosch']['bau'];
  froschStory: SceneProps['frosch']['story'];
  auftraege: SceneProps['auftraege'];
  /** Lage der eigenen Figur. */
  state: RefObject<FigureState>;
  tore: ReturnType<typeof baueNebenTore>;
}

/** Orte der Stadt: Schilder, Rathaus, Gasthof, Geschichtsorte, Aufträge und Tore. */
export function StoryPlacesLayer({ welt, tag, schilder, vr, stadtFokus, mitmachen, vrGasthof, sicht, kontur, muehlenBau, story, marktBau, marktStory, glockenBau, glockeStory, froschBau, froschStory, auftraege, state, tore }: StoryPlacesLayerProps) {
  return (
    <>
      <OrteZeichnung relief={welt.relief} tag={tag} schilder={schilder} />
      <RathausInnen vr={vr.presenting} focusRef={stadtFokus} />
      {mitmachen.gasthof && (
        <>
          <KenneyMerged placements={vrGasthof} cellSize={sicht.zelleNah} focusRef={stadtFokus} maxDistance={sicht.nah} outline={kontur} />
          <Gaeste gasthof={mitmachen.gasthof} fest={mitmachen.fest} weit={vr.presenting ? 22 : undefined} />
          {mitmachen.fest && <Konfetti x={mitmachen.gasthof.x + 6} y={mitmachen.gasthof.y} z={mitmachen.gasthof.z} />}
          </>
        )}
        {muehlenBau && story && (
          <>
            {!vr.presenting && <KenneyMerged placements={muehlenBau.teile} cellSize={sicht.zelleNah} focusRef={stadtFokus} maxDistance={sicht.nah} outline={kontur} />}
            <MuehleZeichnung muehle={muehlenBau} offen={story.offen} gans={story.gans} ziele={story.ziele} vr={vr.presenting} />
          </>
        )}
        {marktBau && marktStory && <MarktZeichnung markt={marktBau} ziele={marktStory.ziele} vr={vr.presenting} />}
        {glockenBau && glockeStory && <GlockeZeichnung ort={glockenBau} ziele={glockeStory.ziele} schuppen={glockeStory.schuppen} gefunden={glockeStory.gefunden} vr={vr.presenting} />}
        {auftraege.map((a) => (
          <AuftragZeichnung key={a.bau.daten.id} bau={a.bau} erledigt={a.anbindung.tat} lage={a.lage} zeichen={a.anbindung.zeichen} figur={state} vr={vr.presenting} welt={welt} />
        ))}
        <Mats relief={welt.relief} vr={vr.presenting} />
        {auftraege.map((a) => a.anbindung.fest && <FestSchmuck key="fest-schmuck" welt={welt} bild={a.anbindung.fest} vr={vr.presenting} />)}
        {froschBau && froschStory && <FroschZeichnung ort={froschBau} hoehe={welt.relief.y} ziele={froschStory.ziele} vr={vr.presenting} />}
        {tore.tore.map((t) => (
          <TorOeffnung key={t.welt} welt={t.welt} x={t.x} y={welt.relief.y(t.x, t.z)} z={t.z} drehung={t.drehung} />
        ))}
    </>
  );
}

import type { Haustuer } from '../../../nebenwelt/stuben';
import type { Kamera as RennKamera } from '../../../schlitten/kamera';
import type { Pferd } from '../../../pferd/reiten';
import type { CharacterMotionState, CharacterMoveInput } from '@brett-und-blatt/physik3d';
import type { AvatarPoseRefState, ReitSitz, WorldVrWalkApi } from '@brett-und-blatt/welt3d';
import type { RootState } from '@react-three/fiber';
import type { RefObject } from 'react';
import type { AuenOrtId, auenOrte } from '../../../auenOrte';
import type { Fahrt } from '../../../boot';
import type { Umgebung as DracheUmgebung } from '../../../drache/flug';
import type { parkLage } from '../../../golf/park';
import type { sichtBloecke } from '../../../golf/deko';
import type { GolfApi } from '../../../golf/spiel';
import type { Vorbild } from '../../../folgen';
import type { Flug } from '../../../greifen';
import type { Kollision } from '../../../kollision';
import type { baueNebenTore } from '../../../nebenwelt/tore';
import type { Nebenwelt } from '../../../nebenwelt/typen';
import type { basisHoehe } from '../../../ruebenacker/huegel';
import type { Sitzplatz, sitzplaetze } from '../../../sitzen';
import type { DracheLage } from '../../Drache';
import type { GreifLage } from '../../Greifen';
import type { BootLage } from '../../Rundgang';
import type { FigureState, SceneProps } from '../types';

/** Die Refs der Szene, die die Schritte je Bild lesen und schreiben. */
export interface SceneRefs {
  stelleRef: RefObject<string>;
  turmNah: RefObject<boolean>;
  seeNah: RefObject<boolean>;
  golfNah: RefObject<number | null>;
  boote: RefObject<Map<string, BootLage>>;
  mitKennung: RefObject<string>;
  feldKennung: RefObject<string>;
  nachbarKennung: RefObject<string | null>;
  flieger: RefObject<Map<string, GreifLage>>;
  drachen: RefObject<Map<string, DracheLage>>;
  /** Die Pferde der anderen. */
  rosse: RefObject<Map<string, Pferd>>;
  sitze: RefObject<Map<string, ReitSitz>>;
  flugSicht: RefObject<number>;
  weitwinkel: RefObject<number>;
  horstKennung: RefObject<string>;
  flugKurs: RefObject<number | null>;
  flugSitz: RefObject<(readonly [number, number, number, number])[]>;
  flugDreh: RefObject<number>;
  spaeter: RefObject<Parameters<WorldVrWalkApi['end']>[0] | null>;
  blickZeit: RefObject<number>;
  nebenRef: RefObject<Nebenwelt | null>;
  torKennung: RefObject<string>;
  tischNah: RefObject<string | null>;
  tischAt: RefObject<number>;
  fernKennung: RefObject<string>;
  tablesRef: RefObject<SceneProps['tables']>;
  nearId: RefObject<string | null>;
  districtId: RefObject<string>;
  klangOrtId: RefObject<string | null>;
  wasser: RefObject<{ drin: boolean; zuletzt: number; platsch: number; unter: boolean }>;
  schritt: RefObject<{ strecke: number; letzterMs: number }>;
  state: RefObject<FigureState>;
  stadtFokus: RefObject<{ pos: [number, number, number] }>;
  auenOrtRef: RefObject<AuenOrtId | null>;
  abstand: RefObject<number>;
  pose: RefObject<AvatarPoseRefState>;
  mapAt: RefObject<number>;
  lastSent: RefObject<number>;
  lastClip: RefObject<string>;
  warInVr: RefObject<boolean>;
  naeheAt: RefObject<number>;
  fangAm: RefObject<number>;
  physikRef: RefObject<CharacterMotionState | null>;
  viewPosRef: RefObject<[number, number, number] | null>;
  bankId: RefObject<string>;
  bankAt: RefObject<number>;
  eingabeRef: RefObject<CharacterMoveInput | null>;
  teleportRef: RefObject<[number, number, number] | null>;
  teleportBis: RefObject<number>;
  meldeSprungBis: RefObject<number>;
  gemeldetFuer: RefObject<object | null>;
  sprungLatch: RefObject<boolean>;
  aktionLatch: RefObject<boolean>;
  sprungGehalten: RefObject<boolean>;
  warSchlitten: RefObject<boolean>;
  stationNah: RefObject<'tal' | 'berg' | null>;
  warFov: RefObject<boolean>;
  rennRef: RefObject<RennKamera | null>;
  /** Richtung und Abstand der Drachenkamera, weich nachgeführt. */
  dracheSicht: RefObject<{ d: object; kurs: number; nick: number; weit: number } | null>;
  vorigesPhys: RefObject<CharacterMotionState | null>;
  /** Wo die getragene Figur im letzten Bild war (VR). */
  getragenVon: RefObject<(readonly [number, number, number])[]>;
}

/** Was die Schritte je Bild aus dem letzten Rendern der Szene brauchen. */
export interface FrameEnv
  extends Pick<
    SceneProps,
    | 'welt' | 'transportRef' | 'remotes' | 'poseRefs' | 'onNear' | 'onDistrict' | 'onMusikOrt' | 'onWasser' | 'onUnterWasser'
    | 'overlayRef' | 'useKey' | 'zoomRef' | 'onSound' | 'manager' | 'sozial' | 'onMap' | 'vr' | 'onBank' | 'sitzRef'
    | 'onAufstehen' | 'blickRef' | 'onBlickEnde' | 'onMeldung' | 'onAuenOrt' | 'onTor' | 'greif' | 'mitmachen' | 'golf'
    | 'turm' | 'see' | 'schlitten' | 'drache' | 'pferd' | 'feld' | 'folgen' | 'graben'
  > {
  /** Haustüren, hinter denen eine Stube liegt (`stadt=neu`). */
  tueren: readonly Haustuer[];
  /** Versetzt die Figur wie eine Schnellreise. */
  warp: SceneProps['warpRef'];
  orte: SceneProps['geschichten']['orte'];
  onStelle: SceneProps['geschichten']['onStelle'];
  golfLage: ReturnType<typeof parkLage>;
  golfVerstellt: ReturnType<typeof sichtBloecke>;
  ackerGrund: ReturnType<typeof basisHoehe>;
  dracheUmgebung: DracheUmgebung;
  tore: ReturnType<typeof baueNebenTore>;
  nebenKollision: Kollision | null;
  plaetze: ReturnType<typeof auenOrte>;
  werkKollision: Kollision | null;
  baenke: ReturnType<typeof sitzplaetze>;
  wechsle: (nach: Nebenwelt | null) => void;
  setFern: (fern: Readonly<Record<string, number>>) => void;
  camera: RootState['camera'];
  gl: RootState['gl'];
  ichAnsicht: boolean;
  setIchAnsicht: (ichAnsicht: boolean) => void;
  naehe: { ids: string; fig: ReadonlySet<string>; pet: ReadonlySet<string> };
  setNaehe: (naehe: FrameEnv['naehe']) => void;
}

/** Was ein Bild an Zwischenwerten hat: Die Schritte geben sie in dieser Folge weiter. */
export interface Frame {
  // Aus `readInput`.
  dt: number;
  xrFrame: XRFrame | undefined;
  s: FigureState;
  smp: ReturnType<SceneProps['manager']['sample']>;
  xrSession: XRSession | null;
  flug: Flug | null;
  fahrt: Fahrt | null;
  rodelt: boolean;
  gondelt: boolean;
  ritt: SceneProps['drache']['ref']['current']['d'];
  ankunft: SceneProps['drache']['ankunftRef']['current'];
  offen: boolean;
  /** Im Sattel des Reitpferds. */
  beritten: boolean;
  /** Gewünschte Richtung im Sattel (`null` ohne Eingabe). */
  pferdKurs: number | null;
  golfApi: GolfApi;
  amBall: boolean;
  gang: ReturnType<WorldVrWalkApi['begin']>;
  len: number;
  steuer: GolfApi['steuer'] | null;
  sprint: boolean;
  gleitet: boolean;
  // Aus `followLeader`: gesetzt, wenn der eigene Drache gerade selbst hinterherfliegt.
  folgt: Vorbild | null;
  // Aus `moveFigure`, `settlePose` darf sie noch ändern.
  phys: CharacterMotionState | null;
  hier: Nebenwelt | null;
  gelandet: boolean;
  clip: string;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  // Aus `settlePose`.
  sitz: Sitzplatz | null;
  dort: Nebenwelt | null;
}

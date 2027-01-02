import type { LiveField } from '@brett-und-blatt/gelaende';
import type { DigWork } from '@brett-und-blatt/graben';
import type { PferdSpeicher } from '../../pferd/akte';
import type { PferdKlang } from '../../pferd/klang';
import type { FigureSpec } from '@brett-und-blatt/engine';
import type { ClientMessage, RoomMessage, RtcSignal } from '@brett-und-blatt/online';
import type { PeopleBandProps, WorldMenuItem } from '@brett-und-blatt/hud';
import type { MeshHostTransport, WorldInputManager, AvatarPoseRefState, WorldVrWalkApi } from '@brett-und-blatt/welt3d';
import type { RemoteEmotes } from '@brett-und-blatt/welt3d/sozial/emotes';
import type { PhraseBubbles } from '@brett-und-blatt/welt3d/sozial/phrasen';
import type { PointMarks } from '@brett-und-blatt/welt3d/sozial/zeigen';
import type { ReactNode, RefObject } from 'react';
import type { LaufEreignis } from '../../parcours';
import type { SchlittenSzene } from '../useSchlitten';
import type { ParcoursApi, ParcoursStand } from '../Parcours';
import type { useRuebenacker } from '../useRuebenacker';
import type { Ausgang, Runde } from '../../golf/runde';
import type { Schlag } from '../../golf/schlag';
import type { GolfApi, GolfKlang, GolfStand } from '../../golf/spiel';
import type { SeeLage } from '../Stausee';
import type { TurmLage } from '../Turm';
import type { TurmOnline } from '../../turm/gemeinsam';
import type { Marke } from '../../karte/ansicht';
import type { Flug, Horst } from '../../greifen';
import type { PferdSzene } from '../usePferd';
import type { DracheSzene } from '../useDrache';
import type { FolgenSzene } from '../useFolgen';
import type { Sitzplatz } from '../../sitzen';
import type { DracheKlang } from '../useDracheKlang';
import type { SchlittenKlang, SchlittenSchleife } from '../useSchlittenKlang';
import type { AuenOrtId } from '../../auenOrte';
import type { BootsRunde, Fahrt } from '../../boot';
import type { KahnSzene } from '../useStocherkahn';
import type { Faehre } from '../../faehre';
import type { Gasthof, GastForm } from '../../gasthof';
import type { Stempelstelle } from '../../stempel';
import type { KlangRuf } from '@brett-und-blatt/weltbau';
import type { FeldNah, FeldflurBindung, Nachbarfeld, Parzelle } from '../../feldflur';
import type { Ort } from '../../orte';
import type { TischRunde } from '../TischGaeste';
import type { Blocker } from '../../spec';
import type { Nebenwelt, NebenweltId } from '../../nebenwelt/typen';
import type { SchrittKlangName } from '../../untergrund';
import type { Muehle, MuehleStation } from '../../muehle';
import type { Markt, MarktStation } from '../../markt';
import type { GlockeStation, GlockenOrt } from '../../glocke';
import type { FroschOrt, FroschStation } from '../../froschort';
import type { AuftragsBau, Lage } from '../../auftraege';
import type { FestBild } from '../FestSchmuck';
import type { Stelle } from '../../geschichtsort';
import type { Welt } from '../../welt';
import type { DigBinding } from '../../graben';
import type { DigSceneProps } from './DigLayer';
import type { LiveSolids } from '../../grabenFest';
import type { Rechteck } from '../../ferne';
import type { VrSagenAnsicht } from '../../vr';

/** Ein Tor in Reichweite: wohin „Benutzen“ führt. */
export interface TorNah {
  welt: NebenweltId;
  drinnen: boolean;
  /** Ziel: x, z und Kamerawinkel. */
  ziel: readonly [number, number, number];
  /** Statt eines Tors: ein Ding, das in ein eigenes Spiel führt (#2259). */
  spiel?: Nebenwelt['spiel'];
}

export interface RoomStateLike {
  you: string | null;
  room: RoomMessage | null;
}

export interface ConnectionLike {
  send(message: ClientMessage): void;
  subscribe(listener: () => void): () => void;
  getState(): { room: RoomMessage | null };
  onRtc(listener: (message: { from: string; signal: RtcSignal }) => void): () => void;
  onWorldPose(listener: (message: { from: string; packet: string }) => void): () => void;
  onWorldEvent(listener: (message: { from: string; payload: string }) => void): () => void;
}

/** Eine Geschichte an Stellen in der Stadt (#2452), von der Web-App: Die Welt kennt kein Quest-Paket. */
export interface OrtGeschichte<S extends string = string> {
  /** Die nächsten Ziele (Zeichen in der Welt und Punkte auf der Karte). */
  ziele: readonly S[];
  /** Kurzer Satz zum nächsten Ziel für die Ortsanzeige. */
  hinweis?: string;
  /** Was an einer Stelle zu lesen und zu tun ist; ohne `knopf` nur der Text. */
  auskunft(station: S): { text: string; knopf?: string };
  onStation(station: S): void;
}

export interface MuehleGeschichte extends OrtGeschichte<MuehleStation> {
  /** Nach dem Finale: Rad dreht sich, Schieber offen. */
  offen: boolean;
  /** Bäckerin Gans steht an der Mühle. */
  gans: boolean;
}

export type MarktGeschichte = OrtGeschichte<MarktStation>;

export interface GlockeGeschichte extends OrtGeschichte<GlockeStation> {
  /** Die Geschichte führt zu Bibers Werkschuppen. */
  schuppen: boolean;
  /** Nach dem Finale: Die Glocke steht ohne Tuch da. */
  gefunden: boolean;
}

export type FroschGeschichte = OrtGeschichte<FroschStation>;

/** Ein Auftrag in der Stadt, von der Web-App: Geschichte und Stand. Die Dinge und Mechaniken kennt die Welt selbst. */
export interface AuftragAnbindung {
  /** Kennung aus `AUFTRAEGE`. */
  id: string;
  /** Erledigte Teile, solange die Tat der offene Schritt ist; sonst `null`. */
  tat: readonly string[] | null;
  /** Was die Person sagt; ohne `knopf` nur der Text. */
  geber: { text: string; knopf?: string };
  /** Zeichen über der Person (ausgeblendetes Quest-Buch: nie). */
  zeichen: boolean;
  hinweis?: string;
  onGeber(): void;
  onTeil(teil: string): void;
  /** Rundum ist alles verbaut: Der Auftrag braucht einen Weg ohne die Welt. */
  onOhneOrt(): void;
  /** Nur beim Fest: was auf der Festwiese zu sehen ist. */
  fest?: FestBild;
}

/** Ein Ort mit Geschichte, so wie die Bühne ihn braucht: Stellen, Tafel, Karte und Schnellreise. */
export interface GeschichtsOrt {
  id: string;
  /** Eigene Tafel statt der Auskunft der Geschichte (Aufträge: mehrere Knöpfe). */
  tafel?: (station: string) => PanelModell | null;
  label: string;
  hint: string;
  ankunft: readonly [number, number, number];
  stationen: Readonly<Record<string, Stelle>>;
  namen: Readonly<Record<string, string>>;
  story: OrtGeschichte;
  stationAn(x: number, z: number): string | null;
}

/** Die Stelle in Reichweite, an der gerade etwas zu tun sein kann. */
export interface OrtStelle {
  ort: GeschichtsOrt['id'];
  station: string;
}

export interface MutschelbachWorldViewProps {
  playerFigure: FigureSpec;
  muehle?: MuehleGeschichte;
  /** Der Markttag (#2452). */
  markt?: MarktGeschichte;
  /** Die verschwundene Glocke (#2452). */
  glocke?: GlockeGeschichte;
  /** Die Frösche der Echaz-Auen (#2452). */
  auen?: FroschGeschichte;
  /** Aufträge in der Stadt (#2452). */
  auftraege?: readonly AuftragAnbindung[];
  /** Ort für die Ambiente-Musik (`stadt`, Kennung der Landschaft) oder `null`. */
  onPlaceMusic?: (ort: string | null) => void;
  roomState?: RoomStateLike | null;
  connection?: ConnectionLike | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  /** Für den Ladebildschirm: `bauen`, sobald die Bühne steht; `fertig`, sobald die Stadt gezeichnet ist. */
  onLadeschritt?: (schritt: 'bauen' | 'fertig') => void;
  /** Meldet, ob gerade ein Spiel in der Stadt läuft (Schlitten, Golf, Glockenlauf, Turm, Stausee, Rübenhügel). */
  onMinispiel?: (laeuft: boolean) => void;
  onBack: () => void;
  /** Schrittklänge je Untergrund (`schritt-…`), Klänge der Wirkungen und das Platschen ins Wasser; ohne Rückruf bleibt es still. */
  onSound?: (name: SchrittKlangName | KlangRuf['name'] | GolfKlang | 'wasser-platschen' | 'mauer-stein' | 'quiz-falsch' | 'quiz-richtig' | 'wasser' | 'punkte-sammeln' | 'kenney-menue-auf' | 'kenney-landen' | 'kenney-jingle-ziel' | 'kenney-jingle-bestzeit' | SchlittenKlang | DracheKlang | PferdKlang, opts?: { volume?: number }) => void;
  /** Dauerklänge (Kufen, Fahrtwind, Gondel): Lautstärke 0 beendet. */
  onSoundLoop?: (name: SchlittenSchleife, volume: number) => void;
  /** Klänge vorab laden, damit der erste nicht zu spät kommt. */
  onSoundPreload?: (names: (SchlittenKlang | SchlittenSchleife | DracheKlang | PferdKlang)[]) => void;
  /** Tisch ohne Raumanbindung: öffnet das Spiel lokal (Web-App merkt sich den Rückweg). */
  /** Turmbau zu mehreren (nur mit Spieleserver); ohne gibt es am Turmplatz nur die Runde gegen Bots. */
  turmOnline?: TurmOnline | undefined;
  /** `params`: Angaben für die Einrichtung, etwa die Miniaturwelt eines Spiel-Schauplatzes (`schauplatz=miniatur`). */
  /** `zurueckAn`: Ankunftsort nach der Partie, nur von den Spieltischen der neuen Stadt. */
  onOpenGame?: (gameId: string, mode?: 'local' | 'online', params?: Readonly<Record<string, string>>, zurueckAn?: string) => void;
  /** Portale: Kennung und Anzeige (Name, Symbol, Text); fehlt ein Portal, ist es „noch verschlossen“. `onUsePortal` geht hindurch. */
  portals?: readonly { id: string; name: string; symbol: string; text: string }[];
  onUsePortal?: (portalId: string) => void;
  /** Zustand eines Tischs zu einem Spiel (Platz nehmen, Tisch eröffnen, Zuschauen) und die Aktion dazu. */
  tableStatus?: (gameId: string, ortId?: string) => { text: string; action: 'join' | 'new' | 'watch' } | null;
  onSitAtTable?: (gameId: string, ortId?: string) => void;
  /** Zuschauen am Tisch (#2161): welche Runde an welchem Tisch liegt und wie der nächste Tisch aussieht. */
  tables?: {
    /** Spiel der Runde an diesem Tisch (sie behält ihr Spiel, auch wenn der Tisch täglich wechselt). */
    game: (ortId: string) => string | null;
    /** Besetzte Plätze je Tisch mit Runde. */
    counts: Readonly<Record<string, number>>;
    watched: TischRunde | null;
    /** Der nächste Tisch in Sichtweite (null: keiner); nur ihn verbindet die Web-App. */
    onNear: (ortId: string | null) => void;
    /** Offene Runde desselben Spiels in einer anderen Stadt, wenn dieser Tisch frei ist. */
    elsewhere?: (gameId: string, ortId: string) => { label: string; run: () => void } | null;
  };
  /** Auskunft und Knöpfe zu Rathaus, Turniertafel, Schwarzem Brett, Spiegel, Laden und Mats. `vr`: in der VR-Brille gelesen. */
  /** Das eigene Pferd (`?pferd=0` schaltet es ab): Bindung und Aussehen, gespeichert von der App. */
  pferdSpeicher?: PferdSpeicher;
  placeInfo?: (placeId: string, vr?: boolean) => { text?: string; actions: readonly { id: string; label: string }[] } | null;
  onPlaceAction?: (placeId: string, actionId: string) => void;
  /** Die eigenen Beete in der Feldflur vor dem Südtor (der Stand des Hofs); ohne sie gibt es dort nur die Pflöcke. */
  feld?: FeldflurBindung;
  /** Zutat der Web-App, die in Weltmaßen in der Stadt steht, und wo die Figur dafür beginnt (Echazwerk, #2577). */
  werk?: { /** Fehlt er, gilt der gewöhnliche Ankunftsort. */ start?: { x: number; z: number; yaw: number }; inhalt: ReactNode; /** Feste Körper der Zutat; ändern sie sich, lädt die Physik neu. */ blocker?: readonly Blocker[];
    /** Feste Körper, die nachgeladen werden (Fabrik, #2577): Die Physik fragt selbst nach. Muss dieselbe Funktion bleiben. */
    solids?: (feet: () => { x: number; z: number }, size: number) => LiveSolids;
    /** Flächen ohne fernes Pflanzenkleid. Eine neue Liste pflanzt neu; darum nur wechseln, wenn sich etwas ändert. */
    frei?: readonly Rechteck[];
    /** Ziele der Zutat: im Weltmenü unter „Schnellreise“, das erste auch als Knopf in der Welt. */
    travel?: readonly { id: string; label: string; x: number; z: number; yaw: number }[];
    /** `false`: Die Zutat bringt mit eigenen Knöpfen hin und her; die Welt zeigt keinen. */
    wegKnopf?: boolean;
    /** Damit setzt die Zutat die Figur selbst an eine Stelle; die Welt trägt die Funktion ein. */
    reise?: { current: ((at: { x: number; z: number; yaw: number }) => void) | null };
    /** Bietet die Zutat gerade etwas an, das am Controller auf LT liegt? Dann schüttet LT nicht. */
    context?: () => boolean;
    /** „Benutzen“, wo die Welt selbst nichts anbietet (Lager der Fabrik öffnen). */
    benutzen?: (() => void) | undefined;
    /** E, wenn nichts davor liegt: das Bau- und Werkzeugmenü der Fabrik. */
    werkzeuge?: (() => void) | undefined;
    /** Die Figur baut gerade selbst (Fabrik aus der Figurensicht): Klick, „Benutzen“, Ortstafel, Antippen von Figuren, Beutel und
     * Graben ruhen; Laufen, Springen, Zoom, Karte und Menü bleiben. */
    baut?: boolean;
    /** Zusätzliche Einträge der Tastenleiste (nur Tastatur und Maus), etwa „N Bauen“ an der Fabrik. */
    tasten?: readonly { key: string; verb: string; action: null }[] | undefined };
  /** Ort-Kennung (`tisch-brett-1`, `portal-minigolf`, `ort-rathaus`), an der die eigene Figur beim Start steht. */
  arrival?: string | null;
  /** Am Stausee zurück zu Turmbau in 2D (Spielseite). */
  onStauseeFlach?: (() => void) | undefined;
  /** Ein Fenster der Web-App liegt über der Welt: die Steuerung ruht. */
  overlayOpen?: boolean;
  /** Graben am Probegebiet (#2577, D1); fehlt es, ist nirgends etwas zu graben. */
  graben?: DigBinding;
  /** Was andere hier gegraben und gebaut haben, nur zum Ansehen; gilt nicht neben `graben`. */
  gebaut?: ShownWork;
  /** Von hier dorthin, wo alle zusammen bauen; steht im Weltmenü unter „Mitmachen“. */
  onMitbauen?: () => void;
  /** Leuteband (Party, Raum, Stumm/Ausblenden/Melden) aus der Web-App. */
  people?: PeopleBandProps;
  /** Weitere Einträge des Weltmenüs aus der Web-App (Abschnitt „Diese Welt“). */
  menuExtra?: WorldMenuItem[];
  /** Wege woandershin, als Zeilen auf der Hauptseite des Weltmenüs. */
  menuDoors?: WorldMenuItem[];
  /** Öffnet den Stadt-Editor an der Stelle (Stadt-Koordinaten); nur auf dem Desktop gesetzt. */
  onEditCity?: (x: number, z: number) => void;
  /** Fenster der Web-App über der Stadt (Klassenchat in privaten Räumen). */
  chatSlot?: ReactNode;
  /** Eine fremde Figur wurde angetippt bzw. angeklickt (die Web-App setzt das nur in privaten Räumen). */
  onPickFigure?: (memberId: string) => void;
  onJoinRoom?: () => void;
  onCreateRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
}

export interface Remote {
  id: string;
  spec: FigureSpec;
}
/** Sichtweiten und Zellgrößen der Stadt (`SICHT`, `SPARSAM_SICHT`). */
export interface StageSight {
  fern: number;
  nah: number;
  gelaende: number;
  aue: number;
  nebel: readonly [number, number];
  zelleFern: number;
  zelleNah: number;
  zelleAue: number;
}

/** Lage der eigenen Figur in der Szene. */
export interface FigureState {
  pos: [number, number, number];
  yaw: number;
  pitch: number;
}

/** `ground`: Höhen für Bild und Physik, mit der Fabrik daneben. */
export interface ShownWork {
  work: DigWork;
  ground: LiveField;
}

export interface SceneProps {
  gebaut: ShownWork | undefined;
  graben: DigSceneProps | null;
  onLadeschritt?: MutschelbachWorldViewProps['onLadeschritt'];
  werkInhalt?: ReactNode;
  werkBlocker?: readonly Blocker[] | undefined;
  werkSolids?: ((feet: () => { x: number; z: number }, size: number) => LiveSolids) | undefined;
  werkFrei?: readonly Rechteck[] | undefined;
  /** Selbst gewähltes Ziel und was beim Ankommen geschieht. */
  marke: Marke | null;
  onDa: (name: string) => void;
  /** Der Begleiter läuft voraus zum Ziel; der eigene bleibt so lange weg. */
  fuehrt: boolean;
  /** Antippen fremder Figuren: die Szene legt hier die Wahl ab (sie kennt Kamera und Lagen). */
  waehlRef: { current: FigurWahl | null };
  /** Zeile fürs Ereignisband (Aufträge). */
  onMeldung: (text: string) => void;
  welt: Welt;
  spec: FigureSpec;
  transportRef: RefObject<MeshHostTransport<unknown, unknown> | null>;
  remotes: readonly Remote[];
  poseRefs: RefObject<Map<string, RefObject<AvatarPoseRefState>>>;
  /** Fell und Sattel der Pferde der anderen. */
  rossAussehen: RefObject<Map<string, { f: number; s: number }>>;
  onNear: (ort: Ort | null) => void;
  /** Freier Bankplatz in Reichweite (nur ohne Ort in der Nähe und im Stehen). */
  onBank: (platz: Sitzplatz | null) => void;
  /** Der Platz, auf dem die Figur sitzt. */
  sitzRef: RefObject<Sitzplatz | null>;
  onAufstehen: () => void;
  onDistrict: (name: string) => void;
  onMusikOrt: (ort: string | null) => void;
  /** Die Figur schwimmt oder taucht (mit kurzem Nachlauf nach dem Herausspringen). */
  onWasser: (imWasser: boolean) => void;
  /** Die Kamera ist unter dem Wasserspiegel (blauer Schleier). */
  onUnterWasser: (unter: boolean) => void;
  overlayRef: RefObject<boolean>;
  start: { x: number; y?: number; z: number; yaw: number };
  useKey: RefObject<(() => void) | null>;
  /** Gewünschter Kameraabstand (0 = Ich-Ansicht), von Rad, Fingern und Modus-Taste gesetzt. */
  zoomRef: RefObject<number>;
  onSound?: MutschelbachWorldViewProps['onSound'];
  manager: WorldInputManager;
  sozial: SozialLaufzeit;
  warpRef: RefObject<((x: number, z: number, yaw?: number, hoehe?: number) => void) | null>;
  onMap: (eigen: readonly [number, number], andere: readonly (readonly [number, number])[], party: readonly (readonly [number, number])[], yaw: number) => void;
  /** VR-Sitzung (#2161): läuft sie, mit den Bausteinen zum Laufen aller Welten. */
  vr: VrSzene;
  tables?: MutschelbachWorldViewProps['tables'];
  /** Blick auf den Tisch: die Kamera kreist über diesem Tisch statt hinter der Figur. */
  blickRef: RefObject<string | null>;
  onBlickEnde: () => void;
  /** Ort in den Echaz-Auen in Reichweite (#2254). */
  onAuenOrt: (id: AuenOrtId | null) => void;
  dammStufe: number;
  /** Glockenlauf: Parcours im Kirchviertel. */
  parcours: ParcoursSzene;
  /** Minigolf-Park vor dem Nordtor. */
  golf: GolfSzene;
  /** Rübenhügel östlich davon. */
  acker: ReturnType<typeof useRuebenacker>;
  /** Turmplatz vor dem Gartentor. */
  turm: TurmSzene;
  /** Stausee auf der Alb. */
  see: SeeSzene;
  /** Probefahrt auf der Schlittenbahn. */
  schlitten: SchlittenSzene;
  /** Der eigene Drache. */
  drache: DracheSzene;
  /** Das Reitpferd. */
  pferd: PferdSzene;
  folgen: FolgenSzene;
  /** Ein Tor zu einer Nebenwelt (oder zurück) ist in Reichweite. */
  onTor: (tor: TorNah | null) => void;
  /** Greifenreisen (#2409): die Horste, der laufende Flug und was die Szene davon meldet. */
  greif: GreifSzene;
  /** Gasthof, Boot und Stempelrundgang (#2426). */
  mitmachen: MitmachSzene;
  /** Die Mühle an der Echaz (#2452), ihre Geschichte und die Stelle in Reichweite. */
  muehle: { bau: Muehle | null; story: MuehleGeschichte | undefined };
  /** Der Markttag (#2452). */
  markt: { bau: Markt | null; story: MarktGeschichte | undefined };
  glocke: { bau: GlockenOrt | null; story: GlockeGeschichte | undefined };
  frosch: { bau: FroschOrt | null; story: FroschGeschichte | undefined };
  auftraege: { bau: AuftragsBau; anbindung: AuftragAnbindung; lage: Lage }[];
  /** Alle Geschichtsorte dieser Welt und die Stelle in Reichweite. */
  geschichten: { orte: readonly GeschichtsOrt[]; onStelle: (stelle: OrtStelle | null) => void };
  feld: { parzellen: readonly Parzelle[]; eigene: Parzelle | null; beete: FeldflurBindung['beete']; nachbarn: readonly Nachbarfeld[]; onNah: (nah: FeldNah) => void; onNachbar: (id: string | null) => void };
  /** Die Figur hat die Szene gewechselt (`null`: Stadt). */
  onNeben: (id: NebenweltId | null) => void;
}

export interface GolfSzene {
  /** Am Ball: Der Begleiter wartet, sonst säße er vor dem Ball. */
  spielt: boolean;
  apiRef: RefObject<GolfApi>;
  /** Abschlag in Reichweite (oder der eigene liegende Ball). */
  onNah: (nr: number | null) => void;
  /** Eine Reise hat das Spiel am Ball beendet. */
  onAbbruch: () => void;
  onStand: (s: GolfStand) => void;
  onSchlag: (s: Schlag) => void;
  onAusgang: (nr: number, ausgang: Ausgang, runde: Runde) => void;
}

export interface SeeSzene {
  lageRef: RefObject<SeeLage>;
  aktiv: boolean;
  onNah: (nah: boolean) => void;
  onAbbruch: () => void;
}

export interface TurmSzene {
  lageRef: RefObject<TurmLage>;
  /** Läuft eine Runde? Solange ruht die Physik. */
  aktiv: boolean;
  /** Die eigene Figur steht an der Tafel. */
  onNah: (da: boolean) => void;
  /** Eine Reise hat die Runde beendet. */
  onAbbruch: () => void;
}

export interface GreifSzene {
  horste: readonly Horst[];
  flugRef: RefObject<Flug | null>;
  /** Läuft ein Flug? Solange ruht die Physik. */
  fliegt: boolean;
  /** Ein Horst ist in Reichweite. */
  onHorst: (horst: Horst | null) => void;
  /** Der Flug ist vorbei: gelandet oder durch eine Reise abgebrochen. */
  onEnde: (ziel: string | null) => void;
}

export interface MitmachSzene {
  gasthof: Gasthof | null;
  stellen: readonly Stempelstelle[];
  gesammelt: ReadonlySet<string>;
  runde: BootsRunde | null;
  faehren: readonly Faehre[];
  fahrtRef: RefObject<Fahrt | null>;
  /** Läuft eine Bootsfahrt? Solange ruht die Physik. */
  faehrt: boolean;
  /** Läuft das Fest am Gasthof? */
  fest: boolean;
  onStempel: (stelle: Stempelstelle | null) => void;
  onGast: (was: 'tafel' | GastForm | null) => void;
  onAmBoot: (runde: BootsRunde | null) => void;
  /** Die Fahrt ist vorbei: angelegt (`true`) oder durch eine Reise abgebrochen. */
  onFahrtEnde: (angelegt: boolean, ueber?: boolean) => void;
  /** Stocherkahn an der Neckarbrücke (`../../stocherkahn`). */
  stocherkahn: KahnSzene;
}

/** Was die große VR-Tafel zeigt. */
export type VrTafelAnsicht = VrSagenAnsicht | 'ort' | 'greif' | 'reise' | 'reise-land' | 'karte' | 'buch' | 'ziele';

export interface VrSzene {
  presenting: boolean;
  walk: WorldVrWalkApi;
  turn: 'snap' | 'smooth';
  vignette: boolean;
  comfort: RefObject<number | null>;
  /** Ein VR-Fenster ging auf oder zu: der Abzug zählt erst wieder, wenn er losgelassen war. */
  triggerSperre: RefObject<boolean>;
  /** Geflogener Weg und Drehung: daran hängen die VR-Tafeln im Greifenflug. */
  traeger: RefObject<[number, number, number, number]>;
}

/** Zustand der sozialen Funktionen, den die Szene je Bild liest (Refs, kein React-Zustand). */
/** Welche fremde Figur liegt an diesem Punkt (Bildschirmkoordinaten)? */
export type FigurWahl = (clientX: number, clientY: number) => string | null;

export interface SozialLaufzeit {
  blase: RefObject<boolean>;
  ruhe: RefObject<boolean>;
  remoteEmotes: RemoteEmotes;
  ownEmote: RefObject<{ action: string; until: number } | null>;
  fade: (id: string) => RefObject<number>;
  bubbles: PhraseBubbles;
  marks: PointMarks;
  bubbleOverlay: RefObject<HTMLDivElement | null>;
  /** Kennungen (im Raum) der anderen aus der eigenen Party (Stadtplan). */
  partyRef: RefObject<ReadonlySet<string>>;
  /** Eigene Lage als `{ pos }`, für die Reichweite der Namensschilder. */
  ownPoseRef: RefObject<{ pos: readonly number[] }>;
  namesRef: RefObject<ReadonlyMap<string, string>>;
  namenHoehe: RefObject<number>;
  ownId: string | null;
  poseOf: (id: string) => readonly [number, number, number] | null;
  /** Eigene Lage und Blickrichtung der Figur, von der Szene je Bild gesetzt. */
  ownPos: { current: readonly [number, number, number] };
  ownYaw: { current: number };
}

export interface ParcoursSzene {
  apiRef: RefObject<ParcoursApi | null>;
  gefunden: ReadonlySet<string>;
  onMutschel(id: string): void;
  onStand(stand: ParcoursStand): void;
  onEreignis(e: LaufEreignis, spur: readonly (readonly [number, number, number])[]): void;
}
export interface PanelRueckrufe {
  vr?: boolean;
  portals?: MutschelbachWorldViewProps['portals'];
  onUsePortal?: MutschelbachWorldViewProps['onUsePortal'];
  tableStatus?: MutschelbachWorldViewProps['tableStatus'];
  onSitAtTable?: MutschelbachWorldViewProps['onSitAtTable'];
  tables?: MutschelbachWorldViewProps['tables'];
  onBlick?: (ortId: string) => void;
  placeInfo?: MutschelbachWorldViewProps['placeInfo'];
  onPlaceAction?: MutschelbachWorldViewProps['onPlaceAction'];
  onOpenGame?: MutschelbachWorldViewProps['onOpenGame'];
}

export interface PanelModell {
  titel: string;
  untertitel?: string;
  text?: string;
  /** `bleibt`: die Aktion bleibt in der Welt. */
  buttons: { label: string; run: () => void; bleibt?: boolean }[];
}

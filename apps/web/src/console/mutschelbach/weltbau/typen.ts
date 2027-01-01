import type { KenneyBox, KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { AufgeloestesTeil, BasisBlocker, BodenArt, Dichte, FlaechenArt, GelaendeFeld, GelaendeWerkzeug, HausOptionen, PaletteEintrag, RasterModus, Rechteck, Vorlage, WeltBau, AuftragArt, WesenArt, WirkArt } from '@brett-und-blatt/weltbau';

export type Werkzeug = 'wahlen' | 'setzen' | 'haus' | 'strasse' | 'strasseWeg' | 'flaeche' | 'gelaende' | 'vorlage' | 'pipette' | 'gebiet' | 'zaun' | 'fluss' | 'stimmung' | 'leben' | 'auftrag';

export const WERKZEUGE: ReadonlyArray<{ id: Werkzeug; name: string; taste: string; hilfe: string }> = [
  { id: 'wahlen', name: 'Auswählen', taste: '1', hilfe: 'Klicken wählt, Ziehen verschiebt, Ziehen auf freier Fläche zieht ein Lasso, Umschalt fügt hinzu.' },
  { id: 'setzen', name: 'Teil setzen', taste: '2', hilfe: 'Teil in der Palette wählen und in die Stadt klicken. R dreht.' },
  { id: 'haus', name: 'Haus bauen', taste: '3', hilfe: 'Grundriss rechts einstellen, klicken setzt das Haus. R dreht die Tür.' },
  { id: 'strasse', name: 'Straße malen', taste: '4', hilfe: 'Mit gedrückter Maustaste über die Zellen ziehen.' },
  { id: 'strasseWeg', name: 'Straße weg', taste: '5', hilfe: 'Mit gedrückter Maustaste Pflaster wegnehmen.' },
  { id: 'flaeche', name: 'Fläche pflastern', taste: '8', hilfe: 'Rechteck aufziehen: alle freien Zellen bekommen Pflaster. Mit Umschalt wird das Pflaster weggenommen.' },
  { id: 'gelaende', name: 'Gelände formen', taste: '6', hilfe: 'Mit gedrückter Maustaste Gelände formen oder Boden malen; + und − ändern die Pinselgröße, Umschalt senkt beim Anheben.' },
  { id: 'pipette', name: 'Pipette', taste: '9', hilfe: 'Ein Teil anklicken: Es wird zum Teil, das du setzt (Größe und Fest-Eigenschaft inklusive).' },
  { id: 'vorlage', name: 'Vorlage', taste: '7', hilfe: 'Gespeicherte Vorlage stempeln. R dreht.' },
  { id: 'gebiet', name: 'Gebiet malen', taste: '0', hilfe: 'Art wählen und mit gedrückter Maustaste Wiese, Wald oder Feld malen; Umschalt nimmt weg.' },
  { id: 'zaun', name: 'Zaun ziehen', taste: 'z', hilfe: 'Vom Anfang bis zum Ende ziehen.' },
  { id: 'fluss', name: 'Fluss malen', taste: 'u', hilfe: 'Mit gedrückter Maustaste den Lauf ziehen; Kurven und Abzweige entstehen von selbst. Umschalt nimmt weg.' },
  { id: 'stimmung', name: 'Wirkung setzen', taste: 'n', hilfe: 'Wirkung wählen und in die Stadt klicken; Umschalt nimmt die nächste weg.' },
  { id: 'leben', name: 'Bewohner und Tiere', taste: 'l', hilfe: 'Art wählen und dorthin klicken, wo sie leben sollen; Umschalt nimmt weg.' },
  { id: 'auftrag', name: 'Aufträge', taste: 'j', hilfe: 'Art wählen und Stationen in die Stadt klicken; Umschalt nimmt den nächsten Auftrag weg.' },
];

export interface GebietWahl {
  art: FlaechenArt;
  dichte: Dichte;
  /** Pinselradius in Metern. */
  radius: number;
  /** Malen nimmt weg statt zu füllen (auch mit Umschalt). */
  entfernen: boolean;
}

export interface WirkWahl {
  art: WirkArt;
  /** Radius in Metern. */
  radius: number;
  entfernen: boolean;
}

export interface LebenWahl {
  art: WesenArt;
  /** Radius des Reviers in Metern. */
  radius: number;
  anzahl: number;
  /** Satz der Bewohner (Nummer aus `SAETZE`). */
  satz: number;
  entfernen: boolean;
}

export interface AuftragWahl {
  art: AuftragArt;
  titel: number;
  ding: number;
  /** „Wenn geschafft, dann …“: Wirkung an der letzten Station. */
  dann: WirkArt | '';
  /** Auftrag, der gerade Stationen bekommt. */
  aktiv: string | null;
  entfernen: boolean;
}

export type PinselModus = GelaendeWerkzeug | 'rampe';

export interface PinselWahl {
  modus: PinselModus;
  radius: number;
  staerke: number;
  weich: number;
  boden: BodenArt | null;
}

/** Alles, was die 3D-Fläche vom Editor braucht; wird bei jedem Zeichnen aktualisiert (ein Ref, keine Neuzeichnung der Fläche). */
export interface EditorZustand {
  werkzeug: Werkzeug;
  palette: PaletteEintrag | null;
  fest: boolean;
  rotY: KenneyRotY;
  hoehe: number;
  skalaFaktor: number;
  raster: RasterModus;
  haus: Omit<HausOptionen, 'x' | 'z' | 'y'>;
  /** Einstellungen des Gelände-Pinsels. */
  pinsel: PinselWahl;
  /** Einstellungen des Gebiete-Pinsels. */
  gebiet: GebietWahl;
  /** Welche Wirkung ein Klick setzt. */
  wirk: WirkWahl;
  /** Wen ein Klick ansiedelt. */
  leben: LebenWahl;
  /** Wozu ein Klick eine Station setzt. */
  auftrag: AuftragWahl;
  /** Lebendes Höhenfeld (Terraforming); die Fläche ändert es beim Malen. */
  feld: GelaendeFeld;
  /** Höhe des erzeugten Geländes ohne Änderungen. */
  basis: (x: number, z: number) => number;
  vorlage: Vorlage | null;
  viertel: number;
  /** Vorlage beim Stempeln spiegeln. */
  gespiegelt: boolean;
  doc: WeltBau;
  teile: readonly AufgeloestesTeil[];
  boxen: ReadonlyArray<KenneyBox | null>;
  indexVonId: ReadonlyMap<string, number>;
  auswahl: ReadonlySet<string>;
  blocker: readonly BasisBlocker[];
  sperren: readonly Rechteck[];
}

export interface Aktionen {
  /** Auswahl setzen; `additiv` fügt hinzu bzw. nimmt heraus. Ganze Gruppen, wenn `gruppe` wahr ist. */
  auswaehlen(id: string | null, additiv: boolean, gruppe: boolean): void;
  /** Lasso: alle genannten Teile wählen (ersetzt die Auswahl, mit `additiv` kommen sie dazu). */
  auswaehlenViele(ids: readonly string[], additiv: boolean): void;
  verschieben(dx: number, dz: number): void;
  setzenAn(x: number, z: number): void;
  malen(zellen: ReadonlyArray<readonly [number, number]>, weg: boolean): void;
  /** Gebietszellen füllen oder leeren. */
  gebietMalen(zellen: ReadonlyArray<readonly [number, number]>, weg: boolean): void;
  zaunZiehen(von: readonly [number, number], bis: readonly [number, number]): void;
  flussMalen(zellen: ReadonlyArray<readonly [number, number]>, weg: boolean): void;
  /** Wirkung an einen Ort setzen bzw. die nächste dort wegnehmen. */
  wirkungAn(x: number, y: number, z: number, weg: boolean): void;
  /** Revier anlegen bzw. das nächste dort wegnehmen. */
  lebenAn(x: number, y: number, z: number, weg: boolean): void;
  /** Station setzen bzw. den Auftrag dort wegnehmen. */
  stationAn(x: number, y: number, z: number, weg: boolean): void;
  /** Ein Strich am Gelände ist fertig: ins Dokument übernehmen (ein Rückgängig-Schritt). */
  gelaendeFertig(): void;
  /** Pipette: das Teil als Palette-Wahl übernehmen und zum Setzen wechseln. */
  pipette(id: string): void;
  hinweis(text: string | null, weich: boolean): void;
  ort(x: number, z: number): void;
}

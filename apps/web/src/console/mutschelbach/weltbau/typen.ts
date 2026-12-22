import type { KenneyBox, KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { AufgeloestesTeil, BasisBlocker, BodenArt, GelaendeFeld, GelaendeWerkzeug, HausOptionen, PaletteEintrag, RasterModus, Rechteck, Vorlage, WeltBau } from '@brett-und-blatt/weltbau';

export type Werkzeug = 'wahlen' | 'setzen' | 'haus' | 'strasse' | 'strasseWeg' | 'flaeche' | 'gelaende' | 'vorlage' | 'pipette';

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
];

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
  /** Lebendes Höhenfeld (Terraforming); die Fläche ändert es beim Malen. */
  feld: GelaendeFeld;
  /** Höhe des erzeugten Geländes ohne Änderungen. */
  basis: (x: number, z: number) => number;
  vorlage: Vorlage | null;
  viertel: number;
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
  /** Ein Strich am Gelände ist fertig: ins Dokument übernehmen (ein Rückgängig-Schritt). */
  gelaendeFertig(): void;
  /** Pipette: das Teil als Palette-Wahl übernehmen und zum Setzen wechseln. */
  pipette(id: string): void;
  hinweis(text: string | null, weich: boolean): void;
  ort(x: number, z: number): void;
}

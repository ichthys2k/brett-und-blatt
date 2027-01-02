import { bauSperren } from '@brett-und-blatt/world-mutschelbach/bausperren';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { askConfirm, askText, useWorldIntentGuard } from '@brett-und-blatt/ui';
import { MARKT_HALB, ORTE, SPAWN, TORE, TOR_ZELLEN, WELT_ID, WELT_SEED, Kollision, wesenUmgebung } from '@brett-und-blatt/world-mutschelbach';
import { editorStadt, istErsetzt } from '@brett-und-blatt/world-mutschelbach/stadt-ui';
import {
  HAUS_STANDARD,
  BODEN_ARTEN,
  GelaendeFeld,
  ZONE_BUDGET,
  budgetJeZone,
  entferneAuftrag,
  entferneWesen,
  neueStation,
  neuerAuftrag,
  pruefeStadt,
  type Befund,
  AUFTRAEGE_MAX,
  entferneWirkung,
  setzeWesen,
  wesenBei,
  WESEN_MAX,
  setzeStimmung,
  setzeWirkung,
  STIMMUNG_STANDARD,
  wirkungBei,
  WIRKUNGEN_MAX,
  zoneVon,
  type Ablehnung,
  G_MAX_BLOECKE,
  PINSEL_RADIUS_MAX,
  LIMITS,
  STUFE,
  ZELLE,
  RASTER_MODI,
  aendern,
  FLAECHEN_ARTEN,
  aendernViele,
  anwenden,
  flaecheLoeschen,
  flaecheMalen,
  flussMalen,
  neuWuerfeln,
  zaunZwischen,
  type FlaechenArt,
  aufloesen,
  dachFuer,
  drehen,
  winkel,
  drehenAuswahl,
  duplizieren,
  ersetzenModell,
  entfernen,
  gruppeVon,
  istGesperrt,
  gruppieren,
  folgeGelaende,
  folgtDemGelaende,
  reliefMitFeld,
  istLeer,
  leeresBau,
  lesenAusText,
  palette,
  schreiben,
  setzen,
  skalieren,
  sucheInPalette,
  strasseMalen,
  strasseWeg,
  verschieben,
  vorlageAus,
  zuruecksetzen,
  type AufgeloestesTeil,
  type BodenArt,
  type PaletteEintrag,
  type RasterModus,
  type Rechteck,
  type Vorlage,
  type WeltBau,
} from '@brett-und-blatt/weltbau';
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import { HudIconView, MapLayers, Minimap, QuickRing } from '@brett-und-blatt/hud';
import { initialLayers, symbolIcon, toggleLayer, type LayerState, type MinimapPoint } from '@brett-und-blatt/hud/light';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate, paths } from '../../../lib/router';
import { ladeVorlagen, speichereBau, speichereVorlagen } from '../../../lib/weltbauStore';
import { ladeEinladung, merkeEinladung } from '../../../lib/baustelle';
import { ConsoleFrame } from '../../ConsoleFrame';
import { openPartyDialog } from '../../PartyBar';
import { useBauDoc } from './useBauDoc';
import { Leitung } from './Leitung';
import { IconKnopf, PaletteKachel, Schwebe, SCHWEBE, TeilBild } from './Bausteine';
import { farbeFuer, Szene, useZellen } from './Szene';
import { StimmungLade } from './StimmungLade';
import { LebenLade } from './LebenLade';
import { AuftragLade } from './AuftragLade';
import { PruefFenster } from './PruefFenster';
import { leitungsAufruf } from '../../../lib/baustelleLeitung';
import { holeStandardBau, veroeffentlicheStandardBau, zieheStandardBauZurueck, type VeroeffentlichenErgebnis } from '../../../lib/weltbauStandard';
import { aktuellerWeltbauLink, beendeWeltbauTeilen, holeGeteiltenWeltbau, teileWeltbau } from '../../../lib/weltbauTeilen';
import { WERKZEUGE, type Aktionen, type EditorZustand, type GebietWahl, type PinselModus, type PinselWahl, type Werkzeug, type WirkWahl, type LebenWahl, type AuftragWahl } from './typen';
import { grundHoehe, specsFuer, vorschauFuer } from './werkzeuge';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { GrafikRegler } from '@brett-und-blatt/welt3d/grafik';

/*
 * Welt-Editor für Mutschelbach (#2116, E1–E3): Deko setzen und verschieben, Häuser aus Teilen bauen, Stadt umbauen
 * (erzeugte Teile verschieben und löschen, Straßen malen) und das Gelände formen. Nur für den Desktop mit Maus und Tastatur
 * (Entscheidung 20.12.2026). Gespeichert wird je Gerät ein Änderungsdokument (`@brett-und-blatt/weltbau`); die Welt selbst
 * bleibt Code. Die Stadt läuft mit den Änderungen unter `#/mutschelbach`.
 */

const SPERREN: readonly Rechteck[] = (() => {
  const m = (MARKT_HALB + 0.5) * ZELLE;
  const out: Rechteck[] = [{ x0: -m, z0: -m, x1: m, z1: m, name: 'Marktplatz' }, { x0: SPAWN[0] - 3, z0: SPAWN[1] - 3, x1: SPAWN[0] + 3, z1: SPAWN[1] + 3, name: 'Startpunkt' }];
  for (const t of TORE) {
    const br = (TOR_ZELLEN / 2 + 0.5) * ZELLE;
    const tief = 2.5 * ZELLE;
    out.push(t.seite === 'n' || t.seite === 's' ? { x0: t.x - br, z0: t.z - tief, x1: t.x + br, z1: t.z + tief, name: t.name } : { x0: t.x - tief, z0: t.z - br, x1: t.x + tief, z1: t.z + br, name: t.name });
  }
  for (const o of ORTE) out.push({ x0: o.x - 2.5, z0: o.z - 2.5, x1: o.x + 2.5, z1: o.z + 2.5, name: o.name });
  // Ganz gesperrte Flächen (Minigolf-Park): Der Server nimmt dort nichts an, der Editor sagt es vorher.
  out.push(...bauSperren().filter((s) => s.ganz));
  return out;
})();

const TASTEN: ReadonlyArray<[string, string]> = [
  ['Rechte Maustaste ziehen', 'Kamera drehen'],
  ['Mittlere Maustaste ziehen', 'Kamera schieben'],
  ['Mausrad', 'Zoom'],
  ['Pfeile', 'Kamera schieben (Umschalt schneller)'],
  [', / .', 'Kamera drehen'],
  ['Q W E / A S D / Y X C', 'Werkzeuge der Fußleiste (Tastenraster)'],
  ['1 bis 7', 'Werkzeug wählen'],
  ['R / Umschalt+R', 'Drehen (Schrittweite wählbar, Gradzahl frei eingeben)'],
  ['+ / − (Gelände)', 'Pinselgröße'],
  ['Umschalt beim Anheben', 'Absenken'],
  ['Bild ↑ / Bild ↓', 'Höher / tiefer um eine halbe Zelle'],
  ['+ / −', 'Größer / kleiner'],
  ['Entf', 'Auswahl löschen'],
  ['Strg+D', 'Auswahl kopieren'],
  ['Strg+Z / Strg+Y', 'Rückgängig / Wiederholen'],
  ['F', 'Schnellring an der Maus'],
  ['Esc', 'Zurück zum Auswählen'],
];

const glyph = (name: string) => ({ kind: 'glyph' as const, name });
/** Symbole der Fußleiste je Werkzeug aus dem Symbolsatz „Befehle“. */
const WERKZEUG_SYMBOL: Record<Werkzeug, string> = { wahlen: 'auswaehlen', setzen: 'kopieren', haus: 'haus', strasse: 'strasse', strasseWeg: 'loeschen', flaeche: 'flaeche', gelaende: 'gelaende', vorlage: 'vorlage', pipette: 'pipette', gebiet: 'blatt', zaun: 'mauer', fluss: 'welle', stimmung: 'wetter', leben: 'pfote', auftrag: 'stern' };

const PINSEL_MODI: ReadonlyArray<{ id: PinselModus; name: string; symbol: string }> = [
  { id: 'heben', name: 'Anheben', symbol: 'hoeher' },
  { id: 'senken', name: 'Absenken', symbol: 'tiefer' },
  { id: 'glaetten', name: 'Glätten', symbol: 'glaetten' },
  { id: 'einebnen', name: 'Einebnen (auf die Höhe am Anfang des Strichs)', symbol: 'einebnen' },
  { id: 'rampe', name: 'Rampe (von A nach B ziehen)', symbol: 'rampe' },
  { id: 'boden', name: 'Boden malen', symbol: 'boden' },
];

const BODEN_FARBEN: Record<BodenArt, { name: string; farbe: string }> = {
  wiese: { name: 'Wiese', farbe: '#7fc46b' },
  acker: { name: 'Acker', farbe: '#cfb06a' },
  sand: { name: 'Sand', farbe: '#d8c690' },
  fels: { name: 'Fels', farbe: '#908c85' },
  weg: { name: 'Weg', farbe: '#b99766' },
};

/** Karten-Ebenen des Editors: je Farbe eine Bedeutung. */
const EBENEN = [
  { id: 'teile', label: 'Teile der Stadt', color: '#c98644', icon: symbolIcon('haus') },
  { id: 'auswahl', label: 'Auswahl', color: '#d2562f', icon: symbolIcon('stern') },
] as const;

const ABLEHNUNG: Record<Ablehnung, string> = {
  stopp: 'Gerade ist Baustopp: deine Änderung wurde nicht übernommen.',
  budget: `Diese Zone ist voll (${ZONE_BUDGET} Punkte). Baue daneben weiter oder räume etwas weg.`,
  voll: 'Die Baustelle ist voll. Räume etwas weg.',
  sperre: 'Hier ist frei zu halten (Startplatz, Tor oder Portal).',
  ungueltig: 'Diese Änderung konnte nicht übernommen werden.',
};

/** Maus ab 1024 px, oder Finger ab iPad-Breite (#2116). */
const GERAET = '(pointer: fine) and (min-width: 1024px), (pointer: coarse) and (min-width: 744px) and (min-height: 600px)';

function istDesktop(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(GERAET).matches;
}

const knopf = (aktiv = false): React.CSSProperties => ({
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid rgba(128,128,128,.45)',
  background: aktiv ? '#2f7bff' : 'rgba(128,128,128,.14)',
  color: aktiv ? '#fff' : 'inherit',
  font: '600 13px system-ui',
  cursor: 'pointer',
});
const feld: React.CSSProperties = { padding: '4px 6px', borderRadius: 6, border: '1px solid rgba(128,128,128,.45)', background: 'transparent', color: 'inherit', font: '13px system-ui' };

export function ConsoleWeltbau({ geteilt, start, einladung }: { geteilt?: string; start?: { x: number; z: number }; einladung?: string } = {}) {
  useWorldIntentGuard();
  const [desktop, setDesktop] = useState(istDesktop);
  useEffect(() => {
    const mq = window.matchMedia(GERAET);
    const f = () => setDesktop(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  if (!desktop) {
    return (
      <ConsoleFrame tab={null}>
        <p style={{ padding: 24, font: '16px/1.5 system-ui' }}>Der Welt-Editor braucht einen größeren Bildschirm: einen Computer mit Maus oder ein Tablet wie das iPad. Die Stadt selbst kannst du auch auf dem Handy ansehen und begehen.</p>
        <button type="button" style={knopf()} onClick={() => navigate(paths.mutschelbachKenney)}>
          Zur Stadt
        </button>
      </ConsoleFrame>
    );
  }
  return <Baustellenwahl geteilt={geteilt} {...(start ? { start } : {})} {...(einladung ? { einladung } : {})} />;
}

/** Mit Einladung baut man an der gemeinsamen Stadt, sonst für sich auf diesem Gerät. */
function Baustellenwahl({ geteilt, start, einladung }: { geteilt?: string; start?: { x: number; z: number }; einladung?: string }) {
  const [token, setToken] = useState(() => einladung ?? ladeEinladung());
  useEffect(() => {
    if (!einladung) return;
    merkeEinladung(einladung);
    setToken(einladung);
    // Der Link verschwindet aus der Adresszeile, damit er nicht versehentlich weitergegeben wird.
    navigate(paths.mutschelbachBau);
  }, [einladung]);
  const verlasse = () => {
    merkeEinladung(null);
    setToken(null);
  };
  return <Editor key={token ?? 'allein'} geteilt={geteilt} {...(start ? { start } : {})} einladung={geteilt ? null : token} onVerlassen={verlasse} />;
}

function Editor({ geteilt, start, einladung, onVerlassen }: { geteilt?: string; start?: { x: number; z: number }; einladung: string | null; onVerlassen: () => void }) {
  // Dieselbe Stadt, die auch gespielt wird; die Änderungen liegen darüber.
  const welt = useMemo(() => editorStadt(window.location.hash), []);
  const bau = useBauDoc(einladung);
  const { doc, live } = bau;
  // Ein lebendes Höhenfeld: die Fläche malt hinein; Rückgängig, Import und Laden bringen es auf den Stand des Dokuments.
  const [hoehenFeld] = useState(() => GelaendeFeld.ausDoc(doc.gelaende));
  const feldStand = useRef(doc.gelaende);
  const relief = useMemo(() => reliefMitFeld(welt.relief, hoehenFeld), [welt, hoehenFeld]);
  const angew = useMemo(() => {
    if (doc.gelaende !== feldStand.current) {
      feldStand.current = doc.gelaende;
      hoehenFeld.lade(doc.gelaende);
    }
    const r = anwenden(welt.teile, welt.blocker, doc, relief.y);
    return { ...r, teile: folgeGelaende(r.teile, hoehenFeld, folgtDemGelaende(doc.bewegt)) };
  }, [welt, doc, hoehenFeld, relief]);
  // Die alten Häuser der Brettgasse sind nur noch Hindernis (`StadtBauten` zeichnet die neuen): nicht zeigen, nicht wählen.
  const sichtbar = useMemo(() => angew.teile.filter((t) => !istErsetzt(t)), [angew]);
  const boxen = useMemo(() => angew.teile.map((t) => (hasKenneyModel(t) && !istErsetzt(t) ? placementBox(t) : null)), [angew]);
  const karte = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const b of boxen) {
      if (!b) continue;
      minX = Math.min(minX, b.min[0]); maxX = Math.max(maxX, b.max[0]); minZ = Math.min(minZ, b.min[2]); maxZ = Math.max(maxZ, b.max[2]);
    }
    if (!Number.isFinite(minX)) { minX = -50; maxX = 50; minZ = -50; maxZ = 50; }
    return { minX, maxX, minZ, maxZ };
  }, [boxen]);
  const indexVonId = useMemo(() => new Map(angew.teile.map((t, i) => [t.id, i] as const)), [angew]);
  const zellen = useZellen(sichtbar);

  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('wahlen');
  const [tab, setTab] = useState<'teile' | 'haus' | 'gelaende' | 'natur' | 'stimmung' | 'leben' | 'auftrag' | 'vorlagen'>('teile');
  const [schublade, setSchublade] = useState<'teile' | 'haus' | 'gelaende' | 'natur' | 'stimmung' | 'leben' | 'auftrag' | 'vorlagen' | null>('teile');
  const [gebiet, setGebiet] = useState<GebietWahl>({ art: 'wiese', dichte: 2, radius: 6, entfernen: false });
  const [wirk, setWirk] = useState<WirkWahl>({ art: 'schmetterlinge', radius: 6, entfernen: false });
  const [leben, setLeben] = useState<LebenWahl>({ art: 'bewohner', radius: 6, anzahl: 1, satz: 0, entfernen: false });
  const [auftrag, setAuftrag] = useState<AuftragWahl>({ art: 'rundgang', titel: 0, ding: 0, dann: '', aktiv: null, entfernen: false });
  const [menue, setMenue] = useState(false);
  const [befunde, setBefunde] = useState<Befund[] | null>(null);
  const [karteOffen, setKarteOffen] = useState(true);
  const [paletteWahl, setPaletteWahl] = useState<PaletteEintrag | null>(null);
  const [fest, setFest] = useState(true);
  const [rotY, setRotY] = useState<KenneyRotY>(0);
  // Schrittweite beim Drehen (R, Umschalt+R andersherum); freie Werte über das Gradfeld.
  const [drehSchritt, setDrehSchritt] = useState(15);
  const [hoehe, setHoehe] = useState(0);
  const [skalaFaktor, setSkalaFaktor] = useState(1);
  const [raster, setRaster] = useState<RasterModus>('zelle');
  const [haus, setHaus] = useState(HAUS_STANDARD);
  const [pinsel, setPinsel] = useState<PinselWahl>({ modus: 'heben', radius: 8, staerke: 0.5, weich: 0.6, boden: 'wiese' });
  const [vorlagen, setVorlagen] = useState<Vorlage[]>(() => ladeVorlagen());
  const [vorlageId, setVorlageId] = useState<string | null>(null);
  const [viertel, setViertel] = useState(0);
  const [gespiegelt, setGespiegelt] = useState(false);
  const [suche, setSuche] = useState('');
  const [offen, setOffen] = useState<ReadonlySet<string>>(new Set(['Wände']));
  const [hinweis, setHinweis] = useState<{ text: string; weich: boolean } | null>(null);
  const [ebenen, setEbenen] = useState<LayerState>(() => initialLayers(EBENEN));
  const [ringMitte, setRingMitte] = useState<{ x: number; y: number } | null>(null);
  const zeigerRef = useRef({ x: 600, y: 400 });
  useEffect(() => {
    const f = (e: PointerEvent) => void (zeigerRef.current = { x: e.clientX, y: e.clientY });
    window.addEventListener('pointermove', f, { passive: true });
    return () => window.removeEventListener('pointermove', f);
  }, []);
  const [gespeichert, setGespeichert] = useState<'ja' | 'nein' | 'zugross'>('ja');
  const [meldung, setMeldung] = useState<string | null>(null);
  const [kameraZiel, setKameraZiel] = useState<{ x: number; z: number; dist: number; nonce: number } | null>(start ? { x: start.x, z: start.z, dist: 40, nonce: 1 } : null);
  const koordRef = useRef<HTMLSpanElement>(null);
  const [zeigerZone, setZeigerZone] = useState('0,0');
  const [leitungOffen, setLeitungOffen] = useState(false);
  const budget = useMemo(() => (bau.gemeinsam ? budgetJeZone(doc.neu, doc.flaechen ?? [], doc.wirkungen ?? [], doc.wesen ?? [], doc.auftraege ?? []) : null), [bau.gemeinsam, doc.neu, doc.flaechen, doc.wirkungen, doc.wesen, doc.auftraege]);
  const umgebung = useMemo(() => wesenUmgebung({ kollision: new Kollision(angew.blocker), relief, teile: angew.teile }), [angew, relief]);
  useEffect(() => {
    if (live?.abgelehnt) setMeldung(ABLEHNUNG[live.abgelehnt.grund]);
  }, [live?.abgelehnt]);
  const dateiRef = useRef<HTMLInputElement>(null);

  const vorlage = vorlagen.find((v) => v.id === vorlageId) ?? null;
  const sel = useMemo(() => {
    const set = new Set(auswahl);
    return angew.teile.filter((t) => set.has(t.id));
  }, [angew, auswahl]);

  const zustand = useRef<EditorZustand>(null as unknown as EditorZustand);
  zustand.current = { werkzeug, palette: paletteWahl, fest, rotY, hoehe, skalaFaktor, raster, haus, pinsel, gebiet, wirk, leben, auftrag, feld: hoehenFeld, basis: welt.relief.y, vorlage, viertel, gespiegelt, doc, teile: angew.teile, boxen, indexVonId, auswahl: new Set(auswahl), blocker: angew.blocker, sperren: SPERREN };
  const punkte = useMemo<MinimapPoint[]>(() => {
    const gewaehlt = new Set(auswahl);
    const out: MinimapPoint[] = [];
    angew.teile.forEach((t, i) => {
      const b = boxen[i];
      if (!b) return;
      const gew = gewaehlt.has(t.id);
      if (gew ? !ebenen.auswahl : !ebenen.teile) return;
      out.push({ id: t.id, kind: gew ? 'selected' : 'item', x: (b.min[0] + b.max[0]) / 2, z: (b.min[2] + b.max[2]) / 2 });
    });
    return out;
  }, [angew, boxen, auswahl, ebenen]);
  const neuste = useRef({ doc, angew, auswahl, sel });
  neuste.current = { doc, angew, auswahl, sel };

  // Speichern (verzögert) und Hinweis bei zu großem Dokument.
  useEffect(() => {
    // Die gemeinsame Stadt liegt auf dem Server; der eigene Bau dieses Geräts bleibt unberührt.
    if (bau.gemeinsam) return;
    const id = window.setTimeout(() => {
      if (schreiben(doc) === null) setGespeichert('zugross');
      else setGespeichert(speichereBau(doc) ? 'ja' : 'nein');
    }, 400);
    setGespeichert((g) => (g === 'zugross' ? g : 'nein'));
    return () => window.clearTimeout(id);
  }, [doc]);
  useEffect(() => speichereVorlagen(vorlagen), [vorlagen]);

  const uebernimm = (next: WeltBau) => {
    if (next === neuste.current.doc) return;
    neuste.current.doc = next;
    bau.setze(next);
  };
  const wende = (f: (d: WeltBau) => WeltBau) => uebernimm(f(neuste.current.doc));

  const aktionen = useRef<Aktionen>(null as unknown as Aktionen);
  aktionen.current = {
    auswaehlen(id, additiv, gruppe) {
      if (id === null) return setAuswahl([]);
      const { doc: d, angew: a } = neuste.current;
      const teil = a.teile.find((x) => x.id === id);
      // Gesperrte Teile lassen sich nicht wählen.
      if (teil && istGesperrt(teil)) return additiv ? undefined : setAuswahl([]);
      const ids = gruppe && teil ? gruppeVon(d, a.teile, teil).map((x) => x.id) : [id];
      setAuswahl((alt) => {
        if (!additiv) return alt.includes(id) && alt.length > 0 && ids.every((i) => alt.includes(i)) ? alt : ids;
        return ids.every((i) => alt.includes(i)) ? alt.filter((i) => !ids.includes(i)) : [...new Set([...alt, ...ids])];
      });
    },
    auswaehlenViele(alle, additiv) {
      const gesperrt = new Set(neuste.current.angew.teile.filter(istGesperrt).map((t) => t.id));
      const ids = alle.filter((id) => !gesperrt.has(id));
      setAuswahl((alt) => (additiv ? [...new Set([...alt, ...ids])] : [...ids]));
    },
    verschieben(dx, dz) {
      wende((d) => verschieben(d, neuste.current.sel, dx, 0, dz));
    },
    setzenAn(x, zz) {
      const z = zustand.current;
      const v = vorschauFuer(z, x, zz);
      if (v.specs.length === 0) return setHinweis({ text: z.werkzeug === 'setzen' ? 'Erst ein Teil in der Palette wählen.' : 'Erst eine Vorlage wählen.', weich: true });
      if (v.hinweise.some((h) => h.art === 'hart')) return;
      const gruppe = z.werkzeug === 'haus' ? 'Haus' : z.werkzeug === 'vorlage' ? (z.vorlage?.name ?? 'Vorlage') : undefined;
      const r = setzen(neuste.current.doc, specsFuer(z, x, zz), gruppe);
      if (r.ids.length === 0) return setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.neu} neue Teile.`);
      if (r.voll) setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.neu} neue Teile; nicht alles wurde gesetzt.`);
      uebernimm(r.doc);
    },
    malen(zs, weg) {
      const teile = neuste.current.angew.teile;
      if (weg) {
        const ziel = strasseWeg(teile, zs);
        if (ziel.length > 0) wende((d) => entfernen(d, ziel));
      } else {
        const specs = strasseMalen(teile, zs);
        if (specs.length > 0) {
          const r = setzen(neuste.current.doc, specs);
          if (r.voll) setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.neu} neue Teile.`);
          uebernimm(r.doc);
        }
      }
    },
    wirkungAn(x, y, z, weg) {
      const d = neuste.current.doc;
      if (weg) {
        const w = wirkungBei(d, x, z, 8);
        if (w) uebernimm(entferneWirkung(d, w.id));
        return;
      }
      const next = setzeWirkung(d, zustand.current.wirk.art, [x, y, z], zustand.current.wirk.radius);
      if (!next) return setMeldung(`Obergrenze erreicht: höchstens ${WIRKUNGEN_MAX} Wirkungen.`);
      uebernimm(next);
    },
    lebenAn(x, y, z, weg) {
      const d = neuste.current.doc;
      if (weg) {
        const w = wesenBei(d, x, z, 8);
        if (w) uebernimm(entferneWesen(d, w.id));
        return;
      }
      const l = zustand.current.leben;
      const next = setzeWesen(d, l.art, [x, y, z], l.radius, l.anzahl, l.satz);
      if (!next) return setMeldung(`Obergrenze erreicht: höchstens ${WESEN_MAX} Reviere.`);
      uebernimm(next);
    },
    stationAn(x, y, z, weg) {
      const d = neuste.current.doc;
      const a = zustand.current.auftrag;
      if (weg) {
        const nah = (d.auftraege ?? []).map((q) => ({ q, m: Math.min(...q.s.map((p) => Math.hypot(p[0] - x, p[2] - z))) })).sort((l, r) => l.m - r.m)[0];
        if (nah && nah.m < 8) {
          uebernimm(entferneAuftrag(d, nah.q.id));
          if (a.aktiv === nah.q.id) setAuftrag({ ...a, aktiv: null });
        }
        return;
      }
      const mehr = a.aktiv ? neueStation(d, a.aktiv, [x, y, z]) : null;
      if (mehr) return uebernimm(mehr);
      // Der gewählte Auftrag ist voll: Er bleibt, ein neuer beginnt erst auf Wunsch.
      if (a.aktiv && d.auftraege?.some((q) => q.id === a.aktiv)) return setMeldung('Dieser Auftrag hat alle Stationen. „Neuer Auftrag“ beginnt den nächsten.');
      const neu = neuerAuftrag(d, { a: a.art, t: a.titel, d: a.ding, ...(a.dann ? { w: a.dann } : {}) }, [x, y, z]);
      if (!neu) return setMeldung(`Obergrenze erreicht: höchstens ${AUFTRAEGE_MAX} Aufträge.`);
      setAuftrag({ ...a, aktiv: neu.id });
      uebernimm(neu.doc);
    },
    gebietMalen(zellen, weg) {
      const d = neuste.current.doc;
      if (weg) return uebernimm(flaecheLoeschen(d, zellen));
      const r = flaecheMalen(d, zellen, zustand.current.gebiet.art, zustand.current.gebiet.dichte);
      if (r.voll) setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.flaechen} Gebietsfelder.`);
      uebernimm(r.doc);
    },
    zaunZiehen(von, bis) {
      const z = zustand.current;
      const specs = zaunZwischen(z.teile, von, bis, (x, zz) => grundHoehe(z, x, zz));
      if (specs.length === 0) return;
      const r = setzen(neuste.current.doc, specs);
      if (r.voll) setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.neu} neue Teile.`);
      uebernimm(r.doc);
    },
    flussMalen(zellen, weg) {
      const z = zustand.current;
      const a = flussMalen(z.teile, zellen, weg, (x, zz) => grundHoehe(z, x, zz));
      let d = a.entfernen.length > 0 ? entfernen(neuste.current.doc, a.entfernen) : neuste.current.doc;
      if (a.aendern.length > 0) d = aendernViele(d, a.aendern);
      if (a.setzen.length > 0) {
        const r = setzen(d, a.setzen);
        if (r.voll) setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.neu} neue Teile.`);
        d = r.doc;
      }
      uebernimm(d);
    },
    gelaendeFertig() {
      const g = hoehenFeld.zuDoc();
      feldStand.current = g;
      wende((d) => {
        const next = { ...d };
        if (g) next.gelaende = g;
        else delete next.gelaende;
        return next;
      });
      if (hoehenFeld.anzahlBloecke >= G_MAX_BLOECKE) setMeldung('Obergrenze für Geländeänderungen erreicht.');
    },
    pipette(id) {
      const t = neuste.current.angew.teile.find((x) => x.id === id);
      if (!t) return;
      setPaletteWahl({ kit: t.kit, model: t.model, name: t.model, skala: t.scale ?? 1, fest: !!t.solid });
      setFest(!!t.solid);
      setWerkzeug('setzen');
    },
    hinweis(text, weich) {
      setHinweis(text ? { text, weich } : null);
    },
    ort(x, zz) {
      bau.zeiger(x, grundHoehe(zustand.current, x, zz), zz);
      if (bau.gemeinsam) setZeigerZone(zoneVon(x, zz));
      if (koordRef.current) koordRef.current.textContent = `x ${x.toFixed(1)} · z ${zz.toFixed(1)}`;
    },
  };

  const loeschen = () => {
    if (neuste.current.sel.length > 0) {
      wende((d) => entfernen(d, neuste.current.sel));
      setAuswahl([]);
    }
  };
  const kopieren = () => {
    const s = neuste.current.sel;
    if (s.length === 0) return;
    const r = duplizieren(neuste.current.doc, s, ZELLE, ZELLE);
    if (r.voll) setMeldung(`Obergrenze erreicht: höchstens ${LIMITS.neu} neue Teile.`);
    uebernimm(r.doc);
    setAuswahl(r.ids);
  };
  const drehenAktion = (richtung: 1 | -1 = 1) => {
    const w = zustand.current.werkzeug;
    if (w === 'wahlen') {
      if (neuste.current.sel.length > 0) wende((d) => drehenAuswahl(d, neuste.current.sel, richtung * drehSchritt));
    } else if (w === 'haus') {
      setHaus((h) => ({ ...h, tuer: ({ n: 'o', o: 's', s: 'w', w: 'n' } as const)[h.tuer] }));
    } else if (w === 'vorlage') setViertel((n) => (n + 1) % 4);
    else setRotY((r) => drehen(r, richtung, drehSchritt));
  };
  /** Gradzahl aus dem Feld: Bei einer Auswahl dreht sie sich so, dass das erste Teil genau diesen Winkel hat. */
  const setzeWinkel = (text: string) => {
    const grad = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(grad)) return;
    if (zustand.current.werkzeug !== 'wahlen') return setRotY(winkel(grad));
    const erstes = neuste.current.sel[0];
    if (!erstes) return;
    const delta = winkel(grad - (erstes.rotY ?? 0));
    if (delta !== 0) wende((d) => drehenAuswahl(d, neuste.current.sel, delta));
  };
  const hoeherTiefer = (richtung: 1 | -1) => {
    if (zustand.current.werkzeug === 'wahlen') {
      if (neuste.current.sel.length > 0) wende((d) => verschieben(d, neuste.current.sel, 0, richtung * STUFE, 0));
    } else setHoehe((h) => Math.max(0, Math.round((h + richtung * STUFE) * 100) / 100));
  };
  const groesserKleiner = (f: number) => {
    if (zustand.current.werkzeug === 'gelaende') {
      setPinsel((p) => ({ ...p, radius: Math.max(1, Math.min(PINSEL_RADIUS_MAX, Math.round((p.radius * f + (f > 1 ? 0.5 : -0.5)) * 2) / 2)) }));
    } else if (zustand.current.werkzeug === 'wahlen') {
      if (neuste.current.sel.length > 0) wende((d) => skalieren(d, neuste.current.sel, f));
    } else setSkalaFaktor((s) => Math.max(0.25, Math.min(8, Math.round(s * f * 100) / 100)));
  };

  useEffect(() => {
    const tasten = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) bau.vor();
        else bau.zurueck();
      } else if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        bau.vor();
      } else if ((e.ctrlKey || e.metaKey) && k === 'd') {
        e.preventDefault();
        kopieren();
      } else if ((e.ctrlKey || e.metaKey) && k === 's') {
        e.preventDefault();
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (k === 'f') {
        setRingMitte({ ...zeigerRef.current });
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        loeschen();
      } else if (k === 'r') drehenAktion(e.shiftKey ? -1 : 1);
      else if (k === 'pageup') {
        e.preventDefault();
        hoeherTiefer(1);
      } else if (k === 'pagedown') {
        e.preventDefault();
        hoeherTiefer(-1);
      } else if (k === '+' || k === '=') groesserKleiner(1.1);
      else if (k === '-') groesserKleiner(1 / 1.1);
      else if (k === 'escape') {
        setWerkzeug('wahlen');
        setAuswahl([]);
      } else {
        const w = WERKZEUGE.find((x) => x.taste === k);
        if (w) setWerkzeug(w.id);
        const lade = w?.id === 'gelaende' ? 'gelaende' : w?.id === 'gebiet' || w?.id === 'zaun' || w?.id === 'fluss' ? 'natur' : w?.id === 'stimmung' ? 'stimmung' : w?.id === 'leben' ? 'leben' : w?.id === 'auftrag' ? 'auftrag' : null;
        if (lade) {
          setTab(lade);
          setSchublade(lade);
        }
      }
    };
    window.addEventListener('keydown', tasten);
    return () => window.removeEventListener('keydown', tasten);
    // Die Handler lesen alles über Refs; einmal anmelden genügt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wahl = (e: PaletteEintrag) => {
    setPaletteWahl(e);
    setFest(e.fest);
    setSkalaFaktor(1);
    setRotY(0);
    setWerkzeug('setzen');
  };

  const kategorien = useMemo(() => palette(), []);
  const treffer = useMemo(() => sucheInPalette(suche), [suche]);

  const exportieren = () => {
    const text = schreiben(doc);
    if (text === null) return setMeldung('Das Dokument ist zu groß zum Exportieren.');
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `mutschelbach-bau-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importieren = async (datei: File | undefined) => {
    if (!datei) return;
    const text = await datei.text();
    const r = lesenAusText(text, WELT_ID, WELT_SEED);
    if (istLeer(r.doc) && r.doc.gruppen.length === 0) return setMeldung('Die Datei enthält keinen Mutschelbach-Bau (oder ist leer).');
    if (!(await askConfirm({ title: 'Bau aus Datei laden?', text: `Der aktuelle Bau wird ersetzt (Rückgängig bringt ihn zurück). ${r.doc.neu.length} neue Teile, ${r.doc.weg.length} entfernte${r.verworfen ? `; ${r.verworfen} Einträge konnten nicht gelesen werden` : ''}.`, action: 'Laden' }))) return;
    uebernimm(r.doc);
    setAuswahl([]);
  };
  const [teilLink, setTeilLink] = useState<string | null>(() => aktuellerWeltbauLink());
  const [teilt, setTeilt] = useState(false);
  const teilen = async () => {
    if (teilt) return;
    if (istLeer(doc)) return setMeldung('Es gibt noch keine Änderungen zum Teilen.');
    if (!(await askConfirm({ title: 'Bau per Link teilen?', text: 'Dein Bau wird verschlüsselt auf dem Server abgelegt; nur wer den Link kennt, kann ihn ansehen und als eigenen laden. Du kannst das Teilen jederzeit beenden. Gib den Link nur Menschen, die du kennst.', action: 'Teilen' }))) return;
    setTeilt(true);
    try {
      const link = await teileWeltbau(doc);
      setTeilLink(link);
      try {
        await navigator.clipboard.writeText(link);
        setMeldung('Link kopiert. Er zeigt immer den zuletzt geteilten Stand; „Teilen“ aktualisiert ihn.');
      } catch {
        setMeldung(`Link: ${link}`);
      }
    } catch (e) {
      setMeldung(e instanceof Error && e.message === 'gross' ? 'Der Bau ist zu groß zum Teilen.' : 'Teilen hat nicht geklappt (kein Server oder keine Verbindung).');
    } finally {
      setTeilt(false);
    }
  };
  const teilenBeenden = async () => {
    if (!(await askConfirm({ title: 'Teilen beenden?', text: 'Der Link funktioniert danach nicht mehr; der Bau wird auf dem Server gelöscht. Dein eigener Bau bleibt.', action: 'Beenden' }))) return;
    try {
      await beendeWeltbauTeilen();
      setTeilLink(null);
      setMeldung('Der Link ist abgeschaltet.');
    } catch {
      setMeldung('Beenden hat nicht geklappt (keine Verbindung). Bitte später noch einmal versuchen.');
    }
  };
  useEffect(() => {
    if (!geteilt) return;
    let aktiv = true;
    void holeGeteiltenWeltbau(geteilt).then(async (r) => {
      if (!aktiv) return;
      if (r === 'missing') return setMeldung('Diesen geteilten Bau gibt es nicht (mehr).');
      if (r === 'error' || (istLeer(r.doc) && r.doc.gruppen.length === 0)) return setMeldung('Der geteilte Bau konnte nicht gelesen werden.');
      if (!(await askConfirm({ title: 'Geteilten Bau laden?', text: `Jemand hat dir einen Bau geschickt: ${r.doc.neu.length} neue Teile, ${r.doc.weg.length} entfernte. Er ersetzt deinen aktuellen Bau (Rückgängig bringt ihn zurück).`, action: 'Laden' }))) return;
      uebernimm(r.doc);
      setAuswahl([]);
      navigate(paths.mutschelbachBau);
    });
    return () => {
      aktiv = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geteilt]);
  const meldeErgebnis = (r: VeroeffentlichenErgebnis, ok: string) =>
    setMeldung(r === 'ok' ? ok : r === 'schluessel' ? 'Der Betreiber-Schlüssel stimmt nicht (oder die Funktion ist auf dem Server aus).' : r === 'gross' ? 'Der Bau ist zu groß zum Veröffentlichen.' : 'Das hat nicht geklappt (keine Verbindung).');
  const veroeffentlichen = async () => {
    if (istLeer(doc)) return setMeldung('Es gibt noch keine Änderungen zum Veröffentlichen.');
    if (!(await askConfirm({ title: 'Für alle veröffentlichen?', text: 'Dieser Bau ersetzt die Stadt Mutschelbach für alle, auch alles, was auf der gemeinsamen Baustelle gebaut wurde (der alte Stand bleibt 14 Tage als Sicherung unter „Baustelle leiten“). Das darf nur der Betreiber.', action: 'Weiter' }))) return;
    const schluessel = await askText({ title: 'Betreiber-Schlüssel', text: 'Wird nur für diese Anfrage gesendet und nicht gespeichert.', action: 'Veröffentlichen', secret: true });
    if (!schluessel) return;
    const r = await veroeffentlicheStandardBau(doc, schluessel);
    if (r !== 'ok') return meldeErgebnis(r, '');
    // Läuft die gemeinsame Baustelle, ist sie die Stadt, die alle sehen: Der Stand muss dort ankommen (404: Schalter aus).
    const b = await leitungsAufruf(schluessel, { action: 'uebernehmen' });
    if (b.ok) return setMeldung('Veröffentlicht. Die Stadt ist jetzt für alle auf diesem Stand.');
    if (b.status === 404) return setMeldung('Veröffentlicht. Alle sehen die Stadt beim nächsten Laden der Welt.');
    setMeldung('Gespeichert, aber noch nicht in der gemeinsamen Stadt angekommen. Bitte noch einmal veröffentlichen.');
  };
  const standardLaden = async () => {
    const r = await holeStandardBau();
    if (!r) return setMeldung('Es ist noch nichts für alle veröffentlicht.');
    if (!(await askConfirm({ title: 'Veröffentlichten Stand laden?', text: `Du holst die Stadt, wie alle sie sehen (${r.doc.neu.length} neue Teile, ${r.doc.weg.length} entfernte), als deinen Bau. Dein aktueller Bau wird ersetzt (Rückgängig bringt ihn zurück).`, action: 'Laden' }))) return;
    uebernimm(r.doc);
    setAuswahl([]);
  };
  const zurueckziehen = async () => {
    if (!(await askConfirm({ title: 'Veröffentlichung zurückziehen?', text: 'Die veröffentlichte Datei wird gelöscht. Die gemeinsame Baustelle bleibt, wie sie ist.', action: 'Weiter', danger: true }))) return;
    const schluessel = await askText({ title: 'Betreiber-Schlüssel', text: 'Wird nur für diese Anfrage gesendet und nicht gespeichert.', action: 'Zurückziehen', secret: true });
    if (!schluessel) return;
    meldeErgebnis(await zieheStandardBauZurueck(schluessel), 'Zurückgezogen.');
  };
  const alleZurueck = async () => {
    if (istLeer(doc)) return;
    if (!(await askConfirm({ title: 'Alle Änderungen verwerfen?', text: 'Die Stadt kehrt zum Stand ohne deine Änderungen zurück. Mit Rückgängig (Strg+Z) holst du sie wieder.', action: 'Verwerfen' }))) return;
    uebernimm(leeresBau(WELT_ID, WELT_SEED));
    setAuswahl([]);
  };
  const verlassen = async () => {
    if (await askConfirm({ title: 'Baustelle verlassen?', text: 'Dieses Gerät vergisst den Einladungslink. Was du gebaut hast, bleibt in der Stadt. Zum Mitbauen brauchst du den Link wieder.', action: 'Verlassen' })) onVerlassen();
  };
  const alsVorlage = () => {
    const v = vorlageAus(sel, `Vorlage ${vorlagen.length + 1}`, `v${Date.now().toString(36)}`);
    if (!v) return;
    setVorlagen((l) => [...l, v].slice(-50));
    setVorlageId(v.id);
    setTab('vorlagen');
  };

  const einzel = sel.length === 1 ? sel[0]! : null;
  const orig = sel.some((t) => !t.neuImDokument);
  const hatDach = sel.some((t) => t.solid);
  const neuTeile = doc.neu.length;

  
  const schubladeAuf = (t: typeof tab) => {
    setTab(t);
    setSchublade((alt) => (alt === t ? null : t));
  };
  const wechsleWerkzeug = (w: Werkzeug) => {
    setWerkzeug(w);
    const ziel = ({ setzen: 'teile', haus: 'haus', gelaende: 'gelaende', strasse: 'gelaende', strasseWeg: 'gelaende', flaeche: 'gelaende', vorlage: 'vorlagen', gebiet: 'natur', zaun: 'natur', fluss: 'natur', stimmung: 'stimmung', leben: 'leben', auftrag: 'auftrag' } as Partial<Record<Werkzeug, typeof tab>>)[w];
    if (ziel) {
      setTab(ziel);
      setSchublade(ziel);
    }
  };
  const vollbildUmschalten = () => {
    const d = document;
    if (d.fullscreenElement) void d.exitFullscreen?.();
    else void d.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const [vollbild, setVollbild] = useState(false);
  useEffect(() => {
    const f = () => setVollbild(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const setzend = werkzeug === 'setzen' || werkzeug === 'haus' || werkzeug === 'vorlage';
  const zeigeAktionen = (werkzeug === 'wahlen' && sel.length > 0) || setzend;
  const kopfBild = werkzeug === 'wahlen' ? einzel : werkzeug === 'setzen' ? paletteWahl : null;
  const textStatus = meldung ?? hinweis?.text ?? (bau.gemeinsam && live?.status === 'getrennt' ? 'Keine Verbindung zur Baustelle. Ich versuche es weiter.' : null);
  const menuePunkt = (symbol: string, text: string, onClick: () => void, extra?: { disabled?: boolean; title?: string }) => (
    <button
      type="button"
      onClick={() => {
        setMenue(false);
        onClick();
      }}
      disabled={extra?.disabled}
      title={extra?.title}
      style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '7px 8px', border: 0, background: 'transparent', color: 'inherit', font: '500 14px system-ui', textAlign: 'left', borderRadius: 8, cursor: extra?.disabled ? 'default' : 'pointer', opacity: extra?.disabled ? 0.45 : 1 }}
    >
      <span style={{ display: 'grid', width: 22, height: 22 }}>
        <HudIconView icon={symbolIcon(symbol)} />
      </span>
      {text}
    </button>
  );
  const trenner = <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', background: 'rgba(60,40,20,.2)', margin: '0 2px' }} />;

  return (
    <div data-testid="weltbau" style={{ position: 'fixed', inset: 0, zIndex: 40, background: '#bfe3f2', font: '13px/1.4 system-ui', color: '#2a2118', userSelect: 'none' }}>
      <div style={{ position: 'absolute', inset: 0 }} tabIndex={-1}>
        <Canvas camera={{ fov: 50, near: 0.5, far: 5000 }} dpr={[1, 1.5]} gl={{ antialias: true }}>
          <GrafikRegler />
          <Leuchten />
          <Szene stadt={welt} zustand={zustand} aktionen={aktionen} zellen={zellen} kameraZiel={kameraZiel} relief={relief} umgebung={umgebung} mitbauer={live?.leute} />
        </Canvas>
      </div>

      {/* Oben links: Menü, Stadtmitte, Speicherzustand */}
      <div style={{ position: 'absolute', left: 10, top: 10, display: 'flex', gap: 6, alignItems: 'center' }}>
        <IconKnopf symbol="menue" label="Menü" aktiv={menue} onClick={() => setMenue((m) => !m)} />
        <IconKnopf symbol="stadt" label="Zur Stadtmitte" onClick={() => setKameraZiel({ x: 0, z: 20, dist: 110, nonce: Date.now() })} />
        <span
          hidden={bau.gemeinsam}
          aria-label={gespeichert === 'ja' ? 'Gespeichert' : gespeichert === 'nein' ? 'Speichert' : 'Zu groß zum Speichern'}
          title={gespeichert === 'ja' ? 'Auf diesem Gerät gespeichert' : gespeichert === 'nein' ? 'Speichert …' : 'Zu groß zum Speichern! Exportiere die Datei oder räume auf.'}
          style={{ width: 12, height: 12, borderRadius: 6, background: gespeichert === 'ja' ? '#3fbf6a' : gespeichert === 'nein' ? '#e8a13a' : '#e0443b', boxShadow: '0 0 0 2px rgba(255,255,255,.8)' }}
        />
      </div>
      {befunde && (
        <PruefFenster
          befunde={befunde}
          onSpring={([x, z]) => setKameraZiel({ x, z, dist: 30, nonce: Date.now() })}
          onNochmal={() => setBefunde(pruefeStadt(doc, umgebung.frei, SPAWN))}
          onZu={() => setBefunde(null)}
        />
      )}
      {menue && (
        <Schwebe data-testid="weltbau-menue" style={{ position: 'absolute', zIndex: 5, left: 10, top: 62, width: 290, padding: 8, maxHeight: 'calc(100% - 200px)', overflowY: 'auto' }}>
          {menuePunkt('stadt', 'Zurück in die Lobby', () => navigate(paths.world('mutschelbach')))}
          {/* Auf der gemeinsamen Baustelle ist die Lobby selbst der Rundgang: nur sie zeigt, was alle gebaut haben. */}
          {!bau.gemeinsam && menuePunkt('ausprobieren', 'Ausprobieren (durch die Stadt gehen)', () => navigate(paths.mutschelbachKenney))}
          {menuePunkt('lupe', 'Stadt prüfen', () => setBefunde(pruefeStadt(doc, umgebung.frei, SPAWN)))}
          {bau.gemeinsam ? (
            menuePunkt('kreuz', 'Baustelle verlassen', () => void verlassen())
          ) : (
            <>
          {menuePunkt('teilen', teilLink ? 'Teilen aktualisieren' : 'Per Link teilen', () => void teilen(), { disabled: teilt })}
          {teilLink && menuePunkt('kreuz', 'Teilen beenden', () => void teilenBeenden())}
          {menuePunkt('speichern', 'Als Datei exportieren', exportieren)}
          {menuePunkt('laden', 'Aus Datei laden', () => dateiRef.current?.click())}
          <input ref={dateiRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importieren(e.target.files?.[0]).then(() => (e.target.value = ''))} />
          <div style={{ borderTop: '1px solid rgba(60,40,20,.2)', margin: '6px 0' }} />
          {menuePunkt('ruf', 'Für alle veröffentlichen', () => void veroeffentlichen(), { title: 'Nur für den Betreiber' })}
          {menuePunkt('laden', 'Stand aller laden', () => void standardLaden())}
          {menuePunkt('zurueck', 'Veröffentlichung zurückziehen', () => void zurueckziehen(), { title: 'Nur für den Betreiber' })}
          <div style={{ borderTop: '1px solid rgba(60,40,20,.2)', margin: '6px 0' }} />
          {menuePunkt('loeschen', 'Alle Änderungen verwerfen', () => void alleZurueck(), { disabled: istLeer(doc) })}
            </>
          )}
          {menuePunkt('ruf', 'Party', openPartyDialog)}
          {menuePunkt('gruppe', 'Baustelle leiten', () => setLeitungOffen(true), { title: 'Nur für den Betreiber' })}
          <div style={{ borderTop: '1px solid rgba(60,40,20,.2)', margin: '6px 0' }} />
          <div style={{ padding: '2px 8px', fontSize: 12, lineHeight: 1.5 }}>
            Neue Teile: {neuTeile} von {LIMITS.neu}
            {neuTeile > LIMITS.neu * 0.8 && <span style={{ color: '#c47a14' }}> (fast voll)</span>}
            <br />
            Entfernt {doc.weg.length} · verschoben {doc.bewegt.length} · insgesamt {angew.teile.length}
            {angew.verwaist.length > 0 && <div style={{ color: '#c47a14' }}>{angew.verwaist.length} Änderungen passen nicht mehr zur Stadt.</div>}
          </div>
          <details style={{ padding: '4px 8px' }}>
            <summary style={{ cursor: 'pointer' }}>Tasten</summary>
            <table style={{ fontSize: 12, marginTop: 4 }}>
              <tbody>
                {TASTEN.map(([k, v]) => (
                  <tr key={k}>
                    <td style={{ paddingRight: 8, whiteSpace: 'nowrap' }}>
                      <kbd>{k}</kbd>
                    </td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Schwebe>
      )}

      {/* Oben rechts: Rückgängig, Wiederholen, Karte, Vollbild, Hilfe */}
      <div style={{ position: 'absolute', right: 10, top: 10, display: 'flex', gap: 6 }}>
        <IconKnopf symbol="zurueck" label="Rückgängig" taste="Strg+Z" disabled={!bau.kannZurueck} onClick={bau.zurueck} />
        <IconKnopf symbol="vor" label="Wiederholen" taste="Strg+Y" disabled={!bau.kannVor} onClick={bau.vor} />
        <IconKnopf symbol="karte" label="Karte ein oder aus" aktiv={karteOffen} onClick={() => setKarteOffen((k) => !k)} />
        <IconKnopf symbol="vollbild" label={vollbild ? 'Vollbild verlassen' : 'Vollbild'} aktiv={vollbild} onClick={vollbildUmschalten} />
      </div>

      {/* Meldungen als schwebender Hinweis oben in der Mitte */}
      {textStatus && (
        <div
          role="status"
          aria-live="polite"
          data-testid="weltbau-status"
          style={{ ...SCHWEBE, position: 'absolute', left: '50%', top: 12, transform: 'translateX(-50%)', maxWidth: '46%', padding: '6px 12px', display: 'flex', gap: 8, alignItems: 'center', color: meldung ? '#2a2118' : hinweis?.weich ? '#a8650b' : '#c0332a', userSelect: 'text' }}
        >
          <span>{textStatus}</span>
          {meldung && (
            <button type="button" onClick={() => setMeldung(null)} aria-label="Meldung schließen" style={{ border: 0, background: 'transparent', cursor: 'pointer', font: '700 14px system-ui' }}>
              ✕
            </button>
          )}
        </div>
      )}

      {bau.gemeinsam && (
        <Schwebe data-testid="weltbau-baustelle" style={{ position: 'absolute', right: 10, top: 62, padding: '6px 10px', display: 'grid', gap: 4, minWidth: 150 }}>
          <strong style={{ color: live?.status !== 'live' ? '#a8650b' : live.stopp ? '#c0332a' : '#2a7a44' }}>
            {live?.status !== 'live' ? 'Verbinde …' : live.stopp ? 'Baustopp' : live.person ? 'Gemeinsam bauen' : 'Einladung ungültig'}
          </strong>
          {live?.leute.map((l) => (
            <span key={l.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ width: 9, height: 9, borderRadius: 5, background: farbeFuer(l.id) }} />
              {l.name}
            </span>
          ))}
          {budget && (
            <label style={{ display: 'grid', gap: 2 }}>
              Zone: {budget.get(zeigerZone) ?? 0} / {ZONE_BUDGET}
              <meter min={0} max={ZONE_BUDGET} high={ZONE_BUDGET * 0.8} optimum={0} value={budget.get(zeigerZone) ?? 0} style={{ width: '100%' }} />
            </label>
          )}
        </Schwebe>
      )}
      {leitungOffen && <Leitung onSchliessen={() => setLeitungOffen(false)} />}

      {/* Links: Schubladen-Leiste und aufgeklappte Schublade */}
      <div style={{ position: 'absolute', left: 10, top: 74, display: 'flex', flexDirection: 'column', gap: 6 }} data-testid="weltbau-links">
        <IconKnopf symbol="teile" label="Teile" aktiv={schublade === 'teile'} onClick={() => schubladeAuf('teile')} />
        <IconKnopf symbol="haus" label="Haus-Baukasten" aktiv={schublade === 'haus'} onClick={() => schubladeAuf('haus')} />
        <IconKnopf symbol="gelaende" label="Gelände und Straßen" aktiv={schublade === 'gelaende'} onClick={() => schubladeAuf('gelaende')} />
        <IconKnopf symbol="blatt" label="Natur: Gebiete, Zäune, Flüsse" aktiv={schublade === 'natur'} onClick={() => schubladeAuf('natur')} />
        <IconKnopf symbol="wetter" label="Stimmung: Tageszeit, Wetter, Wirkungen" aktiv={schublade === 'stimmung'} onClick={() => schubladeAuf('stimmung')} />
        <IconKnopf symbol="pfote" label="Bewohner und Tiere" aktiv={schublade === 'leben'} onClick={() => schubladeAuf('leben')} />
        <IconKnopf symbol="stern" label="Aufträge" aktiv={schublade === 'auftrag'} onClick={() => schubladeAuf('auftrag')} />
        <IconKnopf symbol="vorlage" label="Vorlagen" aktiv={schublade === 'vorlagen'} onClick={() => schubladeAuf('vorlagen')} />
      </div>
      {schublade && (
        <Schwebe data-testid="weltbau-schublade" style={{ position: 'absolute', left: 64, top: 74, bottom: 118, width: 352, padding: 8, overflowY: 'auto' }}>
          {schublade === 'teile' && (
            <div>
              <input style={{ ...feld, width: '100%', boxSizing: 'border-box', userSelect: 'text' }} placeholder="Suchen (z. B. Laterne, Dach, Tür)" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Teil suchen" />
              {paletteWahl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 2px' }}>
                  <TeilBild kit={paletteWahl.kit} model={paletteWahl.model} size={44} />
                  <span style={{ fontWeight: 600 }}>{paletteWahl.name}</span>
                </div>
              )}
              {suche.trim() ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 76px)', gap: 4, marginTop: 6 }}>
                  {treffer.length === 0 && <em>Nichts gefunden.</em>}
                  {treffer.map((e) => (
                    <PaletteKachel key={`${e.kit}/${e.model}`} e={e} aktiv={paletteWahl?.model === e.model && paletteWahl.kit === e.kit} onWahl={wahl} />
                  ))}
                </div>
              ) : (
                kategorien.map((k) => (
                  <div key={k.id} style={{ marginTop: 6 }}>
                    <button type="button" style={{ ...knopf(), width: '100%', textAlign: 'left', color: '#2a2118' }} onClick={() => setOffen((o) => (o.has(k.id) ? new Set([...o].filter((x) => x !== k.id)) : new Set([...o, k.id])))}>
                      {offen.has(k.id) ? '▾' : '▸'} {k.name} ({k.eintraege.length})
                    </button>
                    {offen.has(k.id) && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 76px)', gap: 4, marginTop: 4 }}>
                        {k.eintraege.map((e) => (
                          <PaletteKachel key={`${e.kit}/${e.model}`} e={e} aktiv={paletteWahl?.model === e.model && paletteWahl.kit === e.kit} onWahl={wahl} />
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          {schublade === 'haus' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 6, alignItems: 'center' }}>
              <label htmlFor="hb">Breite (Zellen)</label>
              <input id="hb" type="number" min={2} max={10} style={feld} value={haus.breite} onChange={(e) => setHaus((h) => ({ ...h, breite: Math.max(2, Math.min(10, Number(e.target.value) || 2)) }))} />
              <label htmlFor="ht">Tiefe (Zellen)</label>
              <input id="ht" type="number" min={2} max={10} style={feld} value={haus.tiefe} onChange={(e) => setHaus((h) => ({ ...h, tiefe: Math.max(2, Math.min(10, Number(e.target.value) || 2)) }))} />
              <label htmlFor="he">Stockwerke</label>
              <select id="he" style={feld} value={haus.etagen} onChange={(e) => setHaus((h) => ({ ...h, etagen: Number(e.target.value) as 1 | 2 | 3 }))}>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
              <label htmlFor="hs">Stil</label>
              <select id="hs" style={feld} value={haus.stil} onChange={(e) => setHaus((h) => ({ ...h, stil: e.target.value as 'verputzt' | 'holz' }))}>
                <option value="verputzt">Verputzt</option>
                <option value="holz">Holz</option>
              </select>
              <label htmlFor="hd">Dach</label>
              <select id="hd" style={feld} value={haus.dach} onChange={(e) => setHaus((h) => ({ ...h, dach: e.target.value as 'satteldach' | 'keins' }))}>
                <option value="satteldach">Satteldach</option>
                <option value="keins">Kein Dach</option>
              </select>
              <label htmlFor="hz">Tür zeigt nach</label>
              <select id="hz" style={feld} value={haus.tuer} onChange={(e) => setHaus((h) => ({ ...h, tuer: e.target.value as 'n' | 's' | 'o' | 'w' }))}>
                <option value="n">Norden</option>
                <option value="o">Osten</option>
                <option value="s">Süden</option>
                <option value="w">Westen</option>
              </select>
              <label htmlFor="hk">Kamin</label>
              <input id="hk" type="checkbox" checked={haus.kamin} onChange={(e) => setHaus((h) => ({ ...h, kamin: e.target.checked }))} />
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, alignItems: 'center' }}>
                <IconKnopf symbol="haus" label="Haus bauen" taste="3" aktiv={werkzeug === 'haus'} onClick={() => wechsleWerkzeug('haus')} />
                <span style={{ opacity: 0.8 }}>Ein Klick setzt das ganze Haus als Gruppe. Einzelne Teile: mit Alt anklicken.</span>
              </div>
            </div>
          )}
          {schublade === 'gelaende' && (
            <div>
              <div style={{ display: 'flex', gap: 6 }}>
                <IconKnopf symbol="strasse" label="Straße malen" taste="4" aktiv={werkzeug === 'strasse'} onClick={() => setWerkzeug('strasse')} />
                <IconKnopf symbol="loeschen" label="Straße weg" taste="5" aktiv={werkzeug === 'strasseWeg'} onClick={() => setWerkzeug('strasseWeg')} />
                <IconKnopf symbol="flaeche" label="Fläche pflastern" taste="8" aktiv={werkzeug === 'flaeche'} onClick={() => setWerkzeug('flaeche')} />
              </div>
              <div data-testid="weltbau-gelaende-slot" style={{ marginTop: 14 }}>
                <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Gelände formen</p>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {PINSEL_MODI.map((m) => (
                    <IconKnopf
                      key={m.id}
                      symbol={m.symbol}
                      label={m.name}
                      aktiv={werkzeug === 'gelaende' && pinsel.modus === m.id}
                      onClick={() => {
                        setPinsel((p) => ({ ...p, modus: m.id }));
                        setWerkzeug('gelaende');
                      }}
                    />
                  ))}
                </div>
                <p style={{ opacity: 0.8, margin: '8px 0 0' }}>Maustaste halten und malen. Größe und Stärke stehen unten.</p>
              </div>
            </div>
          )}
          {schublade === 'natur' && (
            <div data-testid="weltbau-natur">
              <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Gebiet malen</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(Object.keys(FLAECHEN_ARTEN) as FlaechenArt[]).map((a) => {
                  const art = FLAECHEN_ARTEN[a];
                  const an = werkzeug === 'gebiet' && gebiet.art === a && !gebiet.entfernen;
                  return (
                    <button
                      key={a}
                      type="button"
                      title={art.name}
                      aria-label={art.name}
                      aria-pressed={an}
                      onClick={() => {
                        setGebiet((g) => ({ ...g, art: a, entfernen: false }));
                        setWerkzeug('gebiet');
                      }}
                      style={{ ...knopf(an), width: 76, padding: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, fontSize: 12 }}
                    >
                      <TeilBild kit={art.kit} model={art.pflanzen[0]!.model} size={56} />
                      {art.name}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                {(['wenig', 'mittel', 'viel'] as const).map((name, i) => (
                  <button key={name} type="button" aria-pressed={gebiet.dichte === i + 1} onClick={() => setGebiet((g) => ({ ...g, dichte: (i + 1) as 1 | 2 | 3 }))} style={knopf(gebiet.dichte === i + 1)}>
                    {name}
                  </button>
                ))}
              </div>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 }}>
                Größe
                <input type="range" aria-label="Pinselgröße" min={2} max={24} step={1} value={gebiet.radius} onChange={(e) => setGebiet((g) => ({ ...g, radius: Number(e.target.value) }))} style={{ flex: 1 }} />
                <span style={{ minWidth: 42 }}>{gebiet.radius} m</span>
              </label>
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <IconKnopf symbol="loeschen" label="Gebiet wegnehmen (auch mit Umschalt)" aktiv={werkzeug === 'gebiet' && gebiet.entfernen} onClick={() => { setGebiet((g) => ({ ...g, entfernen: !g.entfernen })); setWerkzeug('gebiet'); }} />
                <IconKnopf symbol="wuerfel" label={`${FLAECHEN_ARTEN[gebiet.art].name} neu würfeln`} onClick={() => wende((d) => neuWuerfeln(d, gebiet.art))} />
              </div>
              <p style={{ margin: '14px 0 6px', fontWeight: 600 }}>Linien</p>
              <div style={{ display: 'flex', gap: 6 }}>
                <IconKnopf symbol="mauer" label="Zaun ziehen" taste="Z" aktiv={werkzeug === 'zaun'} onClick={() => setWerkzeug('zaun')} />
                <IconKnopf symbol="welle" label="Fluss malen" taste="U" aktiv={werkzeug === 'fluss'} onClick={() => setWerkzeug('fluss')} />
              </div>
            </div>
          )}
          {schublade === 'stimmung' && (
            <StimmungLade
              stimmung={doc.stimmung ?? STIMMUNG_STANDARD}
              onStimmung={(s) => wende((d) => setzeStimmung(d, s))}
              wirk={wirk}
              aktiv={werkzeug === 'stimmung'}
              onWirk={(w) => {
                setWirk(w);
                setWerkzeug('stimmung');
              }}
              anzahl={doc.wirkungen?.length ?? 0}
            />
          )}
          {schublade === 'leben' && (
            <LebenLade
              leben={leben}
              aktiv={werkzeug === 'leben'}
              onLeben={(l) => {
                setLeben(l);
                setWerkzeug('leben');
              }}
              anzahl={doc.wesen?.length ?? 0}
            />
          )}
          {schublade === 'auftrag' && (
            <AuftragLade
              wahl={auftrag}
              aktiv={werkzeug === 'auftrag'}
              auftraege={doc.auftraege ?? []}
              onWahl={(a) => {
                setAuftrag(a);
                setWerkzeug('auftrag');
              }}
              onWeg={(id) => {
                uebernimm(entferneAuftrag(neuste.current.doc, id));
                if (auftrag.aktiv === id) setAuftrag({ ...auftrag, aktiv: null });
              }}
            />
          )}
          {schublade === 'vorlagen' && (
            <div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <IconKnopf symbol="kopieren" label="Auswahl als Vorlage speichern" disabled={sel.length === 0} onClick={alsVorlage} />
                <span style={{ opacity: 0.8 }}>{sel.length === 0 ? 'Wähle Teile aus, dann speichere sie als Vorlage.' : `${sel.length} Teile als Vorlage speichern`}</span>
              </div>
              {vorlagen.length === 0 && <p style={{ opacity: 0.8 }}>Noch keine Vorlagen auf diesem Gerät.</p>}
              {vorlagen.map((v) => (
                <div key={v.id} style={{ display: 'flex', gap: 4, marginTop: 6, alignItems: 'center' }}>
                  <button
                    type="button"
                    style={{ ...knopf(vorlageId === v.id && werkzeug === 'vorlage'), flex: 1, textAlign: 'left', color: vorlageId === v.id && werkzeug === 'vorlage' ? '#fff' : '#2a2118' }}
                    onClick={() => {
                      setVorlageId(v.id);
                      setViertel(0);
                      setWerkzeug('vorlage');
                    }}
                  >
                    {v.name} ({v.teile.length})
                  </button>
                  <button
                    type="button"
                    style={{ ...knopf(), color: '#2a2118' }}
                    aria-label={`${v.name} umbenennen`}
                    onClick={() => {
                      void askText({ title: 'Name der Vorlage', action: 'Umbenennen' }, v.name).then((n) => {
                        if (n && n.trim()) setVorlagen((l) => l.map((x) => (x.id === v.id ? { ...x, name: n.trim().slice(0, 40) } : x)));
                      });
                    }}
                  >
                    ✎
                  </button>
                  <button type="button" style={{ ...knopf(), color: '#2a2118' }} aria-label={`${v.name} löschen`} onClick={() => setVorlagen((l) => l.filter((x) => x.id !== v.id))}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </Schwebe>
      )}

      {/* Unten links: Karte */}
      {karteOffen && (
        <Schwebe style={{ position: 'absolute', left: 10, bottom: 10, padding: 6, display: 'flex', gap: 6, alignItems: 'flex-end' }}>
          <div data-testid="weltbau-karte" style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
            <Minimap points={punkte} bounds={karte} size={104} names={{ item: 'Teile', selected: 'Auswahl' }} />
            <MapLayers defs={EBENEN} state={ebenen} onToggle={(id) => setEbenen((s) => toggleLayer(s, id))} />
          </div>
        </Schwebe>
      )}
      <div style={{ position: 'absolute', right: 10, bottom: 10, padding: '2px 8px', background: 'rgba(0,0,0,.45)', color: '#fff', borderRadius: 8, pointerEvents: 'none', font: '12px system-ui' }}>
        <span ref={koordRef}>x – · z –</span>
      </div>

      {/* Unten Mitte: Aktionen zum Werkzeug und die Werkzeugleiste */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, pointerEvents: 'none' }} data-testid="weltbau-fussleiste">
        {werkzeug === 'gelaende' && (
          <Schwebe data-testid="weltbau-pinsel" style={{ pointerEvents: 'auto', padding: '6px 10px', display: 'flex', gap: 14, alignItems: 'center' }}>
            <span style={{ fontWeight: 600 }}>{PINSEL_MODI.find((m) => m.id === pinsel.modus)?.name.split(' (')[0]}</span>
            {(
              [
                ['radius', 'Größe', 1, PINSEL_RADIUS_MAX, 0.5, `${pinsel.radius} m`],
                ['staerke', 'Stärke', 0.05, 1, 0.05, `${Math.round(pinsel.staerke * 100)} %`],
                ['weich', 'Weicher Rand', 0, 1, 0.05, `${Math.round(pinsel.weich * 100)} %`],
              ] as const
            ).map(([k, name, min, max, step, wert]) => (
              <label key={k} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {name}
                <input type="range" aria-label={name} min={min} max={max} step={step} value={pinsel[k]} onChange={(e) => setPinsel((p) => ({ ...p, [k]: Number(e.target.value) }))} style={{ width: 110 }} />
                <span style={{ minWidth: 42 }}>{wert}</span>
              </label>
            ))}
            {pinsel.modus === 'boden' && (
              <span style={{ display: 'flex', gap: 4 }}>
                {[...BODEN_ARTEN, null].map((art) => (
                  <button
                    key={art ?? 'original'}
                    type="button"
                    aria-label={art ? BODEN_FARBEN[art].name : 'Ursprünglicher Boden'}
                    aria-pressed={pinsel.boden === art}
                    title={art ? BODEN_FARBEN[art].name : 'Ursprünglicher Boden'}
                    onClick={() => setPinsel((p) => ({ ...p, boden: art }))}
                    style={{ width: 30, height: 30, borderRadius: 8, cursor: 'pointer', background: art ? BODEN_FARBEN[art].farbe : '#fff', border: pinsel.boden === art ? '3px solid #2f7bff' : '1px solid rgba(60,40,20,.35)' }}
                  >
                    {art ? '' : '⟲'}
                  </button>
                ))}
              </span>
            )}
          </Schwebe>
        )}
        {zeigeAktionen && (
          <Schwebe data-testid="weltbau-aktionen" style={{ pointerEvents: 'auto', padding: 6, display: 'flex', gap: 6, alignItems: 'center' }}>
            {kopfBild && (
              <span title={'name' in kopfBild ? kopfBild.name : kopfBild.model} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <TeilBild kit={kopfBild.kit} model={kopfBild.model} size={44} />
              </span>
            )}
            {werkzeug === 'wahlen' && !einzel && <span style={{ padding: '0 6px', fontWeight: 600 }}>{sel.length} Teile</span>}
            <IconKnopf symbol="drehen" label="Drehen" taste="R" onClick={() => drehenAktion()} />
            {(werkzeug === 'wahlen' || (setzend && werkzeug !== 'haus' && werkzeug !== 'vorlage')) && (
              <>
                <input
                  key={`${werkzeug}:${werkzeug === 'wahlen' ? `${sel[0]?.id}:${sel[0]?.rotY ?? 0}` : rotY}`}
                  aria-label="Drehung in Grad"
                  title="Drehung in Grad (frei eingeben, Eingabetaste)"
                  inputMode="decimal"
                  defaultValue={werkzeug === 'wahlen' ? (sel[0]?.rotY ?? 0) : rotY}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  onBlur={(e) => setzeWinkel(e.target.value)}
                  style={{ ...feld, height: 44, width: 60, color: '#2a2118', textAlign: 'right' }}
                />
                <span style={{ font: '600 13px system-ui' }}>°</span>
                <select aria-label="Drehschritt" title="Drehschritt für R (Umschalt+R andersherum)" style={{ ...feld, height: 44, color: '#2a2118' }} value={drehSchritt} onChange={(e) => setDrehSchritt(Number(e.target.value))}>
                  {[1, 5, 15, 45, 90].map((g) => (
                    <option key={g} value={g}>
                      {g}°-Schritte
                    </option>
                  ))}
                </select>
              </>
            )}
            {werkzeug === 'wahlen' && <IconKnopf symbol="kopieren" label="Kopieren" taste="Strg+D" onClick={kopieren} />}
            {werkzeug === 'wahlen' && <IconKnopf symbol="loeschen" label="Löschen" taste="Entf" onClick={loeschen} />}
            {trenner}
            <IconKnopf symbol="hoeher" label="Höher" taste="Bild ↑" onClick={() => hoeherTiefer(1)} />
            <IconKnopf symbol="tiefer" label="Tiefer" taste="Bild ↓" onClick={() => hoeherTiefer(-1)} />
            <IconKnopf symbol="groesser" label="Größer" taste="+" onClick={() => groesserKleiner(1.1)} />
            <IconKnopf symbol="kleiner" label="Kleiner" taste="−" onClick={() => groesserKleiner(1 / 1.1)} />
            {setzend && (
              <span style={{ font: '600 12px system-ui', lineHeight: 1.3, minWidth: 74 }} title="Höhe · Größe · Drehung beim Setzen">
                {hoehe.toFixed(1)} m · ×{skalaFaktor}
                {werkzeug === 'vorlage' && (
                  <>
                    <br />
                    {viertel * 90}°
                  </>
                )}
              </span>
            )}
            {werkzeug === 'vorlage' && (
              <button type="button" style={{ ...knopf(gespiegelt), minHeight: 44 }} aria-pressed={gespiegelt} title="Vorlage beim Stempeln spiegeln" onClick={() => setGespiegelt((g) => !g)}>
                Spiegeln
              </button>
            )}
            {werkzeug === 'wahlen' && (
              <>
                {trenner}
                <IconKnopf symbol="dach" label="Dach darüber" disabled={!hatDach} onClick={() => {
                  const specs = dachFuer(sel);
                  if (specs.length === 0) return;
                  const r = setzen(neuste.current.doc, specs, 'Dach');
                  uebernimm(r.doc);
                }} />
                <IconKnopf symbol="gruppe" label="Gruppieren" disabled={sel.length < 2} onClick={() => wende((d) => gruppieren(d, sel, 'Gruppe'))} />
                <IconKnopf symbol="entgruppieren" label="Gruppe lösen" disabled={!sel.some((t) => t.gruppe)} onClick={() => {
                  const gs = new Set(sel.map((t) => t.gruppe).filter((g): g is string => !!g));
                  wende((d) => [...gs].reduce((acc, g) => aufloesen(acc, g), d));
                }} />
                <IconKnopf symbol="rochade" label={paletteWahl ? `Durch „${paletteWahl.name}“ ersetzen` : 'Ersetzen (erst ein Teil in der Palette wählen)'} disabled={!paletteWahl} onClick={() => paletteWahl && wende((d) => ersetzenModell(d, sel, paletteWahl.kit, paletteWahl.model))} />
                <IconKnopf symbol="original" label="Original wiederherstellen" disabled={!orig} onClick={() => wende((d) => zuruecksetzen(d, sel.filter((t) => !t.neuImDokument).map((t) => t.id)))} />
              </>
            )}
            {setzend && (
              <>
                {trenner}
                <IconKnopf symbol="mauer" label={fest ? 'Fest (mit Kollision): ein' : 'Fest (mit Kollision): aus'} aktiv={fest} onClick={() => setFest((f) => !f)} />
                <select aria-label="Raster" title="Raster" style={{ ...feld, height: 44, color: '#2a2118' }} value={raster} onChange={(e) => setRaster(e.target.value as RasterModus)}>
                  {Object.entries(RASTER_MODI).map(([id, m]) => (
                    <option key={id} value={id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </Schwebe>
        )}
        <Schwebe style={{ pointerEvents: 'auto', padding: 6, display: 'flex', gap: 6, alignItems: 'center' }} data-testid="weltbau-werkzeuge">
          {WERKZEUGE.map((w) => (
            <IconKnopf key={w.id} symbol={WERKZEUG_SYMBOL[w.id]} label={`${w.name}: ${w.hilfe}`} taste={w.taste} aktiv={werkzeug === w.id} onClick={() => wechsleWerkzeug(w.id)} />
          ))}
        </Schwebe>
      </div>

      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 50 }}>
        <QuickRing
          title="Schnellring"
          center={ringMitte}
          items={[
            { id: 'drehen', label: 'Drehen', icon: symbolIcon('drehen') },
            { id: 'kopieren', label: 'Kopieren', icon: symbolIcon('kopieren'), disabled: sel.length === 0, reason: 'Erst Teile wählen' },
            { id: 'loeschen', label: 'Löschen', icon: symbolIcon('loeschen'), disabled: sel.length === 0, reason: 'Erst Teile wählen' },
            { id: 'pipette', label: 'Pipette', icon: symbolIcon('pipette') },
            { id: 'karte', label: 'Karte und Ebenen', icon: symbolIcon('karte') },
            { id: 'wahlen', label: 'Auswählen', icon: symbolIcon('auswaehlen') },
          ]}
          onPick={(id) => {
            if (id === 'drehen') drehenAktion();
            else if (id === 'kopieren') kopieren();
            else if (id === 'loeschen') loeschen();
            else if (id === 'pipette') setWerkzeug('pipette');
            else if (id === 'wahlen') setWerkzeug('wahlen');
            else if (id === 'karte') setKarteOffen((k) => !k);
          }}
          onClose={() => setRingMitte(null)}
        />
      </div>
    </div>
  );
}

import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { askConfirm, askText, useWorldIntentGuard } from '@brett-und-blatt/ui';
import { MARKT_HALB, ORTE, SPAWN, TORE, TOR_ZELLEN, WELT_ID, WELT_SEED, buildWelt } from '@brett-und-blatt/world-mutschelbach';
import {
  HAUS_STANDARD,
  HEX_ARTEN,
  LIMITS,
  STUFE,
  ZELLE,
  RASTER_MODI,
  aendern,
  anwenden,
  aufloesen,
  dachFuer,
  drehen,
  drehenAuswahl,
  duplizieren,
  ersetzenModell,
  entfernen,
  festhalten,
  gruppeVon,
  gruppieren,
  hexTauschen,
  istLeer,
  leeresBau,
  lesenAusText,
  neuerVerlauf,
  palette,
  rueckgaengig,
  schreiben,
  setzen,
  skalieren,
  sucheInPalette,
  strasseMalen,
  strasseWeg,
  verschieben,
  vorlageAus,
  wiederholen,
  zuruecksetzen,
  type AufgeloestesTeil,
  type PaletteEintrag,
  type RasterModus,
  type Rechteck,
  type Vorlage,
  type WeltBau,
} from '@brett-und-blatt/weltbau';
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import { CommandDeck, MapLayers, Minimap, QuickBar, QuickRing } from '@brett-und-blatt/hud';
import { initialLayers, symbolIcon, toggleLayer, type DeckCommand, type DeckSpec, type LayerState, type MinimapPoint } from '@brett-und-blatt/hud/light';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate, paths } from '../../../lib/router';
import { ladeBau, ladeVorlagen, speichereBau, speichereVorlagen } from '../../../lib/weltbauStore';
import { ConsoleFrame } from '../../ConsoleFrame';
import { Szene, useZellen } from './Szene';
import { holeStandardBau, veroeffentlicheStandardBau, zieheStandardBauZurueck, type VeroeffentlichenErgebnis } from '../../../lib/weltbauStandard';
import { aktuellerWeltbauLink, beendeWeltbauTeilen, holeGeteiltenWeltbau, teileWeltbau } from '../../../lib/weltbauTeilen';
import { WERKZEUGE, type Aktionen, type EditorZustand, type Werkzeug } from './typen';
import { specsFuer, vorschauFuer } from './werkzeuge';

/*
 * Welt-Editor für Mutschelbach (#2116, E1–E3): Deko setzen und verschieben, Häuser aus Teilen bauen, Stadt umbauen
 * (erzeugte Teile verschieben und löschen, Straßen malen, Hexkacheln tauschen). Nur für den Desktop mit Maus und Tastatur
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
  ['R', 'Drehen'],
  ['Bild ↑ / Bild ↓', 'Höher / tiefer um eine halbe Zelle'],
  ['+ / −', 'Größer / kleiner'],
  ['Entf', 'Auswahl löschen'],
  ['Strg+D', 'Auswahl kopieren'],
  ['Strg+Z / Strg+Y', 'Rückgängig / Wiederholen'],
  ['F', 'Schnellring an der Maus'],
  ['Umschalt + 1 bis 6', 'Schnellleiste'],
  ['Esc', 'Zurück zum Auswählen'],
];

const glyph = (name: string) => ({ kind: 'glyph' as const, name });
/** Symbole der Fußleiste je Werkzeug aus dem Symbolsatz „Befehle“. */
const WERKZEUG_SYMBOL: Record<Werkzeug, string> = { wahlen: 'auswaehlen', setzen: 'kopieren', haus: 'haus', strasse: 'strasse', strasseWeg: 'loeschen', flaeche: 'flaeche', hex: 'gelaende', vorlage: 'vorlage', pipette: 'pipette' };

/** Karten-Ebenen des Editors: je Farbe eine Bedeutung. */
const EBENEN = [
  { id: 'teile', label: 'Teile der Stadt', color: '#c98644', icon: symbolIcon('haus') },
  { id: 'auswahl', label: 'Auswahl', color: '#d2562f', icon: symbolIcon('stern') },
] as const;
/** Angeheftete Werkzeuge der Schnellleiste (Umschalt + 1 bis 6). */
const ANGEHEFTET: readonly Werkzeug[] = ['wahlen', 'setzen', 'haus', 'strasse', 'flaeche', 'pipette'];

function werkstattDeck(werkzeug: Werkzeug, kannZurueck: boolean, kannVor: boolean): DeckSpec {
  const tool = (w: (typeof WERKZEUGE)[number]): DeckCommand => ({ id: w.id, label: w.name, icon: symbolIcon(WERKZEUG_SYMBOL[w.id]), hint: w.hilfe, pressed: werkzeug === w.id });
  const byId = (id: Werkzeug) => tool(WERKZEUGE.find((w) => w.id === id)!);
  return {
    modes: [
      {
        id: 'werkstatt',
        label: 'Werkstatt',
        icon: symbolIcon('bauen'),
        grid: [
          byId('wahlen'),
          byId('setzen'),
          byId('haus'),
          byId('strasse'),
          byId('flaeche'),
          byId('hex'),
          byId('vorlage'),
          { id: 'zurueck', label: 'Rückgängig', icon: symbolIcon('zurueck'), hint: 'Strg+Z', disabled: !kannZurueck, reason: 'Es gibt nichts zurückzunehmen' },
          { id: 'vor', label: 'Wiederholen', icon: symbolIcon('vor'), hint: 'Strg+Y', disabled: !kannVor, reason: 'Es gibt nichts zu wiederholen' },
        ],
      },
    ],
  };
}

function istDesktop(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: fine) and (min-width: 1024px)').matches;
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

export function ConsoleWeltbau({ geteilt }: { geteilt?: string } = {}) {
  useWorldIntentGuard();
  const [desktop, setDesktop] = useState(istDesktop);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine) and (min-width: 1024px)');
    const f = () => setDesktop(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  if (!desktop) {
    return (
      <ConsoleFrame tab={null}>
        <p style={{ padding: 24, font: '16px/1.5 system-ui' }}>Der Welt-Editor ist für den Desktop gedacht: mit Maus, Tastatur und einem Fenster ab 1024 Pixel Breite. Die Stadt selbst kannst du auch auf dem Handy ansehen und begehen.</p>
        <button type="button" style={knopf()} onClick={() => navigate(paths.mutschelbachKenney)}>
          Zur Stadt
        </button>
      </ConsoleFrame>
    );
  }
  return <Editor geteilt={geteilt} />;
}

function Editor({ geteilt }: { geteilt?: string }) {
  const welt = useMemo(() => buildWelt(WELT_SEED), []);
  const [verlauf, setVerlauf] = useState(() => neuerVerlauf(ladeBau()));
  const doc = verlauf.jetzt;
  const angew = useMemo(() => anwenden(welt.teile, welt.blocker, doc), [welt, doc]);
  const boxen = useMemo(() => angew.teile.map((t) => (hasKenneyModel(t) ? placementBox(t) : null)), [angew]);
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
  const zellen = useZellen(angew.teile);

  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('wahlen');
  const [tab, setTab] = useState<'teile' | 'haus' | 'gelaende' | 'vorlagen'>('teile');
  const [paletteWahl, setPaletteWahl] = useState<PaletteEintrag | null>(null);
  const [fest, setFest] = useState(true);
  const [rotY, setRotY] = useState<KenneyRotY>(0);
  const [hoehe, setHoehe] = useState(0);
  const [skalaFaktor, setSkalaFaktor] = useState(1);
  const [raster, setRaster] = useState<RasterModus>('zelle');
  const [haus, setHaus] = useState(HAUS_STANDARD);
  const [hexArt, setHexArt] = useState('grass');
  const [vorlagen, setVorlagen] = useState<Vorlage[]>(() => ladeVorlagen());
  const [vorlageId, setVorlageId] = useState<string | null>(null);
  const [viertel, setViertel] = useState(0);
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
  const [kameraZiel, setKameraZiel] = useState<{ x: number; z: number; dist: number; nonce: number } | null>(null);
  const koordRef = useRef<HTMLSpanElement>(null);
  const dateiRef = useRef<HTMLInputElement>(null);

  const vorlage = vorlagen.find((v) => v.id === vorlageId) ?? null;
  const sel = useMemo(() => {
    const set = new Set(auswahl);
    return angew.teile.filter((t) => set.has(t.id));
  }, [angew, auswahl]);

  const zustand = useRef<EditorZustand>(null as unknown as EditorZustand);
  zustand.current = { werkzeug, palette: paletteWahl, fest, rotY, hoehe, skalaFaktor, raster, haus, hexArt, vorlage, viertel, doc, teile: angew.teile, boxen, indexVonId, auswahl: new Set(auswahl), blocker: angew.blocker, sperren: SPERREN };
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
    const id = window.setTimeout(() => {
      if (schreiben(doc) === null) setGespeichert('zugross');
      else setGespeichert(speichereBau(doc) ? 'ja' : 'nein');
    }, 400);
    setGespeichert((g) => (g === 'zugross' ? g : 'nein'));
    return () => window.clearTimeout(id);
  }, [doc]);
  useEffect(() => speichereVorlagen(vorlagen), [vorlagen]);

  const wende = (f: (d: WeltBau) => WeltBau) => {
    const next = f(neuste.current.doc);
    setVerlauf((v) => festhalten(v, next));
  };

  const aktionen = useRef<Aktionen>(null as unknown as Aktionen);
  aktionen.current = {
    auswaehlen(id, additiv, gruppe) {
      if (id === null) return setAuswahl([]);
      const { doc: d, angew: a } = neuste.current;
      const teil = a.teile.find((x) => x.id === id);
      const ids = gruppe && teil ? gruppeVon(d, a.teile, teil).map((x) => x.id) : [id];
      setAuswahl((alt) => {
        if (!additiv) return alt.includes(id) && alt.length > 0 && ids.every((i) => alt.includes(i)) ? alt : ids;
        return ids.every((i) => alt.includes(i)) ? alt.filter((i) => !ids.includes(i)) : [...new Set([...alt, ...ids])];
      });
    },
    auswaehlenViele(ids, additiv) {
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
      setVerlauf((vl) => festhalten(vl, r.doc));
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
          setVerlauf((vl) => festhalten(vl, r.doc));
        }
      }
    },
    hexAn(id) {
      const t = neuste.current.angew.teile.find((x) => x.id === id);
      if (!t) return;
      const a = hexTauschen(t, zustand.current.hexArt);
      if (a) wende((d) => aendern(d, t, a));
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
    setVerlauf((v) => festhalten(v, r.doc));
    setAuswahl(r.ids);
  };
  const drehenAktion = () => {
    const w = zustand.current.werkzeug;
    if (w === 'wahlen') {
      if (neuste.current.sel.length > 0) wende((d) => drehenAuswahl(d, neuste.current.sel, 1));
    } else if (w === 'haus') {
      setHaus((h) => ({ ...h, tuer: ({ n: 'o', o: 's', s: 'w', w: 'n' } as const)[h.tuer] }));
    } else if (w === 'vorlage') setViertel((n) => (n + 1) % 4);
    else setRotY((r) => drehen(r, 1));
  };
  const hoeherTiefer = (richtung: 1 | -1) => {
    if (zustand.current.werkzeug === 'wahlen') {
      if (neuste.current.sel.length > 0) wende((d) => verschieben(d, neuste.current.sel, 0, richtung * STUFE, 0));
    } else setHoehe((h) => Math.max(0, Math.round((h + richtung * STUFE) * 100) / 100));
  };
  const groesserKleiner = (f: number) => {
    if (zustand.current.werkzeug === 'wahlen') {
      if (neuste.current.sel.length > 0) wende((d) => skalieren(d, neuste.current.sel, f));
    } else setSkalaFaktor((s) => Math.max(0.25, Math.min(8, Math.round(s * f * 100) / 100)));
  };

  useEffect(() => {
    const tasten = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        setVerlauf((v) => (e.shiftKey ? wiederholen(v) : rueckgaengig(v)));
      } else if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        setVerlauf(wiederholen);
      } else if ((e.ctrlKey || e.metaKey) && k === 'd') {
        e.preventDefault();
        kopieren();
      } else if ((e.ctrlKey || e.metaKey) && k === 's') {
        e.preventDefault();
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (e.shiftKey && /^Digit[1-6]$/.test(e.code)) {
        const w = ANGEHEFTET[Number(e.code.slice(5)) - 1];
        if (w) setWerkzeug(w);
      } else if (k === 'f') {
        setRingMitte({ ...zeigerRef.current });
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        loeschen();
      } else if (k === 'r') drehenAktion();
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
    setVerlauf((v) => festhalten(v, r.doc));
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
      setVerlauf((v) => festhalten(v, r.doc));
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
    if (!(await askConfirm({ title: 'Für alle veröffentlichen?', text: 'Dieser Bau ersetzt die Stadt Mutschelbach für alle Spieler der Mehrspieler-Welt (bei ihrem nächsten Laden). Das darf nur der Betreiber.', action: 'Weiter' }))) return;
    const schluessel = await askText({ title: 'Betreiber-Schlüssel', text: 'Wird nur für diese Anfrage gesendet und nicht gespeichert.', action: 'Veröffentlichen', secret: true });
    if (!schluessel) return;
    meldeErgebnis(await veroeffentlicheStandardBau(doc, schluessel), 'Veröffentlicht. Alle sehen die Stadt beim nächsten Laden der Welt.');
  };
  const standardLaden = async () => {
    const r = await holeStandardBau();
    if (!r) return setMeldung('Es ist noch nichts für alle veröffentlicht.');
    if (!(await askConfirm({ title: 'Veröffentlichten Stand laden?', text: `Du holst die Stadt, wie alle sie sehen (${r.doc.neu.length} neue Teile, ${r.doc.weg.length} entfernte), als deinen Bau. Dein aktueller Bau wird ersetzt (Rückgängig bringt ihn zurück).`, action: 'Laden' }))) return;
    setVerlauf((v) => festhalten(v, r.doc));
    setAuswahl([]);
  };
  const zurueckziehen = async () => {
    if (!(await askConfirm({ title: 'Veröffentlichung zurückziehen?', text: 'Alle sehen danach wieder die ursprüngliche Stadt.', action: 'Weiter', danger: true }))) return;
    const schluessel = await askText({ title: 'Betreiber-Schlüssel', text: 'Wird nur für diese Anfrage gesendet und nicht gespeichert.', action: 'Zurückziehen', secret: true });
    if (!schluessel) return;
    meldeErgebnis(await zieheStandardBauZurueck(schluessel), 'Zurückgezogen. Alle sehen wieder die ursprüngliche Stadt.');
  };
  const alleZurueck = async () => {
    if (istLeer(doc)) return;
    if (!(await askConfirm({ title: 'Alle Änderungen verwerfen?', text: 'Die Stadt kehrt zum Stand ohne deine Änderungen zurück. Mit Rückgängig (Strg+Z) holst du sie wieder.', action: 'Verwerfen' }))) return;
    setVerlauf((v) => festhalten(v, leeresBau(WELT_ID, WELT_SEED)));
    setAuswahl([]);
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

  const abschnitt: React.CSSProperties = { borderTop: '1px solid rgba(128,128,128,.3)', paddingTop: 8, marginTop: 8 };

  return (
    <ConsoleFrame tab={null}>
      <div style={{ display: 'grid', gridTemplateColumns: '270px 1fr 250px', gridTemplateRows: 'auto 1fr auto auto', gap: 8, height: 'calc(100dvh - 150px)', minHeight: 480, font: '13px/1.4 system-ui' }} data-testid="weltbau">
        <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <button type="button" style={knopf()} onClick={() => setKameraZiel({ x: 0, z: 20, dist: 110, nonce: Date.now() })}>
            Stadtmitte
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" style={knopf()} onClick={() => navigate(paths.mutschelbachKenney)} title="Mit deinen Änderungen durch die Stadt laufen">
            Ausprobieren
          </button>
          <button type="button" style={knopf()} onClick={exportieren}>
            Exportieren
          </button>
          <button type="button" style={knopf()} onClick={() => void teilen()} disabled={teilt} title="Den Bau verschlüsselt ablegen und einen Link zum Weitergeben erzeugen">
            {teilLink ? 'Teilen aktualisieren' : 'Teilen'}
          </button>
          {teilLink && (
            <button type="button" style={knopf()} onClick={() => void teilenBeenden()}>
              Teilen beenden
            </button>
          )}
          <button type="button" style={knopf()} onClick={() => void veroeffentlichen()} title="Nur für den Betreiber: diesen Bau zur Stadt für alle machen">
            Für alle veröffentlichen
          </button>
          <button type="button" style={knopf()} onClick={() => void standardLaden()} title="Die Stadt holen, wie alle sie gerade sehen">
            Stand aller laden
          </button>
          <button type="button" style={knopf()} onClick={() => void zurueckziehen()} title="Nur für den Betreiber">
            Veröffentlichung zurückziehen
          </button>
          <button type="button" style={knopf()} onClick={() => dateiRef.current?.click()}>
            Laden
          </button>
          <input ref={dateiRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importieren(e.target.files?.[0]).then(() => (e.target.value = ''))} />
          <button type="button" style={knopf()} onClick={() => void alleZurueck()} disabled={istLeer(doc)}>
            Alles verwerfen
          </button>
        </div>

        <div style={{ overflowY: 'auto', paddingRight: 4 }} data-testid="weltbau-links">
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(
              [
                ['teile', 'Teile'],
                ['haus', 'Haus'],
                ['gelaende', 'Gelände'],
                ['vorlagen', 'Vorlagen'],
              ] as const
            ).map(([id, name]) => (
              <button key={id} type="button" style={knopf(tab === id)} onClick={() => setTab(id)}>
                {name}
              </button>
            ))}
          </div>
          {tab === 'teile' && (
            <div style={{ marginTop: 8 }}>
              <input style={{ ...feld, width: '100%', boxSizing: 'border-box' }} placeholder="Teil suchen (z. B. Laterne, Dach, Tür)" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Teil suchen" />
              {suche.trim() ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 6 }}>
                  {treffer.length === 0 && <em>Nichts gefunden.</em>}
                  {treffer.map((e) => (
                    <PaletteKnopf key={`${e.kit}/${e.model}`} e={e} aktiv={paletteWahl?.model === e.model && paletteWahl.kit === e.kit} onWahl={wahl} />
                  ))}
                </div>
              ) : (
                kategorien.map((k) => (
                  <div key={k.id} style={{ marginTop: 6 }}>
                    <button type="button" style={{ ...knopf(), width: '100%', textAlign: 'left' }} onClick={() => setOffen((o) => (o.has(k.id) ? new Set([...o].filter((x) => x !== k.id)) : new Set([...o, k.id])))} aria-expanded={offen.has(k.id)}>
                      {offen.has(k.id) ? '▾' : '▸'} {k.name} ({k.eintraege.length})
                    </button>
                    {offen.has(k.id) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 3, maxHeight: 360, overflowY: 'auto' }}>
                        {k.eintraege.map((e) => (
                          <PaletteKnopf key={`${e.kit}/${e.model}`} e={e} aktiv={paletteWahl?.model === e.model && paletteWahl.kit === e.kit} onWahl={wahl} />
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          {tab === 'haus' && (
            <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 6, alignItems: 'center' }}>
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
              <button type="button" style={{ ...knopf(werkzeug === 'haus'), gridColumn: '1 / -1' }} onClick={() => setWerkzeug('haus')}>
                Haus bauen (3)
              </button>
              <p style={{ gridColumn: '1 / -1', margin: 0, opacity: 0.8 }}>Ein Klick setzt das ganze Haus als Gruppe. Fenster, Dach oder Tür lassen sich danach einzeln tauschen oder löschen (mit Alt klicken wählt ein einzelnes Teil).</p>
            </div>
          )}
          {tab === 'gelaende' && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" style={knopf(werkzeug === 'strasse')} onClick={() => setWerkzeug('strasse')}>
                  Straße malen (4)
                </button>
                <button type="button" style={knopf(werkzeug === 'strasseWeg')} onClick={() => setWerkzeug('strasseWeg')}>
                  Straße weg (5)
                </button>
              </div>
              <p style={{ opacity: 0.8 }}>Mit gedrückter Maustaste über die Zellen ziehen. Pflaster entsteht nur auf freien Zellen.</p>
              <div style={abschnitt}>
                <strong>Hexkacheln im Umland (6)</strong>
                <p style={{ margin: '4px 0', opacity: 0.8 }}>Art wählen, dann im Umland eine Kachel anklicken. Bäume darauf bleiben stehen (zum Löschen auswählen).</p>
                {HEX_ARTEN.map((a) => (
                  <label key={a.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '2px 0' }}>
                    <input
                      type="radio"
                      name="hexart"
                      checked={hexArt === a.id}
                      onChange={() => {
                        setHexArt(a.id);
                        setWerkzeug('hex');
                      }}
                    />
                    {a.name}
                    {!a.flach && <span style={{ opacity: 0.6 }}> (nicht begehbar)</span>}
                  </label>
                ))}
              </div>
            </div>
          )}
          {tab === 'vorlagen' && (
            <div style={{ marginTop: 8 }}>
              <p style={{ margin: '0 0 6px', opacity: 0.8 }}>Wähle Teile aus und speichere sie als Vorlage, dann lässt sie sich beliebig oft stempeln (7).</p>
              <button type="button" style={knopf()} disabled={sel.length === 0} onClick={alsVorlage}>
                Auswahl als Vorlage speichern
              </button>
              {vorlagen.length === 0 && <p style={{ opacity: 0.8 }}>Noch keine Vorlagen auf diesem Gerät.</p>}
              {vorlagen.map((v) => (
                <div key={v.id} style={{ display: 'flex', gap: 4, marginTop: 6, alignItems: 'center' }}>
                  <button
                    type="button"
                    style={{ ...knopf(vorlageId === v.id && werkzeug === 'vorlage'), flex: 1, textAlign: 'left' }}
                    onClick={() => {
                      setVorlageId(v.id);
                      setViertel(0);
                      setWerkzeug('vorlage');
                    }}
                  >
                    {v.name} ({v.teile.length})
                  </button>
                  <button type="button" style={knopf()} aria-label={`${v.name} umbenennen`} onClick={() => {
                    void askText({ title: 'Name der Vorlage', action: 'Umbenennen' }, v.name).then((n) => {
                      if (n && n.trim()) setVorlagen((l) => l.map((x) => (x.id === v.id ? { ...x, name: n.trim().slice(0, 40) } : x)));
                    });
                  }}>
                    ✎
                  </button>
                  <button type="button" style={knopf()} aria-label={`${v.name} löschen`} onClick={() => setVorlagen((l) => l.filter((x) => x.id !== v.id))}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', minHeight: 0 }} tabIndex={-1}>
          <Canvas camera={{ fov: 50, near: 0.5, far: 5000 }} dpr={[1, 1.5]} gl={{ antialias: true }}>
            <Szene zustand={zustand} aktionen={aktionen} zellen={zellen} kameraZiel={kameraZiel} />
          </Canvas>
          <div style={{ position: 'absolute', left: 10, top: 10, padding: '4px 8px', background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 8, pointerEvents: 'none' }}>
            {WERKZEUGE.find((w) => w.id === werkzeug)?.hilfe}
          </div>
          <div style={{ position: 'absolute', right: 10, bottom: 10, padding: '4px 8px', background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 8, pointerEvents: 'none' }}>
            <span ref={koordRef}>x – · z –</span>
          </div>
        </div>

        <div style={{ overflowY: 'auto' }} data-testid="weltbau-rechts">
          <strong>Auswahl</strong>
          {sel.length === 0 ? (
            <p style={{ margin: '4px 0', opacity: 0.8 }}>Nichts ausgewählt. Teil anklicken (Umschalt: mehrere, Alt: nur dieses Teil aus einem Haus oder einer Gruppe).</p>
          ) : (
            <p style={{ margin: '4px 0' }}>
              {einzel ? `${einzel.model} (${einzel.kit})` : `${sel.length} Teile`}
              {einzel && (
                <>
                  <br />
                  x {einzel.pos[0].toFixed(1)} · y {einzel.pos[1].toFixed(1)} · z {einzel.pos[2].toFixed(1)} · {einzel.rotY ?? 0}°
                  <br />
                  {einzel.neuImDokument ? 'von dir gesetzt' : 'aus der erzeugten Stadt'}
                </>
              )}
            </p>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={drehenAktion} title="R">
              Drehen
            </button>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={kopieren} title="Strg+D">
              Kopieren
            </button>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={loeschen} title="Entf">
              Löschen
            </button>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={() => hoeherTiefer(1)} title="Bild ↑">
              Höher
            </button>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={() => hoeherTiefer(-1)} title="Bild ↓">
              Tiefer
            </button>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={() => groesserKleiner(1.1)} title="+">
              Größer
            </button>
            <button type="button" style={knopf()} disabled={sel.length === 0} onClick={() => groesserKleiner(1 / 1.1)} title="−">
              Kleiner
            </button>
            <button
              type="button"
              style={knopf()}
              disabled={!hatDach}
              onClick={() => {
                const specs = dachFuer(sel);
                if (specs.length === 0) return;
                const r = setzen(neuste.current.doc, specs, 'Dach');
                setVerlauf((v) => festhalten(v, r.doc));
              }}
              title="Satteldach über die gewählten festen Teile"
            >
              Dach darüber
            </button>
            <button type="button" style={knopf()} disabled={sel.length < 2} onClick={() => wende((d) => gruppieren(d, sel, 'Gruppe'))}>
              Gruppieren
            </button>
            <button
              type="button"
              style={knopf()}
              disabled={!sel.some((t) => t.gruppe)}
              onClick={() => {
                const gs = new Set(sel.map((t) => t.gruppe).filter((g): g is string => !!g));
                wende((d) => [...gs].reduce((acc, g) => aufloesen(acc, g), d));
              }}
            >
              Gruppe lösen
            </button>
            <button
              type="button"
              style={knopf()}
              disabled={sel.length === 0 || !paletteWahl}
              onClick={() => paletteWahl && wende((d) => ersetzenModell(d, sel, paletteWahl.kit, paletteWahl.model))}
              title={paletteWahl ? `Durch „${paletteWahl.name}“ ersetzen` : 'Erst ein Teil in der Palette wählen'}
            >
              Ersetzen
            </button>
            <button type="button" style={knopf()} disabled={!orig} onClick={() => wende((d) => zuruecksetzen(d, sel.filter((t) => !t.neuImDokument).map((t) => t.id)))} title="Erzeugte Teile wieder so, wie die Stadt sie baut">
              Original
            </button>
          </div>

          <div style={abschnitt}>
            <strong>Beim Setzen</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 6, alignItems: 'center', marginTop: 4 }}>
              <label htmlFor="raster">Raster</label>
              <select id="raster" style={feld} value={raster} onChange={(e) => setRaster(e.target.value as RasterModus)}>
                {Object.entries(RASTER_MODI).map(([id, m]) => (
                  <option key={id} value={id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <label htmlFor="fest">Fest</label>
              <input id="fest" type="checkbox" checked={fest} onChange={(e) => setFest(e.target.checked)} />
              <span>Höhe</span>
              <span>
                {hoehe.toFixed(1)} m ·{' '}
                <button type="button" style={knopf()} onClick={() => setHoehe(0)}>
                  0
                </button>
              </span>
              <span>Größe</span>
              <span>× {skalaFaktor}</span>
              <span>Drehung</span>
              <span>{werkzeug === 'vorlage' ? viertel * 90 : rotY}°</span>
            </div>
            {paletteWahl && <p style={{ margin: '4px 0', opacity: 0.8 }}>Gewählt: {paletteWahl.name}</p>}
          </div>

          <div style={abschnitt}>
            <strong>Stand</strong>
            <p style={{ margin: '4px 0' }}>
              Neue Teile: {neuTeile} von {LIMITS.neu}
              {neuTeile > LIMITS.neu * 0.8 && <span style={{ color: '#e8a13a' }}> (fast voll)</span>}
              <br />
              Entfernt: {doc.weg.length} · Verschoben: {doc.bewegt.length}
              <br />
              Teile insgesamt: {angew.teile.length}
              <br />
              {gespeichert === 'ja' ? 'Auf diesem Gerät gespeichert.' : gespeichert === 'nein' ? 'Speichert …' : 'Zu groß zum Speichern! Exportiere die Datei oder räume auf.'}
            </p>
            {angew.verwaist.length > 0 && <p style={{ color: '#e8a13a' }}>{angew.verwaist.length} Änderungen passen nicht mehr zur Stadt und werden ignoriert.</p>}
          </div>
          <details style={abschnitt}>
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
        </div>

        <div style={{ gridColumn: '1 / -1' }} data-testid="weltbau-fussleiste">
          <QuickBar
            commands={werkstattDeck(werkzeug, false, false).modes[0]!.grid.filter((x): x is DeckCommand => !!x).concat([{ id: 'pipette', label: 'Pipette', icon: symbolIcon('pipette'), hint: 'Teil aufnehmen' }])}
            pinned={ANGEHEFTET}
            onCommand={(cmd) => setWerkzeug(cmd.id as Werkzeug)}
          />
          <CommandDeck
            map={
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }} data-testid="weltbau-karte">
                <Minimap points={punkte} bounds={karte} size={120} names={{ item: 'Teile', selected: 'Auswahl' }} />
                <MapLayers defs={EBENEN} state={ebenen} onToggle={(id) => setEbenen((s) => toggleLayer(s, id))} />
              </div>
            }
            spec={werkstattDeck(werkzeug, verlauf.zurueck.length > 0, verlauf.vor.length > 0)}
            mode="werkstatt"
            onCommand={(_, c) => {
              if (c.id === 'zurueck') setVerlauf(rueckgaengig);
              else if (c.id === 'vor') setVerlauf(wiederholen);
              else setWerkzeug(c.id as Werkzeug);
            }}
            selection={
        <div style={{ minHeight: 20, color: hinweis ? (hinweis.weich ? '#e8a13a' : '#e0443b') : 'inherit' }} role="status" aria-live="polite" data-testid="weltbau-status">
          {meldung ? (
            <>
              {meldung}{' '}
              <button type="button" style={knopf()} onClick={() => setMeldung(null)}>
                OK
              </button>
            </>
          ) : (
            (hinweis?.text ?? 'Bereit. Palette links, Werkzeuge oben, Kamera mit der rechten Maustaste.')
          )}
        </div>
            }
          />
        </div>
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
            else if (id === 'karte') document.querySelector('[data-testid="weltbau-karte"]')?.scrollIntoView?.({ block: 'nearest' });
          }}
          onClose={() => setRingMitte(null)}
        />
      </div>
    </ConsoleFrame>
  );
}

function PaletteKnopf({ e, aktiv, onWahl }: { e: PaletteEintrag; aktiv: boolean; onWahl: (e: PaletteEintrag) => void }) {
  return (
    <button type="button" style={{ ...knopf(aktiv), textAlign: 'left', fontWeight: 500 }} onClick={() => onWahl(e)} title={`${e.kit} / ${e.model}`}>
      {e.name}
      {e.fest ? ' ▪' : ''}
    </button>
  );
}

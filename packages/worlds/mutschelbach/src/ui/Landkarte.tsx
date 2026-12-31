import { drawMapMarker, useHud } from '@brett-und-blatt/hud';
import { KnsButton, KnsDialog, useInputIntent } from '@brett-und-blatt/ui';
import { grafikStand, useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { begrenzeMpp, begrenzeSicht, entfernung, kartenInhalt, maleKarte, mppGanz, ortsName, WELT_KARTE, type KartenLage, type Marke } from '../karte/ansicht';
import { flugAusschnitt, maleFlugnetz, stationAn, type FlugStation } from '../karte/flug';
import { kachelnZu } from '../karte/kacheln';
import { kartenEintraege, sichtbareEintraege } from '../karte/namen';
import { STIL_GEMALT } from '../karte/stil';
import type { Welt } from '../welt';
import type { LageSpeicher } from './kartenLage';

/*
 * Minikarte und große Karte von Mutschelbach (zoombar von der ganzen Welt bis zum Boden).
 * Große Karte: ziehen, Rad oder zwei Finger zoomen, Tippen setzt eine Marke (nochmal Tippen löscht sie).
 * Tastatur: Pfeile/WASD, +/−, Enter, Pos1, M/Esc. Controller: Stick und Steuerkreuz, LT/RT, A Marke,
 * X zu mir, Y zwischen Karte und Knöpfen, B/Select zu.
 */

const STIL = STIL_GEMALT;
/** Zoomstufen der Minikarte (Meter je Punkt): nah, mittel, weit. */
const MINI_MPP = [0.3, 0.9, 3] as const;
const MINI_NAMEN = ['nah', 'mittel', 'weit'] as const;

function richte(canvas: HTMLCanvasElement, breite: number, hoehe: number): { ctx: CanvasRenderingContext2D; dpr: number } | null {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const [w, h] = [Math.round(breite * dpr), Math.round(hoehe * dpr)];
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, dpr };
}

/** `ruht`: Die große Karte liegt darüber; dann zeichnet die kleine nicht und fordert keine Kacheln an. */
export function LandMinikarte({ welt, lage: grob, live, onOpen, ruht = false }: { welt: Welt; lage: KartenLage; live: LageSpeicher; onOpen: () => void; ruht?: boolean }) {
  const hud = useHud();
  // Standort und Blickrichtung kommen an der Bühne vorbei, damit nur die kleine Karte neu zeichnet.
  const genau = useSyncExternalStore(live.abonniere, live.lies);
  const lage = useMemo<KartenLage>(() => ({ ...grob, ...genau }), [grob, genau]);
  // Schwache Geräte zeichnen die Karte eine Stufe gröber: viel weniger Kacheln zu rechnen.
  const { sparsam } = useGrafik();
  const zone = hud.rects.minimap;
  const kante = Math.max(96, Math.round(Math.min(zone?.width ?? 160, zone?.height ?? 160)));
  const kacheln = kachelnZu(welt, STIL);
  const eintraege = useMemo(() => kartenEintraege(welt), [welt]);
  const [stufe, setStufe] = useState(1);
  const [neu, setNeu] = useState(0);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => kacheln.abonniere(() => setNeu((n) => n + 1)), [kacheln]);
  useEffect(() => {
    const r = !ruht && ref.current && richte(ref.current, kante, kante);
    if (!r) return;
    const { ctx } = r;
    const sicht = { x: lage.eigen[0], z: lage.eigen[1], mpp: MINI_MPP[stufe]!, breite: kante, hoehe: kante };
    maleKarte(ctx, kacheln, eintraege, sicht, lage, { mini: true, schaerfe: sparsam ? 1 : r.dpr });
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = STIL.schriftRand;
    ctx.lineWidth = 3.5;
    ctx.fillStyle = STIL.schrift;
    const zeile = (text: string, y: number) => {
      ctx.strokeText(text, kante / 2, y);
      ctx.fillText(text, kante / 2, y);
    };
    zeile('N', 9);
    if (lage.marke) zeile(entfernung(Math.hypot(lage.marke.x - lage.eigen[0], lage.marke.z - lage.eigen[1])), kante - 12);
  }, [kacheln, eintraege, lage, stufe, kante, neu, ruht, sparsam, lage.erkundet?.version]);
  const ort = ortsName(lage.eigen[0], lage.eigen[1]);
  return (
    <div className="mutschelbach-mini" style={{ width: kante, height: kante }}>
      <button type="button" className="mutschelbach-mini-karte bub-game-button" data-hud-minimap="" aria-label={`Minikarte: ${ort}. Große Karte öffnen`} onClick={onOpen}>
        <canvas ref={ref} style={{ width: kante, height: kante }} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="mutschelbach-mini-zoom bub-game-button"
        data-minimap-zoom={MINI_NAMEN[stufe]}
        aria-label={`Minikarte zoomen, jetzt ${MINI_NAMEN[stufe]}`}
        onClick={() => setStufe((s) => (s + 1) % MINI_MPP.length)}
      >
        {stufe === 2 ? '+' : '−'}
      </button>
    </div>
  );
}

/** Greifenreisen: Die Karte zeigt das Flugnetz, Antippen eines Horsts fliegt hin, die Ziele stehen daneben. */
export interface FlugWahl {
  hier: string;
  stationen: readonly FlugStation[];
  linien: readonly (readonly (readonly [number, number])[])[];
  route: readonly (readonly (readonly [number, number])[])[];
  wahl: string | null;
  hinweis: string;
  onWahl: (id: string | null) => void;
  onFlug: (id: string) => void;
}

export interface LandkarteProps {
  welt: Welt;
  lage: KartenLage;
  onMarke?: (m: Marke | null) => void;
  onClose: () => void;
  /** Schnellreise, aufklappbar neben der Karte; bei `flug` die Flugziele, immer sichtbar. */
  children?: ReactNode;
  flug?: FlugWahl;
}

const TASTEN_SCHRITT = 80;
const PAD_TEMPO = 600;
const PAD_ZOOM = 2.6;
const ZIEH_PX = 6;
const TREFFER_PX = 16;
/** Start: die Umgebung mit ein paar hundert Metern. */
const START_MPP = 0.9;
const PAD_HILFE = 'Stick: verschieben · LT/RT: zoomen · A: Marke · X: zu mir · Y: Knöpfe';
const RICHTUNGEN = new Set(['up', 'down', 'left', 'right', 'scrollUp', 'scrollDown']);
const verbundenesPad = () => [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected) ?? null;

export function Landkarte({ welt, lage, onMarke, onClose, children, flug }: LandkarteProps) {
  const kacheln = kachelnZu(welt, STIL);
  const eintraege = useMemo(() => kartenEintraege(welt), [welt]);
  const [reisen, setReisen] = useState(false);
  const [status, setStatus] = useState('');
  const [mitPad] = useState(() => Boolean(verbundenesPad()));
  const flaeche = useRef<HTMLDivElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  // Mit Controller gleich in die aufgeklappte Liste springen; das Kreuz führt sonst zurück auf die Karte.
  useEffect(() => {
    if (reisen && verbundenesPad()) liste.current?.querySelector('button')?.focus();
  }, [reisen]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sicht = useRef({ x: lage.eigen[0], z: lage.eigen[1], mpp: START_MPP });
  const groesse = useRef({ breite: 1, hoehe: 1 });
  const schmutzig = useRef(true);
  /** Beim Öffnen der Flugkarte alle Horste zeigen, sobald die Größe feststeht. */
  const einpassen = useRef(Boolean(flug));
  const stand = { lage, onClose, onMarke, reisen, flug };
  const latest = useRef(stand);
  latest.current = stand;
  schmutzig.current = true;

  const schiebe = useCallback((dx: number, dy: number) => {
    const s = sicht.current;
    [s.x, s.z] = begrenzeSicht(s.x - dx * s.mpp, s.z - dy * s.mpp);
    schmutzig.current = true;
  }, []);
  /** `faktor` > 1 vergrößert; der Punkt `(px, py)` bleibt stehen. */
  const zoome = useCallback((faktor: number, px?: number, py?: number) => {
    const s = sicht.current;
    const { breite, hoehe } = groesse.current;
    const [ax, ay] = [(px ?? breite / 2) - breite / 2, (py ?? hoehe / 2) - hoehe / 2];
    const mpp = begrenzeMpp(s.mpp / faktor);
    [s.x, s.z] = begrenzeSicht(s.x + ax * (s.mpp - mpp), s.z + ay * (s.mpp - mpp));
    s.mpp = mpp;
    schmutzig.current = true;
  }, []);
  const zuMir = useCallback(() => {
    const [x, z] = latest.current.lage.eigen;
    Object.assign(sicht.current, { x, z, mpp: Math.min(sicht.current.mpp, START_MPP) });
    schmutzig.current = true;
  }, []);
  const ganz = useCallback(() => {
    const { breite, hoehe } = groesse.current;
    const f = latest.current.flug;
    if (f) {
      Object.assign(sicht.current, flugAusschnitt(f.stationen, breite, hoehe));
      schmutzig.current = true;
      return;
    }
    Object.assign(sicht.current, { x: (WELT_KARTE.x0 + WELT_KARTE.x1) / 2, z: (WELT_KARTE.z0 + WELT_KARTE.z1) / 2, mpp: mppGanz(breite, hoehe) });
    schmutzig.current = true;
  }, []);

  /** Antippen: Marke setzen (auf ein Zeichen gerastet) oder die vorhandene löschen. */
  const tippe = useCallback(
    (px: number, py: number) => {
      const s = sicht.current;
      const { breite, hoehe } = groesse.current;
      const { marke, eigen, erkundet } = latest.current.lage;
      const f = latest.current.flug;
      if (f) {
        const ziel = stationAn(f.stationen, { ...s, breite, hoehe }, px, py, f.hier);
        if (ziel) f.onFlug(ziel.id);
        else setStatus('Hier wartet kein Greif. Tippe auf einen Punkt.');
        return;
      }
      if (marke && Math.hypot(breite / 2 + (marke.x - s.x) / s.mpp - px, hoehe / 2 + (marke.z - s.z) / s.mpp - py - 10) <= TREFFER_PX) {
        latest.current.onMarke?.(null);
        setStatus('Marke gelöscht.');
        return;
      }
      const treffer = sichtbareEintraege(kartenInhalt(eintraege, latest.current.lage), s.x, s.z, s.mpp, breite, hoehe).find((e) => e.zeichen && Math.hypot(e.px - px, e.py - py) <= TREFFER_PX);
      const x = treffer?.x ?? s.x + (px - breite / 2) * s.mpp;
      const z = treffer?.z ?? s.z + (py - hoehe / 2) * s.mpp;
      const name = treffer?.name ?? (!erkundet || erkundet.kennt(x, z) ? ortsName(x, z) : 'Unerkundet');
      latest.current.onMarke?.({ x, z, name });
      setStatus(`Marke: ${name}${treffer?.zusatz ? `, ${treffer.zusatz}` : ''}, ${entfernung(Math.hypot(x - eigen[0], z - eigen[1]))} entfernt.`);
    },
    [eintraege],
  );

  useEffect(() => {
    let frame = 0;
    const ab = kacheln.abonniere(() => (schmutzig.current = true));
    const bild = () => {
      frame = requestAnimationFrame(bild);
      const [canvas, host] = [canvasRef.current, flaeche.current];
      if (!canvas || !host) return;
      const [breite, hoehe] = [host.clientWidth, host.clientHeight];
      if (breite < 2 || hoehe < 2) return;
      if (breite !== groesse.current.breite || hoehe !== groesse.current.hoehe) {
        groesse.current = { breite, hoehe };
        schmutzig.current = true;
      }
      if (!schmutzig.current) return;
      schmutzig.current = false;
      const r = richte(canvas, breite, hoehe);
      if (!r) return;
      const f = latest.current.flug;
      if (f && einpassen.current) {
        einpassen.current = false;
        Object.assign(sicht.current, flugAusschnitt(f.stationen, breite, hoehe));
      }
      const s = { ...sicht.current, breite, hoehe };
      // Auf der Flugkarte nur Ländernamen, sonst verdecken Orte die Horste.
      const gezeigt = f ? eintraege.filter((e) => e.art === 'land' && e.id !== 'land-stadt') : eintraege;
      const lageJetzt = f ? { ...latest.current.lage, marke: null, ziele: [], lager: [] } : latest.current.lage;
      maleKarte(r.ctx, kacheln, gezeigt, s, lageJetzt, { schaerfe: grafikStand().stufe === 0 ? 1 : Math.min(1.5, r.dpr), davor: f && (() => maleFlugnetz(r.ctx, s, STIL, f)) });
      // Fadenkreuz für Tastatur und Controller.
      if (document.activeElement === host) drawMapMarker(r.ctx, 'target', breite / 2, hoehe / 2, 1.2);
    };
    frame = requestAnimationFrame(bild);
    return () => {
      cancelAnimationFrame(frame);
      ab();
    };
  }, [kacheln, eintraege]);

  const zeiger = useRef(new Map<number, { x: number; y: number }>());
  const geste = useRef({ x: 0, y: 0, bewegt: false, zwei: false });
  const lokal = (e: { clientX: number; clientY: number }) => {
    const r = flaeche.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const runter = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    const p = lokal(e);
    zeiger.current.set(e.pointerId, p);
    if (zeiger.current.size > 1) geste.current.zwei = true;
    else geste.current = { x: p.x, y: p.y, bewegt: false, zwei: false };
  };
  const ziehe = (e: ReactPointerEvent<HTMLDivElement>) => {
    const vorher = zeiger.current.get(e.pointerId);
    if (!vorher) {
      // Maus über einem Horst: Route zeigen.
      const f = latest.current.flug;
      if (f && e.pointerType === 'mouse') {
        const p = lokal(e);
        const ziel = stationAn(f.stationen, { ...sicht.current, ...groesse.current }, p.x, p.y, f.hier);
        e.currentTarget.style.cursor = ziel ? 'pointer' : '';
        if (ziel) f.onWahl(ziel.id);
      }
      return;
    }
    const p = lokal(e);
    const g = geste.current;
    if (!g.bewegt && Math.hypot(p.x - g.x, p.y - g.y) > ZIEH_PX) g.bewegt = true;
    const anderer = [...zeiger.current].find(([id]) => id !== e.pointerId)?.[1];
    zeiger.current.set(e.pointerId, p);
    if (anderer) {
      const d0 = Math.hypot(vorher.x - anderer.x, vorher.y - anderer.y);
      const d1 = Math.hypot(p.x - anderer.x, p.y - anderer.y);
      schiebe((p.x - vorher.x) / 2, (p.y - vorher.y) / 2);
      if (d0 > 10) zoome(d1 / d0, (p.x + anderer.x) / 2, (p.y + anderer.y) / 2);
    } else if (g.bewegt) schiebe(p.x - vorher.x, p.y - vorher.y);
  };
  const hoch = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!zeiger.current.delete(e.pointerId)) return;
    const g = geste.current;
    if (e.type === 'pointercancel' || g.bewegt || g.zwei || zeiger.current.size > 0) return;
    const p = lokal(e);
    tippe(p.x, p.y);
  };

  useEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    const rad = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const p = lokal(e);
      zoome(Math.exp(-Math.max(-300, Math.min(300, delta)) * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y);
    };
    el.addEventListener('wheel', rad, { passive: false });
    return () => el.removeEventListener('wheel', rad);
  }, [zoome]);

  // In der Erfassungsphase, damit hinter der Karte nichts reagiert.
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
      if (e.code === 'KeyM' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) latest.current.onClose();
        return;
      }
      e.stopPropagation();
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) return;
      const s = e.shiftKey ? TASTEN_SCHRITT * 3 : TASTEN_SCHRITT;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') schiebe(s, 0);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') schiebe(-s, 0);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') schiebe(0, s);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') schiebe(0, -s);
      else if (e.key === '+' || e.key === '=') zoome(1.4);
      else if (e.key === '-') zoome(1 / 1.4);
      else if (e.key === 'Enter') {
        if (!e.repeat) tippe(groesse.current.breite / 2, groesse.current.hoehe / 2);
      } else if (e.code === 'Home') zuMir();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', taste, true);
    return () => window.removeEventListener('keydown', taste, true);
  }, [schiebe, zoome, tippe, zuMir]);

  useInputIntent((intent, source) => {
    if (source !== 'gamepad' || intent === 'menu' || intent === 'toggleCursor') return false;
    const host = flaeche.current;
    const aufKarte = document.activeElement === host;
    if (intent === 'cancel') latest.current.onClose();
    else if (intent === 'secondary' || intent === 'zonePrev' || intent === 'zoneNext') {
      if (aufKarte) host?.parentElement?.parentElement?.querySelector<HTMLButtonElement>(latest.current.flug ? '[data-greifziel]' : '[data-karte="ich"]')?.focus();
      else host?.focus({ preventScroll: true });
    } else if (aufKarte && RICHTUNGEN.has(intent)) {
      // Auf der Karte verschieben Stick und Kreuz nur, der Fokus bleibt; die Bewegung macht die Schleife unten.
      return true;
    } else if (intent === 'confirm') {
      if (document.activeElement instanceof HTMLButtonElement) return false;
      tippe(groesse.current.breite / 2, groesse.current.hoehe / 2);
    } else if (intent === 'inspect') zuMir();
    else return false;
    return true;
  }, 30);

  useEffect(() => {
    let frame = 0;
    let davor = performance.now();
    const pad = verbundenesPad;
    // Die Taste, die die Karte geöffnet hat, zählt erst nach dem Loslassen wieder.
    let select = Boolean(pad()?.buttons[8]?.pressed);
    const lauf = (jetzt: number) => {
      frame = requestAnimationFrame(lauf);
      const dt = Math.min(0.1, (jetzt - davor) / 1000);
      davor = jetzt;
      const p = pad();
      if (!p) return;
      const gedrueckt = Boolean(p.buttons[8]?.pressed);
      if (gedrueckt && !select) latest.current.onClose();
      select = gedrueckt;
      const achse = (i: number) => (Math.abs(p.axes[i] ?? 0) > 0.2 ? p.axes[i]! : 0);
      // Stick und Kreuz nur auf der Karte selbst; auf Knöpfen wandert damit der Fokus.
      const aufKarte = document.activeElement === flaeche.current;
      const k = (i: number) => (p.buttons[i]?.pressed ? 1 : 0);
      const dx = achse(0) + k(15) - k(14);
      const dy = achse(1) + k(13) - k(12);
      if (aufKarte && (dx || dy)) schiebe(-dx * PAD_TEMPO * dt, -dy * PAD_TEMPO * dt);
      const z = (p.buttons[7]?.value ?? 0) - (p.buttons[6]?.value ?? 0);
      if (Math.abs(z) > 0.1) zoome(Math.exp(z * Math.log(PAD_ZOOM) * dt));
    };
    frame = requestAnimationFrame(lauf);
    return () => cancelAnimationFrame(frame);
  }, [schiebe, zoome]);

  const marke = flug ? null : lage.marke;
  return (
    <KnsDialog title={flug ? 'Greifenreisen' : 'Karte von Mutschelland'} onClose={onClose} size="l" layerClassName="hud-fullmap-layer" className={`hud-window hud-fullmap mutschelbach-karte${flug ? ' mutschelbach-flugkarte' : ''}${mitPad ? ' mutschelbach-karte-pad' : ''}`} data-hud-map-window="">
      <div className="hud-fullmap-bar">
        <KnsButton onClick={zuMir} data-karte="ich">
          Zu mir
        </KnsButton>
        <KnsButton onClick={ganz} aria-label={flug ? 'Alle Horste zeigen' : 'Ganze Welt zeigen'} data-karte="ganz">
          Alles
        </KnsButton>
        <KnsButton onClick={() => zoome(1 / 1.6)} aria-label="Karte verkleinern" data-karte="weiter">
          −
        </KnsButton>
        <KnsButton onClick={() => zoome(1.6)} aria-label="Karte vergrößern" data-karte="naeher">
          +
        </KnsButton>
        {marke && (
          <KnsButton onClick={() => onMarke?.(null)} data-karte="marke-weg">
            Marke weg
          </KnsButton>
        )}
        {children && !flug && (
          <KnsButton aria-pressed={reisen} onClick={() => setReisen((r) => !r)} aria-label="Schnellreise" data-karte="reisen">
            Reisen
          </KnsButton>
        )}
      </div>
      <div className="hud-fullmap-main">
        <div
          ref={flaeche}
          className="hud-fullmap-surface"
          role="application"
          aria-label={`Karte, Norden oben. Du bist hier: ${ortsName(lage.eigen[0], lage.eigen[1])}. Pfeiltasten verschieben, Plus und Minus zoomen, ${flug ? 'Enter fliegt zum Horst in der Mitte.' : 'Enter setzt in der Mitte eine Marke.'}`}
          tabIndex={0}
          {...(flug ? {} : { 'data-bub-autofocus': '' })}
          data-karte="flaeche"
          onPointerDown={runter}
          onPointerMove={ziehe}
          onPointerUp={hoch}
          onPointerCancel={hoch}
          onContextMenu={(e) => e.preventDefault()}
          onFocus={() => (schmutzig.current = true)}
          onBlur={() => (schmutzig.current = true)}
        >
          <canvas ref={canvasRef} aria-hidden="true" />
        </div>
        {(reisen || flug) && (
          <div ref={liste} className="hud-fullmap-panel" data-scroll-container data-karte="reiseliste">
            {children}
          </div>
        )}
      </div>
      <p className="hud-fullmap-status" role="status">
        {flug ? status || flug.hinweis : status || (marke ? `Marke: ${marke.name}, ${entfernung(Math.hypot(marke.x - lage.eigen[0], marke.z - lage.eigen[1]))} entfernt.` : (mitPad ? PAD_HILFE : 'Tippe auf die Karte, um dir ein Ziel zu markieren.'))}
      </p>
    </KnsDialog>
  );
}

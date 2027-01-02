import type { LebensRaum } from '@brett-und-blatt/weltbau';
import type { KenneyBox, KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { KenneyMerged, KenneyParts } from '@brett-und-blatt/kenney3d';
import { ZELLE, istHexKachel, rampe, trage, zelleVon, zellenZwischen, type AufgeloestesTeil, type Mitbauer, FLAECHE_ZELLE, eckeVon, zaunZwischen, zellenImKreis, STIMMUNG_TAG } from '@brett-und-blatt/weltbau';
import { Wesen } from '@brett-und-blatt/welt3d/wesen';
import { Auftraege } from '@brett-und-blatt/welt3d/auftraege';
import { Atmosphaere } from '@brett-und-blatt/welt3d/atmosphaere';
import { WASSER_Y, type Relief, type Welt } from '@brett-und-blatt/world-mutschelbach';
import { StadtBauten } from '@brett-und-blatt/world-mutschelbach/stadt-ui';
import { Gelaende } from '@brett-und-blatt/world-mutschelbach/gelaende-ui';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, EdgesGeometry, Group, LineBasicMaterial, LineLoop, Raycaster, Vector2 } from 'three';
import { AREA_MAX_CELLS } from '@brett-und-blatt/hud/light';
import type { Aktionen, EditorZustand } from './typen';
import { gerastet, grundHoehe, vorschauFuer, type Vorschau } from './werkzeuge';

/*
 * 3D-Fläche des Welt-Editors (#2116): Kamera von oben (rechte Maustaste dreht, mittlere schiebt, Rad zoomt, Pfeile
 * schieben, Komma/Punkt drehen), Zeiger → Boden bzw. Teil, Vorschau des Werkzeugs und Auswahl als Kantenlinien. Gezeichnet wird je
 * Rasterzelle ein `KenneyMerged`; eine Änderung baut nur die Zellen neu, deren Inhalt sich geändert hat.
 */

interface Zelle {
  key: string;
  list: AufgeloestesTeil[];
  mx: number;
  mz: number;
  groesse: number;
}

const NAH = 32;
const FERN = 160;
/** Ab dieser Entfernung von der Stadtmitte gelten die großen Zellen (Umland und Wald). */
const FERN_AB = 120;

function signatur(t: AufgeloestesTeil): string {
  return `${t.id}|${t.kit}|${t.model}|${t.pos[0]},${t.pos[1]},${t.pos[2]}|${t.rotY ?? 0}|${typeof t.scale === 'number' ? t.scale : (t.scale?.join(',') ?? '')}`;
}

/** Zellen mit stabilen Listen: ändert sich der Inhalt einer Zelle nicht, bleibt dieselbe Liste (und damit das fertige Netz). */
export function useZellen(teile: readonly AufgeloestesTeil[]): Zelle[] {
  const cache = useRef(new Map<string, { sig: string; list: AufgeloestesTeil[] }>());
  return useMemo(() => {
    const gruppen = new Map<string, { groesse: number; cx: number; cz: number; list: AufgeloestesTeil[] }>();
    for (const t of teile) {
      const groesse = Math.hypot(t.pos[0], t.pos[2]) > FERN_AB ? FERN : NAH;
      const cx = Math.floor(t.pos[0] / groesse);
      const cz = Math.floor(t.pos[2] / groesse);
      const key = `${groesse}:${cx},${cz}`;
      let g = gruppen.get(key);
      if (!g) {
        g = { groesse, cx, cz, list: [] };
        gruppen.set(key, g);
      }
      g.list.push(t);
    }
    const alt = cache.current;
    const neu = new Map<string, { sig: string; list: AufgeloestesTeil[] }>();
    const out: Zelle[] = [];
    for (const [key, g] of gruppen) {
      const sig = g.list.map(signatur).join(';');
      const known = alt.get(key);
      const list = known && known.sig === sig ? known.list : g.list;
      neu.set(key, { sig, list });
      out.push({ key, list, mx: (g.cx + 0.5) * g.groesse, mz: (g.cz + 0.5) * g.groesse, groesse: g.groesse });
    }
    cache.current = neu;
    return out;
  }, [teile]);
}

function ZelleAnsicht({ zelle, fokus }: { zelle: Zelle; fokus: RefObject<{ tx: number; tz: number }> }) {
  const g = useRef<Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const f = fokus.current;
    g.current.visible = (zelle.mx - f.tx) ** 2 + (zelle.mz - f.tz) ** 2 <= (SICHT + zelle.groesse) ** 2;
  });
  return (
    <group ref={g}>
      <KenneyMerged placements={zelle.list as readonly KenneyPlacement[]} cellSize={1e6} />
    </group>
  );
}

const SICHT = 650;
const RING_PUNKTE = 96;
/** Zeitabstand, in dem der gehaltene Pinsel wirkt. */
const PINSEL_TAKT = 0.06;

const KANTEN = new EdgesGeometry(new BoxGeometry(1, 1, 1));

function BoxLinie({ box, farbe }: { box: KenneyBox; farbe: string }) {
  const sx = Math.max(0.05, box.max[0] - box.min[0]);
  const sy = Math.max(0.05, box.max[1] - box.min[1]);
  const sz = Math.max(0.05, box.max[2] - box.min[2]);
  return (
    <lineSegments geometry={KANTEN} position={[(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2]} scale={[sx, sy, sz]}>
      <lineBasicMaterial color={farbe} depthTest={false} transparent opacity={0.95} />
    </lineSegments>
  );
}

function schnitt(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, b: KenneyBox): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const oo = [o.x, o.y, o.z];
  const dd = [d.x, d.y, d.z];
  for (let k = 0; k < 3; k += 1) {
    if (Math.abs(dd[k]!) < 1e-9) {
      if (oo[k]! < b.min[k]! || oo[k]! > b.max[k]!) return null;
    } else {
      let t1 = (b.min[k]! - oo[k]!) / dd[k]!;
      let t2 = (b.max[k]! - oo[k]!) / dd[k]!;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

interface Ziehen {
  ids: string[];
  startX: number;
  startZ: number;
  dx: number;
  dz: number;
  px: number;
  py: number;
  bewegt: boolean;
}

export interface SzeneProps {
  /** Die Stadt ohne Änderungen: für das, was nicht aus Kenney-Teilen besteht. */
  stadt: Welt;
  /** Wo sich Bewohner und Tiere aufhalten dürfen (aus der bearbeiteten Stadt). */
  umgebung: LebensRaum;
  zustand: RefObject<EditorZustand>;
  aktionen: RefObject<Aktionen>;
  zellen: readonly Zelle[];
  /** Kamera-Wunsch von außen (Knopf „Stadtmitte“): Ziel und Abstand. */
  kameraZiel: { x: number; z: number; dist: number; nonce: number } | null;
  /** Gelände samt Änderungen (folgt dem Höhenfeld live). */
  relief: Relief;
  /** Die anderen auf der gemeinsamen Baustelle mit ihren Zeigern. */
  mitbauer?: readonly Mitbauer[] | undefined;
}

export function farbeFuer(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 75% 48%)`;
}

/** Zeiger der anderen: ein Kegel mit der Spitze am Ort. Die Namen stehen in der Liste oben rechts (gleiche Farbe). */
function MitbauerZeiger({ leute }: { leute: readonly Mitbauer[] }) {
  return (
    <>
      {leute.map((l) =>
        l.zeiger ? (
          <group key={l.id} position={[l.zeiger.x, l.zeiger.y, l.zeiger.z]}>
            <mesh position={[0, 3, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.9, 2.4, 12]} />
              <meshBasicMaterial color={farbeFuer(l.id)} />
            </mesh>
          </group>
        ) : null,
      )}
    </>
  );
}

const NEBEL = [900, 2600] as const;
const KEINE: readonly never[] = [];

/** Wo eine gesetzte Wirkung liegt und wie weit sie reicht (nur beim Setzen sichtbar). */
function WirkRing({ w, farbe = '#8a4fd6' }: { w: { p: [number, number, number]; r: number }; farbe?: string }) {
  return (
    <group position={[w.p[0], w.p[1] + 0.2, w.p[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.max(0, w.r - 0.25), w.r, 64]} />
        <meshBasicMaterial color={farbe} transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <octahedronGeometry args={[0.5]} />
        <meshBasicMaterial color={farbe} />
      </mesh>
    </group>
  );
}

export function Szene({ stadt, zustand, aktionen, zellen, kameraZiel, relief, mitbauer, umgebung }: SzeneProps) {
  const { camera, gl } = useThree();
  const pinselZug = useRef<{ x: number; y: number; ziel: number; senken: boolean; start: [number, number] | null; hoeheStart: number; takt: number; version: number } | null>(null);
  const zeiger = useRef<{ clientX: number; clientY: number } | null>(null);
  const blick = useRef(0);
  const fokusFigur = useRef({ pos: [0, 0, 20] as [number, number, number] });
  const ringe = useMemo(() => {
    const mache = (farbe: string) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(RING_PUNKTE * 3), 3));
      const l = new LineLoop(g, new LineBasicMaterial({ color: farbe, depthTest: false, transparent: true }));
      l.frustumCulled = false;
      l.visible = false;
      l.renderOrder = 10;
      return l;
    };
    const linie = new BufferGeometry();
    linie.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
    const rampenLinie = new LineLoop(linie, new LineBasicMaterial({ color: '#2f7bff', depthTest: false, transparent: true }));
    rampenLinie.frustumCulled = false;
    rampenLinie.visible = false;
    rampenLinie.renderOrder = 10;
    return { aussen: mache('#ffffff'), innen: mache('#2f7bff'), rampe: rampenLinie };
  }, []);
  const cam = useRef({ tx: 0, tz: 20, dist: 110, yaw: 0, pitch: 0.95 });
  const keys = useRef(new Set<string>());
  const ray = useMemo(() => new Raycaster(), []);
  const ziehen = useRef<Ziehen | null>(null);
  const mal = useRef<{ zellen: Map<string, [number, number]>; letzte: [number, number] | null; weg: boolean; start?: [number, number]; art?: 'gebiet' | 'fluss'; punkt?: [number, number] } | null>(null);
  const zaun = useRef<{ von: [number, number]; bis: [number, number] } | null>(null);
  const lasso = useRef<{ sx: number; sz: number; ex: number; ez: number; px: number; py: number; bewegt: boolean; additiv: boolean } | null>(null);
  const [lassoAnzeige, setLassoAnzeige] = useState<KenneyBox | null>(null);
  const orbit = useRef<{ x: number; y: number; modus: 'dreh' | 'schieb' } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [vorschau, setVorschau] = useState<(Vorschau & { x: number; z: number }) | null>(null);
  const [versatz, setVersatz] = useState<{ dx: number; dz: number } | null>(null);
  const [farbeMalen, setMalenAnzeige] = useState<Array<[number, number]>>([]);
  const letzterHinweis = useRef('');

  useEffect(() => {
    if (!kameraZiel) return;
    cam.current.tx = kameraZiel.x;
    cam.current.tz = kameraZiel.z;
    cam.current.dist = kameraZiel.dist;
  }, [kameraZiel]);

  function strahl(e: { clientX: number; clientY: number }) {
    const r = gl.domElement.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    return ray.ray;
  }

  function boden(e: { clientX: number; clientY: number }, y = 0): [number, number] | null {
    const r = strahl(e);
    if (r.direction.y > -1e-6) return null;
    const t = (y - r.origin.y) / r.direction.y;
    const x = r.origin.x + r.direction.x * t;
    const z = r.origin.z + r.direction.z * t;
    return Math.hypot(x, z) > 1500 ? null : [x, z];
  }

  /** Schnitt des Zeigerstrahls mit dem Gelände (auch Hügel und Senken). */
  function gelaendePunkt(e: { clientX: number; clientY: number }): [number, number] | null {
    const z = zustand.current;
    const r = strahl(e);
    const o = r.origin;
    const d = r.direction;
    if (d.y > -0.02) return null;
    const unten = (t: number) => o.y + d.y * t - grundHoehe(z, o.x + d.x * t, o.z + d.z * t);
    const ende = Math.min(4000, (o.y + 30) / -d.y);
    const schritt = Math.max(1, Math.min(8, ende / 300));
    let vor = 0;
    for (let t = schritt; t <= ende + schritt; t += schritt) {
      if (unten(t) <= 0) {
        let a = vor;
        let b = t;
        for (let i = 0; i < 10; i += 1) {
          const m = (a + b) / 2;
          if (unten(m) <= 0) b = m;
          else a = m;
        }
        const x = o.x + d.x * b;
        const zz = o.z + d.z * b;
        return Math.hypot(x, zz) > 1400 ? null : [x, zz];
      }
      vor = t;
    }
    return null;
  }

  /** Ein Takt des gehaltenen Pinsels an der Zeigerposition. */
  function pinseln() {
    const z = zustand.current;
    const zug = pinselZug.current;
    const e = zeiger.current;
    if (!zug || !e || zug.start) return;
    const p = gelaendePunkt(e);
    if (!p) return;
    const w = z.pinsel.modus === 'rampe' ? 'einebnen' : z.pinsel.modus === 'heben' && zug.senken ? 'senken' : z.pinsel.modus;
    trage(z.feld, z.basis, w, p[0], p[1], z.pinsel, null, zug.ziel);
  }

  /** Strich abschließen: Rampe ziehen, ins Dokument übernehmen. */
  function strichBeenden(e: { clientX: number; clientY: number } | null) {
    const zug = pinselZug.current;
    if (!zug) return;
    pinselZug.current = null;
    ringe.rampe.visible = false;
    const z = zustand.current;
    if (zug.start && e) {
      const p = gelaendePunkt(e);
      if (p && Math.hypot(p[0] - zug.start[0], p[1] - zug.start[1]) > 1) rampe(z.feld, z.basis, zug.start, p, z.pinsel, null, zug.hoeheStart);
    }
    if (z.feld.version !== zug.version) aktionen.current.gelaendeFertig();
  }

  function treffer(e: { clientX: number; clientY: number }): number | null {
    const z = zustand.current;
    const r = strahl(e);
    let best = -1;
    let bestT = Infinity;
    for (let i = 0; i < z.boxen.length; i += 1) {
      const b = z.boxen[i];
      if (!b) continue;
      const t = z.teile[i]!;
      if (istHexKachel(t)) continue;
      const d = schnitt(r.origin, r.direction, b);
      if (d !== null && d < bestT) {
        best = i;
        bestT = d;
      }
    }
    return best < 0 ? null : best;
  }

  function hinweisMelden(v: Vorschau | null) {
    const a = aktionen.current;
    const text = v && v.hinweise.length > 0 ? v.hinweise.map((h) => h.text).join(' ') : '';
    if (text === letzterHinweis.current) return;
    letzterHinweis.current = text;
    a.hinweis(text || null, !v?.hinweise.some((h) => h.art === 'hart'));
  }

  useEffect(() => {
    const el = gl.domElement;
    const hatZiel = (e: KeyboardEvent) => (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]') != null;

    const down = (e: PointerEvent) => {
      el.focus();
      const z = zustand.current;
      if (e.button === 2 || e.button === 1) {
        orbit.current = { x: e.clientX, y: e.clientY, modus: e.button === 2 ? 'dreh' : 'schieb' };
        el.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      if (z.werkzeug === 'wahlen') {
        const i = treffer(e);
        const id = i === null ? null : z.teile[i]!.id;
        if (id === null) {
          if (!e.shiftKey) aktionen.current.auswaehlen(null, false, false);
          const q = boden(e);
          if (q) lasso.current = { sx: q[0], sz: q[1], ex: q[0], ez: q[1], px: e.clientX, py: e.clientY, bewegt: false, additiv: e.shiftKey };
          return;
        }
        aktionen.current.auswaehlen(id, e.shiftKey, !e.altKey);
        const p = boden(e);
        if (p && !e.shiftKey) ziehen.current = { ids: [id], startX: p[0], startZ: p[1], dx: 0, dz: 0, px: e.clientX, py: e.clientY, bewegt: false };
      } else if (z.werkzeug === 'strasse' || z.werkzeug === 'strasseWeg' || z.werkzeug === 'flaeche') {
        const p = boden(e);
        if (!p) return;
        const c = zelleVon(p[0], p[1]);
        mal.current = { zellen: new Map([[`${c[0]},${c[1]}`, c]]), letzte: c, weg: z.werkzeug === 'strasseWeg' || e.shiftKey, ...(z.werkzeug === 'flaeche' ? { start: c } : {}) };
        setMalenAnzeige([c]);
      } else if (z.werkzeug === 'gebiet') {
        const p = gelaendePunkt(e);
        if (!p) return;
        const zellen = new Map(zellenImKreis(p[0], p[1], z.gebiet.radius).map((c) => [`${c[0]},${c[1]}`, c] as const));
        mal.current = { zellen, letzte: null, weg: z.gebiet.entfernen || e.shiftKey, art: 'gebiet', punkt: p };
        setMalenAnzeige([...zellen.values()]);
      } else if (z.werkzeug === 'fluss') {
        const p = gelaendePunkt(e);
        if (!p) return;
        const c = zelleVon(p[0], p[1]);
        mal.current = { zellen: new Map([[`${c[0]},${c[1]}`, c]]), letzte: c, weg: e.shiftKey, art: 'fluss' };
        setMalenAnzeige([c]);
      } else if (z.werkzeug === 'zaun') {
        const p = gelaendePunkt(e);
        if (!p) return;
        const c = eckeVon(p[0], p[1]);
        zaun.current = { von: c, bis: c };
      } else if (z.werkzeug === 'stimmung') {
        // Auf ein Teil geklickt (Schornstein, Dach, Tisch): die Wirkung sitzt dort oben, sonst auf dem Boden.
        const r = strahl(e);
        const i = treffer(e);
        const d = i === null ? null : schnitt(r.origin, r.direction, z.boxen[i]!);
        const p = gelaendePunkt(e);
        const boden = p ? Math.hypot(p[0] - r.origin.x, grundHoehe(z, p[0], p[1]) - r.origin.y, p[1] - r.origin.z) : Infinity;
        const weg = z.wirk.entfernen || e.shiftKey;
        if (d !== null && d < boden) aktionen.current.wirkungAn(r.origin.x + r.direction.x * d, r.origin.y + r.direction.y * d, r.origin.z + r.direction.z * d, weg);
        else if (p) aktionen.current.wirkungAn(p[0], grundHoehe(z, p[0], p[1]), p[1], weg);
      } else if (z.werkzeug === 'leben') {
        const p = gelaendePunkt(e);
        if (p) aktionen.current.lebenAn(p[0], grundHoehe(z, p[0], p[1]), p[1], z.leben.entfernen || e.shiftKey);
      } else if (z.werkzeug === 'auftrag') {
        const p = gelaendePunkt(e);
        if (p) aktionen.current.stationAn(p[0], grundHoehe(z, p[0], p[1]), p[1], z.auftrag.entfernen || e.shiftKey);
      } else if (z.werkzeug === 'pipette') {
        const i = treffer(e);
        if (i !== null) aktionen.current.pipette(z.teile[i]!.id);
      } else if (z.werkzeug === 'gelaende') {
        const p = gelaendePunkt(e);
        if (!p) return;
        zeiger.current = { clientX: e.clientX, clientY: e.clientY };
        const hoehe = grundHoehe(z, p[0], p[1]);
        pinselZug.current = { x: p[0], y: p[1], ziel: hoehe, senken: e.shiftKey, start: z.pinsel.modus === 'rampe' ? p : null, hoeheStart: hoehe, takt: 0, version: z.feld.version };
        pinseln();
      } else {
        const p = gelaendePunkt(e);
        if (!p) return;
        const [x, zz] = gerastet(z, p[0], p[1]);
        aktionen.current.setzenAn(x, zz);
      }
    };

    const move = (e: PointerEvent) => {
      const z = zustand.current;
      if (orbit.current) {
        const dx = e.clientX - orbit.current.x;
        const dy = e.clientY - orbit.current.y;
        orbit.current.x = e.clientX;
        orbit.current.y = e.clientY;
        const c = cam.current;
        if (orbit.current.modus === 'dreh') {
          c.yaw -= dx * 0.006;
          c.pitch = Math.max(0.15, Math.min(1.5, c.pitch + dy * 0.005));
        } else {
          const f = c.dist * 0.0016;
          c.tx += (-Math.cos(c.yaw) * dx - Math.sin(c.yaw) * dy) * f;
          c.tz += (Math.sin(c.yaw) * dx - Math.cos(c.yaw) * dy) * f;
        }
        return;
      }
      zeiger.current = { clientX: e.clientX, clientY: e.clientY };
      if (z.werkzeug === 'gelaende') {
        const q = gelaendePunkt(e);
        if (q) aktionen.current.ort(q[0], q[1]);
        return;
      }
      const p = boden(e);
      if (p) aktionen.current.ort(p[0], p[1]);
      if (lasso.current) {
        const l = lasso.current;
        if (!l.bewegt && Math.hypot(e.clientX - l.px, e.clientY - l.py) < 5) return;
        l.bewegt = true;
        if (!p) return;
        l.ex = p[0];
        l.ez = p[1];
        setLassoAnzeige({ min: [Math.min(l.sx, l.ex), 0, Math.min(l.sz, l.ez)], max: [Math.max(l.sx, l.ex), 0.3, Math.max(l.sz, l.ez)] });
        return;
      }
      if (ziehen.current) {
        const d = ziehen.current;
        if (!d.bewegt && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 5) return;
        d.bewegt = true;
        if (!p) return;
        const [gx, gz] = gerastet({ ...z, werkzeug: 'wahlen' }, p[0] - d.startX, p[1] - d.startZ);
        if (gx !== d.dx || gz !== d.dz) {
          d.dx = gx;
          d.dz = gz;
          setVersatz({ dx: gx, dz: gz });
        }
        return;
      }
      if (zaun.current) {
        const q = gelaendePunkt(e);
        if (!q) return;
        const c = eckeVon(q[0], q[1]);
        const alt = zaun.current.bis;
        if (alt[0] === c[0] && alt[1] === c[1]) return;
        zaun.current.bis = c;
        const specs = zaunZwischen(z.teile, zaun.current.von, c, (x, zz) => grundHoehe(z, x, zz));
        setVorschau({ specs, boxen: [], hinweise: [], x: c[0], z: c[1] });
        return;
      }
      if (mal.current?.art === 'gebiet') {
        const q = gelaendePunkt(e);
        const m = mal.current;
        if (!q) return;
        const von = m.punkt ?? q;
        const schritte = Math.max(1, Math.ceil(Math.hypot(q[0] - von[0], q[1] - von[1]) / FLAECHE_ZELLE));
        for (let i = 1; i <= schritte; i += 1) {
          for (const c of zellenImKreis(von[0] + ((q[0] - von[0]) * i) / schritte, von[1] + ((q[1] - von[1]) * i) / schritte, z.gebiet.radius)) m.zellen.set(`${c[0]},${c[1]}`, c);
        }
        m.punkt = q;
        setMalenAnzeige([...m.zellen.values()]);
        return;
      }
      if (mal.current) {
        if (!p) return;
        const c = zelleVon(p[0], p[1]);
        const m = mal.current;
        if (m.start && (!m.letzte || m.letzte[0] !== c[0] || m.letzte[1] !== c[1])) {
          // Fläche: Rechteck zwischen Start und Zeiger (höchstens AREA_MAX_CELLS Zellen).
          m.letzte = c;
          m.zellen = new Map();
          const x0 = Math.min(m.start[0], c[0]);
          const x1 = Math.max(m.start[0], c[0]);
          const y0 = Math.min(m.start[1], c[1]);
          const y1 = Math.max(m.start[1], c[1]);
          if ((x1 - x0 + 1) * (y1 - y0 + 1) <= AREA_MAX_CELLS) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) m.zellen.set(`${x},${y}`, [x, y]);
          setMalenAnzeige([...m.zellen.values()]);
        } else if (!m.start && (!m.letzte || m.letzte[0] !== c[0] || m.letzte[1] !== c[1])) {
          for (const q of zellenZwischen(m.letzte ?? c, c)) m.zellen.set(`${q[0]},${q[1]}`, q);
          m.letzte = c;
          setMalenAnzeige([...m.zellen.values()]);
        }
        return;
      }
      if (z.werkzeug === 'wahlen' || z.werkzeug === 'pipette') {
        setHover(treffer(e));
        hinweisMelden(null);
      } else if (z.werkzeug === 'gebiet' || z.werkzeug === 'zaun') {
        setVorschau(null);
      } else if (z.werkzeug === 'strasse' || z.werkzeug === 'strasseWeg' || z.werkzeug === 'flaeche' || z.werkzeug === 'fluss') {
        if (p) {
          const c = zelleVon(p[0], p[1]);
          setVorschau({ specs: [], boxen: [{ min: [c[0] * ZELLE - ZELLE / 2, 0, c[1] * ZELLE - ZELLE / 2], max: [c[0] * ZELLE + ZELLE / 2, 0.3, c[1] * ZELLE + ZELLE / 2] }], hinweise: [], x: c[0], z: c[1] });
        }
      } else {
        const q = gelaendePunkt(e);
        if (!q) return;
        const [x, zz] = gerastet(z, q[0], q[1]);
        const v = vorschauFuer(z, x, zz);
        setVorschau((alt) => (alt && alt.x === x && alt.z === zz && alt.specs.length === v.specs.length ? alt : { ...v, x, z: zz }));
        hinweisMelden(v);
      }
    };

    const up = (e: PointerEvent) => {
      strichBeenden(e);
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* nicht gefangen */
      }
      orbit.current = null;
      if (lasso.current) {
        const l = lasso.current;
        lasso.current = null;
        setLassoAnzeige(null);
        if (l.bewegt) {
          const z = zustand.current;
          const x0 = Math.min(l.sx, l.ex);
          const x1 = Math.max(l.sx, l.ex);
          const z0 = Math.min(l.sz, l.ez);
          const z1 = Math.max(l.sz, l.ez);
          const ids: string[] = [];
          for (let i = 0; i < z.boxen.length; i += 1) {
            const b = z.boxen[i];
            const t = z.teile[i];
            if (!b || !t || istHexKachel(t)) continue;
            const cx = (b.min[0] + b.max[0]) / 2;
            const cz = (b.min[2] + b.max[2]) / 2;
            if (cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1) ids.push(t.id);
          }
          if (ids.length > 0) aktionen.current.auswaehlenViele(ids, l.additiv);
        }
      }
      if (ziehen.current) {
        const d = ziehen.current;
        ziehen.current = null;
        setVersatz(null);
        if (d.bewegt && (d.dx !== 0 || d.dz !== 0)) aktionen.current.verschieben(d.dx, d.dz);
      }
      if (zaun.current) {
        const s = zaun.current;
        zaun.current = null;
        setVorschau(null);
        aktionen.current.zaunZiehen(s.von, s.bis);
      }
      if (mal.current) {
        const m = mal.current;
        mal.current = null;
        setMalenAnzeige([]);
        if (m.art === 'gebiet') aktionen.current.gebietMalen([...m.zellen.values()], m.weg);
        else if (m.art === 'fluss') aktionen.current.flussMalen([...m.zellen.values()], m.weg);
        else aktionen.current.malen([...m.zellen.values()], m.weg);
      }
    };

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cam.current;
      c.dist = Math.max(6, Math.min(900, c.dist * Math.exp(e.deltaY * 0.0012)));
    };
    const menu = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      if (hatZiel(e)) return;
      keys.current.add(e.key.toLowerCase());
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!pinselZug.current) zeiger.current = null;
      setHover(null);
      setVorschau(null);
      hinweisMelden(null);
    };

    /*
     * Finger (iPad): Ein Finger arbeitet mit dem Werkzeug, erst beim Ziehen oder Loslassen, damit ein zweiter Finger nichts
     * setzt. Zwei Finger bewegen die Kamera: schieben, zusammenziehen zum Zoomen, drehen.
     */
    const finger = new Map<number, { x: number; y: number }>();
    let wartet: PointerEvent | null = null;
    let zweiFinger = false;
    const paar = () => {
      const [a, b] = [...finger.values()] as [{ x: number; y: number }, { x: number; y: number }];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, weite: Math.hypot(a.x - b.x, a.y - b.y), winkel: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    const abbrechen = () => {
      wartet = null;
      ziehen.current = null;
      lasso.current = null;
      mal.current = null;
      zaun.current = null;
      setVersatz(null);
      setLassoAnzeige(null);
      setMalenAnzeige([]);
      strichBeenden(null);
    };
    const runter = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return down(e);
      finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (finger.size === 1) {
        zweiFinger = false;
        wartet = e;
      } else {
        zweiFinger = true;
        abbrechen();
      }
    };
    const bewegt = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return move(e);
      if (!finger.has(e.pointerId)) return;
      if (zweiFinger) {
        if (finger.size !== 2) return void finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const a = paar();
        finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const b = paar();
        const c = cam.current;
        const f = c.dist * 0.0016;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        c.tx += (-Math.cos(c.yaw) * dx - Math.sin(c.yaw) * dy) * f;
        c.tz += (Math.sin(c.yaw) * dx - Math.cos(c.yaw) * dy) * f;
        if (b.weite > 20 && a.weite > 20) c.dist = Math.max(6, Math.min(900, (c.dist * a.weite) / b.weite));
        c.yaw -= Math.atan2(Math.sin(b.winkel - a.winkel), Math.cos(b.winkel - a.winkel));
        return;
      }
      if (wartet) {
        if (Math.hypot(e.clientX - wartet.clientX, e.clientY - wartet.clientY) < 8) return;
        down(wartet);
        wartet = null;
      }
      move(e);
    };
    const hoch = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return up(e);
      finger.delete(e.pointerId);
      if (zweiFinger) return;
      if (wartet) {
        move(wartet);
        down(wartet);
        wartet = null;
      }
      up(e);
      setVorschau(null);
    };
    const weg = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      finger.delete(e.pointerId);
      abbrechen();
    };
    el.style.touchAction = 'none';

    el.addEventListener('pointerdown', runter);
    el.addEventListener('pointermove', bewegt);
    el.addEventListener('pointerup', hoch);
    el.addEventListener('pointercancel', weg);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', menu);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      el.removeEventListener('pointerdown', runter);
      el.removeEventListener('pointermove', bewegt);
      el.removeEventListener('pointerup', hoch);
      el.removeEventListener('pointercancel', weg);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', menu);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
    // Die Handler lesen alles aus Refs; sie müssen nur einmal je Fläche angelegt werden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera]);

  /*
   * Werkzeugwechsel räumt Vorschau und Hover auf. Beim Setzen bleibt das Geisterbild dagegen an der Zeigerstelle und folgt
   * Drehen, Höhe, Größe und Wahl sofort, nicht erst bei der nächsten Mausbewegung.
   */
  const werkzeug = zustand.current.werkzeug;
  useEffect(() => {
    setHover(null);
    const z = zustand.current;
    const p = (z.werkzeug === 'setzen' || z.werkzeug === 'haus' || z.werkzeug === 'vorlage') && zeiger.current ? gelaendePunkt(zeiger.current) : null;
    if (!p) {
      setVorschau(null);
      hinweisMelden(null);
      return;
    }
    const [x, zz] = gerastet(z, p[0], p[1]);
    const v = vorschauFuer(z, x, zz);
    setVorschau({ ...v, x, z: zz });
    hinweisMelden(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werkzeug, zustand.current.palette, zustand.current.haus, zustand.current.rotY, zustand.current.viertel, zustand.current.gespiegelt, zustand.current.raster, zustand.current.hoehe, zustand.current.skalaFaktor, zustand.current.fest, zustand.current.vorlage]);

  /** Pinselring (außen: Wirkung, innen: volle Stärke) und Rampenlinie, dem Boden folgend. */
  function zeigeRinge() {
    const z = zustand.current;
    const p = z.werkzeug === 'gelaende' && zeiger.current && !orbit.current ? gelaendePunkt(zeiger.current) : null;
    const g = (z.werkzeug === 'gebiet' || z.werkzeug === 'stimmung' || z.werkzeug === 'leben') && zeiger.current && !orbit.current ? gelaendePunkt(zeiger.current) : null;
    const radius = z.werkzeug === 'stimmung' ? z.wirk.radius : z.werkzeug === 'leben' ? z.leben.radius : z.gebiet.radius;
    ringe.aussen.visible = !!p || !!g;
    ringe.innen.visible = !!p && z.pinsel.weich < 0.99;
    if (g) {
      const a = ringe.aussen.geometry.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < RING_PUNKTE; i += 1) {
        const w = (i / RING_PUNKTE) * Math.PI * 2;
        const x = g[0] + Math.cos(w) * radius;
        const zz = g[1] + Math.sin(w) * radius;
        a.setXYZ(i, x, grundHoehe(z, x, zz) + 0.15, zz);
      }
      a.needsUpdate = true;
    }
    if (p) {
      for (const [ring, r] of [[ringe.aussen, z.pinsel.radius], [ringe.innen, z.pinsel.radius * (1 - z.pinsel.weich)]] as const) {
        const a = ring.geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < RING_PUNKTE; i += 1) {
          const w = (i / RING_PUNKTE) * Math.PI * 2;
          const x = p[0] + Math.cos(w) * r;
          const zz = p[1] + Math.sin(w) * r;
          a.setXYZ(i, x, grundHoehe(z, x, zz) + 0.15, zz);
        }
        a.needsUpdate = true;
      }
    }
    const zug = pinselZug.current;
    ringe.rampe.visible = !!zug?.start && !!p;
    if (zug?.start && p) {
      const a = ringe.rampe.geometry.getAttribute('position') as BufferAttribute;
      a.setXYZ(0, zug.start[0], zug.hoeheStart + 0.2, zug.start[1]);
      a.setXYZ(1, p[0], grundHoehe(z, p[0], p[1]) + 0.2, p[1]);
      a.needsUpdate = true;
    }
  }

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const c = cam.current;
    const k = keys.current;
    const v = c.dist * 0.9 * dt * (k.has('shift') ? 2.5 : 1);
    // Kamera nur mit Pfeilen: W A S D und Q E gehören dem Tastenraster der Fußleiste (Strategie-UI S5).
    const fx = (k.has('arrowright') ? 1 : 0) - (k.has('arrowleft') ? 1 : 0);
    const fz = (k.has('arrowdown') ? 1 : 0) - (k.has('arrowup') ? 1 : 0);
    if (fx || fz) {
      c.tx += (fx * Math.cos(c.yaw) + fz * Math.sin(c.yaw)) * v;
      c.tz += (-fx * Math.sin(c.yaw) + fz * Math.cos(c.yaw)) * v;
    }
    if (k.has(',')) c.yaw += 1.4 * dt;
    if (k.has('.')) c.yaw -= 1.4 * dt;
    // Die Kamera folgt der Geländehöhe am Ziel, damit Berge sie nicht verdecken; beim Malen bleibt sie ruhig.
    const z = zustand.current;
    if (!pinselZug.current) blick.current += (Math.max(0, grundHoehe(z, c.tx, c.tz)) - blick.current) * Math.min(1, dt * 4);
    const by = blick.current;
    camera.position.set(c.tx + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, by + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist);
    camera.lookAt(c.tx, by, c.tz);
    fokusFigur.current.pos[0] = c.tx;
    fokusFigur.current.pos[2] = c.tz;
    const zug = pinselZug.current;
    if (zug) {
      zug.takt += dtRaw;
      if (zug.takt >= PINSEL_TAKT) {
        zug.takt = 0;
        pinseln();
      }
    }
    zeigeRinge();
  });

  const z = zustand.current;
  const auswahlBoxen = useMemo(() => {
    const out: KenneyBox[] = [];
    for (const id of z.auswahl) {
      const i = z.indexVonId.get(id);
      const b = i === undefined ? null : z.boxen[i];
      if (b) out.push(b);
      if (out.length >= 300) break;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [z.auswahl, z.boxen, z.indexVonId]);

  const fokus = useMemo(() => ({ get current() { return cam.current; } }) as RefObject<{ tx: number; tz: number }>, []);
  const boden3d = useCallback((x: number, z: number) => relief.y(x, z), [relief]);
  const atmoFokus = useCallback((): [number, number, number] => [cam.current.tx, relief.y(cam.current.tx, cam.current.tz), cam.current.tz], [relief]);
  const hart = vorschau?.hinweise.some((h) => h.art === 'hart') ?? false;
  const weich = vorschau?.hinweise.some((h) => h.art === 'weich') ?? false;
  const vorschauFarbe = hart ? '#e0443b' : weich ? '#e8a13a' : '#3fbf6a';
  const hoverBox = hover !== null ? z.boxen[hover] : null;

  return (
    <>
      <Atmosphaere stimmung={zustand.current.doc.stimmung ?? STIMMUNG_TAG} wirkungen={zustand.current.doc.wirkungen} fokus={atmoFokus} nebel={NEBEL} weite={250} />
      <Auftraege auftraege={zustand.current.doc.auftraege ?? KEINE} boden={boden3d} fokus={atmoFokus} bauen />
      <Wesen wesen={zustand.current.doc.wesen ?? KEINE} umgebung={umgebung} boden={boden3d} fokus={atmoFokus} reagiert={false} weite={120} />
      {zustand.current.werkzeug === 'leben' && (zustand.current.doc.wesen ?? []).map((w) => <WirkRing key={w.id} w={w} farbe="#d2562f" />)}
      {zustand.current.werkzeug === 'stimmung' && (zustand.current.doc.wirkungen ?? []).map((w) => <WirkRing key={w.id} w={w} />)}
      {/* Wasserspiegel: Senken unter ihm laufen voll. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WASSER_Y, 0]}>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial color="#63c0a7" />
      </mesh>
      <Gelaende relief={relief} focusRef={fokusFigur} weite={650} />
      <Suspense fallback={null}>
        <StadtBauten welt={stadt} state={fokusFigur} />
      </Suspense>
      {mitbauer && <MitbauerZeiger leute={mitbauer} />}
      <primitive object={ringe.aussen} />
      <primitive object={ringe.innen} />
      <primitive object={ringe.rampe} />
      <Suspense fallback={null}>
        {zellen.map((zelle) => (
          <ZelleAnsicht key={zelle.key} zelle={zelle} fokus={fokus} />
        ))}
        {vorschau && vorschau.specs.length > 0 && <KenneyParts placements={vorschau.specs as readonly KenneyPlacement[]} />}
      </Suspense>
      {hoverBox && <BoxLinie box={hoverBox} farbe="#ffffff" />}
      {lassoAnzeige && <BoxLinie box={lassoAnzeige} farbe="#2f7bff" />}
      {auswahlBoxen.map((b, i) => (
        <BoxLinie
          key={i}
          farbe="#2f7bff"
          box={versatz ? { min: [b.min[0] + versatz.dx, b.min[1], b.min[2] + versatz.dz], max: [b.max[0] + versatz.dx, b.max[1], b.max[2] + versatz.dz] } : b}
        />
      ))}
      {vorschau && vorschau.boxen.length > 0 && vorschau.specs.length <= 12 && vorschau.boxen.map((b, i) => <BoxLinie key={i} box={b} farbe={vorschauFarbe} />)}
      {vorschau && vorschau.specs.length > 12 && <BoxLinie box={vereinigt(vorschau.boxen)} farbe={vorschauFarbe} />}
      {vorschau && vorschau.specs.length === 0 && vorschau.boxen.map((b, i) => <BoxLinie key={`s${i}`} box={b} farbe="#ffffff" />)}
      {farbeMalen.slice(0, 200).map((c) => (
        <BoxLinie
          key={`${c[0]},${c[1]}`}
          farbe={mal.current?.weg ? '#e0443b' : '#3fbf6a'}
          box={
            mal.current?.art === 'gebiet'
              ? { min: [c[0] * FLAECHE_ZELLE, grundHoehe(z, c[0] * FLAECHE_ZELLE, c[1] * FLAECHE_ZELLE), c[1] * FLAECHE_ZELLE], max: [(c[0] + 1) * FLAECHE_ZELLE, grundHoehe(z, c[0] * FLAECHE_ZELLE, c[1] * FLAECHE_ZELLE) + 0.3, (c[1] + 1) * FLAECHE_ZELLE] }
              : { min: [c[0] * ZELLE - ZELLE / 2, 0, c[1] * ZELLE - ZELLE / 2], max: [c[0] * ZELLE + ZELLE / 2, 0.3, c[1] * ZELLE + ZELLE / 2] }
          }
        />
      ))}
    </>
  );
}

function vereinigt(boxen: readonly KenneyBox[]): KenneyBox {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const b of boxen) {
    for (let k = 0; k < 3; k += 1) {
      min[k] = Math.min(min[k]!, b.min[k]!);
      max[k] = Math.max(max[k]!, b.max[k]!);
    }
  }
  return { min, max };
}

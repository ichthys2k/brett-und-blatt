import '../../lib/kulissenBoden';
import { PLAN_HALB, STIMMUNGEN, VORLAGEN, WETTER, WETTER_NAMEN, mitWetter, WERKZEUGE, entferne, griffe, lesen, mitStimmung, setze, skaliere, stimmungVon, vergroesserbar, verschiebe, type Griff, type GriffRef, type KulisseDoc } from '@brett-und-blatt/tisch3d';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsInfoRow, KnsPage, KnsSection, askConfirm } from '@brett-und-blatt/ui';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { SceneStats } from '../../components/table3d/Table3D';
import { ladeEntwurf, speichereEntwurf } from '../../lib/kulisseStore';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { SampleTable } from './ConsoleBackdrops';
import './kulissenbau.css';

/*
 * Kulissenmodus (`#/kulissen/bauen`): eine Vorlage wählen, in der Draufsicht Dinge setzen und verschieben, daneben die
 * Kulisse am Spieltisch ansehen. Der Entwurf liegt nur auf diesem Gerät und lässt sich als Datei sichern. Werkzeugseite
 * wie `#/kulissen`: die Texte stehen deshalb nicht in i18n.ts.
 */

const GRUPPEN = [
  { art: 'tier', name: 'Tiere' },
  { art: 'pflanzen', name: 'Pflanzen und Steine' },
  { art: 'flaeche', name: 'Boden' },
  { art: 'teich', name: 'Wasser' },
  { art: 'muehle', name: 'Bauwerke' },
] as const;

const gleich = (a: GriffRef | null, b: GriffRef) => a?.art === b.art && a.i === b.i;

export function ConsoleBackdropBuild() {
  const [doc, setDoc] = useState(ladeEntwurf);
  const [zurueck, setZurueck] = useState<KulisseDoc[]>([]);
  const [werkzeug, setWerkzeug] = useState('animal-cow');
  const [wahl, setWahl] = useState<GriffRef | null>(null);
  const [zug, setZug] = useState<KulisseDoc | null>(null);
  const [meldung, setMeldung] = useState('');
  const [stats, setStats] = useState<SceneStats | null>(null);
  const datei = useRef<HTMLInputElement>(null);
  const bild = zug ?? doc;
  const liste = griffe(bild);
  const gewaehlt = liste.find((g) => gleich(wahl, g.ref)) ?? null;

  const uebernimm = (neu: KulisseDoc) => {
    if (neu === doc) return;
    setZurueck((z) => [...z.slice(-30), doc]);
    setDoc(neu);
    setMeldung(speichereEntwurf(neu) ? '' : 'Dein Browser speichert den Entwurf nicht. Sichere ihn als Datei.');
  };
  const rueckgaengig = () => {
    const alt = zurueck.at(-1);
    if (!alt) return;
    setZurueck(zurueck.slice(0, -1));
    setDoc(alt);
    setWahl(null);
    speichereEntwurf(alt);
  };
  const setzeHier = (x: number, z: number) => {
    const neu = setze(doc, werkzeug, x, z);
    if (!neu.ref) return setMeldung('Davon passt nicht mehr hinein. Lösche erst etwas.');
    uebernimm(neu.doc);
    setWahl(neu.ref);
  };
  const vorlage = async (id: string) => {
    const v = VORLAGEN.find((w) => w.id === id);
    if (!v || !(await askConfirm({ title: `Mit „${v.name}“ neu anfangen?`, text: 'Dein Entwurf wird ersetzt. „Rückgängig“ holt ihn zurück.', action: 'Ersetzen' }))) return;
    setWahl(null);
    uebernimm(v.doc());
  };
  const sichern = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: 'application/json' }));
    a.download = 'kulisse.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const oeffnen = async (f: File | undefined) => {
    if (!f) return;
    let neu: KulisseDoc | null = null;
    try {
      if (f.size <= 300_000) neu = lesen(JSON.parse(await f.text()));
    } catch {
      /* keine JSON-Datei */
    }
    if (!neu) return setMeldung('Das ist keine Kulissendatei.');
    setWahl(null);
    uebernimm(neu);
  };

  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Kulisse bauen" subtitle="Deine eigene Welt rund um das Brett">
        <KnsButton onClick={() => (navigate(paths.backdrops))}>Zu allen Kulissen</KnsButton>
        {meldung && <KnsBanner tone="warning" title={meldung} />}
        <KnsSection title="Anfang und Stimmung">
          <div className="kns-kbau-knoepfe" role="group" aria-label="Vorlage">
            {VORLAGEN.map((v) => (
              <KnsButton key={v.id} onClick={() => void vorlage(v.id)}>
                {v.name}
              </KnsButton>
            ))}
          </div>
          <KnsChoiceRow label="Stimmung" value={stimmungVon(doc) ?? ''} choices={STIMMUNGEN.map((s) => ({ value: s.id, label: s.name }))} onChange={(id) => uebernimm(mitStimmung(doc, id))} />
          <KnsChoiceRow label="Wetter" value={doc.wetter ?? 'klar'} choices={WETTER.map((w) => ({ value: w, label: WETTER_NAMEN[w] }))} onChange={(w) => uebernimm(mitWetter(doc, w))} />
        </KnsSection>
        <KnsSection title="Setzen" hint="Werkzeug wählen, dann in die Draufsicht tippen. Gesetztes lässt sich ziehen.">
          {GRUPPEN.map((g) => (
            <div key={g.art} className="kns-kbau-knoepfe" role="group" aria-label={g.name}>
              {WERKZEUGE.filter((w) => w.art === g.art).map((w) => (
                <KnsButton key={w.id} variant={w.id === werkzeug ? 'primary' : 'secondary'} aria-pressed={w.id === werkzeug} onClick={() => (setWerkzeug(w.id), setWahl(null))}>
                  {w.name}
                </KnsButton>
              ))}
            </div>
          ))}
        </KnsSection>
        <div className="kns-kbau">
          <div>
            <Draufsicht
              doc={bild}
              griffe={liste}
              wahl={wahl}
              onWahl={setWahl}
              onSetze={setzeHier}
              onZiehe={(ref, x, z) => setZug(verschiebe(doc, ref, x, z))}
              onLos={() => {
                if (zug) uebernimm(zug);
                setZug(null);
              }}
            />
            <div className="kns-kbau-knoepfe" role="group" aria-label="Auswahl bearbeiten">
              <KnsButton onClick={() => setzeHier(0, -16)}>
                Hinter das Brett setzen
              </KnsButton>
              {gewaehlt && (
                <>
                  {(
                    [
                      ['←', 'nach links', -2, 0],
                      ['↑', 'nach hinten', 0, -2],
                      ['↓', 'nach vorn', 0, 2],
                      ['→', 'nach rechts', 2, 0],
                    ] as const
                  ).map(([zeichen, name, dx, dz]) => (
                    <KnsButton key={name} aria-label={`${gewaehlt.name} ${name}`} onClick={() => uebernimm(verschiebe(doc, gewaehlt.ref, gewaehlt.x + dx, gewaehlt.z + dz))}>
                      {zeichen}
                    </KnsButton>
                  ))}
                  {vergroesserbar(gewaehlt.ref.art) && (
                    <>
                      <KnsButton onClick={() => uebernimm(skaliere(doc, gewaehlt.ref, 1.25))}>
                        Größer
                      </KnsButton>
                      <KnsButton onClick={() => uebernimm(skaliere(doc, gewaehlt.ref, 0.8))}>
                        Kleiner
                      </KnsButton>
                    </>
                  )}
                  <KnsButton variant="danger" onClick={() => (uebernimm(entferne(doc, gewaehlt.ref)), setWahl(null))}>
                    {gewaehlt.name} löschen
                  </KnsButton>
                </>
              )}
              <KnsButton disabled={!zurueck.length} onClick={rueckgaengig}>
                Rückgängig
              </KnsButton>
            </div>
          </div>
          <div>
            <div className="kns-backdrops-stage">
              <SampleTable gameId="tic-tac-toe" backdropId="eigene" onStats={setStats} />
            </div>
            <KnsInfoRow label="Aufwand" hint="Ziel: höchstens 100 Zeichenaufrufe" value={stats ? `${stats.drawCalls} Zeichenaufrufe · ${Math.round(stats.triangles / 1000)} Tsd. Dreiecke` : '…'} />
          </div>
        </div>
        <KnsSection title="Datei" hint="Der Entwurf liegt nur auf diesem Gerät.">
          <div className="kns-kbau-knoepfe">
            <KnsButton onClick={sichern}>Als Datei sichern</KnsButton>
            <KnsButton onClick={() => datei.current?.click()}>Datei öffnen</KnsButton>
          </div>
          <input ref={datei} type="file" accept="application/json,.json" hidden onChange={(e) => (void oeffnen(e.target.files?.[0]), (e.target.value = ''))} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

interface DraufsichtProps {
  doc: KulisseDoc;
  griffe: Griff[];
  wahl: GriffRef | null;
  onWahl: (ref: GriffRef | null) => void;
  onSetze: (x: number, z: number) => void;
  onZiehe: (ref: GriffRef, x: number, z: number) => void;
  onLos: () => void;
}

const FARBEN: Record<Griff['ref']['art'], string> = { tier: '#e8825a', flaeche: 'transparent', pflanzen: '#2f7d4f', teich: '#4aa9dc', muehle: '#b4533c', haus: '#8a5a38' };

/** Die Welt von oben; unten ist der eigene Platz am Tisch. */
function Draufsicht({ doc, griffe: liste, wahl, onWahl, onSetze, onZiehe, onLos }: DraufsichtProps) {
  const zieht = useRef<{ ref: GriffRef; dx: number; dz: number; los: boolean; x: number; y: number } | null>(null);
  const ort = (e: PointerEvent<SVGSVGElement>): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const runter = (e: PointerEvent<SVGSVGElement>) => {
    const [x, z] = ort(e);
    const el = (e.target as Element).closest('[data-griff]');
    const g = el ? liste[Number(el.getAttribute('data-griff'))] : undefined;
    if (!g) {
      onWahl(null);
      onSetze(x, z);
      return;
    }
    onWahl(g.ref);
    zieht.current = { ref: g.ref, dx: g.x - x, dz: g.z - z, los: false, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const weiter = (e: PointerEvent<SVGSVGElement>) => {
    const s = zieht.current;
    // Erst ab ein paar Bildpunkten ziehen, damit Antippen nichts verrückt.
    if (!s || (!s.los && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6)) return;
    s.los = true;
    const [x, z] = ort(e);
    onZiehe(s.ref, x + s.dx, z + s.dz);
  };
  const ende = () => {
    zieht.current = null;
    onLos();
  };
  const taste = (e: KeyboardEvent, g: Griff) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onWahl(g.ref);
    }
  };
  const boden = doc.gelaende.farben;
  return (
    <svg className="kns-kbau-plan" viewBox={`${-PLAN_HALB} ${-PLAN_HALB} ${PLAN_HALB * 2} ${PLAN_HALB * 2}`} role="group" aria-label="Draufsicht" onPointerDown={runter} onPointerMove={weiter} onPointerUp={ende} onPointerCancel={ende}>
      <rect x={-PLAN_HALB} y={-PLAN_HALB} width={PLAN_HALB * 2} height={PLAN_HALB * 2} fill={boden.wiese} />
      {doc.flaechen.map((f, i) => (
        <ellipse key={i} cx={f.x} cy={f.z} rx={f.rx} ry={f.rz} fill={boden[f.art]} />
      ))}
      {doc.wege.map((w, i) => (
        <polyline key={i} points={w.punkte.map((p) => p.join(',')).join(' ')} fill="none" stroke={boden.hof} strokeWidth={w.breite} strokeLinejoin="round" />
      ))}
      {doc.zaeune.map((z, i) => (
        <polyline key={i} points={z.punkte.map((p) => p.join(',')).join(' ')} fill="none" stroke="#7a5432" strokeWidth={0.6} />
      ))}
      <rect x={-7} y={-7} width={14} height={14} rx={1} fill="#7a4a2a" />
      <text x={0} y={0} className="kns-kbau-brett">
        Brett
      </text>
      {liste.map((g, i) => {
        const an = gleich(wahl, g.ref);
        return (
          <g key={`${g.ref.art}-${g.ref.i}`} data-griff={i} className="kns-kbau-griff" role="button" tabIndex={0} aria-label={g.name} aria-pressed={an} onKeyDown={(e) => taste(e, g)}>
            <ellipse cx={g.x} cy={g.z} rx={g.rx} ry={g.rz} fill={FARBEN[g.ref.art]} fillOpacity={g.ref.art === 'pflanzen' ? 0.55 : 1} stroke={an ? '#ffffff' : '#00000066'} strokeWidth={an ? 1 : 0.4} strokeDasharray={g.ref.art === 'flaeche' ? '2 1' : undefined} />
            <text x={g.x} y={g.z}>
              {g.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

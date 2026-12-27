import { useEffect, useState, type CSSProperties } from 'react';
import tor from '../../assets/mutschel/tuebinger-tor.webp';
import stube from '../../assets/mutschel/mutschelstube.webp';
import akademie from '../../assets/mutschel/mutschelakademie.webp';
import turm from '../../assets/mutschel/achalm-turm.webp';
import mutschel from '../../assets/mutschel/mutschel.webp';
import './stadtLadebild.css';

/**
 * Ladebildschirm von Mutschelbach. Er deckt Wiese, Schilder und HUD zu, bis die Stadt wirklich gezeichnet ist.
 * Zwei Fassungen wechseln sich je Besuch ab: `album` (vier Gebäude werden aufgeklebt, die Seite wird weggeblättert) und
 * `mutschel` (die acht Zacken leuchten auf, dann öffnet sich eine Blende in Mutschelform).
 */
const STICKER = [
  { bild: tor, art: 'tor' },
  { bild: stube, art: 'stube' },
  { bild: akademie, art: 'akademie' },
  { bild: turm, art: 'turm' },
] as const;

const TEXTE = ['Die Seite wird aufgeschlagen …', 'Das Tor steht.', 'Die Häuser werden gebaut …', 'Gleich geht’s los …', 'Fertig!'];

const TIPPS = ['Durch die Tore kommst du in andere Welten.', 'Auf dem Greif fliegst du über das Land.', 'An den Tischen kannst du mit anderen spielen.'];

const MERKER = 'brett-und-blatt:ladebild';
type Fassung = 'album' | 'mutschel';

/** Die andere Fassung als beim letzten Besuch auf diesem Gerät. */
function naechsteFassung(): Fassung {
  try {
    const neu: Fassung = window.localStorage.getItem(MERKER) === 'album' ? 'mutschel' : 'album';
    window.localStorage.setItem(MERKER, neu);
    return neu;
  } catch {
    return 'album';
  }
}

/** Acht Zacken wie die Mutschel: Außenradius 100, Innenradius 58. */
const STERN = Array.from({ length: 16 }, (_, i) => {
  const winkel = -Math.PI / 2 + (i * Math.PI) / 8;
  const r = i % 2 ? 58 : 100;
  return `${(r * Math.cos(winkel)).toFixed(2)},${(r * Math.sin(winkel)).toFixed(2)}`;
}).join(' ');

/** Leuchtende Zacken je Stufe (0–3). */
const ZACKEN = [2, 3, 6, 8] as const;

/** Kürzer soll die Seite nicht aufblitzen; länger hält sie niemanden auf, auch wenn nie „fertig“ kommt. */
const MINDESTENS_MS = 1400;
const HOECHSTENS_MS = 30_000;
/** Zeit, in der der letzte Sticker zu sehen ist, bevor geblättert wird. */
const LETZTER_MS = 500;
const BLAETTERN_MS = 800;

/** `stufe`: wie weit die Welt ist (0 Programm lädt, 1 geladen, 2 Bühne steht, 3 Stadt gezeichnet). */
export function StadtLadebild({ stufe }: { stufe: 0 | 1 | 2 | 3 }) {
  const [phase, setPhase] = useState<'da' | 'blaettern' | 'weg'>('da');
  const [seit] = useState(() => Date.now());
  const [fassung] = useState(naechsteFassung);
  const [tipp] = useState(() => TIPPS[Math.floor(Math.random() * TIPPS.length)]);

  useEffect(() => {
    const t = window.setTimeout(() => setPhase((p) => (p === 'da' ? 'blaettern' : p)), HOECHSTENS_MS);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (stufe < 3) return;
    const warten = Math.max(LETZTER_MS, MINDESTENS_MS - (Date.now() - seit));
    const t = window.setTimeout(() => setPhase((p) => (p === 'da' ? 'blaettern' : p)), warten);
    return () => window.clearTimeout(t);
  }, [stufe, seit]);
  useEffect(() => {
    if (phase !== 'blaettern') return;
    const t = window.setTimeout(() => setPhase('weg'), BLAETTERN_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === 'weg') return null;
  const geklebt = stufe + 1;
  const fuss = (
    <>
      <p className="kns-lade-stand" role="status">
        {fassung === 'album' ? TEXTE[geklebt] : stufe === 3 ? 'Fertig!' : 'Die Mutschel geht auf …'}
      </p>
      <p className="kns-lade-tipp">Tipp: {tipp}</p>
    </>
  );
  return (
    <div className="kns-lade" data-testid="stadt-ladebild" data-phase={phase} data-fassung={fassung}>
      {fassung === 'album' ? (
        <div className="kns-lade-seite">
          <p className="kns-lade-titel">Mutschelbach wird aufgeklebt</p>
          <div className="kns-lade-reihe" aria-hidden="true">
            {STICKER.map((s, i) => (
              <div key={s.art} className={`kns-lade-platz kns-lade-${s.art}`} data-da={i < geklebt || undefined}>
                {i < geklebt && <img src={s.bild} alt="" style={{ animationDelay: i === 1 ? '160ms' : undefined }} />}
              </div>
            ))}
          </div>
          {fuss}
        </div>
      ) : (
        <>
          {phase === 'blaettern' && <Blende />}
          <div className="kns-lade-mutschel">
            <p className="kns-lade-titel">Mutschelbach</p>
            <div className="kns-lade-kranz" aria-hidden="true">
              <img src={mutschel} alt="" />
              {Array.from({ length: 8 }, (_, i) => (
                <span
                  key={i}
                  data-an={i < ZACKEN[stufe] || (stufe === 2 && i === 6) || undefined}
                  // Der siebte Zacken leuchtet in der langen Wartezeit etwas später, damit sichtbar etwas passiert.
                  style={{ transform: `rotate(${i * 45}deg) translateY(calc(var(--kranz) / -2))`, transitionDelay: i === 6 && stufe === 2 ? '3s' : `${i * 90}ms` }}
                />
              ))}
            </div>
            {fuss}
          </div>
        </>
      )}
    </div>
  );
}

/** Die Fläche in Mutschelgelb, in die ein Loch in Mutschelform wächst, bis die Stadt ganz zu sehen ist. */
function Blende() {
  // So groß, dass auch die Innenecken des Sterns die Bildschirmecken erreichen.
  const [ziel] = useState(() => Math.hypot(window.innerWidth, window.innerHeight) / 2 / 50);
  const loch = { '--ziel': ziel } as CSSProperties;
  return (
    <svg className="kns-lade-blende" width="100%" height="100%" aria-hidden="true">
      <mask id="kns-lade-loch">
        <rect width="100%" height="100%" fill="#fff" />
        <svg x="50%" y="50%" overflow="visible">
          <polygon className="kns-lade-stern" style={loch} points={STERN} fill="#000" />
        </svg>
      </mask>
      <rect width="100%" height="100%" fill="#f2b63a" mask="url(#kns-lade-loch)" />
      <svg x="50%" y="50%" overflow="visible">
        <polygon className="kns-lade-stern" style={loch} points={STERN} fill="none" stroke="#fff" strokeWidth="10" vectorEffect="non-scaling-stroke" />
      </svg>
    </svg>
  );
}

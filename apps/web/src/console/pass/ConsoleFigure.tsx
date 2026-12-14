import {
  FIGURE_BROWS,
  FIGURE_BUILDS,
  FIGURE_COLORS,
  FIGURE_EARS,
  FIGURE_EYES,
  FIGURE_FUR,
  FIGURE_HAIR_COLORS,
  FIGURE_MOUTHS,
  FIGURE_PART_SLOTS,
  FIGURE_PATTERNS,
  FIGURE_SKIN,
  DEFAULT_FIGURE,
  clampFigure,
  figureLabel,
  figureUnlock,
  figureValue,
  partnerLook,
  randomFigure,
  withFigureValue,
  type FigureSpec,
  withPassPet,
} from '@brett-und-blatt/engine';
import { canUseWebGL, figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { KnsButton, KnsDialog, PlayerFigure, type FigureView } from '@brett-und-blatt/ui';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { crestProgress } from '../../lib/crestStore';
import { saveFigure, useFigure } from '../../lib/figureStore';
import { speakMathText } from '../../lib/vorleser';

/*
 * Spielfigur-Baukasten im Pass (#1579): Kind und Tierbegleiter zusammenstecken, auch ohne lesen zu können. Oben die
 * Figur mit Bewegungsknöpfen, darunter Bildreiter (jeder zeigt sein Teil), Kacheln mit der ganzen Figur in genau
 * dieser Form und Farbkleckse statt Farbwähler. Mit „Vorlesen“ sagt jede Berührung, was es ist. Gesperrtes Zubehör
 * bleibt sichtbar, mit Schloss und dem, was noch fehlt; Aussehen und Farben sind immer frei.
 *
 * Seit #1587 zeigt „3D“ dieselbe Figur als Klötzchen-Figur zum Drehen (nachgeladen, nur mit WebGL; hart auf Handys,
 * rund auf starken Geräten).
 */

const FigureStage = lazy(() => import('@brett-und-blatt/figur3d'));

interface Tab {
  slot: string;
  label: string;
  view: FigureView;
  forms: readonly string[];
  /** Farben des Platzes; `null` = keine Farbwahl. */
  colors: readonly string[] | null;
  /** Form für das Bild des Reiters. */
  icon: string;
}

const formsOf = (key: string) => FIGURE_PART_SLOTS.find((slot) => slot.key === key)!.forms;
const TABS: readonly Tab[] = [
  { slot: 'haut', label: 'Haut', view: 'head', forms: FIGURE_SKIN.map((_, i) => String(i)), colors: null, icon: '3' },
  { slot: 'statur', label: 'Größe', view: 'square', forms: FIGURE_BUILDS, colors: null, icon: 'gross' },
  { slot: 'haare', label: 'Haare', view: 'head', forms: formsOf('haare'), colors: FIGURE_HAIR_COLORS, icon: 'zoepfe' },
  { slot: 'ohren', label: 'Ohren', view: 'head', forms: FIGURE_EARS, colors: null, icon: 'spitz' },
  { slot: 'augen', label: 'Augen', view: 'head', forms: FIGURE_EYES, colors: null, icon: 'gross' },
  { slot: 'brauen', label: 'Brauen', view: 'head', forms: FIGURE_BROWS, colors: null, icon: 'wild' },
  { slot: 'mund', label: 'Mund', view: 'head', forms: FIGURE_MOUTHS, colors: null, icon: 'lachen' },
  { slot: 'brille', label: 'Brille', view: 'head', forms: formsOf('brille'), colors: FIGURE_COLORS, icon: 'rund' },
  { slot: 'hut', label: 'Hut', view: 'head', forms: formsOf('hut'), colors: FIGURE_COLORS, icon: 'zauberhut' },
  { slot: 'oben', label: 'Oberteil', view: 'body', forms: formsOf('oben'), colors: FIGURE_COLORS, icon: 'ringel' },
  { slot: 'unten', label: 'Hose', view: 'body', forms: formsOf('unten'), colors: FIGURE_COLORS, icon: 'latz' },
  { slot: 'schuhe', label: 'Schuhe', view: 'feet', forms: formsOf('schuhe'), colors: FIGURE_COLORS, icon: 'stiefel' },
  { slot: 'extra', label: 'Extra', view: 'square', forms: formsOf('extra'), colors: FIGURE_COLORS, icon: 'umhang' },
  { slot: 'tier', label: 'Tier', view: 'pet', forms: [], colors: FIGURE_FUR, icon: 'fuchs' },
  { slot: 'muster', label: 'Fell', view: 'pet', forms: FIGURE_PATTERNS, colors: null, icon: 'punkte' },
  { slot: 'thut', label: 'Tier-Hut', view: 'pet', forms: formsOf('thut'), colors: FIGURE_COLORS, icon: 'muetze' },
  { slot: 'tbrille', label: 'Tier-Brille', view: 'pet', forms: formsOf('tbrille'), colors: FIGURE_COLORS, icon: 'rund' },
  { slot: 'thals', label: 'Tier-Hals', view: 'pet', forms: formsOf('thals'), colors: FIGURE_COLORS, icon: 'fliege' },
];

const MOVES = [
  { id: 'winken', label: 'Winken' },
  { id: 'huepfen', label: 'Hüpfen' },
  { id: 'jubeln', label: 'Jubeln' },
  { id: 'laufen', label: 'Laufen' },
  { id: 'staunen', label: 'Staunen' },
] as const;

/** Vorschau-Puppe für die Reiterbilder: immer gleich (mit dem eigenen Passtier), damit nur das Teil auffällt. */
const MANNEQUIN: FigureSpec = withFigureValue(DEFAULT_FIGURE, 'tier', 'fuchs', null);

/**
 * `avatar`: Passbild, das gerade gewählt wird (Profilformular), aber noch nicht gespeichert ist; der Begleiter zeigt
 * dann schon dieses Tier.
 */
export function ConsoleFigure({ name, onClose, avatar }: { name: string; onClose: () => void; avatar?: string }) {
  const own = useFigure();
  const stored = avatar ? withPassPet(own, avatar) : own;
  const progress = useMemo(() => crestProgress(), []);
  const spec = clampFigure(stored, progress);
  const [tab, setTab] = useState<Tab>(TABS.find((item) => item.slot === 'haare')!);
  const [clip, setClip] = useState<{ id: string; n: number }>({ id: 'stehen', n: 0 });
  const [speak, setSpeak] = useState(false);
  const [hint, setHint] = useState('');
  const history = useRef<FigureSpec[]>([]);
  const webgl = useMemo(() => canUseWebGL(), []);
  const [in3d, setIn3d] = useState(false);

  const say = (text: string) => {
    if (speak) speakMathText(text, { force: true });
  };
  const change = (next: FigureSpec, spoken: string) => {
    history.current = [...history.current.slice(-39), spec];
    saveFigure(clampFigure(next, progress));
    setHint('');
    say(spoken);
  };
  const current = figureValue(spec, tab.slot);
  // Der Begleiter ist das Passtier: Im Reiter „Tier“ gibt es nur Fellfarben, die Art kommt vom Passbild.
  const forms = tab.slot === 'tier' ? [spec.pet.kind] : tab.forms;
  const mannequin = withFigureValue(MANNEQUIN, 'tier', spec.pet.kind, null);
  const formName = (form: string) => (tab.slot === 'haut' ? t('figure.skinTone', { n: Number(form) + 1 }) : figureLabel(tab.slot, form));
  const showColors = tab.colors && current.form !== 'keine' && current.form !== 'keins';

  return (
    // Vollbild-Fenster ohne Seiten-Scrollen (Wunsch 14.12.2026): Bühne links bzw. oben, Reiter, Kacheln und Farben daneben
    // bzw. darunter; nur die Kachelfläche darf bei sehr kleinen Bildschirmen in sich rollen.
    <KnsDialog title={t('figure.title')} size="l" className="kns-fig kns-fig-dialog" layerClassName="kns-fig-layer" onClose={onClose}>
      <div className="kns-fig-stage">
        {in3d ? (
          <div className="kns-fig3d">
            <Suspense fallback={<PlayerFigure spec={spec} size="100%" clip={clip.id} play={clip.n} force={clip.id !== 'stehen'} label={t('figure.of', { name })} />}>
              <FigureStage spec={spec} quality={figure3dQuality()} clip={clip.id} play={clip.n} label={`${t('figure.of', { name })}. ${t('figure.turn')}`} />
            </Suspense>
          </div>
        ) : (
          <PlayerFigure spec={spec} size="100%" clip={clip.id} play={clip.n} force={clip.id !== 'stehen'} label={t('figure.of', { name })} />
        )}
        <div className="kns-fig-moves" role="group" aria-label={t('figure.moves')}>
          {MOVES.map((move) => (
            <KnsButton
              key={move.id}
              onClick={() => {
                setClip({ id: move.id, n: clip.n + 1 });
                say(move.label);
              }}
            >
              {move.label}
            </KnsButton>
          ))}
          {webgl && (
            <KnsButton
              aria-pressed={in3d}
              onClick={() => {
                setIn3d(!in3d);
                say(in3d ? t('figure.view2d') : t('figure.view3d'));
              }}
            >
              🧊 {in3d ? t('figure.view2d') : t('figure.view3d')}
            </KnsButton>
          )}
        </div>
      </div>
      <div className="kns-fig-controls">
      <div className="kns-fig-tabs" role="tablist" aria-label={t('figure.parts')}>
        {TABS.map((item) => (
          <button
            key={item.slot}
            type="button"
            role="tab"
            className="kns-fig-tab"
            aria-selected={item.slot === tab.slot}
            aria-label={item.label}
            title={item.label}
            onClick={() => {
              setTab(item);
              setHint('');
              say(item.label);
            }}
          >
            <PlayerFigure spec={withFigureValue(mannequin, item.slot, item.slot === 'tier' ? spec.pet.kind : item.icon, item.slot === 'haut' ? 3 : null)} view={item.view} size="100%" clip="-" />
          </button>
        ))}
      </div>
      <div className="kns-fig-tiles" role="radiogroup" aria-label={tab.label}>
        {forms.map((form) => {
          const lock = figureUnlock(tab.slot, form, progress);
          const chosen = current.form === form;
          return (
            <button
              key={form}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={lock.ok ? formName(form) : `${formName(form)}, ${t('crest.locked', { hint: lock.hint })}`}
              className={`kns-fig-tile${lock.ok ? '' : ' kns-fig-locked'}`}
              onClick={() => {
                if (!lock.ok) {
                  setHint(`${formName(form)}: ${lock.hint}`);
                  say(`${formName(form)}. ${lock.hint}`);
                  return;
                }
                change(withFigureValue(spec, tab.slot, form, tab.slot === 'haut' ? Number(form) : null), formName(form));
              }}
            >
              <PlayerFigure spec={withFigureValue(spec, tab.slot, form, tab.slot === 'haut' ? Number(form) : null)} view={tab.view} size="100%" clip="-" />
              {!lock.ok && <span className="kns-fig-lock" aria-hidden="true">🔒</span>}
            </button>
          );
        })}
      </div>
      {showColors && (
        <div className="kns-fig-colors" role="radiogroup" aria-label={t('figure.color')}>
          {tab.slot === 'tier' && (
            <button type="button" role="radio" aria-checked={current.color === -1} aria-label={t('figure.furNatural')} className="kns-fig-dot kns-fig-dot-natural" onClick={() => change(withFigureValue(spec, 'tier', null, -1), t('figure.furNatural'))} />
          )}
          {tab.colors!.map((color, i) => (
            <button key={color} type="button" role="radio" aria-checked={current.color === i} aria-label={t('figure.colorN', { n: i + 1 })} className="kns-fig-dot" style={{ background: color }} onClick={() => change(withFigureValue(spec, tab.slot, null, i), t('figure.color'))} />
          ))}
        </div>
      )}
      <p className="kns-fig-hint" aria-live="polite">
        {hint || (tab.slot === 'tier' ? t('figure.petIsPass', { pet: figureLabel('tier', spec.pet.kind) }) : '')}
      </p>
      <div className="kns-fig-tools">
        <KnsButton onClick={() => change(randomFigure(Math.random, progress, spec), t('figure.random'))}>🎲 {t('figure.random')}</KnsButton>
        <KnsButton
          disabled={history.current.length === 0}
          onClick={() => {
            const last = history.current.pop();
            if (last) {
              saveFigure(last);
              say(t('figure.undo'));
            }
          }}
        >
          ↩️ {t('figure.undo')}
        </KnsButton>
        <KnsButton onClick={() => change(partnerLook(spec), t('figure.partner'))}>🐾 {t('figure.partner')}</KnsButton>
        <KnsButton aria-pressed={speak} onClick={() => setSpeak(!speak)}>
          🔊 {t('figure.speak')}
        </KnsButton>
        <KnsButton aria-pressed={spec.inRoom} title={t('figure.inRoomHint')} onClick={() => change({ ...spec, inRoom: !spec.inRoom }, t('figure.inRoom'))}>
          {spec.inRoom ? '✓' : '○'} {t('figure.inRoomShort')}
        </KnsButton>
        <KnsButton variant="primary" onClick={onClose}>
          ✓ {t('crest.close')}
        </KnsButton>
      </div>
      </div>
    </KnsDialog>
  );
}

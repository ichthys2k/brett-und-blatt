import type { DiceTableSimRequest, DiceTableSimulator, TableDie } from '@brett-und-blatt/dice3d';
import { canUseWebGL, DICE_SETS, requestShakePermission, shakeSupported, useShake, type DiceSetId } from '@brett-und-blatt/dice3d/light';
import { KnsChoiceRow, KnsInfoRow, KnsSection, PaintedIcon, KnsToggleRow, usePhysics3DActive } from '@brett-und-blatt/ui';
import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadHelperState, saveHelperState } from '../../lib/helpers';

/*
 * 3D-Würfel im Würfel-Helfer (#811). Der Tisch mit three.js wird erst geladen, wenn der Würfel-Helfer offen ist;
 * bis dahin, ohne WebGL oder mit abgeschaltetem 3D zeigt die Seite die flachen Zahlen (`flat`).
 */

const DiceTable = lazy(() => import('@brett-und-blatt/dice3d'));

/** Lädt Rapier-Würfelphysik erst im Würfel-Helfer, wenn Physik aktiv und kein `prefers-reduced-motion` (#1456). */
let helperDiceSimModule: Promise<typeof import('@brett-und-blatt/physik3d/dice')> | null = null;
const helperSimulateDice: DiceTableSimulator = async (req: DiceTableSimRequest) => {
  helperDiceSimModule ??= import('@brett-und-blatt/physik3d/dice');
  const { simulateDiceThrow } = await helperDiceSimModule;
  return simulateDiceThrow({
    dice: req.dice,
    arena: req.arena,
    throwFrom: req.throwFrom,
    unitSize: req.unitSize,
  });
};

export interface Dice3dPrefs {
  on: boolean;
  set: DiceSetId;
  shake: boolean;
}

const DEFAULT_PREFS: Dice3dPrefs = { on: true, set: 'rubin', shake: false };

/** Höchstens so viele Würfel zeigt der Tisch; mehr (z. B. explodierende Würfel) erscheinen flach. */
export const MAX_TABLE_DICE = 24;

const coarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function useDice3dPrefs() {
  const [prefs, setPrefs] = useState<Dice3dPrefs>(() => {
    const raw = loadHelperState<Partial<Dice3dPrefs>>('wuerfel-3d', DEFAULT_PREFS);
    return { on: raw.on !== false, set: DICE_SETS.some((s) => s.id === raw.set) ? raw.set! : 'rubin', shake: raw.shake === true };
  });
  useEffect(() => saveHelperState('wuerfel-3d', prefs), [prefs]);
  const webgl = useMemo(() => canUseWebGL(), []);
  return { prefs, setPrefs, webgl, active: prefs.on && webgl };
}

/** Fehler im Tisch (z. B. WebGL-Kontext verloren): auf die flache Ansicht zurückfallen. */
class TableBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function DiceStage({
  dice,
  rollKey,
  prefs,
  active,
  flat,
  onDieTap,
  onRoll,
}: {
  dice: readonly TableDie[];
  rollKey: number;
  prefs: Dice3dPrefs;
  active: boolean;
  flat: ReactNode;
  onDieTap?: (index: number) => void;
  /** Wischen oder Schütteln würfelt neu. */
  onRoll: () => void;
}) {
  const show = active && dice.length > 0 && dice.length <= MAX_TABLE_DICE;
  useShake(onRoll, prefs.shake && show);
  const calm = useMemo(reducedMotion, []);
  const physicsActive = usePhysics3DActive();
  if (!show) return <>{flat}</>;
  return (
    <TableBoundary fallback={flat}>
      <Suspense fallback={flat}>
        <DiceTable
          dice={dice}
          rollKey={rollKey}
          setId={prefs.set}
          calm={calm}
          simulateDice={physicsActive && !calm ? helperSimulateDice : undefined}
          onDieTap={onDieTap}
          onFlick={onRoll}
          className="kns-tool-table"
        />
      </Suspense>
    </TableBoundary>
  );
}

/** Einstellungen für den 3D-Tisch (Zeilen in „Einstellungen“). */
export function Dice3dSettings({ prefs, setPrefs, webgl }: { prefs: Dice3dPrefs; setPrefs: (p: Dice3dPrefs) => void; webgl: boolean }) {
  if (!webgl)
    return (
      <KnsSection title="3D-Würfel">
        <KnsInfoRow label="Nicht verfügbar" hint="Dieses Gerät kann keine 3D-Grafik (WebGL) zeigen – die Würfel erscheinen als Zahlen." value="" />
      </KnsSection>
    );
  return (
    <KnsSection title="3D-Würfel">
      <KnsToggleRow label="3D-Würfeltisch" hint="Antippen hält einen Würfel, Wischen über den Tisch würfelt." checked={prefs.on} onChange={(on) => setPrefs({ ...prefs, on })} />
      {prefs.on && (
        <>
          <KnsChoiceRow<DiceSetId> label="Würfelset" mode="dialog" value={prefs.set} onChange={(set) => setPrefs({ ...prefs, set })} choices={DICE_SETS.map((s) => ({ value: s.id, label: <><PaintedIcon name={`wuerfel-${s.id}`} /> {s.name}</> }))} />
          {shakeSupported() && coarsePointer() && (
            <KnsToggleRow
              label="Schütteln zum Würfeln"
              hint="Das Handy kräftig schütteln würfelt neu."
              checked={prefs.shake}
              onChange={async (shake) => {
                if (shake && !(await requestShakePermission())) return;
                setPrefs({ ...prefs, shake });
              }}
            />
          )}
        </>
      )}
    </KnsSection>
  );
}

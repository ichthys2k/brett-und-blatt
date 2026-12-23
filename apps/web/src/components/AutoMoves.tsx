import { type GameSession, mathToPlain, type PremoveChoice, type PremoveSpec, type SeatId } from '@brett-und-blatt/engine';
import { KnsButton, KnsSheet } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { autoMoveSetting, onlyMove, premoveSetting, premoveStep, type Premove } from '../lib/autoMoves';
import type { LoadedGame } from '../lib/registry';

/** So lange steht die Ankündigung, bevor der einzige Zug ausgeführt wird. */
const AUTO_DELAY_MS = 1_500;
const PREMOVE_DELAY_MS = 500;
const NOTE_MS = 3_500;

interface AutoMovesInput {
  session: GameSession;
  game: LoadedGame;
  /** Der eine Platz an diesem Gerät. null bei mehreren (Weitergeben), Zuschauen und Tisch-Bildschirm: dann bleibt alles aus. */
  seat: SeatId | null;
  /** Partie zu Ende oder Übergabe. */
  blocked: boolean;
  /** Ein Fenster oder Menü liegt darüber: solange nichts ausführen. */
  covered: boolean;
  /** Schickt den Zug ab wie ein Zug vom Spielfeld. */
  submit(seat: SeatId, move: unknown): boolean;
}

/** Vorwahl und Automatik (#2358) für einen Spieltisch. */
export function useAutoMoves({ session, game, seat, blocked, covered, submit }: AutoMovesInput) {
  const autoOn = autoMoveSetting.use();
  const premoveOn = premoveSetting.use();
  const canAuto = seat !== null && Boolean(game.info.autoMoves);
  const canPremove = seat !== null && session.config.seats.length > 1 && Boolean(game.module.premoves);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  /** Angekündigter Zug von selbst. */
  const [announced, setAnnounced] = useState<string | null>(null);
  const [stopped, setStopped] = useState(0);
  const armed = useRef(false);
  /** Nach „Zurücknehmen“ oder „Nicht ausführen“ erst wieder, wenn selbst gezogen wurde. */
  const held = useRef(false);
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const describe = (move: unknown): string => {
    const text = game.module.describeMove as ((v: unknown, m: unknown) => string) | undefined;
    return text && seat !== null ? mathToPlain(text(session.view(seat), move)) : '';
  };
  const spec = (): PremoveSpec<unknown> | null => (seat === null ? null : ((game.module.premoves?.(session.view(seat) as never, seat) as PremoveSpec<unknown> | null | undefined) ?? null));
  const myTurn = seat !== null && session.currentSeats().includes(seat);

  useEffect(
    () =>
      session.subscribe(({ events }) => {
        if (!events.some((event) => event.type === 'undo')) return;
        held.current = true;
        setPremove(null);
        setNote(null);
      }),
    [session],
  );

  useEffect(() => {
    setAnnounced(null);
    if (seat === null || blocked) {
      setPremove(null);
      setPicking(false);
      return undefined;
    }
    if (myTurn) setPicking(false);
    if (session.paused || covered || session.isAway(seat)) return undefined;
    const legal = myTurn ? session.legalMoves(seat) : [];
    if (premove && premoveOn && canPremove) {
      const step = premoveStep(premove, { spec: spec(), myTurn, armed: armed.current, legal });
      if (myTurn) armed.current = true;
      if (step === 'drop') {
        setPremove(null);
        setNote(t('premove.dropped', { move: premove.label }));
        return undefined;
      }
      if (step === 'run') {
        const timer = window.setTimeout(() => {
          setPremove(null);
          held.current = false;
          const ok = submitRef.current(seat, premove.move);
          setNote(t(ok ? 'premove.done' : 'premove.dropped', { move: premove.label }));
        }, PREMOVE_DELAY_MS);
        return () => window.clearTimeout(timer);
      }
    }
    if (!autoOn || !canAuto || !myTurn || held.current) return undefined;
    const only = onlyMove(game.info.autoMoves, legal);
    if (!only) return undefined;
    setAnnounced(describe(only.move));
    const timer = window.setTimeout(() => {
      setAnnounced(null);
      submitRef.current(seat, only.move);
    }, AUTO_DELAY_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, session.version, session.paused, seat, blocked, covered, premove, premoveOn, autoOn, stopped]);

  useEffect(() => {
    if (!premoveOn) setPremove(null);
  }, [premoveOn]);

  useEffect(() => {
    if (note === null) return undefined;
    const timer = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);

  const open = picking && !myTurn ? spec() : null;
  return {
    canAuto,
    canPremove,
    autoOn,
    premoveOn,
    /** Die Leiste behält ihren Platz, solange eine der Hilfen an ist. */
    visible: !blocked && ((premoveOn && canPremove) || (autoOn && canAuto)),
    offerPick: premoveOn && canPremove && !myTurn && !session.paused && (spec()?.choices.length ?? 0) > 0,
    premove,
    announced,
    note,
    picking: open,
    openPicker: () => setPicking(true),
    closePicker: () => setPicking(false),
    choose(choice: PremoveChoice<unknown>, stamp: string) {
      armed.current = false;
      setNote(null);
      setPremove({ move: choice.move, label: mathToPlain(choice.label), stamp });
      setPicking(false);
    },
    drop: () => setPremove(null),
    /** „Nicht ausführen“: Der angekündigte Zug bleibt liegen, bis selbst gezogen wird. */
    stop() {
      held.current = true;
      setStopped((n) => n + 1);
    },
    /** Ein eigener Zug von Hand: Die Automatik läuft wieder, Vorgemerktes ist überholt. */
    manual() {
      held.current = false;
      setPremove(null);
    },
  };
}

type AutoMovesState = ReturnType<typeof useAutoMoves>;

/** Die Leiste unter dem Spielfeld: Ankündigung bzw. Vormerkung, dazu die Auswahl. */
export function AutoMovesBar({ state }: { state: AutoMovesState }) {
  const { premove, announced, note, offerPick, picking } = state;
  return (
    <>
      <div className="bub-move-confirm bub-auto-moves">
        <p className="bub-move-confirm-text" aria-live="polite">
          {announced !== null ? t('auto.soon', { move: announced }) : premove ? t('premove.set', { move: premove.label }) : note}
        </p>
        {announced !== null && (
          <button type="button" className="bub-game-button" onClick={state.stop}>
            {t('auto.stop')}
          </button>
        )}
        {announced === null && offerPick && (
          <button type="button" className="bub-game-button" onClick={state.openPicker}>
            {t(premove ? 'premove.change' : 'premove.pick')}
          </button>
        )}
        {announced === null && premove && (
          <button type="button" className="bub-game-button" onClick={state.drop}>
            {t('premove.drop')}
          </button>
        )}
      </div>
      {picking && <PremovePicker spec={picking} onChoose={state.choose} onClose={state.closePicker} />}
    </>
  );
}

function PremovePicker({ spec, onChoose, onClose }: { spec: PremoveSpec<unknown>; onChoose: AutoMovesState['choose']; onClose: () => void }) {
  const [group, setGroup] = useState<string | null>(null);
  const groups = [...new Set(spec.choices.flatMap((c) => (c.group === undefined ? [] : [c.group])))];
  const inGroup = spec.choices.filter((c) => c.group === group);
  const shown = group !== null && inGroup.length > 0 ? inGroup : null;
  return (
    <KnsSheet
      title={t('premove.pick')}
      onClose={onClose}
      actions={shown ? <KnsButton onClick={() => setGroup(null)}>{t('premove.back')}</KnsButton> : <KnsButton onClick={onClose}>{t('play.confirm.cancel')}</KnsButton>}
    >
      <p className="bub-premove-hint">{t('premove.hint')}</p>
      <div className="bub-premove-list">
        {shown
          ? shown.map((choice) => (
              <KnsButton key={`${group}-${choice.target}`} onClick={() => onChoose(choice, spec.stamp)}>
                {mathToPlain(choice.target ?? choice.label)}
              </KnsButton>
            ))
          : groups.length > 0
            ? groups.map((name) => (
                <KnsButton key={name} onClick={() => setGroup(name)}>
                  {mathToPlain(name)}
                </KnsButton>
              ))
            : spec.choices.map((choice, i) => (
                <KnsButton key={i} onClick={() => onChoose(choice, spec.stamp)}>
                  {mathToPlain(choice.label)}
                </KnsButton>
              ))}
      </div>
    </KnsSheet>
  );
}

/* Mats an der Fabrik (#2577): merkt sich die eigenen Handgriffe und zeigt den Satz, der gerade dran ist. */
import { Icon } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useGeberBild } from '../../lib/useGeberBild';
import { QUEST_FIGURES } from '../../lib/questFigures';
import { questVoiceFile, useQuestVoice } from '../../lib/questVoice';
import { CARRY_LINE, DONE_LINE, OPEN_LINE, carrying, complete, goalMet, loadGuide, openSites, saveGuide, stepFor, stepsBuilt, stepsOf, type GuideState } from './guide';
import type { Runner } from './runner';

const SPEAKER = 'Maulwurf Mats';
const NEVER = (): (() => void) => () => undefined;

/** Nur wo eine Aufnahme liegt, gibt es den Knopf zum Vorlesen. */
export function useRecorded(text: string | null): boolean {
  const [found, setFound] = useState<string | null>(null);
  useEffect(() => {
    const file = text && questVoiceFile(SPEAKER, text);
    if (!file) return undefined;
    let gone = false;
    void fetch(file, { method: 'HEAD' })
      .then((r) => !gone && r.ok && r.headers.get('content-type')?.startsWith('audio') && setFound(text))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [text]);
  return text !== null && found === text;
}

/**
 * `scope`: Stand, zu dem der Fortschritt gehört. `visible`: Mats steht gerade da. `building`: in der Bauansicht.
 * Zurück kommt seine Karte, weggeschickt der Knopf, der ihn zurückholt; `null`, wenn er nichts zu sagen hat.
 * `then`: wer nach der Starthilfe weiterführt (der Zug); dann entfällt der Satz „Deine Fabrik läuft!“.
 */
export function useFactoryGuide(runner: Runner | null, scope: string, visible: boolean, building: boolean, then?: () => ReactNode,
  /** Wer noch keinen Schritt getan hat, sieht Mats auch abseits der Plätze. */
  greet = false): ReactNode {
  const [saved, setSaved] = useState<{ scope: string; state: GuideState }>(() => ({ scope, state: loadGuide(scope) }));
  if (saved.scope !== scope) setSaved({ scope, state: loadGuide(scope) });
  const { state } = saved;
  const change = useCallback((next: (old: GuideState) => GuideState) => {
    setSaved((old) => {
      const state = next(old.state);
      if (state === old.state) return old;
      saveGuide(old.scope, state);
      return { scope: old.scope, state };
    });
  }, []);
  useEffect(() => {
    if (!runner) return undefined;
    runner.onOwn = (move) => change((old) => complete(old, stepsOf(move, runner.works)));
    return () => {
      runner.onOwn = null;
    };
  }, [runner, change]);
  // Was andere bauen, ändert, ob „Weiter“ angeboten wird.
  const version = useSyncExternalStore(runner?.subscribe ?? NEVER, () => runner?.version ?? 0);
  // Baustellen beim letzten Stand; sie bleiben gemerkt, wenn nach einer Pause ein neuer Runner übernimmt.
  const open = useRef<{ scope: string; sites: ReturnType<typeof openSites> }>({ scope, sites: [] });
  useEffect(() => {
    if (!runner) return;
    const before = open.current.scope === scope ? open.current.sites : [];
    open.current = { scope, sites: openSites(runner.works, (id) => runner.isOwnSite(id)) };
    const built = stepsBuilt(before, runner.works);
    if (built.length > 0) change((old) => complete(old, built));
  }, [runner, scope, version, change]);

  const step = stepFor(state, runner?.purse ?? null);
  const line = step === null ? DONE_LINE : runner && carrying(step.id, runner.works, (id) => runner.isOwnSite(id)) ? CARRY_LINE : building ? step.line : OPEN_LINE;
  // Vor der Bahn-Hilfe sagt Mats einmal, wie es weitergeht; mit „Weiter“ übergibt er.
  const handsOver = step === null && then !== undefined && state.hidden;
  const there = visible || (greet && state.done.length === 0);
  const shown = there && runner !== null && !state.hidden && !handsOver;
  const items = useMemo(() => (shown ? [{ speaker: SPEAKER, text: line }] : []), [shown, line]);
  const { speaks, say } = useQuestVoice(items);
  const recorded = useRecorded(shown ? line : null);
  const bild = useGeberBild(SPEAKER, true, QUEST_FIGURES[SPEAKER]!.portrait);

  if (!there || !runner) return null;
  if (handsOver) return then();
  const portrait = bild!;
  const hide = (hidden: boolean) => change((old) => ({ ...old, hidden }));
  if (state.hidden) {
    // Wer fertig ist und ihn wegschickt, hat ihn los.
    return step && (
      <button type="button" className="hfa-mats-zurueck" aria-label={`${SPEAKER} fragen`} onClick={() => hide(false)}>
        <img src={portrait} alt="" width={40} height={40} />
      </button>
    );
  }
  return (
    <div className="mutschelbach-mats hfa-mats" data-mats="" data-schritt={step?.id}>
      <img src={portrait} alt="" width={44} height={44} />
      <span role="status">{line}</span>
      {speaks && recorded && (
        <button type="button" aria-label="Noch einmal vorlesen" onClick={() => say(items)}><Icon name="lautsprecher" size={20} /></button>
      )}
      {building && step && line !== CARRY_LINE && goalMet(step.id, runner.works, runner.purse) && (
        <button type="button" data-weiter="" onClick={() => change((old) => complete(old, [step.id]))}>Weiter</button>
      )}
      {step === null && then && (
        <button type="button" data-weiter="" onClick={() => hide(true)}>Weiter</button>
      )}
      <button type="button" aria-label={`${SPEAKER} wegschicken`} onClick={() => hide(true)}>✕</button>
    </div>
  );
}

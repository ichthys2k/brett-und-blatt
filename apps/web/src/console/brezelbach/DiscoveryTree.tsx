import { KNOWLEDGE_PER_SEAL, QUEUE_MAX, REPEAT_MAX, discover, discoveryById, discoveryStatus, knowledgeBalance, processResearch, queueProgress, researchQueue, scriptoriumRate, setResearchQueue, toggleQueued, type BrezelbachState, type Discovery, activePastry, pastryText } from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { DiscoveryMap } from './DiscoveryMap';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { updateBrezelbach } from '../../lib/brezelbachStore';

/** Wissen als Zahl ohne Nachkommastellen („1.234“), unter 10 mit einer. */
const formatKnowledge = (value: number): string => (value < 10 ? String(Math.floor(value * 10) / 10).replace('.', ',') : Math.floor(value).toLocaleString('de-DE'));

function describe(state: BrezelbachState, raw: Discovery, queued: number): { trailing: string; meta: string; ready: boolean; done: boolean; label: string } {
  const d = { ...raw, text: pastryText(raw.text, activePastry(state)) };
  const st = discoveryStatus(state, d.id)!;
  const stufe = d.repeatable && st.level > 0 ? ` · Stufe ${st.level}` : '';
  if (st.done) return { trailing: '✅', meta: d.text, ready: false, done: true, label: `${d.name}${stufe}: ${d.text} – ${d.repeatable ? 'höchste Stufe' : 'entdeckt'}` };
  const reasons: string[] = [];
  if (st.missingRequires.length > 0) reasons.push(`braucht zuerst: ${st.missingRequires.join(', ')}`);
  if (st.gate) reasons.push(`Tor: ${st.gate}`);
  if (reasons.length === 0 && st.short) reasons.push(`noch ${formatKnowledge(st.cost - knowledgeBalance(state))} Wissen`);
  const price = d.repeatable && st.level > 0 ? `Stufe ${st.level + 1} · ${formatKnowledge(st.cost)} 📜` : `${formatKnowledge(st.cost)} 📜`;
  const trailing = queued > 0 ? `vorgemerkt ${queued}` : price;
  return {
    trailing,
    meta: reasons.length > 0 ? `${d.text} · ${reasons.join(' · ')}` : d.text,
    ready: st.ready,
    done: false,
    label: `${d.name}${stufe}: ${d.text}. ${st.ready ? `Entdecken für ${formatKnowledge(st.cost)} Wissen.` : `${reasons.join('; ')}.`}${queued > 0 ? ` In der Warteschlange an Platz ${queued}, zum Herausnehmen antippen.` : st.ready ? '' : ' Antippen, um sie vorzumerken.'}`,
  };
}

/**
 * Der Entdeckungsbaum (#941): drei Äste mit Ebenen, Voraussetzungen und Toren, bezahlt mit Wissen. Wer eine Entdeckung
 * anwählt, deren Voraussetzungen und Tor erfüllt sind und für die das Wissen reicht, macht sie.
 */
export function DiscoveryTree({ state, device }: { state: BrezelbachState; device: string }) {
  const balance = knowledgeBalance(state);
  const queue = researchQueue(state);
  const progress = queueProgress(state);
  const research = scriptoriumRate(state) * 3600;
  const make = (id: string) => {
    let changed = false;
    updateBrezelbach((s) => {
      const next = discover(s, device, id);
      changed = next !== s;
      return next;
    });
    if (changed) {
      sound.play('poker-call');
      passSyncSoon(3000);
    }
  };
  const pick = (id: string) => {
    const st = discoveryStatus(state, id);
    if (st?.ready) {
      make(id);
      return;
    }
    if (st && !st.done) {
      updateBrezelbach((s) => processResearch(toggleQueued(s, device, id, Date.now()), device, Date.now()));
      passSyncSoon(3000);
    }
  };
  const clearQueue = () => {
    updateBrezelbach((s) => setResearchQueue(s, device, [], Date.now()));
    passSyncSoon(3000);
  };
  return (
    <KnsSection
      title="Entdeckungen"
      hint={`Du hast ${formatKnowledge(balance)} Wissen 📜. Jede Minute erspielter Backzeit bringt 1, jeder der ersten Aufstiege im Stadtrecht noch ein paar Wissens-Siegel zu je ${KNOWLEDGE_PER_SEAL}${research > 0 ? `, die Schreibstube im Kloster forscht ${formatKnowledge(research)} je Stunde mit` : ''}. Entdeckungen bleiben für immer, auch nach jedem Aufstieg.`}
    >
      <div className="bzb-queue" aria-label="Warteschlange">
        <p className="bzb-hidden">
          {queue.length === 0
            ? `Warteschlange leer. Tipp auf eine Entdeckung, die noch nicht geht, merkt sie vor (bis zu ${QUEUE_MAX}): Sobald alles stimmt und das Wissen reicht, wird sie gemacht.`
            : `Warteschlange: ${queue.map((id, i) => `${i + 1}. ${discoveryById(id)?.name ?? id}`).join(' · ')}`}
        </p>
        {progress && (
          <>
            <progress className="bzb-goal-bar" max={1} value={progress.share} aria-label={`Wissen für ${discoveryById(progress.id)?.name ?? ''}: ${Math.round(progress.share * 100)} Prozent`} />
            <p className="bzb-hidden">Als Nächstes: {discoveryById(progress.id)?.name} – {Math.round(progress.share * 100)} % des Wissens sind da.</p>
          </>
        )}
        {queue.length > 0 && (
          <KnsButton data-kns-id="queue-clear" onClick={clearQueue}>
            Warteschlange leeren
          </KnsButton>
        )}
      </div>
      <DiscoveryMap state={state} info={(d) => describe(state, d, queue.indexOf(d.id) + 1)} queue={queue} pick={pick} />
      <p className="bzb-hidden">Wiederholbare Entdeckungen (∞) am Ende jedes Astes gehen bis Stufe {REPEAT_MAX}.</p>
    </KnsSection>
  );
}

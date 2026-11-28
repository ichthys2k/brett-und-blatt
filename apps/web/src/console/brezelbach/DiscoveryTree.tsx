import { BRANCHES, DISCOVERIES, KNOWLEDGE_PER_SEAL, QUEUE_MAX, REPEAT_MAX, discover, discoveryById, discoveryStatus, knowledgeBalance, processResearch, queueProgress, researchQueue, scriptoriumRate, setResearchQueue, toggleQueued, type BrezelbachState, type Discovery } from '@brett-und-blatt/brezelbach';
import { KnsButton, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useRef } from 'react';
import { TREE_GUTTER, TreeLines } from './TreeLines';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { updateBrezelbach } from '../../lib/brezelbachStore';

/** Wissen als Zahl ohne Nachkommastellen („1.234“), unter 10 mit einer. */
const formatKnowledge = (value: number): string => (value < 10 ? String(Math.floor(value * 10) / 10).replace('.', ',') : Math.floor(value).toLocaleString('de-DE'));

function describe(state: BrezelbachState, d: Discovery, queued: number): { trailing: string; meta: string; ready: boolean; done: boolean; label: string } {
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
      hint={`Du hast ${formatKnowledge(balance)} Wissen 📜. Jede Minute erspielter Backzeit bringt 1, jedes Siegel des Stadtrechts ${KNOWLEDGE_PER_SEAL}${research > 0 ? `, die Schreibstube im Kloster forscht ${formatKnowledge(research)} je Stunde mit` : ''}. Entdeckungen bleiben für immer, auch nach jedem Aufstieg.`}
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
      <div className="bzb-tree">
        {BRANCHES.map((branch) => {
          const list = DISCOVERIES.filter((d) => d.branch === branch.id).sort((a, b) => a.tier - b.tier);
          const done = list.filter((d) => discoveryStatus(state, d.id)?.level).length;
          return (
            <BranchColumn key={branch.id} branch={branch} list={list} done={done} state={state} queue={queue} pick={pick} />
          );
        })}
      </div>
      <p className="bzb-hidden">Wiederholbare Entdeckungen (∞) am Ende jedes Astes gehen bis Stufe {REPEAT_MAX}.</p>
    </KnsSection>
  );
}

function BranchColumn({ branch, list, done, state, queue, pick }: { branch: (typeof BRANCHES)[number]; list: Discovery[]; done: number; state: BrezelbachState; queue: string[]; pick: (id: string) => void }) {
  const ref = useRef<HTMLElement | null>(null);
  return (
    <section ref={ref} className="bzb-tree-branch" style={{ paddingLeft: TREE_GUTTER }} aria-label={`Ast ${branch.name}`}>
      <TreeLines branch={branch.id} state={state} containerRef={ref} />
      <h3 className="bzb-tree-title">{branch.name}</h3>
      <p className="bzb-hidden">
        {branch.text} {done} von {list.length} entdeckt.
      </p>
      <KnsList>
        {list.map((d) => {
          const info = describe(state, d, queue.indexOf(d.id) + 1);
          return (
            <KnsListItem
              key={d.id}
              focusId={`discovery:${d.id}`}
              leading={info.done ? '✅' : info.ready ? '📜' : '🔒'}
              title={`${d.name}${d.repeatable ? ' ∞' : ''}`}
              meta={`Ebene ${d.tier} · ${info.meta}`}
              trailing={info.done ? '✅' : <span className={info.ready ? 'bzb-price' : 'bzb-price bzb-price-short'}>{info.trailing}</span>}
              disabled={info.done}
              onActivate={() => pick(d.id)}
              label={info.label}
            />
          );
        })}
      </KnsList>
    </section>
  );
}

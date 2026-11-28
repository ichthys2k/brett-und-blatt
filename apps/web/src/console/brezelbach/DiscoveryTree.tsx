import { BRANCHES, DISCOVERIES, KNOWLEDGE_PER_SEAL, REPEAT_MAX, discover, discoveryStatus, knowledgeBalance, scriptoriumRate, type BrezelbachState, type Discovery } from '@brett-und-blatt/brezelbach';
import { KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';
import { updateBrezelbach } from '../../lib/brezelbachStore';

/** Wissen als Zahl ohne Nachkommastellen („1.234“), unter 10 mit einer. */
const formatKnowledge = (value: number): string => (value < 10 ? String(Math.floor(value * 10) / 10).replace('.', ',') : Math.floor(value).toLocaleString('de-DE'));

function describe(state: BrezelbachState, d: Discovery): { trailing: string; meta: string; ready: boolean; done: boolean; label: string } {
  const st = discoveryStatus(state, d.id)!;
  const stufe = d.repeatable && st.level > 0 ? ` · Stufe ${st.level}` : '';
  if (st.done) return { trailing: '✅', meta: d.text, ready: false, done: true, label: `${d.name}${stufe}: ${d.text} – ${d.repeatable ? 'höchste Stufe' : 'entdeckt'}` };
  const reasons: string[] = [];
  if (st.missingRequires.length > 0) reasons.push(`braucht zuerst: ${st.missingRequires.join(', ')}`);
  if (st.gate) reasons.push(`Tor: ${st.gate}`);
  if (reasons.length === 0 && st.short) reasons.push(`noch ${formatKnowledge(st.cost - knowledgeBalance(state))} Wissen`);
  const trailing = d.repeatable && st.level > 0 ? `Stufe ${st.level + 1} · ${formatKnowledge(st.cost)} 📜` : `${formatKnowledge(st.cost)} 📜`;
  return {
    trailing,
    meta: reasons.length > 0 ? `${d.text} · ${reasons.join(' · ')}` : d.text,
    ready: st.ready,
    done: false,
    label: `${d.name}${stufe}: ${d.text}. ${st.ready ? `Entdecken für ${formatKnowledge(st.cost)} Wissen.` : reasons.join('; ')}`,
  };
}

/**
 * Der Entdeckungsbaum (#941): drei Äste mit Ebenen, Voraussetzungen und Toren, bezahlt mit Wissen. Wer eine Entdeckung
 * anwählt, deren Voraussetzungen und Tor erfüllt sind und für die das Wissen reicht, macht sie.
 */
export function DiscoveryTree({ state, device }: { state: BrezelbachState; device: string }) {
  const balance = knowledgeBalance(state);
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
  return (
    <KnsSection
      title="Entdeckungen"
      hint={`Du hast ${formatKnowledge(balance)} Wissen 📜. Jede Minute erspielter Backzeit bringt 1, jedes Siegel des Stadtrechts ${KNOWLEDGE_PER_SEAL}${research > 0 ? `, die Schreibstube im Kloster forscht ${formatKnowledge(research)} je Stunde mit` : ''}. Entdeckungen bleiben für immer, auch nach jedem Aufstieg.`}
    >
      <div className="bzb-tree">
        {BRANCHES.map((branch) => {
          const list = DISCOVERIES.filter((d) => d.branch === branch.id).sort((a, b) => a.tier - b.tier);
          const done = list.filter((d) => discoveryStatus(state, d.id)?.level).length;
          return (
            <section key={branch.id} className="bzb-tree-branch" aria-label={`Ast ${branch.name}`}>
              <h3 className="bzb-tree-title">{branch.name}</h3>
              <p className="bzb-hidden">
                {branch.text} {done} von {list.length} entdeckt.
              </p>
              <KnsList>
                {list.map((d) => {
                  const info = describe(state, d);
                  return (
                    <KnsListItem
                      key={d.id}
                      focusId={`discovery:${d.id}`}
                      leading={info.done ? '✅' : info.ready ? '📜' : '🔒'}
                      title={`${d.name}${d.repeatable ? ' ∞' : ''}`}
                      meta={`Ebene ${d.tier} · ${info.meta}`}
                      trailing={info.done ? '✅' : <span className={info.ready ? 'bzb-price' : 'bzb-price bzb-price-short'}>{info.trailing}</span>}
                      disabled={info.done || !info.ready}
                      onActivate={() => make(d.id)}
                      label={info.label}
                    />
                  );
                })}
              </KnsList>
            </section>
          );
        })}
      </div>
      <p className="bzb-hidden">Wiederholbare Entdeckungen (∞) am Ende jedes Astes gehen bis Stufe {REPEAT_MAX}.</p>
    </KnsSection>
  );
}

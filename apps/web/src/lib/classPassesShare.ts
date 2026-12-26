import type { ClassView } from '@brett-und-blatt/online';
import { MAX_PASS_LEADS, PASSES_INFO, openProgress, sealProgress } from './classCrypto';
import { loadAllChildPasses, mergeChildPasses, saveChildPasses, sanitizeChildPasses } from './classPasses';
import { sameChildPasses } from './classPassesCore';
import { classAct, classData } from './classes';
import { ensureLeadKeys } from './classLearning';

/*
 * Klassenausweise mit der Mitleitung teilen (#743, Entwurf `docs/spiele/schule-und-klassen.md` Abschnitt 6): Die Ausweise einer Klasse
 * liegen als ein verschlüsselter Block in der Klasse, für jede Leitung mit Schlüssel eingepackt. Jede Leitung führt den Block beim
 * Öffnen der Klasse mit ihrer Liste zusammen und legt ihn neu ab, wenn sich etwas geändert hat oder jemand dazukam. Der Server sieht nie
 * Klartext; er prüft nur, dass der Block für genau die aktuellen Leitungen eingepackt ist.
 */

export type PassesSync =
  | { status: 'idle' | 'unchanged' | 'waiting' | 'blocked' }
  | { status: 'stored' }
  | { status: 'problem'; text: string };

const ATTEMPTS = 3;

/** Führt die Ausweise dieser Klasse mit dem Block der Klasse zusammen und legt ihn bei Bedarf neu ab. Nur für Leitungen. */
export async function syncClassPasses(code: string, startView: ClassView): Promise<PassesSync> {
  let view = startView;
  if (!view.lead || !view.me || !view.passes) return { status: 'idle' };
  const me = view.me;
  const keys = await ensureLeadKeys();
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    let info = view.passes!;
    if (info.blocked.includes(me)) return { status: 'blocked' };
    // Den eigenen öffentlichen Schlüssel hinterlegen, damit die anderen Leitungen den Block für mich einpacken können.
    if (!info.recipients.some((r) => r.id === me && r.key === keys.pub)) {
      const posted = await classAct(code, 'leadKey', { key: keys.pub });
      if (!posted.ok) return { status: 'problem', text: posted.error };
      view = posted.view;
      info = view.passes!;
    }
    const fetched = await classData<{ blob: string | null; v: number }>(code, 'passes');
    if (!fetched) return { status: 'problem', text: 'Die Ausweise der Klasse konnten nicht geholt werden.' };
    const local = loadAllChildPasses();
    const mine = local.filter((c) => c.classCode === code);
    let remote = [] as ReturnType<typeof loadAllChildPasses>;
    if (fetched.blob) {
      const opened = (await openProgress(fetched.blob, me, keys.priv, PASSES_INFO)) as { v?: number; passes?: unknown } | null;
      // Noch nicht eingepackt: Eine andere Leitung legt den Block beim nächsten Öffnen der Klasse für mich neu ab.
      if (!opened && info.missing.includes(me)) return { status: 'waiting' };
      if (!opened || opened.v !== 1) return { status: 'problem', text: 'Die Ausweise der Klasse lassen sich nicht öffnen. Sie bleiben unverändert.' };
      remote = sanitizeChildPasses(opened.passes).filter((c) => c.classCode === code);
    }
    const merged = mergeChildPasses(remote, mine);
    if (!sameChildPasses(merged, mine)) saveChildPasses(mergeChildPasses(local, merged));
    const upToDate = fetched.blob !== null && sameChildPasses(merged, remote) && info.missing.length === 0 && !info.stale;
    if (merged.length === 0 || upToDate) return { status: 'unchanged' };
    const blob = await sealProgress({ v: 1, passes: merged }, info.recipients, { info: PASSES_INFO, max: MAX_PASS_LEADS });
    const stored = await classAct(code, 'setPasses', { blob, base: fetched.v });
    if (stored.ok) return { status: 'stored' };
    // Eine andere Leitung war schneller: neu lesen und zusammenführen.
    if (stored.status === 409 && stored.view) {
      view = stored.view;
      continue;
    }
    return { status: 'problem', text: stored.error };
  }
  return { status: 'problem', text: 'Die Ausweise der Klasse ließen sich gerade nicht abgleichen. Später noch einmal versuchen.' };
}

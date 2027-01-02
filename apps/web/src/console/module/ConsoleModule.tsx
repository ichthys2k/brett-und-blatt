import { KnsActionRow, KnsBanner, KnsButton, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import type { Level } from '../../lib/faltAufgaben';
import { loadModuleProgress, moduleHash, moved, pathHash, PATH_MAX, readPath, saveModuleProgress, TITLE_MAX, type ModuleProgress } from '../../lib/lernModule';
import { ConsoleFrame } from '../ConsoleFrame';
import { CHAPTERS, LEARN_MODULES, MODULE_IDS, moduleById } from './registry';
import type { LearnModule } from './types';
import './module.css';

/*
 * `#/module`: alle Module und der Baukasten für einen Lernweg. `#/module/weg?m=a,b&t=…`: der Lernweg eines Kindes.
 * `#/module/<id>`: ein Modul, mit `?m=…` als Teil eines Lernwegs.
 */

const done = (module: LearnModule, progress: ModuleProgress) => (progress[module.id] ?? 0) >= module.goal;
const stand = (module: LearnModule, progress: ModuleProgress) => (done(module, progress) ? '✓ geschafft' : `${progress[module.id] ?? 0} von ${module.goal}`);

function Overview({ initial, initialTitle }: { initial: string[]; initialTitle: string }) {
  const [ids, setIds] = useState(initial);
  const [title, setTitle] = useState(initialTitle);
  const [copied, setCopied] = useState<boolean | null>(null);
  const progress = loadModuleProgress();
  const link = `${window.location.origin}${window.location.pathname}${pathHash(ids, title)}`;
  const change = (next: string[]) => {
    setIds(next);
    setCopied(null);
  };
  return (
    <KnsPage title="Lernmodule" subtitle="Einzeln üben oder zu einem Lernweg zusammenstellen.">
      <KnsSection title={`Dein Lernweg (${ids.length})`} hint="Mit ➕ unten aufnehmen, hier ordnen. Wer den Link öffnet, arbeitet die Module in dieser Reihenfolge ab.">
        <KnsTextRow label="Name" hint="optional, z. B. „Bis Freitag“" value={title} onChange={setTitle} maxLength={TITLE_MAX} />
        {ids.length === 0 ? (
          <KnsInfoRow label="Noch leer." value="" />
        ) : (
          <KnsList>
            {ids.map((id, i) => (
              <KnsListItem
                key={id}
                leading={`${i + 1}.`}
                title={moduleById(id)!.title}
                actions={
                  <>
                    <button type="button" className="kns-button kns-button-quiet" aria-label="Nach oben" disabled={i === 0} onClick={() => change(moved(ids, i, -1))}>
                      ↑
                    </button>
                    <button type="button" className="kns-button kns-button-quiet" aria-label="Nach unten" disabled={i === ids.length - 1} onClick={() => change(moved(ids, i, 1))}>
                      ↓
                    </button>
                    <button type="button" className="kns-button kns-button-quiet" aria-label="Entfernen" onClick={() => change(ids.filter((x) => x !== id))}>
                      ✕
                    </button>
                  </>
                }
              />
            ))}
          </KnsList>
        )}
        {ids.length > 0 && (
          <>
            <KnsActionRow label="Link für die Klasse kopieren" hint={copied === false ? link : 'Der Link enthält die Reihenfolge, keine Namen.'} action={copied ? '✓ kopiert' : '📋 Kopieren'} onAction={() => void (navigator.clipboard?.writeText(link).then(() => setCopied(true), () => setCopied(false)) ?? setCopied(false))} />
            <KnsLinkRow label="Lernweg ansehen" href={pathHash(ids, title)} />
          </>
        )}
      </KnsSection>
      {CHAPTERS.map((chapter) => {
        const modules = LEARN_MODULES.filter((m) => m.chapter === chapter);
        if (modules.length === 0) return null;
        return (
          <KnsSection key={chapter} title={chapter}>
            <KnsList>
              {modules.map((m) => (
                <KnsListItem
                  key={m.id}
                  title={m.title}
                  meta={`${m.text} · ${stand(m, progress)}`}
                  onActivate={() => (window.location.hash = moduleHash(m.id))}
                  actions={
                    <button type="button" className="kns-button kns-button-quiet" aria-label={`${m.title} in den Lernweg aufnehmen`} disabled={ids.includes(m.id) || ids.length >= PATH_MAX} onClick={() => change([...ids, m.id])}>
                      {ids.includes(m.id) ? '✓' : '➕'}
                    </button>
                  }
                />
              ))}
            </KnsList>
          </KnsSection>
        );
      })}
    </KnsPage>
  );
}

function PathPage({ ids, title }: { ids: string[]; title: string }) {
  const [progress, setProgress] = useState(loadModuleProgress);
  const finished = ids.filter((id) => done(moduleById(id)!, progress)).length;
  const next = ids.find((id) => !done(moduleById(id)!, progress));
  const reset = () => {
    const rest = Object.fromEntries(Object.entries(progress).filter(([id]) => !ids.includes(id)));
    saveModuleProgress(rest);
    setProgress(rest);
  };
  if (ids.length === 0)
    return (
      <KnsPage title="Lernweg">
        <KnsBanner>Dieser Link enthält keine bekannten Module.</KnsBanner>
        <KnsLinkRow label="Zu den Modulen" href="#/module" />
      </KnsPage>
    );
  return (
    <KnsPage title={title || 'Lernweg'} subtitle={`${finished} von ${ids.length} geschafft. Dein Stand bleibt auf diesem Gerät.`}>
      {next ? <KnsButton variant="primary" onClick={() => (window.location.hash = moduleHash(next, ids, title))}>{finished === 0 ? 'Los geht’s' : 'Weitermachen'}</KnsButton> : <KnsBanner tone="success">Alles geschafft!</KnsBanner>}
      <KnsList>
        {ids.map((id, i) => {
          const m = moduleById(id)!;
          return <KnsListItem key={id} leading={`${i + 1}.`} title={m.title} meta={`${m.text} · ${stand(m, progress)}`} onActivate={() => (window.location.hash = moduleHash(id, ids, title))} />;
        })}
      </KnsList>
      <KnsActionRow label="Stand dieses Lernwegs leeren" hint="Für die nächste Person am selben Gerät." action="Leeren" onAction={reset} />
      <KnsLinkRow label="Lernweg ändern" href={`#/module?${pathHash(ids, title).split('?')[1]}`} />
    </KnsPage>
  );
}

function ModulePage({ module, ids, title }: { module: LearnModule; ids: string[]; title: string }) {
  const [level, setLevel] = useState<Level>('leicht');
  const [progress, setProgress] = useState(loadModuleProgress);
  const solved = () => {
    const latest = loadModuleProgress();
    const next = { ...latest, [module.id]: (latest[module.id] ?? 0) + 1 };
    saveModuleProgress(next);
    setProgress(next);
  };
  const index = ids.indexOf(module.id);
  const following = index >= 0 ? ids[index + 1] : undefined;
  return (
    <KnsPage title={module.title} subtitle={index >= 0 ? `${title || 'Lernweg'}: Schritt ${index + 1} von ${ids.length}` : module.text}>
      <div className="kns-mod-bar">
        <KnsButton onClick={() => (window.location.hash = index >= 0 ? pathHash(ids, title) : '#/module')}>‹ {index >= 0 ? 'Lernweg' : 'Module'}</KnsButton>
        <p className="kns-mod-count" role="status">
          {stand(module, progress)}
        </p>
        {done(module, progress) && following && (
          <KnsButton variant="primary" onClick={() => (window.location.hash = moduleHash(following, ids, title))}>
            Weiter ›
          </KnsButton>
        )}
      </div>
      {module.intro}
      <div className="kns-mod-bar" role="group" aria-label="Weg">
        {(['leicht', 'schwer'] as const).map((l) => (
          <KnsButton key={l} variant={l === level ? 'primary' : 'secondary'} aria-pressed={l === level} onClick={() => setLevel(l)}>
            {l === 'leicht' ? 'Leichter Weg' : 'Schwerer Weg'}
          </KnsButton>
        ))}
      </div>
      <div key={`${module.id}:${level}`} className="kns-mod-task">{module.render(level, solved)}</div>
    </KnsPage>
  );
}

export function ConsoleModule({ id, list, title = '' }: { id?: string; list?: string; title?: string }) {
  const ids = readPath(list, MODULE_IDS);
  const module = id ? moduleById(id) : undefined;
  return <ConsoleFrame tab="learn">{module ? <ModulePage key={module.id} module={module} ids={ids} title={title} /> : id === 'weg' ? <PathPage ids={ids} title={title} /> : <Overview initial={ids} initialTitle={title} />}</ConsoleFrame>;
}

import { useEffect, useState, useSyncExternalStore } from 'react';
import { KnsButton } from './KnsButton';
import { KnsConfirm } from './KnsConfirm';
import { KnsDialog } from './KnsDialog';

/*
 * Rückfragen ohne Browser-Fenster (#653, U15): `askConfirm`, `askAlert` und `askText` ersetzen `window.confirm`,
 * `window.alert` und `window.prompt`. Ist ein `KnsAskHost` eingehängt (in der Konsole), erscheint ein `KnsDialog`;
 * sonst (klassische Oberfläche, Tests) fällt der Helfer auf das Fenster des Browsers zurück. Mehrere Fragen warten
 * in einer Schlange und kommen nacheinander.
 */

export interface AskOptions {
  /** Die Frage bzw. Meldung. */
  title: string;
  /** Ein Satz zu den Folgen (optional). */
  text?: string;
  /** Text des bestätigenden Knopfs – eine Handlung („Löschen“), Standard „Weiter“. */
  action?: string;
  /** Text des abbrechenden Knopfs, Standard „Abbrechen“ (Esc und Schließen zählen ebenfalls als Abbruch). */
  cancel?: string;
  /** Rot hervorgehobene Aktion (Löschen, Entfernen). */
  danger?: boolean;
  /** Verdeckte Eingabe (Passwortfeld) für Schlüssel; nur bei `askText`. */
  secret?: boolean;
}

type Request =
  | { id: number; kind: 'confirm'; options: AskOptions; resolve: (value: boolean) => void }
  | { id: number; kind: 'alert'; options: AskOptions; resolve: () => void }
  | { id: number; kind: 'text'; options: AskOptions; initial: string; resolve: (value: string | null) => void };

let queue: Request[] = [];
let nextId = 1;
let hosts = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function enqueue(request: Request) {
  queue = [...queue, request];
  emit();
}

function finish(id: number) {
  queue = queue.filter((entry) => entry.id !== id);
  emit();
}

const normalize = (input: string | AskOptions): AskOptions => (typeof input === 'string' ? { title: input } : input);
const plain = (options: AskOptions) => (options.text ? `${options.title}\n\n${options.text}` : options.title);

/** Fragt nach; `true`, wenn bestätigt. */
export function askConfirm(input: string | AskOptions): Promise<boolean> {
  const options = normalize(input);
  if (hosts === 0) return Promise.resolve(typeof window !== 'undefined' && window.confirm(plain(options)));
  return new Promise((resolve) => enqueue({ id: nextId++, kind: 'confirm', options, resolve }));
}

/** Zeigt eine Meldung mit „OK“. */
export function askAlert(input: string | AskOptions): Promise<void> {
  const options = normalize(input);
  if (hosts === 0) {
    if (typeof window !== 'undefined') window.alert(plain(options));
    return Promise.resolve();
  }
  return new Promise((resolve) => enqueue({ id: nextId++, kind: 'alert', options, resolve }));
}

/** Fragt einen Text ab; `null` bei Abbruch. */
export function askText(input: string | AskOptions, initial = ''): Promise<string | null> {
  const options = normalize(input);
  if (hosts === 0) return Promise.resolve(typeof window !== 'undefined' ? window.prompt(plain(options), initial) : null);
  return new Promise((resolve) => enqueue({ id: nextId++, kind: 'text', options, initial, resolve }));
}

/** Für Komponenten: dieselben Helfer als Hook (#653). */
export function useConfirm() {
  return { confirm: askConfirm, alert: askAlert, text: askText };
}

function TextAsk({ request }: { request: Extract<Request, { kind: 'text' }> }) {
  const [value, setValue] = useState(request.initial);
  const done = (result: string | null) => {
    finish(request.id);
    request.resolve(result);
  };
  return (
    <KnsDialog
      title={request.options.title}
      size="s"
      onClose={() => done(null)}
      actions={
        <>
          <KnsButton onClick={() => done(null)}>{request.options.cancel ?? 'Abbrechen'}</KnsButton>
          <KnsButton variant="primary" onClick={() => done(value)}>
            {request.options.action ?? 'Übernehmen'}
          </KnsButton>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          done(value);
        }}
      >
        {request.options.text && <p>{request.options.text}</p>}
        <input className="kns-input" data-bub-autofocus="" type={request.options.secret ? 'password' : 'text'} autoComplete="off" aria-label={request.options.title} value={value} onChange={(event) => setValue(event.target.value)} />
      </form>
    </KnsDialog>
  );
}

/** Zeigt die vorderste Rückfrage der Schlange. Einmal in der Konsole einhängen. */
export function KnsAskHost() {
  const current = useSyncExternalStore(subscribe, () => queue[0] ?? null, () => null);
  useEffect(() => {
    hosts += 1;
    return () => {
      hosts -= 1;
      // Ohne Fenster offen gebliebene Fragen gelten als abgebrochen.
      if (hosts === 0) {
        const open = queue;
        queue = [];
        for (const entry of open) {
          if (entry.kind === 'confirm') entry.resolve(false);
          else if (entry.kind === 'text') entry.resolve(null);
          else entry.resolve();
        }
        emit();
      }
    };
  }, []);
  if (!current) return null;
  // Rückfragen liegen über allem, auch über Vollbild-Fenstern wie dem SNES-Ei.
  return <div className="kns-ask">{renderAsk(current)}</div>;
}

function renderAsk(current: Request) {
  if (current.kind === 'text') return <TextAsk key={current.id} request={current} />;
  if (current.kind === 'alert') {
    const close = () => {
      finish(current.id);
      current.resolve();
    };
    return (
      <KnsDialog
        key={current.id}
        title={current.options.title}
        size="s"
        onClose={close}
        actions={
          <KnsButton variant="primary" data-bub-autofocus="" onClick={close}>
            {current.options.action ?? 'OK'}
          </KnsButton>
        }
      >
        {current.options.text && <p>{current.options.text}</p>}
      </KnsDialog>
    );
  }
  const answer = (value: boolean) => {
    finish(current.id);
    current.resolve(value);
  };
  return (
    <KnsConfirm
      key={current.id}
      title={current.options.title}
      text={current.options.text}
      action={current.options.action ?? 'Weiter'}
      danger={current.options.danger}
      cancel={current.options.cancel}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  );
}

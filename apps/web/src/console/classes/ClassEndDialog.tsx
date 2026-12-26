import { KnsButton, KnsDialog, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { deleteChildPasses, findChildPass } from '../../lib/classPassDelete';
import { loadChildPasses } from '../../lib/classPasses';
import type { ChildPass } from '../../lib/classPassesCore';

export type ClassEndRequest = { kind: 'remove'; member: { id: string; name: string; avatar: string } } | { kind: 'dissolve' };

/**
 * Rückfrage beim Entfernen eines Kindes und beim Auflösen einer Klasse. Liegen auf diesem Gerät Klassenausweise dazu, lassen sie sich
 * gleich mit löschen (vorausgewählt). `run` führt das Entfernen bzw. Auflösen aus; erst wenn das klappt, werden Ausweise gelöscht.
 */
export function ClassEndDialog({ code, request, run, onClose }: { code: string; request: ClassEndRequest; run: () => Promise<boolean>; onClose: (done: boolean) => void }) {
  const [children, setChildren] = useState<ChildPass[] | null>(() => (request.kind === 'dissolve' ? loadChildPasses().filter((c) => c.classCode === code) : null));
  const [unsure, setUnsure] = useState(false);
  const [withPasses, setWithPasses] = useState(true);
  const [progress, setProgress] = useState<string | null>(null);
  const [failed, setFailed] = useState<ChildPass[] | null>(null);

  useEffect(() => {
    if (request.kind !== 'remove') return;
    let alive = true;
    void findChildPass(code, request.member).then((found) => {
      if (!alive) return;
      setChildren(found.child ? [found.child] : []);
      setUnsure(found.unsure);
    });
    return () => {
      alive = false;
    };
  }, [code, request]);

  const remove = async (list: ChildPass[]) => {
    const rest = await deleteChildPasses(list, (done, total) => setProgress(`Lösche Ausweise … ${done} von ${total}`));
    setProgress(null);
    if (rest.length > 0) setFailed(rest);
    else onClose(true);
  };

  const confirm = async () => {
    setProgress('Moment …');
    if (!(await run())) return onClose(false);
    if (withPasses && children && children.length > 0) await remove(children);
    else onClose(true);
  };

  const dissolve = request.kind === 'dissolve';
  const title = dissolve ? 'Klasse auflösen?' : `${request.member.name} entfernen?`;
  const count = children?.length ?? 0;

  if (failed)
    return (
      <KnsDialog
        title="Nicht alle Ausweise gelöscht"
        size="s"
        onClose={() => onClose(true)}
        actions={
          <>
            <KnsButton data-bub-autofocus="" disabled={progress !== null} onClick={() => onClose(true)}>
              Schließen
            </KnsButton>
            <KnsButton
              variant="primary"
              disabled={progress !== null}
              onClick={() => {
                setProgress('Moment …');
                void remove(failed);
              }}
            >
              Noch einmal versuchen
            </KnsButton>
          </>
        }
      >
        <p role="status">{progress ?? `${dissolve ? 'Die Klasse ist aufgelöst.' : 'Das Kind ist aus der Klasse entfernt.'} Noch nicht gelöscht: ${failed.map((c) => c.name).join(', ')}. Diese Ausweise bleiben in deinem Pass gespeichert.`}</p>
      </KnsDialog>
    );

  return (
    <KnsDialog
      title={title}
      size="s"
      onClose={() => progress === null && onClose(false)}
      actions={
        <>
          <KnsButton data-bub-autofocus="" disabled={progress !== null} onClick={() => onClose(false)}>
            Abbrechen
          </KnsButton>
          <KnsButton variant="danger" disabled={progress !== null || children === null} onClick={() => void confirm()}>
            {dissolve ? 'Auflösen' : 'Entfernen'}
          </KnsButton>
        </>
      }
    >
      <p>{dissolve ? 'Die Klasse wird gelöscht, alle Mitglieder verlieren sie. Das lässt sich nicht rückgängig machen.' : 'Das Mitglied verliert die Klasse und kann nur mit dem Code wieder beitreten.'}</p>
      {unsure && <p>Ob auf diesem Gerät ein Klassenausweis dazu liegt, ließ sich gerade nicht prüfen.</p>}
      {count > 0 && (
        <>
          <KnsToggleRow
            label={count === 1 ? `Ausweis von ${children![0]!.name} mit löschen` : `${count} Klassenausweise mit löschen`}
            hint={count === 1 ? 'Karte und Anmeldung gelten dann nicht mehr.' : 'Karten und Anmeldungen gelten dann nicht mehr.'}
            checked={withPasses}
            disabled={progress !== null}
            onChange={setWithPasses}
          />
          {withPasses && <p role="alert">Achtung: Der Lernfortschritt und alles andere, was in {count === 1 ? 'diesem Ausweis' : 'diesen Ausweisen'} gespeichert ist, geht verloren. Das lässt sich nicht zurückholen.</p>}
        </>
      )}
      {progress && <p role="status">{progress}</p>}
    </KnsDialog>
  );
}

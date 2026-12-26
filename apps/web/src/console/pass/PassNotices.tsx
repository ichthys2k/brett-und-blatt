import { askConfirm, KnsBanner, KnsButton } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { runDeletion, useDeletion } from '../../lib/passDelete';
import { takePassDeleted } from '../../lib/passDeletedFlag';
import { passBook } from '../../lib/passes';
import { removePassCompletely } from '../../lib/passRemove';
import { currentPassInfo, usePassDeletedElsewhere } from '../../lib/playerPass';
import { navigate, paths } from '../../lib/router';

/* Meldungen zum Löschen des Passes (#2574): anderswo gelöscht (nie still entfernen) und eine angefangene Löschung. */

export function PassDeletedNotice() {
  const deleted = usePassDeletedElsewhere();
  const [closed, setClosed] = useState(false);
  if (!deleted || closed) return null;
  return (
    <KnsBanner
      tone="warning"
      title="Dieser Pass wurde gelöscht"
      onClose={() => setClosed(true)}
      action={
        <KnsButton
          variant="primary"
          onClick={() =>
            void askConfirm({
              title: 'Von diesem Gerät entfernen?',
              text: 'Alles, was zu diesem Pass auf diesem Gerät liegt, wird gelöscht. Vorher kannst du es unter „Ich → Pass“ herunterladen.',
              action: 'Entfernen',
              danger: true,
            }).then(async (ok) => {
              const id = ok ? passBook.touch(currentPassInfo()) : null;
              if (id) await removePassCompletely(id);
            })
          }
        >
          Entfernen
        </KnsButton>
      }
    >
      <p>Er wurde auf einem anderen Gerät überall gelöscht. Auf diesem Gerät liegen seine Daten noch; gesichert wird nichts mehr.</p>
    </KnsBanner>
  );
}

/** Einmal nach dem Neuladen: Das Löschen hat geklappt. */
export function PassGoneNotice() {
  const [notes, setNotes] = useState(takePassDeleted);
  if (!notes) return null;
  return (
    <KnsBanner tone="success" title="Dein Pass wurde gelöscht." onClose={() => setNotes(null)}>
      <p>Auf anderen Geräten, bei Freunden und in Kopien, die andere schon haben, kann noch etwas davon liegen.</p>
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </KnsBanner>
  );
}

/** Setzt eine unterbrochene Löschung beim Start und bei neuem Netz fort und weist auf sie hin. */
export function PassDeletionNotice({ quiet = false }: { /** Auf der Pass-Seite steht der Stand schon dort; dann nur weiterarbeiten. */ quiet?: boolean }) {
  const { pending, running } = useDeletion();
  useEffect(() => {
    const resume = () => {
      if (pending && navigator.onLine) void runDeletion();
    };
    resume();
    window.addEventListener('online', resume);
    return () => window.removeEventListener('online', resume);
    // Nur beim Start und bei neuem Netz, nicht nach jedem gescheiterten Versuch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (quiet || !pending || running) return null;
  return (
    <KnsBanner tone="warning" action={<KnsButton onClick={() => navigate(paths.pass)}>Ansehen</KnsButton>}>
      <p>Das Löschen deines Passes ist noch nicht fertig.</p>
    </KnsBanner>
  );
}

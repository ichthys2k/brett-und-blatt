import { createContext, useContext } from 'react';

/**
 * An öffentlichen Tischen gibt es nur mitgelieferte Inhalte (`docs/jugendschutz.md`). Die Lobby meldet hier, dass die Auswahl eigener
 * Pakete und eigenen Lernstoffs entfällt; am eigenen Gerät und an privaten Tischen gilt der Standard `false`.
 */
export const OwnContentLockContext = createContext(false);

export const useOwnContentLocked = (): boolean => useContext(OwnContentLockContext);

/** Steht über der Stoffauswahl an öffentlichen Tischen: Dort gibt es nur die mitgelieferten Themen. */
export function OfficialOnlyNote() {
  return <p className="text-sm text-muted">An diesem Tisch gibt es nur die mitgelieferten Themen. Eigene Stapel und Anki-Pakete gehen nur an privaten Tischen, weil hier auch Fremde mitspielen.</p>;
}

/** Steht statt der Auswahl, wenn sie an diesem Tisch entfällt. */
export function OwnContentNote({ title }: { title: string }) {
  return (
    <p className="rounded-xl border border-line p-3 text-sm text-muted">
      <strong>{title}:</strong> nur an privaten Tischen. Öffentliche Tische spielen mit den mitgelieferten Inhalten.
    </p>
  );
}

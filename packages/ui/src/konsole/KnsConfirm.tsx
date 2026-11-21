import type { ReactNode } from 'react';
import { KnsButton } from './KnsButton';
import { KnsDialog } from './KnsDialog';

export interface KnsConfirmProps {
  /** Die Frage, z. B. „Turnier starten?“. */
  title: ReactNode;
  /** Ein Satz zu den Folgen (optional). */
  text?: ReactNode;
  /** Text des bestätigenden Knopfs – eine Handlung („Starten“), nicht „Ja“. */
  action: ReactNode;
  danger?: boolean;
  /** Text des Abbrechen-Knopfs (Standard „Abbrechen“). */
  cancel?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Rückfrage der Konsole (#646, Styleguide Abschnitt 13): ersetzt `window.confirm`. Der Fokus beginnt auf der
 * ungefährlichen Antwort; B und ✕ brechen ab.
 */
export function KnsConfirm({ title, text, action, danger = false, cancel = 'Abbrechen', onConfirm, onCancel }: KnsConfirmProps) {
  return (
    <KnsDialog
      title={title}
      size="s"
      onClose={onCancel}
      actions={
        <>
          <KnsButton data-bub-autofocus="" onClick={onCancel}>
            {cancel}
          </KnsButton>
          <KnsButton variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {action}
          </KnsButton>
        </>
      }
    >
      {text && <p>{text}</p>}
    </KnsDialog>
  );
}

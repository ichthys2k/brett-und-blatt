import type { QuietTable } from '../types';

/**
 * Zusätzliche Zeilen im Menü des ruhigen Tischs (#1069): Kakao beim Wirt (F3), Raum wählen und Stand des Geheimnisses
 * (F6). Für `QuietStage` und den eigenen Poker-Tisch; die Klassen kommen vom jeweiligen Tisch.
 */
export function QuietExtras({ table, rowClass, segClass, noteClass }: { table: QuietTable; rowClass: string; segClass: string; noteClass: string }) {
  return (
    <>
      {table.cocoa && (
        <div className={rowClass}>
          <span>
            Kakao beim Wirt
            <small className={noteClass}>{table.cocoa.served ? 'Steht auf dem Tisch: Die Figuren plaudern mehr und zeigen öfter ihre Marotten.' : `Macht die Figuren gesprächiger · ${table.cocoa.cost} 🥨 (du hast ${table.cocoa.balance})`}</small>
          </span>
          <button type="button" className="bub-game-button" disabled={table.cocoa.served || table.cocoa.balance < table.cocoa.cost} onClick={() => table.cocoa?.order()}>
            {table.cocoa.served ? '☕ Serviert' : '☕ Bestellen'}
          </button>
        </div>
      )}
      {table.room && (
        <div className={rowClass}>
          <span>
            Raum
            {table.room.rooms.some((r) => !r.unlocked) && <small className={noteClass}>Weitere Räume öffnet das Geheimnis des Gastgebers.</small>}
          </span>
          <span className={segClass}>
            {table.room.rooms
              .filter((r) => r.unlocked)
              .map((r) => (
                <button key={r.id} type="button" className="bub-game-button" aria-pressed={table.room?.id === r.id} onClick={() => table.room?.choose(r.id)}>
                  {r.name}
                </button>
              ))}
          </span>
        </div>
      )}
      {table.secret && (
        <div className={rowClass}>
          <span>
            Geheimnis des Gastgebers
            <small className={noteClass}>
              {table.secret.nextIn === null
                ? 'Gelüftet. Ihr wisst, wer die Chips zählt.'
                : `${table.secret.steps} von ${table.secret.total} Hinweisen · noch ${table.secret.nextIn} ${table.secret.nextIn === 1 ? 'gewonnener Abend' : 'gewonnene Abende'} bis zum nächsten`}
            </small>
          </span>
          <span aria-hidden="true">{'🕯️'.repeat(table.secret.steps) || '·'}</span>
        </div>
      )}
    </>
  );
}

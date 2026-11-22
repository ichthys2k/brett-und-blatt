import { addDeck, changeNotetypeMany, deckFamilyIds, deckTree, defaultFieldMap, findDuplicates, moveDeck, moveNotes, notesWithoutCards, removeDeck, removeNote, renameDeck, searchNotes, stripHtmlKeepMedia, tagNotes, type AnkiCollection, type AnkiNote } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsButton, KnsChoiceRow, KnsConfirm, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { OWN, useMediaResolver, useSource } from '../../lib/collectionSource';
import { paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleNoteEditor, ConsoleNotetypeEditor } from './ConsoleNoteEditors';
import { ConsoleLoading } from '../ConsoleState';

const PAGE = 50;
type Mode = 'list' | 'note' | 'types' | 'decks' | 'clean';

const plain = (html: string, max = 70): string => {
  const t = stripHtmlKeepMedia(html.replace(/<img\b[^>]*>/gi, ' 🖼 ').replace(/\[sound:[^\]]*\]|<audio\b[^>]*>(?:<\/audio>)?/gi, ' 🔊 ')).replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/**
 * Sammlung in der Konsole (#650, U12b), Muster „Liste mit Aktion“: Suche, Stapel als Auswahl, Notizen als `KnsList`
 * (A bearbeitet), Auswählen für Sammelaktionen; Stapel, Notiztypen und Aufräumen als eigene Ansichten. Nachbau von
 * `screens/Collection.tsx`; Daten über `useSource` wie dort.
 */
export function ConsoleCollection({ source }: { source: string }) {
  const src = useSource(source);
  const media = useMediaResolver(src.media);
  const [mode, setMode] = useState<Mode>('list');
  const [query, setQuery] = useState('');
  const [deckId, setDeckId] = useState<number | 'all'>('all');
  const [selected, setSelected] = useState<AnkiNote | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const col = src.collection;
  const tree = useMemo(() => deckTree(col, { withParents: true }), [col]);
  const addTree = useMemo(() => deckTree(col), [col]);
  const notes = useMemo(() => {
    const found = searchNotes(col, query);
    if (deckId === 'all') return found;
    const ids = deckFamilyIds(col, deckId);
    return ids ? found.filter((n) => ids.has(n.did)) : found;
  }, [col, query, deckId]);
  const title = src.name || 'Sammlung';
  const page = (content: React.ReactNode) => (
    <ConsoleFrame tab="library">
      <KnsPage title={`✏️ ${title}`} subtitle={source === OWN ? 'Notizen, Stapel und Notiztypen bearbeiten.' : 'Importiertes Anki-Paket bearbeiten.'}>
        {content}
      </KnsPage>
    </ConsoleFrame>
  );
  if (src.status === 'loading') return page(<ConsoleLoading />);
  if (src.status === 'missing') return page(<KnsEmpty icon="📦" title="Dieses Paket gibt es auf diesem Gerät nicht (mehr)." action={<KnsLinkRow label="Meine Pakete" href={paths.library} />} />);
  if (mode === 'note')
    return page(
      <ConsoleNoteEditor
        key={selected?.id ?? 'neu'}
        collection={col}
        note={selected}
        defaultDeckId={deckId === 'all' || deckId < 0 ? (addTree.find((d) => d.id !== 1)?.id ?? 1) : deckId}
        media={media}
        onAddMedia={src.addMedia}
        onSave={src.update}
        onClose={() => {
          setMode('list');
          setSelected(null);
        }}
      />,
    );
  if (mode === 'types') return page(<ConsoleNotetypeEditor collection={col} media={media} onChange={src.update} onClose={() => setMode('list')} />);
  if (mode === 'decks') return page(<DeckManager collection={col} onChange={src.update} onClose={() => setMode('list')} />);
  if (mode === 'clean') return page(<Cleanup collection={col} onChange={src.update} onClose={() => setMode('list')} />);
  const toggle = (id: number) =>
    setPicked((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return page(
    <>
      <div className="kns-tournament-actions">
        <KnsButton
          variant="primary"
          size="l"
          data-kns-autofocus=""
          onClick={() => {
            setSelected(null);
            setMode('note');
          }}
        >
          ➕ Notiz
        </KnsButton>
        <KnsButton onClick={() => setMode('decks')}>🗂️ Stapel</KnsButton>
        <KnsButton onClick={() => setMode('types')}>🧩 Notiztypen</KnsButton>
        <KnsButton onClick={() => setMode('clean')}>🧹 Aufräumen</KnsButton>
      </div>
      <KnsSection>
        <KnsTextRow label="Suchen" type="search" placeholder={'Wort, "Satz", tag:nomen, deck:Latein, -nicht'} value={query} onChange={(value) => (setQuery(value), setLimit(PAGE))} />
        <KnsChoiceRow
          label="Stapel"
          mode="dialog"
          value={String(deckId)}
          onChange={(value) => (setDeckId(value === 'all' ? 'all' : Number(value)), setLimit(PAGE))}
          choices={[{ value: 'all', label: `Alle (${col.notes.length})` }, ...tree.map((d) => ({ value: String(d.id), label: `${'– '.repeat(d.depth)}${d.label} (${d.total})` }))]}
        />
        <KnsToggleRow
          label="Auswählen"
          hint="Mehrere Notizen verschieben, taggen, umwandeln oder löschen"
          checked={picking}
          onChange={(on) => {
            setPicking(on);
            if (!on) setPicked(new Set());
          }}
        />
        {picking && notes.length > 0 && <KnsToggleRow label={`Alle ${notes.length} gezeigten auswählen`} checked={notes.every((n) => picked.has(n.id))} onChange={(on) => setPicked(on ? new Set(notes.map((n) => n.id)) : new Set())} />}
      </KnsSection>
      {picked.size > 0 && <BulkSection collection={col} ids={[...picked]} onChange={src.update} onClear={() => setPicked(new Set())} />}
      <KnsSection title={`${notes.length} ${notes.length === 1 ? 'Notiz' : 'Notizen'}${query ? ' gefunden' : ''}`}>
        {notes.length === 0 ? (
          <KnsEmpty icon="📝" title={col.notes.length === 0 ? 'Noch keine Notizen.' : 'Nichts gefunden.'} text={col.notes.length === 0 ? 'Lege mit „➕ Notiz“ die erste an.' : undefined} />
        ) : (
          <div className="kns-tournament-list">
            <KnsList aria-label="Notizen">
              {notes.slice(0, limit).map((n) => (
                <KnsListItem
                  key={n.id}
                  className={picked.has(n.id) ? 'kns-match-mine' : undefined}
                  leading={picking ? (picked.has(n.id) ? '☑' : '☐') : undefined}
                  title={plain(n.fields[0] ?? '') || '(leer)'}
                  meta={[plain(n.fields.slice(1).join(' · ')), col.notetypes.find((t) => t.id === n.mid)?.name].filter(Boolean).join(' · ')}
                  label={picking ? `„${plain(n.fields[0] ?? '', 30) || 'leer'}“ ${picked.has(n.id) ? 'abwählen' : 'auswählen'}` : undefined}
                  onActivate={
                    picking
                      ? () => toggle(n.id)
                      : () => {
                          setSelected(n);
                          setMode('note');
                        }
                  }
                />
              ))}
            </KnsList>
          </div>
        )}
        {notes.length > limit && <KnsActionRow label={`Mehr anzeigen (${notes.length - limit} weitere)`} action="⬇" onAction={() => setLimit(limit + PAGE)} />}
      </KnsSection>
    </>,
  );
}

/** Sammelaktionen für ausgewählte Notizen: Stapel, Tags, Notiztyp, Löschen (mit Rückfrage). */
function BulkSection({ collection, ids, onChange, onClear }: { collection: AnkiCollection; ids: number[]; onChange: (c: AnkiCollection) => void; onClear: () => void }) {
  const tree = deckTree(collection);
  const [tag, setTag] = useState('');
  const [confirm, setConfirm] = useState<null | 'delete' | { to: number }>(null);
  const chosen = collection.notes.filter((n) => ids.includes(n.id));
  const types = new Set(chosen.map((n) => n.mid));
  const from = types.size === 1 ? collection.notetypes.find((t) => t.id === [...types][0]) : undefined;
  const to = confirm && typeof confirm === 'object' ? collection.notetypes.find((t) => t.id === confirm.to) : undefined;
  return (
    <KnsSection title={`${ids.length} ${ids.length === 1 ? 'Notiz' : 'Notizen'} ausgewählt`}>
      <KnsChoiceRow label="In Stapel verschieben" mode="dialog" value="" onChange={(value) => value && onChange(moveNotes(collection, ids, Number(value)))} choices={[{ value: '', label: 'Stapel wählen …' }, ...tree.map((d) => ({ value: String(d.id), label: `${'– '.repeat(d.depth)}${d.label}` }))]} />
      <KnsChoiceRow
        label="Notiztyp wechseln"
        hint={from ? undefined : 'Nur bei gleichem Typ'}
        mode="dialog"
        disabled={!from}
        value=""
        onChange={(value) => value && setConfirm({ to: Number(value) })}
        choices={[{ value: '', label: 'Notiztyp wählen …' }, ...collection.notetypes.filter((t) => t.id !== from?.id).map((t) => ({ value: String(t.id), label: t.name }))]}
      />
      <KnsTextRow label="Tag" value={tag} onChange={setTag} />
      <KnsActionRow label="Tag hinzufügen" action="➕" disabled={!tag.trim()} onAction={() => (onChange(tagNotes(collection, ids, tag.split(/\s+/))), setTag(''))} />
      <KnsActionRow label="Tag entfernen" action="➖" disabled={!tag.trim()} onAction={() => (onChange(tagNotes(collection, ids, [], tag.split(/\s+/))), setTag(''))} />
      <KnsActionRow label="Auswahl aufheben" action="✕" onAction={onClear} />
      <KnsActionRow label="🗑️ Löschen" action="Löschen" variant="danger" onAction={() => setConfirm('delete')} />
      {confirm === 'delete' && (
        <KnsConfirm
          title={`${ids.length} Notizen mit allen ihren Karten löschen?`}
          action="Löschen"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            onChange(ids.reduce((c, id) => removeNote(c, id), collection));
            setConfirm(null);
            onClear();
          }}
        />
      )}
      {to && from && (
        <KnsConfirm
          title={`Notiztyp zu „${to.name}“ wechseln?`}
          text={`${ids.length} Notizen: Felder gleichen Namens bleiben, sonst gilt die Reihenfolge; Felder ohne Gegenstück gehen verloren.`}
          action="Wechseln"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            onChange(changeNotetypeMany(collection, ids, to.id, defaultFieldMap(from, to)));
            setConfirm(null);
          }}
        />
      )}
    </KnsSection>
  );
}

/** Stapel: umbenennen, verschieben, löschen (mit Rückfrage), neu anlegen. */
function DeckManager({ collection, onChange, onClose }: { collection: AnkiCollection; onChange: (c: AnkiCollection) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [rename, setRename] = useState('');
  const [removing, setRemoving] = useState<number | null>(null);
  const tree = deckTree(collection);
  const deck = tree.find((d) => d.id === editing);
  const gone = tree.find((d) => d.id === removing);
  return (
    <>
      <KnsSection title="🗂️ Stapel" hint="Unterstapel schreibst du mit zwei Doppelpunkten: Latein::Nomen. A öffnet einen Stapel zum Umbenennen, Verschieben und Löschen.">
        <div className="kns-tournament-list">
          <KnsList>
            {tree.map((d) => (
              <KnsListItem
                key={d.id}
                title={`${'– '.repeat(d.depth)}${d.label}`}
                trailing={String(d.total)}
                onActivate={
                  d.id === 1
                    ? undefined
                    : () => {
                        setEditing(d.id);
                        setRename(d.name);
                      }
                }
              />
            ))}
          </KnsList>
        </div>
        <KnsTextRow label="Neuer Stapel" value={name} maxLength={120} onChange={setName} />
        <KnsActionRow label="Stapel anlegen" action="➕" disabled={!name.trim()} onAction={() => (onChange(addDeck(collection, name).col), setName(''))} />
        <KnsActionRow label="Fertig" action="✓" variant="primary" onAction={onClose} />
      </KnsSection>
      {deck && (
        <KnsDialog title={deck.name} size="m" onClose={() => setEditing(null)}>
          <KnsSection>
            <KnsTextRow label="Name" value={rename} maxLength={120} onChange={setRename} />
            <KnsActionRow label="Umbenennen" action="OK" disabled={!rename.trim() || rename === deck.name} onAction={() => (onChange(renameDeck(collection, deck.id, rename)), setEditing(null))} />
            <KnsChoiceRow
              label="Verschieben unter"
              mode="dialog"
              value=""
              onChange={(value) => {
                if (!value) return;
                onChange(moveDeck(collection, deck.id, value === 'top' ? null : Number(value)));
                setEditing(null);
              }}
              choices={[
                { value: '', label: 'Unter …' },
                { value: 'top', label: '(oberste Ebene)' },
                ...tree.filter((o) => o.id !== deck.id && !o.name.startsWith(`${deck.name}::`)).map((o) => ({ value: String(o.id), label: `${'– '.repeat(o.depth)}${o.label}` })),
              ]}
            />
            <KnsActionRow label="Stapel löschen" hint={`Mit seinen ${deck.own} Notizen`} action="🗑️" variant="danger" onAction={() => (setRemoving(deck.id), setEditing(null))} />
          </KnsSection>
        </KnsDialog>
      )}
      {gone && (
        <KnsConfirm
          title={`Den Stapel „${gone.name}“ mit seinen ${gone.own} Notizen löschen?`}
          action="Löschen"
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            onChange(removeDeck(collection, gone.id));
            setRemoving(null);
          }}
        />
      )}
    </>
  );
}

/** Aufräumen: doppelte Notizen und Notizen ohne Karte. */
function Cleanup({ collection, onChange, onClose }: { collection: AnkiCollection; onChange: (c: AnkiCollection) => void; onClose: () => void }) {
  const duplicates = findDuplicates(collection);
  const empty = notesWithoutCards(collection);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <KnsSection title={`🧹 Doppelte Notizen (${duplicates.length})`}>
        {duplicates.length === 0 && <KnsInfoRow label="Keine Notizen mit gleichem ersten Feld." value="" />}
        {duplicates.flatMap((group) =>
          group.map((n) => <KnsActionRow key={n.id} label={plain(n.fields[0] ?? '')} hint={plain(n.fields.slice(1).join(' · '), 40)} action="🗑️" onAction={() => onChange(removeNote(collection, n.id))} />),
        )}
      </KnsSection>
      <KnsSection title={`Notizen ohne Karte (${empty.length})`} hint="Bei diesen Notizen wäre jede Vorderseite leer. Sie lassen sich löschen oder durch Ausfüllen eines Feldes retten.">
        {empty.length > 0 && <KnsActionRow label={`Alle ${empty.length} löschen`} action="🗑️" variant="danger" onAction={() => setConfirm(true)} />}
        <KnsActionRow label="Fertig" action="✓" variant="primary" onAction={onClose} />
      </KnsSection>
      {confirm && (
        <KnsConfirm
          title={`${empty.length} Notizen ohne Karte löschen?`}
          action="Löschen"
          danger
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            onChange(empty.reduce((c, n) => removeNote(c, n.id), collection));
            setConfirm(false);
          }}
        />
      )}
    </>
  );
}


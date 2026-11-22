import {
  addField,
  addNote,
  addTemplate,
  changeNotetype,
  cloneNotetype,
  deckTree,
  moveField,
  previewCards,
  removeField,
  removeNote,
  removeNotetype,
  removeTemplate,
  renameField,
  renameNotetype,
  stripHtmlKeepMedia,
  unsupportedHints,
  updateNote,
  updateNotetypeCss,
  updateTemplate,
  type AnkiCollection,
  type AnkiNote,
} from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsConfirm, KnsDialog, KnsField, KnsInfoRow, KnsSection, KnsTextRow, useInputIntent, useInputSource } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { CardPreview } from '../../components/CardPreview';
import { RichField } from '../../components/RichField';

/** Hinweis für Controller: Für längere Texte ist eine echte Tastatur besser (einmal je Sitzung ausblendbar). */
function KeyboardHint() {
  const { inputSource: source } = useInputSource();
  const [hidden, setHidden] = useState(() => sessionStorageGet('kns-keyboard-hint') === 'aus');
  if (hidden || source !== 'gamepad') return null;
  return (
    <KnsBanner
      title="⌨️ Tipp: Tastatur anschließen"
      onClose={() => {
        sessionStorageSet('kns-keyboard-hint', 'aus');
        setHidden(true);
      }}
    >
      Ansehen und Verwalten geht mit dem Controller; zum Schreiben längerer Texte geht die Bildschirmtastatur, eine echte Tastatur ist bequemer.
    </KnsBanner>
  );
}

/** Ein offenes Fenster (Auswahl, Rückfrage) bekommt B selbst. */
const modalOpen = () => document.querySelector('[aria-modal="true"]') !== null;

function sessionStorageGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function sessionStorageSet(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Speicher gesperrt
  }
}

/**
 * Notiz anlegen oder bearbeiten in der Konsole (#650, Nachbau von `screens/NoteEditor.tsx`), Muster „Formular“:
 * Notiztyp und Stapel als Zeilen, die Felder mit dem bewährten `RichField`, Tags, Vorschau der Karten; feste
 * Fußzeile „Speichern“/„Verwerfen“ mit Rückfrage bei ungespeicherten Änderungen (auch bei B).
 */
export function ConsoleNoteEditor({ collection, note, defaultDeckId, media, onAddMedia, onSave, onClose }: { collection: AnkiCollection; note: AnkiNote | null; defaultDeckId: number; media: (name: string) => string | null; onAddMedia?: (file: File) => Promise<{ name: string } | { error: string }>; onSave: (next: AnkiCollection) => void; onClose: () => void }) {
  const firstType = collection.notetypes[0]!;
  const [mid, setMid] = useState(note?.mid ?? firstType.id);
  const [deckId, setDeckId] = useState(note?.did ?? defaultDeckId);
  const [fields, setFields] = useState<string[]>(note?.fields ?? firstType.flds.map(() => ''));
  const [tags, setTags] = useState((note?.tags ?? []).join(' '));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState<null | 'discard' | 'delete'>(null);
  const nt = collection.notetypes.find((t) => t.id === mid) ?? firstType;
  const decks = deckTree(collection);
  const switchType = (next: number) => {
    const target = collection.notetypes.find((t) => t.id === next);
    if (!target) return;
    const map = target.flds.map((f, i) => {
      const byName = nt.flds.findIndex((o) => o.name === f.name);
      return byName >= 0 ? byName : i < nt.flds.length ? i : -1;
    });
    setFields(map.map((from) => (from >= 0 ? (fields[from] ?? '') : '')));
    setMid(next);
    setDirty(true);
  };
  const draft: AnkiNote = useMemo(() => ({ id: note?.id ?? 0, guid: note?.guid ?? 'neu', mid, did: deckId, mod: 0, tags: tags.split(/\s+/).filter(Boolean), fields }), [note, mid, deckId, tags, fields]);
  const cards = useMemo(() => (fields.length === nt.flds.length ? previewCards(collection, draft, { media }) : []), [collection, draft, media, fields.length, nt.flds.length]);
  const empty = !stripHtmlKeepMedia(fields[0] ?? '').trim();
  const hints = useMemo(() => unsupportedHints([...fields, ...nt.tmpls.flatMap((t) => [t.qfmt, t.afmt])]), [fields, nt]);
  const leave = () => (dirty ? setConfirm('discard') : onClose());
  // B bzw. Escape: wie „Verwerfen“, mit Rückfrage bei Änderungen.
  useInputIntent((intent) => {
    if (intent !== 'cancel' || confirm || modalOpen()) return false;
    leave();
    return true;
  }, 5);
  const save = (close: boolean) => {
    setError(null);
    try {
      let next: AnkiCollection;
      if (note) {
        next = note.mid === mid ? collection : changeNotetype(collection, note.id, mid, nt.flds.map((_, i) => i));
        next = updateNote(next, note.id, { fields, tags: draft.tags, did: deckId });
      } else next = addNote(collection, { notetypeId: mid, deckId, fields, tags: draft.tags }).col;
      onSave(next);
      setDirty(false);
      if (close) onClose();
      else if (!note) {
        setFields(nt.flds.map(() => ''));
        setSaved((n) => n + 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Speichern hat nicht geklappt.');
    }
  };
  return (
    <div className="kns-editor">
      <KeyboardHint />
      <KnsSection title={note ? 'Notiz bearbeiten' : 'Neue Notiz'}>
        <KnsChoiceRow label="Notiztyp" mode="dialog" value={String(mid)} onChange={(value) => switchType(Number(value))} choices={collection.notetypes.map((t) => ({ value: String(t.id), label: t.name }))} />
        <KnsChoiceRow label="Stapel" mode="dialog" value={String(deckId)} onChange={(value) => (setDeckId(Number(value)), setDirty(true))} choices={decks.map((d) => ({ value: String(d.id), label: `${'– '.repeat(d.depth)}${d.label}` }))} />
      </KnsSection>
      <KnsSection title="Felder">
        <div className="kns-editor-fields">
          {nt.flds.map((f, i) => (
            <RichField
              key={`${mid}-${f.name}`}
              id={`note-field-${i}`}
              label={f.name}
              value={fields[i] ?? ''}
              media={media}
              {...(onAddMedia ? { onAddMedia } : {})}
              cloze={nt.type === 1 && i === 0}
              onChange={(html) => {
                setFields((old) => old.map((v, j) => (j === i ? html : v)));
                setDirty(true);
              }}
            />
          ))}
        </div>
        <KnsTextRow label="Tags" hint="Mit Leerzeichen getrennt" value={tags} onChange={(value) => (setTags(value), setDirty(true))} />
      </KnsSection>
      {saved > 0 && <KnsBanner tone="success">Notiz gespeichert ({saved} in dieser Sitzung). Die Felder sind leer für die nächste.</KnsBanner>}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      <KnsSection title="Karten" hint={hints.length > 0 ? hints.join(' ') : undefined}>
        <div className="kns-editor-preview">
          {cards.length === 0 ? <KnsInfoRow label={empty ? 'Mit einer leeren Vorderseite entsteht keine Karte.' : 'Aus diesen Feldern entsteht keine Karte.'} value="" /> : cards.map((c) => <CardPreview key={c.ord} collection={collection} note={draft} ord={c.ord} media={media} label={c.name} />)}
        </div>
      </KnsSection>
      {note && (
        <KnsSection>
          <KnsActionRow label="🗑️ Notiz löschen" hint="Mit allen ihren Karten" action="Löschen" variant="danger" onAction={() => setConfirm('delete')} />
        </KnsSection>
      )}
      <div className="kns-editor-footer">
        <KnsButton onClick={leave}>{dirty ? 'Verwerfen' : note ? 'Schließen' : 'Abbrechen'}</KnsButton>
        {!note && (
          <KnsButton disabled={empty} onClick={() => save(false)}>
            Speichern und weitere
          </KnsButton>
        )}
        <KnsButton variant="primary" disabled={empty} onClick={() => save(true)}>
          Speichern
        </KnsButton>
      </div>
      {confirm === 'discard' && <KnsConfirm title="Änderungen verwerfen?" text="Was du hier geändert hast, geht verloren." action="Verwerfen" danger onCancel={() => setConfirm(null)} onConfirm={onClose} />}
      {confirm === 'delete' && note && (
        <KnsConfirm
          title="Diese Notiz mit allen ihren Karten löschen?"
          action="Löschen"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            onSave(removeNote(collection, note.id));
            onClose();
          }}
        />
      )}
    </div>
  );
}

/**
 * Notiztypen in der Konsole (#650, Nachbau von `screens/NotetypeEditor.tsx`): Typ wählen, Name, Felder (umbenennen,
 * verschieben, löschen, hinzufügen), Vorlagen (Vorder- und Rückseite), Aussehen (CSS), Vorschau, Kopieren und Löschen.
 * Änderungen gelten sofort wie auf der klassischen Seite.
 */
export function ConsoleNotetypeEditor({ collection, media, onChange, onClose }: { collection: AnkiCollection; media: (name: string) => string | null; onChange: (next: AnkiCollection) => void; onClose: () => void }) {
  const [typeId, setTypeId] = useState(collection.notetypes[0]!.id);
  const [tmplOrd, setTmplOrd] = useState(0);
  const [newField, setNewField] = useState('');
  const [field, setField] = useState<{ index: number; name: string } | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [tmplName, setTmplName] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | { field: number } | 'template' | 'type'>(null);
  const nt = collection.notetypes.find((t) => t.id === typeId) ?? collection.notetypes[0]!;
  const ord = Math.min(tmplOrd, nt.tmpls.length - 1);
  const used = collection.notes.filter((n) => n.mid === nt.id).length;
  const fieldsKey = nt.flds.map((f) => f.name).join('\u0000');
  useInputIntent((intent) => {
    if (intent !== 'cancel' || confirm || field || modalOpen()) return false;
    onClose();
    return true;
  }, 5);
  const sample: AnkiNote = useMemo(() => {
    const existing = collection.notes.find((n) => n.mid === nt.id);
    if (existing) return existing;
    return { id: 1, guid: 'vorschau', mid: nt.id, did: 1, mod: 0, tags: [], fields: nt.flds.map((f, i) => (nt.type === 1 && i === 0 ? '{{c1::Beispiel}} mit {{c2::Lücken}}' : `Beispiel ${f.name}`)) };
  }, [collection.notes, nt]);
  return (
    <div className="kns-editor">
      <KeyboardHint />
      <KnsSection title="🧩 Notiztypen">
        <KnsChoiceRow
          label="Notiztyp"
          mode="dialog"
          value={String(nt.id)}
          onChange={(value) => {
            setTypeId(Number(value));
            setTmplOrd(0);
            setName(null);
            setTmplName(null);
          }}
          choices={collection.notetypes.map((t) => ({ value: String(t.id), label: `${t.name} (${collection.notes.filter((n) => n.mid === t.id).length} Notizen)` }))}
        />
        <KnsTextRow label="Name" value={name ?? nt.name} maxLength={100} onChange={setName} />
        {name !== null && name !== nt.name && <KnsActionRow label="Namen übernehmen" action="OK" onAction={() => (onChange(renameNotetype(collection, nt.id, name)), setName(null))} />}
      </KnsSection>
      <KnsSection title="Felder" hint="A öffnet ein Feld zum Umbenennen, Verschieben und Löschen.">
        {nt.flds.map((f, i) => (
          <KnsActionRow key={`${nt.id}-${i}-${f.name}`} label={`${i + 1}. ${f.name}`} action="Bearbeiten" onAction={() => setField({ index: i, name: f.name })} />
        ))}
        <KnsTextRow label="Neues Feld" value={newField} maxLength={100} onChange={setNewField} />
        <KnsActionRow label="Feld hinzufügen" action="➕" disabled={!newField.trim()} onAction={() => (onChange(addField(collection, nt.id, newField)), setNewField(''))} />
      </KnsSection>
      <KnsSection title={nt.type === 1 ? 'Vorlage (Lückentext)' : 'Karten (Vorlagen)'} hint="Felder stehen in doppelten geschweiften Klammern, z. B. {{Vorderseite}}. Mit {{#Feld}}…{{/Feld}} erscheint ein Teil nur, wenn das Feld Inhalt hat. Skripte in Vorlagen werden hier nicht ausgeführt.">
        {nt.type !== 1 && (
          <KnsChoiceRow
            label="Karte"
            value={String(ord)}
            mode={nt.tmpls.length > 3 ? 'dialog' : 'inline'}
            onChange={(value) => (setTmplOrd(Number(value)), setTmplName(null))}
            choices={nt.tmpls.map((t, i) => ({ value: String(i), label: t.name }))}
          />
        )}
        {nt.type !== 1 && <KnsActionRow label="Karte hinzufügen" action="➕" onAction={() => (onChange(addTemplate(collection, nt.id, '')), setTmplOrd(nt.tmpls.length))} />}
        <KnsTextRow label="Name der Karte" value={tmplName ?? nt.tmpls[ord]!.name} onChange={setTmplName} />
        {tmplName !== null && tmplName !== nt.tmpls[ord]!.name && <KnsActionRow label="Namen übernehmen" action="OK" onAction={() => (onChange(updateTemplate(collection, nt.id, ord, { name: tmplName })), setTmplName(null))} />}
        <div className="kns-row kns-row-wide">
          <KnsField label="Vorderseite">
            <textarea key={`${nt.id}-${ord}-q-${fieldsKey}`} rows={4} className="kns-mono" defaultValue={nt.tmpls[ord]!.qfmt} onChange={(e) => onChange(updateTemplate(collection, nt.id, ord, { qfmt: e.target.value }))} />
          </KnsField>
        </div>
        <div className="kns-row kns-row-wide">
          <KnsField label="Rückseite">
            <textarea key={`${nt.id}-${ord}-a-${fieldsKey}`} rows={4} className="kns-mono" defaultValue={nt.tmpls[ord]!.afmt} onChange={(e) => onChange(updateTemplate(collection, nt.id, ord, { afmt: e.target.value }))} />
          </KnsField>
        </div>
        {nt.type !== 1 && nt.tmpls.length > 1 && <KnsActionRow label="🗑️ Diese Karte löschen" action="Löschen" variant="danger" onAction={() => setConfirm('template')} />}
      </KnsSection>
      <KnsSection title="Aussehen (CSS)">
        <div className="kns-row kns-row-wide">
          <KnsField label="CSS">
            <textarea key={`${nt.id}-css`} rows={5} className="kns-mono" defaultValue={nt.css} onChange={(e) => onChange(updateNotetypeCss(collection, nt.id, e.target.value))} />
          </KnsField>
        </div>
      </KnsSection>
      <KnsSection title="Vorschau">
        <div className="kns-editor-preview">
          <CardPreview collection={collection} note={sample} ord={nt.type === 1 ? 0 : ord} media={media} label={sample.id === 1 && sample.guid === 'vorschau' ? 'mit Beispielwerten' : 'mit der ersten Notiz dieses Typs'} />
        </div>
      </KnsSection>
      <KnsSection>
        <KnsActionRow
          label="Notiztyp kopieren"
          action="⧉"
          onAction={() => {
            const copy = cloneNotetype(collection, nt.id, `${nt.name} (Kopie)`);
            if (copy) (onChange(copy.col), setTypeId(copy.id), setTmplOrd(0));
          }}
        />
        <KnsActionRow label="Notiztyp löschen" hint={used > 0 ? 'Wird noch von Notizen benutzt' : undefined} action="🗑️" variant="danger" disabled={used > 0 || collection.notetypes.length <= 1} onAction={() => setConfirm('type')} />
      </KnsSection>
      <div className="kns-editor-footer">
        <KnsButton variant="primary" onClick={onClose}>
          Fertig
        </KnsButton>
      </div>
      {field && (
        <KnsDialog title={`Feld „${nt.flds[field.index]?.name ?? ''}“`} size="s" onClose={() => setField(null)}>
          <KnsSection>
            <KnsTextRow label="Name" value={field.name} maxLength={100} onChange={(value) => setField({ ...field, name: value })} />
            <KnsActionRow label="Umbenennen" action="OK" disabled={!field.name.trim()} onAction={() => (onChange(renameField(collection, nt.id, field.index, field.name)), setField(null))} />
            <KnsActionRow label="Nach oben" action="↑" disabled={field.index === 0} onAction={() => (onChange(moveField(collection, nt.id, field.index, field.index - 1)), setField(null))} />
            <KnsActionRow label="Nach unten" action="↓" disabled={field.index === nt.flds.length - 1} onAction={() => (onChange(moveField(collection, nt.id, field.index, field.index + 1)), setField(null))} />
            <KnsActionRow
              label="Feld löschen"
              action="🗑️"
              variant="danger"
              disabled={nt.flds.length <= 1}
              onAction={() => {
                if (used === 0) onChange(removeField(collection, nt.id, field.index));
                else setConfirm({ field: field.index });
                setField(null);
              }}
            />
          </KnsSection>
        </KnsDialog>
      )}
      {confirm && typeof confirm === 'object' && (
        <KnsConfirm
          title={`Das Feld „${nt.flds[confirm.field]?.name ?? ''}“ löschen?`}
          text={`Sein Inhalt in ${used} Notizen geht verloren.`}
          action="Löschen"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => (onChange(removeField(collection, nt.id, confirm.field)), setConfirm(null))}
        />
      )}
      {confirm === 'template' && (
        <KnsConfirm title={`Die Karte „${nt.tmpls[ord]!.name}“ löschen?`} text="Mit allen ihren Karten." action="Löschen" danger onCancel={() => setConfirm(null)} onConfirm={() => (onChange(removeTemplate(collection, nt.id, ord)), setConfirm(null))} />
      )}
      {confirm === 'type' && (
        <KnsConfirm
          title={`Den Notiztyp „${nt.name}“ löschen?`}
          action="Löschen"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            onChange(removeNotetype(collection, nt.id));
            setTypeId(collection.notetypes.find((t) => t.id !== nt.id)!.id);
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}

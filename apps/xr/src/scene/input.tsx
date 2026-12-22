/**
 * Eingaben im Raum (#358): Zahlenfeld, Tastatur, Reihenfolge, Rechnung und Symbole, schräg vor
 * dem eigenen Platz über dem Tisch. Was eingegeben wird, entscheidet `inputPlan` (input-spec.ts);
 * hier wird nur gezeichnet und der fertige Zug an `onMove` gegeben.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import { useState } from 'react';
import { inputPlan, type InputSpec } from './input-spec';
import { MATH_PAD_ROWS, pressMathKey, pressSignKey, SIGN_PAD_ROW, SYMBOL_PAD_ROW, wrapText } from './math-pad';
import { TABLE_CENTER } from './Tavern';
import { WOOD_DARK } from './text';
import { Button3D, Sign } from './ui3d';

const W = 0.05;
const GAP = 0.006;

/** Eine Reihe von Knöpfen, mittig ausgerichtet. */
function Keys({ labels, y, onKey, width = W, active }: { labels: string[]; y: number; onKey: (key: string) => void; width?: number; active?: (key: string) => boolean }) {
  return (
    <>
      {labels.map((label, i) => (
        <Button3D key={`${y}-${label}-${i}`} label={label} position={[(i - (labels.length - 1) / 2) * (width + GAP), y, 0]} width={width} height={0.045} active={active?.(label)} onPress={() => onKey(label)} />
      ))}
    </>
  );
}

function Display({ lines }: { lines: string[] }) {
  // Mehr als zwei Zeilen wachsen nach oben, damit die Tasten frei bleiben.
  return <Sign lines={lines} position={[0, 0.114 + Math.max(0, lines.length - 2) * 0.018, 0]} width={0.6} height={0.04 + lines.length * 0.036} background={WOOD_DARK} />;
}

function NumberPad({ prompt, onOk, decimals }: { prompt: string; onOk: (value: number) => void; decimals?: boolean }) {
  const [text, setText] = useState('');
  const key = (k: string) => {
    if (k === '⌫') setText((t) => t.slice(0, -1));
    else if (k === '±') setText((t) => (t.startsWith('-') ? t.slice(1) : `-${t}`));
    else if (k === ',') setText((t) => (t.includes(',') ? t : `${t},`));
    else if (k === 'OK') {
      const value = Number(text.replace(',', '.'));
      if (text !== '' && Number.isFinite(value)) {
        onOk(value);
        setText('');
      }
    } else setText((t) => (t.length < 9 ? t + k : t));
  };
  return (
    <>
      <Display lines={[prompt, text === '' ? '…' : text]} />
      <Keys labels={['7', '8', '9', '⌫']} y={0.03} onKey={key} />
      <Keys labels={['4', '5', '6', '±']} y={-0.021} onKey={key} />
      <Keys labels={['1', '2', '3', decimals ? ',' : ' ']} y={-0.072} onKey={(k) => k !== ' ' && key(k)} />
      <Keys labels={['0', 'OK']} y={-0.123} width={W * 2 + GAP} onKey={key} active={(k) => k === 'OK'} />
    </>
  );
}

const ROWS = ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNMß'];

function Keyboard({ prompt, fields, pad, extra, onOk }: { prompt: string; fields?: string[]; pad?: 'math' | 'sign'; extra?: string[]; onOk: (text: string, field: number) => void }) {
  const [text, setText] = useState('');
  const [field, setField] = useState(0);
  const [letters, setLetters] = useState(pad !== 'math' && pad !== 'sign');
  const submit = () => {
    if (text.trim()) {
      onOk(text.trim(), field);
      setText('');
    }
  };
  const key = (k: string) => {
    if (pad === 'sign') {
      if (k === 'OK') submit();
      else setText((t) => pressSignKey(t, k));
      return;
    }
    if (k === '123' || k === 'ABC') setLetters(k === 'ABC');
    else if (!letters && k !== 'OK') setText((t) => pressMathKey(t, k));
    else if (k === '⌫') setText((t) => t.slice(0, -1));
    else if (k === 'Leer') setText((t) => `${t} `);
    else if (k === 'OK') submit();
    else setText((t) => (t.length < 40 ? t + k.toLowerCase() : t));
  };
  // Unter den Buchstaben: Sonderzeichen der Sprache, sonst Satz- und Rechenzeichen.
  const symbols = letters && !fields ? (extra?.length ? [...extra, ...SYMBOL_PAD_ROW.slice(0, 4)] : SYMBOL_PAD_ROW) : [];
  const shown = text === '' ? '…' : text.charAt(0).toUpperCase() + text.slice(1);
  return (
    <>
      <Display lines={[...wrapText(fields ? `${prompt} · ${fields[field] ?? ''}` : prompt), shown]} />
      {fields && (
        <group position={[0, 0.2, 0]}>
          <Keys labels={fields} y={0} width={Math.min(0.12, 0.6 / fields.length - GAP)} onKey={(k) => setField(fields.indexOf(k))} active={(k) => fields.indexOf(k) === field} />
        </group>
      )}
      {pad === 'sign' ? (
        <Keys labels={SIGN_PAD_ROW} y={0.03} onKey={key} />
      ) : letters ? (
        [...ROWS.map((row) => [...row]), ...(symbols.length ? [symbols] : [])].map((row, r) => <Keys key={row.join('')} labels={row} y={0.03 - r * 0.051} width={0.042} onKey={key} />)
      ) : (
        MATH_PAD_ROWS.map((row, r) => <Keys key={row.join('')} labels={row} y={0.03 - r * 0.051} onKey={key} />)
      )}
      <Keys
        labels={pad === 'sign' ? ['OK'] : letters ? (pad === 'math' ? ['123', '⌫', 'Leer', 'OK'] : ['⌫', 'Leer', 'OK']) : ['ABC', 'OK']}
        y={0.03 - (pad === 'sign' ? 1 : letters ? (symbols.length ? 4 : 3) : 4) * 0.051}
        width={0.12}
        onKey={key}
        active={(k) => k === 'OK'}
      />
    </>
  );
}

function NumbersInput({ spec, onMove }: { spec: Extract<InputSpec, { kind: 'numbers' }>; onMove: (move: unknown) => void }) {
  const [values, setValues] = useState<(number | null)[]>(spec.slots);
  const next = values.findIndex((v) => v === null);
  // Index → Reihe von unten und Platz von links (wie in der Rechenmauer).
  let row = 0;
  let col = next;
  while (col >= spec.height - row) col -= spec.height - row++;
  const show = (v: number | null) => (v === null ? '?' : String(v / spec.scale).replace('.', ','));
  const rows: string[] = [];
  let start = 0;
  for (let r = 0; r < spec.height; r++) {
    rows.unshift(values.slice(start, start + spec.height - r).map(show).join('  '));
    start += spec.height - r;
  }
  if (next < 0) {
    return (
      <>
        <Display lines={[spec.prompt, ...rows]} />
        <Keys labels={['Zurücksetzen', 'Abgeben']} y={0} width={0.18} active={(k) => k === 'Abgeben'} onKey={(k) => (k === 'Abgeben' ? onMove(spec.make(values as number[])) : setValues(spec.slots))} />
      </>
    );
  }
  return (
    <>
      <group position={[0, 0.17, 0]}>
        <Sign lines={rows} width={0.4} height={0.03 + rows.length * 0.032} background={WOOD_DARK} position={[0, 0, 0]} />
      </group>
      <NumberPad prompt={`Reihe ${row + 1} von unten, Platz ${col + 1}`} decimals={spec.scale === 10} onOk={(value) => setValues((v) => v.map((x, i) => (i === next ? Math.round(value * spec.scale) : x)))} />
    </>
  );
}

function OrderInput({ spec, onMove }: { spec: Extract<InputSpec, { kind: 'order' }>; onMove: (move: unknown) => void }) {
  const [order, setOrder] = useState<number[]>([]);
  const rest = spec.items.map((_, i) => i).filter((i) => !order.includes(i));
  return (
    <>
      <Display lines={[spec.prompt, ...order.map((i, k) => `${k + 1}. ${spec.items[i]}`)]} />
      {rest.map((i, k) => (
        <Button3D key={i} label={spec.items[i]!} position={[0, 0.03 - k * 0.05, 0]} width={0.5} height={0.044} onPress={() => setOrder((o) => [...o, i])} />
      ))}
      <Keys labels={order.length === spec.items.length ? ['Neu', 'Abgeben'] : ['Neu']} y={0.03 - rest.length * 0.05} width={0.16} active={(k) => k === 'Abgeben'} onKey={(k) => (k === 'Abgeben' ? onMove(spec.make(order)) : setOrder([]))} />
    </>
  );
}

const OPS: Record<string, string> = { '+': '+', '−': '-', '·': '*', ':': '/' };

function CalcInput({ spec, onMove }: { spec: Extract<InputSpec, { kind: 'calc' }>; onMove: (move: unknown) => void }) {
  const start = spec.cards.map((v) => ({ value: v, text: String(v) }));
  const [items, setItems] = useState(start);
  const [steps, setSteps] = useState<{ a: number; op: string; b: number }[]>([]);
  const [a, setA] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const pick = (index: number) => {
    if (a === null || op === null) return setA(index === a ? null : index);
    if (index === a) return;
    const x = items[a]!;
    const y = items[index]!;
    const value = op === '+' ? x.value + y.value : op === '−' ? x.value - y.value : op === '·' ? x.value * y.value : x.value / y.value;
    const next = items.filter((_, i) => i !== a && i !== index);
    next.push({ value: Math.round(value * 1000) / 1000, text: `(${x.text} ${op} ${y.text})` });
    setSteps((s) => [...s, { a, op: OPS[op]!, b: index }]);
    setItems(next);
    setA(null);
    setOp(null);
  };
  return (
    <>
      <Display lines={[spec.prompt, a === null ? 'Zahl antippen' : op === null ? 'Rechenzeichen wählen' : 'zweite Zahl antippen']} />
      {items.map((item, i) => (
        <Button3D key={`${steps.length}-${i}`} label={String(item.value).replace('.', ',')} position={[(i - (items.length - 1) / 2) * 0.1, 0.03, 0]} width={0.09} height={0.05} active={i === a} onPress={() => pick(i)} />
      ))}
      <Keys labels={Object.keys(OPS)} y={-0.03} width={0.07} active={(k) => k === op} onKey={(k) => a !== null && setOp(k)} />
      <Keys
        labels={['Neu', 'Abgeben']}
        y={-0.09}
        width={0.16}
        active={(k) => k === 'Abgeben'}
        onKey={(k) => {
          if (k === 'Abgeben') onMove(spec.make(steps, a ?? items.length - 1));
          else {
            setItems(start);
            setSteps([]);
            setA(null);
            setOp(null);
          }
        }}
      />
    </>
  );
}


/** Stellen antippen (Werkzeug `satz`): Die Reihenfolge des Antippens zählt beim Ordnen. */
function PickInput({ spec, onMove }: { spec: Extract<InputSpec, { kind: 'pick' }>; onMove: (move: unknown) => void }) {
  const [chosen, setChosen] = useState<number[]>([]);
  const toggle = (i: number) => setChosen((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]));
  const rows = Math.ceil(spec.items.length / 4);
  return (
    <>
      <Display lines={[...wrapText(spec.prompt), chosen.map((i) => spec.items[i]).join(' · ') || '…']} />
      {spec.items.map((item, i) => (
        <Button3D key={`${item}-${i}`} label={item} position={[((i % 4) - 1.5) * 0.15, 0.03 - Math.floor(i / 4) * 0.05, 0]} width={0.14} height={0.044} active={chosen.includes(i)} onPress={() => toggle(i)} />
      ))}
      <Keys labels={['Neu', 'Abgeben']} y={0.03 - rows * 0.05} width={0.16} active={(k) => k === 'Abgeben'} onKey={(k) => (k === 'Neu' ? setChosen([]) : chosen.length > 0 && onMove(spec.make(chosen)))} />
    </>
  );
}

/** Formentabelle (Werkzeug `formen`): Zelle für Zelle tippen. */
function CellsInput({ spec, onMove }: { spec: Extract<InputSpec, { kind: 'cells' }>; onMove: (move: unknown) => void }) {
  const [texts, setTexts] = useState<string[]>([]);
  const at = texts.length;
  const done = (text: string) => {
    const next = [...texts, text];
    if (next.length < spec.cells.length) return setTexts(next);
    setTexts([]);
    onMove(spec.make(next));
  };
  return <Keyboard key={at} prompt={`${spec.prompt}, Feld ${at + 1} von ${spec.cells.length}: ${spec.cells[at] ?? ''}`} extra={spec.extra} onOk={done} />;
}

/** Antworten zur Wahl; lange Antworten untereinander über die ganze Breite. */
function ChoiceInput({ spec, onMove }: { spec: Extract<InputSpec, { kind: 'choice' }>; onMove: (move: unknown) => void }) {
  const columns = spec.options.some((o) => o.label.length > 12) ? 1 : spec.options.length > 9 ? 4 : 3;
  const width = columns === 1 ? 0.56 : columns === 3 ? 0.18 : 0.13;
  return (
    <>
      <Display lines={wrapText(spec.prompt)} />
      {spec.options.map((o, i) => (
        <Button3D key={`${i}-${o.label}`} label={o.label} position={[((i % columns) - (columns - 1) / 2) * (width + GAP), 0.03 - Math.floor(i / columns) * 0.056, 0]} width={width} height={0.05} onPress={() => onMove(o.move)} />
      ))}
    </>
  );
}

/** Die Eingabe für das laufende Spiel, falls es eine braucht. */
export function InputDesk({ game, onMove }: { game: GameMessage; onMove: (move: unknown) => void }) {
  const plan = inputPlan(game);
  if (!plan) return null;
  const { spec } = plan;
  return (
    // Neue Aufgabe, neue Eingabe: der Schlüssel setzt angefangene Eingaben zurück.
    <group key={`${spec.kind}:${spec.prompt}`} position={[TABLE_CENTER[0], TABLE_CENTER[1] + 0.3, TABLE_CENTER[2] + 0.2]} rotation={[-0.45, 0, 0]}>
      {spec.kind === 'number' && <NumberPad prompt={spec.prompt} onOk={(value) => onMove(spec.make(value))} />}
      {spec.kind === 'text' && <Keyboard prompt={spec.prompt} fields={spec.fields} pad={spec.pad} extra={spec.extra} onOk={(text, field) => onMove(spec.make(text, field))} />}
      {spec.kind === 'pick' && <PickInput spec={spec} onMove={onMove} />}
      {spec.kind === 'cells' && <CellsInput spec={spec} onMove={onMove} />}
      {spec.kind === 'choice' && <ChoiceInput spec={spec} onMove={onMove} />}
      {spec.kind === 'numbers' && <NumbersInput spec={spec} onMove={onMove} />}
      {spec.kind === 'order' && <OrderInput spec={spec} onMove={onMove} />}
      {spec.kind === 'calc' && <CalcInput spec={spec} onMove={onMove} />}
      {spec.giveUp !== undefined && <Button3D label="Aufgeben" position={[0.37, 0.03, 0]} width={0.11} height={0.045} onPress={() => onMove(spec.giveUp)} />}
    </group>
  );
}

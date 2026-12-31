import { attachPositions, foldNet, oppositeFace, randomSeed, Rng, type NetRect } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { boardFor, collect, faceSizes, judgeTask, missingCubeTask, missingCuboidTask, repairTask, sizeKey, cuboidDims, type FaltProgress, type Level } from '../../lib/faltAufgaben';
import { FaltBoard, type BoardPiece } from './FaltBoard';
import { Fold3D } from './Fold3D';

/*
 * Die Aufgaben der Faltwerkstatt. Jede Lösung wird durch Falten geprüft, nicht mit einer Musterlösung verglichen,
 * deshalb gilt jeder richtige Weg. „leicht“ und „schwer“ sind die beiden Wege nach Niveau.
 */

export type TaskKind = 'build' | 'complete' | 'judge' | 'cuboid' | 'repair' | 'lay' | 'box' | 'match' | 'pips' | 'place' | 'letters' | 'tip' | 'edges' | 'lines';

export interface TaskProps {
  level: Level;
  progress: FaltProgress;
  /** Meldet eine gelöste Aufgabe samt dem gefalteten Netz (fürs Sammelblatt). */
  onSolved: (kind: TaskKind, faces: readonly NetRect[]) => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

function why(faces: readonly NetRect[], size = 6): string {
  const r = foldNet(faces);
  if (!r.connected) return 'Die Flächen hängen noch nicht alle an ganzen Kanten zusammen.';
  if (r.cycle) return 'Vier Flächen stoßen an einem Punkt zusammen. So lässt sich nicht falten, ohne zu schneiden.';
  if (r.doubled.length) return 'Beim Falten liegen Flächen übereinander (nach dem Falten rot). Dafür fehlt eine andere Seite.';
  if (faces.length !== size) return `Es müssen ${size} Flächen sein.`;
  return 'Daraus entsteht kein Quader. Vergleiche die Kanten, die aufeinandertreffen.';
}

function Verdict({ ok, text, faces, next }: { ok: boolean; text: string; faces: readonly NetRect[]; next: () => void }) {
  return (
    <>
      <KnsBanner tone={ok ? 'success' : 'warning'}>{text}</KnsBanner>
      <Fold3D key={JSON.stringify(faces)} faces={faces} />
      <KnsButton variant={ok ? 'primary' : 'secondary'} onClick={next}>
        Neue Aufgabe
      </KnsButton>
    </>
  );
}

/** Würfelnetz (oder offene Schachtel) aus Quadraten selbst legen. */
export function BuildTask({ level: _level, progress, onSolved, size = 6 }: TaskProps & { size?: 5 | 6 }) {
  const [cells, setCells] = useState<string[]>([]);
  const [checked, setChecked] = useState<{ ok: boolean; text: string; faces: NetRect[] } | null>(null);
  const cols = 6;
  const rows = 5;
  const faces = cells.map((key) => {
    const [x, y] = key.split(',').map(Number) as [number, number];
    return { x, y, w: 1, h: 1 };
  });
  const toggle = (key: string) => {
    setChecked(null);
    setCells((now) => (now.includes(key) ? now.filter((k) => k !== key) : now.length < size ? [...now, key] : now));
  };
  const check = () => {
    const r = foldNet(faces);
    const ok = size === 6 ? r.closed : r.openBox;
    const fresh = ok && collect(progress, faces).fresh;
    setChecked({ ok, faces, text: !ok ? why(faces, size) : fresh ? 'Passt, und dieses Netz hattest du noch nicht.' : 'Passt. Dieses Netz hast du schon, auch gedreht oder gespiegelt zählt es nur einmal.' });
    if (ok) onSolved(size === 6 ? 'build' : 'box', faces);
  };
  const pieces: BoardPiece[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const key = `${x},${y}`;
      const on = cells.includes(key);
      pieces.push({ rect: { x, y, w: 1, h: 1 }, tone: on ? 'face' : 'target', label: `Kästchen Spalte ${x + 1}, Zeile ${y + 1}${on ? ', belegt' : ''}`, onClick: () => toggle(key) });
    }
  return (
    <KnsSection
      title={size === 6 ? 'Würfelnetz bauen' : 'Offene Schachtel'}
      hint={size === 6 ? 'Tippe sechs Kästchen an und falte. Findest du alle elf Netze?' : 'Eine Schachtel ohne Deckel braucht fünf Flächen. Lege ein Netz und falte. Wer schafft drei verschiedene?'}
    >
      <FaltBoard cols={cols} rows={rows} pieces={pieces} label="Raster zum Legen" />
      <p className="kns-falt-count">
        {faces.length} von {size} Flächen
      </p>
      <div className="kns-falt-actions">
        <KnsButton variant="primary" disabled={faces.length !== size} onClick={check}>
          Falten und prüfen
        </KnsButton>
        <KnsButton
          disabled={!faces.length}
          onClick={() => {
            setCells([]);
            setChecked(null);
          }}
        >
          Leeren
        </KnsButton>
      </div>
      {checked && (
        <>
          <KnsBanner tone={checked.ok ? 'success' : 'warning'}>{checked.text}</KnsBanner>
          <Fold3D key={JSON.stringify(checked.faces)} faces={checked.faces} />
        </>
      )}
    </KnsSection>
  );
}

/** Ein Netz, dem Flächen fehlen: ergänzen und falten (Würfel oder Quader). */
export function CompleteTask({ level, onSolved, cuboid }: TaskProps & { cuboid: boolean }) {
  const make = () => {
    const rng = newRng();
    if (cuboid) {
      const task = missingCuboidTask(rng, level);
      return { faces: task.faces, sizes: [task.dims], missing: 1 };
    }
    const missing = level === 'schwer' ? 2 : 1;
    return { faces: missingCubeTask(rng, missing), sizes: [[1, 1] as [number, number]], missing };
  };
  const [task, setTask] = useState(make);
  const [added, setAdded] = useState<NetRect[]>([]);
  const faces = [...task.faces, ...added];
  const done = added.length === task.missing;
  const spots = done ? [] : attachPositions(faces, task.sizes[0]!);
  const view = boardFor(faces, spots);
  const ok = done && foldNet(faces).closed;
  const place = (spot: NetRect) => {
    const next = [...faces, spot];
    // Die Spielfläche verschiebt sich beim Ergänzen: In Rohkoordinaten merken.
    setAdded((now) => [...now, spot]);
    if (next.length === task.faces.length + task.missing && foldNet(next).closed) onSolved(cuboid ? 'cuboid' : 'complete', next);
  };
  const next = () => {
    setTask(make());
    setAdded([]);
  };
  const pieces: BoardPiece[] = [
    ...view.faces.map((rect, i) => ({ rect, label: `Fläche ${rect.w} mal ${rect.h}`, tone: i < task.faces.length ? ('face' as const) : ('picked' as const), text: cuboid ? `${rect.w}×${rect.h}` : undefined })),
    ...view.targets.map((rect, i) => ({ rect, tone: 'target' as const, label: `Platz ${i + 1}, ${rect.w} mal ${rect.h}`, onClick: () => place(spots[i]!) })),
  ];
  return (
    <KnsSection
      title={cuboid ? 'Quadernetz ergänzen' : 'Würfelnetz ergänzen'}
      hint={done ? undefined : `Es ${task.missing === 1 ? 'fehlt eine Fläche' : 'fehlen zwei Flächen'}. Tippe einen Platz an.`}
    >
      <FaltBoard cols={view.cols} rows={view.rows} pieces={pieces} label="Netz" />
      {done ? (
        <Verdict ok={ok} text={ok ? 'Passt, daraus wird ein geschlossener Körper.' : why(faces)} faces={faces} next={next} />
      ) : (
        <KnsButton onClick={next}>Andere Aufgabe</KnsButton>
      )}
      {done && !ok && <KnsButton onClick={() => setAdded([])}>Noch einmal versuchen</KnsButton>}
    </KnsSection>
  );
}

/** Lässt sich das falten? Danach die gegenüberliegende Fläche suchen. */
export function JudgeTask({ onSolved }: TaskProps) {
  const make = () => {
    const faces = judgeTask(newRng());
    return { faces, marked: newRng().int(faces.length) };
  };
  const [task, setTask] = useState(make);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [opposite, setOpposite] = useState<number | null>(null);
  const result = foldNet(task.faces);
  const view = boardFor(task.faces);
  const askOpposite = answer !== null && result.closed;
  const right = askOpposite ? oppositeFace(result, task.marked) : null;
  const next = () => {
    setTask(make());
    setAnswer(null);
    setOpposite(null);
  };
  const pieces: BoardPiece[] = view.faces.map((rect, i) => ({
    rect,
    tone: askOpposite && i === task.marked ? 'marked' : i === opposite ? 'picked' : 'face',
    text: askOpposite && i === task.marked ? 'unten' : undefined,
    label: askOpposite && i === task.marked ? 'Die Bodenfläche' : `Fläche ${i + 1}`,
    ...(askOpposite && i !== task.marked && opposite === null
      ? {
          onClick: () => {
            setOpposite(i);
            if (i === right && answer === result.closed) onSolved('judge', task.faces);
          },
        }
      : {}),
  }));
  return (
    <KnsSection title="Passt das?" hint={answer === null ? 'Wird aus dieser Figur ein Würfel? Überlege zuerst, falte dann.' : undefined}>
      <FaltBoard cols={view.cols} rows={view.rows} pieces={pieces} label="Figur" />
      {answer === null ? (
        <div className="kns-falt-actions">
          {[true, false].map((yes) => (
            <KnsButton
              key={String(yes)}
              onClick={() => {
                setAnswer(yes);
                if (!yes && !result.closed) onSolved('judge', task.faces);
              }}
            >
              {yes ? 'Ja, ein Würfelnetz' : 'Nein'}
            </KnsButton>
          ))}
        </div>
      ) : (
        <>
          <KnsBanner tone={answer === result.closed ? 'success' : 'warning'}>
            {answer === result.closed ? 'Richtig.' : 'Noch nicht.'} {result.closed ? 'Daraus wird ein Würfel.' : why(task.faces)}
          </KnsBanner>
          {askOpposite && opposite === null && <p className="kns-falt-count">Welche Fläche liegt der Bodenfläche „unten“ gegenüber? Tippe sie an.</p>}
          {opposite !== null && (
            <KnsBanner tone={opposite === right ? 'success' : 'warning'}>{opposite === right ? 'Richtig, das ist der Deckel.' : 'Nicht diese. Schieb den Regler und sieh nach: Gegenüber liegen dieselben Farben.'}</KnsBanner>
          )}
          {(!askOpposite || opposite !== null) && <Fold3D key={JSON.stringify(task.faces)} faces={task.faces} />}
          <KnsButton variant="primary" onClick={next}>
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}

/** Eine Fläche sitzt falsch: antippen und an einen neuen Platz setzen. */
export function RepairTask({ level, onSolved }: TaskProps) {
  const make = () => repairTask(newRng(), level);
  const [faces, setFaces] = useState(make);
  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState<NetRect[] | null>(null);
  const rest = picked === null ? faces : faces.filter((_, i) => i !== picked);
  const spots = picked === null || done ? [] : attachPositions(rest, [faces[picked]!.w, faces[picked]!.h]).filter((s) => !(s.x === faces[picked]!.x && s.y === faces[picked]!.y && s.w === faces[picked]!.w));
  const shown = done ?? faces;
  const view = boardFor(shown, spots);
  const place = (spot: NetRect) => {
    const next = [...rest, spot];
    setDone(next);
    if (foldNet(next).closed) onSolved('repair', next);
  };
  const next = () => {
    setFaces(make());
    setPicked(null);
    setDone(null);
  };
  const pieces: BoardPiece[] = [
    ...view.faces.map((rect, i) => ({
      rect,
      tone: !done && i === picked ? ('marked' as const) : ('face' as const),
      text: `${rect.w}×${rect.h}`,
      label: `Fläche ${i + 1}, ${rect.w} mal ${rect.h}`,
      ...(done ? {} : { onClick: () => setPicked(i === picked ? null : i) }),
    })),
    ...view.targets.map((rect, i) => ({ rect, tone: 'target' as const, label: `Neuer Platz ${i + 1}`, onClick: () => place(spots[i]!) })),
  ];
  return (
    <KnsSection title="Netz reparieren" hint={done ? undefined : 'Eine Fläche sitzt falsch. Tippe sie an und dann ihren neuen Platz.'}>
      <FaltBoard cols={view.cols} rows={view.rows} pieces={pieces} label="Fehlerhaftes Netz" />
      {done ? (
        <Verdict ok={foldNet(done).closed} text={foldNet(done).closed ? 'Repariert, das Netz passt.' : why(done)} faces={done} next={next} />
      ) : (
        <KnsButton onClick={next}>Andere Aufgabe</KnsButton>
      )}
      {done && !foldNet(done).closed && (
        <KnsButton
          onClick={() => {
            setDone(null);
            setPicked(null);
          }}
        >
          Noch einmal versuchen
        </KnsButton>
      )}
    </KnsSection>
  );
}

/** Quadernetz nach Maßen legen: Größe wählen, Platz antippen. */
export function LayTask({ level, onSolved }: TaskProps) {
  const make = () => cuboidDims(newRng(), level);
  const [box, setBox] = useState(make);
  const sizes = faceSizes(box);
  const first = (): NetRect[] => [];
  const [faces, setFaces] = useState<NetRect[]>(first);
  const [chosen, setChosen] = useState(0);
  const [done, setDone] = useState(false);
  const size = sizes[chosen]!;
  // Die erste Fläche ist die größte Seite („größtes Rechteck zuerst“).
  const base = [...sizes].sort((a, b) => b[0] * b[1] - a[0] * a[1])[0]!;
  const laid = faces.length ? faces : [{ x: 0, y: 0, w: base[0], h: base[1] }];
  const spots = done ? [] : attachPositions(laid, size);
  const view = boardFor(laid, spots);
  const count = (s: [number, number]) => laid.filter((f) => sizeKey(f.w, f.h) === sizeKey(...s)).length;
  const need = (s: [number, number]) => sizes.filter((t) => sizeKey(...t) === sizeKey(...s)).length * 2;
  const unique = sizes.filter((s, i) => sizes.findIndex((t) => sizeKey(...t) === sizeKey(...s)) === i);
  const place = (spot: NetRect) => {
    const next = [...laid, spot];
    setFaces(next);
    if (next.length === 6) {
      setDone(true);
      if (foldNet(next).closed) onSolved('lay', next);
    } else if (next.filter((f) => sizeKey(f.w, f.h) === sizeKey(...size)).length >= need(size)) {
      const open = sizes.findIndex((s) => next.filter((f) => sizeKey(f.w, f.h) === sizeKey(...s)).length < need(s));
      if (open >= 0) setChosen(open);
    }
  };
  const reset = (again: boolean) => {
    if (!again) setBox(make());
    setFaces([]);
    setChosen(0);
    setDone(false);
  };
  const pieces: BoardPiece[] = [
    ...view.faces.map((rect) => ({ rect, text: `${rect.w}×${rect.h}`, label: `Gelegte Fläche ${rect.w} mal ${rect.h}` })),
    ...view.targets.map((rect, i) => ({ rect, tone: 'target' as const, label: `Platz ${i + 1}, ${rect.w} mal ${rect.h}`, onClick: () => place(spots[i]!) })),
  ];
  const ok = done && foldNet(laid).closed;
  return (
    <KnsSection
      title={`Netz nach Maßen: ${box[0]} × ${box[1]} × ${box[2]}`}
      hint="Wähle eine Flächengröße und tippe den Platz an. Die größte Fläche liegt schon. Jede Größe kommt an zwei gegenüberliegenden Seiten vor."
    >
      {!done && (
        <div className="kns-falt-actions" role="group" aria-label="Flächengröße">
          {unique.map((s) => {
            const at = sizes.indexOf(s);
            const left = need(s) - count(s);
            return (
              <KnsButton key={sizeKey(...s)} variant={sizeKey(...s) === sizeKey(...size) ? 'primary' : 'secondary'} disabled={left <= 0} onClick={() => setChosen(at)}>
                {s[0]} × {s[1]} (noch {Math.max(0, left)})
              </KnsButton>
            );
          })}
        </div>
      )}
      <FaltBoard cols={view.cols} rows={view.rows} pieces={pieces} label="Netz" />
      {done ? (
        <Verdict ok={ok} text={ok ? 'Passt. Zeichne dieses Netz jetzt in dein Heft, mit dem Geodreieck.' : why(laid)} faces={laid} next={() => reset(false)} />
      ) : (
        <div className="kns-falt-actions">
          <KnsButton disabled={!faces.length} onClick={() => setFaces((now) => (now.length > 2 ? now.slice(0, -1) : []))}>
            Letzte Fläche zurück
          </KnsButton>
          <KnsButton onClick={() => reset(false)}>Andere Maße</KnsButton>
        </div>
      )}
      {done && !ok && <KnsButton onClick={() => reset(true)}>Noch einmal versuchen</KnsButton>}
    </KnsSection>
  );
}

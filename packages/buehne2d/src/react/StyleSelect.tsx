import { FIGURE_STYLES, STYLE_NAMES, type FigureStyle } from '../types';
import { setFigureStyle, useFigureStyle } from './preferences';

/** Stilwahl der Gegenüber direkt auf der Bühne. */
export function StyleSelect() {
  const style = useFigureStyle();
  return (
    <select className="bn2-style-select" aria-label="Stil der Gegenüber" value={style} onClick={(e) => e.stopPropagation()} onChange={(e) => setFigureStyle(e.target.value as FigureStyle)}>
      {FIGURE_STYLES.map((id) => (
        <option key={id} value={id}>
          {STYLE_NAMES[id]}
        </option>
      ))}
    </select>
  );
}

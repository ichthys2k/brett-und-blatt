/** Deutliches Lob über der Spielfläche: ein Teilziel ist geschafft. Verschwindet von selbst wieder, wenn der Aufrufer es wegnimmt. */
export function KnsPraise({ title, text }: { title: string; text?: string }) {
  return (
    <div className="kns-praise" role="status">
      <span className="kns-praise-star" aria-hidden="true">★</span>
      <strong>{title}</strong>
      {text && <span>{text}</span>}
    </div>
  );
}

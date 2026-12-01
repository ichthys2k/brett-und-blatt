import { chatParts } from './tells';

/** Eine Zeile des Märchenstammtischs: Gesten zwischen *Sternchen* kursiv, ohne die Sternchen (#1069, F3). */
export function ChatText({ text }: { text: string }) {
  return (
    <>
      {chatParts(text).map((part, i) => (part.gesture ? <em key={i}>{part.text}</em> : <span key={i}>{part.text}</span>))}
    </>
  );
}

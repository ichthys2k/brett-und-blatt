export function nextReplacements(marks: readonly { id: string; kind: string; files: string[] }[], ersatz: Record<string, string>): { ersatz: Record<string, string>; skipped: { id: string }[] };
